import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advance, beamEnds, createGame, DASH_COOLDOWN, DURATION, HZ, initials, leaderboard,
  PHASES, rankFor, segmentDistanceSq, SURGE_SECONDS, sweptHit, transposeArena
} from '../src/engine.js';
import { ArcadeAudio } from '../src/audio.js';
import { arenaSize } from '../src/renderer.js';
import { demonstration, DEMO_SEED } from '../src/demo.js';
import { describeScore, liveScore, readScores, scoreKey } from '../src/booth.js';

const tick = 1 / HZ;

test('spectators receive a score snapshot without controls, initials or player objects', () => {
  const game = createGame({ mode: 'booth', seed: 2 });
  game.players[0].score = 1750;
  game.remaining = 2.05;
  const snapshot = liveScore(game, 'running');
  game.players[0].score = 1800;
  assert.deepEqual(snapshot, { mode: 'booth', status: 'running', scores: [1750], seconds: 3 });
  assert.deepEqual(describeScore(snapshot), {
    title: 'Solo  ·  3s', value: '1,750', caption: 'Live score'
  });
  assert.equal(describeScore(liveScore(game, 'paused')).title, 'Solo  ·  Paused');
  game.remaining = 0;
  assert.equal(describeScore(liveScore(game, 'results')).caption, 'Final score');
  for (const screen of ['home', 'board', 'instructions']) assert.equal(liveScore(game, screen), null);
  assert.equal(liveScore(null, 'running'), null);
});

test('versus keeps both scores in seat order, practice and demo are marked unranked', () => {
  const game = createGame({ mode: 'versus', seed: 12 });
  game.players[0].score = 300;
  game.players[1].score = 10000;
  assert.deepEqual(describeScore(liveScore(game, 'running')), {
    title: 'Versus  ·  60s', value: '300  /  10,000', caption: 'Player 1   /   Player 2'
  });
  for (const mode of ['demo', 'practice']) {
    const info = describeScore(liveScore(createGame({ mode, seed: 1 }), 'running'));
    assert.equal(info.caption, 'Unranked');
    assert.equal(info.title, mode === 'demo' ? 'Demo  ·  60s' : 'Practice  ·  ∞');
  }
});

test('malformed or incomplete updates cannot become a live display', () => {
  const valid = { mode: 'booth', status: 'running', seconds: 42, scores: [900] };
  for (const change of [{ mode: 'toString' }, { mode: ['booth'] }, { mode: 'versus' },
    { seconds: -1 }, { seconds: 61 }, { seconds: 2.5 }, { status: 'home' }, { scores: '200' },
    { scores: Array(1) }, { scores: [-1] }, { scores: [0, 1] }, { scores: [1.25] }, { scores: [Infinity] }]) {
    assert.equal(describeScore({ ...valid, ...change }), null);
  }
  assert.equal(describeScore(null), null);
});

test('score storage handles unavailable and corrupt data, then reads only the sanitized entries', () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    let raw;
    const storage = { getItem(key) {
      assert.equal(key, scoreKey);
      if (raw === undefined) throw new Error('No storage');
      return raw;
    } };
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
    assert.equal(readScores(), null);
    raw = '{';
    assert.equal(readScores(), null);
    raw = null;
    assert.deepEqual(readScores(), []);
    raw = JSON.stringify([{ name: 'tSt', score: 1750, notes: 'x' }, { name: 'aaa', score: -1 }]);
    assert.deepEqual(readScores(), [{ name: 'TST', score: 1750 }]);
  } finally {
    if (old) Object.defineProperty(globalThis, 'localStorage', old);
    else delete globalThis.localStorage;
  }
});

