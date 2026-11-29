import type { Locator } from "@playwright/test";
import { newBrowserContext } from "./support/browser-context";
import { expect, test, type Browser, type BrowserContext, type Page } from "./support/feature-test";

import { login } from "./support/auth";
import { e2eEmail, e2ePassword, webBase } from "./support/e2e-env";
import { ensureLearnerUser, ensureTeacherUser } from "./support/keycloak";
import { seedLearnerNavigationCourse } from "./support/seed-data";

const password = e2ePassword;

async function authenticatedPage(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await newBrowserContext(browser, { baseURL: webBase, hasTouch: true });
  return { context, page: await context.newPage() };
}

async function simulateKeyboard(page: Page, visibleHeight: number) {
  await page.evaluate((available) => {
    const viewport = window.visualViewport!;
    Object.defineProperty(viewport, "height", { configurable: true, value: available });
    Object.defineProperty(viewport, "offsetTop", { configurable: true, value: 16 });
    window.dispatchEvent(new Event("scroll"));
    viewport.dispatchEvent(new Event("resize"));
  }, visibleHeight);
}

async function targetGeometry(editor: Locator, marker?: string) {
  return editor.evaluate((surface, typed) => {
    const bounds = surface.getBoundingClientRect();
    let line = bounds;
    if (typed) {
      // WebKit can anchor the caret on an element boundary. The last typed
      // glyph independently locates its line without using the editor adapter.
      const walker = document.createTreeWalker(surface, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node && !node.textContent?.includes(typed)) node = walker.nextNode();
      if (!node) throw new Error("Typed text missing");
      const end = node.textContent!.indexOf(typed) + typed.length;
      const range = document.createRange();
      range.setStart(node, end - 1);
      range.setEnd(node, end);
      line = range.getBoundingClientRect();
    }
    const viewport = window.visualViewport!;
    const pane = surface.closest(".learner-task-workbench__main")!.getBoundingClientRect();
    const header = document.querySelector(".global-header")?.getBoundingClientRect();
    const upper = Math.max(bounds.top, pane.top, header?.bottom ?? 0, viewport.offsetTop);
    const lower = Math.min(bounds.bottom, pane.bottom, viewport.offsetTop + viewport.height);
    return { bottom: line.bottom, height: line.height, visible: line.height > 0 && line.top >= upper - 1 && line.bottom <= lower + 1 };
  }, marker);
}

async function dragDivider(page: Page, divider: Locator, ratio: number) {
  const { x, y, destination } = await divider.evaluate((element, value) => {
    const grip = element.getBoundingClientRect();
    const desk = element.parentElement!.getBoundingClientRect();
    const y = (Math.max(0, grip.top) + Math.min(window.innerHeight, grip.bottom)) / 2;
    return { x: grip.left + grip.width / 2, y, destination: desk.left + desk.width * value / 100 };
  }, ratio);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(destination, y);
  await page.mouse.up();
  await expect(divider).toHaveAttribute("aria-valuenow", String(ratio));
  // Wait for observer delivery and the layout frame it schedules.
  await page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
}

async function withTaskEditor(browser: Browser, run: (page: Page, editor: Locator) => Promise<void>) {
  const teacherEmail = e2eEmail("teacher");
  const learnerEmail = e2eEmail("learner");
  await ensureTeacherUser(teacherEmail, password);
  await ensureLearnerUser(learnerEmail, password);
  const teacher = await authenticatedPage(browser);
  const learner = await authenticatedPage(browser);
  const { page } = learner;
  try {
    await login(teacher.page, teacherEmail, password);
    await login(page, learnerEmail, password);
    const seeded = await seedLearnerNavigationCourse(teacher.page, page, "Sichtbare Schreibzeile");
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto(`/learning/courses/${seeded.courseId}/units/${seeded.unitId}`);
    await page.getByRole("button", { name: /Grundlagen/ }).click();
    await page.locator(`#task-row-${seeded.taskId}`).getByRole("button", { name: /beginnen/ }).click();
    await run(page, page.locator('.learning-markdown-editor [contenteditable="true"]'));
  } finally {
    await learner.context.close();
    await teacher.context.close();
  }
}

