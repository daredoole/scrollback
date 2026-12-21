type Child = Node | string | null | undefined | false;

/** Tiny element builder. Text always goes through textContent, so data can never inject HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'class') el.className = value;
    else el.setAttribute(key, value);
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    el.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return el;
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export function animateNumber(
  el: HTMLElement,
  to: number,
  format: (n: number) => string,
  durationMs = 1400,
): void {
  if (prefersReducedMotion() || durationMs <= 0) {
    el.textContent = format(to);
    return;
  }
  const start = performance.now();
  // WebKit can stop delivering frames mid-count. Finish on the clock as
  // well, and ignore any stale frame delivered after the deadline.
  let finished = false;
  const deadline = setTimeout(() => {
    finished = true;
    el.textContent = format(to);
  }, durationMs);
  const step = (now: number): void => {
    if (finished) return;
    const t = Math.min(1, Math.max(0, now - start) / durationMs);
    const eased = 1 - Math.pow(1 - t, 4);
    el.textContent = format(to * eased);
    if (t < 1 && el.isConnected) requestAnimationFrame(step);
    else clearTimeout(deadline);
  };
  el.textContent = format(0);
  requestAnimationFrame(step);
}
