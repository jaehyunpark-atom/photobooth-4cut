// 촬영 후 편집 화면: 구도/프레임/필터/사진 배치 선택, 스티커·문구 추가(드래그, 두 손가락으로 크기·기울기), 저장.
import { FOOTER, LAYOUTS } from './layouts.js?v=3';
import { FRAME_NAMES, makeFrame, cornerEmoji } from './frames.js?v=3';
import { STICKERS, EMOJI_FAMILY, FONTS, DEFAULT_FONT, fontByLabel, ensureFont } from './assets.js?v=3';
import { FILTERS, applyFilterRect } from './effects.js?v=3';

const $ = (id) => document.getElementById(id);
const SIZE_RANGE = { text: [16, 400], sticker: [24, 600] };
const DEFAULT_SIZE_RATIO = { text: 0.12, sticker: 0.25 }; // 구도 폭 대비 기본 크기
const CORNER_EMOJI_PX = 70;
const TRAY_THUMB = { w: 96, h: 72 };
const measureCtx = document.createElement('canvas').getContext('2d');

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const normalizeAngle = (deg) => Math.round(((((deg + 180) % 360) + 360) % 360) - 180);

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
    this.layout = null;
    this.photos = [];
    this.assign = []; // 슬롯 번호(shot) -> 사진 번호
    this.slotSel = null;
    this.drag = null;
    this.gesture = null;
    this.pointers = new Map();
    this.trayCanvases = [];
    this.filter = FILTERS[0];
    this.filterStrength = 100;
    this.rebuildFrame = 0;
    this.buildControls();
    this.bindCanvas();
  }

  buildControls() {
    for (const l of LAYOUTS) $('layout-select').add(new Option(l.name, l.name));
    for (const name of FRAME_NAMES) $('frame-select').add(new Option(name, name));
    for (const f of FILTERS) $('filter-select').add(new Option(f, f));
    for (const f of FONTS) $('font-select').add(new Option(f.label, f.label));
    for (const ch of STICKERS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = ch;
      b.addEventListener('click', () => this.addSticker(ch));
      $('sticker-grid').append(b);
    }
    for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => this.showTab(b.dataset.tab));
    $('layout-select').addEventListener('change', (e) => this.setLayout(LAYOUTS.find((l) => l.name === e.target.value)));
    $('frame-select').addEventListener('change', () => this.changeFrame());
    $('filter-select').addEventListener('change', (e) => this.setFilter(e.target.value));
    $('filter-strength').addEventListener('input', (e) => {
      this.filterStrength = Number(e.target.value);
      $('filter-val').textContent = e.target.value;
      this.scheduleRebuild();
    });
    $('add-text').addEventListener('click', () => this.addText());
    $('text-input').addEventListener('input', (e) => this.update({ content: e.target.value }));
    $('size-range').addEventListener('input', (e) => this.update({ size: Number(e.target.value) }));
    $('angle-range').addEventListener('input', (e) => this.update({ angle: Number(e.target.value) }));
    $('angle-reset').addEventListener('click', () => this.update({ angle: 0 }));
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

  showTab(id) {
    for (const t of document.querySelectorAll('.tab')) t.hidden = t.id !== id;
    for (const b of document.querySelectorAll('.tabs button')) b.classList.toggle('on', b.dataset.tab === id);
  }

  /** 촬영한 사진 전체를 받아 편집을 시작한다. 구도는 여기서 고른다. */
  open(shots) {
    this.photos = shots;
    this.items = [];
    this.sel = null;
    this.slotSel = null;
    this.layout = null;
    this.assign = [];
    this.buildTray();
    $('frame-select').value = FRAME_NAMES[0];
    $('layout-select').value = LAYOUTS[0].name;
    this.filter = FILTERS[0];
    this.filterStrength = 100;
    $('filter-select').value = this.filter;
    $('filter-strength').value = 100;
    $('filter-strength').disabled = true;
    $('filter-val').textContent = '100';
    this.showTab('tab-layout');
    this.setLayout(LAYOUTS[0]);
    $('editor-status').textContent = '구도와 프레임을 고르고, 스티커와 문구로 꾸며 보세요';
  }

  buildTray() {
    const tray = $('photo-tray');
    tray.replaceChildren();
    this.trayCanvases = this.photos.map((_, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', `${i + 1}번 사진`);
      const c = document.createElement('canvas');
      c.width = TRAY_THUMB.w; c.height = TRAY_THUMB.h;
      b.append(c);
      b.addEventListener('click', () => this.placePhoto(i));
      tray.append(b);
      return c;
    });
    this.paintTray();
  }

  /** 사진 목록 썸네일에도 현재 필터를 입힌다. */
  paintTray() {
    this.trayCanvases.forEach((c, i) => {
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(this.photos[i], 0, 0, c.width, c.height);
      applyFilterRect(ctx, 0, 0, c.width, c.height, this.filter, this.filterStrength / 100);
    });
  }

  setFilter(name) {
    this.filter = name;
    $('filter-strength').disabled = name === FILTERS[0];
    this.scheduleRebuild();
  }

  /** 슬라이더를 끄는 동안 프레임당 한 번만 다시 만든다. */
  scheduleRebuild() {
    if (this.rebuildFrame) return;
    this.rebuildFrame = requestAnimationFrame(() => {
      this.rebuildFrame = 0;
      this.buildBase();
      this.paintTray();
      this.render();
    });
  }

  setLayout(layout) {
    const prev = this.layout;
    this.layout = layout;
    this.canvas.width = layout.w;
    this.canvas.height = layout.h;
    // 이전 구도에서 고른 사진 배치는 유지하고, 새 칸은 순서대로 채운다
    this.assign = Array.from({ length: layout.shots }, (_, i) => this.assign[i] ?? i % this.photos.length);
    if (prev) {
      const sx = layout.w / prev.w, sy = layout.h / prev.h;
      this.items = this.items.map((it) => ({ ...it, x: it.x * sx, y: it.y * sy }));
    }
    this.slotSel = null;
    this.buildBase();
    this.autoColor = footerColor(this.base);
    this.select(this.sel);
  }

  buildBase() {
    const { w, h, slots } = this.layout;
    const frame = $('frame-select').value;
    const base = makeFrame(frame, w, h);
    const ctx = base.getContext('2d');
    for (const s of slots) {
      drawCover(ctx, this.photos[this.assign[s.shot]], s.x, s.y, s.w, s.h);
      applyFilterRect(ctx, s.x, s.y, s.w, s.h, this.filter, this.filterStrength / 100); // 프레임이 아니라 사진에만
    }
    const corners = cornerEmoji(frame);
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

  placePhoto(photoIndex) {
    if (this.slotSel === null) {
      $('editor-status').textContent = '먼저 위 미리보기에서 바꿀 사진 칸을 눌러 주세요';
      return;
    }
    this.assign = this.assign.map((v, shot) => (shot === this.slotSel ? photoIndex : v));
    this.buildBase();
    this.render();
  }

  // ---- 아이템 조작: items 배열은 항상 새로 만들어 교체한다 ----
  update(changes) {
    if (this.sel === null) return;
    this.items = this.items.map((it, i) => (i === this.sel ? { ...it, ...changes } : it));
    this.syncValues();
    this.render();
  }

  defaultSize(kind) {
    const [lo, hi] = SIZE_RANGE[kind];
    return clamp(Math.round(this.layout.w * DEFAULT_SIZE_RATIO[kind]), lo, hi);
  }

  addSticker(ch) {
    const { w, h } = this.layout;
    this.items = [...this.items, { kind: 'sticker', content: ch, x: w / 2, y: h / 3, size: this.defaultSize('sticker'),
      angle: 0, font: DEFAULT_FONT, color: '#000000', outline: false }];
    this.select(this.items.length - 1);
  }

  addText() {
    const { w, h } = this.layout;
    const font = $('font-select').value;
    this.items = [...this.items, { kind: 'text', content: $('text-input').value || '문구', x: w / 2, y: h / 2,
      size: this.defaultSize('text'), angle: 0, font, color: this.autoColor, outline: false }];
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

  syncValues() {
    const it = this.sel === null ? null : this.items[this.sel];
    if (!it) return;
    $('size-range').value = it.size;
    $('angle-range').value = it.angle;
    $('size-val').textContent = it.size;
    $('angle-val').textContent = `${it.angle}°`;
  }

  select(index) {
    this.sel = index;
    if (index !== null) this.slotSel = null;
    const it = index === null ? null : this.items[index];
    const isText = it?.kind === 'text';
    $('text-only').hidden = !isText;
    $('item-controls').hidden = !it;
    if (it) {
      const [lo, hi] = SIZE_RANGE[it.kind];
      Object.assign($('size-range'), { min: lo, max: hi });
      this.syncValues();
      this.showTab(isText ? 'tab-text' : 'tab-sticker');
      if (isText) {
        $('text-input').value = it.content;
        $('font-select').value = it.font;
        $('color-input').value = it.color;
        $('outline-check').checked = it.outline;
      }
    }
    this.render();
  }

  // ---- 포인터(마우스/터치): 한 손가락은 이동, 두 손가락은 크기+기울기 ----
  toCanvas(e) {
    const r = this.canvas.getBoundingClientRect();
    const k = this.canvas.width / r.width;
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k };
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

  slotAt(x, y) {
    return this.layout.slots.find((s) => x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) ?? null;
  }

  startGesture() {
    const [a, b] = [...this.pointers.values()];
    const it = this.items[this.sel];
    this.drag = null;
    this.gesture = { dist: Math.hypot(b.x - a.x, b.y - a.y) || 1, rot: Math.atan2(b.y - a.y, b.x - a.x),
      size: it.size, angle: it.angle };
  }

  applyGesture() {
    const [a, b] = [...this.pointers.values()], g = this.gesture, it = this.items[this.sel];
    const [lo, hi] = SIZE_RANGE[it.kind];
    const dist = Math.hypot(b.x - a.x, b.y - a.y), rot = Math.atan2(b.y - a.y, b.x - a.x);
    this.update({
      size: Math.round(clamp((g.size * dist) / g.dist, lo, hi)),
      angle: normalizeAngle(g.angle + ((rot - g.rot) * 180) / Math.PI),
    });
  }

  bindCanvas() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      try { c.setPointerCapture(e.pointerId); } catch { /* 이미 끝난 포인터면 캡처만 건너뛴다 */ }
      this.pointers.set(e.pointerId, this.toCanvas(e));
      if (this.pointers.size === 2 && this.sel !== null) { this.startGesture(); return; }
      if (this.pointers.size > 1) return;
      const p = this.toCanvas(e), i = this.hit(p.x, p.y);
      if (i !== null) {
        this.select(i);
        this.drag = { dx: this.items[i].x - p.x, dy: this.items[i].y - p.y };
        return;
      }
      this.drag = null;
      const slot = this.slotAt(p.x, p.y);
      this.sel = null;
      this.slotSel = slot && slot.shot !== this.slotSel ? slot.shot : null;
      this.select(null);
      if (this.slotSel !== null) {
        this.showTab('tab-layout');
        $('editor-status').textContent = '사진 칸을 골랐어요. 아래에서 넣을 사진을 눌러 주세요';
      }
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      const p = this.toCanvas(e);
      this.pointers.set(e.pointerId, p);
      if (this.gesture) this.applyGesture();
      else if (this.drag) this.update({ x: p.x + this.drag.dx, y: p.y + this.drag.dy });
    });
    const end = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.gesture = null;
      this.drag = null; // 두 손가락 뒤 남은 손가락으로 항목이 튀지 않게 한다
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
  }

  // ---- 그리기/저장 ----
  paint(ctx) {
    ctx.drawImage(this.base, 0, 0);
    for (const it of this.items) drawItem(ctx, it);
  }

  render() {
    if (!this.layout) return;
    this.paint(this.ctx);
    const k = this.canvas.width / this.canvas.getBoundingClientRect().width || 1;
    if (this.sel !== null) {
      const it = this.items[this.sel], { w, h } = itemBox(it);
      this.ctx.save();
      this.ctx.translate(it.x, it.y);
      this.ctx.rotate((it.angle * Math.PI) / 180);
      this.ctx.setLineDash([10 * k, 8 * k]);
      this.ctx.lineWidth = 3 * k;
      this.ctx.strokeStyle = '#ff3b6b';
      this.ctx.strokeRect(-w / 2, -h / 2, w, h);
      this.ctx.restore();
    } else if (this.slotSel !== null) {
      this.ctx.save();
      this.ctx.lineWidth = 6 * k;
      this.ctx.strokeStyle = '#3b82f6';
      for (const s of this.layout.slots) if (s.shot === this.slotSel) this.ctx.strokeRect(s.x, s.y, s.w, s.h);
      this.ctx.restore();
    }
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
