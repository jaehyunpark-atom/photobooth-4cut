// 프레임 배경. 이미지 파일 없이 canvas로 그린다(기본 5 + 크리스마스 10).
const rgba = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const WHITE = [255, 255, 255], GOLD = [255, 215, 90];

const SOLID = { '화이트': [255, 255, 255], '블랙': [20, 20, 20], '핑크': [255, 205, 220], '하늘': [190, 225, 255], '민트': [200, 240, 220] };

/** 문자열 시드 기반 난수(같은 프레임은 항상 같은 모양). */
function seededRng(str) {
  let h = 2166136261;
  for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => {
    h += 0x6D2B79F5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gradient(ctx, w, h, top, bottom) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, rgba(top));
  g.addColorStop(1, rgba(bottom));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function circle(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function sprinkle(ctx, rng, w, h, n, rmin, rmax, fill) {
  for (let i = 0; i < n; i++) circle(ctx, rng() * w, rng() * h, rmin + rng() * (rmax - rmin), fill);
}

function snowflake(ctx, cx, cy, r, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3, ca = Math.cos(a), sa = Math.sin(a);
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + r * ca, cy + r * sa);
    const bx = cx + 0.6 * r * ca, by = cy + 0.6 * r * sa;
    for (const s of [-1, 1]) {
      const ba = a + (s * Math.PI) / 6;
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + 0.3 * r * Math.cos(ba), by + 0.3 * r * Math.sin(ba));
    }
  }
  ctx.stroke();
}

function star(ctx, cx, cy, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45, a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(cx + rad * Math.cos(a), cy + rad * Math.sin(a));
  }
  ctx.closePath();
  ctx.fill();
}

function perimeter(w, h, inset, step) {
  const pts = [];
  for (let x = inset; x <= w - inset; x += step) pts.push([x, inset], [x, h - inset]);
  for (let y = inset + step; y < h - inset; y += step) pts.push([inset, y], [w - inset, y]);
  return pts;
}

function plaid(ctx, w, h, base, band, line) {
  ctx.fillStyle = rgba(base);
  ctx.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 80) {
    ctx.fillStyle = rgba(band, 0.43); ctx.fillRect(x, 0, 36, h);
    ctx.fillStyle = rgba(line, 0.78); ctx.fillRect(x + 16, 0, 3, h);
  }
  for (let y = 0; y < h; y += 80) {
    ctx.fillStyle = rgba(band, 0.43); ctx.fillRect(0, y, w, 36);
    ctx.fillStyle = rgba(line, 0.78); ctx.fillRect(0, y + 16, w, 3);
  }
}

