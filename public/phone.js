import { UI_STRINGS, detectPreferredLang } from './i18n.js';

const nameInput = document.getElementById('nameInput');
const myColorDot = document.getElementById('myColorDot');
const qrToggleBtn = document.getElementById('qrToggleBtn');
const wallSoundBtn = document.getElementById('wallSoundBtn');
const langToggleBtn = document.getElementById('langToggleBtn');
const winterSnowBtn = document.getElementById('winterSnowBtn');
const winterSnowBadge = document.getElementById('winterSnowBadge');

const phoneDrawPad = document.getElementById('phoneDrawPad');
const pctx = phoneDrawPad.getContext('2d');
const colorSwatches = document.getElementById('colorSwatches');
const brushSize = document.getElementById('brushSize');
const neonToggleBtn = document.getElementById('neonToggleBtn');
const secretWordBox = document.getElementById('secretWordBox');
const guessInput = document.getElementById('guessInput');

const aimPad = document.getElementById('aimPad');
const aimDot = document.getElementById('aimDot');
const fireBtn = document.getElementById('fireBtn');
const gyroBtn = document.getElementById('gyroBtn');
const hitFeedback = document.getElementById('hitFeedback');
const micSyncBtn = document.getElementById('micSyncBtn');
const phoneNotice = document.getElementById('phoneNotice');
const nanoBananaBtn = document.getElementById('nanoBananaBtn');
const apiKeyDrawer = document.getElementById('apiKeyDrawer');
const geminiKeyInput = document.getElementById('geminiKeyInput');
const saveKeyAndGenBtn = document.getElementById('saveKeyAndGenBtn');

let noticeTimer = null;
function showNotice(text, durationMs = 6000) {
  if (!phoneNotice) return;
  phoneNotice.textContent = text;
  phoneNotice.classList.add('visible');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    phoneNotice.classList.remove('visible');
  }, durationMs);
}

const COLORS = ['#00F5D4', '#FF2A85', '#FEE440', '#00BBF9', '#FF6B35', '#9B5DE5', '#FFFFFF'];

let ws = null;
let myInfo = { id: '', name: '', color: '#00F5D4' };
let appState = {
  lang: detectPreferredLang(),
  mode: 'portal',
  windowScene: 0,
  visualizerPreset: 0,
  visualizerBeatStyle: 0,
  portalWeatherOverride: 'live',
  portalMediaMode: 'live',
  showQrCorner: true,
  winterSnow: false
};

let nanoBananaInfo = {
  available: false,
  dailyUsed: 0,
  dailyLimit: 10,
  dailyRemaining: 10
};
let aiBusy = false;
let currentSecretWord = '';

function tPack() {
  return UI_STRINGS[appState.lang] || UI_STRINGS.tr;
}

function getOrCreateSessionToken() {
  try {
    let tok = localStorage.getItem('wall_session_token');
    if (!tok || !/^[a-zA-Z0-9_-]{8,64}$/.test(tok)) {
      tok =
        (typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID().replace(/-/g, '')
          : Math.random().toString(36).slice(2) + Date.now().toString(36));
      localStorage.setItem('wall_session_token', tok);
    }
    return tok;
  } catch {
    return '';
  }
}

// Screen Wake Lock so phone remote doesn't sleep mid-party game
let wakeLockSentinel = null;
async function acquireWakeLock() {
  if (!navigator.wakeLock || document.visibilityState !== 'visible') return;
  try {
    wakeLockSentinel = await navigator.wakeLock.request('screen');
  } catch {
    // unsupported or low battery saver mode
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && (!wakeLockSentinel || wakeLockSentinel.released)) {
    acquireWakeLock();
  }
});
document.addEventListener('pointerdown', () => {
  if (!wakeLockSentinel || wakeLockSentinel.released) acquireWakeLock();
}, { once: true });
acquireWakeLock();

let selectedColor = '#00F5D4';
let useNeon = true;

