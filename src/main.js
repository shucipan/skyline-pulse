import {
  advance, clamp, createGame, HZ, initials, leaderboard, PHASES, rankFor, SURGE_SECONDS, transposeArena
} from './engine.js';
import { ArcadeAudio } from './audio.js';
import { cabinetType, wordmark } from './art.js';
import { arenaSize, Renderer } from './renderer.js';
import { demonstration, DEMO_SEED } from './demo.js';
import { liveScore, openChannel, readScores, scoreKey } from './booth.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => document.querySelectorAll(selector);
const home = $('#home'), arena = $('#arena'), field = $('#field'), canvas = $('#game');
const panel = $('#panel'), content = $('#content');
const audio = new ArcadeAudio();
const renderer = new Renderer($('#sky'), canvas);
const number = value => value.toLocaleString('en-US');
const channel = openChannel();
const player2 = $('#p1').cloneNode(true);
player2.id = 'p2';
$('.clock').after(player2);
const hud = [$('#p1'), player2].map(el => ({
  el, name: el.querySelector('.player-label'), score: el.querySelector('strong'),
  combo: el.querySelector('.chain strong'), chain: el.querySelector('.chain i'),
  surge: el.querySelector('.power i'), state: el.querySelector('.power span')
}));
wordmark($('#wordmark'));
for (const el of $$('.display')) cabinetType(el, el.dataset.ink || '#ffffff');

let game = null, tour = null, screen = 'home', last = 0, lastInteraction = 0, idleId, noticeId, displayId;
const stored = readScores();
let scores = stored || [], persistent = stored !== null, lastBroadcast = -Infinity;
function broadcast(includeBoard = false) {
  if (!channel) return;
  lastBroadcast = performance.now();
  const data = { live: liveScore(game, screen) };
  if (includeBoard) data.board = scores;
  channel.postMessage(data);
}
if (channel) channel.onmessage = e => { if (e.data === 'ready') broadcast(true); };
window.addEventListener('storage', e => {
  if (e.key === scoreKey || e.key === null) scores = readScores() ?? scores;
});

function saveScore(name, score) {
  scores = leaderboard(persistent ? readScores() ?? scores : scores, { name, score });
  try {
    localStorage.setItem(scoreKey, JSON.stringify(scores));
    persistent = true;
  } catch {
    persistent = false;
  }
  broadcast(true);
}

const keys = new Set(), touches = new Map();
const input = [{}, {}];
const coarse = matchMedia('(pointer: coarse)').matches;
function clearInput() {
  keys.clear();
  touches.clear();
  input.forEach(p => { p.target = null; p.dx = p.dy = 0; p.dash = false; });
}
function controlChange() {
  lastInteraction = performance.now();
}

function showNotice(message) {
  const box = $('#notice');
  box.textContent = message;
  box.hidden = false;
  clearTimeout(noticeId);
  noticeId = setTimeout(() => { box.hidden = true; }, 2600);
}

function toggleAudio() {
  audio.toggle();
  const text = audio.muted ? 'Unmute sound' : 'Mute sound';
  for (const button of $$('[data-audio]')) {
    button.setAttribute('aria-label', text);
    button.title = text + ' (M)';
    button.querySelector('use').setAttribute('href', audio.muted ? '#audio-off' : '#audio-on');
  }
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    showNotice('Full screen is unavailable in this browser.');
  }
}
document.addEventListener('fullscreenchange', () => {
  const full = !!document.fullscreenElement;
  const label = full ? 'Exit full screen' : 'Full screen';
  $('#fullscreen').setAttribute('aria-label', label);
  $('#fullscreen').title = label + ' (F)';
  $('#fullscreen use').setAttribute('href', full ? '#shrink' : '#expand');
});
$('#fullscreen').hidden = !document.fullscreenEnabled;
$('#fullscreen').addEventListener('click', toggleFullscreen);
for (const button of $$('[data-audio]')) button.addEventListener('click', toggleAudio);

function closePanel() {
  clearTimeout(idleId);
  clearInterval(displayId);
  if (panel.open) panel.close();
}

