/** Smallest scroll that puts a line between two visible edges. */
export function revealDistance(start: number, end: number, top: number, bottom: number) {
  if (start < top) return start - top;
  return Math.max(0, end - bottom);
}

/** Fit the learner's writing surface to the visible window while preserving manual reading scroll. */
export function watchLearnerEditor(
  root: HTMLElement,
  setCompact: (compact: boolean) => void | Promise<void>,
  caretBounds?: () => { top: number; bottom: number } | undefined
) {
  const viewport = window.visualViewport;
  const pane = root.closest<HTMLElement>(".learner-task-workbench__main");
  const header = document.querySelector(".global-header");
  let frame = 0;
  let reveal = false;
  let targetWasVisible = false;
  let measured = size();

  function size() {
    return { width: root.clientWidth, height: viewport?.height ?? window.innerHeight };
  }

  function sizeChanged(current: ReturnType<typeof size>) {
    return current.width !== measured.width || current.height !== measured.height;
  }

  function activeTarget() {
    const field = document.activeElement;
    if (!(field instanceof HTMLElement) || !root.contains(field)) return;
    if (!field.matches('[contenteditable="true"], textarea, input[type="url"]')) return;
    if (field.isContentEditable && document.getSelection()?.isCollapsed === false) return;
    // ProseMirror also resolves empty paragraphs, where a DOM Range can have zero height.
    const bounds = () => (field.isContentEditable && caretBounds?.()) || field.getBoundingClientRect();
    return { field, bounds };
  }

  function visibleWindow() {
    const top = viewport?.offsetTop ?? 0;
    return {
      top: Math.max(top, header?.getBoundingClientRect().bottom ?? top),
      bottom: top + (viewport?.height ?? window.innerHeight)
    };
  }

  function visiblePane(windowBox: { top: number; bottom: number }) {
    const box = pane?.getBoundingClientRect() ?? windowBox;
    return { top: Math.max(windowBox.top, box.top), bottom: Math.min(windowBox.bottom, box.bottom) };
  }

  function rememberVisibility() {
    // A scroll with new viewport bounds cannot tell us whether the target was visible before resize.
    if (sizeChanged(size())) return;
    const target = activeTarget();
    targetWasVisible = false;
    if (!target) return;
    const box = target.field.getBoundingClientRect();
    const line = target.bounds();
    const paneBox = visiblePane(visibleWindow());
    targetWasVisible = line.top >= Math.max(box.top, paneBox.top) - 1
      && line.bottom <= Math.min(box.bottom, paneBox.bottom) + 1;
  }

  function viewportScrolled() {
    // Record manual reading before a possible resize in the same frame.
    rememberVisibility();
    schedule();
  }

  async function update() {
    frame = 0;
    const current = size();
    const { width, height } = current;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (sizeChanged(current)) {
      reveal ||= targetWasVisible;
      measured = current;
    }
    await setCompact(width <= 40 * rem || height < 24 * rem);
    // A newer scheduled frame owns the pending reveal if focus or size changed during render.
    if (frame || !root.isConnected) return;
    const { top: visibleTop, bottom } = visibleWindow();
    const controls = root.querySelector("fieldset");
    const toggle = root.querySelector(".learning-markdown-editor__format-toggle");
    const toolbarHeight = (controls?.getBoundingClientRect().height ?? 0) + (toggle?.getBoundingClientRect().height ?? 0);
    const paneHeight = pane && pane.scrollHeight > pane.clientHeight ? pane.clientHeight : height;
    const writingSpace = Math.max(rem, Math.min(bottom - visibleTop, paneHeight) - 8);
    // In a short window the toolbar can scroll away to leave room for the text.
    const available = Math.min(writingSpace, Math.max(6 * rem, writingSpace - toolbarHeight));
    const readingPosition = !reveal && pane ? pane.scrollTop : undefined;
    root.style.setProperty("--writing-height", available + "px");
    // Reserve the portion below the visible window while an editor control has focus.
    root.style.marginBlockEnd = root.contains(document.activeElement) ? Math.max(0, window.innerHeight - bottom) + "px" : "";
    // WebKit may clamp the pane while applying the two layout changes. Restore
    // the reading position within the final scroll range.
    if (pane && readingPosition !== undefined && pane.scrollTop !== readingPosition) pane.scrollTop = readingPosition;
    const target = reveal && activeTarget();
    reveal = false;
    if (!target) {
      rememberVisibility();
      return;
    }
    const { field, bounds } = target;
    if (field.isContentEditable) {
      const line = bounds();
      const box = field.getBoundingClientRect();
      field.scrollTop += revealDistance(line.top, line.bottom, box.top, box.bottom);
    }
    if (pane && pane.scrollHeight > pane.clientHeight) {
      const line = bounds();
      const clipped = visiblePane({ top: visibleTop, bottom });
      const box = clipped.bottom > clipped.top ? clipped : pane.getBoundingClientRect();
      const delta = revealDistance(line.top, line.bottom, box.top, box.bottom);
      if (delta) pane.scrollTop += delta;
    }
    const line = bounds();
    const delta = revealDistance(line.top, line.bottom, visibleTop, bottom);
    if (delta) window.scrollBy(0, delta);
    rememberVisibility();
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  function editing() {
    reveal = true;
    schedule();
  }
  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
  observer?.observe(root);
  // Navigation keys, taps and assistive input all report native selection changes.
  // A key release on its own carries no information about the caret.
  function selectionChanged() {
    const field = document.activeElement;
    const selection = document.getSelection();
    if (field instanceof HTMLElement && field.isContentEditable && root.contains(field)
        && selection?.isCollapsed && field.contains(selection.focusNode)) {
      editing();
    }
  }
  document.addEventListener("selectionchange", selectionChanged);
  const events = ["input", "focusin"];
  events.forEach(event => root.addEventListener(event, editing));
  root.addEventListener("focusout", schedule);
  window.addEventListener("scroll", rememberVisibility, true);
  viewport?.addEventListener("resize", schedule);
  viewport?.addEventListener("scroll", viewportScrolled);
  window.addEventListener("resize", schedule);
  schedule();
  return () => {
    observer?.disconnect();
    cancelAnimationFrame(frame);
    frame = -1; // Invalidate a pending render acknowledgement on teardown.
    document.removeEventListener("selectionchange", selectionChanged);
    events.forEach(event => root.removeEventListener(event, editing));
    root.removeEventListener("focusout", schedule);
    window.removeEventListener("scroll", rememberVisibility, true);
    viewport?.removeEventListener("resize", schedule);
    viewport?.removeEventListener("scroll", viewportScrolled);
    window.removeEventListener("resize", schedule);
  };
}