test('the guided flight uses the regular clock and gives the same lesson at 30, 60 and 144 Hz', () => {
  const flights = [30, 60, 144].map(fps => {
    const game = createGame({ mode: 'demo', seed: DEMO_SEED });
    const run = demonstration(game);
    const seen = new Set();
    for (let i = 0; i < fps * DURATION; i++) {
      for (const event of run(1 / fps)) seen.add(event.type);
    }
    assert.equal(game.tick, DURATION * HZ);
    assert.equal(game.ended, true);
    for (const what of ['relay', 'dash', 'surge', 'hit', 'gate', 'countdown', 'end']) assert.ok(seen.has(what));
    assert.deepEqual(run(1), []);
    return game;
  });
  assert.deepEqual(flights[0], flights[1]);
  assert.deepEqual(flights[0], flights[2]);
});

test('a demo can rotate mid-flight and leaves a fresh visitor run untouched', () => {
  const game = createGame({ mode: 'demo', seed: DEMO_SEED });
  const show = demonstration(game);
  show(2.55);
  transposeArena(game);
  show(33);
  assert.ok(game.players[0].score > 0);
  assert.equal(game.tick, 4266);
  const fresh = createGame({ mode: 'booth', seed: 7 });
  assert.deepEqual([fresh.remaining, fresh.players[0].score, fresh.tick], [60, 0, 0]);
  assert.ok(!fresh.players[0].cooldown && !fresh.players[0].surge);
});
function empty(mode = 'booth') {
  const g = createGame({ mode, seed: 99 });
  // Keep automatic spawns off the flight path for isolated contact/timing assertions.
  g.nextBeam = g.nextGate = 999;
  g.nodes = Array.from({ length: 7 }, (_, i) => ({ id: i, x: 50 + 50 * i, y: 50, r: 20 }));
  return g;
}
function relay(g, player = g.players[0]) {
  g.nodes.push({ x: player.x, y: player.y, r: 20, id: g.nextId++ });
  return advance(g, tick);
}
function beam(g, x = g.players[0].x, y = g.players[0].y, warning = 0) {
  const b = { id: g.nextId++, x, y, half: 88, r: 6, vertical: true, velocity: 0, warning };
  g.beams.push(b);
  return b;
}
function gold(g) {
  const p = g.players[0], b = beam(g, p.x + 54);
  g.beacons.push({ id: g.nextId++, beam: b.id, offset: -54, x: p.x, y: p.y, r: 23 });
}

test('same seed and control stream reproduce events and final state, other seeds vary', () => {
  const a = createGame({ seed: 0 }), b = createGame({ seed: 0 });
  assert.notDeepEqual(a.nodes, createGame({ seed: 1 }).nodes);
  for (let i = 0; i < 3600; i++) {
    const input = [{ dx: Math.cos(i / 33), dy: Math.sin(i / 61), dash: i % 75 === 0 }];
    assert.deepEqual(advance(a, 1 / 60, input), advance(b, 1 / 60, input));
  }
  assert.deepEqual(a, b);
  assert.equal(a.ended, true);
});

test('fixed steps are independent of common display refresh rates', () => {
  const runs = [30, 60, 144].map(fps => {
    const game = createGame({ seed: 879 });
    for (let i = 0; i < fps * 7; i++) advance(game, 1 / fps, [{ dx: -1, dy: 1, dash: i === 0 }]);
    assert.equal(game.tick, 840);
    return { ...game, fraction: 0, events: [] };
  });
  assert.deepEqual(runs[0], runs[1]);
  assert.deepEqual(runs[0], runs[2]);
});

test('segment distance handles endpoints, projections and zero-length segments', () => {
  assert.equal(segmentDistanceSq(3, 4, 0, 0, 6, 0), 16);
  assert.equal(segmentDistanceSq(9, 4, 0, 0, 6, 0), 25);
  assert.equal(segmentDistanceSq(-3, 4, 0, 0, 6, 0), 25);
  assert.equal(segmentDistanceSq(3, 4, 0, 0, 0, 0), 25);
  assert.deepEqual(beamEnds({ x: 5, y: 4, vertical: false, half: 3 }), [2, 4, 8, 4]);
});

