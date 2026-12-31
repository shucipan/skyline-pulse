// The simulation owns all randomness, clocks and collisions. It has no browser dependencies.
export const HZ = 120;
export const DURATION = 60;
export const SURGE_SECONDS = 3.5;
export const DASH_COOLDOWN = 0.9;
export const SHOCK_RADIUS = 224;
export const PHASES = [
  { name: 'Warmup', start: 0, speed: 84, interval: 4.6, window: 3.6, nodes: 5 },
  { name: 'Tempo', start: 20, speed: 121, interval: 3.4, window: 3, nodes: 6 },
  { name: 'Final Frenzy', start: 45, speed: 171, interval: 2.35, window: 2.5, nodes: 7 }
];
export const RANKS = [['S', 65000], ['A', 35000], ['B', 15000], ['C', 0]];
export const rankFor = score => RANKS.find(([, min]) => score >= min)?.[0] ?? 'C';
export const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
const STEP = 1 / HZ;
const speed = 366;
const dashTicks = 17;
const MAX_COMBO = 8;
const sq = x => x * x;

export function random(state) {
  state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
  return state.seed / 4294967296;
}

export function segmentDistanceSq(x, y, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const t = clamp(((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return sq(x - x1 - t * dx) + sq(y - y1 - t * dy);
}

// Relative motion also catches a target crossing the drone between two positions.
export function sweptHit(player, target) {
  return segmentDistanceSq(0, 0,
    (player.px ?? player.x) - (target.px ?? target.x),
    (player.py ?? player.y) - (target.py ?? target.y),
    player.x - target.x, player.y - target.y) <= sq(player.r + target.r);
}

export function beamEnds(b) {
  const dx = b.vertical ? 0 : b.half, dy = b.vertical ? b.half : 0;
  return [b.x - dx, b.y - dy, b.x + dx, b.y + dy];
}

function pilot(id, x, y) {
  return { id, x, y, px: x, py: y, r: 14, dx: id ? -1 : 1, dy: 0,
    score: 0, combo: 1, chain: 0, best: 1, comboLeft: 0, collected: 0,
    cooldown: 0, dash: 0, dashTravel: 0, queued: false, surge: 0, hits: 0, surges: 0, immune: 0, stun: 0 };
}

export function createGame({ seed = 42, mode = 'booth', width = 1120, height = 600 } = {}) {
  const two = mode === 'versus';
  const game = {
    mode, width, height, seed: seed >>> 0, tick: 0, fraction: 0, phase: 0, worldTime: 0,
    remaining: DURATION, ended: false, nextBeam: 1.4, nextGate: 5, waves: 0,
    players: [pilot(0, width * (two ? 0.29 : 0.5), height / 2)],
    nodes: [], beams: [], beacons: [], gates: [], events: [], nextId: 1
  };
  if (two) game.players.push(pilot(1, width * 0.71, height / 2));
  fillNodes(game);
  return game;
}

// Rotate a live match on a phone by transposing both coordinates and velocities.
// Distances, collision state, score and both clocks are preserved.
export function transposeArena(g) {
  [g.width, g.height] = [g.height, g.width];
  for (const item of [...g.players, ...g.nodes, ...g.gates, ...g.beacons, ...g.beams]) {
    [item.x, item.y] = [item.y, item.x];
    if ('px' in item) [item.px, item.py] = [item.py, item.px];
    if ('dx' in item) [item.dx, item.dy] = [item.dy, item.dx];
    if ('vx' in item) [item.vx, item.vy] = [item.vy, item.vx];
    if ('vertical' in item) item.vertical = !item.vertical;
  }
}

function fillNodes(g) {
  const pad = 47;
  while (g.nodes.length < PHASES[g.phase].nodes) {
    let x, y;
    for (let attempt = 0; attempt < 36; attempt++) {
      x = pad + random(g) * (g.width - 2 * pad);
      y = pad + random(g) * (g.height - 2 * pad);
      if ([...g.players, ...g.nodes, ...g.beacons, ...g.gates].every(o =>
        sq(x - o.x) + sq(y - o.y) > sq(132))) break;
    }
    g.nodes.push({ x, y, r: 20, id: g.nextId++ });
  }
}

function wave(g) {
  const phase = PHASES[g.phase];
  const vertical = random(g) < 0.5;
  const sign = random(g) < 0.5 ? 1 : -1;
  const axis = vertical ? g.width : g.height;
  const cross = vertical ? g.height : g.width;
  const half = cross * (0.17 + random(g) * 0.13);
  const a = sign > 0 ? 26 : axis - 26;
  const b = half + (cross - half * 2) * random(g);
  const beam = { id: g.nextId++, vertical, half, x: vertical ? a : b, y: vertical ? b : a,
    velocity: sign * phase.speed, r: 6, warning: 1 - 0.12 * g.phase };
  g.beams.push(beam);
  if (g.waves % 2 === 0 || g.phase === 2) {
    const offset = sign * 54;
    g.beacons.push({ id: g.nextId++, beam: beam.id, r: 23,
      x: beam.x + (vertical ? offset : 0), y: beam.y + (vertical ? 0 : offset), offset });
  }
  g.waves++;
  g.nextBeam += phase.interval;
}

function gate(g) {
  const horizontal = random(g) < 0.5;
  const start = random(g) < 0.5;
  const side = 0.2 + 0.6 * random(g);
  const v = (start ? 1 : -1) * (123 + g.phase * 24);
  g.gates.push({ id: g.nextId++, r: 28, x: horizontal ? (start ? -30 : g.width + 30) : g.width * side,
    y: horizontal ? g.height * side : (start ? -30 : g.height + 30), vx: horizontal ? v : 0, vy: horizontal ? 0 : v });
  g.nextGate += 10.5 - g.phase;
}

const inBounds = (g, t, pad) => t.x >= -pad && t.y >= -pad && t.x <= g.width + pad && t.y <= g.height + pad;

function moveWorld(g) {
  const dt = STEP * (g.players.some(p => p.surge > 0) ? 0.38 : 1);
  g.worldTime += dt;
  if (g.worldTime >= g.nextBeam) wave(g);
  if (g.worldTime >= g.nextGate) gate(g);
  for (const b of g.beams) {
    if (b.warning > 0) b.warning = Math.max(0, b.warning - dt);
    else if (b.vertical) b.x += b.velocity * dt;
    else b.y += b.velocity * dt;
  }
  g.beams = g.beams.filter(b => inBounds(g, b, 18));
  g.beacons = g.beacons.filter(t => {
    const b = g.beams.find(b => b.id === t.beam);
    if (!b) return false;
    t.px = t.x;
    t.py = t.y;
    t.x = b.x + (b.vertical ? t.offset : 0);
    t.y = b.y + (b.vertical ? 0 : t.offset);
    return inBounds(g, t, 24);
  });
  for (const t of g.gates) {
    t.px = t.x;
    t.py = t.y;
    t.x += t.vx * dt;
    t.y += t.vy * dt;
  }
  g.gates = g.gates.filter(t => inBounds(g, t, 38));
}

function emit(g, type, p, fields = {}) {
  g.events.push({ type, player: p.id, x: p.x, y: p.y, combo: p.combo, ...fields });
}

function breakChain(p) {
  p.chain = p.comboLeft = 0;
  p.combo = 1;
}

function fly(g, p, input) {
  p.px = p.x;
  p.py = p.y;
  for (const key of ['immune', 'stun', 'surge', 'cooldown', 'dash', 'comboLeft']) {
    if (p[key] > 0) p[key]--;
  }
  if (!p.comboLeft) breakChain(p);
  let dx = input?.dx || 0, dy = input?.dy || 0;
  const target = input?.target;
  if (target) {
    dx = target.x - p.x;
    dy = target.y - p.y;
  }
  const distance = Math.hypot(dx, dy);
  if (!p.dash && distance > 0.01) {
    p.dx = dx / distance;
    p.dy = dy / distance;
  }
  if (p.queued && !p.cooldown && !p.stun) {
    p.dash = dashTicks;
    // A short pointer dash should stop on the aimed spot instead of overshooting and doubling back.
    p.dashTravel = target ? distance : dashTicks * 1370 * STEP;
    p.cooldown = Math.round(DASH_COOLDOWN * HZ);
    emit(g, 'dash', p);
  }
  p.queued = false;
  // Landing on the exact pointer coordinates prevents tiny rounding errors from
  // growing along the old heading until the sprite turns around at rest.
  const arrived = target && !p.stun && !p.dash && distance <= speed * STEP;
  const travel = p.stun ? 0 : p.dash ? Math.min(1370 * STEP, p.dashTravel) :
    distance ? speed * STEP : 0;
  if (p.dash) p.dashTravel = Math.max(0, p.dashTravel - travel);
  p.x = clamp(arrived ? target.x : p.x + p.dx * travel, p.r, g.width - p.r);
  p.y = clamp(arrived ? target.y : p.y + p.dy * travel, p.r, g.height - p.r);
}

function collect(g, p, type, target) {
  const surge = type === 'beacon' && p.dash > 0;
  if (surge) {
    p.surge = SURGE_SECONDS * HZ;
    p.surges++;
    g.beams = g.beams.filter(b => segmentDistanceSq(p.x, p.y, ...beamEnds(b)) > sq(SHOCK_RADIUS + b.r));
    emit(g, 'surge', p);
  }
  if (type === 'gate') p.chain = Math.max(p.chain, 1) + 2;
  else p.chain++;
  p.combo = Math.min(p.chain, MAX_COMBO);
  p.best = Math.max(p.best, p.combo);
  p.comboLeft = Math.round(PHASES[g.phase].window * HZ);
  p.collected++;
  const base = type === 'beacon' ? 300 : type === 'gate' ? 150 : 100;
  const points = base * p.combo * (p.surge > 0 ? 2 : 1);
  p.score += points;
  emit(g, type, p, { x: target.x, y: target.y, points });
}

function resolve(g) {
  // On a simultaneous claim the closest pilot wins. Exact ties rotate with the target id.
  for (const [key, type] of [['nodes', 'relay'], ['gates', 'gate'], ['beacons', 'beacon']]) {
    g[key] = g[key].filter(t => {
      const pilots = g.players.filter(p => !p.stun && sweptHit(p, t));
      if (!pilots.length) return true;
      const dist = p => sq(p.x - t.x) + sq(p.y - t.y);
      if (pilots.length === 2) {
        const d = dist(pilots[0]) - dist(pilots[1]);
        if (d > 0 || (d === 0 && t.id % 2)) pilots.reverse();
      }
      collect(g, pilots[0], type, t);
      return false;
    });
  }
  g.beacons = g.beacons.filter(t => g.beams.some(b => b.id === t.beam));
  for (const p of g.players) {
    if (p.immune || p.dash || p.stun) continue;
    if (g.beams.some(b => b.warning <= 0 && segmentDistanceSq(p.x, p.y, ...beamEnds(b)) <= sq(p.r + b.r))) {
      breakChain(p);
      p.immune = 144;
      p.stun = 24;
      p.hits++;
      emit(g, 'hit', p);
    }
  }
  fillNodes(g);
}

function step(g, inputs) {
  g.tick++;
  const practice = g.mode === 'practice';
  const phase = practice ? 0 : g.tick >= 45 * HZ ? 2 : g.tick >= 20 * HZ ? 1 : 0;
  if (phase !== g.phase) {
    g.phase = phase;
    g.nextBeam = Math.min(g.nextBeam, g.worldTime + 1);
    g.events.push({ type: 'phase', phase });
  }
  g.players.forEach((p, i) => fly(g, p, inputs[i]));
  moveWorld(g);
  resolve(g);
  if (practice) return;
  g.remaining = DURATION - g.tick / HZ;
  if (g.tick % HZ === 0 && g.remaining <= 5 && g.remaining > 0) {
    g.events.push({ type: 'countdown', seconds: g.remaining });
  }
  if (g.tick === DURATION * HZ) {
    g.ended = true;
    for (const p of g.players) p.rank = rankFor(p.score);
    g.events.push({ type: 'end' });
  }
}

// dt is measured in seconds. A dash is a press, not a held button. Queue even sub-tick presses.
export function advance(g, dt, inputs = []) {
  g.events.length = 0;
  if (!Number.isFinite(dt) || dt < 0 || g.ended) return g.events;
  g.players.forEach((p, i) => { if (inputs[i]?.dash) p.queued = true; });
  g.fraction += dt * HZ;
  const steps = Math.floor(g.fraction + 1e-8);
  g.fraction = Math.max(0, g.fraction - steps);
  for (let i = 0; i < steps && !g.ended; i++) step(g, inputs);
  return g.events;
}

export const initials = s => String(s ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);

export function leaderboard(rows, entry) {
  const all = Array.isArray(rows) ? [...rows] : [];
  if (entry) all.push(entry);
  return all.filter(r => r && typeof r.name === 'string' && initials(r.name).length === 3 &&
      Number.isSafeInteger(r.score) && r.score >= 0)
    .map(r => ({ name: initials(r.name), score: r.score }))
    .sort((a, b) => b.score - a.score).slice(0, 10);
}