const COLOR_LABELS = {
  '#00F5D4': 'Turkuaz',
  '#FF2A85': 'Pembe',
  '#FEE440': 'Sarı',
  '#00BBF9': 'Mavi',
  '#FF6B35': 'Turuncu',
  '#9B5DE5': 'Mor',
  '#FFFFFF': 'Beyaz'
};

// Build color swatches
function renderSwatches() {
  const nodes = COLORS.map((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch' + (c === selectedColor ? ' active' : '');
    b.style.background = c;
    b.setAttribute('aria-label', `Renk seç: ${COLOR_LABELS[c] || c}`);
    b.setAttribute('aria-pressed', String(c === selectedColor));
    b.addEventListener('click', () => {
      selectedColor = c;
      renderSwatches();
    });
    return b;
  });
  colorSwatches.replaceChildren(...nodes);
}
renderSwatches();

function sendWs(payload) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(payload));
}

function syncUi() {
  const pack = tPack();
  document.documentElement.lang = appState.lang || 'tr';
  document.title = pack.phoneTitle;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const k = el.getAttribute('data-i18n');
    if (pack[k] && typeof pack[k] === 'string') el.textContent = pack[k];
  });
  if (langToggleBtn) {
    langToggleBtn.textContent = appState.lang === 'en' ? '🇬🇧 EN' : '🇹🇷 TR';
  }
  if (nameInput) nameInput.placeholder = pack.namePlaceholder;
  const customCityEl = document.getElementById('customCityInput');
  if (customCityEl) customCityEl.placeholder = pack.customCityPlaceholder;
  if (guessInput) guessInput.placeholder = pack.guessPlaceholder;
  if (micSyncBtn) micSyncBtn.textContent = micStream ? pack.micActive : pack.micIdle;
  if (gyroBtn) gyroBtn.textContent = gyroActive ? pack.gyroCalibrated : pack.gyroBtn;
  if (currentSecretWord && secretWordBox.classList.contains('visible')) {
    secretWordBox.textContent = `${pack.secretWordPrefix} ${currentSecretWord}`;
  }

  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === appState.mode);
  });
  document.querySelectorAll('.panel').forEach((p) => {
    p.classList.toggle('active', p.id === `panel-${appState.mode}`);
  });
  qrToggleBtn.textContent = appState.showQrCorner ? pack.qrHide : pack.qrShow;
  if (winterSnowBtn) {
    const isSnowOn = Boolean(appState.winterSnow);
    winterSnowBtn.classList.toggle('active', isSnowOn);
    winterSnowBtn.setAttribute('aria-pressed', String(isSnowOn));
    winterSnowBtn.setAttribute('aria-label', isSnowOn ? pack.winterAriaOn : pack.winterAriaOff);
    if (winterSnowBadge) {
      winterSnowBadge.textContent = isSnowOn ? pack.winterOnBadge : pack.winterOffBadge;
    }
  }

  document.querySelectorAll('[data-win]').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.win) === appState.windowScene);
  });
  document.querySelectorAll('[data-vis]').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.vis) === appState.visualizerPreset);
  });
  document.querySelectorAll('[data-beat]').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.beat) === appState.visualizerBeatStyle);
  });
  document.querySelectorAll('[data-wx]').forEach((b) => {
    b.classList.toggle('active', b.dataset.wx === appState.portalWeatherOverride);
  });
  document.querySelectorAll('[data-pmedia]').forEach((b) => {
    b.classList.toggle('active', b.dataset.pmedia === appState.portalMediaMode);
  });
  if (nanoBananaBtn) {
    nanoBananaBtn.disabled = aiBusy;
    nanoBananaBtn.classList.toggle('active', appState.portalMediaMode === 'ai' || !aiBusy);
    if (aiBusy) {
      nanoBananaBtn.textContent = pack.nbBusy;
    } else if (nanoBananaInfo.available) {
      nanoBananaBtn.textContent = pack.nbAvail(nanoBananaInfo.dailyRemaining, nanoBananaInfo.dailyLimit);
    } else {
      nanoBananaBtn.textContent = pack.nbNeedKey;
    }
  }
}

