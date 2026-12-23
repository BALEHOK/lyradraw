import { test, expect, _electron as electron } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { EditorBridge } from "../../contracts/model";

test("Electron starts isolated, serves the current canvas to a local client and revokes access", async ({}, info) => {
  test.setTimeout(40_000);
  const executablePath = process.env.LYRADRAW_EXECUTABLE;
  const app = await electron.launch(executablePath ? { executablePath } : { args: ["."] });
  const client = new Client({ name: "lyradraw-test", version: "1" });
  try {
    const page = await app.firstWindow();
    page.on("pageerror", error => console.error(error.message));
    await expect(page.getByText("Shared editor")).toBeVisible();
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
      revision, commands:[{type:"update",diagram:"overview",block:"editor",patch:{label:"Agent edit"}}],
    }});
    expect(result.isError).toBeFalsy();
    await expect(page.getByText("Agent edit", { exact: true })).toBeVisible();
    await page.getByRole("button",{name:"Undo",exact:true}).click();
    await expect(page.getByText("Shared editor")).toBeVisible();
    await page.getByRole("button",{name:"Project menu"}).click();
    await page.getByRole("menuitem",{name:"New project"}).click();
    await expect(page.getByRole("button",{name:"Add block"})).toBeVisible();
    expect((await status()).access).toBe("off");
    await expect(fetch(url,{headers})).rejects.toThrow();
  } finally {
    await client.close();
    await app.evaluate(({ BrowserWindow }) => {
      for (const win of BrowserWindow.getAllWindows()) win.destroy();
    });
    await app.close();
  }
});
