import { expect, test } from "@playwright/test";

test("start blank and reopen an ordinary diagram through the recent files menu", async ({page}) => {
  await page.goto("/src/tests/ui/index.html");
  const menu = page.getByRole("button", {name:"Project menu"});
  const item = (name: string) => page.getByRole("menuitem", {name});
  await expect(page.getByText("Start a diagram")).toBeVisible();
  await menu.click();
  await expect(item("example")).toHaveCount(0);
  await expect(item("Open Recent")).toBeDisabled();
  await item("Open JSON").click();
  await expect(page.getByText("Shared editor", {exact:true})).toBeVisible();
  await menu.click();
  await item("New project").click();
  await expect(page.getByText("Start a diagram")).toBeVisible();
  await menu.click();
  await item("Open Recent").click();
  await item("diagram.json").click();
  await expect(page.getByText("Shared editor", {exact:true})).toBeVisible();
  await menu.click();
  await item("Open Recent").click();
  await item("Clear Recent").click();
  await menu.click();
  await expect(item("Open Recent")).toBeDisabled();
  await expect(page.getByText("Shared editor", {exact:true})).toBeVisible();
});