function goHome() {
  closePanel();
  game = null;
  tour = null;
  screen = 'home';
  broadcast();
  clearInput();
  home.hidden = false;
  arena.hidden = true;
  renderer.reset();
  renderer.resize(null);
  renderer.attract(performance.now() / 1000, false);
}

function setIdle() {
  clearTimeout(idleId);
  if (panel.open) idleId = setTimeout(goHome, screen === 'results' ? 45000 : 90000);
}

function openPanel(state, eyebrow, title, html) {
  closePanel();
  screen = state;
  broadcast();
  // Keep a paused or final score visible until its dialog closes. If this
  // window disappears, the spectator screen still expires the stale score.
  if (channel && (state === 'paused' || state === 'results')) {
    displayId = setInterval(() => broadcast(), 3000);
  }
  $('#subtitle').textContent = eyebrow;
  $('#panel-title').textContent = title;
  content.innerHTML = html;
  panel.showModal();
  panel.scrollTop = 0;
  (content.querySelector('input, .primary') || $('#dismiss')).focus({ preventScroll: true });
  setIdle();
}

function start(mode) {
  closePanel();
  clearInput();
  controlChange();
  audio.unlock();
  audio.play({ type: 'start' });
  home.hidden = true;
  arena.hidden = false;
  arena.classList.toggle('versus', mode === 'versus');
  const demo = mode === 'demo';
  arena.classList.toggle('demo', demo);
  $('#join').hidden = !demo;
  const pauseButton = $('#pause-game');
  pauseButton.setAttribute('aria-label', demo ? 'End demo' : 'Pause');
  pauseButton.title = (demo ? 'End demo' : 'Pause') + ' (Esc)';
  pauseButton.querySelector('use').setAttribute('href', demo ? '#close' : '#pause');
  player2.hidden = mode !== 'versus';
  const aspect = field.clientWidth / field.clientHeight;
  const seed = demo ? DEMO_SEED : Math.floor(Math.random() * 4294967296);
  game = createGame({ mode, seed, ...arenaSize(aspect) });
  tour = demo ? demonstration(game) : null;
  screen = 'running';
  broadcast();
  renderer.reset();
  renderer.resize(game);
  renderer.attract(0, true);
  renderer.arena(game, 0);
  last = performance.now();
  document.activeElement?.blur();
  updateHud();
}

function pause() {
  if (screen !== 'running') return;
  if (tour) return goHome();
  clearInput();
  openPanel('paused', game.mode === 'practice' ? 'Practice' : game.mode === 'versus' ? '2P Versus' : 'Booth run',
    'Paused', `
      <p>${game.mode === 'versus'
        ? 'P1 uses WASD + Space. P2 uses arrows + Enter. On touchscreens, start on your side, then steer anywhere.'
        : 'Steer with the pointer, WASD or arrows. Click, tap or press Space to dash through gold.'}</p>
      <button class="action primary" data-command="resume">RESUME</button>
      <button class="action" data-mode="${game.mode}">RESTART</button>
      <button class="link" data-command="home">Back to menu</button>`);
}

function resume() {
  if (screen !== 'paused') return;
  closePanel();
  controlChange();
  clearInput();
  audio.unlock();
  screen = 'running';
  broadcast();
  last = performance.now();
  document.activeElement?.blur();
}

