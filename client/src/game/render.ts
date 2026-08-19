import { buildMaze, CELL_SIZE, MAZE_HEIGHT, MAZE_WIDTH } from './maze';
import {
  createParticleSystem,
  spawnExplosion,
  spawnMuzzleFlash,
  spawnPickupSparkle,
  stepParticles,
  type ParticleSystem,
} from './particles';
import type { GameSnapshot, TankView } from './types';

const PICKUP_COLORS: Record<string, string> = {
  rapid_fire: '#ffd166',
  shield: '#06d6a0',
  spread: '#ef476f',
  speed_boost: '#4cc9f0',
  mega_bounce: '#c77dff',
};

const PICKUP_GLYPHS: Record<string, string> = {
  rapid_fire: '\u26A1',
  shield: '\u26E8',
  spread: '\u2733',
  speed_boost: '\u2B06',
  mega_bounce: '\u25C9',
};

const TANK_COLORS: Record<number, string> = {
  0: '#4cc9f0',
  1: '#90be6d',
  2: '#f4a261',
  3: '#b388ff',
};

/** Seconds remaining in the current room "phase" (countdown window), clamped to zero. */
export function countdownSecondsRemaining(snapshot: GameSnapshot): number {
  if (snapshot.status !== 'countdown') return 0;
  const remainingMicros = snapshot.phaseEndsAtMicros - snapshot.nowMicros;
  return Math.max(0, Math.ceil(remainingMicros / 1_000_000));
}

function drawMaze(ctx: CanvasRenderingContext2D, seed: number) {
  const maze = buildMaze(seed);
  ctx.fillStyle = '#0d1119';
  ctx.fillRect(0, 0, MAZE_WIDTH * CELL_SIZE, MAZE_HEIGHT * CELL_SIZE);

  ctx.strokeStyle = 'rgba(61, 139, 253, 0.05)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= MAZE_WIDTH; x += 1) {
    ctx.beginPath();
    ctx.moveTo(x * CELL_SIZE, 0);
    ctx.lineTo(x * CELL_SIZE, MAZE_HEIGHT * CELL_SIZE);
    ctx.stroke();
  }
  for (let y = 0; y <= MAZE_HEIGHT; y += 1) {
    ctx.beginPath();
    ctx.moveTo(0, y * CELL_SIZE);
    ctx.lineTo(MAZE_WIDTH * CELL_SIZE, y * CELL_SIZE);
    ctx.stroke();
  }

  for (let y = 0; y < MAZE_HEIGHT; y += 1) {
    for (let x = 0; x < MAZE_WIDTH; x += 1) {
      if (maze[y][x] !== 1) continue;
      const px = x * CELL_SIZE;
      const py = y * CELL_SIZE;
      ctx.fillStyle = '#293853';
      ctx.fillRect(px, py, CELL_SIZE, CELL_SIZE);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(px, py, CELL_SIZE, 3);
      ctx.fillRect(px, py, 3, CELL_SIZE);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(px, py + CELL_SIZE - 3, CELL_SIZE, 3);
      ctx.fillRect(px + CELL_SIZE - 3, py, 3, CELL_SIZE);
    }
  }
}

