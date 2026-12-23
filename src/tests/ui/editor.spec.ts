import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const block = (page: Page, id: string) => page.locator(`[data-block="${id}"]`);
async function menu(page: Page, name: string) {
  await button(page, "Project menu").click();
  await page.getByRole("menuitem", {name}).click();
}
test.beforeEach(async ({ page }) => {
  await page.goto("/src/tests/ui/index.html");
  await menu(page, "Open JSON");
  await expect(page.locator("[data-block]")).toHaveCount(8);
  await expect(page.locator(".react-flow__edge")).toHaveCount(7);
  await page.evaluate(() => document.fonts.ready);
});

test("hover, one-click extension, typing and undo", async ({page}, info) => {
  await page.screenshot({path: info.outputPath("overview.png")});
  const source = block(page, "desktop");
  const arrows = source.locator(".port");
  await expect(arrows).toHaveCount(4);
  await expect(arrows.first()).toHaveCSS("opacity", "0");
  await source.hover();
  for (const arrow of await arrows.all()) await expect(arrow).toHaveCSS("opacity", "1");
  await page.mouse.move(50, 160);
  await expect(arrows.first()).toHaveCSS("opacity", "0");
  await source.hover();
  await button(page, "Connect bottom from Desktop").click();
  await expect(page.locator("[data-block]")).toHaveCount(9);
  await expect(page.locator(".react-flow__edge")).toHaveCount(8);
  const input = page.getByLabel("Block label");
  await expect(input).toBeFocused();
  await input.fill("Client");
  await input.press("Enter");
  await expect(page.getByText("Client", {exact:true})).toBeVisible();
  await button(page,"Undo").click();
  await button(page,"Undo").click();
  await expect(page.locator(".react-flow__edge")).toHaveCount(7);
  await expect(page.locator("[data-block]")).toHaveCount(8);
  await button(page,"Redo").click();
  await expect(page.locator(".react-flow__edge")).toHaveCount(8);
});

test("drag arrow to an existing block and cancel a second drag", async ({page}) => {
  const source = block(page,"desktop");
  await source.hover();
  await source.locator(".port.bottom").dragTo(block(page,"web"));
  await expect(page.locator(".react-flow__edge")).toHaveCount(8);
  await expect(page.locator("[data-block]")).toHaveCount(8);
  await source.hover();
  await source.locator(".port.left").hover();
  await page.mouse.down();
  await page.mouse.move(320, 190, {steps:8});
  await page.mouse.up();
  await expect(page.locator(".react-flow__edge")).toHaveCount(8);
  await expect(page.locator("[data-block]")).toHaveCount(8);
});

test("move arrow ends to different sides and blocks, then undo and redo", async ({page}, info) => {
  const edge = page.getByTestId("rf__edge-editor-session");
  await edge.locator(".react-flow__edge-interaction").click();
  const end = button(page, "Move arrow end");
  const start = button(page, "Move arrow start");
  await expect(end).toBeVisible();
  await page.screenshot({path: info.outputPath("selected-arrow.png")});
  const session = block(page, "session");
  const box = (await session.boundingBox())!;
  await end.dragTo(session, {targetPosition: {x:box.width/2, y:box.height-5}});
  await expect.poll(async () => (await end.boundingBox())!.y).toBeGreaterThan(box.y + box.height - 5);
  await end.dragTo(block(page, "web"));
  await expect(edge).toHaveAttribute("aria-label", "Edge from editor to web");
  await start.dragTo(block(page, "desktop"));
  await expect(edge).toHaveAttribute("aria-label", "Edge from desktop to web");
  await expect(page.locator(".react-flow__edge")).toHaveCount(7);
  await button(page, "Undo").click();
  await expect(edge).toHaveAttribute("aria-label", "Edge from editor to web");
  await button(page, "Redo").click();
  await expect(edge).toHaveAttribute("aria-label", "Edge from desktop to web");
});

test("cancel an arrow move on an invalid drop or Escape without creating history", async ({page}) => {
  const edge = page.getByTestId("rf__edge-editor-session");
  await edge.locator(".react-flow__edge-interaction").click();
  const end = button(page, "Move arrow end");
  await expect(end).toBeVisible();
  await end.dragTo(block(page, "session"));
  await expect(button(page, "Undo")).toBeDisabled();
  await end.dragTo(block(page, "editor"));
  await end.dragTo(page.locator(".react-flow__pane"), {targetPosition:{x:320,y:190}});
  await end.hover();
  await page.mouse.down();
  await block(page, "web").hover();
  await expect(page.locator(".wire")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.locator(".wire")).toHaveCount(0);
  await expect(edge).toHaveAttribute("aria-label", "Edge from editor to session");
  await expect(button(page, "Undo")).toBeDisabled();
});

