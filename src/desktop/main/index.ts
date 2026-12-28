import { app, BrowserWindow, dialog, ipcMain, Menu, type IpcMainInvokeEvent } from "electron";
import { basename, dirname, isAbsolute, join } from "node:path";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { readFile, writeFile } from "node:fs/promises";
import { Session } from "../../session/session";
import { jsonFiles } from "../../storage/json";
import { AgentEndpoint } from "./agent";
import type { Access, Action, Command } from "../../contracts/model";

app.setName("LyraDraw");
const isMac = process.platform === "darwin";
const page = join(__dirname, "renderer/index.html");
const agent = new AgentEndpoint();
let main: BrowserWindow | undefined;
let recentFiles: readonly string[] = [];
const historyPath = () => join(app.getPath("userData"), "recent-files.json");

function loadHistory(): string[] {
  try {
    const data: unknown = JSON.parse(readFileSync(historyPath(), "utf8"));
    if (Array.isArray(data)) {
      const paths = data.filter((path): path is string => typeof path === "string" && isAbsolute(path));
      return [...new Set(paths)].slice(0, 10);
    }
  } catch { /* A missing or unreadable history should not prevent launch. */ }
  return [];
}

function updateHistory(paths: readonly string[]) {
  recentFiles = paths;
  installMenu();
  const path = historyPath();
  try {
    writeFileSync(path + ".tmp", JSON.stringify(paths), {mode:0o600});
    renameSync(path + ".tmp", path);
  } catch (error) {
    console.warn("Could not save recent files", error);
  }
}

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
  async read(path) {
    try { return await readFile(path, "utf8"); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT")
        throw new Error(`File not found. “${basename(path)}” may have been moved or deleted.`);
      throw error;
    }
  },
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
    backgroundColor: "#fafaf9", title: "LyraDraw",
    ...(isMac && { titleBarStyle: "hiddenInset" as const, trafficLightPosition: { x: 18, y: 26 } }),
    webPreferences: { preload: join(__dirname, "preload.cjs"), nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  main = win;
  const session = new Session(files, () => agent.stop(), recentFiles);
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
    if (state.recentFiles !== recentFiles) updateHistory(state.recentFiles);
    if (isMac) win.setDocumentEdited(state.dirty);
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

function installMenu() {
  const fileItem = (action: Action, label: string, accelerator?: string) => ({
    label, accelerator, click: () => main?.webContents.send("menu-action", action),
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(isMac ? [{ role: "appMenu" as const }] : []),
    { label: "File", submenu: [
      fileItem("new", "New Project", "CmdOrCtrl+N"),
      fileItem("open", "Open…", "CmdOrCtrl+O"),
      { label: "Open Recent", enabled: !!recentFiles.length, submenu: [
        ...recentFiles.map(path => {
          const name = basename(path);
          const duplicate = recentFiles.some(other => other !== path && basename(other) === name);
          return fileItem({type:"openRecent", path}, duplicate ? name + " — " + dirname(path) : name);
        }),
        { type:"separator" },
        fileItem("clearRecent", "Clear Recent"),
      ] },
      { type: "separator" },
      fileItem("save", "Save", "CmdOrCtrl+S"),
      fileItem("saveAs", "Save As…", "CmdOrCtrl+Shift+S"),
      { type: "separator" },
      { role: "close" },
    ] },
    { role: "editMenu" }, { role: "windowMenu" },
  ]));
}

app.on("window-all-closed", () => { if (!isMac) app.quit(); });
app.whenReady().then(() => {
  recentFiles = loadHistory();
  installMenu();
  createWindow();
  app.on("activate", () => { if (!main) createWindow(); });
});
app.on("before-quit", () => { if (!main) agent.stop(); });
