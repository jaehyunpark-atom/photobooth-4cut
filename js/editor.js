// 촬영 후 편집 화면: 프레임 선택, 스티커/문구 추가·드래그·크기·기울기·폰트·색 조절, 저장.
import { FOOTER } from './layouts.js';
import { FRAME_NAMES, makeFrame, cornerEmoji } from './frames.js';
import { STICKERS, EMOJI_FAMILY, FONTS, DEFAULT_FONT, fontByLabel, ensureFont } from './assets.js';

const $ = (id) => document.getElementById(id);
const SIZE_RANGE = { text: [16, 300], sticker: [24, 500] };
const DEFAULT_SIZE = { text: 56, sticker: 160 };
const CORNER_EMOJI_PX = 70;
const measureCtx = document.createElement('canvas').getContext('2d');

const fontSpec = (it) => (it.kind === 'sticker'
  ? `${it.size}px ${EMOJI_FAMILY}`
  : `${it.size}px ${fontByLabel(it.font).css}, sans-serif`);

function itemBox(it) {
  measureCtx.font = fontSpec(it);
  const w = measureCtx.measureText(it.content || ' ').width + it.size * 0.3;
  return { w, h: it.size * 1.3 };
}

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const contrastOf = (hex) => (hexToRgb(hex).reduce((a, b) => a + b, 0) / 3 > 140 ? '#000' : '#fff');

function drawItem(ctx, it) {
  ctx.save();
  ctx.translate(it.x, it.y);
  ctx.rotate((it.angle * Math.PI) / 180);
  ctx.font = fontSpec(it);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (it.kind === 'text' && it.outline) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4, it.size / 6);
    ctx.strokeStyle = contrastOf(it.color);
    ctx.strokeText(it.content, 0, 0);
  }
  ctx.fillStyle = it.color;
  ctx.fillText(it.content, 0, 0);
  ctx.restore();
}

function drawCover(ctx, img, x, y, w, h) {
  const scale = Math.max(w / img.width, h / img.height);
  const cw = w / scale, ch = h / scale;
  ctx.drawImage(img, (img.width - cw) / 2, (img.height - ch) / 2, cw, ch, x, y, w, h);
}

/** 하단 영역이 어두우면 밝은 글씨, 밝으면 어두운 글씨. */
function footerColor(base) {
  const { width: w, height: h } = base;
  const d = base.getContext('2d').getImageData(0, h - FOOTER, w, FOOTER).data;
  let sum = 0, n = 0;
  for (let i = 0; i < d.length; i += 64) { sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; n++; }
  return sum / n < 130 ? '#f5f5f5' : '#3c3c3c';
}

