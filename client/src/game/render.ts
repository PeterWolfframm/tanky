import { buildMaze, CELL_SIZE, MAZE_HEIGHT, MAZE_WIDTH } from './maze';
import type { GameSnapshot } from './types';

const PICKUP_COLORS: Record<string, string> = {
  rapid_fire: '#ffd166',
  shield: '#06d6a0',
  spread: '#ef476f',
};

const TANK_COLORS: Record<number, string> = {
  0: '#4cc9f0',
  1: '#90be6d',
  2: '#f4a261',
  3: '#b388ff',
};

function drawMaze(ctx: CanvasRenderingContext2D, seed: number) {
  const maze = buildMaze(seed);
  ctx.fillStyle = '#131821';
  ctx.fillRect(0, 0, MAZE_WIDTH * CELL_SIZE, MAZE_HEIGHT * CELL_SIZE);
  ctx.fillStyle = '#2e3b4f';
  for (let y = 0; y < MAZE_HEIGHT; y += 1) {
    for (let x = 0; x < MAZE_WIDTH; x += 1) {
      if (maze[y][x] === 1) {
        ctx.fillRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      }
    }
  }
}

export function renderGame(canvas: HTMLCanvasElement, snapshot: GameSnapshot) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  canvas.width = MAZE_WIDTH * CELL_SIZE;
  canvas.height = MAZE_HEIGHT * CELL_SIZE;

  drawMaze(ctx, snapshot.mazeSeed);

  for (const pickup of snapshot.pickups) {
    ctx.fillStyle = PICKUP_COLORS[pickup.pickupType] ?? '#ffd166';
    ctx.beginPath();
    ctx.arc(pickup.x * CELL_SIZE, pickup.y * CELL_SIZE, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const bullet of snapshot.bullets) {
    ctx.fillStyle = '#f94144';
    ctx.beginPath();
    ctx.arc(bullet.x * CELL_SIZE, bullet.y * CELL_SIZE, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const tank of snapshot.tanks) {
    if (!tank.alive) continue;
    const px = tank.x * CELL_SIZE;
    const py = tank.y * CELL_SIZE;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(tank.rotation);

    if (tank.activeUpgrade === 'shield') {
      ctx.strokeStyle = 'rgba(6, 214, 160, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = TANK_COLORS[tank.seat] ?? '#d9e2f1';
    ctx.fillRect(-12, -9, 24, 18);
    ctx.fillStyle = '#f8f9fa';
    ctx.fillRect(0, -3, 14, 6);
    ctx.restore();
  }
}

export { MAZE_WIDTH, MAZE_HEIGHT, CELL_SIZE };
