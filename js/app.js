// 카메라 화면: 필터/보정 선택 -> 카운트다운 촬영 -> 편집 화면(구도는 거기서 고른다).
import { FILTERS, processFrame } from './effects.js?v=2';
import { Editor } from './editor.js?v=2';

const $ = (id) => document.getElementById(id);
const PREVIEW_W = 480, CAPTURE_W = 960;
const COUNTDOWN_SEC = 5, FLASH_MS = 150, FRAME_MS = 40;
const SHOT_COUNT = 10; // 구도는 찍은 뒤에 고르므로, 가장 많이 쓰는 구도(6칸)보다 넉넉하게 고정
const params = new URLSearchParams(location.search);

const video = $('video'), preview = $('preview');
const editor = new Editor();
let stream = null, facing = 'user', busy = false, lastDraw = 0;

for (const f of FILTERS) $('filter-select').add(new Option(f, f));

const opts = (w) => ({
  w, mirror: facing === 'user', filter: $('filter-select').value,
  filterStrength: Number($('filter-strength').value), bright: Number($('bright').value),
});

function showError(msg) { $('camera-error').textContent = msg; $('camera-error').hidden = !msg; }

/** ?fake 로 열면 웹캠 대신 움직이는 테스트 영상을 쓴다(웹캠 없는 PC 확인용). */
function fakeStream() {
  const c = document.createElement('canvas');
  c.width = 1280; c.height = 720;
  const ctx = c.getContext('2d');
  setInterval(() => {
    const t = Date.now() / 1000;
    ctx.fillStyle = `hsl(${(t * 30) % 360},60%,55%)`; ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = '#ffe0c8'; ctx.beginPath(); ctx.arc(640 + 200 * Math.sin(t), 360, 170, 0, 7); ctx.fill();
    ctx.fillStyle = '#222'; ctx.font = '80px sans-serif'; ctx.fillText('TEST ' + Math.floor(t % 100), 80, 120);
  }, 33);
  return c.captureStream(30);
}

async function startCamera() {
  stopCamera();
  showError('');
  if (!params.has('fake') && !window.isSecureContext) {
    showError('카메라는 https 주소(또는 localhost)에서만 쓸 수 있어요.');
    return;
  }
  try {
    stream = params.has('fake') ? fakeStream() : await navigator.mediaDevices.getUserMedia({
      video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false,
    });
    video.srcObject = stream;
    await video.play();
  } catch (e) {
    showError(e.name === 'NotAllowedError' ? '카메라 권한이 거부됐어요. 주소창 옆 자물쇠에서 허용해 주세요.'
      : `카메라를 열 수 없어요 (${e.name}). 다른 앱이 쓰는 중인지 확인해 주세요.`);
  }
}

function stopCamera() { stream?.getTracks().forEach((t) => t.stop()); stream = null; }

function loop(now) {
  if (!$('camera-screen').hidden && now - lastDraw >= FRAME_MS && video.readyState >= 2) {
    lastDraw = now;
    processFrame(video, preview, opts(PREVIEW_W));
  }
  requestAnimationFrame(loop);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function shoot() {
  if (busy || video.readyState < 2) return;
  busy = true;
  $('start-btn').disabled = true;
  const shots = [];
  for (let i = 0; i < SHOT_COUNT; i++) {
    for (let n = COUNTDOWN_SEC; n > 0; n--) {
      $('countdown').textContent = `${i + 1}/${SHOT_COUNT}컷  ${n}`;
      await sleep(1000);
    }
    const shot = document.createElement('canvas');
    processFrame(video, shot, opts(CAPTURE_W));
    shots.push(shot);
    $('countdown').textContent = '';
    $('flash').classList.add('on');
    await sleep(FLASH_MS);
    $('flash').classList.remove('on');
  }
  editor.open(shots);
  $('camera-screen').hidden = true;
  $('editor-screen').hidden = false;
  editor.render();
  busy = false;
  $('start-btn').disabled = false;
}

$('start-btn').addEventListener('click', shoot);
$('flip-btn').addEventListener('click', () => { facing = facing === 'user' ? 'environment' : 'user'; startCamera(); });
$('retake-btn').addEventListener('click', () => {
  $('editor-screen').hidden = true;
  $('camera-screen').hidden = false;
});
for (const id of ['filter-strength', 'bright']) {
  $(id).addEventListener('input', (e) => { e.target.nextElementSibling.textContent = e.target.value; });
}

startCamera();
requestAnimationFrame(loop);