test('fast sweeps include a grazing contact and opposing motion but exclude near misses', () => {
  const player = { px: 0, py: 0, x: 120, y: 0, r: 10 };
  assert.ok(sweptHit(player, { x: 60, y: 15, r: 5 }));
  assert.ok(!sweptHit(player, { x: 60, y: 15.001, r: 5 }));
  assert.ok(sweptHit(player, { px: 180, py: 0, x: -60, y: 0, r: 5 }));
  assert.ok(sweptHit({ x: 0, y: 0, r: 2 }, { x: 0, y: 0, r: 2 }));
});

test('movement is normalized, pointer arrival stays put and the hull stays in bounds', () => {
  const g = empty(), p = g.players[0];
  advance(g, 0.25, [{ dx: 1, dy: 1 }]);
  assert.ok(Math.abs(Math.hypot(p.x - 560, p.y - 300) - 366 / 4) < 1e-7);
  advance(g, 1, [{ target: { x: 604, y: 325 } }]);
  assert.deepEqual([p.x, p.y], [604, 325]);
  advance(g, 2, [{ dx: 1, dy: -1, dash: true }]);
  assert.deepEqual([p.x, p.y], [g.width - p.r, p.r]);
});

test('short pointer dashes stop at the aim point without a return trip', () => {
  const g = empty(), p = g.players[0];
  const target = { x: p.x + 45, y: p.y + 15 };
  for (let i = 0; i < HZ; i++) {
    advance(g, tick, [{ dash: !i, target }]);
    assert.ok(p.x <= target.x + 1e-8 && p.y <= target.y + 1e-8);
    assert.ok(p.dx > 0 && p.dy > 0, 'a stationary pointer must not flip the drone');
    if (i >= 17) assert.deepEqual([p.x, p.y], [target.x, target.y]);
  }
  assert.ok(Math.hypot(p.x - target.x, p.y - target.y) < 1e-7);
});

test('a tap on the drone stays in place while an untargeted keyboard dash travels', () => {
  const g = empty(), p = g.players[0];
  const target = { x: p.x, y: p.y };
  advance(g, 0.15, [{ target, dash: true }]);
  assert.deepEqual([p.x, p.y], [target.x, target.y]);
  assert.ok(p.cooldown > 0);
  advance(g, 1);
  advance(g, 0.15, [{ dash: true }]);
  assert.ok(p.x > target.x + 190 && p.y === target.y);
});

test('pointer arrival respects stun, the hull margin and a moving target', () => {
  const g = empty(), p = g.players[0];
  const start = p.x;
  p.stun = 3;
  advance(g, tick, [{ target: { x: p.x - 1, y: p.y } }]);
  assert.equal(p.x, start);
  advance(g, 1, [{ target: { x: p.x - 1, y: p.y } }]);
  assert.equal(p.x, start - 1);
  advance(g, 2, [{ target: { x: -1, y: p.y } }]);
  assert.equal(p.x, p.r);
});

test('transposing an active arena preserves positions, moving hazards and both clocks', () => {
  const game = createGame({ seed: 516, mode: 'versus' });
  advance(game, 5.5, [{ dy: 1 }, { dx: -1 }]);
  assert.ok(game.gates.length && game.beacons.length && game.beams.length);
  const original = structuredClone(game);
  transposeArena(game);
  assert.equal(game.width, original.height);
  assert.equal(game.beams[0].vertical, !original.beams[0].vertical);
  assert.equal(game.gates[0].vx, original.gates[0].vy);
  assert.equal(game.players[0].dx, original.players[0].dy);
  transposeArena(game);
  assert.deepEqual(game, original);
});

test('a dash press survives a sub-tick frame and cannot bypass its cooldown', () => {
  const g = empty();
  assert.equal(advance(g, tick / 3, [{ dash: true }]).length, 0);
  assert.equal(advance(g, 2 * tick / 3)[0].type, 'dash');
  assert.equal(g.players[0].cooldown, DASH_COOLDOWN * HZ);
  assert.equal(advance(g, tick, [{ dash: true }]).length, 0);
  advance(g, DASH_COOLDOWN - tick);
  assert.equal(advance(g, tick, [{ dash: true }])[0].type, 'dash');
});

