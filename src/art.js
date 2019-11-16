// Original cartoon art, drawn procedurally: cardboard boxes, the warehouse
// backdrop, the sky above the roof and the pallet.
import { WORLD_W, BOX_W, BOX_H, PALLET_X, PALLET_W, PALLET_H } from './rules.js';

export const INK = '#2b1a0f';
export const OUTLINE = 4;
export const ROOF_Y = 1000;
export const BG_BOTTOM = -320;
export const BG_TOP = ROOF_Y + 240;

export const BOX_VARIANTS = 4;
const BOX_COLORS = ['#dea262', '#d39352', '#e5b272', '#cc8a4c'];

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `rgb(${r},${g},${b})`;
}

/** Draw a cardboard box with its top-left at (0,0) in the current transform. */
export function drawBox(ctx, w, h, variant, outline = OUTLINE) {
  const base = BOX_COLORS[variant % BOX_COLORS.length];
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  roundRect(ctx, 0, 0, w, h, 6);
  ctx.fillStyle = base;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // lower shadow and top highlight
  ctx.fillStyle = shade(base, -0.1);
  ctx.fillRect(0, h - h * 0.18, w, h * 0.18);
  ctx.fillStyle = shade(base, 0.08);
  ctx.fillRect(0, 0, w, h * 0.06);
  // flap seam
  const seam = h * 0.3;
  ctx.strokeStyle = shade(base, -0.28);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, seam);
  ctx.lineTo(w, seam);
  ctx.stroke();
  // packing tape
  const tw = w * 0.17;
  ctx.fillStyle = 'rgba(244, 214, 160, 0.95)';
  ctx.fillRect(w / 2 - tw / 2, 0, tw, seam + h * 0.14);
  ctx.strokeStyle = shade(base, -0.22);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(w / 2 - tw / 2, -2, tw, seam + h * 0.14 + 2);
  // stickers
  ctx.lineWidth = 2;
  ctx.strokeStyle = INK;
  if (variant === 0) {
    ctx.fillStyle = '#fff6e6';
    roundRect(ctx, w * 0.1, h * 0.48, w * 0.3, h * 0.3, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    for (let i = 0; i < 3; i++) ctx.fillRect(w * 0.14, h * (0.54 + i * 0.07), w * (0.22 - i * 0.04), 2);
  } else if (variant === 1) {
    // "this way up" arrows
    ctx.strokeStyle = shade(base, -0.42);
    ctx.lineWidth = 3;
    for (const ax of [w * 0.68, w * 0.82]) {
      ctx.beginPath();
      ctx.moveTo(ax, h * 0.8);
      ctx.lineTo(ax, h * 0.5);
      ctx.moveTo(ax - 6, h * 0.58);
      ctx.lineTo(ax, h * 0.5);
      ctx.lineTo(ax + 6, h * 0.58);
      ctx.stroke();
    }
  } else if (variant === 2) {
    // fragile glass
    ctx.fillStyle = '#d9483b';
    roundRect(ctx, w * 0.62, h * 0.46, w * 0.26, h * 0.36, 3);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fff6e6';
    ctx.lineWidth = 2;
    const gx = w * 0.75;
    ctx.beginPath();
    ctx.moveTo(gx - 6, h * 0.52);
    ctx.quadraticCurveTo(gx, h * 0.66, gx + 6, h * 0.52);
    ctx.moveTo(gx, h * 0.62);
    ctx.lineTo(gx, h * 0.74);
    ctx.moveTo(gx - 5, h * 0.75);
    ctx.lineTo(gx + 5, h * 0.75);
    ctx.stroke();
  } else {
    // hand hole
    ctx.fillStyle = shade(base, -0.45);
    roundRect(ctx, w * 0.36, h * 0.52, w * 0.28, h * 0.12, h * 0.06);
    ctx.fill();
  }
  ctx.restore();
  roundRect(ctx, 0, 0, w, h, 6);
  ctx.strokeStyle = INK;
  ctx.lineWidth = outline;
  ctx.stroke();
  ctx.restore();
}