test("move the start to a side port and keep the arrow intact on a duplicate connection", async ({page}) => {
  const edge = page.getByTestId("rf__edge-editor-session");
  await edge.locator(".react-flow__edge-interaction").click();
  const start = button(page, "Move arrow start");
  const editor = block(page, "editor");
  await start.dragTo(editor.locator(".port.left"));
  const box = (await editor.boundingBox())!;
  await expect.poll(async () => (await start.boundingBox())!.x).toBeLessThan(box.x);
  await button(page, "Move arrow end").dragTo(block(page, "local"));
  await start.dragTo(block(page, "session"));
  await expect(page.getByRole("status")).toHaveText("These blocks are already connected.");
  await expect(edge).toHaveAttribute("aria-label", "Edge from editor to local");
  await button(page, "Undo").click();
  await expect(edge).toHaveAttribute("aria-label", "Edge from editor to session");
});

test("delete subsystem from inside, cancel first and restore contents with undo", async ({page}, info) => {
  const remove = button(page, "Delete subsystem");
  await expect(remove).toHaveCount(0);
  await block(page, "engine").click();
  await expect(remove).toBeVisible();
  await page.screenshot({path: info.outputPath("subsystem.png")});
  page.once("dialog", dialog => dialog.dismiss());
  await remove.click();
  await expect(block(page, "core")).toBeVisible();
  await expect(button(page, "Undo")).toBeDisabled();
  page.once("dialog", dialog => dialog.accept());
  await remove.click();
  await expect(block(page, "engine")).toBeVisible();
  await expect(block(page, "engine")).not.toHaveAttribute("data-system");
  await expect(page.locator(".react-flow__edge")).toHaveCount(7);
  await expect(remove).toHaveCount(0);
  await button(page, "Undo").click();
  await expect(block(page, "engine")).toHaveAttribute("data-system", "local-engine");
  await button(page, "Redo").click();
  await expect(block(page, "engine")).not.toHaveAttribute("data-system");
  await button(page, "Undo").click();
  await block(page, "engine").click();
  await expect(block(page, "core")).toBeVisible();
});

test("delete subsystem from block options without deleting the block", async ({page}, info) => {
  const engine = block(page, "engine");
  await engine.click({button:"right"});
  const options = page.getByRole("toolbar", {name:"Block options"});
  const remove = options.getByRole("button", {name:"Delete subsystem"});
  await expect(remove).toBeVisible();
  await expect(button(page, "Delete block")).toBeVisible();
  await page.screenshot({path: info.outputPath("block-options.png")});
  page.once("dialog", dialog => dialog.accept());
  await remove.click();
  await expect(button(page, "Make system")).toBeVisible();
  await expect(engine).toBeVisible();
  await expect(page.getByTestId("rf__edge-local-engine")).toBeVisible();
});

test("deleting an empty nested subsystem returns to its immediate parent and survives reopening", async ({page}) => {
  await block(page, "engine").click();
  const core = block(page, "core");
  await core.click();
  await button(page, "Make system").click();
  await expect(core).toHaveAttribute("data-system", /.+/);
  await core.click();
  await expect(button(page, "Add block")).toBeVisible();
  page.once("dialog", dialog => dialog.accept());
  await button(page, "Delete subsystem").click();
  await expect(core).toBeVisible();
  await expect(core).not.toHaveAttribute("data-system");
  await button(page, "Save").click();
  await expect(page.getByRole("status")).toHaveText("Saved diagram.json");
  await button(page, "Undo").click();
  await expect(core).toHaveAttribute("data-system", /.+/);
  await menu(page, "Open JSON");
  await block(page, "engine").click();
  await expect(core).toBeVisible();
  await expect(core).not.toHaveAttribute("data-system");
});

test("system drill-down, edit, breadcrumb return and viewport", async ({page}) => {
  await button(page,"Zoom in").click();
  const before = await page.locator(".react-flow__viewport").getAttribute("style");
  await block(page,"engine").click();
  await expect(page.getByText("Diagram core")).toBeVisible();
  await button(page,"Back").click();
  await expect(block(page,"desktop")).toBeVisible();
  await expect(page.locator(".react-flow__viewport")).toHaveAttribute("style", before!);
  await button(page,"Fit to screen").click();
  await block(page,"desktop").click();
  await button(page,"Make system").click();
  await expect(block(page,"desktop")).toHaveAttribute("data-system", /.+/);
  await block(page,"desktop").click();
  await button(page,"Add block").click();
  const input = page.getByLabel("Block label");
  await input.fill("API");
  await input.press("Enter");
  await button(page, "Back").click();
  await block(page, "desktop").click();
  await expect(page.getByText("API", {exact:true})).toBeVisible();
});

test("new project, add, drag, save and reopen through memory storage", async ({page}) => {
  await menu(page, "New project");
  await button(page, "Block").click();
  await page.mouse.click(450,360);
  const input = page.getByLabel("Block label");
  await input.fill("Server");
  await input.press("Enter");
  const label = page.getByText("Server", {exact:true});
  await label.hover();
  const before = (await label.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(715,415,{steps:12});
  await page.mouse.up();
  await expect.poll(async () => (await label.boundingBox())!.x).toBeGreaterThan(before.x + 160);
  await button(page,"Save").click();
  await expect(page.getByRole("status").filter({hasText:"Saved diagram.json"})).toBeVisible();
  await menu(page, "New project");
  await expect(page.getByText("Start a diagram")).toBeVisible();
  await menu(page,"Open JSON");
  await expect(label).toBeVisible();
  await expect(page.locator("[data-block]")).toHaveCount(1);
});