// Mode & Scene Listeners
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    appState.mode = btn.dataset.mode;
    syncUi();
    sendWs({ type: 'set_mode', mode: btn.dataset.mode });
  });
});

if (langToggleBtn) {
  langToggleBtn.addEventListener('click', () => {
    const nextLang = appState.lang === 'tr' ? 'en' : 'tr';
    appState.lang = nextLang;
    try {
      localStorage.setItem('wall_lang', nextLang);
    } catch {}
    syncUi();
    sendWs({ type: 'update_state', lang: nextLang });
  });
}

qrToggleBtn.addEventListener('click', () => {
  sendWs({ type: 'update_state', showQrCorner: !appState.showQrCorner });
});

wallSoundBtn.addEventListener('click', () => {
  sendWs({ type: 'wall_action', action: 'toggle_sound' });
});

if (winterSnowBtn) {
  winterSnowBtn.addEventListener('click', () => {
    const next = !appState.winterSnow;
    appState.winterSnow = next;
    syncUi();
    sendWs({ type: 'set_winter_snow', enabled: next });
    navigator.vibrate?.(18);
  });
}

nameInput.addEventListener('change', () => {
  localStorage.setItem('wall_player_name', nameInput.value.trim());
  sendWs({ type: 'set_name', name: nameInput.value.trim() });
});

document.querySelectorAll('[data-city]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sendWs({ type: 'update_state', portalCity: btn.dataset.city, portalWeatherOverride: 'live' });
  });
});

document.getElementById('applyCityBtn').addEventListener('click', () => {
  const v = document.getElementById('customCityInput').value.trim();
  if (v) sendWs({ type: 'update_state', portalCity: v, portalWeatherOverride: 'live' });
});

document.querySelectorAll('[data-wx]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sendWs({ type: 'update_state', portalWeatherOverride: btn.dataset.wx });
  });
});

document.querySelectorAll('[data-pmedia]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sendWs({ type: 'update_state', portalMediaMode: btn.dataset.pmedia });
  });
});

if (nanoBananaBtn) {
  nanoBananaBtn.addEventListener('click', () => {
    if (aiBusy) return;
    if (!nanoBananaInfo.available && apiKeyDrawer) {
      const open = apiKeyDrawer.style.display === 'flex';
      apiKeyDrawer.style.display = open ? 'none' : 'flex';
      if (!open) geminiKeyInput?.focus();
      return;
    }
    sendWs({ type: 'generate_ai_scene' });
  });
}

if (saveKeyAndGenBtn) {
  saveKeyAndGenBtn.addEventListener('click', async () => {
    const k = geminiKeyInput?.value?.trim() || '';
    if (!k) {
      showNotice('Lütfen Google AI Studio API anahtarını yapıştırın.');
      return;
    }
    try {
      const r = await fetch('/api/nano-banana/config-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: k })
      });
      const j = await r.json();
      if (!j.ok) {
        showNotice(j.message || 'Anahtar kaydedilemedi.');
        return;
      }
      if (geminiKeyInput) geminiKeyInput.value = '';
      if (apiKeyDrawer) apiKeyDrawer.style.display = 'none';
      if (j.nanoBanana) nanoBananaInfo = { ...nanoBananaInfo, ...j.nanoBanana };
      syncUi();
      sendWs({ type: 'generate_ai_scene' });
    } catch (err) {
      showNotice('Anahtar kaydedilirken bağlantı hatası oluştu: ' + err.message);
    }
  });
}

document.querySelectorAll('[data-win]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sendWs({ type: 'update_state', windowScene: Number(btn.dataset.win) });
  });
});

document.querySelectorAll('[data-vis]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sendWs({ type: 'update_state', visualizerPreset: Number(btn.dataset.vis) });
  });
});

document.querySelectorAll('[data-beat]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sendWs({ type: 'update_state', visualizerBeatStyle: Number(btn.dataset.beat) });
  });
});

// ============================================================================
// DRAWING PAD (Pointer Capture per modern-web-guidance `drag`)
// ============================================================================
let isDrawing = false;
let prevPt = null;
let currentStrokeId = null;