function drawPickup(ctx: CanvasRenderingContext2D, x: number, y: number, pickupType: string, pulse: number) {
  const color = PICKUP_COLORS[pickupType] ?? '#ffd166';
  const px = x * CELL_SIZE;
  const py = y * CELL_SIZE;
  const radius = 10 + Math.sin(pulse) * 2;

  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  ctx.fillStyle = `${color}33`;
  ctx.beginPath();
  ctx.arc(px, py, radius + 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(px, py, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0d1119';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(PICKUP_GLYPHS[pickupType] ?? '?', px, py + 1);
  ctx.restore();
}

function drawTank(ctx: CanvasRenderingContext2D, tank: TankView, ghostAlpha: number) {
  const px = tank.x * CELL_SIZE;
  const py = tank.y * CELL_SIZE;
  const color = TANK_COLORS[tank.seat] ?? '#d9e2f1';

  ctx.save();
  ctx.globalAlpha = ghostAlpha;
  ctx.translate(px, py);

  if (tank.streak >= 3) {
    ctx.save();
    ctx.shadowColor = '#ffb703';
    ctx.shadowBlur = 16;
    ctx.strokeStyle = 'rgba(255, 183, 3, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.rotate(tank.rotation);

  if (tank.activeUpgrade === 'shield') {
    ctx.strokeStyle = 'rgba(6, 214, 160, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(-12, -12, 24, 3);
  ctx.fillRect(-12, 9, 24, 3);

  ctx.fillStyle = color;
  ctx.fillRect(-12, -9, 24, 18);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-12, -9, 24, 18);

  ctx.fillStyle = '#f8f9fa';
  ctx.fillRect(0, -3, 15, 6);

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  if (!tank.alive) return;
  ctx.save();
  ctx.globalAlpha = ghostAlpha;
  ctx.fillStyle = 'rgba(217, 226, 241, 0.9)';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(tank.isBot ? `\u{1F916} ${tank.name}` : tank.name, px, py - 22);
  ctx.restore();
}

export type Renderer = {
  render: (canvas: HTMLCanvasElement, snapshot: GameSnapshot) => void;
  particles: ParticleSystem;
};

export function createRenderer(): Renderer {
  const particles = createParticleSystem();
  const seenBulletIds = new Set<number>();
  const seenPickupIds = new Set<number>();
  const aliveBySeat = new Map<number, boolean>();
  let shakeUntilMs = 0;
  let shakeStrength = 0;
  let lastFrameMs = 0;
  let pulseClock = 0;

  function triggerShake(strength: number) {
    shakeStrength = Math.max(shakeStrength, strength);
    shakeUntilMs = performance.now() + 220;
  }

  function render(canvas: HTMLCanvasElement, snapshot: GameSnapshot) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = MAZE_WIDTH * CELL_SIZE;
    canvas.height = MAZE_HEIGHT * CELL_SIZE;

    const now = performance.now();
    const dt = lastFrameMs ? Math.min(0.1, (now - lastFrameMs) / 1000) : 0;
    lastFrameMs = now;
    pulseClock += dt * 3;

    const bulletIds = new Set(snapshot.bullets.map((bullet) => bullet.id));
    for (const bullet of snapshot.bullets) {
      if (!seenBulletIds.has(bullet.id)) {
        const heading = Math.atan2(bullet.vy, bullet.vx);
        spawnMuzzleFlash(particles, bullet.x * CELL_SIZE, bullet.y * CELL_SIZE, heading);
      }
    }
    seenBulletIds.clear();
    for (const id of bulletIds) seenBulletIds.add(id);

    const pickupIds = new Set(snapshot.pickups.map((pickup) => pickup.id));
    for (const pickup of snapshot.pickups) {
      if (!seenPickupIds.has(pickup.id)) {
        spawnPickupSparkle(
          particles,
          pickup.x * CELL_SIZE,
          pickup.y * CELL_SIZE,
          PICKUP_COLORS[pickup.pickupType] ?? '#ffd166'
        );
      }
    }
    seenPickupIds.clear();
    for (const id of pickupIds) seenPickupIds.add(id);

    for (const tank of snapshot.tanks) {
      const wasAlive = aliveBySeat.get(tank.seat);
      if (wasAlive && !tank.alive) {
        spawnExplosion(particles, tank.x * CELL_SIZE, tank.y * CELL_SIZE);
        triggerShake(6);
      }
      aliveBySeat.set(tank.seat, tank.alive);
    }

    stepParticles(particles, dt);

    ctx.save();
    if (now < shakeUntilMs) {
      const decay = (shakeUntilMs - now) / 220;
      const magnitude = shakeStrength * decay;
      ctx.translate((Math.random() - 0.5) * magnitude, (Math.random() - 0.5) * magnitude);
    } else {
      shakeStrength = 0;
    }

    drawMaze(ctx, snapshot.mazeSeed);

    for (const pickup of snapshot.pickups) {
      drawPickup(ctx, pickup.x, pickup.y, pickup.pickupType, pulseClock);
    }

    for (const bullet of snapshot.bullets) {
      ctx.save();
      ctx.shadowColor = '#f94144';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#f94144';
      ctx.beginPath();
      ctx.arc(bullet.x * CELL_SIZE, bullet.y * CELL_SIZE, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const tank of snapshot.tanks) {
      drawTank(ctx, tank, tank.alive ? 1 : 0.25);
    }

    for (const particle of particles.particles) {
      const alpha = Math.max(0, particle.life / particle.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    if (snapshot.status === 'countdown') {
      const seconds = countdownSecondsRemaining(snapshot);
      ctx.save();
      ctx.fillStyle = 'rgba(8, 12, 20, 0.45)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 72px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(seconds > 0 ? String(seconds) : 'GO!', canvas.width / 2, canvas.height / 2);
      ctx.restore();
    }
  }

  return { render, particles };
}

export { MAZE_WIDTH, MAZE_HEIGHT, CELL_SIZE };
