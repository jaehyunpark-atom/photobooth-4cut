// 카메라 프레임 보정(거울 모드, 4:3 크롭, 화사함)과 필터. 필터는 촬영 후 편집 화면에서 적용한다.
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

// 필터는 모두 "3x3 행렬 + 상수"로 표현된다: out = M * [r,g,b] + o
const FILTER_MATRICES = {
  '흑백': { m: [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114], o: [0, 0, 0] },
  '세피아': { m: [0.393, 0.769, 0.189, 0.349, 0.686, 0.168, 0.272, 0.534, 0.131], o: [0, 0, 0] },
  '빈티지': { m: [0.972, 0, 0, 0, 0.9, 0, 0, 0, 0.81], o: [27, 25, 22.5] },
  '쿨톤': { m: [0.92, 0, 0, 0, 1, 0, 0, 0, 1.12], o: [0, 0, 0] },
};

/** ctx의 (x,y,w,h) 영역에 필터를 k(0~1)만큼 섞어 적용한다. 원본이거나 k가 0이면 아무것도 하지 않는다. */
export function applyFilterRect(ctx, x, y, w, h, name, k) {
  const f = FILTER_MATRICES[name];
  if (!f || k <= 0) return;
  // (1-k)*단위행렬 + k*필터행렬 을 미리 계산해서 픽셀 루프에서 배열을 만들지 않는다
  const a = f.m.map((v, i) => k * v + (i % 4 === 0 ? 1 - k : 0));
  const o0 = k * f.o[0], o1 = k * f.o[1], o2 = k * f.o[2];
  const img = ctx.getImageData(x, y, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    d[i] = clamp(a[0] * r + a[1] * g + a[2] * b + o0);
    d[i + 1] = clamp(a[3] * r + a[4] * g + a[5] * b + o1);
    d[i + 2] = clamp(a[6] * r + a[7] * g + a[8] * b + o2);
  }
  ctx.putImageData(img, x, y);
}

/** src(video/canvas)를 out 캔버스에 w x w*3/4 로 그리고 화사함(0~100)을 적용한다. */
export function processFrame(src, out, { w, mirror, bright }) {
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
  return true;
}