function normPadCoords(e) {
  const rect = phoneDrawPad.getBoundingClientRect();
  return {
    x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
    y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height))
  };
}

phoneDrawPad.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  phoneDrawPad.setPointerCapture(e.pointerId);
  isDrawing = true;
  currentStrokeId = `${myInfo.id}_${Date.now()}`;
  prevPt = normPadCoords(e);
});

phoneDrawPad.addEventListener('pointermove', (e) => {
  if (!isDrawing || !phoneDrawPad.hasPointerCapture(e.pointerId)) return;
  const pt = normPadCoords(e);
  const size = Number(brushSize.value);

  // Mirror preview locally
  pctx.strokeStyle = selectedColor;
  pctx.lineWidth = Math.max(2, size * 0.45);
  pctx.lineCap = 'round';
  pctx.beginPath();
  pctx.moveTo(prevPt.x * phoneDrawPad.width, prevPt.y * phoneDrawPad.height);
  pctx.lineTo(pt.x * phoneDrawPad.width, pt.y * phoneDrawPad.height);
  pctx.stroke();

  sendWs({
    type: 'draw_segment',
    strokeId: currentStrokeId,
    x0: prevPt.x,
    y0: prevPt.y,
    x1: pt.x,
    y1: pt.y,
    color: selectedColor,
    size,
    neon: useNeon
  });
  prevPt = pt;
});

phoneDrawPad.addEventListener('lostpointercapture', () => {
  isDrawing = false;
});

neonToggleBtn.addEventListener('click', () => {
  useNeon = !useNeon;
  neonToggleBtn.classList.toggle('active', useNeon);
});

document.querySelectorAll('.stamp-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    sendWs({
      type: 'draw_stamp',
      emoji: btn.dataset.emoji,
      x: 0.2 + Math.random() * 0.6,
      y: 0.25 + Math.random() * 0.5,
      size: 72
    });
    navigator.vibrate?.(20);
  });
});

document.getElementById('undoBtn').addEventListener('click', () => {
  sendWs({ type: 'draw_undo' });
});

document.getElementById('clearBtn').addEventListener('click', () => {
  pctx.clearRect(0, 0, phoneDrawPad.width, phoneDrawPad.height);
  secretWordBox.classList.remove('visible');
  sendWs({ type: 'draw_clear' });
});

document.getElementById('newWordBtn').addEventListener('click', () => {
  sendWs({ type: 'new_word' });
});

function submitGuess() {
  const val = guessInput.value.trim();
  if (!val) return;
  sendWs({ type: 'guess_word', guess: val });
  guessInput.value = '';
}
document.getElementById('sendGuessBtn').addEventListener('click', submitGuess);
guessInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing) submitGuess();
});

// ============================================================================
// LIGHT GUN (Dual-Engine: 120Hz Laser Trackpad + 60Hz Hardware Gyroscope)
// ============================================================================
let aimX = 0.5;
let aimY = 0.5;
let padDragging = false;
let padPrev = null;

let gyroActive = false;
let gyroCenterAlpha = null;
let gyroCenterBeta = null;
let latestAlpha = 0;
let latestBeta = 0;

function updateAimVisual() {
  aimDot.style.left = `${aimX * 100}%`;
  aimDot.style.top = `${aimY * 100}%`;
  sendWs({ type: 'aim', x: aimX, y: aimY });
}

aimPad.addEventListener('pointerdown', (e) => {
  aimPad.setPointerCapture(e.pointerId);
  padDragging = true;
  padPrev = { x: e.clientX, y: e.clientY };
});

aimPad.addEventListener('pointermove', (e) => {
  if (!padDragging || !aimPad.hasPointerCapture(e.pointerId)) return;
  const rect = aimPad.getBoundingClientRect();
  const dx = ((e.clientX - padPrev.x) / rect.width) * 1.45;
  const dy = ((e.clientY - padPrev.y) / rect.height) * 1.45;
  aimX = Math.min(1, Math.max(0, aimX + dx));
  aimY = Math.min(1, Math.max(0, aimY + dy));
  padPrev = { x: e.clientX, y: e.clientY };
  updateAimVisual();
});

