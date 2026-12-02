// Keyboard and pointer input for the race, kept apart from the world rules.
// The canvas is letterboxed to the window, so mouse pixels are mapped back
// into the 1280x480 playfield before the world ever sees them.
import { HEIGHT, WIDTH } from './config.js';

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.mouseX = WIDTH / 2;
    this.mouseY = HEIGHT / 2;
    this.up = false;
    this.down = false;
    this.left = false;
    this.right = false;
    this.pressed = new Set();
    this.clicked = false;

    const mapPointer = (event) => {
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(rect.width / WIDTH, rect.height / HEIGHT);
      const offX = (rect.width - WIDTH * scale) / 2;
      const offY = (rect.height - HEIGHT * scale) / 2;
      this.mouseX = (event.clientX - rect.left - offX) / scale;
      this.mouseY = (event.clientY - rect.top - offY) / scale;
    };
    canvas.addEventListener('pointermove', mapPointer);
    canvas.addEventListener('pointerdown', (event) => {
      this.clicked = true;
      mapPointer(event);
    });
    window.addEventListener('keydown', (event) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(event.key)) event.preventDefault();
      this.pressed.add(event.key);
      this.updateKeys(event.key, true);
    });
    window.addEventListener('keyup', (event) => this.updateKeys(event.key, false));
    window.addEventListener('blur', () => {
      this.up = this.down = this.left = this.right = false;
    });
  }

  updateKeys(key, down) {
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') this.left = down;
    if (key === 'ArrowRight' || key === 'd' || key === 'D') this.right = down;
    if (key === 'ArrowUp' || key === 'w' || key === 'W') this.up = down;
    if (key === 'ArrowDown' || key === 's' || key === 'S') this.down = down;
  }

  /** True once for a key pressed since the last check. */
  wasPressed(key) {
    if (this.pressed.has(key)) {
      this.pressed.delete(key);
      return true;
    }
    return false;
  }

  /** True once for a pointer press since the last check. */
  wasClicked() {
    if (this.clicked) {
      this.clicked = false;
      return true;
    }
    return false;
  }
}
