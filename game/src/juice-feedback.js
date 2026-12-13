// ECHOLEDGER juice: pooled particles, trauma screen shake, hit-stop, floating
// damage numbers and hit flashes. Every action answers in at least three
// channels (motion + colour + particles + sound). All cosmetic: juice never
// changes a gameplay outcome, and prefers-reduced-motion gates the shake.

const MAX_PARTICLES = 420;

export class Juice {
  constructor() {
    this.particles = Array.from({ length: MAX_PARTICLES },
      () => ({ alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#fff', grav: 0 }));
    this.floaters = [];
    this.trauma = 0;
    this.hitStop = 0;
    this.flash = new Map(); // unitId -> seconds of white flash left
    this.reducedMotion = typeof matchMedia !== 'undefined'
      && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  burst(x, y, color, count = 16, speed = 160, size = 4, grav = 320) {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.alive) continue;
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.85);
      p.alive = true; p.x = x; p.y = y;
      p.vx = Math.cos(angle) * v; p.vy = Math.sin(angle) * v - speed * 0.35;
      p.maxLife = p.life = 0.45 + Math.random() * 0.5;
      p.size = size * (0.6 + Math.random() * 0.9);
      p.color = color; p.grav = grav;
      if (++spawned >= count) break;
    }
  }

  ring(x, y, color) { // expanding shockwave ring, stored as a fat slow particle burst
    for (let i = 0; i < 22; i++) {
      const angle = (i / 22) * Math.PI * 2;
      this.burst(x + Math.cos(angle) * 6, y + Math.sin(angle) * 6, color, 1, 30, 3, 0);
    }
  }

  floatText(x, y, text, color = '#ffffff', big = false) {
    this.floaters.push({ x, y, text, color, big, life: 1.15, vy: -46 });
  }

  shake(amount) {
    if (!this.reducedMotion) this.trauma = Math.min(1, this.trauma + amount);
  }

  freeze(seconds) { this.hitStop = Math.max(this.hitStop, seconds); }
  flashUnit(unitId) { this.flash.set(unitId, 0.14); }

  /** Current camera offset from trauma (trauma^2 falloff) + slight rotation. */
  cameraOffset() {
    if (this.trauma <= 0.001) return { x: 0, y: 0, rot: 0 };
    const s = this.trauma * this.trauma * 16;
    return {
      x: (Math.random() * 2 - 1) * s,
      y: (Math.random() * 2 - 1) * s,
      rot: (Math.random() * 2 - 1) * 0.02 * this.trauma,
    };
  }

  update(dt) {
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    for (const p of this.particles) {
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) { p.alive = false; continue; }
      p.vy += p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (const f of this.floaters) { f.life -= dt; f.y += f.vy * dt; f.vy *= 0.92; }
    this.floaters = this.floaters.filter((f) => f.life > 0);
    for (const [id, t] of this.flash) {
      if (t - dt <= 0) this.flash.delete(id); else this.flash.set(id, t - dt);
    }
  }

  draw(ctx) {
    for (const p of this.particles) {
      if (!p.alive) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (const f of this.floaters) {
      const scale = f.big ? 1.35 : 1;
      ctx.globalAlpha = Math.min(1, f.life * 2);
      ctx.font = `800 ${Math.round(22 * scale)}px system-ui, sans-serif`;
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(5,8,18,0.9)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }
}
