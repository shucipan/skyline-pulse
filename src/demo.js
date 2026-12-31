// A spectator can watch a round, then take over with a clean clock and score.
// These pilots only supply ordinary controls. All hits, awards and timings
// come from the same fixed-step simulation that handles live play.
import { advance, HZ } from './engine.js';

export const DEMO_SEED = 47;

function steer(game, pilot) {
  const distance = t => Math.hypot(t.x - pilot.x, t.y - pilot.y);
  const closest = objects => objects.reduce((a, b) => !a || distance(b) < distance(a) ? b : a, null);
  const gold = closest(game.beacons);
  const gate = closest(game.gates);
  const canDash = !pilot.cooldown && !pilot.stun;
  let aim = closest(game.nodes);
  if (gate && distance(gate) < 350) aim = gate;
  if (gold && (canDash || distance(gold) > 275)) aim = gold;
  if (!aim) return {};
  const dash = aim === gold && canDash && distance(aim) < 186;
  return { target: { x: aim.x, y: aim.y }, dash };
}

export function demonstration(game) {
  let steps = 0;
  let inputs = [];
  let width = game.width;
  return seconds => {
    if (game.ended || !Number.isFinite(seconds) || seconds < 0) return [];
    steps += seconds * HZ;
    const events = [];
    while (steps >= 1 - 1e-8 && !game.ended) {
      // Aim ten times a second, independently of the display refresh rate.
      if (!inputs.length || game.tick % 12 === 0 || game.width !== width) {
        inputs = game.players.map(player => steer(game, player));
        width = game.width;
      }
      events.push(...advance(game, 1 / HZ, inputs));
      for (const input of inputs) input.dash = false;
      steps = Math.max(0, steps - 1);
    }
    return events;
  };
}