/** Pre-render box sprites at the given pixel density (pixels per world unit). */
export function makeBoxSprites(res) {
  const pad = OUTLINE;
  return Array.from({ length: BOX_VARIANTS }, (_, v) => {
    const c = document.createElement('canvas');
    c.width = Math.ceil((BOX_W + pad * 2) * res);
    c.height = Math.ceil((BOX_H + pad * 2) * res);
    const g = c.getContext('2d');
    g.scale(res, res);
    g.translate(pad, pad);
    drawBox(g, BOX_W, BOX_H, v);
    return { canvas: c, pad };
  });
}

/** Wooden pallet the stack sits on. `Y` maps world y to screen-space y. */
export function drawPallet(ctx, Y) {
  const x = PALLET_X - PALLET_W / 2;
  const top = Y(PALLET_H);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = OUTLINE;
  ctx.fillStyle = '#9a6a3c';
  for (const bx of [x + 4, PALLET_X - 11, x + PALLET_W - 26]) {
    ctx.fillRect(bx, top + 9, 22, PALLET_H - 9);
    ctx.strokeRect(bx, top + 9, 22, PALLET_H - 9);
  }
  ctx.fillStyle = '#c08a52';
  roundRect(ctx, x, top, PALLET_W, 11, 3);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(43,26,15,0.45)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x + (PALLET_W / 4) * i, top + 2);
    ctx.lineTo(x + (PALLET_W / 4) * i, top + 9);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Pre-render the warehouse (floor, wall, racks, windows, trusses, roof and the
 * skyline behind it) for world y in [BG_BOTTOM, BG_TOP]. Above the roof the
 * canvas is transparent so the live sky shows through.
 */
