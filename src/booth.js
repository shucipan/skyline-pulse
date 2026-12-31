import { leaderboard } from './engine.js';

export const scoreKey = 'skyline-pulse.booth.v1';

// No server or network needed. A scoreboard on another screen can subscribe
// from the same origin and browser profile. Private browsing can disable this.
export function openChannel() {
  try {
    return new BroadcastChannel(scoreKey + '.display');
  } catch {
    return null;
  }
}

export function readScores() {
  try {
    return leaderboard(JSON.parse(localStorage.getItem(scoreKey) || '[]'));
  } catch {
    return null;
  }
}

const labels = { booth: 'Solo', versus: 'Versus', practice: 'Practice', demo: 'Demo' };

export function liveScore(game, screen) {
  if (!game || !['running', 'paused', 'results'].includes(screen)) return null;
  return {
    mode: game.mode, status: screen,
    seconds: Math.ceil(game.remaining),
    scores: game.players.map(p => p.score)
  };
}

export function describeScore(data) {
  if (!data || typeof data.mode !== 'string' || !Object.hasOwn(labels, data.mode) ||
      !['running', 'paused', 'results'].includes(data.status) ||
      !Number.isInteger(data.seconds) || data.seconds < 0 || data.seconds > 60 ||
      !Array.isArray(data.scores) || data.scores.length !== (data.mode === 'versus' ? 2 : 1) ||
      !Array.from(data.scores).every(n => Number.isSafeInteger(n) && n >= 0)) return null;
  const clock = data.mode === 'practice' ? '∞' : data.seconds + 's';
  const status = data.status === 'results' ? 'Final' : data.status === 'paused' ? 'Paused' : clock;
  const scores = data.scores.map(n => n.toLocaleString('en-US'));
  return {
    title: labels[data.mode] + '  ·  ' + status,
    value: scores.join('  /  '),
    caption: scores.length === 2 ? 'Player 1   /   Player 2' : data.mode !== 'booth' ? 'Unranked' :
      data.status === 'results' ? 'Final score' : 'Live score'
  };
}
