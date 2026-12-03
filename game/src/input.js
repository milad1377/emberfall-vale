// Emberfall Vale — input: keyboard and mouse, one place for every binding.
// The game reads this object each frame; nothing else touches the DOM events.

export function createInput() {
  return {
    up: false, down: false, left: false, right: false,
    gather: false, attack: false,
    mouseX: 0, mouseY: 0, mouseDown: false,
    pressed: new Set(), // keys pressed since the last frame was consumed
  };
}

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  KeyE: 'gather',
};

export function bindInput(input, canvas, handlers) {
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const dir = KEYMAP[e.code];
    if (dir) { input[dir] = true; e.preventDefault(); }
    input.pressed.add(e.code);
    if (e.code === 'Space') { input.attack = true; e.preventDefault(); }
    handlers.onKey?.(e.code);
  });
  window.addEventListener('keyup', (e) => {
    const dir = KEYMAP[e.code];
    if (dir) input[dir] = false;
    if (e.code === 'Space') input.attack = false;
  });
  canvas.addEventListener('mousedown', (e) => {
    input.mouseDown = true;
    input.mouseX = e.clientX; input.mouseY = e.clientY;
    input.attack = true;
    handlers.onClick?.(e.clientX, e.clientY);
  });
  window.addEventListener('mouseup', () => { input.mouseDown = false; input.attack = false; });
  canvas.addEventListener('mousemove', (e) => { input.mouseX = e.clientX; input.mouseY = e.clientY; });
  window.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = false;
    input.gather = false; input.attack = false;
  });
}

/** Consume a one-shot key press (menu keys, crafting, eating). */
export function wasPressed(input, code) {
  if (input.pressed.has(code)) { input.pressed.delete(code); return true; }
  return false;
}

export function endFrameInput(input) {
  input.pressed.clear();
}
