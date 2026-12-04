import type { Terminal } from "@xterm/xterm";

/** Keep xterm's native selection for copying, but paint only the occupied cells.
 * xterm's DOM renderer otherwise fills every blank row between the endpoints. */
export function installTerminalSelectionHighlight(terminal: Terminal, container: HTMLElement): () => void {
  const screen = terminal.element?.querySelector<HTMLElement>(".xterm-screen");
  const nativeSelection = screen?.querySelector<HTMLElement>(".xterm-selection");
  if (!screen || !nativeSelection) return () => {};

  const highlight = document.createElement("div");
  highlight.className = "slc-terminal-selection";
  highlight.setAttribute("aria-hidden", "true");
  screen.appendChild(highlight);
  container.classList.add("slc-terminal-selection-active");

  let frame = 0;
  const draw = () => {
    frame = 0;
    const selection = terminal.getSelectionPosition();
    const buffer = terminal.buffer.active;
    const firstRow = screen.querySelector<HTMLElement>(".xterm-rows > div");
    const screenWidth = firstRow?.offsetWidth ?? 0;
    const screenHeight = firstRow?.offsetHeight ?? 0;
    if (!selection || !screenWidth || !screenHeight || !terminal.cols || !terminal.rows) {
      highlight.replaceChildren();
      return;
    }

    // xterm returns zero-based buffer coordinates (despite the 1-based public typing).
    const start = selection.start;
    const end = selection.end;
    const first = Math.max(start.y, buffer.viewportY);
    const last = Math.min(end.y, buffer.viewportY + terminal.rows - 1);
    const cellWidth = screenWidth / terminal.cols;
    const cellHeight = screenHeight;
    const fragment = document.createDocumentFragment();

    for (let row = first; row <= last; row += 1) {
      const line = buffer.getLine(row);
      if (!line) continue;
      const from = row === start.y ? start.x : 0;
      const to = row === end.y ? end.x : terminal.cols;
      let left = -1;
      let right = -1;
      for (let col = Math.max(0, from); col < Math.min(to, terminal.cols); col += 1) {
        const cell = line.getCell(col);
        if (cell && cell.getWidth() > 0 && cell.getChars().trim()) {
          if (left < 0) left = col;
          right = Math.min(terminal.cols, col + cell.getWidth());
        }
      }
      if (left < 0) continue;
      const rect = document.createElement("div");
      rect.style.left = `${left * cellWidth}px`;
      rect.style.top = `${(row - buffer.viewportY) * cellHeight}px`;
      rect.style.width = `${(right - left) * cellWidth}px`;
      rect.style.height = `${cellHeight}px`;
      fragment.appendChild(rect);
    }
    highlight.replaceChildren(fragment);
  };

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(draw);
  };
  const observer = new MutationObserver(schedule);
  observer.observe(nativeSelection, { childList: true });
  const selectionChanged = terminal.onSelectionChange(schedule);
  const scrolled = terminal.onScroll(schedule);
  const resized = terminal.onResize(schedule);
  const rendered = terminal.onRender(schedule);
  const onPointerUp = () => {
    cancelAnimationFrame(frame);
    draw();
    if (terminal.getSelectionPosition() && !highlight.childElementCount) {
      terminal.clearSelection();
    }
  };
  window.addEventListener("pointerup", onPointerUp);
  schedule();

  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    selectionChanged.dispose();
    scrolled.dispose();
    resized.dispose();
    rendered.dispose();
    window.removeEventListener("pointerup", onPointerUp);
    highlight.remove();
    container.classList.remove("slc-terminal-selection-active");
  };
}
