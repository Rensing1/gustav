import { expect, it, vi } from "vitest";
import { revealDistance, watchLearnerEditor } from "./learner-editor-viewport";

it("reveals a clipped line in either direction and leaves visible lines alone", () => {
  expect(revealDistance(90, 112, 100, 300)).toBe(-10);
  expect(revealDistance(285, 308, 100, 300)).toBe(8);
  expect(revealDistance(110, 138, 100, 300)).toBe(0);
});

it("uses the editor width and releases keyboard space while focus stays in the field", async () => {
  const root = document.createElement("div");
  const textarea = root.appendChild(document.createElement("textarea"));
  document.body.append(root);
  let width = 400;
  Object.defineProperty(root, "clientWidth", { get: () => width });
  const viewport = Object.assign(new EventTarget(), { height: 300, offsetTop: 20 });
  vi.stubGlobal("visualViewport", viewport);
  document.documentElement.style.fontSize = "16px";
  const compact = vi.fn();
  const stop = watchLearnerEditor(root, compact);
  try {
    textarea.focus();
    await new Promise(requestAnimationFrame);
    expect(compact).toHaveBeenLastCalledWith(true);
    expect(parseFloat(root.style.marginBlockEnd)).toBe(window.innerHeight - 320);
    viewport.height = window.innerHeight;
    viewport.offsetTop = 0;
    viewport.dispatchEvent(new Event("resize"));
    await new Promise(requestAnimationFrame);
    expect(compact).toHaveBeenLastCalledWith(true);
    for (const nextWidth of [800, 400]) {
      width = nextWidth;
      window.dispatchEvent(new Event("resize"));
      await new Promise(requestAnimationFrame);
      expect(compact).toHaveBeenLastCalledWith(width === 400);
    }
    expect(root.style.marginBlockEnd).toBe("0px");
    expect(document.activeElement).toBe(textarea);
  } finally {
    stop();
    root.remove();
    document.documentElement.style.removeProperty("font-size");
    vi.unstubAllGlobals();
  }
});

it.each(["window resize", "visualViewport resize", "Shift release"])("preserves reading scroll on %s", async (source) => {
  const field = document.createElement("div");
  field.setAttribute("contenteditable", "true");
  field.tabIndex = 0;
  Object.defineProperty(field, "isContentEditable", { value: true });
  const root = document.body.appendChild(document.createElement("div"));
  root.append(field);
  const viewport = Object.assign(new EventTarget(), { height: 400, offsetTop: 0 });
  vi.stubGlobal("visualViewport", viewport);
  const target = source === "window resize" ? window : viewport;
  vi.spyOn(field, "getBoundingClientRect").mockImplementation(() => new DOMRect(0, 0, 400, viewport.height));
  const bounds = () => ({ top: 720 - field.scrollTop, bottom: 740 - field.scrollTop });
  const stop = watchLearnerEditor(root, () => {}, bounds);
  try {
    field.focus();
    await new Promise(requestAnimationFrame);
    expect(field.scrollTop).toBe(340);
    field.scrollTop = 0;
    field.dispatchEvent(new Event("scroll"));
    if (source === "Shift release") {
      field.dispatchEvent(new KeyboardEvent("keyup", { key: "Shift", bubbles: true }));
      await new Promise(requestAnimationFrame);
      expect(field.scrollTop).toBe(0);

      // Moving the insertion point without inserting text should resume following.
      const text = field.appendChild(document.createTextNode("Antwort"));
      document.getSelection()!.collapse(text, 1);
      document.dispatchEvent(new Event("selectionchange"));
      await new Promise(requestAnimationFrame);
      expect(bounds().bottom).toBe(400);
      return;
    }
    viewport.height += 40;
    target.dispatchEvent(new Event("resize"));
    await new Promise(requestAnimationFrame);
    expect(field.scrollTop).toBe(0);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise(requestAnimationFrame);
    expect(bounds().bottom).toBe(440);
    viewport.height -= 40;
    target.dispatchEvent(new Event("resize"));
    await new Promise(requestAnimationFrame);
    expect(bounds().bottom).toBe(400);

    // Keyboard geometry can change before the browser delivers the resize event.
    field.scrollTop += 20;
    field.dispatchEvent(new Event("scroll"));
    expect(bounds().bottom).toBe(380);
    viewport.height = 320;
    field.dispatchEvent(new Event("scroll"));
    target.dispatchEvent(new Event("resize"));
    await new Promise(requestAnimationFrame);
    expect(bounds().bottom).toBe(320);
  } finally {
    stop();
    root.remove();
    vi.unstubAllGlobals();
  }
});

