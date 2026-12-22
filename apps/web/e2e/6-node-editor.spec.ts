import { test, expect, type Locator, type Page } from "@playwright/test";

async function dragTo(page: Page, from: Locator, to: { x: number; y: number }) {
  const box = (await from.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

const centerOf = async (locator: Locator) => {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** All nodes except sticky notes */
const NODES = "[data-node-id]:not(:has([data-node-note]))";

test.describe("6. Node Editor", () => {
  let errors: string[];

  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on("pageerror", (error) => {
      // The dev server's error overlay fails to load source-map-js on every page
      if (!error.message.includes("source-map-js")) errors.push(error.message);
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto("/blocks/workflow-01");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("[data-edge-id]")).toHaveCount(4);
  });

  test.afterEach(() => {
    expect(errors).toEqual([]);
  });

  test("should move a node and undo the whole drag at once", async ({ page }) => {
    const node = page.locator('[data-node-id="customer"]');
    const before = await centerOf(node);
    await dragTo(page, node, { x: before.x + 40, y: before.y + 90 });
    const after = await centerOf(node);
    expect(after.x - before.x).toBeCloseTo(40, 0);
    expect(after.y - before.y).toBeCloseTo(90, 0);

    await page.getByRole("button", { name: "Undo" }).click();
    expect((await centerOf(node)).y).toBeCloseTo(before.y, 0);
    await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
  });

  test("should connect nodes by dragging and remove the connection", async ({ page }) => {
    const output = page.locator('[data-node-id="webhook"] [data-handle-type="source"]');
    const input = page.locator('[data-node-id="confirm"] [data-handle-type="target"]');
    await dragTo(page, output, await centerOf(input));
    await expect(page.locator("[data-edge-id]")).toHaveCount(5);

    await page.locator("[data-edge-id]").last().focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Remove connection" }).click();
    await expect(page.locator("[data-edge-id]")).toHaveCount(4);
  });

  test("should connect nodes with the keyboard", async ({ page }) => {
    await page.locator('[data-node-id="webhook"] [data-handle-type="source"]').focus();
    await page.keyboard.press("Enter");
    await page.locator('[data-node-id="notify"] [data-handle-type="target"]').focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-edge-id]")).toHaveCount(5);
  });

  test("should add, edit, and delete a node", async ({ page }) => {
    await page.getByRole("button", { name: "Add node" }).click();
    await page.getByRole("menuitem", { name: /Send Email/ }).click();
    await expect(page.locator(NODES)).toHaveCount(6);

    const name = page.getByLabel("Name", { exact: true });
    await name.click();
    await name.pressSequentially(" now");
    await expect(name).toBeFocused();
    await expect(page.locator("[data-node-id][data-selected]")).toContainText("Send Email now");

    await page.locator("[data-node-id][data-selected]").focus();
    await page.keyboard.press("Delete");
    await expect(page.locator(NODES)).toHaveCount(5);
    await expect(page.getByText("No node selected")).toBeVisible();
  });

  test("should move the selection with arrow keys", async ({ page }) => {
    const node = page.locator('[data-node-id="notify"]');
    const before = await centerOf(node);
    await node.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    expect((await centerOf(node)).y).toBeGreaterThan(before.y + 5);
    await page.keyboard.press("Control+z");
    await page.keyboard.press("Control+z");
    expect((await centerOf(node)).y).toBeCloseTo(before.y, 0);
  });

  test("should pan without clearing the selection and clear it on click", async ({ page }) => {
    const node = page.locator('[data-node-id="customer"]');
    await node.click();
    const canvas = (await page.getByRole("application").boundingBox())!;
    const empty = { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height - 90 };
    const before = await centerOf(node);

    await page.mouse.move(empty.x, empty.y);
    await page.mouse.down();
    await page.mouse.move(empty.x + 60, empty.y - 30, { steps: 5 });
    await page.mouse.up();
    expect((await centerOf(node)).x - before.x).toBeCloseTo(60, 0);
    await expect(node).toHaveAttribute("data-selected", "");

    await page.mouse.click(empty.x, empty.y);
    await expect(node).not.toHaveAttribute("data-selected");
  });

  test("should run the workflow along the matching branch", async ({ page }) => {
    await page.getByRole("button", { name: "Run workflow" }).click();
    await expect(page.locator('[data-node-id="webhook"]')).toContainText("Running");
    await expect(page.locator('[data-node-id="notify"]')).toContainText("Succeeded", {
      timeout: 10_000,
    });
    await expect(page.locator('[data-node-id="confirm"]')).not.toContainText("Succeeded");
  });

  test("should add a node where the canvas was right-clicked", async ({ page }) => {
    const canvas = (await page.getByRole("application").boundingBox())!;
    const point = { x: canvas.x + 200, y: canvas.y + canvas.height - 130 };
    await page.mouse.click(point.x, point.y, { button: "right" });
    await page.getByRole("menuitem", { name: "Add node" }).click();
    await page.getByRole("menuitem", { name: "HTTP Request" }).click();
    await expect(page.locator(NODES)).toHaveCount(6);

    const added = page.locator("[data-node-id][data-selected]");
    const box = (await added.boundingBox())!;
    expect(Math.abs(box.x - point.x)).toBeLessThan(3);
    expect(Math.abs(box.y - point.y)).toBeLessThan(3);

    // The right click must not leave the canvas attached to the pointer
    await page.mouse.move(point.x + 150, point.y - 150, { steps: 4 });
    expect((await added.boundingBox())!.x).toBeCloseTo(box.x, 0);
  });

  test("should duplicate and delete nodes from the context menu", async ({ page }) => {
    const nodes = page.locator(NODES);
    await page.locator('[data-node-id="customer"]').click({ button: "right" });
    await page.getByRole("menuitem", { name: /Duplicate/ }).click();
    await expect(nodes).toHaveCount(6);

    await page.locator('[data-node-id="customer"]').click({ button: "right", position: { x: 10, y: 10 } });
    await page.getByRole("menuitem", { name: /Delete/ }).click();
    await expect(nodes).toHaveCount(5);
    await expect(page.locator('[data-node-id="customer"]')).toHaveCount(0);

    await expect(page.getByRole("application")).toBeFocused();
    await page.keyboard.press("Control+z");
    await expect(nodes).toHaveCount(6);
  });

  test("should remove a connection from the context menu", async ({ page }) => {
    const from = await centerOf(page.locator('[data-node-id="webhook"] [data-handle-type="source"]'));
    const to = await centerOf(page.locator('[data-node-id="customer"] [data-handle-type="target"]'));
    await page.mouse.click((from.x + to.x) / 2, (from.y + to.y) / 2, { button: "right" });
    await page.getByRole("menuitem", { name: /Remove connection/ }).click();
    await expect(page.locator("[data-edge-id]")).toHaveCount(3);
  });

  test("should search for a node after dropping a connection on the canvas", async ({ page }) => {
    const output = page.locator('[data-node-id="customer"] [data-handle-type="source"]');
    const canvas = (await page.getByRole("application").boundingBox())!;
    const drop = { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height - 130 };
    await dragTo(page, output, drop);

    const search = page.getByRole("textbox", { name: "Search nodes" });
    await expect(search).toBeFocused();
    const picker = page.getByRole("dialog", { name: "Add a connected node" });
    await expect(picker.getByText("Send Email")).toBeVisible();
    // Triggers have no input to connect to
    await expect(picker.getByText("Webhook")).toHaveCount(0);

    await search.fill("nothing like this");
    await expect(picker.getByText(/No results/)).toBeVisible();
    await search.fill("http");
    await expect(picker.getByText(/No results/)).toHaveCount(0);
    await page.keyboard.press("Enter");

    await expect(picker).toHaveCount(0);
    await expect(page.locator(NODES)).toHaveCount(6);
    await expect(page.locator("[data-edge-id]")).toHaveCount(5);
    await expect(page.locator("[data-node-id][data-selected]")).toContainText("HTTP Request");

    await page.keyboard.press("Control+z");
    await expect(page.locator(NODES)).toHaveCount(5);
    await expect(page.locator("[data-edge-id]")).toHaveCount(4);
  });

  test("should cancel the node search with Escape", async ({ page }) => {
    const output = page.locator('[data-node-id="customer"] [data-handle-type="source"]');
    const canvas = (await page.getByRole("application").boundingBox())!;
    await dragTo(page, output, { x: canvas.x + 300, y: canvas.y + canvas.height - 130 });
    await expect(page.getByRole("textbox", { name: "Search nodes" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator(NODES)).toHaveCount(5);
    await expect(page.getByRole("application")).toBeFocused();
  });

  test("should connect when a line is dropped on the body of a node", async ({ page }) => {
    const output = page.locator('[data-node-id="webhook"] [data-handle-type="source"]');
    await dragTo(page, output, await centerOf(page.locator('[data-node-id="confirm"]')));
    await expect(page.locator("[data-edge-id]")).toHaveCount(5);
  });

  test("should remove a connection with the button shown on hover", async ({ page }) => {
    const from = await centerOf(page.locator('[data-node-id="webhook"] [data-handle-type="source"]'));
    const to = await centerOf(page.locator('[data-node-id="customer"] [data-handle-type="target"]'));
    await page.mouse.move(from.x + (to.x - from.x) * 0.25, from.y);
    await page.getByRole("button", { name: "Remove connection" }).click();
    await expect(page.locator("[data-edge-id]")).toHaveCount(3);
  });

  test("should insert a node into a connection", async ({ page }) => {
    const from = await centerOf(page.locator('[data-node-id="webhook"] [data-handle-type="source"]'));
    const to = await centerOf(page.locator('[data-node-id="customer"] [data-handle-type="target"]'));
    await page.mouse.move((from.x + to.x) / 2, from.y);
    await page.getByRole("button", { name: "Insert node" }).click();
    await expect(page.getByRole("textbox", { name: "Search nodes" })).toBeFocused();
    await page.keyboard.type("email");
    await page.keyboard.press("Enter");
    await expect(page.locator(NODES)).toHaveCount(6);
    await expect(page.locator("[data-edge-id]")).toHaveCount(5);

    const added = (await page.locator("[data-node-id][data-selected]").boundingBox())!;
    const next = (await page.locator('[data-node-id="customer"]').boundingBox())!;
    expect(next.x).toBeGreaterThan(added.x + added.width);

    await page.keyboard.press("Control+z");
    await expect(page.locator(NODES)).toHaveCount(5);
    await expect(page.locator("[data-edge-id]")).toHaveCount(4);
    expect((await centerOf(page.locator('[data-node-id="customer"] [data-handle-type="target"]'))).x).toBeCloseTo(to.x, 0);
  });

  test("should detach and reconnect a line by dragging its input", async ({ page }) => {
    const canvas = (await page.getByRole("application").boundingBox())!;
    const input = page.locator('[data-node-id="customer"] [data-handle-type="target"]');
    await dragTo(page, input, await centerOf(input));
    await expect(page.locator("[data-edge-id]")).toHaveCount(4);
    await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();

    await dragTo(page, input, await centerOf(page.locator('[data-node-id="confirm"]')));
    await expect(page.locator("[data-edge-id]")).toHaveCount(4);
    await expect(page.getByLabel("Connection from webhook to confirm")).toHaveCount(1);
    await page.getByRole("button", { name: "Undo" }).click();

    await dragTo(page, input, { x: canvas.x + 300, y: canvas.y + canvas.height - 130 });
    await expect(page.locator("[data-edge-id]")).toHaveCount(3);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("should disconnect a node from the context menu", async ({ page }) => {
    const node = page.locator('[data-node-id="customer"]');
    await node.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Disconnect" }).click();
    await expect(page.locator("[data-edge-id]")).toHaveCount(2);
    await expect(page.locator(NODES)).toHaveCount(5);
    await node.click({ button: "right" });
    await expect(page.getByRole("menuitem", { name: "Disconnect" })).toHaveAttribute("aria-disabled", "true");
  });

  test("should copy, paste, and cut nodes with the keyboard", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const node = page.locator('[data-node-id="customer"]');
    const canvas = (await page.getByRole("application").boundingBox())!;
    await node.click();
    await page.keyboard.press("Control+c");
    const point = { x: canvas.x + 300, y: canvas.y + canvas.height - 130 };
    await page.mouse.move(point.x, point.y);
    await page.keyboard.press("Control+v");
    await expect(page.locator(NODES)).toHaveCount(6);
    const pasted = (await page.locator("[data-node-id][data-selected]").boundingBox())!;
    expect(Math.abs(pasted.x - point.x)).toBeLessThan(3);

    await page.keyboard.press("Control+x");
    await expect(page.locator(NODES)).toHaveCount(5);

    await page.mouse.click(point.x, point.y, { button: "right" });
    await page.getByRole("menuitem", { name: /Paste/ }).click();
    await expect(page.locator(NODES)).toHaveCount(6);
  });

  test("should select nodes with a box", async ({ page }) => {
    const first = (await page.locator('[data-node-id="notify"]').boundingBox())!;
    const second = (await page.locator('[data-node-id="confirm"]').boundingBox())!;
    const before = await centerOf(page.locator('[data-node-id="webhook"]'));
    await page.keyboard.down("Shift");
    await page.mouse.move(first.x - 15, first.y - 15);
    await page.mouse.down();
    await page.mouse.move(second.x + 40, second.y + 20, { steps: 6 });
    await expect(page.locator("[data-selection-box]")).toBeVisible();
    await page.mouse.up();
    await page.keyboard.up("Shift");
    await expect(page.locator("[data-selection-box]")).toHaveCount(0);
    await expect(page.locator("[data-node-id][data-selected]")).toHaveCount(2);
    expect((await centerOf(page.locator('[data-node-id="webhook"]'))).x).toBeCloseTo(before.x, 0);
  });

  test("should tidy up moved nodes", async ({ page }) => {
    const node = page.locator('[data-node-id="customer"]');
    const point = await centerOf(node);
    await dragTo(page, node, { x: point.x + 30, y: point.y + 120 });
    await page.getByRole("button", { name: "Tidy up" }).click();
    const webhook = await centerOf(page.locator('[data-node-id="webhook"]'));
    const customer = await centerOf(node);
    expect(customer.y).toBeCloseTo(webhook.y, 0);
    const yes = await centerOf(page.locator('[data-node-id="notify"]'));
    const no = await centerOf(page.locator('[data-node-id="confirm"]'));
    expect(yes.y).toBeLessThan(no.y);
  });

  test("should write in a note and undo it as one step", async ({ page }) => {
    const note = page.getByRole("textbox", { name: "Note", exact: true });
    await note.click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Ask Nino.");
    await expect(note).toHaveValue(/customer\. Ask Nino\.$/);
    await page.locator('[data-node-id="note"]').click({ position: { x: 60, y: 8 } });
    await page.getByRole("button", { name: "green note" }).click();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(note).toHaveValue(/Ask Nino\.$/);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(note).toHaveValue(/customer\.$/);
  });

  test("should skip a disabled node when running", async ({ page }) => {
    const node = page.locator('[data-node-id="customer"]');
    await node.click();
    await page.keyboard.press("d");
    await expect(node).toHaveAttribute("data-disabled", "");
    await page.getByRole("button", { name: "Run workflow" }).click();
    await expect(page.locator('[data-node-id="notify"]')).toContainText("Succeeded", { timeout: 10_000 });
    await expect(node).not.toContainText("Succeeded");
  });

  test("should move nodes with their note and resize it", async ({ page }) => {
    const note = page.locator('[data-node-id="note"]');
    const inside = page.locator('[data-node-id="customer"]');
    const outside = page.locator('[data-node-id="check"]');
    const box = (await note.boundingBox())!;
    const insideBefore = await centerOf(inside);
    const outsideBefore = await centerOf(outside);

    await page.mouse.move(box.x + 80, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + 80, box.y - 50, { steps: 6 });
    await page.mouse.up();
    expect((await centerOf(inside)).y).toBeCloseTo(insideBefore.y - 60, 0);
    expect((await centerOf(outside)).y).toBeCloseTo(outsideBefore.y, 0);
    await page.getByRole("button", { name: "Undo" }).click();
    expect((await centerOf(inside)).y).toBeCloseTo(insideBefore.y, 0);

    const corner = await centerOf(page.getByRole("button", { name: "Resize note" }));
    await page.mouse.move(corner.x, corner.y);
    await page.mouse.down();
    await page.mouse.move(corner.x + 30, corner.y + 50, { steps: 5 });
    await page.mouse.up();
    const resized = (await note.boundingBox())!;
    expect(resized.width - box.width).toBeCloseTo(30, -1);
    expect(resized.height - box.height).toBeCloseTo(50, -1);
    await page.getByRole("button", { name: "Undo" }).click();
    expect((await note.boundingBox())!.height).toBeCloseTo(box.height, 0);
  });

  test("should keep a copied note a note in another editor", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const note = page.locator('[data-node-id="note"]');
    await note.click({ position: { x: 60, y: 8 } });
    await page.keyboard.press("Control+c");

    await page.goto("/docs/components/node-editor");
    await page.waitForLoadState("networkidle");
    const editor = page.getByRole("application").first();
    await editor.focus();
    await page.keyboard.press("Control+v");
    const pasted = editor.locator("[data-node-id][data-selected]");
    await expect(pasted.getByRole("textbox", { name: "Note", exact: true })).toHaveValue(/customer\.$/);
    await expect(pasted.locator("[data-node-handle]")).toHaveCount(0);
  });

  test.describe("groups", () => {
    const card = '[data-group-id][data-collapsed]';

    /** Groups the two nodes in the middle of the workflow */
    async function groupMiddle(page: Page) {
      await page.locator('[data-node-id="customer"]').click();
      await page.locator('[data-node-id="check"]').click({ modifiers: ["Shift"] });
      await page.keyboard.press("Control+g");
      await expect(page.locator(card)).toHaveCount(1);
    }

    test("should collapse nodes into a card and open it with a double click", async ({ page }) => {
      const notify = page.locator('[data-node-id="notify"]');
      const before = await centerOf(notify);
      await groupMiddle(page);
      await expect(page.locator(card)).toContainText("2 nodes");
      await expect(page.locator('[data-node-id="customer"]')).toBeHidden();
      // Three connections cross the group, the one inside is hidden
      await expect(page.locator("[data-edge-id]")).toHaveCount(3);
      expect((await centerOf(notify)).x).toBeLessThan(before.x);

      await page.locator(card).dblclick();
      await expect(page.locator(card)).toHaveCount(0);
      await expect(page.locator('[data-node-id="customer"]')).toBeVisible();
      await expect(page.locator("[data-edge-id]")).toHaveCount(4);
      expect((await centerOf(notify)).x).toBeCloseTo(before.x, 0);

      await page.getByRole("button", { name: "Collapse group" }).click();
      await expect(page.locator(card)).toHaveCount(1);
    });

    test("should move and delete a collapsed group with its nodes", async ({ page }) => {
      await groupMiddle(page);
      const before = await centerOf(page.locator(card));
      await dragTo(page, page.locator(card), { x: before.x + 20, y: before.y + 90 });
      expect((await centerOf(page.locator(card))).y).toBeCloseTo(before.y + 90, 0);
      await page.keyboard.press("Delete");
      await expect(page.locator(card)).toHaveCount(0);
      await expect(page.locator(NODES)).toHaveCount(3);
      await page.keyboard.press("Control+z");
      await expect(page.locator(card)).toHaveCount(1);
      await expect(page.locator(NODES)).toHaveCount(5);
    });

    test("should rename and dissolve a group from the context menu", async ({ page }) => {
      await groupMiddle(page);
      await page.locator(card).click({ button: "right" });
      await page.getByRole("menuitem", { name: "Rename" }).click();
      const name = page.getByRole("textbox", { name: "Group name" });
      await expect(name).toBeFocused();
      await page.keyboard.type("Check order");
      await page.keyboard.press("Enter");
      await expect(page.locator(card)).toContainText("Check order");

      await page.locator(card).click({ button: "right" });
      await page.getByRole("menuitem", { name: /Ungroup/ }).click();
      await expect(page.locator("[data-group-id]")).toHaveCount(0);
      await expect(page.locator('[data-node-id="customer"]')).toBeVisible();
    });

    test("should connect lines to and from a collapsed group", async ({ page }) => {
      await page.locator('[data-node-id="notify"]').click();
      await page.locator('[data-node-id="confirm"]').click({ modifiers: ["Shift"] });
      await page.keyboard.press("Control+g");
      const edges = page.locator("[data-edge-id]");
      await expect(edges).toHaveCount(4);

      // Dropped anywhere on the card, the line goes to a node inside
      const output = page.locator('[data-node-id="customer"] [data-handle-type="source"]');
      await dragTo(page, output, await centerOf(page.locator(card)));
      await expect(edges).toHaveCount(5);
      await expect(page.getByLabel(/Connection from customer to (notify|confirm)/)).toHaveCount(1);

      // And a line can start at the card
      const canvas = (await page.getByRole("application").boundingBox())!;
      await dragTo(page, page.locator(`${card} [data-handle-type="source"]`), {
        x: canvas.x + canvas.width / 2,
        y: canvas.y + 60,
      });
      await expect(page.getByRole("textbox", { name: "Search nodes" })).toBeFocused();
      await page.keyboard.type("http");
      await page.keyboard.press("Enter");
      await expect(edges).toHaveCount(6);
      await expect(page.locator(NODES)).toHaveCount(6);
    });

    test("should duplicate a group", async ({ page }) => {
      await groupMiddle(page);
      await page.keyboard.press("Control+d");
      await expect(page.locator(card)).toHaveCount(2);
      await expect(page.locator(NODES)).toHaveCount(7);
    });

    test("should show the run status of hidden nodes", async ({ page }) => {
      await groupMiddle(page);
      await page.getByRole("button", { name: "Run workflow" }).click();
      await expect(page.locator(card)).toContainText("Running");
      await expect(page.locator(card)).toContainText("Succeeded", { timeout: 10_000 });
    });
  });

  test("should not scroll the page when menus and the search open", async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 800 });
    await page.goto("/docs/components/node-editor");
    await page.waitForLoadState("networkidle");
    const editor = page.getByRole("application").nth(3);
    await expect(editor.locator("[data-edge-id]")).toHaveCount(2);
    await editor.evaluate((element) => element.scrollIntoView({ block: "center" }));
    const getScroll = () => page.evaluate(() => window.scrollY);
    const before = await getScroll();
    expect(before).toBeGreaterThan(500);

    const card = (await editor.locator("[data-group-id]").boundingBox())!;
    const archive = (await editor.locator('[data-node-id="archive"]').boundingBox())!;
    await page.mouse.move((card.x + card.width + archive.x) / 2, card.y + card.height / 2);
    await page.getByRole("button", { name: "Insert node" }).click();
    await expect(page.getByRole("textbox", { name: "Search nodes" })).toBeFocused();
    expect(await getScroll()).toBe(before);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await getScroll()).toBe(before);

    const output = editor.locator('[data-node-id="schedule"] [data-handle-type="source"]');
    const canvas = (await editor.boundingBox())!;
    await dragTo(page, output, { x: canvas.x + 400, y: canvas.y + 40 });
    await expect(page.getByRole("textbox", { name: "Search nodes" })).toBeFocused();
    expect(await getScroll()).toBe(before);
    await page.keyboard.press("Escape");

    await editor.locator("[data-group-id]").click({ button: "right" });
    await expect(page.getByRole("menuitem", { name: "Rename" })).toBeVisible();
    expect(await getScroll()).toBe(before);
    await page.getByRole("menuitem", { name: "Rename" }).click();
    await expect(page.getByRole("textbox", { name: "Group name" })).toBeFocused();
    expect(await getScroll()).toBe(before);
  });
});
