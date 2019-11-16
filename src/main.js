import './style.css';
import {
  WORLD_W,
  BOX_W,
  BOX_H,
  PALLET_H,
  DROP_H,
  GRAVITY,
  FALL_T,
  CRANE_MIN_X,
  craneSpeed,
  stepCrane,
  landingX,
  evaluateLanding,
  scoreLanding,
} from './rules.js';
import { INK, OUTLINE, BOX_VARIANTS, makeBoxSprites, makeBackdrop, drawSky, drawPallet, roundRect } from './art.js';
import { Sfx } from './audio.js';

// ---------------------------------------------------------------- constants
const STEP = 1 / 120; // fixed simulation step
const LOAD_T = 0.28; // time to hook the next box after a good landing
const COLLAPSE_T = 1.4; // how long the tumble plays before the results card
const RESTART_GUARD = 0.35; // ignore restart input right after the card appears
const CABLE = 62; // from held box top to the rail
const RAIL_H = 24;
const CAM_MIN = -100;
const FONT = '"Trebuchet MS", "Arial Rounded MT Bold", "Segoe UI", system-ui, sans-serif';

// ---------------------------------------------------------------- storage
const store = {
  get(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      /* storage unavailable: keep playing */
    }
  },
};
const BEST_KEY = 'boxdrop.best';
const SOUND_KEY = 'boxdrop.sound';

// ---------------------------------------------------------------- DOM
const stage = document.getElementById('stage');
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const el = {
  score: document.getElementById('score'),
  best: document.getElementById('best'),
  hint: document.getElementById('hint'),
  over: document.getElementById('over'),
  finalScore: document.getElementById('final-score'),
  finalBest: document.getElementById('final-best'),
  newBest: document.getElementById('new-best'),
  again: document.getElementById('again'),
  sound: document.getElementById('sound'),
};

const sfx = new Sfx();

// ---------------------------------------------------------------- view
const view = { cssW: 0, cssH: 0, dpr: 1, scale: 1, h: 0, topMargin: 120, sprites: null, bg: null };

function resize() {
  const r = stage.getBoundingClientRect();
  view.cssW = Math.max(1, r.width);
  view.cssH = Math.max(1, r.height);
  view.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  view.scale = view.cssW / WORLD_W;
  view.h = view.cssH / view.scale;
  canvas.width = Math.round(view.cssW * view.dpr);
  canvas.height = Math.round(view.cssH * view.dpr);
  const safeTop = parseFloat(getComputedStyle(el.score.parentElement).top) || 10;
  // keep the crane rail below the score readout
  view.topMargin = (safeTop + 118) / view.scale;
  const res = view.scale * view.dpr;
  view.sprites = makeBoxSprites(res);
  view.bg = makeBackdrop(Math.min(res, 2.4));
}

// ---------------------------------------------------------------- state
let best = parseInt(store.get(BEST_KEY), 10) || 0;
let s;

function stackTop(n = s.stack.length) {
  return PALLET_H + n * BOX_H;
}

function newGame() {
  s = {
    phase: 'play', // play | collapse | over
    time: 0,
    stack: [], // { x, v }
    score: 0,
    streak: 0,
    count: 0,
    crane: { x: CRANE_MIN_X, dir: 1 },
    craneY: PALLET_H + DROP_H, // bottom of the held box
    held: true,
    nextVariant: 0,
    loadT: 0,
    falling: null,
    dropped: false,
    camY: 0,
    shake: 0,
    wob: 0,
    wobV: 0,
    sq: 0,
    sqV: 0,
    tumblers: [],
    popups: [],
    particles: [],
    rings: [],
    overT: 0,
    newBest: false,
  };
  s.camY = cameraTarget();
  el.over.hidden = true;
  el.hint.classList.remove('gone');
  updateHud(false);
}

function speed() {
  return craneSpeed(s.count);
}

function railY() {
  return s.craneY + BOX_H + CABLE;
}

function cameraTarget() {
  return Math.max(CAM_MIN, railY() + RAIL_H + view.topMargin - view.h);
}

// ---------------------------------------------------------------- actions
function drop() {
  if (!s || s.phase !== 'play' || !s.held || s.falling) return false;
  s.held = false;
  s.dropped = true;
  el.hint.classList.add('gone');
  s.falling = {
    x0: s.crane.x,
    vx: s.crane.dir * speed(),
    y0: stackTop() + DROP_H, // constant height above the stack → constant fall time
    t: 0,
    v: s.nextVariant,
  };
  sfx.drop();
  return true;
}