it("lets a learner pan away from a focused URL field until the next input", async () => {
  const root = document.body.appendChild(document.createElement("div"));
  const address = root.appendChild(document.createElement("input"));
  address.type = "url";
  vi.spyOn(address, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 120, 240, 32));
  const viewport = Object.assign(new EventTarget(), { height: 400, offsetTop: 0 });
  vi.stubGlobal("visualViewport", viewport);
  vi.stubGlobal("innerHeight", 768);
  const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
  const stop = watchLearnerEditor(root, () => {});
  try {
    address.focus();
    await new Promise(requestAnimationFrame);
    expect(root.style.marginBlockEnd).toBe("368px");
    viewport.offsetTop = 200;
    viewport.dispatchEvent(new Event("scroll"));
    await new Promise(requestAnimationFrame);
    expect(scrollBy).not.toHaveBeenCalled();
    expect(root.style.marginBlockEnd).toBe("168px");
    viewport.height = 320;
    viewport.dispatchEvent(new Event("resize"));
    await new Promise(requestAnimationFrame);
    expect(scrollBy).not.toHaveBeenCalled();
    address.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise(requestAnimationFrame);
    expect(scrollBy).toHaveBeenCalledWith(0, -80);
  } finally {
    stop();
    root.remove();
    scrollBy.mockRestore();
    vi.unstubAllGlobals();
  }
});

it("fits the writing surface below the header in both pan directions while reading", async () => {
  const header = document.body.appendChild(document.createElement("header"));
  header.className = "global-header";
  vi.spyOn(header, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 600, 80));
  const pane = document.body.appendChild(document.createElement("div"));
  pane.className = "learner-task-workbench__main";
  const root = pane.appendChild(document.createElement("div"));
  const field = root.appendChild(document.createElement("div"));
  field.setAttribute("contenteditable", "true");
  Object.defineProperty(field, "isContentEditable", { value: true });
  field.tabIndex = 0;
  const viewport = Object.assign(new EventTarget(), { height: 300, offsetTop: 100 });
  vi.stubGlobal("visualViewport", viewport);
  document.documentElement.style.fontSize = "16px";
  vi.spyOn(field, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 100, 600, 300));
  const scroll = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
  const stop = watchLearnerEditor(root, () => {}, () => ({ top: 620 - field.scrollTop, bottom: 640 - field.scrollTop }));
  try {
    field.focus();
    await new Promise(requestAnimationFrame);
    expect(root.style.getPropertyValue("--writing-height")).toBe("292px");
    field.scrollTop = 30;
    pane.scrollTop = 10;
    field.dispatchEvent(new Event("scroll"));
    scroll.mockClear();
    for (const [top, expected] of [[0, 212], [100, 292]]) {
      viewport.offsetTop = top;
      viewport.dispatchEvent(new Event("scroll"));
      await new Promise(requestAnimationFrame);
      expect(root.style.getPropertyValue("--writing-height")).toBe(expected + "px");
      expect(field.scrollTop).toBe(30);
      expect(pane.scrollTop).toBe(10);
      expect(scroll).not.toHaveBeenCalled();
    }
  } finally {
    stop();
    scroll.mockRestore();
    pane.remove();
    header.remove();
    document.documentElement.style.removeProperty("font-size");
    vi.unstubAllGlobals();
  }
});