test("@feature-acceptance keeps the learner's writing line above the keyboard", async ({ browser }) => {
  await withTaskEditor(browser, async (page, editor) => {
    const divider = page.getByRole("separator", { name: "Spaltenbreite anpassen" });
    await divider.press("Home");
    const formatting = page.getByRole("button", { name: /Formatierung/ });
    await expect(formatting).toBeHidden();
    await divider.press("End");
    await expect(formatting).toBeVisible();
    const paragraphFormat = page.getByRole("combobox", { name: "Absatzformat" });
    await formatting.focus();
    await dragDivider(page, divider, 24);
    await expect(paragraphFormat).toBeFocused();
    await expect(formatting).toBeHidden();
    const label = "Quelle";
    await editor.pressSequentially(label);
    for (let i = 0; i < label.length; i++) await editor.press("Shift+ArrowLeft");
    await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe("Quelle");
    await expect(formatting).toBeHidden();
    await page.getByRole("button", { name: "Link", exact: true }).click();
    const address = page.getByLabel("Link-Adresse");
    await address.focus();
    await expect(address).toBeFocused();
    const beforeKeyboard = await targetGeometry(address);
    expect(beforeKeyboard.visible).toBe(true);
    await simulateKeyboard(page, Math.min(330, Math.floor(beforeKeyboard.bottom) - 48));
    await expect(formatting).toHaveAttribute("aria-expanded", "true");
    await expect.poll(async () => (await targetGeometry(address)).visible).toBe(true);
    await expect(address).toBeFocused();
    const pan = (top: number) => address.evaluate(async (field, offset) => {
      const viewport = window.visualViewport!;
      const pane = field.closest(".learner-task-workbench__main")!;
      const previous = pane.scrollTop;
      Object.defineProperty(viewport, "offsetTop", { configurable: true, value: offset });
      viewport.dispatchEvent(new Event("scroll"));
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      const root = field.closest(".learning-markdown-editor")!;
      const headerBottom = document.querySelector(".global-header")!.getBoundingClientRect().bottom;
      const visibleTop = Math.max(offset, headerBottom);
      const surface = root.querySelector('[contenteditable="true"]')!;
      return {
        renderedHeight: surface.getBoundingClientRect().height,
        availableHeight: offset + viewport.height - visibleTop,
        margin: parseFloat(getComputedStyle(root).marginBottom),
        needed: Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop),
        scroll: pane.scrollTop,
        // Shrinking the spacer can put the previous position beyond the new scroll limit.
        reachable: Math.min(previous, pane.scrollHeight - pane.clientHeight)
      };
    }, top);
    const down = await pan((await targetGeometry(address)).bottom + 1);
    expect(down.renderedHeight).toBeLessThanOrEqual(down.availableHeight + 1);
    expect(down.margin).toBeCloseTo(down.needed, 1);
    expect(Math.abs(down.scroll - down.reachable)).toBeLessThanOrEqual(1);
    const up = await pan(0);
    expect(up.renderedHeight).toBeLessThanOrEqual(up.availableHeight + 1);
    expect(up.margin).toBeCloseTo(up.needed, 1);
    expect(Math.abs(up.scroll - up.reachable)).toBeLessThanOrEqual(1);
    expect((await targetGeometry(address)).visible).toBe(false);
    await expect(address).toBeFocused();
    const url = "https://example.org/quelle";
    await address.fill(url);
    await expect.poll(async () => (await targetGeometry(address)).visible).toBe(true);
    await page.getByRole("button", { name: "Übernehmen" }).click();
    await expect(editor.getByRole("link", { name: "Quelle" })).toHaveAttribute("href", url);
    await formatting.click();
    await formatting.focus();
    await simulateKeyboard(page, 884);
    await expect(formatting).toBeHidden();
    await expect(paragraphFormat).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Fett" })).toBeFocused();
    await editor.fill("Textzeile ".repeat(150));
    for (const [width, height, visibleHeight] of [[1024, 768, 330], [768, 1024, 500], [375, 667, 290]]) {
      await page.setViewportSize({ width, height });
      await simulateKeyboard(page, visibleHeight);
      await editor.press("End");
      await editor.press("Enter");
      const marker = `Schreibzeile ${width}`;
      await editor.pressSequentially(marker);
      await expect(editor).toBeFocused();
      await expect.poll(async () => (await targetGeometry(editor, marker)).visible).toBe(true);
      if (width === 1024) {
        // Put the visible viewport edge just below the caret, then move it above
        // the old caret position. No focus, selection or input action follows.
        await page.evaluate(() => new Promise(requestAnimationFrame));
        const before = await targetGeometry(editor, marker);
        const edge = Math.ceil(before.bottom) - 16 + 2;
        await simulateKeyboard(page, edge);
        await page.evaluate(() => new Promise(requestAnimationFrame));
        const atEdge = await targetGeometry(editor, marker);
        expect(atEdge.visible).toBe(true);
        // Allow the toolbar layout to settle within one glyph of the lower edge.
        expect(edge + 16 - atEdge.bottom).toBeLessThan(atEdge.height);
        // The upcoming keyboard edge must actually cross the visible glyph.
        expect(atEdge.bottom).toBeGreaterThan(edge - 50 + 16);
        await simulateKeyboard(page, edge - 50);
        await expect.poll(async () => (await targetGeometry(editor, marker)).visible).toBe(true);
      }
      // Reading with Shift held must survive releasing the modifier.
      await page.keyboard.down("Shift");
      expect(await editor.evaluate(async (surface) => {
        // Let the previous keystroke finish its scheduled caret adjustment.
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
        surface.scrollTop = 0;
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
        return surface.scrollTop;
      })).toBe(0);
      await page.keyboard.up("Shift");
      await page.evaluate(() => new Promise(requestAnimationFrame));
      expect(await editor.evaluate(surface => surface.scrollTop)).toBe(0);
      await simulateKeyboard(page, visibleHeight + 40);
      await editor.evaluate(() => new Promise(requestAnimationFrame));
      expect(await editor.evaluate(surface => surface.scrollTop)).toBe(0);
    }
    await expect(page.getByRole("button", { name: /Formatierung/ })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Entwurf gespeichert – noch nicht abgegeben" }).first()).toBeVisible();
    await page.evaluate(() => {
      const viewport = window.visualViewport!;
      Reflect.deleteProperty(viewport, "height");
      Reflect.deleteProperty(viewport, "offsetTop");
      viewport.dispatchEvent(new Event("resize"));
    });
    await expect(editor).toBeFocused();
    await page.reload();
    await expect(editor).toContainText("Schreibzeile 375");

    await page.setViewportSize({ width: 1600, height: 900 });
    await divider.press("Home");
    await editor.fill("Ein längerer Antworttext mit mehreren Zeilen. ".repeat(60));
    const marker = "Textende";
    await editor.pressSequentially(marker);
    await expect.poll(async () => (await targetGeometry(editor, marker)).visible).toBe(true);
    await dragDivider(page, divider, 65);
    await expect(editor).toBeFocused();
    await expect.poll(async () => (await targetGeometry(editor, marker)).visible).toBe(true);

    await dragDivider(page, divider, 24);
    await editor.evaluate(surface => { surface.scrollTop = 0; });
    await expect.poll(async () => (await targetGeometry(editor, marker)).visible).toBe(false);
    await dragDivider(page, divider, 65);
    await expect(editor).toBeFocused();
    expect(await editor.evaluate(surface => surface.scrollTop)).toBe(0);
    expect((await targetGeometry(editor, marker)).visible).toBe(false);

  });
});

