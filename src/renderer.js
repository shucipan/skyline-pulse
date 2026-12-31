import { city, glow, makeDrone, star } from './art.js';
import { beamEnds, clamp, DASH_COOLDOWN, HZ, PHASES, SHOCK_RADIUS } from './engine.js';

const TAU = Math.PI * 2;
const AQUA = '#44f7ff', PINK = '#ff73b7', YELLOW = '#ffce39';
const palette = [AQUA, PINK];

function arc(ctx, x, y, r, color, thickness, start = 0, end = TAU) {
  ctx.beginPath();
  ctx.arc(x, y, r, start, end);
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.stroke();
}

function line(ctx, x1, y1, x2, y2, color, thickness) {
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function label(ctx, text, x, y, color, size) {
  ctx.font = '900 ' + size + 'px "Trebuchet MS", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.24;
  ctx.strokeStyle = '#040c2a';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function pickup(ctx, x, y, r, gold = false) {
  const color = gold ? YELLOW : AQUA;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r / 10, r / 10);
  glow(ctx, 0, 0, 22, gold ? '#ff922a88' : '#00caff88');
  ctx.fillStyle = gold ? '#c56713' : '#0560bf';
  ctx.beginPath();
  const count = gold ? 10 : 4;
  for (let i = 0; i < count; i++) {
    const dist = gold && i % 2 ? 5.8 : 11;
    const angle = i / count * TAU;
    ctx.lineTo(Math.sin(angle) * dist, -Math.cos(angle) * dist);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.scale(0.7, 0.7);
  // Paths are already transformed, so draw the bright core independently.
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(8, 0);
  ctx.lineTo(0, 9);
  ctx.lineTo(-8, 0);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillRect(-2, -5, 4, 7);
  ctx.restore();
}

function ribbon(ctx, startX, startY, width, height, t) {
  const colors = ['#2868ec', '#008fff', '#0de7ff', '#c7ffff', '#fff'];
  const bands = [1.6, 1.22, 0.92, 0.6, 0.28];
  for (let i = 0; i < width; i++) {
    const progress = i / width;
    const center = startY - height * 0.23 * progress + height * 0.5 * progress ** 2
      + Math.sin(progress * 6 - t * 7) * progress * 2;
    const size = Math.max(0, height * 0.042 * (1 - progress) * (1 + 0.09 * Math.cos(t * 21 - i / 5)));
    for (let n = 0; n < colors.length; n++) {
      const radius = Math.round(size * bands[n]);
      if (!radius) continue;
      ctx.fillStyle = colors[n];
      ctx.fillRect(startX + i, Math.round(center - radius), 1, radius * 2);
    }
  }
}

export class Renderer {
  constructor(sky, game) {
    this.sky = sky;
    this.game = game;
    this.drones = [makeDrone(), makeDrone(true)];
    this.stars = Array.from({ length: 30 }, (_, i) => ({
      x: 0.02 + Math.abs(Math.sin(16.88 * i + 0.84) * 299) % 0.96,
      y: 0.07 + Math.abs(Math.sin(7.73 * i + 0.16) * 719) % 0.62
    }));
    this.motion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.reset();
  }

  reset() {
    this.trails = [[], []];
    this.sparks = [];
    this.floats = [];
    this.pulses = [];
    this.shake = 0;
    this.skyFrame = -1;
  }

  resize(g) {
    const css = this.sky.getBoundingClientRect();
    const aspect = css.width / css.height;
    this.portrait = aspect <= 0.9;
    this.sky.height = this.portrait ? 480 : 360;
    this.sky.width = Math.max(1, Math.round(aspect * this.sky.height));
    this.backdrop = city(this.sky.width, this.sky.height, this.portrait);
    this.skyFrame = -1;
    if (!g) return;
    const area = this.game.parentNode.getBoundingClientRect();
    const scale = Math.min(area.width / g.width, area.height / g.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.game.style.width = g.width * scale + 'px';
    this.game.style.height = g.height * scale + 'px';
    this.game.width = Math.max(1, Math.round(g.width * scale * dpr));
    this.game.height = Math.max(1, Math.round(g.height * scale * dpr));
    this.scale = this.game.width / g.width;
  }

  attract(seconds, active) {
    const t = this.motion ? seconds : 1.3;
    const frame = active ? -2 : Math.floor(t * 30);
    if (frame === this.skyFrame) return;
    this.skyFrame = frame;
    const canvas = this.sky, w = canvas.width, h = canvas.height;
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.backdrop, 0, 0);
    if (active) return;
    for (let i = 0; i < 30; i++) {
      const v = Math.sin(2.3 * t + i * 43.87);
      if (v < 0) continue;
      star(ctx, Math.round(w * this.stars[i].x), Math.round(h * this.stars[i].y),
        Math.round(1 + v * (i % 4 === 0 ? 2 : 1)), i % 4 === 0 ? '#ffd96d' : '#b2edff');
    }
    for (let i = 0; i < 4; i++) {
      const q = ((t + i * 3.67) % 8) / 1.5;
      if (q > 1) continue;
      const x = Math.round(w * (0.21 + 0.22 * i) + 70 - q * 160);
      const y = Math.round(h * (0.09 + i * 0.044) + q * 43);
      for (let n = 0; n < 16; n++) {
        ctx.fillStyle = '#88ceff';
        ctx.globalAlpha = (1 - n / 16) * (1 - q);
        ctx.fillRect(x + n * 4, y - n, 4, 1);
      }
      ctx.globalAlpha = 1;
    }
    const portrait = this.portrait;
    const size = portrait ? Math.min(w * 0.53, h * 0.33) : Math.min(w * 0.333, h * 0.63);
    const s = size / 136;
    const period = (t % 5.4) / 5.4;
    const dash = Math.max(0, 1 - Math.abs(period - 0.79) * 14);
    const x = Math.round(w * (portrait ? 0.505 : 0.729) - size * 0.5 + s * (2.6 * Math.cos(t * 1.5) - dash * 7));
    const y = Math.round(h * (portrait ? 0.449 : 0.45) - size * 0.35 + s * (4 * Math.sin(t * 2.1) + dash * 2));
    // A looping, silent demonstration of a pickup and a dash. All movement stays clear of the buttons.
    for (let i = 0; i < 43; i++) {
      const u = (i * 0.0427 + t * (0.18 + i % 3 * 0.095)) % 1;
      const speedX = Math.round(x + size * (-0.15 + 1.78 * u));
      const speedY = Math.round(y + size * (0.12 + (i * 0.317 % 0.61) - u * 0.16));
      ctx.fillStyle = ['#a3edff98', '#73d6ff6b', '#2292ff9d'][i % 3];
      ctx.fillRect(speedX, speedY, Math.round(2 + (i % 5) * 3 * s), 1);
    }
    const exhaust = Math.ceil(135 * s);
    ribbon(ctx, x + Math.round(124 * s), y + 52 * s, exhaust, 95 * s, t);
    ribbon(ctx, x + Math.round(110 * s), y + 77 * s, exhaust, 99 * s, t + 1.5);
    glow(ctx, x + 121 * s, y + 65 * s, 57 * s, '#00cfff68');
    for (let i = 0; i < 23; i++) {
      const u = (i * 0.036 + t * 0.86) % 1;
      const xx = x + (114 + u * 102) * s;
      const yy = y + (52 + 25 * (i % 2) + ((i * 37 % 29) - 14) - 18 * u + 28 * u * u) * s;
      ctx.fillStyle = i % 4 ? '#63ebff' : '#fffbe8';
      ctx.fillRect(Math.round(xx), Math.round(yy), 1 + i % 4, 1 + i % 2);
    }
    const px = x + s * (-14 + period * 24), py = y + s * (89 - 25 * period);
    if (period <= 0.79) {
      const color = Math.floor(t / 5.4) % 2;
      pickup(ctx, Math.round(px), Math.round(py), s * (5.5 + 0.5 * Math.cos(t * 4)), !!color);
    } else {
      const elapsed = (period - 0.79) * 5;
      const gold = Math.floor(t / 5.4) % 2;
      ctx.globalAlpha = Math.max(0, 1 - elapsed);
      arc(ctx, px, py, 30 * s * elapsed, gold ? YELLOW : AQUA, 2);
      for (let i = 0; i < 7; i++) {
        const a = i * TAU / 7;
        star(ctx, Math.round(px + 26 * Math.cos(a) * s * elapsed),
          Math.round(py + 26 * Math.sin(a) * s * elapsed), 1, gold ? YELLOW : AQUA);
      }
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(this.drones[0], x, y, Math.round(size), Math.round(100 * s));
    glow(ctx, x + 71 * s, y + 6 * s, 12 * s, '#ffb52d70');
    if (Math.sin(t * 4.1) > 0.55) star(ctx, Math.round(x + 69 * s), Math.round(y + 4 * s), 3);
    star(ctx, Math.round(x + 13 * s), Math.round(y + 11 * s), 4, '#ffde62');
    star(ctx, Math.round(x + 104 * s), Math.round(y + 95 * s), 3, '#fffdea');
  }

  effects(events) {
    for (const e of events) {
      const color = ({ hit: '#ff5083', gate: '#74ffba', beacon: YELLOW, surge: YELLOW })[e.type] ?? palette[e.player];
      if (!color) continue;
      if (e.points || e.type === 'hit' || e.type === 'surge') {
        const text = e.type === 'hit' ? 'CHAIN BREAK' : e.type === 'surge' ? 'CLOUD SURGE!' :
          (e.type === 'gate' ? 'BOOST  ' : '') + '+' + e.points.toLocaleString('en-US');
        this.floats.push({ x: e.x, y: e.y, text, color, age: 0, banner: e.type === 'surge' });
      }
      if (e.type === 'surge' || e.type === 'hit') {
        this.pulses.push({ x: e.x, y: e.y, age: 0, r: e.type === 'hit' ? 85 : SHOCK_RADIUS, color });
        if (this.motion) this.shake = e.type === 'hit' ? 9 : 6;
      }
      const count = this.motion ? (e.type === 'surge' ? 38 : e.type === 'dash' ? 6 : 12) : 2;
      for (let i = 0; i < count; i++) {
        const a = TAU * i / count, v = 62 + Math.random() * 185;
        this.sparks.push({ x: e.x, y: e.y, vx: Math.sin(a) * v, vy: Math.cos(a) * v, age: 0, color });
      }
    }
  }

  arena(g, dt) {
    const ctx = this.game.getContext('2d'), w = g.width, h = g.height;
    const time = g.tick / HZ, phase = PHASES[g.phase];
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.clearRect(0, 0, w + 2, h + 2);
    ctx.save();
    if (this.shake > 0.1) {
      ctx.translate(this.shake * Math.sin(time * 125), this.shake * Math.cos(time * 154));
      this.shake *= Math.exp(-dt * 13);
    }
    for (let x = w / 2 % 56; x < w; x += 56) line(ctx, x, 0, x, h, '#4ba8e51b', 1);
    for (let y = h / 2 % 56; y < h; y += 56) line(ctx, 0, y, w, y, '#4ba8e51b', 1);
    for (const b of g.beams) {
      const [x1, y1, x2, y2] = beamEnds(b);
      if (b.warning > 0) {
        ctx.setLineDash([11, 8]);
        line(ctx, x1, y1, x2, y2, '#ff739a', 3);
        ctx.setLineDash([]);
        label(ctx, '!', b.x, b.y + 6, '#ff839e', 28);
      } else {
        for (const [width, col] of [[27, '#ff236328'], [16, '#ff245c69'], [9, '#ff3465'], [3, '#ffe1ed']]) {
          line(ctx, x1, y1, x2, y2, col, width);
        }
      }
      for (const [x, y] of [[x1, y1], [x2, y2]]) {
        ctx.fillStyle = '#ff5077';
        ctx.fillRect(x - 6, y - 6, 12, 12);
        ctx.fillStyle = '#fff';
        ctx.fillRect(x - 3, y - 3, 6, 6);
      }
    }
    for (const t of g.nodes) {
      const angle = g.worldTime * 2.1 + t.id;
      pickup(ctx, t.x, t.y, 12 + Math.sin(angle) * 1.3);
      arc(ctx, t.x, t.y, t.r, '#2de7ff60', 2);
      arc(ctx, t.x, t.y, t.r, AQUA, 2, angle, angle + 1.45);
      arc(ctx, t.x, t.y, t.r, AQUA, 2, angle + Math.PI, angle + 4.59);
    }
    for (const t of g.beacons) {
      pickup(ctx, t.x, t.y, 16 + Math.sin(time * 5) * 2, true);
      arc(ctx, t.x, t.y, t.r + 1, '#ffda59', 2);
      if (time < 12 || g.mode === 'practice') label(ctx, 'DASH', t.x, t.y - 31, '#ffe482', 15);
    }
    for (const t of g.gates) {
      glow(ctx, t.x, t.y, 47, '#08ff9580');
      arc(ctx, t.x, t.y, 27, '#56ffb0', 3.5);
      arc(ctx, t.x, t.y, 21, '#c1ffe3', 2);
      label(ctx, '+2', t.x, t.y + 6, '#baffd3', 19);
    }
    for (const p of g.players) {
      const color = p.surge ? YELLOW : palette[p.id], trail = this.trails[p.id];
      if (dt > 0) trail.push({ x: p.x, y: p.y, time });
      while (trail[0]?.time < time - (p.dash ? 0.25 : 0.17)) trail.shift();
      ctx.lineCap = 'round';
      for (let i = 1; i < trail.length; i++) {
        const alpha = i / trail.length, a = trail[i - 1], b = trail[i];
        ctx.globalAlpha = alpha * 0.66;
        line(ctx, a.x, a.y, b.x, b.y, color, alpha * (p.dash ? 25 : 14));
        line(ctx, a.x, a.y, b.x, b.y, '#fdfaff', alpha * (p.dash ? 12 : 5));
      }
      ctx.globalAlpha = 1;
      ctx.lineCap = 'butt';
      if (p.surge) { glow(ctx, p.x, p.y, 65, '#ffc30088'); arc(ctx, p.x, p.y, 34, YELLOW, 3); }
      if (p.immune && Math.floor(time * 12) % 2) ctx.globalAlpha = 0.45;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(p.dx >= 0 ? -1 : 1, 1);
      ctx.rotate(-p.dy * 0.35);
      ctx.drawImage(this.drones[p.id], -25, -20, 59, 43);
      ctx.restore();
      ctx.globalAlpha = 1;
      if (p.cooldown > 0) arc(ctx, p.x, p.y, 28, color, 2.5, -TAU / 4, TAU * (0.75 - p.cooldown / (DASH_COOLDOWN * HZ)));
      if (g.mode === 'versus') label(ctx, 'P' + (p.id + 1), p.x, p.y - 29, palette[p.id], 16);
    }
    this.sparks = this.sparks.filter(s => {
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      ctx.globalAlpha = Math.max(0, 1 - s.age / 0.42);
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x - 2, s.y - 2, 5, 5);
      return s.age < 0.42;
    });
    this.pulses = this.pulses.filter(p => {
      p.age += dt;
      ctx.globalAlpha = Math.max(0, 1 - p.age / 0.48);
      arc(ctx, p.x, p.y, Math.min(p.age * 3, 1) * p.r, p.color, 5);
      return p.age < 0.48;
    });
    this.floats = this.floats.filter(f => {
      f.age += dt;
      ctx.globalAlpha = clamp(2 - f.age * 2.5, 0, 1);
      const y = f.y < 100 ? f.y + 55 : f.y - 25;
      const pad = f.text.length * 7;
      label(ctx, f.text, clamp(f.x, pad, w - pad), y - f.age * 50 + (f.banner ? -25 : 0), f.color, f.banner ? 25 : 21);
      return f.age < 0.8;
    });
    ctx.globalAlpha = 1;
    const phaseAge = time - phase.start;
    if (phaseAge < 1.6 && g.phase > 0) {
      ctx.globalAlpha = Math.min(1, (1.6 - phaseAge) * 2);
      label(ctx, phase.name.toUpperCase(), w / 2, 55, YELLOW, 35);
    }
    ctx.restore();
  }
}

export function arenaSize(aspect) {
  const width = Math.round(Math.sqrt(672000 * clamp(aspect, 0.42, 3.5)));
  return { width, height: Math.round(672000 / width) };
}
