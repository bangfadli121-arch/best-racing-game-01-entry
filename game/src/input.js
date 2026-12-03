// Keyboard and mouse input. Keys are read live each frame; the mouse only
// matters on the title screen, where buttons are hit-tested against the
// rectangles the renderer publishes.

export function createInput() {
  const keys = new Set();
  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
    drift: false,
    pressed: new Set(), // keys pressed since the last frame
    mouse: { x: 0, y: 0, clicked: false },
  };

  function code(e) {
    return e.code;
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) input.pressed.add(e.code);
    keys.add(e.code);
    sync();
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    sync();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    sync();
  });

  function sync() {
    input.up = keys.has('KeyW') || keys.has('ArrowUp');
    input.down = keys.has('KeyS') || keys.has('ArrowDown');
    input.left = keys.has('KeyA') || keys.has('ArrowLeft');
    input.right = keys.has('KeyD') || keys.has('ArrowRight');
    input.drift = keys.has('Space');
  }

  return {
    state: input,
    endFrame() {
      input.pressed.clear();
      input.mouse.clicked = false;
    },
    attachCanvas(canvas, toGameCoords) {
      canvas.addEventListener('mousemove', (e) => {
        const r = canvas.getBoundingClientRect();
        const p = toGameCoords(e.clientX - r.left, e.clientY - r.top, r);
        input.mouse.x = p.x;
        input.mouse.y = p.y;
      });
      canvas.addEventListener('click', (e) => {
        const r = canvas.getBoundingClientRect();
        const p = toGameCoords(e.clientX - r.left, e.clientY - r.top, r);
        input.mouse.x = p.x;
        input.mouse.y = p.y;
        input.mouse.clicked = true;
      });
    },
  };
}