test("@feature-detail keeps a table cell visible when the wide toolbar wraps", async ({ browser }) => {
  await withTaskEditor(browser, async (page, editor) => {
    const divider = page.getByRole("separator", { name: "Spaltenbreite anpassen" });
    const formatting = page.getByRole("button", { name: /Formatierung/ });
    await divider.press("Home");
    await editor.fill("Tabelle");
    await editor.press("Enter");
    await page.getByRole("button", { name: "Tabelle", exact: true }).click();
    const cell = editor.locator("th, td").first();
    await cell.click();
    await page.keyboard.insertText("Z");
    await expect(cell).toHaveText("Z");
    await expect(page.getByRole("button", { name: "Spalte +" })).toBeVisible();
    await editor.evaluate(surface => { surface.closest<HTMLElement>(".learning-markdown-editor")!.style.width = "630px"; });
    await expect(formatting).toBeVisible();
    const initial = await targetGeometry(editor, "Z");
    await editor.evaluate((surface, bottom) => {
      const pane = surface.closest<HTMLElement>(".learner-task-workbench__main")!;
      pane.style.height = (bottom - pane.getBoundingClientRect().top + 4) + "px";
    }, initial.bottom);
    await expect.poll(async () => (await targetGeometry(editor, "Z")).visible).toBe(true);
    await editor.evaluate(surface => { surface.closest<HTMLElement>(".learning-markdown-editor")!.style.width = "700px"; });
    await expect(page.getByRole("button", { name: "Spalte +" })).toBeVisible();
    await expect.poll(async () => (await targetGeometry(editor, "Z")).visible).toBe(true);
  });
});