export function makeBackdrop(res) {
  const H = BG_TOP - BG_BOTTOM;
  const c = document.createElement('canvas');
  c.width = Math.ceil(WORLD_W * res);
  c.height = Math.ceil(H * res);
  const g = c.getContext('2d');
  g.scale(res, res);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const Y = (y) => BG_TOP - y;
  const rand = rng(7);

  // --- skyline behind the roof
  g.fillStyle = '#7b5f86';
  g.strokeStyle = '#4b3653';
  g.lineWidth = 3;
  const sky = [
    [0, 70, 150],
    [62, 120, 90],
    [130, 90, 190],
    [205, 150, 120],
    [262, 70, 70],
    [318, 82, 160],
  ];
  for (const [sx, sw, sh] of sky) {
    g.fillRect(sx, Y(ROOF_Y + sh), sw, sh + 10);
    g.strokeRect(sx, Y(ROOF_Y + sh), sw, sh + 10);
    g.fillStyle = 'rgba(255, 214, 140, 0.55)';
    for (let wy = ROOF_Y + 24; wy < ROOF_Y + sh - 12; wy += 22) {
      for (let wx = sx + 10; wx < sx + sw - 12; wx += 18) {
        if (rand() < 0.45) g.fillRect(wx, Y(wy + 9), 8, 9);
      }
    }
    g.fillStyle = '#7b5f86';
  }
  // water tower
  g.fillStyle = '#6a4f74';
  g.strokeStyle = '#4b3653';
  g.fillRect(286, Y(ROOF_Y + 135), 40, 46);
  g.strokeRect(286, Y(ROOF_Y + 135), 40, 46);
  g.beginPath();
  g.moveTo(282, Y(ROOF_Y + 135));
  g.lineTo(306, Y(ROOF_Y + 160));
  g.lineTo(330, Y(ROOF_Y + 135));
  g.closePath();
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(292, Y(ROOF_Y + 89));
  g.lineTo(288, Y(ROOF_Y + 20));
  g.moveTo(320, Y(ROOF_Y + 89));
  g.lineTo(324, Y(ROOF_Y + 20));
  g.stroke();

  // --- back wall
  g.fillStyle = '#76573f';
  g.fillRect(0, Y(ROOF_Y), WORLD_W, ROOF_Y);
  for (let x = 0; x < WORLD_W; x += 20) {
    g.fillStyle = 'rgba(40, 22, 10, 0.16)';
    g.fillRect(x + 12, Y(ROOF_Y), 6, ROOF_Y);
    g.fillStyle = 'rgba(255, 230, 200, 0.05)';
    g.fillRect(x + 2, Y(ROOF_Y), 4, ROOF_Y);
  }
  // wainscot
  g.fillStyle = '#5b402f';
  g.fillRect(0, Y(110), WORLD_W, 110);
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, Y(110));
  g.lineTo(WORLD_W, Y(110));
  g.stroke();

  // stencil
  g.save();
  g.fillStyle = 'rgba(255, 236, 210, 0.13)';
  g.font = '900 96px "Trebuchet MS", "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.fillText('BAY 7', WORLD_W / 2, Y(400));
  g.font = '900 26px "Trebuchet MS", "Arial Black", sans-serif';
  g.fillText('STACK SAFELY', WORLD_W / 2, Y(352));
  g.restore();

  // windows
  for (const wx of [58, 160, 262]) {
    const wy = 640;
    const ww = 80;
    const wh = 120;
    const grad = g.createLinearGradient(0, Y(wy + wh), 0, Y(wy));
    grad.addColorStop(0, '#9fd3f0');
    grad.addColorStop(1, '#ffe2a6');
    g.fillStyle = grad;
    g.fillRect(wx, Y(wy + wh), ww, wh);
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.strokeRect(wx, Y(wy + wh), ww, wh);
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(wx + ww / 2, Y(wy + wh));
    g.lineTo(wx + ww / 2, Y(wy));
    g.moveTo(wx, Y(wy + wh / 2));
    g.lineTo(wx + ww, Y(wy + wh / 2));
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath();
    g.moveTo(wx + 8, Y(wy + 12));
    g.lineTo(wx + 22, Y(wy + 12));
    g.lineTo(wx + 34, Y(wy + wh / 2 - 6));
    g.lineTo(wx + 20, Y(wy + wh / 2 - 6));
    g.fill();
  }

  // storage racks on both sides
  const rack = (x0, w) => {
    for (let level = 0; level < 5; level++) {
      const sy = 20 + level * 120;
      // stock
      let bx = x0 + 6;
      while (bx < x0 + w - 18) {
        const bw = 26 + Math.floor(rand() * 16);
        const bh = 24 + Math.floor(rand() * 26);
        if (bx + bw > x0 + w - 4) break;
        g.save();
        g.translate(bx, Y(sy + 8 + bh));
        drawBox(g, bw, bh, Math.floor(rand() * 4), 2.5);
        g.restore();
        bx += bw + 3;
      }
      // beam
      g.fillStyle = '#e0702f';
      g.strokeStyle = INK;
      g.lineWidth = 3;
      g.fillRect(x0 - 4, Y(sy + 8), w + 8, 9);
      g.strokeRect(x0 - 4, Y(sy + 8), w + 8, 9);
    }
    g.fillStyle = '#3f6d7a';
    for (const ux of [x0 - 8, x0 + w]) {
      g.fillRect(ux, Y(620), 8, 620);
      g.strokeRect(ux, Y(620), 8, 620);
    }
  };
  rack(24, 70);
  rack(306, 70);
  // push racks back a little
  g.fillStyle = 'rgba(70, 45, 30, 0.28)';
  g.fillRect(0, Y(640), WORLD_W, 640);

  // steel columns
  for (const cx of [0, WORLD_W - 18]) {
    g.fillStyle = '#b7542b';
    g.fillRect(cx, Y(ROOF_Y), 18, ROOF_Y);
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.strokeRect(cx, Y(ROOF_Y), 18, ROOF_Y);
    g.fillStyle = 'rgba(43,26,15,0.5)';
    for (let ry = 40; ry < ROOF_Y; ry += 70) {
      g.beginPath();
      g.arc(cx + 9, Y(ry), 2.4, 0, Math.PI * 2);
      g.fill();
    }
  }

  // trusses
  const tb = ROOF_Y - 80;
  const tt = ROOF_Y - 14;
  g.strokeStyle = '#4c3a31';
  g.lineWidth = 6;
  g.beginPath();
  for (let x = 0; x <= WORLD_W; x += 40) {
    g.moveTo(x, Y(tb));
    g.lineTo(x + 20, Y(tt));
    g.lineTo(x + 40, Y(tb));
  }
  g.stroke();
  g.fillStyle = '#5a463b';
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.fillRect(0, Y(tb + 5), WORLD_W, 10);
  g.strokeRect(-4, Y(tb + 5), WORLD_W + 8, 10);

  // hanging lamps with light cones
  for (const lx of [110, 290]) {
    const ly = tb - 60;
    const cone = g.createLinearGradient(0, Y(ly), 0, Y(ly - 320));
    cone.addColorStop(0, 'rgba(255, 228, 160, 0.28)');
    cone.addColorStop(1, 'rgba(255, 228, 160, 0)');
    g.fillStyle = cone;
    g.beginPath();
    g.moveTo(lx - 16, Y(ly));
    g.lineTo(lx + 16, Y(ly));
    g.lineTo(lx + 110, Y(ly - 320));
    g.lineTo(lx - 110, Y(ly - 320));
    g.closePath();
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(lx, Y(tb));
    g.lineTo(lx, Y(ly + 18));
    g.stroke();
    g.fillStyle = '#3e6b5c';
    g.lineWidth = 3.5;
    g.beginPath();
    g.moveTo(lx - 8, Y(ly + 18));
    g.lineTo(lx + 8, Y(ly + 18));
    g.lineTo(lx + 22, Y(ly));
    g.lineTo(lx - 22, Y(ly));
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#fff1b8';
    g.beginPath();
    g.arc(lx, Y(ly - 2), 7, 0, Math.PI);
    g.fill();
    g.stroke();
  }

  // roof slab: corrugated red metal with an eave
  const r0 = ROOF_Y - 14;
  const r1 = ROOF_Y + 22;
  g.fillStyle = '#a8432c';
  g.fillRect(-4, Y(r1), WORLD_W + 8, r1 - r0);
  g.fillStyle = 'rgba(255, 200, 170, 0.18)';
  for (let x = 0; x < WORLD_W; x += 16) g.fillRect(x, Y(r1), 6, r1 - r0);
  g.fillStyle = '#7f2f20';
  g.fillRect(-4, Y(r0 + 8), WORLD_W + 8, 8);
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.strokeRect(-4, Y(r1), WORLD_W + 8, r1 - r0);
  // gutter
  g.fillStyle = '#8f8a85';
  g.fillRect(-4, Y(r1 + 8), WORLD_W + 8, 8);
  g.strokeRect(-4, Y(r1 + 8), WORLD_W + 8, 8);

  // --- floor
  const fg = g.createLinearGradient(0, Y(0), 0, Y(BG_BOTTOM));
  fg.addColorStop(0, '#a79482');
  fg.addColorStop(1, '#6f5e50');
  g.fillStyle = fg;
  g.fillRect(0, Y(0), WORLD_W, -BG_BOTTOM);
  // hazard stripe at wall base
  g.save();
  g.beginPath();
  g.rect(0, Y(14), WORLD_W, 14);
  g.clip();
  g.fillStyle = '#f2c230';
  g.fillRect(0, Y(14), WORLD_W, 14);
  g.fillStyle = INK;
  for (let x = -20; x < WORLD_W + 20; x += 24) {
    g.beginPath();
    g.moveTo(x, Y(0));
    g.lineTo(x + 12, Y(0));
    g.lineTo(x + 26, Y(14));
    g.lineTo(x + 14, Y(14));
    g.fill();
  }
  g.restore();
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(0, Y(0));
  g.lineTo(WORLD_W, Y(0));
  g.moveTo(0, Y(14));
  g.lineTo(WORLD_W, Y(14));
  g.stroke();
  // floor markings
  g.fillStyle = 'rgba(242, 194, 48, 0.85)';
  g.fillRect(0, Y(-44), WORLD_W, 7);
  g.strokeStyle = 'rgba(43,26,15,0.25)';
  g.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const x = rand() * WORLD_W;
    const y = -70 - rand() * 220;
    g.beginPath();
    g.moveTo(x, Y(y));
    g.lineTo(x + 10 + rand() * 20, Y(y - 6 + rand() * 12));
    g.lineTo(x + 24 + rand() * 20, Y(y - 4 + rand() * 8));
    g.stroke();
  }
  return { canvas: c, top: BG_TOP, bottom: BG_BOTTOM };
}