aimPad.addEventListener('lostpointercapture', () => {
  padDragging = false;
});

function fireShot() {
  sendWs({ type: 'shoot', x: aimX, y: aimY });
  navigator.vibrate?.(35);
}

fireBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  fireShot();
});

window.addEventListener('deviceorientation', (ev) => {
  if (ev.alpha === null || ev.beta === null) return;
  latestAlpha = ev.alpha;
  latestBeta = ev.beta;
  if (!gyroActive) return;

  if (gyroCenterAlpha === null) {
    gyroCenterAlpha = latestAlpha;
    gyroCenterBeta = latestBeta;
  }

  let dAlpha = latestAlpha - gyroCenterAlpha;
  if (dAlpha > 180) dAlpha -= 360;
  if (dAlpha < -180) dAlpha += 360;
  const dBeta = latestBeta - gyroCenterBeta;

  // Map +/- 25 deg yaw & +/- 16 deg pitch across 100" screen
  aimX = Math.min(1, Math.max(0, 0.5 - dAlpha / 50));
  aimY = Math.min(1, Math.max(0, 0.5 - dBeta / 32));
  updateAimVisual();
});

gyroBtn.addEventListener('click', async () => {
  if (
    typeof DeviceOrientationEvent !== 'undefined' &&
    typeof DeviceOrientationEvent.requestPermission === 'function'
  ) {
    try {
      const state = await DeviceOrientationEvent.requestPermission();
      if (state !== 'granted') {
        hitFeedback.textContent = 'ℹ️ Dokunmatik Lazer Pedi aktif (HTTP modu)';
        return;
      }
    } catch {
      hitFeedback.textContent = 'ℹ️ Dokunmatik Lazer Pedi aktif — parmağınla nişan al!';
      return;
    }
  }
  gyroActive = true;
  gyroCenterAlpha = latestAlpha;
  gyroCenterBeta = latestBeta;
  aimX = 0.5;
  aimY = 0.5;
  updateAimVisual();
  gyroBtn.classList.add('active');
  gyroBtn.textContent = '🎯 Merkeze Kalibre Edildi';
  hitFeedback.textContent = '🧭 Telefonu duvara doğrultarak nişan alabilirsin!';
});

document.getElementById('resetScoresBtn').addEventListener('click', () => {
  sendWs({ type: 'reset_scores' });
});

// ============================================================================
// MICROPHONE FFT STREAMER FOR MUSIC VISUALIZER
// ============================================================================
let micStream = null;
let micTimer = null;
let micAudioCtx = null;

async function stopMicSync() {
  if (micStream) {
    micStream.getTracks().forEach((t) => t.stop());
    micStream = null;
  }
  clearInterval(micTimer);
  micTimer = null;
  if (micAudioCtx) {
    try {
      await micAudioCtx.close();
    } catch {
      // ignore close errors
    }
    micAudioCtx = null;
  }
  micSyncBtn.classList.remove('active');
  micSyncBtn.textContent = '🎙️ Ortam Müziğini Mikrofondan Senkronla';
}

micSyncBtn.addEventListener('click', async () => {
  if (micStream) {
    await stopMicSync();
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    showNotice('Tarayıcı güvenlik kuralı gereği mikrofon senkronu PC tarayıcısından (http://localhost:3080/phone) açıldığında doğrudan çalışır. Duvardaki dahili Synth/Club ritimlerini ise hemen seçebilirsin!');
    return;
  }

  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    micAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const src = micAudioCtx.createMediaStreamSource(micStream);
    const analyser = micAudioCtx.createAnalyser();
    analyser.fftSize = 128;
    src.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);

    micSyncBtn.classList.add('active');
    micSyncBtn.textContent = '🔴 Canlı Mikrofon Senkronu Aktif (Durdur)';

    micTimer = setInterval(() => {
      analyser.getByteFrequencyData(data);
      const bass = (data[1] + data[2] + data[3]) / (3 * 255);
      const mid = (data[8] + data[12] + data[16]) / (3 * 255);
      const treble = (data[24] + data[32] + data[40]) / (3 * 255);
      const bins = Array.from({ length: 32 }, (_, i) => Number((data[i * 2] / 255).toFixed(2)));
      sendWs({ type: 'audio_fft', bass, mid, treble, bins });
    }, 45);
  } catch (err) {
    await stopMicSync();
    showNotice('Mikrofon izni alınamadı: ' + err.message);
  }
});

