// Keyboard and mouse state for one frame: held keys, edge-triggered presses that a system consumes,
// the pointer position in canvas space and the buttons held. Nothing else in the game touches a DOM
// event, so the same state can be driven by a test.

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const input = {
    held,
    mouse: { x: 640, y: 360, inside: false },
    pointer: { x: 640, y: 360 },
    down: false,
    clicked: false,
    anyGesture: false,
    consume(code) {
      if (!pressed.has(code)) return false;
      pressed.delete(code);
      return true;
    },
    consumeClick() {
      if (!input.clicked) return false;
      input.clicked = false;
      return true;
    },
    endFrame() {
      pressed.clear();
      input.clicked = false;
    },
  };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!held.has(e.code)) pressed.add(e.code);
    held.add(e.code);
    input.anyGesture = true;
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());

  const toCanvas = (e) => {
    const r = canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * canvas.width;
    const y = ((e.clientY - r.top) / r.height) * canvas.height;
    return { x: Math.max(0, Math.min(canvas.width, x)), y: Math.max(0, Math.min(canvas.height, y)) };
  };
  canvas.addEventListener('pointermove', (e) => {
    const p = toCanvas(e);
    input.pointer = p;
    input.mouse = p;
    input.mouse.inside = true;
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 0) {
      input.down = true;
      input.clicked = true;
    }
    input.anyGesture = true;
    canvas.setPointerCapture?.(e.pointerId);
  });
  window.addEventListener('pointerup', () => {
    input.down = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  input.moveAxis = () => {
    let x = 0;
    let y = 0;
    if (held.has('KeyA') || held.has('ArrowLeft')) x -= 1;
    if (held.has('KeyD') || held.has('ArrowRight')) x += 1;
    if (held.has('KeyW') || held.has('ArrowUp')) y -= 1;
    if (held.has('KeyS') || held.has('ArrowDown')) y += 1;
    const len = Math.hypot(x, y) || 1;
    return { x: x / len, y: y / len };
  };
  return input;
}
