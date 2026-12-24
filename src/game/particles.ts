export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  endSize: number;
  life: number;
  maxLife: number;
  color: string;
  alpha: number;
  gravity: number;
  shape: 'circle' | 'spark' | 'ring' | 'petal';
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  size: number;
}

export class ParticlePool {
  public readonly items: Particle[];
  public readonly texts: FloatingText[];
  private cursor = 0;
  private textCursor = 0;

  constructor(capacity = 200, textCapacity = 24) {
    this.items = Array.from({ length: capacity }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      endSize: 0,
      life: 0,
      maxLife: 0.4,
      color: '#ffffff',
      alpha: 1,
      gravity: 0,
      shape: 'circle',
    }));
    this.texts = Array.from({ length: textCapacity }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -60,
      life: 0,
      maxLife: 0.8,
      text: '',
      color: '#f4f1ea',
      size: 18,
    }));
  }

  spawn(opts: Partial<Omit<Particle, 'active'>> & { x: number; y: number }): void {
    const p = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    p.active = true;
    p.x = opts.x;
    p.y = opts.y;
    p.vx = opts.vx ?? 0;
    p.vy = opts.vy ?? 0;
    p.size = opts.size ?? 5;
    p.endSize = opts.endSize ?? 0;
    p.maxLife = opts.maxLife ?? 0.35;
    p.life = p.maxLife;
    p.color = opts.color ?? '#f2a93b';
    p.alpha = opts.alpha ?? 1;
    p.gravity = opts.gravity ?? 0;
    p.shape = opts.shape ?? 'circle';
  }

  burst(
    x: number,
    y: number,
    count: number,
    color: string,
    speed = 220,
    shape: Particle['shape'] = 'spark',
    gravity = 420,
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = speed * (0.45 + Math.random() * 0.85);
      this.spawn({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 40,
        size: 3 + Math.random() * 4,
        endSize: 0.5,
        maxLife: 0.25 + Math.random() * 0.32,
        color,
        gravity,
        shape,
      });
    }
  }

  spawnText(x: number, y: number, text: string, color = '#f4f1ea', size = 20): void {
    const t = this.texts[this.textCursor];
    this.textCursor = (this.textCursor + 1) % this.texts.length;
    t.active = true;
    t.x = x;
    t.y = y;
    t.vy = -78;
    t.maxLife = 0.85;
    t.life = t.maxLife;
    t.text = text;
    t.color = color;
    t.size = size;
  }

  update(dt: number): void {
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = 0; i < this.texts.length; i++) {
      const t = this.texts[i];
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        continue;
      }
      t.y += t.vy * dt;
      t.vy *= Math.pow(0.25, dt);
    }
  }

  clear(): void {
    for (let i = 0; i < this.items.length; i++) this.items[i].active = false;
    for (let i = 0; i < this.texts.length; i++) this.texts[i].active = false;
  }
}