const XMAS = {
  '크리스마스 눈오는밤': [(ctx, w, h, rng) => {
    gradient(ctx, w, h, [12, 26, 64], [40, 70, 120]);
    sprinkle(ctx, rng, w, h, 140, 2, 6, rgba(WHITE, 0.75));
    for (let i = 0; i < 14; i++) snowflake(ctx, rng() * w, rng() * h, 16 + rng() * 22, rgba(WHITE, 0.67), 2);
  }, ['⛄', '🎄']],
  '크리스마스 레드체크': [(ctx, w, h) => plaid(ctx, w, h, [150, 20, 30], [0, 0, 0], [255, 230, 200]), ['🎅', '🎁']],
  '크리스마스 그린체크': [(ctx, w, h) => plaid(ctx, w, h, [20, 90, 50], [0, 30, 10], [230, 200, 120]), ['🎄', '🎄']],
  '크리스마스 캔디케인': [(ctx, w, h) => {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgb(214,30,48)';
    const s = 40;
    for (let k = -h; k < w; k += 2 * s) {
      ctx.beginPath();
      ctx.moveTo(k, 0); ctx.lineTo(k + s, 0); ctx.lineTo(k + s + h, h); ctx.lineTo(k + h, h);
      ctx.closePath(); ctx.fill();
    }
  }, ['🎁', '🎁']],
  '크리스마스 골드별빛': [(ctx, w, h, rng) => {
    gradient(ctx, w, h, [8, 60, 40], [2, 35, 25]);
    for (let i = 0; i < 46; i++) star(ctx, rng() * w, rng() * h, 6 + rng() * 10, rgba(GOLD, 0.9));
    for (let i = 0; i < 6; i++) star(ctx, rng() * w, rng() * h, 28 + rng() * 12, rgba(GOLD, 0.78));
  }, ['⭐', '🎄']],
  '크리스마스 눈꽃': [(ctx, w, h, rng) => {
    gradient(ctx, w, h, [205, 230, 255], [250, 252, 255]);
    sprinkle(ctx, rng, w, h, 90, 2, 5, rgba(WHITE, 0.9));
    for (let i = 0; i < 16; i++) snowflake(ctx, rng() * w, rng() * h, 18 + rng() * 22, rgba([140, 185, 230], 0.75), 3);
  }, ['⛄', '⛄']],
  '크리스마스 산타': [(ctx, w, h, rng) => {
    gradient(ctx, w, h, [205, 22, 36], [150, 10, 25]);
    for (const [x, y] of perimeter(w, h, 15, 22)) circle(ctx, x, y, 18, '#fff');
    sprinkle(ctx, rng, w, h, 60, 2, 4, rgba(WHITE, 0.47));
  }, ['🎅', '🎅']],
  '크리스마스 트리조명': [(ctx, w, h, rng) => {
    gradient(ctx, w, h, [10, 12, 30], [28, 22, 48]);
    const colors = [[255, 70, 70], [80, 220, 110], [255, 215, 80], [90, 170, 255]];
    perimeter(w, h, 14, 34).forEach(([x, y], i) => {
      circle(ctx, x, y, 14, rgba(colors[i % 4], 0.27));
      circle(ctx, x, y, 7, rgba(colors[i % 4]));
    });
    sprinkle(ctx, rng, w, h, 70, 1, 3, rgba(WHITE, 0.63));
  }, ['🎄', '🎁']],
  '크리스마스 진저브레드': [(ctx, w, h, rng) => {
    gradient(ctx, w, h, [150, 92, 50], [112, 66, 36]);
    for (const [x, y] of perimeter(w, h, 13, 26)) circle(ctx, x, y, 5, '#fffaf0');
    const dots = [[220, 50, 60], [70, 170, 90], [255, 250, 240]];
    for (let i = 0; i < 30; i++) circle(ctx, rng() * w, rng() * h, 5, rgba(dots[Math.floor(rng() * 3)], 0.82));
  }, ['🍭', '🎄']],
  '크리스마스 오로라': [(ctx, w, h, rng) => {
    gradient(ctx, w, h, [5, 10, 35], [10, 40, 60]);
    for (const [color, phase, base] of [[[60, 255, 160], 0, 0.3], [[160, 90, 255], 2, 0.5], [[80, 200, 255], 4, 0.7]]) {
      ctx.fillStyle = rgba(color, 0.27);
      ctx.beginPath();
      for (let x = 0; x <= w + 20; x += 20) ctx.lineTo(x, h * base + 60 * Math.sin(x / 140 + phase));
      ctx.lineTo(w, h * base + 160); ctx.lineTo(0, h * base + 160);
      ctx.closePath(); ctx.fill();
    }
    sprinkle(ctx, rng, w, h, 110, 1, 3, rgba(WHITE, 0.78));
  }, ['⭐', '⛄']],
};

export const FRAME_NAMES = [...Object.keys(SOLID), ...Object.keys(XMAS)];

export function makeFrame(name, w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (SOLID[name]) { ctx.fillStyle = rgba(SOLID[name]); ctx.fillRect(0, 0, w, h); }
  else XMAS[name][0](ctx, w, h, seededRng(`${name}${w}x${h}`));
  return canvas;
}

export const cornerEmoji = (name) => (XMAS[name] ? XMAS[name][1] : null);
