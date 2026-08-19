export type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
};

export type ParticleSystem = {
  particles: Particle[];
};

export function createParticleSystem(): ParticleSystem {
  return { particles: [] };
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function spawnExplosion(system: ParticleSystem, x: number, y: number, color = '#f94144'): void {
  const count = 18;
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + rand(-0.2, 0.2);
    const speed = rand(1.5, 4.5);
    system.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: rand(0.35, 0.65),
      maxLife: 0.65,
      color,
      size: rand(2, 4.5),
    });
  }
}

export function spawnMuzzleFlash(system: ParticleSystem, x: number, y: number, heading: number): void {
  for (let i = 0; i < 5; i += 1) {
    const angle = heading + rand(-0.35, 0.35);
    const speed = rand(2, 5);
    system.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: rand(0.08, 0.16),
      maxLife: 0.16,
      color: '#ffd166',
      size: rand(1.5, 3),
    });
  }
}

export function spawnPickupSparkle(system: ParticleSystem, x: number, y: number, color: string): void {
  for (let i = 0; i < 10; i += 1) {
    const angle = rand(0, Math.PI * 2);
    const speed = rand(0.6, 1.8);
    system.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: rand(0.3, 0.5),
      maxLife: 0.5,
      color,
      size: rand(1.5, 3),
    });
  }
}

export function stepParticles(system: ParticleSystem, dtSeconds: number): void {
  for (const particle of system.particles) {
    particle.x += particle.vx * dtSeconds;
    particle.y += particle.vy * dtSeconds;
    particle.vx *= 0.92;
    particle.vy *= 0.92;
    particle.life -= dtSeconds;
  }
  system.particles = system.particles.filter((particle) => particle.life > 0);
}