test('relay scoring starts at ×1, caps at ×8 and expires even after a long chain', () => {
  const g = empty(), p = g.players[0];
  for (let i = 1; i <= 10; i++) {
    const [event] = relay(g);
    assert.equal(event.type, 'relay');
    assert.equal(event.points, Math.min(8, i) * 100);
    assert.equal(p.combo, Math.min(8, i));
  }
  assert.equal(p.score, 5200);
  advance(g, PHASES[0].window);
  assert.deepEqual([p.combo, p.chain, p.best], [1, 0, 8]);
  assert.equal(relay(g)[0].points, 100);
});

test('beam telegraph is harmless, active contact breaks combo once, dash protects', () => {
  const g = empty(), p = g.players[0];
  relay(g);
  relay(g);
  const b = beam(g, p.x + p.r + 6, p.y, 0.5);
  advance(g, 0.1);
  assert.equal(p.combo, 2);
  b.warning = 0;
  assert.equal(advance(g, tick)[0].type, 'hit');
  assert.deepEqual([p.combo, p.chain, p.hits, p.score], [1, 0, 1, 300]);
  advance(g, 0.5);
  assert.equal(p.hits, 1);
  const safe = empty();
  beam(safe);
  advance(safe, 0.25, [{ dash: true, dx: 1 }]);
  assert.equal(safe.players[0].hits, 0);
});

test('ordinary beacon pays 300 without activating a surge', () => {
  const g = empty();
  gold(g);
  assert.equal(advance(g, tick)[0].points, 300);
  assert.equal(g.players[0].surge, 0);
  assert.equal(g.beacons.length, 0);
  assert.equal(g.beams.length, 1);
});

test('dash through gold clears only nearby hazards, doubles points and slows only the world', () => {
  const g = empty(), p = g.players[0];
  gold(g);
  beam(g, p.x - 120);
  const far = beam(g, p.x + 400);
  far.velocity = 10;
  const events = advance(g, tick, [{ dx: 1, dash: true }]);
  assert.deepEqual(events.map(e => e.type), ['dash', 'surge', 'beacon']);
  assert.equal(p.surge, SURGE_SECONDS * HZ);
  assert.equal(p.score, 600);
  assert.deepEqual(g.beams, [far]);
  const start = far.x, remaining = g.remaining;
  advance(g, 1);
  assert.ok(Math.abs(far.x - start - 3.8) < 1e-8);
  assert.equal(remaining - g.remaining, 1);
  assert.equal(relay(g)[0].points, 400);
  advance(g, SURGE_SECONDS - 1 - 2 * tick);
  assert.equal(p.surge, 1);
  advance(g, tick);
  assert.equal(p.surge, 0);
  assert.equal(relay(g)[0].points, 300);
});

test('moving dual-ring gate gives two combo steps, no match extension', () => {
  const g = empty(), p = g.players[0];
  g.gates.push({ id: 20, x: p.x - 44, y: p.y, r: 28, vx: 250, vy: 0 });
  assert.equal(advance(g, tick)[0].type, 'gate');
  assert.equal(p.combo, 3);
  assert.equal(p.score, 450);
  assert.equal(g.gates.length, 0);
  assert.equal(g.remaining, DURATION - tick);
});

test('a full booth match ramps at 20 and 45, beeps five times and stops at exactly 60', () => {
  const g = createGame({ seed: 900 });
  advance(g, 20 - tick);
  assert.equal(g.phase, 0);
  assert.ok(advance(g, tick).some(e => e.type === 'phase' && e.phase === 1));
  advance(g, 25 - tick);
  assert.equal(g.phase, 1);
  assert.ok(advance(g, tick).some(e => e.phase === 2));
  const beeps = advance(g, 15 - tick).filter(e => e.type === 'countdown');
  assert.deepEqual(beeps.map(e => e.seconds), [5, 4, 3, 2, 1]);
  assert.equal(g.ended, false);
  assert.equal(advance(g, 2).at(-1).type, 'end');
  assert.equal(g.players[0].rank, rankFor(g.players[0].score));
  assert.equal(g.ended, true);
  assert.equal(g.tick, 7200);
  assert.equal(g.remaining, 0);
  const before = structuredClone(g.players);
  assert.deepEqual(advance(g, 1, [{ dx: 1 }]), []);
  assert.deepEqual(g.players, before);
});

