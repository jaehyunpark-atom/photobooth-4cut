// 스티커(이모지)와 폰트 목록. 이모지 그림은 싣지 않고 각 기기의 이모지 폰트로 그린다.
export const STICKERS = [
  '💖', '✨', '🎀', '🦋', '🌈', '🦄', '🍓', '🧸', '🐰', '🐻',
  '💫', '🌸', '😍', '🥰', '😎', '🤍', '💌', '🍒', '🍀', '🌙',
  '🎈', '👑', '🫶', '🐱', '🍭', '⭐',
  '🎄', '🎅', '🎁', '⛄',
];
export const EMOJI_FAMILY = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

// file이 있는 폰트는 원본 TTF를 변경 없이 그대로 서빙한다(SIL OFL 1.1, fonts/licenses 참고).
export const FONTS = [
  { label: '기본 고딕', css: 'sans-serif' },
  { label: '명조', css: 'serif' },
  { label: '손글씨 나눔펜', css: '"f-nanumpen"', file: 'NanumPenScript-Regular.ttf' },
  { label: '손글씨 개구', css: '"f-gaegu"', file: 'Gaegu-Bold.ttf' },
  { label: '둥근 주아', css: '"f-jua"', file: 'Jua-Regular.ttf' },
  { label: '두꺼운 블랙한산스', css: '"f-blackhan"', file: 'BlackHanSans-Regular.ttf' },
  { label: '귀여운 싱글데이', css: '"f-singleday"', file: 'SingleDay-Regular.ttf' },
  { label: '붓글씨 독도', css: '"f-dokdo"', file: 'Dokdo-Regular.ttf' },
];
export const DEFAULT_FONT = FONTS[0].label;
export const fontByLabel = (label) => FONTS.find((f) => f.label === label) ?? FONTS[0];

const loading = new Map();
/** 폰트 파일을 처음 쓸 때만 내려받는다. 실패해도 기본 폰트로 그려지므로 경고만 남긴다. */
export function ensureFont(font) {
  if (!font.file) return Promise.resolve();
  if (!loading.has(font.label)) {
    const face = new FontFace(font.css.replaceAll('"', ''), `url(fonts/${font.file})`);
    loading.set(font.label, face.load().then((f) => { document.fonts.add(f); })
      .catch((e) => console.warn('폰트 로드 실패', font.label, e)));
  }
  return loading.get(font.label);
}
