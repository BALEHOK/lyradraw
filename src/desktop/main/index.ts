import { app, BrowserWindow, dialog, ipcMain, Menu, type IpcMainInvokeEvent } from "electron";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { readFile, writeFile } from "node:fs/promises";
import { Session } from "../../session/session";
import { jsonFiles } from "../../storage/json";
import { AgentEndpoint } from "./agent";
import type { Access, Action, Command } from "../../contracts/model";

app.setName("LyraDraw");
const page = join(__dirname, "renderer/index.html");
const agent = new AgentEndpoint();
let main: BrowserWindow | undefined;
const filters = [{ name: "LyraDraw project", extensions: ["json"] }];
const files = jsonFiles({
  async chooseOpen() {
    const result = await dialog.showOpenDialog(main!, { filters, properties: ["openFile"] });
    return result.filePaths[0];
  },
  async chooseSave(defaultPath) {
    const result = await dialog.showSaveDialog(main!, { defaultPath, filters });
    return result.filePath;
  },
  read: path => readFile(path, "utf8"),
  write: (path, contents) => writeFile(path, contents, "utf8"),
  async confirmDiscard() {
    return dialog.showMessageBoxSync(main!, {
      type: "warning", message: "Discard unsaved changes?", buttons: ["Cancel", "Discard"],
      defaultId: 0, cancelId: 0,
    }) === 1;
  },
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 910, minWidth: 800, minHeight: 530,
    backgroundColor: "#fafaf9", title: "LyraDraw", titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 18, y: 26 },
    webPreferences: { preload: join(__dirname, "preload.cjs"), nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  main = win;
  const session = new Session(files, () => agent.stop());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", event => event.preventDefault());
  const channels: string[] = [];
  function handle<T extends unknown[]>(name: string, fn: (...args: T) => unknown) {
    channels.push(name);
    ipcMain.handle(name, (event: IpcMainInvokeEvent, ...args: T) => {
      if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame ||
          event.senderFrame.url !== pathToFileURL(page).href) throw new Error("Unexpected IPC source");
      return fn(...args);
    });
  }
  handle("load", () => session.snapshot());
  handle("dispatch", (commands: Command[], revision: number) => session.dispatch(commands, revision));
  handle("action", (action: Action) => session.action(action));
  handle("mcp", (access?: Access) => agent.configure(session, access));
  session.subscribe(state => {
    if (win.isDestroyed()) return;
    win.setDocumentEdited(state.dirty);
    win.setTitle(state.project.title + " — LyraDraw");
    win.webContents.send("snapshot", state);
  });
  win.on("close", event => {
    if (!session.snapshot().dirty) return;
    const answer = dialog.showMessageBoxSync(win, {
      type: "question", message: "Save changes to " + session.snapshot().project.title + "?",
      buttons: ["Save", "Cancel", "Don't Save"], cancelId: 1, defaultId: 0,
    });
    if (answer === 2) return;
    event.preventDefault();
    if (answer === 0) void session.action("save").then(state => {
      if (!state.dirty) win.close();
    }).catch(error => dialog.showErrorBox("Could not save project", String(error)));
  });
  win.on("closed", () => {
    agent.stop();
    for (const channel of channels) ipcMain.removeHandler(channel);
    main = undefined;
  });
  void win.loadFile(page);
}

app.whenReady().then(() => {
  const fileItem = (action: Action, label: string, accelerator?: string) => ({
    label, accelerator, click: () => main?.webContents.send("menu-action", action),
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: "appMenu" },
    { label: "File", submenu: [
      fileItem("new", "New Project", "CmdOrCtrl+N"),
      fileItem("open", "Open…", "CmdOrCtrl+O"),
      fileItem("example", "Open LyraDraw Example"),
      { type: "separator" },
      fileItem("save", "Save", "CmdOrCtrl+S"),
      fileItem("saveAs", "Save As…", "CmdOrCtrl+Shift+S"),
      { type: "separator" },
      { role: "close" },
    ] },
    { role: "editMenu" }, { role: "windowMenu" },
  ]));
  createWindow();
  app.on("activate", () => { if (!main) createWindow(); });
});
app.on("before-quit", () => { if (!main) agent.stop(); });