test('all score boundaries have the intended inclusive rank', () => {
  assert.deepEqual([0, 14999, 15000, 34999, 35000, 64999, 65000, 150000].map(rankFor),
    ['C', 'C', 'B', 'B', 'A', 'A', 'S', 'S']);
});

test('practice stays open and unranked and continues to spawn hazards', () => {
  const g = createGame({ mode: 'practice' });
  advance(g, 80);
  assert.equal(g.phase, 0);
  assert.equal(g.ended, false);
  assert.ok(g.waves > 10);
  assert.equal(g.players[0].rank, undefined);
});

test('versus has independent controls, a single winner per pickup and two final ranks', () => {
  const g = empty('versus'), [a, b] = g.players;
  const x = a.x, y = b.y;
  advance(g, 0.1, [{ dx: 1 }, { dy: 1 }]);
  assert.ok(a.x > x && b.y > y);
  b.x = a.x;
  b.y = a.y;
  relay(g);
  assert.equal(a.score + b.score, 100);
  assert.equal(a.collected + b.collected, 1);
  advance(g, 60);
  assert.ok(a.rank && b.rank);
});

test('leaderboard normalizes, sorts ties stably, rejects corrupt rows and caps at ten', () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ name: 'ab' + String.fromCharCode(65 + i), score: i * 100 }));
  const top = leaderboard(rows, { name: 'ego', score: 1000 });
  assert.equal(top.length, 10);
  assert.deepEqual(top.slice(0, 3).map(e => e.name), ['ABL', 'ABK', 'EGO']);
  assert.equal(top[9].score, 300);
  assert.equal(rows[0].name, 'abA');
  assert.deepEqual(leaderboard({}), []);
  assert.deepEqual(leaderboard([null, {}, { name: '2x', score: 4 }, { name: 'AAA', score: -1 },
    { name: 'AAA', score: NaN }, { name: 'AAA', score: Infinity }, { name: 'BBB', score: '99' }]), []);
  assert.equal(initials(' ab-c04!'), 'ABC');
  assert.equal(initials(null), '');
});

test('finite state and valid hull bounds across 10,800 simulated frames and three aspect ratios', () => {
  function check(value) {
    if (typeof value === 'number') assert.ok(Number.isFinite(value));
    else if (value && typeof value === 'object') Object.values(value).forEach(check);
  }
  for (const aspect of [0.5, 16 / 9, 2.7]) {
    const g = createGame({ mode: 'versus', seed: 1221, ...arenaSize(aspect) });
    for (let frame = 0; frame < 3600; frame++) {
      advance(g, 1 / 60, [
        { target: g.nodes[frame % 3], dash: frame % 65 === 0 },
        { dx: Math.sin(frame / 47), dy: Math.cos(frame / 32), dash: frame % 76 === 0 }
      ]);
      check(g);
      for (const p of g.players) {
        assert.ok(p.x >= p.r && p.x <= g.width - p.r);
        assert.ok(p.y >= p.r && p.y <= g.height - p.r);
        assert.ok(p.combo >= 1 && p.combo <= 8);
      }
      assert.equal(g.nodes.length, PHASES[g.phase].nodes);
      for (const t of g.beacons) assert.ok(g.beams.some(b => b.id === t.beam));
    }
    assert.ok(g.ended);
  }
});

test('sound controls are safe without an AudioContext', () => {
  const audio = new ArcadeAudio();
  audio.unlock();
  audio.play({ type: 'dash' });
  audio.toggle();
  audio.toggle();
  assert.equal(audio.ctx, null);
  assert.equal(audio.muted, false);
});