function land() {
  const f = s.falling;
  s.falling = null;
  const x = landingX(f.x0, f.vx);
  const r = evaluateLanding(
    s.stack.map((b) => b.x),
    x,
  );
  if (r.result !== 'ok') {
    collapse(r, f, x);
    return;
  }
  const prevSpeed = speed();
  s.stack.push({ x, v: f.v });
  const sc = scoreLanding(s.streak, r.perfect);
  s.streak = sc.streak;
  s.score += sc.points;
  s.count += 1;
  s.nextVariant = (s.nextVariant + 1 + (s.count % 3 === 0 ? 1 : 0)) % BOX_VARIANTS;
  s.loadT = LOAD_T;

  // feel: bounce, sway, dust
  s.sq = -0.16;
  s.sqV = 0;
  s.wobV += Math.max(-40, Math.min(40, r.offset)) * 3 + f.vx * 0.12;
  const y = stackTop() - BOX_H;
  dust(x - BOX_W / 2, y, -1);
  dust(x + BOX_W / 2, y, 1);

  const side = x > WORLD_W / 2 + 40 ? -1 : 1;
  const px = x + side * (BOX_W / 2 + 34);
  const py = y + BOX_H * 0.55;
  if (r.perfect) {
    s.popups.push({ x: px, y: py, text: `+${sc.points}`, label: 'PERFECT', perfect: true, t: 0, life: 1.1 });
    s.rings.push({ x, y, t: 0 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      s.particles.push({
        kind: 'star',
        x: x + Math.cos(a) * 40,
        y: y + BOX_H / 2 + Math.sin(a) * 30,
        vx: Math.cos(a) * 140,
        vy: Math.sin(a) * 140 + 80,
        t: 0,
        life: 0.7,
        r: 6,
      });
    }
    s.shake = Math.min(6, 2 + s.streak);
    sfx.perfect(s.streak);
  } else {
    s.popups.push({ x: px, y: py, text: '+1', perfect: false, t: 0, life: 0.8 });
    sfx.thud(1);
  }
  if (speed() > prevSpeed) {
    s.popups.push({
      x: WORLD_W / 2,
      y: stackTop() + DROP_H * 0.55,
      text: 'SPEED UP!',
      banner: true,
      t: 0,
      life: 1.3,
    });
    sfx.speedUp();
  }
  updateHud(true);
}

function collapse(r, f, x) {
  s.phase = 'collapse';
  s.overT = 0;
  s.streak = 0;
  s.shake = 8;
  const top = stackTop();
  const dir = r.dir;
  if (r.result === 'miss') {
    const vx = Math.sign(f.vx) === dir ? f.vx : dir * Math.max(Math.abs(f.vx) * 0.6, 70);
    s.tumblers.push({ x, y: top + BOX_H / 2, vx, vy: -GRAVITY * FALL_T, a: 0, av: dir * 2.6, v: f.v });
  } else {
    const all = s.stack.concat([{ x, v: f.v }]);
    const k = r.failIndex;
    for (let j = k; j < all.length; j++) {
      const h = j - k;
      s.tumblers.push({
        x: all[j].x,
        y: PALLET_H + j * BOX_H + BOX_H / 2,
        vx: dir * (30 + h * 26),
        vy: j === all.length - 1 ? -GRAVITY * FALL_T * 0.4 : 20,
        a: 0,
        av: dir * (1.1 + h * 0.35),
        v: all[j].v,
      });
    }
    s.stack = all.slice(0, k);
  }
  sfx.collapse();
}

function gameOver() {
  s.phase = 'over';
  s.overT = 0;
  s.newBest = s.score > best;
  if (s.newBest) {
    best = s.score;
    store.set(BEST_KEY, String(best));
  }
  el.finalScore.textContent = s.score;
  el.finalBest.textContent = best;
  el.newBest.hidden = !s.newBest;
  el.over.hidden = false;
  updateHud(false);
  sfx.gameOver();
}

function restart() {
  if (!s || s.phase !== 'over' || s.overT < RESTART_GUARD) return;
  sfx.click();
  newGame();
}

// ---------------------------------------------------------------- effects
function dust(x, y, dir) {
  for (let i = 0; i < 5; i++) {
    s.particles.push({
      kind: 'dust',
      x,
      y: y + 4,
      vx: dir * (40 + Math.random() * 70),
      vy: 10 + Math.random() * 40,
      t: 0,
      life: 0.45 + Math.random() * 0.2,
      r: 4 + Math.random() * 5,
    });
  }
}

let lastHudScore = -1;
function updateHud(bump) {
  if (s.score !== lastHudScore) {
    el.score.textContent = s.score;
    lastHudScore = s.score;
    if (bump) {
      el.score.classList.remove('bump');
      void el.score.offsetWidth;
      el.score.classList.add('bump');
    }
  }
  el.best.textContent = Math.max(best, s.score);
}

// ---------------------------------------------------------------- update
function update(dt) {
  s.time += dt;
  if (s.phase === 'over') s.overT += dt;

  if (s.phase !== 'over') {
    const c = stepCrane(s.crane.x, s.crane.dir, speed(), dt);
    s.crane.x = c.x;
    s.crane.dir = c.dir;
  }

  if (s.phase === 'play' && !s.held && !s.falling) {
    s.loadT -= dt;
    if (s.loadT <= 0) {
      s.held = true;
      s.craneY = stackTop() + DROP_H;
    }
  }
  const targetY = stackTop() + DROP_H;
  s.craneY += (targetY - s.craneY) * (1 - Math.exp(-dt * 16));

  if (s.falling) {
    s.falling.t += dt;
    if (s.falling.t >= FALL_T) land();
  }

  if (s.phase === 'collapse') {
    s.overT += dt;
    if (s.overT >= COLLAPSE_T) gameOver();
  }

  // tumbling boxes (visual only)
  for (const b of s.tumblers) {
    b.vy -= GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.a += b.av * dt;
    const ext = Math.abs(Math.cos(b.a)) * (BOX_H / 2) + Math.abs(Math.sin(b.a)) * (BOX_W / 2);
    if (b.y - ext < 0) {
      b.y = ext;
      if (b.vy < 0) {
        b.vy = -b.vy * 0.28;
        if (b.vy < 40) b.vy = 0;
        b.vx *= 0.6;
        b.av *= 0.5;
      }
    }
  }

  // springs: top-of-stack sway and landing squash (visual only)
  s.wobV += (-220 * s.wob - 7 * s.wobV) * dt;
  s.wob += s.wobV * dt;
  s.sqV += (-900 * s.sq - 20 * s.sqV) * dt;
  s.sq += s.sqV * dt;
  s.shake = Math.max(0, s.shake - dt * 30);

  for (const p of s.particles) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'star') p.vy -= 500 * dt;
    else {
      p.vx *= 1 - 4 * dt;
      p.vy *= 1 - 3 * dt;
    }
  }
  s.particles = s.particles.filter((p) => p.t < p.life);
  for (const p of s.popups) p.t += dt;
  s.popups = s.popups.filter((p) => p.t < p.life);
  for (const r of s.rings) r.t += dt;
  s.rings = s.rings.filter((r) => r.t < 0.5);

  const ct = cameraTarget();
  s.camY += (ct - s.camY) * (1 - Math.exp(-dt * 10));
}