// ============================================================================
// WEBSOCKET CLIENT
// ============================================================================
function connect() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${proto}//${location.host}`);

  ws.addEventListener('open', () => {
    const savedName = localStorage.getItem('wall_player_name') || '';
    sendWs({
      type: 'hello',
      role: 'phone',
      name: savedName,
      sessionToken: getOrCreateSessionToken(),
      preferredLang: detectPreferredLang()
    });
  });

  ws.addEventListener('message', (ev) => {
    let msg;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }
    if (msg.type === 'welcome') {
      myInfo = msg.self;
      selectedColor = myInfo.color;
      myColorDot.style.background = myInfo.color;
      if (!nameInput.value) nameInput.value = myInfo.name;
      renderSwatches();
      appState = { ...appState, ...msg.state };
      if (msg.nanoBanana) nanoBananaInfo = { ...nanoBananaInfo, ...msg.nanoBanana };
      syncUi();
    } else if (msg.type === 'state') {
      appState = { ...appState, ...msg.state };
      if (!appState.wordChallenge) secretWordBox.classList.remove('visible');
      syncUi();
    } else if (msg.type === 'portal_media') {
      if (msg.nanoBanana) nanoBananaInfo = { ...nanoBananaInfo, ...msg.nanoBanana };
      syncUi();
    } else if (msg.type === 'ai_scene_status') {
      if (msg.nanoBanana) nanoBananaInfo = { ...nanoBananaInfo, ...msg.nanoBanana };
      if (msg.status === 'generating') {
        aiBusy = true;
        showNotice(`🍌 Nano Banana "${msg.city || 'Şehir'}" için anlık hava sahnesini oluşturuyor...`, 12000);
      } else if (msg.status === 'done') {
        aiBusy = false;
        showNotice(
          msg.cached
            ? '⚡ Önbellekteki Nano Banana sahnesi anında yüklendi (0 TL harcandı)!'
            : '✨ Yeni Nano Banana sinematik sahnesi duvara yansıtıldı ve önbelleğe alındı!'
        );
      } else if (msg.status === 'error') {
        aiBusy = false;
        if ((msg.code === 'NO_API_KEY' || msg.code === 'HTTP_400' || msg.code === 'HTTP_403') && apiKeyDrawer) {
          apiKeyDrawer.style.display = 'flex';
        }
        showNotice(msg.message || 'Nano Banana sahnesi üretilemedi.');
      }
      syncUi();
    } else if (msg.type === 'secret_word') {
      currentSecretWord = msg.word;
      secretWordBox.textContent = `${tPack().secretWordPrefix} ${msg.word}`;
      secretWordBox.classList.add('visible');
      navigator.vibrate?.([40, 40, 40]);
    } else if (msg.type === 'shot_hit') {
      hitFeedback.textContent =
        msg.points > 0
          ? `💥 İSABET! +${msg.points} Puan ${msg.combo > 1 ? `(x${msg.combo} SERİ!)` : ''}`
          : `💣 BOMBA! ${msg.points} Puan!`;
      navigator.vibrate?.(msg.points > 0 ? [50, 30, 70] : [180]);
    } else if (msg.type === 'draw_clear') {
      pctx.clearRect(0, 0, phoneDrawPad.width, phoneDrawPad.height);
      secretWordBox.classList.remove('visible');
    }
  });

  ws.addEventListener('close', () => setTimeout(connect, 2000));
}

connect();