function dismiss() {
  if (screen === 'paused') resume();
  else goHome();
}
$('#dismiss').addEventListener('click', dismiss);
$('#pause-game').addEventListener('click', pause);
panel.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
panel.addEventListener('pointerdown', setIdle);
panel.addEventListener('input', setIdle);
panel.addEventListener('click', e => { if (e.target === panel) dismiss(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('blur', () => { if (screen === 'running') pause(); });

function board(saved = false) {
  const rows = scores.map((r, i) => `
    <li><span>${String(i + 1).padStart(2, '0')}</span><span>${r.name}</span>
        <span>${number(r.score)}</span><span>${rankFor(r.score)}</span></li>`).join('');
  openPanel('board', saved ? 'Score saved' : 'Local top 10', 'Leaderboard', `
    ${rows ? '<ol class="scoreboard">' + rows + '</ol>' : '<p>Be the first to set a booth record.</p>'}
    <p class="muted">${persistent ? 'Solo booth runs on this device' : 'Storage unavailable. Scores last until this page closes.'}</p>
    <a class="display-link" href="./display.html" target="_blank" rel="noopener">Open spectator display ↗</a>
    <button class="action primary" data-mode="booth">${saved ? 'PLAY AGAIN' : 'PLAY 60s BOOTH RUN'}</button>
    <button class="link" data-command="home">Back to menu</button>`);
}

function help() {
  openPanel('instructions', 'Flight manual', 'How to play', `
    <div class="rules">
      <p><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="none" stroke="#48ecff" stroke-width="2"/>
        <path d="M18 6l10 12-10 12L8 18z" fill="#4ceeff"/></svg>
        <span><b>Relay nodes</b> score 100. Collect them quickly to build a chain up to ×8.</span></p>
      <p><svg viewBox="0 0 36 36"><path fill="#ffda52" d="M18 1l5 11 12 2-9 8 2 12-10-6-10 6 2-12-9-8 12-2z"/></svg>
        <span><b>Storm beacons</b> score 300. Dash through gold to clear nearby beams and trigger 3.5 seconds of slow motion and double points.</span></p>
      <p><svg viewBox="0 0 36 36" fill="none" stroke="#68ffbb" stroke-width="2">
        <circle cx="18" cy="18" r="16"/><circle cx="18" cy="18" r="11"/></svg>
        <span><b>Overclock gates</b> boost your multiplier by two. Fly through the green rings.</span></p>
      <p><svg viewBox="0 0 36 36"><path stroke="#ff4074" stroke-width="6" d="M4 29L32 7"/>
        <path stroke="#fff" stroke-width="1.5" d="M4 29L32 7"/></svg>
        <span><b>Static beams</b> break your chain. Dashes pass safely through red.</span></p>
    </div>
    <p>Move with a pointer, drag, WASD or arrows. Dash with a click, tap or Space.</p>
    <p class="muted">2P shares one arena. P1 uses WASD + Space, P2 uses arrows + Enter. Touch players start on opposite sides. Practice has no time limit.</p>
    <button class="action primary" data-mode="booth">PLAY 60s BOOTH RUN</button>`);
}

function results() {
  if (tour) {
    openPanel('results', 'Demo complete', 'Your turn!', `
      <p>Try a fresh run. Steer through blue, then dash through gold. Only your own runs count toward the leaderboard.</p>
      <button class="action primary" data-mode="booth">PLAY 60s BOOTH RUN</button>
      <button class="link" data-command="home">Back to menu</button>`);
    return;
  }
  const [a, b] = game.players;
  const winner = !b ? 'Run complete' : a.score === b.score ? 'Dead heat!' : 'Player ' + (a.score > b.score ? 1 : 2) + ' wins!';
  const runner = p => `
    <div class="results">
      <span class="rank" aria-label="Rank ${p.rank}">${p.rank}</span>
      <div><small>${b ? 'Player ' + (p.id + 1) : 'Score'}</small><strong>${number(p.score)}</strong></div>
      <div><small>Best combo</small><strong>×${p.best}</strong></div>
    </div>`;
  const qualifies = !b && (scores.length < 10 || a.score > scores[9].score);
  const form = `<form id="entry">
    <label for="name">Enter three initials for the local top 10</label>
    <input id="name" class="initials" placeholder="AAA" required pattern="[A-Z]{3}" maxlength="3"
      autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Three initials">
    <button class="action" id="save" disabled>SAVE SCORE</button></form>`;
  openPanel('results', b ? '2P Versus' : '60s booth run', winner, `
    ${runner(a)}${b ? runner(b) : '<p>' + a.collected + ' pickups · ' + a.surges + ' surges · ' + a.hits + ' beam hits</p>'}
    ${qualifies ? form : b ? '' : '<p class="muted">Top 10 cutoff · ' + number(scores[9].score) + '</p>'}
    <button class="action primary" data-mode="${game.mode}">${b ? 'REMATCH' : 'PLAY AGAIN'}</button>
    <button class="link" data-command="home">Back to menu</button>`);
  if (qualifies) {
    const name = $('#name');
    name.addEventListener('input', () => {
      name.value = initials(name.value);
      $('#save').disabled = name.value.length !== 3;
    });
    $('#entry').addEventListener('submit', e => {
      e.preventDefault();
      const clean = initials(name.value);
      if (clean.length !== 3 || screen !== 'results') return;
      saveScore(clean, a.score);
      board(true);
    });
  }
}

$('#instructions').addEventListener('click', help);
$('#leaders').addEventListener('click', () => board());
document.addEventListener('click', e => {
  const button = e.target.closest('button');
  if (!button) return;
  if (button.dataset.mode) start(button.dataset.mode);
  if (button.dataset.command === 'home') goHome();
  if (button.dataset.command === 'resume') resume();
});

const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
const moveKeys = ['KeyA', 'KeyD', 'KeyW', 'KeyS'];
window.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'INPUT') return;
  if (e.code === 'Escape' && screen === 'running') {
    e.preventDefault();
    pause();
    return;
  }
  if (e.code === 'KeyM' || e.code === 'KeyF') {
    if (!e.repeat) (e.code === 'KeyM' ? toggleAudio : toggleFullscreen)();
    return;
  }
  if (screen === 'home' && e.code === 'Enter' && e.target === document.body && !e.repeat) {
    start('booth');
    return;
  }
  if (screen !== 'running' || ![...arrows, ...moveKeys, 'Space', 'Enter'].includes(e.code)) return;
  e.preventDefault();
  if (tour) {
    if (!e.repeat && (e.code === 'Enter' || e.code === 'Space')) start('booth');
    return;
  }
  controlChange();
  const id = game.mode === 'versus' && (arrows.includes(e.code) || e.code === 'Enter') ? 1 : 0;
  if (e.code === 'Space' || e.code === 'Enter') {
    if (!e.repeat) input[id].dash = true;
  } else {
    keys.add(e.code);
    input[id].target = null;
  }
});
window.addEventListener('keyup', e => { keys.delete(e.code); });

