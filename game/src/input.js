// SUNSET GP — keyboard (and pointer) input. Arrow keys / WASD drive,
// Space drifts, Shift boosts, P pauses, R restarts, Enter/Space confirms.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'drift',
  ShiftLeft: 'boost', ShiftRight: 'boost',
};

/** Wire the page's keyboard and pointer; returns the live control state. */
export function createInput(canvas) {
  const held = new Set();
  let actions = 0;

  function onKeyDown(event) {
    const key = KEYMAP[event.code];
    if (key) {
      held.add(key);
      event.preventDefault();
    }
    if (event.code === 'Enter' || event.code === 'Space') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
  }

  function onKeyUp(event) {
    const key = KEYMAP[event.code];
    if (key) held.delete(key);
  }

  function onPointerDown() {
    actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);

  return {
    /** Driving control for this frame: throttle -1..1, steer -1..1, drift, boost. */
    control() {
      const throttle = (held.has('up') ? 1 : 0) + (held.has('down') ? -1 : 0);
      const steer = (held.has('left') ? -1 : 0) + (held.has('right') ? 1 : 0);
      return {
        throttle,
        steer,
        drift: held.has('drift'),
        boost: held.has('boost'),
      };
    },
    /** One-shot actions since the last call (confirm / pause / restart). */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
