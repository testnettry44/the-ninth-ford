// input.js — translates mouse and keyboard events into controller calls.
// The game is fully playable both ways: click to move and strike, or drive
// the gold cursor with arrows/WASD and confirm with Enter.

import { pixelToTile } from './render.js';
import { unlockAudio } from './audio.js';

export function attachInput(canvas, controller) {
  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      px: (event.clientX - rect.left) * (canvas.width / rect.width),
      py: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  canvas.addEventListener('mousemove', (event) => {
    const { px, py } = toCanvas(event);
    controller.hover(px, py, pixelToTile(px, py));
  });

  canvas.addEventListener('mousedown', (event) => {
    unlockAudio();
    const { px, py } = toCanvas(event);
    controller.click(px, py, pixelToTile(px, py));
  });

  canvas.addEventListener('mouseleave', () => controller.hover(-1, -1, { x: -1, y: -1 }));

  window.addEventListener('keydown', (event) => {
    const handled = controller.key(event.key, event);
    if (handled) event.preventDefault();
  });
}
