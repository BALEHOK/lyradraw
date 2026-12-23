import { test, expect, _electron as electron, type TestInfo } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { EditorBridge } from "../../contracts/model";

function launch(info: TestInfo) {
  const executablePath = process.env.LYRADRAW_EXECUTABLE;
  const args = [`--user-data-dir=${info.outputPath("profile")}`];
  if (!executablePath) args.push(".");
  return electron.launch({ executablePath, args });
}

test("Open Recent persists across launches and opens the saved file from the native menu", async ({}, info) => {
  const first = await launch(info);
  try {
    const page = await first.firstWindow();
    await expect(page.getByText("Start a diagram")).toBeVisible();
    expect(await first.evaluate(({app}) => app.getPath("userData"))).toBe(info.outputPath("profile"));
    const labels = await first.evaluate(({Menu}) =>
      Menu.getApplicationMenu()!.items.find(item => item.label === "File")!.submenu!.items.map(item => item.label));
    expect(labels).toContain("Open Recent");
    expect(labels.join(" ")).not.toMatch(/example/i);
    await first.evaluate(({dialog}, filePath) => {
      dialog.showSaveDialog = async () => ({canceled:false, filePath});
    }, info.outputPath("notes.json"));
    await page.getByRole("button", {name:"Add block"}).click();
    await page.getByLabel("Block label").fill("Persisted block");
    await page.getByLabel("Block label").press("Enter");
    await page.getByRole("button", {name:"Save", exact:true}).click();
    await expect(page.getByRole("status")).toHaveText("Saved notes.json");
  } finally {
    await first.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach(win => win.destroy()));
    await first.close();
  }
  const second = await launch(info);
  try {
    const page = await second.firstWindow();
    await expect(page.getByText("Start a diagram")).toBeVisible();
    await page.getByRole("button", {name:"Project menu"}).click();
    await page.getByRole("menuitem", {name:"Open Recent"}).click();
    await expect(page.getByRole("menuitem", {name:/notes.json/})).toBeVisible();
    await page.screenshot({path:info.outputPath("recent.png"), scale:"css"});
    await second.evaluate(({Menu}) => {
      const files = Menu.getApplicationMenu()!.items.find(item => item.label === "File")!.submenu!;
      const recent = files.items.find(item => item.label === "Open Recent")!.submenu!;
      recent.items.find(item => item.label.includes("notes.json"))!.click();
    });
    await expect(page.getByText("Persisted block")).toBeVisible();
  } finally { await second.close(); }
});

test("Electron starts isolated, serves the current canvas to a local client and revokes access", async ({}, info) => {
  test.setTimeout(40_000);
  const app = await launch(info);
  const client = new Client({ name: "lyradraw-test", version: "1" });
  try {
    const page = await app.firstWindow();
    page.on("pageerror", error => console.error(error.message));
    await expect(page.getByText("Start a diagram")).toBeVisible();
    expect(await page.evaluate(() => typeof (window as any).require)).toBe("undefined");
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: info.outputPath("desktop.png"), scale: "css" });
    const status = () => page.evaluate(() => (window as Window & {lyra?: EditorBridge}).lyra!.mcp());
    expect((await status()).access).toBe("off");
    await page.getByRole("button",{name:"MCP"}).click();
    await page.getByRole("button",{name:"Can edit"}).click();
    await expect(page.getByRole("button",{name:"Copy Token"})).toBeVisible();
    const server = await status();
    if (server.access !== "edit") throw Error("MCP edit access was not enabled");
    const url = new URL(server.url);
    expect(url.hostname).toBe("127.0.0.1");
    expect((await fetch(url,{method:"POST"})).status).toBe(401);
    const headers = { Authorization: "Bearer " + server.token };
    expect((await fetch(url,{method:"POST",headers:{...headers, Origin:"https://example.org"}})).status).toBe(403);
    await client.connect(new StreamableHTTPClientTransport(url, {requestInit:{headers}}));
    const read = await client.callTool({name:"read_project",arguments:{}});
    const {revision} = JSON.parse((read.content as {text:string}[])[0].text);
    const result = await client.callTool({name:"apply_changes",arguments:{
      revision, commands:[{type:"add",diagram:"overview",block:{id:"editor",label:"Agent edit",color:"paper",x:350,y:250}}],
    }});
    expect(result.isError).toBeFalsy();
    await expect(page.getByText("Agent edit", { exact: true })).toBeVisible();
    await page.getByRole("button",{name:"Undo",exact:true}).click();
    await expect(page.getByText("Start a diagram")).toBeVisible();
    await page.getByRole("button",{name:"Project menu"}).click();
    await page.getByRole("menuitem",{name:"New project"}).click();
    await expect(page.getByRole("menuitem",{name:"New project"})).toHaveCount(0);
    await expect.poll(async () => (await status()).access).toBe("off");
    await expect(fetch(url,{headers})).rejects.toThrow();
  } finally {
    await client.close();
    await app.evaluate(({ BrowserWindow }) => {
      for (const win of BrowserWindow.getAllWindows()) win.destroy();
    });
    await app.close();
  }
});

test("desktop clipboard transfers styled blocks and independent frames with native edit commands", async ({}, info) => {
  const app = await launch(info);
  try {
    const page = await app.firstWindow();
    const button = (name: string) => page.getByRole("button", {name, exact:true});
    await button("Add block").click();
    await page.getByLabel("Block label").fill("Worker");
    await page.getByLabel("Block label").press("Enter");
    await button("Block icon").click();
    await button("Cloud").click();
    await button("Dashed border").click();
    await page.keyboard.press("ControlOrMeta+c");
    await page.keyboard.press("ControlOrMeta+v");
    const clouds = page.locator(".block.future .lucide-cloud");
    await expect(clouds).toHaveCount(2);
    await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].webContents.cut());
    await expect(clouds).toHaveCount(1);
    await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].webContents.paste());
    await expect(clouds).toHaveCount(2);
    await button("Block icon").click();
    await button("No icon").click();
    await expect(clouds).toHaveCount(1);
    await button("Frame").click();
    await page.mouse.click(840, 450);
    await page.getByLabel("Frame title").fill("Workers");
    await page.getByLabel("Frame title").press("Enter");
    await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].webContents.cut());
    await expect(page.locator("[data-frame]")).toHaveCount(0);
    await expect(page.locator("[data-block]")).toHaveCount(2);
    await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].webContents.paste());
    await expect(page.locator(".canvas-frame.chosen")).toHaveText("Workers");
    await expect(page.locator("[data-block]")).toHaveCount(2);
  } finally {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach(win => win.destroy()));
    await app.close();
  }
});