function point(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: clamp((e.clientX - rect.left) * game.width / rect.width, 0, game.width),
    y: clamp((e.clientY - rect.top) * game.height / rect.height, 0, game.height)
  };
}
canvas.addEventListener('pointerdown', e => {
  if (screen !== 'running' || e.button !== 0) return;
  e.preventDefault();
  if (tour) return start('booth');
  controlChange();
  const target = point(e);
  const touch = e.pointerType !== 'mouse';
  const id = touch && game.mode === 'versus' && target.x > game.width / 2 ? 1 : 0;
  if (touch && [...touches.values()].some(t => t.id === id)) return;
  input[id].target = target;
  if (!touch) input[id].dash = true;
  else {
    touches.set(e.pointerId, { id, x: e.clientX, y: e.clientY, start: performance.now() });
    canvas.setPointerCapture(e.pointerId);
  }
});
canvas.addEventListener('pointermove', e => {
  if (screen !== 'running' || tour) return;
  const touch = touches.get(e.pointerId);
  if (e.pointerType !== 'mouse' && !touch) return;
  controlChange();
  input[touch?.id ?? 0].target = point(e);
});
function endPointer(e) {
  const touch = touches.get(e.pointerId);
  if (!touch || screen !== 'running') return;
  const tap = e.type === 'pointerup' && performance.now() - touch.start < 245 &&
    Math.hypot(e.clientX - touch.x, e.clientY - touch.y) < 16;
  input[touch.id].target = tap ? point(e) : null;
  if (tap) input[touch.id].dash = true;
  touches.delete(e.pointerId);
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

function readInput() {
  for (const p of input) p.dx = p.dy = 0;
  for (const group of [moveKeys, arrows]) {
    const id = group === arrows && game.mode === 'versus' ? 1 : 0;
    const [left, right, up, down] = group.map(k => Number(keys.has(k)));
    input[id].dx += right - left;
    input[id].dy += down - up;
    if (input[id].dx || input[id].dy) input[id].target = null;
  }
}

function put(el, value) {
  if (el.textContent !== value) el.textContent = value;
}

function updateHud() {
  const versus = game.mode === 'versus', practice = game.mode === 'practice';
  const phase = PHASES[game.phase];
  const seconds = Math.ceil(game.remaining);
  put($('#timer'), practice ? '∞' : String(seconds).padStart(2, '0'));
  $('#timer').classList.toggle('rush', !practice && seconds <= 5);
  put($('#phase'), practice ? 'Practice' : phase.name);
  game.players.forEach((p, i) => {
    const ui = hud[i];
    put(ui.name, tour ? 'Demo' : versus ? 'P' + (i + 1) : 'Score');
    put(ui.score, number(p.score));
    put(ui.combo, '×' + p.combo);
    ui.el.classList.toggle('surging', !!p.surge);
    ui.chain.style.transform = 'scaleX(' + p.comboLeft / (phase.window * HZ) + ')';
    ui.surge.style.transform = 'scaleX(' + p.surge / (SURGE_SECONDS * HZ) + ')';
    put(ui.state, p.surge ? '2×  ' + (p.surge / HZ).toFixed(1) + 's' : 'Dash through gold');
    const dash = p.cooldown ? 'Dash ' + (p.cooldown / HZ).toFixed(1) + 's' : 'Dash ready';
    put($(i ? '#dash-two' : '#dash-one'), (versus ? 'P' + (i + 1) + ' ' : '') + dash);
  });
  if (!versus) put($('#dash-two'), '');
  let hint = versus ? (coarse ? 'Start on your side • Drag to steer • Tap to dash' : 'P1  WASD + Space    /    P2  Arrows + Enter')
    : (coarse ? 'Drag to move • Tap to dash' : 'Mouse or WASD to move  •  Click or Space to dash');
  if (!versus && (practice || game.tick > 6 * HZ)) {
    hint = ['Chain blue relays for up to ×8', 'Dash through gold for Cloud Surge', 'Dodge red or dash through it', 'Green rings boost your combo by two'][Math.floor(game.tick / (5 * HZ)) % 4];
  }
  if (!versus && game.players[0].surge) hint = 'Cloud Surge • 2× points • ' + (game.players[0].surge / HZ).toFixed(1) + 's';
  if (tour) {
    const pilot = game.players[0];
    hint = pilot.stun || pilot.immune ? 'Red beams break the chain. Dash to dodge.'
      : pilot.surge ? 'Gold slows the field and doubles the points.'
      : game.beacons.length ? 'Dash through a gold star for a surge.'
      : game.gates.length ? 'Fly through green rings for two combo steps.'
      : 'Link blue diamonds for up to ×8 points.';
  }
  put($('#tip'), hint);
}

function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.1);
  last = now;
  if (!game) renderer.attract(now / 1000, false);
  if (screen === 'running') {
    if (game.mode === 'practice' && now - lastInteraction > 90000 && !keys.size && !touches.size) goHome();
    else {
      readInput();
      const events = tour ? tour(dt) : advance(game, dt, input);
      input.forEach(p => { p.dash = false; });
      renderer.effects(events);
      events.forEach(event => audio.play(event));
      renderer.arena(game, dt);
      updateHud();
      if (game.ended) results();
      else if (channel && now - lastBroadcast >= 250) broadcast();
    }
  }
  requestAnimationFrame(frame);
}
window.addEventListener('resize', () => {
  if (game && (field.clientWidth > field.clientHeight) !== (game.width > game.height)) {
    clearInput();
    transposeArena(game);
    renderer.reset();
  }
  renderer.resize(game);
  renderer.attract(performance.now() / 1000, !!game);
  if (game) renderer.arena(game, 0);
});
goHome();
requestAnimationFrame(frame);
