import type { Page } from "@playwright/test";

export async function simulateKeyboard(page: Page, visibleHeight: number, { offsetTop = 16, offsetLeft = 0, scale = 1 } = {}) {
  await page.evaluate(({ visibleHeight, offsetTop, offsetLeft, scale }) => {
    const viewport = window.visualViewport!;
    Object.defineProperty(viewport, "height", { configurable: true, value: visibleHeight });
    Object.defineProperty(viewport, "width", { configurable: true, get: () => document.documentElement.clientWidth / scale });
    Object.defineProperty(viewport, "offsetTop", { configurable: true, value: offsetTop });
    Object.defineProperty(viewport, "offsetLeft", { configurable: true, value: offsetLeft });
    Object.defineProperty(viewport, "scale", { configurable: true, value: scale });
    window.dispatchEvent(new Event("scroll"));
    viewport.dispatchEvent(new Event("resize"));
  }, { visibleHeight, offsetTop, offsetLeft, scale });
}
