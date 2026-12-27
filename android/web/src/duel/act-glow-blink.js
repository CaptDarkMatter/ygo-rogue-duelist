// The blink of the activation glow (perf, smoke test 2026-12-25). Zones, hand cards and the chain orb that can be
// used now glow (styles/mobile/_44-draft-host.scss) and the glow swaps between a strong and a softer state. That
// was a box-shadow CSS animation: box-shadow cannot run on the compositor, so the browser restyled every glowing
// element on every animation frame (about 80 times a second) to show two states, about 650 ms/s of main thread at
// 4x CPU throttling with five glowing zones. Now one class on <html>, "act-dim", is switched once per state, which
// restyles only the glowing elements, once. The look is the same: the old animation (1 s, steps(2), alternate,
// slowed by animation-speed.js) also showed each state for one second times presentationScale.
// renderDuel() in mobile.js calls wakeActGlowBlink(); the timer stops by itself once no duel is on screen.
const DIM_CLASS = "act-dim";
const STATE_MS = 1000;
let timer = 0;

// One state change; stops when the duel has left the screen. A hidden page is skipped (nothing is drawn).
function tick() {
  const root = document.documentElement;
  if (!document.querySelector(".duel")) {
    clearInterval(timer);
    timer = 0;
    root.classList.remove(DIM_CLASS);
    return;
  }
  if (!document.hidden) root.classList.toggle(DIM_CLASS);
}

// Starts the blink if it is not running. Cheap to call on every duel render.
export function wakeActGlowBlink() {
  if (timer) return;
  timer = setInterval(
    tick,
    STATE_MS * (Number(globalThis.presentationScale) || 1),
  );
}
