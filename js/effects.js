// 카메라 프레임 보정: 거울 모드, 4:3 크롭, 화사함, 필터.
export const FILTERS = ['원본', '흑백', '세피아', '빈티지', '쿨톤'];

function brighten(ctx, w, h, b) {
  const g = Math.round(70 * b);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = `rgb(${g},${g},${g})`;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

function tone(name, r, g, b) {
  if (name === '흑백') { const y = 0.299 * r + 0.587 * g + 0.114 * b; return [y, y, y]; }
  if (name === '세피아') {
    return [0.393 * r + 0.769 * g + 0.189 * b, 0.349 * r + 0.686 * g + 0.168 * b, 0.272 * r + 0.534 * g + 0.131 * b];
  }
  if (name === '빈티지') return [(r * 0.9 + 25) * 1.08, g * 0.9 + 25, (b * 0.9 + 25) * 0.9];
  if (name === '쿨톤') return [r * 0.92, g, b * 1.12];
  return [r, g, b];
}

function applyFilter(ctx, w, h, name, k) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const [r, g, b] = tone(name, d[i], d[i + 1], d[i + 2]);
    d[i] = clamp(d[i] + (r - d[i]) * k);
    d[i + 1] = clamp(d[i + 1] + (g - d[i + 1]) * k);
    d[i + 2] = clamp(d[i + 2] + (b - d[i + 2]) * k);
  }
  ctx.putImageData(img, 0, 0);
}

/** src(video/canvas)를 out 캔버스에 w x w*3/4 로 그리고 보정한다. 옵션 값은 모두 0~100. */
export function processFrame(src, out, { w, mirror, filter, filterStrength, bright }) {
  const W = w, H = Math.round((w * 3) / 4);
  if (out.width !== W || out.height !== H) { out.width = W; out.height = H; }
  const sw = src.videoWidth || src.width, sh = src.videoHeight || src.height;
  if (!sw || !sh) return false;
  const cw = sw / sh > 4 / 3 ? (sh * 4) / 3 : sw;
  const ch = sw / sh > 4 / 3 ? sh : (sw * 3) / 4;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.save();
  if (mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); }
  ctx.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, W, H);
  ctx.restore();
  if (bright > 0) brighten(ctx, W, H, bright / 100);
  if (filter !== '원본' && filterStrength > 0) applyFilter(ctx, W, H, filter, filterStrength / 100);
  return true;
}
