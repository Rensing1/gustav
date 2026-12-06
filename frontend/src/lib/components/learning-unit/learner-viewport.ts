/** Visible layout coordinates shared by the learner's writing surfaces. */
export function visibleWindow() {
  const viewport = window.visualViewport;
  const top = viewport?.offsetTop ?? 0;
  return {
    top: Math.max(top, document.querySelector(".global-header")?.getBoundingClientRect().bottom ?? top),
    bottom: top + (viewport?.height ?? window.innerHeight)
  };
}

/** Observe layout and keyboard changes, including Safari panning its visual viewport. */
export function observeLearnerViewport(root: HTMLElement, resize: () => void, pan = resize) {
  const viewport = window.visualViewport;
  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
  observer?.observe(root);
  viewport?.addEventListener("resize", resize);
  viewport?.addEventListener("scroll", pan);
  window.addEventListener("resize", resize);
  return () => {
    observer?.disconnect();
    viewport?.removeEventListener("resize", resize);
    viewport?.removeEventListener("scroll", pan);
    window.removeEventListener("resize", resize);
  };
}