// ---------------------------------------------------------------- render
function render() {
  const k = view.scale * view.dpr;
  const viewTop = s.camY + view.h;
  let sx = 0;
  let sy = 0;
  if (s.shake > 0) {
    sx = (Math.random() - 0.5) * s.shake;
    sy = (Math.random() - 0.5) * s.shake;
  }
  const Y = (y) => viewTop - y + sy;
  ctx.setTransform(k, 0, 0, k, sx * k, 0);
  ctx.imageSmoothingEnabled = true;

  drawSky(ctx, Y, s.camY - 10, viewTop + 10, s.time);
  const bg = view.bg;
  if (s.camY < bg.top) {
    ctx.drawImage(bg.canvas, 0, Y(bg.top), WORLD_W, bg.top - bg.bottom);
  }

  // floor shadow under the pallet + pallet
  ctx.fillStyle = 'rgba(43,26,15,0.25)';
  ctx.beginPath();
  ctx.ellipse(WORLD_W / 2, Y(-2), 80, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  drawPallet(ctx, Y);

  // the stack
  const n = s.stack.length;
  const first = Math.max(0, Math.floor((s.camY - PALLET_H) / BOX_H) - 1);
  const last = Math.min(n - 1, Math.ceil((viewTop - PALLET_H) / BOX_H));
  for (let i = first; i <= last; i++) {
    const b = s.stack[i];
    const sway = s.wob * Math.max(0, Math.min(1, (i - (n - 7)) / 6));
    const isTop = i === n - 1 && s.phase === 'play';
    const bottom = PALLET_H + i * BOX_H;
    if (isTop) {
      const sqY = 1 + s.sq;
      const sqX = 1 - s.sq * 0.6;
      ctx.save();
      ctx.translate(b.x + sway, Y(bottom));
      ctx.scale(sqX, sqY);
      blitBox(b.v, 0, -BOX_H / 2, 0);
      ctx.restore();
    } else {
      blitBox(b.v, b.x + sway, Y(bottom + BOX_H / 2), 0);
    }
  }

  for (const t of s.tumblers) blitBox(t.v, t.x, Y(t.y), t.a);

  if (s.falling) {
    const f = s.falling;
    const fx = f.x0 + f.vx * f.t;
    const fy = f.y0 - 0.5 * GRAVITY * f.t * f.t;
    blitBox(f.v, fx, Y(fy + BOX_H / 2), 0);
  }

  drawCrane(Y);

  // perfect rings
  for (const r of s.rings) {
    const p = r.t / 0.5;
    const grow = 6 + p * 26;
    ctx.save();
    ctx.globalAlpha = 1 - p;
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 6 * (1 - p) + 1;
    roundRect(ctx, r.x - BOX_W / 2 - grow, Y(r.y + BOX_H) - grow, BOX_W + grow * 2, BOX_H + grow * 2, 10 + grow / 2);
    ctx.stroke();
    ctx.restore();
  }

  for (const p of s.particles) {
    const a = 1 - p.t / p.life;
    ctx.globalAlpha = Math.max(0, a);
    if (p.kind === 'dust') {
      ctx.fillStyle = '#e9d7bd';
      ctx.beginPath();
      ctx.arc(p.x, Y(p.y), p.r * (0.6 + p.t * 2), 0, Math.PI * 2);
      ctx.fill();
    } else {
      drawStar(p.x, Y(p.y), p.r, p.t * 8);
    }
  }
  ctx.globalAlpha = 1;

  for (const p of s.popups) drawPopup(p, Y);

  positionHint(viewTop);
}

function blitBox(variant, cx, cy, angle) {
  const sp = view.sprites[variant % view.sprites.length];
  const w = BOX_W + sp.pad * 2;
  const h = BOX_H + sp.pad * 2;
  if (angle) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-angle);
    ctx.drawImage(sp.canvas, -w / 2, -h / 2, w, h);
    ctx.restore();
  } else {
    ctx.drawImage(sp.canvas, cx - w / 2, cy - h / 2, w, h);
  }
}