// --- sky above the roof -------------------------------------------------
const SKY_STOPS = [
  [0, [255, 214, 158]],
  [1500, [152, 210, 242]],
  [4000, [92, 152, 222]],
  [7000, [48, 62, 134]],
  [10500, [16, 18, 50]],
];

function skyAt(y) {
  if (y <= SKY_STOPS[0][0]) return SKY_STOPS[0][1];
  for (let i = 1; i < SKY_STOPS.length; i++) {
    const [y1, c1] = SKY_STOPS[i];
    if (y <= y1) {
      const [y0, c0] = SKY_STOPS[i - 1];
      const t = (y - y0) / (y1 - y0);
      return c0.map((v, j) => Math.round(v + (c1[j] - v) * t));
    }
  }
  return SKY_STOPS[SKY_STOPS.length - 1][1];
}

const cloudRand = rng(42);
const CLOUDS = [];
for (let y = ROOF_Y + 160; y < 9000; y += 150 + cloudRand() * 140) {
  CLOUDS.push({
    x: cloudRand() * 520 - 60,
    y,
    s: 0.6 + cloudRand() * 0.8,
    v: 4 + cloudRand() * 10,
  });
}
const STARS = [];
{
  const r = rng(99);
  for (let i = 0; i < 260; i++) STARS.push({ x: r() * WORLD_W, y: 4500 + r() * 9000, s: 1 + r() * 1.8, p: r() * 6 });
}

