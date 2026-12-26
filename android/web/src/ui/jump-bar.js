// A row of buttons that scrolls a long list to one of its headings and stays on top while you scroll (user,
// 2026-12-25). Used by Settings › Hotkeys and the Collection's Packs and Relics pages.
//
// The list marks each heading with data-jump-target="<id>"; the bar goes before the list, in the same scrolling box.
// The button of the heading on show is highlighted by one IntersectionObserver, with no scroll listener.
import { scrollBox } from "./auto-more.js";

// Free space between the bar and the heading it scrolled to.
const HEADING_GAP_PX = 8;

// Markup of the bar. items: [{id, label, count}] in list order (count may be left out); name: its label for screen readers.
export const jumpBar = (items, name) =>
  `<nav class="jump-bar" aria-label="${name}">${items
    .map(
      ({ id, label, count }) =>
        `<button type="button" data-jump="${id}">${label}${count === undefined ? "" : ` <small>${count}</small>`}</button>`,
    )
    .join("")}</nav>`;

const buttons = (bar) => [...bar.querySelectorAll("[data-jump]")];
const heading = (bar, id) =>
  bar.parentElement?.querySelector(`[data-jump-target="${CSS.escape(id)}"]`);

// Highlights one button and keeps it in view inside a bar that scrolls sideways (phones).
function markCurrent(bar, id) {
  for (const button of buttons(bar)) {
    const current = button.dataset.jump === id;
    button.classList.toggle("active", current);
    if (current) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
    if (current && bar.scrollWidth > bar.clientWidth)
      bar.scrollLeft =
        button.offsetLeft - (bar.clientWidth - button.offsetWidth) / 2;
  }
}

// Scrolls the bar's list to a heading. Returns false when the list has no such heading (yet).
export function jumpTo(bar, id) {
  const target = heading(bar, id),
    box = scrollBox(bar) || document.scrollingElement;
  if (!target || !box) return false;
  // Twice: the first scroll also moves a bar that was not at the top yet.
  for (let pass = 0; pass < 2; pass++)
    box.scrollTop +=
      target.getBoundingClientRect().top -
      bar.getBoundingClientRect().bottom -
      HEADING_GAP_PX;
  markCurrent(bar, id);
  bar.dataset.jumped = "true";
  return true;
}

// Starts the highlight of a bar that was just drawn, and its clicks. Call it again after the list was redrawn.
// Returns a function that stops it.
export function watchJumpBar(bar) {
  if (!bar) return () => {};
  bar.onclick = (event) => {
    const button = event.target.closest("[data-jump]");
    if (button) jumpTo(bar, button.dataset.jump);
  };
  const first = buttons(bar)[0];
  if (first) markCurrent(bar, first.dataset.jump);
  if (typeof IntersectionObserver !== "function") return () => {};
  const root = scrollBox(bar),
    onShow = new Set();
  const observer = new IntersectionObserver(
    (entries) => {
      if (!bar.isConnected) return observer.disconnect();
      for (const entry of entries) {
        const id = entry.target.dataset.jumpTarget;
        if (entry.isIntersecting) onShow.add(id);
        else onShow.delete(id);
      }
      // The jump itself: its button is marked, also when the list ends before that heading reaches the top.
      if (bar.dataset.jumped) {
        delete bar.dataset.jumped;
        return;
      }
      const top = buttons(bar).find((button) =>
        onShow.has(button.dataset.jump),
      );
      if (top) markCurrent(bar, top.dataset.jump);
    },
    { root, rootMargin: "0px 0px -50% 0px" },
  );
  for (const button of buttons(bar)) {
    const target = heading(bar, button.dataset.jump);
    if (target) observer.observe(target);
  }
  return () => observer.disconnect();
}
