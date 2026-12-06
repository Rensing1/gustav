import type { Page } from "@playwright/test";

export async function simulateKeyboard(page: Page, visibleHeight: number, offsetTop = 16) {
  await page.evaluate(({ visibleHeight, offsetTop }) => {
    const viewport = window.visualViewport!;
    Object.defineProperty(viewport, "height", { configurable: true, value: visibleHeight });
    Object.defineProperty(viewport, "offsetTop", { configurable: true, value: offsetTop });
    window.dispatchEvent(new Event("scroll"));
    viewport.dispatchEvent(new Event("resize"));
  }, { visibleHeight, offsetTop });
}
