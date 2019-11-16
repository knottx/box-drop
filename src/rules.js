// Deterministic game rules. Everything here is in world units and is pure,
// so it can be unit-tested without a browser. Visual effects (wobble, bounce,
// tumbling) never feed back into these calculations.

export const WORLD_W = 400;
export const BOX_W = 96;
export const BOX_H = 72;

export const PALLET_X = WORLD_W / 2;
export const PALLET_W = 120;
export const PALLET_H = 22;

/** Max |offset| from the supporting box's center that still counts as Perfect. */
export const PERFECT_TOL = 6;

/** Height of the box bottom above the stack top at the moment of release. */
export const DROP_H = 210;
export const GRAVITY = 1900;
/** Fall time is constant because the release height above the stack is constant. */
export const FALL_T = Math.sqrt((2 * DROP_H) / GRAVITY);

export const CRANE_MIN_X = 64;
export const CRANE_MAX_X = WORLD_W - 64;
export const SPEED_BASE = 120;
export const SPEED_STEP = 22;
export const SPEED_MAX = 300;
export const BOXES_PER_LEVEL = 10;

const EPS = 1e-9;

/** Crane speed (world units/s) for a given number of successfully stacked boxes. */
export function craneSpeed(boxCount) {
  const level = Math.floor(boxCount / BOXES_PER_LEVEL);
  return Math.min(SPEED_BASE + level * SPEED_STEP, SPEED_MAX);
}

/**
 * Advance the crane one step. It bounces between CRANE_MIN_X and CRANE_MAX_X
 * at constant speed so the timing is learnable.
 */
export function stepCrane(x, dir, speed, dt) {
  let nx = x + dir * speed * dt;
  let nd = dir;
  if (nx > CRANE_MAX_X) {
    nx = 2 * CRANE_MAX_X - nx;
    nd = -1;
  } else if (nx < CRANE_MIN_X) {
    nx = 2 * CRANE_MIN_X - nx;
    nd = 1;
  }
  return { x: nx, dir: nd };
}

/** Horizontal landing position of a box released at x0 with horizontal velocity vx. */
export function landingX(x0, vx) {
  return x0 + vx * FALL_T;
}

/** Overlap interval of two horizontal spans centered at a/b with widths wa/wb. */
function overlap(a, wa, b, wb) {
  const lo = Math.max(a - wa / 2, b - wb / 2);
  const hi = Math.min(a + wa / 2, b + wb / 2);
  return { lo, hi, width: hi - lo };
}

/**
 * Evaluate a box landing at center x on top of `stack` (array of box center x,
 * bottom to top) which rests on the pallet.
 *
 * Returns:
 *  - { result: 'miss', dir }                    no overlap with the support at impact
 *  - { result: 'unstable', failIndex, dir }      the center of mass of the boxes above
 *                                                 some contact falls outside that contact
 *  - { result: 'ok', perfect, offset }
 *
 * failIndex is the index (in the stack including the new box) of the lowest box
 * that loses support; it and every box above it topple in direction `dir`.
 */
export function evaluateLanding(stack, x) {
  const supX = stack.length ? stack[stack.length - 1] : PALLET_X;
  const supW = stack.length ? BOX_W : PALLET_W;
  const offset = x - supX;

  if (overlap(x, BOX_W, supX, supW).width <= EPS) {
    return { result: 'miss', dir: Math.sign(offset) || 1, offset };
  }

  const boxes = stack.concat([x]);
  const n = boxes.length;
  // Walk contacts from the top down, accumulating the mass above each contact.
  let sum = 0;
  let failIndex = -1;
  let failDir = 1;
  for (let k = n - 1; k >= 0; k--) {
    sum += boxes[k];
    const com = sum / (n - k);
    const below = k > 0 ? boxes[k - 1] : PALLET_X;
    const belowW = k > 0 ? BOX_W : PALLET_W;
    const c = overlap(boxes[k], BOX_W, below, belowW);
    if (com < c.lo - EPS || com > c.hi + EPS) {
      failIndex = k; // keep going: the lowest failing contact wins
      failDir = com > c.hi ? 1 : -1;
    }
  }
  if (failIndex >= 0) {
    return { result: 'unstable', failIndex, dir: failDir, offset };
  }

  return { result: 'ok', perfect: Math.abs(offset) <= PERFECT_TOL, offset };
}

/**
 * Score a successful landing. A normal landing is +1 and resets the streak.
 * Successive Perfect landings score +2, +3, +4, ...
 */
export function scoreLanding(streak, perfect) {
  if (!perfect) return { points: 1, streak: 0 };
  const next = streak + 1;
  return { points: next + 1, streak: next };
}