function drawCrane(Y) {
  const ry = railY();
  const top = Y(ry + RAIL_H);
  // girder
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#f2b632';
  ctx.fillRect(-6, top, WORLD_W + 12, RAIL_H);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 0; x < WORLD_W + 30; x += 30) {
    ctx.moveTo(x, top + 4);
    ctx.lineTo(x + 15, top + RAIL_H - 4);
    ctx.lineTo(x + 30, top + 4);
  }
  ctx.stroke();
  ctx.lineWidth = OUTLINE;
  ctx.strokeRect(-6, top, WORLD_W + 12, RAIL_H);
  ctx.fillStyle = '#c98a17';
  ctx.fillRect(-6, top + RAIL_H - 5, WORLD_W + 12, 3);

  const x = s.crane.x;
  // trolley
  ctx.fillStyle = '#4b5d67';
  roundRect(ctx, x - 28, top + RAIL_H - 6, 56, 22, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2b3b44';
  for (const wx of [x - 16, x + 16]) {
    ctx.beginPath();
    ctx.arc(wx, top + RAIL_H - 4, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // warning light
  const blink = Math.sin(s.time * 10) > 0;
  ctx.fillStyle = blink ? '#ff6a3d' : '#a63a1f';
  ctx.beginPath();
  ctx.arc(x, top + RAIL_H + 6, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // cable & claw
  const boxTop = s.craneY + BOX_H;
  const clawY = Y(boxTop + 12);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 4, top + RAIL_H + 16);
  ctx.lineTo(x - 4, clawY);
  ctx.moveTo(x + 4, top + RAIL_H + 16);
  ctx.lineTo(x + 4, clawY);
  ctx.stroke();

  const open = s.held ? 0 : 10;
  ctx.fillStyle = '#7d8f98';
  ctx.lineWidth = OUTLINE;
  roundRect(ctx, x - 34 - open, clawY, 68 + open * 2, 12, 4);
  ctx.fill();
  ctx.stroke();
  for (const side of [-1, 1]) {
    const px = x + side * (BOX_W / 2 + 4 + open);
    ctx.beginPath();
    ctx.moveTo(px - 4, clawY + 6);
    ctx.lineTo(px + 4, clawY + 6);
    ctx.lineTo(px + 4 - side * 2, clawY + 30);
    ctx.lineTo(px - 4 - side * 2, clawY + 30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  if (s.held && s.phase === 'play') {
    blitBox(s.nextVariant, x, Y(s.craneY + BOX_H / 2), 0);
  }
  ctx.restore();
}

function drawStar(x, y, r, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = '#ffd23f';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function outlinedText(text, x, y, size, fill, stroke = 7) {
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.lineJoin = 'round';
  ctx.lineWidth = stroke;
  ctx.strokeStyle = INK;
  ctx.strokeText(text, x, y + size * 0.08);
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function drawPopup(p, Y) {
  const u = p.t / p.life;
  const rise = 46 * (1 - Math.pow(1 - Math.min(1, u * 1.4), 3));
  const alpha = u < 0.65 ? 1 : 1 - (u - 0.65) / 0.35;
  ctx.save();
  ctx.globalAlpha = Math.max(0, alpha);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (p.banner) {
    const pop = 1 + 0.4 * Math.exp(-p.t * 9);
    ctx.translate(p.x, Y(p.y));
    ctx.scale(pop, pop);
    ctx.rotate(-0.06);
    outlinedText(p.text, 0, 0, 38, '#ff7a3d', 9);
  } else if (p.perfect) {
    const pop = 1 + 0.7 * Math.exp(-p.t * 10) * Math.cos(p.t * 24);
    ctx.translate(p.x, Y(p.y + rise));
    ctx.scale(pop, pop);
    ctx.rotate(Math.sin(p.t * 9) * 0.06);
    outlinedText(p.label, 0, -24, 19, '#fff3c4', 6);
    outlinedText(p.text, 0, 6, 40, '#ffd23f', 8);
  } else {
    ctx.translate(p.x, Y(p.y + rise));
    outlinedText(p.text, 0, 0, 30, '#fff3dc', 7);
  }
  ctx.restore();
}

let hintTop = -1;
function positionHint(viewTop) {
  if (s.dropped) return;
  const px = Math.round((viewTop - s.craneY) * view.scale + 18);
  if (px !== hintTop) {
    hintTop = px;
    el.hint.style.top = `${px}px`;
  }
}

// ---------------------------------------------------------------- input
function isUi(target) {
  return target instanceof Element && target.closest('button, .over');
}

stage.addEventListener('pointerdown', (e) => {
  sfx.unlock();
  if (isUi(e.target)) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  e.preventDefault();
  drop();
});

// iOS only unlocks audio on certain gesture events
for (const type of ['touchend', 'click']) {
  window.addEventListener(type, () => sfx.unlock(), { passive: true });
}

window.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' && e.code !== 'Enter') return;
  sfx.unlock();
  if (s.phase === 'over') {
    e.preventDefault();
    if (!e.repeat) restart();
    return;
  }
  if (e.code === 'Space') {
    e.preventDefault();
    if (!e.repeat) drop();
  }
});

el.again.addEventListener('click', () => {
  sfx.unlock();
  restart();
  el.again.blur();
});
el.over.addEventListener('pointerdown', (e) => e.stopPropagation());

let soundOn = store.get(SOUND_KEY) !== '0';
function applySound() {
  sfx.setEnabled(soundOn);
  el.sound.setAttribute('aria-pressed', String(soundOn));
  el.sound.setAttribute('aria-label', soundOn ? 'Sound on' : 'Sound off');
}
el.sound.addEventListener('pointerdown', (e) => e.stopPropagation());
el.sound.addEventListener('click', () => {
  soundOn = !soundOn;
  store.set(SOUND_KEY, soundOn ? '1' : '0');
  sfx.unlock();
  applySound();
  sfx.click();
  el.sound.blur();
});
applySound();

// ---------------------------------------------------------------- loop
let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  acc += dt;
  while (acc >= STEP) {
    update(STEP);
    acc -= STEP;
  }
  render();
  requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => {
  last = performance.now();
});

new ResizeObserver(() => {
  resize();
  if (s) s.camY = cameraTarget();
}).observe(stage);

resize();
newGame();
requestAnimationFrame(frame);