/**
 * Draw the sky for the visible world range. Called in screen space where
 * `Y` maps world y to screen y and the view spans [bottom, top].
 */
export function drawSky(ctx, Y, bottom, top, time) {
  const cb = skyAt(bottom);
  const ct = skyAt(top);
  const grad = ctx.createLinearGradient(0, Y(bottom), 0, Y(top));
  grad.addColorStop(0, `rgb(${cb})`);
  grad.addColorStop(1, `rgb(${ct})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, Y(top), WORLD_W, top - bottom);

  if (top < ROOF_Y) return;

  // stars fade in with altitude
  const starA = Math.min(1, Math.max(0, (top - 5000) / 2500));
  if (starA > 0) {
    ctx.fillStyle = '#fff6d8';
    for (const s of STARS) {
      if (s.y < bottom || s.y > top) continue;
      ctx.globalAlpha = starA * (0.55 + 0.45 * Math.sin(time * 2 + s.p));
      ctx.fillRect(s.x, Y(s.y), s.s, s.s);
    }
    ctx.globalAlpha = 1;
  }

  for (const c of CLOUDS) {
    if (c.y + 60 < bottom || c.y - 60 > top) continue;
    const span = 560;
    const x = ((((c.x + time * c.v + 80) % span) + span) % span) - 80;
    drawCloud(ctx, x, Y(c.y), c.s);
  }
}

function drawCloud(ctx, x, y, s) {
  const puffs = [
    [0, 0, 22],
    [24, -10, 26],
    [52, 0, 20],
    [26, 8, 22],
  ];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = INK;
  for (const [px, py, r] of puffs) {
    ctx.beginPath();
    ctx.arc(px, py, r + 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff8ee';
  for (const [px, py, r] of puffs) {
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
