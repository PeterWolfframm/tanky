import { describe, expect, it } from 'vitest';
import { createParticleSystem, spawnExplosion, spawnMuzzleFlash, stepParticles } from './particles';

describe('particle system', () => {
  it('spawns particles on explosion', () => {
    const system = createParticleSystem();
    spawnExplosion(system, 1, 2);
    expect(system.particles.length).toBeGreaterThan(0);
    for (const particle of system.particles) {
      expect(particle.life).toBeGreaterThan(0);
    }
  });

  it('spawns fewer, short-lived particles for muzzle flash', () => {
    const system = createParticleSystem();
    spawnMuzzleFlash(system, 0, 0, 0);
    expect(system.particles.length).toBe(5);
    for (const particle of system.particles) {
      expect(particle.maxLife).toBeLessThanOrEqual(0.16);
    }
  });

  it('removes particles once their life expires', () => {
    const system = createParticleSystem();
    spawnExplosion(system, 0, 0);
    stepParticles(system, 10);
    expect(system.particles.length).toBe(0);
  });

  it('moves particles over time', () => {
    const system = createParticleSystem();
    system.particles.push({ x: 0, y: 0, vx: 10, vy: 0, life: 1, maxLife: 1, color: '#fff', size: 2 });
    stepParticles(system, 0.1);
    expect(system.particles[0].x).toBeGreaterThan(0);
  });
});
