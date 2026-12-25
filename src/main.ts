import { runBoard } from './board';
import { createPainter, paintSky } from './draw';
import { Game } from './game';
import { bindKeys, bindPointer } from './input';
import { bindScreens, el } from './screens';
import { Sound } from './sound';

function play(): void {
  const canvas = el<HTMLCanvasElement>('c');
  const painter = createPainter(canvas);
  const game = new Game(new Sound(), new URLSearchParams(location.search).has('playtest'));
  bindPointer(canvas, game);
  bindScreens(game);
  bindKeys(game);
  let last = performance.now();
  const frame = (now: number) => {
    // A long pause, such as a hidden tab, must not make the game jump.
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    game.update(dt);
    painter.draw(game);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

if (location.hash === '#board') {
  paintSky(el<HTMLCanvasElement>('c'));
  runBoard(el('tv'), el('tvtop'));
}
else play();