export class Editor {
  constructor() {
    this.canvas = $('editor-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.items = [];
    this.sel = null;
    this.drag = null;
    this.layout = null;
    this.buildControls();
    this.bindCanvas();
  }

  buildControls() {
    for (const name of FRAME_NAMES) $('frame-select').add(new Option(name, name));
    for (const f of FONTS) $('font-select').add(new Option(f.label, f.label));
    for (const ch of STICKERS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = ch;
      b.addEventListener('click', () => this.addSticker(ch));
      $('sticker-grid').append(b);
    }
    $('frame-select').addEventListener('change', () => this.changeFrame());
    $('add-text').addEventListener('click', () => this.addText());
    $('text-input').addEventListener('input', (e) => this.update({ content: e.target.value }));
    $('size-range').addEventListener('input', (e) => this.update({ size: Number(e.target.value) }));
    $('angle-range').addEventListener('input', (e) => this.update({ angle: Number(e.target.value) }));
    $('font-select').addEventListener('change', (e) => this.setFont(e.target.value));
    $('color-input').addEventListener('input', (e) => this.update({ color: e.target.value }));
    $('outline-check').addEventListener('change', (e) => this.update({ outline: e.target.checked }));
    $('delete-btn').addEventListener('click', () => this.deleteSelected());
    $('save-btn').addEventListener('click', () => this.save());
    document.addEventListener('keydown', (e) => {
      const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
      if (e.key === 'Delete' && !typing && this.layout) this.deleteSelected();
    });
  }

  open(layout, shots, caption) {
    this.layout = layout;
    this.shots = shots;
    this.canvas.width = layout.w;
    this.canvas.height = layout.h;
    this.items = [];
    this.sel = null;
    $('frame-select').value = FRAME_NAMES[0];
    this.buildBase();
    this.autoColor = footerColor(this.base);
    this.items = [{ kind: 'text', content: caption, x: layout.w / 2, y: layout.h - FOOTER / 2, size: 52,
      angle: 0, font: DEFAULT_FONT, color: this.autoColor, outline: false }];
    this.select(0);
    $('editor-status').textContent = '사진 위의 스티커/문구를 끌어서 옮기세요';
  }

  buildBase() {
    const { w, h, slots } = this.layout;
    const base = makeFrame($('frame-select').value, w, h);
    const ctx = base.getContext('2d');
    for (const s of slots) drawCover(ctx, this.shots[s.shot], s.x, s.y, s.w, s.h);
    const corners = cornerEmoji($('frame-select').value);
    if (corners) {
      ctx.font = `${CORNER_EMOJI_PX}px ${EMOJI_FAMILY}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(corners[0], 24, h - FOOTER / 2);
      ctx.textAlign = 'right';
      ctx.fillText(corners[1], w - 24, h - FOOTER / 2);
    }
    this.base = base;
  }

  changeFrame() {
    this.buildBase();
    const old = this.autoColor;
    this.autoColor = footerColor(this.base);
    // 기본 글자색을 쓰던 문구만 새 프레임에 맞게 바꾼다
    this.items = this.items.map((it) => (it.kind === 'text' && it.color === old ? { ...it, color: this.autoColor } : it));
    this.select(this.sel);
  }

  // ---- 아이템 조작: items 배열은 항상 새로 만들어 교체한다 ----
  update(changes) {
    if (this.sel === null) return;
    this.items = this.items.map((it, i) => (i === this.sel ? { ...it, ...changes } : it));
    this.render();
  }

  addSticker(ch) {
    const { w, h } = this.layout;
    this.items = [...this.items, { kind: 'sticker', content: ch, x: w / 2, y: h / 3, size: DEFAULT_SIZE.sticker,
      angle: 0, font: DEFAULT_FONT, color: '#000000', outline: false }];
    this.select(this.items.length - 1);
  }

  addText() {
    const { w, h } = this.layout;
    const font = $('font-select').value;
    this.items = [...this.items, { kind: 'text', content: $('text-input').value || '문구', x: w / 2, y: h / 2,
      size: DEFAULT_SIZE.text, angle: 0, font, color: this.autoColor, outline: false }];
    ensureFont(fontByLabel(font)).then(() => this.render());
    this.select(this.items.length - 1);
  }

  setFont(label) {
    this.update({ font: label });
    ensureFont(fontByLabel(label)).then(() => this.render());
  }

  deleteSelected() {
    if (this.sel === null) return;
    this.items = this.items.filter((_, i) => i !== this.sel);
    this.select(null);
  }

  select(index) {
    this.sel = index;
    const it = index === null ? null : this.items[index];
    const isText = it?.kind === 'text';
    $('text-only').hidden = !isText;
    $('item-controls').hidden = !it;
    if (it) {
      const [lo, hi] = SIZE_RANGE[it.kind];
      Object.assign($('size-range'), { min: lo, max: hi, value: it.size });
      $('angle-range').value = it.angle;
      if (isText) {
        $('text-input').value = it.content;
        $('font-select').value = it.font;
        $('color-input').value = it.color;
        $('outline-check').checked = it.outline;
      }
    }
    this.render();
  }

  // ---- 포인터(마우스/터치) ----
  toCanvas(e) {
    const r = this.canvas.getBoundingClientRect();
    const k = this.canvas.width / r.width;
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k, k };
  }

  hit(x, y) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i], { w, h } = itemBox(it), a = (it.angle * Math.PI) / 180;
      const dx = x - it.x, dy = y - it.y;
      const lx = dx * Math.cos(a) + dy * Math.sin(a), ly = -dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(lx) <= w / 2 && Math.abs(ly) <= h / 2) return i;
    }
    return null;
  }

  bindCanvas() {
    this.canvas.addEventListener('pointerdown', (e) => {
      const p = this.toCanvas(e), i = this.hit(p.x, p.y);
      this.select(i);
      this.drag = i === null ? null : { dx: this.items[i].x - p.x, dy: this.items[i].y - p.y };
      if (this.drag) this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      const p = this.toCanvas(e);
      this.update({ x: p.x + this.drag.dx, y: p.y + this.drag.dy });
    });
    const end = () => { this.drag = null; };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
  }

  // ---- 그리기/저장 ----
  paint(ctx) {
    ctx.drawImage(this.base, 0, 0);
    for (const it of this.items) drawItem(ctx, it);
  }

  render() {
    if (!this.layout) return;
    this.paint(this.ctx);
    if (this.sel === null) return;
    const it = this.items[this.sel], { w, h } = itemBox(it);
    const k = this.canvas.width / this.canvas.getBoundingClientRect().width || 1;
    this.ctx.save();
    this.ctx.translate(it.x, it.y);
    this.ctx.rotate((it.angle * Math.PI) / 180);
    this.ctx.setLineDash([10 * k, 8 * k]);
    this.ctx.lineWidth = 3 * k;
    this.ctx.strokeStyle = '#ff3b6b';
    this.ctx.strokeRect(-w / 2, -h / 2, w, h);
    this.ctx.restore();
  }

  async save() {
    const out = document.createElement('canvas');
    out.width = this.layout.w; out.height = this.layout.h;
    this.paint(out.getContext('2d'));
    const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/png'));
    if (!blob) { $('editor-status').textContent = '저장에 실패했어요'; return; }
    const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
    const file = new File([blob], `네컷_${stamp}.png`, { type: 'image/png' });
    const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
    if (mobile && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        $('editor-status').textContent = '공유 창에서 "이미지 저장"을 고르면 사진첩에 저장돼요';
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    $('editor-status').textContent = `저장했어요: ${file.name}`;
  }
}
