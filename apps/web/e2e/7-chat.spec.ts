import { test, expect, type Page } from "@playwright/test";

const textbox = (page: Page) => page.getByRole("textbox", { name: "Message" }).first();

async function pasteFile(page: Page, name: string, type: string, size = 4) {
  await textbox(page).evaluate(
    (element, file) => {
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(file.size)], file.name, { type: file.type }));
      element.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true })
      );
    },
    { name, type, size }
  );
}

test.describe("7. Prompt Input & Chat", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 1000 });
    await page.goto("/blocks/chat-01");
    await page.waitForLoadState("networkidle");
  });

  test("should send with Enter, add lines with Shift+Enter, and stream an answer", async ({ page }) => {
    const input = textbox(page);
    await expect(page.getByRole("button", { name: "Send message" })).toBeDisabled();
    await input.click();
    const height = (await input.boundingBox())!.height;
    await page.keyboard.type("First line");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("Second line");
    await page.keyboard.press("Shift+Enter");
    await expect(input).toHaveValue("First line\nSecond line\n");
    expect((await input.boundingBox())!.height).toBeGreaterThan(height);

    await page.keyboard.press("Enter");
    await expect(input).toHaveValue("");
    await expect(input).toBeFocused();
    const log = page.getByRole("log");
    await expect(log).toContainText("First line");
    await expect(page.getByRole("button", { name: "Stop response" })).toBeVisible();
    await expect(log).toContainText("stream a real response here.", { timeout: 10_000 });
    await expect(page.getByRole("button", { name: "Send message" })).toBeVisible();
  });

  test("should stop a running response", async ({ page }) => {
    await textbox(page).fill("Hello");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("log")).toContainText("This is a simulated");
    await page.getByRole("button", { name: "Stop response" }).click();
    await expect(page.getByRole("button", { name: "Send message" })).toBeVisible();
    await expect(page.getByRole("log")).not.toContainText("real response here.");
    await expect(textbox(page)).toBeFocused();
  });

  test("should not send while text is being composed", async ({ page }) => {
    await textbox(page).fill("こんにちは");
    await textbox(page).evaluate((element) =>
      element.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true, cancelable: true })
      )
    );
    await expect(textbox(page)).toHaveValue("こんにちは");
  });

  test("should choose commands with the keyboard", async ({ page }) => {
    await textbox(page).click();
    await page.keyboard.type("/");
    await expect(page.getByRole("option")).toHaveCount(3);
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("option", { selected: true })).toContainText("/translate");
    await page.keyboard.press("Enter");
    await expect(textbox(page)).toHaveValue("/translate ");
    await expect(page.getByRole("listbox")).toHaveCount(0);

    await textbox(page).fill("/sum");
    await expect(page.getByRole("option")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(textbox(page)).toHaveValue("/sum");
  });

  test("should attach, reject, and remove files", async ({ page }) => {
    await pasteFile(page, "notes.txt", "text/plain");
    await pasteFile(page, "photo.png", "image/png");
    const attachments = page.getByRole("list", { name: "Attachments" }).getByRole("listitem");
    await expect(attachments).toHaveCount(2);
    await pasteFile(page, "archive.zip", "application/zip");
    await expect(page.getByRole("alert").filter({ hasText: "archive.zip" })).toBeVisible();
    await expect(attachments).toHaveCount(2);

    await page.getByRole("button", { name: "Remove photo.png" }).click();
    await expect(attachments).toHaveCount(1);
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByRole("log")).toContainText("notes.txt");
    await expect(attachments).toHaveCount(0);
  });

  test("should pass toggles and the model to the message", async ({ page }) => {
    await page.getByRole("button", { name: "Web search" }).click();
    await expect(page.getByRole("button", { name: "Web search" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: /Select a model/ }).click();
    await page.getByRole("radio", { name: "Balanced" }).press("ArrowDown");
    await expect(page.getByRole("radio", { name: "Precise" })).toBeChecked();
    const effort = page.getByRole("slider", { name: "Effort" }).first();
    await expect(effort).toHaveAttribute("aria-valuetext", "Medium");
    await effort.press("ArrowRight");
    await page.getByRole("switch", { name: /Memory/ }).click();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: /Precise selected/ })).toContainText("High");
    await textbox(page).fill("Hi");
    await textbox(page).press("Enter");
    await expect(page.getByRole("log")).toContainText("Precise model with high effort, web search.", { timeout: 10_000 });
  });

  test("should accept dropped files", async ({ page }) => {
    const data = await page.evaluateHandle(() => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(["a"], "dropped.txt", { type: "text/plain" }));
      return transfer;
    });
    const form = page.locator("form").filter({ has: textbox(page) });
    await form.dispatchEvent("dragenter", { dataTransfer: data });
    await expect(form).toHaveAttribute("data-dragging", "");
    await form.dispatchEvent("drop", { dataTransfer: data });
    await expect(page.getByRole("list", { name: "Attachments" })).toContainText("dropped.txt");
    await expect(form).not.toHaveAttribute("data-dragging");
  });

  test("should keep the scroll position of the page", async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 500 });
    await page.goto("/docs/components/prompt-input");
    await page.waitForLoadState("networkidle");
    await textbox(page).evaluate((element) => element.scrollIntoView({ block: "center" }));
    const getScroll = () => page.evaluate(() => window.scrollY);
    const before = await getScroll();
    expect(before).toBeGreaterThan(50);
    await textbox(page).click();
    await page.keyboard.type("/sum");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Sent: /summarize")).toBeVisible();
    expect(await getScroll()).toBe(before);
  });
});
