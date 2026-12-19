import { UI_STRINGS, detectPreferredLang } from './i18n.js';

const stageCanvas = document.getElementById('stageCanvas');
const ctx = stageCanvas.getContext('2d');
const drawCanvas = document.getElementById('drawCanvas');
const dctx = drawCanvas.getContext('2d');
const fxCanvas = document.getElementById('fxCanvas');
const fctx = fxCanvas.getContext('2d');

const bottomDock = document.getElementById('bottomDock');
const sceneSubLabel = document.getElementById('sceneSubLabel');
const qrCard = document.getElementById('qrCard');
const qrBox = document.getElementById('qrBox');
const phoneUrlText = document.getElementById('phoneUrlText');
const playerCountBadge = document.getElementById('playerCountBadge');
const portalClockCard = document.getElementById('portalClockCard');
const clockTime = document.getElementById('clockTime');
const clockDate = document.getElementById('clockDate');
const wxIcon = document.getElementById('wxIcon');
const wxText = document.getElementById('wxText');
const challengeBanner = document.getElementById('challengeBanner');
const drawerLabel = document.getElementById('drawerLabel');
const maskedWord = document.getElementById('maskedWord');
const scoreboardCard = document.getElementById('scoreboardCard');
const scoreList = document.getElementById('scoreList');
const soundToggleBtn = document.getElementById('soundToggleBtn');
const winterToggleBtn = document.getElementById('winterToggleBtn');
const fullscreenBtn = document.getElementById('fullscreenBtn');
const toastBanner = document.getElementById('toastBanner');
const toastTitle = document.getElementById('toastTitle');
const toastSub = document.getElementById('toastSub');
const portalVideo = document.getElementById('portalVideo');
const mediaAttribution = document.getElementById('mediaAttribution');

let W = (stageCanvas.width = drawCanvas.width = fxCanvas.width = window.innerWidth);
let H = (stageCanvas.height = drawCanvas.height = fxCanvas.height = window.innerHeight);

const MODES = ['portal', 'window', 'visualizer', 'draw', 'lightgun'];
const WINDOW_SCENES = [
  { name: 'Cyberpunk Tokyo Yağmuru', theme: 'tokyo' },
  { name: 'İsviçre Alpleri Gece Treni', theme: 'train' },
  { name: 'Uluslararası Uzay İstasyonu (ISS)', theme: 'space' },
  { name: 'Akdeniz Taş Kemer Gün Batımı', theme: 'mediterranean' },
  { name: 'Kuzey Işıkları Dağ Kulübesi', theme: 'aurora' }
];
const VIS_PRESETS = [
  'Warp Neon Tünel',
  'Süpernova Mandala',
  'Synthwave Ekolayzer Ufku',
  'Kuantum Parçacık Fırtınası'
];
const BEAT_STYLES = ['Synthwave 84', 'Deep Club Techno', 'Lo-Fi Gece', 'Sadece Telefon Mikrofonu'];

let appState = {
  lang: detectPreferredLang(),
  mode: 'portal',
  windowScene: 0,
  visualizerPreset: 0,
  visualizerBeatStyle: 0,
  portalCity: 'Istanbul',
  portalWeatherOverride: 'live',
  portalMediaMode: 'live',
  showQrCorner: true,
  winterSnow: false,
  wordChallenge: null
};

let portalMedia = {
  kind: 'procedural',
  url: '',
  source: 'procedural',
  attribution: '',
  attributionUrl: ''
};
let activePortalImage = null;
let activePortalVideoReady = false;
let loadedMediaUrl = '';
let mediaFadeAlpha = 0;
let mediaFadeStartMs = 0;
let aiGeneratingCity = '';

function updateMediaAttributionHud() {
  if (!mediaAttribution) return;
  if (
    appState.mode === 'portal' &&
    appState.portalMediaMode !== 'procedural' &&
    portalMedia.kind !== 'procedural' &&
    portalMedia.attribution
  ) {
    mediaAttribution.textContent = portalMedia.attribution;
    if (portalMedia.attributionUrl) {
      mediaAttribution.href = portalMedia.attributionUrl;
      mediaAttribution.style.pointerEvents = 'auto';
    } else {
      mediaAttribution.removeAttribute('href');
      mediaAttribution.style.pointerEvents = 'none';
    }
    mediaAttribution.style.display = '';
  } else {
    mediaAttribution.style.display = 'none';
  }
}

function applyPortalMedia(nextMedia) {
  if (!nextMedia || typeof nextMedia !== 'object') return;
  portalMedia = { ...portalMedia, ...nextMedia };
  updateMediaAttributionHud();

  if (portalMedia.kind === 'procedural' || !portalMedia.url || appState.portalMediaMode === 'procedural') {
    loadedMediaUrl = '';
    activePortalImage = null;
    activePortalVideoReady = false;
    mediaFadeAlpha = 0;
    if (portalVideo) {
      try {
        portalVideo.pause();
        portalVideo.removeAttribute('src');
      } catch {}
    }
    return;
  }

  if (portalMedia.url === loadedMediaUrl && (activePortalImage || activePortalVideoReady)) {
    return;
  }
  loadedMediaUrl = portalMedia.url;

  if (portalMedia.kind === 'video' && portalVideo) {
    activePortalImage = null;
    activePortalVideoReady = false;
    const targetUrl = portalMedia.url;
    const loadVideo = (withCors) => {
      if (withCors) portalVideo.crossOrigin = 'anonymous';
      else portalVideo.removeAttribute('crossorigin');
      portalVideo.onloadeddata = () => {
        if (loadedMediaUrl !== targetUrl) return;
        activePortalVideoReady = true;
        mediaFadeStartMs = performance.now();
        mediaFadeAlpha = 0.04;
        portalVideo.play().catch(() => {});
      };
      portalVideo.onerror = () => {
        if (loadedMediaUrl !== targetUrl) return;
        if (withCors) loadVideo(false);
        else activePortalVideoReady = false;
      };
      portalVideo.src = targetUrl;
      portalVideo.load();
    };
    loadVideo(true);
  } else if (portalMedia.kind === 'image') {
    if (portalVideo) {
      try {
        portalVideo.pause();
      } catch {}
    }
    activePortalVideoReady = false;
    const targetUrl = portalMedia.url;
    const loadImg = (withCors) => {
      const img = new Image();
      if (withCors) img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (loadedMediaUrl !== targetUrl) return;
        activePortalImage = img;
        mediaFadeStartMs = performance.now();
        mediaFadeAlpha = 0.04;
      };
      img.onerror = () => {
        if (loadedMediaUrl !== targetUrl) return;
        if (withCors) loadImg(false);
      };
      img.src = targetUrl;
    };
    loadImg(true);
  }
}

let weather = {
  city: 'İstanbul',
  temp: 18,
  windSpeed: 10,
  condition: 'clear',
  description: 'Açık Gökyüzü'
};

let players = [];
let strokeHistory = [];
let ws = null;

// Procedural particles & entities
const stars = Array.from({ length: 180 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: Math.random() * 1.8 + 0.4,
  phase: Math.random() * Math.PI * 2,
  z: Math.random() * 1 + 0.1
}));

const raindrops = Array.from({ length: 150 }, () => ({
  x: Math.random(),
  y: Math.random(),
  len: Math.random() * 22 + 12,
  speed: Math.random() * 0.018 + 0.012,
  glass: Math.random() < 0.25
}));

const snowflakes = Array.from({ length: 120 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: Math.random() * 3.5 + 1.2,
  speed: Math.random() * 0.0022 + 0.0009,
  drift: Math.random() * Math.PI * 2
}));

// Holding Winter Atmosphere (arctic-dark 3-layer parallax 60 FPS snow & frost overlay)
const WINTER_ARCTIC_THEME = {
  far: 'rgba(186, 230, 253, 0.30)',
  mid: 'rgba(125, 211, 252, 0.48)',
  near: 'rgba(241, 245, 249, 0.72)',
  core: 'rgba(255, 255, 255, 0.90)'
};
const reducedMotionQuery = window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : { matches: false };
const winterFlakes = [];
let winterSnowAlpha = 0;
let lastWinterFrameTs = 0;

function initWinterFlake(f, randomY) {
  const roll = Math.random();
  const layer = roll < 0.45 ? 0 : roll < 0.82 ? 1 : 2; // 0=far, 1=mid, 2=near crystal
  f.layer = layer;
  f.x = Math.random() * W;
  f.y = randomY ? Math.random() * H : -16;
  const scale = W >= 1500 ? 1.25 : 1;
  f.r =
    layer === 0
      ? (1.0 + Math.random() * 0.8) * scale
      : layer === 1
        ? (2.0 + Math.random() * 1.4) * scale
        : (3.6 + Math.random() * 2.4) * scale;
  f.vy =
    layer === 0
      ? 0.32 + Math.random() * 0.28
      : layer === 1
        ? 0.56 + Math.random() * 0.42
        : 0.82 + Math.random() * 0.48;
  f.vx = (Math.random() - 0.5) * 0.35;
  f.phase = Math.random() * Math.PI * 2;
  f.sway = 0.22 + Math.random() * 0.36;
  f.angle = Math.random() * Math.PI;
  f.spin = (Math.random() - 0.5) * 0.012;
  return f;
}

function resizeWinterFlakes() {
  const target = W >= 1500 ? 96 : W < 768 ? 42 : 68;
  while (winterFlakes.length < target) {
    winterFlakes.push(initWinterFlake({}, true));
  }
  if (winterFlakes.length > target) {
    winterFlakes.length = target;
  }
}
resizeWinterFlakes();

function drawWinterCrystal(x, y, r, angle) {
  fctx.save();
  fctx.translate(x, y);
  fctx.rotate(angle);
  fctx.strokeStyle = WINTER_ARCTIC_THEME.near;
  fctx.lineWidth = Math.max(1.0, r * 0.22);
  fctx.lineCap = 'round';
  fctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3;
    const dx = Math.cos(a) * r;
    const dy = Math.sin(a) * r;
    fctx.moveTo(-dx, -dy);
    fctx.lineTo(dx, dy);
    if (r >= 4.8) {
      const bx = dx * 0.62;
      const by = dy * 0.62;
      const px = -Math.sin(a) * r * 0.28;
      const py = Math.cos(a) * r * 0.28;
      fctx.moveTo(bx, by);
      fctx.lineTo(bx + px + Math.cos(a) * r * 0.22, by + py + Math.sin(a) * r * 0.22);
      fctx.moveTo(bx, by);
      fctx.lineTo(bx - px + Math.cos(a) * r * 0.22, by - py + Math.sin(a) * r * 0.22);
      fctx.moveTo(-bx, -by);
      fctx.lineTo(-bx + px - Math.cos(a) * r * 0.22, -by + py - Math.sin(a) * r * 0.22);
      fctx.moveTo(-bx, -by);
      fctx.lineTo(-bx - px - Math.cos(a) * r * 0.22, -by - py - Math.sin(a) * r * 0.22);
    }
  }
  fctx.stroke();
  fctx.beginPath();
  fctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
  fctx.fillStyle = WINTER_ARCTIC_THEME.core;
  fctx.fill();
  fctx.restore();
}

function drawWinterFrostCorners(ts) {
  const rad = Math.min(W, H) * 0.30;
  const shimmer = 0.90 + 0.10 * Math.sin(ts * 0.0012);
  const corners = [
    [0, 0, 1, 1],
    [W, 0, -1, 1],
    [0, H, 1, -1],
    [W, H, -1, -1]
  ];
  for (const [cx, cy, sx, sy] of corners) {
    const g = fctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    g.addColorStop(0, `rgba(186, 230, 253, ${(0.20 * shimmer).toFixed(3)})`);
    g.addColorStop(0.4, `rgba(125, 211, 252, ${(0.08 * shimmer).toFixed(3)})`);
    g.addColorStop(1, 'rgba(125, 211, 252, 0)');
    fctx.fillStyle = g;
    fctx.fillRect(sx > 0 ? 0 : W - rad, sy > 0 ? 0 : H - rad, rad, rad);

    // Subtle delicate frost crystalline arcs along window corner glass
    fctx.save();
    fctx.translate(cx, cy);
    fctx.scale(sx, sy);
    fctx.strokeStyle = `rgba(224, 242, 254, ${(0.18 * shimmer).toFixed(3)})`;
    fctx.lineWidth = 1.25;
    fctx.lineCap = 'round';
    const arcLen = Math.min(W, H) * 0.11;
    fctx.beginPath();
    fctx.moveTo(arcLen * 0.18, 0);
    fctx.quadraticCurveTo(arcLen * 0.35, arcLen * 0.32, arcLen * 0.72, arcLen * 0.16);
    fctx.moveTo(0, arcLen * 0.22);
    fctx.quadraticCurveTo(arcLen * 0.28, arcLen * 0.42, arcLen * 0.14, arcLen * 0.78);
    fctx.moveTo(arcLen * 0.08, arcLen * 0.08);
    fctx.lineTo(arcLen * 0.46, arcLen * 0.44);
    fctx.stroke();
    fctx.restore();
  }
}

function renderWinterAtmosphere(ts) {
  const targetAlpha = appState.winterSnow ? 1 : 0;
  const rawDt = lastWinterFrameTs ? ts - lastWinterFrameTs : 16.667;
  lastWinterFrameTs = ts;
  const dtFactor = Math.min(2.5, Math.max(0.25, rawDt / 16.667));

  if (winterSnowAlpha < targetAlpha) {
    winterSnowAlpha = Math.min(1, winterSnowAlpha + 0.055 * dtFactor);
  } else if (winterSnowAlpha > targetAlpha) {
    winterSnowAlpha = Math.max(0, winterSnowAlpha - 0.07 * dtFactor);
  }
  if (winterSnowAlpha <= 0.005) return;

  const advance = !reducedMotionQuery.matches;
  fctx.save();
  fctx.globalAlpha = winterSnowAlpha;
  drawWinterFrostCorners(ts);

  for (let i = 0; i < winterFlakes.length; i++) {
    const f = winterFlakes[i];
    if (advance) {
      f.y += f.vy * dtFactor;
      f.x += (Math.sin(ts * 0.0008 + f.phase) * f.sway + f.vx) * dtFactor;
      f.angle += f.spin * dtFactor;
      if (f.y > H + 18 || f.x < -20 || f.x > W + 20) {
        initWinterFlake(f, false);
      }
    }
    if (f.layer === 2) {
      drawWinterCrystal(f.x, f.y, f.r, f.angle);
    } else {
      fctx.beginPath();
      fctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      fctx.fillStyle = f.layer === 0 ? WINTER_ARCTIC_THEME.far : WINTER_ARCTIC_THEME.mid;
      fctx.fill();
    }
  }
  fctx.restore();
}

const fxParticles = [];
const guessBubbles = [];
let lightningFlash = 0;

// Light Gun Arcade Entities
const targets = [];
const shotFlashes = [];
const playerCombos = new Map();
let lastTargetSpawn = 0;

// Audio Engine (WebAudio procedural beats + SFX + remote FFT)
let audioCtx = null;
let soundEnabled = false;
let beatStep = 0;
let beatTimer = null;
let audioEnergy = { bass: 0.15, mid: 0.12, treble: 0.1, bins: new Array(32).fill(0.1) };
let remoteAudioTimestamp = 0;

function ensureAudio() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

function tPack() {
  return UI_STRINGS[appState.lang] || UI_STRINGS.tr;
}

function toggleSound(forceState) {
  ensureAudio();
  soundEnabled = typeof forceState === 'boolean' ? forceState : !soundEnabled;
  soundToggleBtn.textContent = soundEnabled ? tPack().soundOn : tPack().soundOff;
  if (soundEnabled) {
    startProceduralSequencer();
  } else if (beatTimer) {
    clearInterval(beatTimer);
    beatTimer = null;
  }
}

function playLaserSfx(hit = false) {
  if (!audioCtx || !soundEnabled) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = hit ? 'triangle' : 'sawtooth';
  osc.frequency.setValueAtTime(hit ? 520 : 880, now);
  osc.frequency.exponentialRampToValueAtTime(hit ? 1240 : 140, now + (hit ? 0.16 : 0.11));
  gain.gain.setValueAtTime(0.18, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.19);
}

function startProceduralSequencer() {
  if (beatTimer) clearInterval(beatTimer);
  beatTimer = setInterval(() => {
    if (!soundEnabled || !audioCtx) return;
    const now = audioCtx.currentTime;

    if (appState.mode === 'visualizer' && appState.visualizerBeatStyle < 3) {
      const style = appState.visualizerBeatStyle;
      const step = beatStep % 16;
      beatStep++;

      // Kick on 0, 4, 8, 12 (or syncopated for lofi)
      const isKick = style === 2 ? (step === 0 || step === 7 || step === 10) : step % 4 === 0;
      if (isKick) {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.frequency.setValueAtTime(style === 1 ? 155 : 125, now);
        osc.frequency.exponentialRampToValueAtTime(36, now + 0.18);
        g.gain.setValueAtTime(0.32, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(g).connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.23);
        if (Date.now() - remoteAudioTimestamp > 600) audioEnergy.bass = 0.95;
      }

      // Synth Arp
      const notes =
        style === 0
          ? [110, 130.81, 164.81, 196, 220, 196, 164.81, 130.81]
          : style === 1
            ? [82.41, 82.41, 164.81, 98, 82.41, 123.47, 110, 98]
            : [220, 261.63, 329.63, 392, 329.63, 293.66, 261.63, 196];

      if (style !== 2 || step % 2 === 0) {
        const osc = audioCtx.createOscillator();
        const filter = audioCtx.createBiquadFilter();
        const g = audioCtx.createGain();
        osc.type = style === 2 ? 'sine' : 'sawtooth';
        osc.frequency.setValueAtTime(notes[step % notes.length], now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(style === 1 ? 1400 : 900, now);
        g.gain.setValueAtTime(style === 2 ? 0.08 : 0.11, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(filter).connect(g).connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.17);
        if (Date.now() - remoteAudioTimestamp > 600) {
          audioEnergy.mid = 0.65 + Math.random() * 0.3;
          audioEnergy.treble = (step % 2 === 1 ? 0.7 : 0.25) + Math.random() * 0.2;
        }
      }
    } else if ((appState.mode === 'portal' || appState.mode === 'window') && beatStep++ % 8 === 0) {
      // Gentle ambient chord pad
      const chord = [220, 277.18, 329.63];
      const f = chord[Math.floor(Math.random() * chord.length)];
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.035, now + 0.6);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 2.4);
      osc.connect(g).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 2.5);
    }
  }, 145);
}

// Resize handling
window.addEventListener('resize', () => {
  const prevW = W || 1;
  const prevH = H || 1;
  W = stageCanvas.width = drawCanvas.width = fxCanvas.width = window.innerWidth;
  H = stageCanvas.height = drawCanvas.height = fxCanvas.height = window.innerHeight;
  for (let i = 0; i < winterFlakes.length; i++) {
    winterFlakes[i].x = (winterFlakes[i].x / prevW) * W;
    winterFlakes[i].y = (winterFlakes[i].y / prevH) * H;
  }
  resizeWinterFlakes();
  rebuildDrawCanvas();
});

// Idle Dock auto-hide
let idleTimeout = null;
function wakeDock() {
  bottomDock.classList.remove('idle');
  sceneSubLabel.classList.remove('idle');
  clearTimeout(idleTimeout);
  idleTimeout = setTimeout(() => {
    bottomDock.classList.add('idle');
    sceneSubLabel.classList.add('idle');
  }, 6500);
}
window.addEventListener('pointermove', wakeDock);
window.addEventListener('pointerdown', wakeDock);
window.addEventListener('keydown', (e) => {
  wakeDock();
  if (e.key === 'ArrowRight') cycleSubScene(1);
  else if (e.key === 'ArrowLeft') cycleSubScene(-1);
  else if (e.key === 'ArrowUp') cycleMode(-1);
  else if (e.key === 'ArrowDown') cycleMode(1);
});
wakeDock();

function cycleMode(dir) {
  const idx = (MODES.indexOf(appState.mode) + dir + MODES.length) % MODES.length;
  sendWs({ type: 'set_mode', mode: MODES[idx] });
}

function cycleSubScene(dir) {
  if (appState.mode === 'window') {
    const next = (appState.windowScene + dir + WINDOW_SCENES.length) % WINDOW_SCENES.length;
    sendWs({ type: 'update_state', windowScene: next });
  } else if (appState.mode === 'visualizer') {
    const next = (appState.visualizerPreset + dir + VIS_PRESETS.length) % VIS_PRESETS.length;
    sendWs({ type: 'update_state', visualizerPreset: next });
  }
}

document.querySelectorAll('.mode-btn[data-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sendWs({ type: 'set_mode', mode: btn.dataset.mode });
  });
});

soundToggleBtn.addEventListener('click', () => toggleSound());
if (winterToggleBtn) {
  winterToggleBtn.addEventListener('click', () => {
    sendWs({ type: 'set_winter_snow', enabled: !appState.winterSnow });
  });
}
fullscreenBtn.addEventListener('click', () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.();
  } else {
    document.exitFullscreen?.();
  }
});

// Direct drawing on wall if using mouse/airmouse
let localDrawing = false;
let localPrev = null;
let localStrokeId = null;

drawCanvas.addEventListener('pointerdown', (e) => {
  if (appState.mode !== 'draw' || e.button !== 0) return;
  drawCanvas.setPointerCapture(e.pointerId);
  localDrawing = true;
  localStrokeId = `wall_${Date.now()}`;
  localPrev = { x: e.clientX / W, y: e.clientY / H };
});

drawCanvas.addEventListener('pointermove', (e) => {
  if (!localDrawing || !drawCanvas.hasPointerCapture(e.pointerId)) return;
  const nx = e.clientX / W;
  const ny = e.clientY / H;
  const seg = {
    strokeId: localStrokeId,
    playerId: 'wall',
    x0: localPrev.x,
    y0: localPrev.y,
    x1: nx,
    y1: ny,
    color: '#00F5D4',
    size: 8,
    neon: true
  };
  renderStrokeSegment(seg);
  strokeHistory.push(seg);
  sendWs({ type: 'draw_segment', ...seg });
  localPrev = { x: nx, y: ny };
});

drawCanvas.addEventListener('lostpointercapture', () => {
  localDrawing = false;
});

// Clock & Info Fetch
function updateClock() {
  const now = new Date();
  const loc = tPack().locale;
  clockTime.textContent = now.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
  clockDate.textContent = now.toLocaleDateString(loc, {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });
}
setInterval(updateClock, 1000);
updateClock();

async function initServerInfo() {
  try {
    const res = await fetch('/api/info');
    const info = await res.json();
    phoneUrlText.textContent = info.phoneUrl;
    if (info.portalMedia) applyPortalMedia(info.portalMedia);
    const qrRes = await fetch(`/api/qr?text=${encodeURIComponent(info.phoneUrl)}`);
    const svgMarkup = await qrRes.text();
    const parser = new DOMParser();
    const svgDoc = parser.parseFromString(svgMarkup, 'image/svg+xml');
    qrBox.replaceChildren(svgDoc.documentElement);
  } catch (e) {
    phoneUrlText.textContent = window.location.origin + '/phone';
  }

  try {
    const wxRes = await fetch('/api/weather');
    weather = await wxRes.json();
    refreshWeatherHud();
  } catch {}
}

function getEffectiveWeatherCondition() {
  return appState.portalWeatherOverride && appState.portalWeatherOverride !== 'live'
    ? appState.portalWeatherOverride
    : weather.condition;
}

function refreshWeatherHud() {
  const cond = getEffectiveWeatherCondition();
  const pack = tPack();
  const icons = { clear: '☀️', cloudy: '⛅', rain: '🌧️', storm: '⛈️', snow: '❄️' };
  wxIcon.textContent = icons[cond] || '✨';
  const condText =
    weather && weather.provider === 'off'
      ? pack.wxDesc.offline
      : pack.wxDesc[cond] || weather.description;
  const label =
    appState.portalWeatherOverride !== 'live'
      ? `${weather.city} • ${pack.atmosphereLabel}: ${cond.toUpperCase()}`
      : `${weather.city} • ${weather.temp}°C • ${condText}`;
  wxText.textContent = label;
  const wxAttr = document.getElementById('wxAttribution');
  if (wxAttr) wxAttr.style.display = weather && weather.provider === 'off' ? 'none' : '';
}

function showToast(title, sub) {
  toastTitle.textContent = title;
  toastSub.textContent = sub;
  toastBanner.classList.add('show');
  for (let i = 0; i < 65; i++) {
    fxParticles.push({
      x: W * 0.5,
      y: H * 0.5,
      vx: (Math.random() - 0.5) * 18,
      vy: (Math.random() - 0.7) * 18,
      color: ['#00F5D4', '#FF2A85', '#FEE440', '#00BBF9'][i % 4],
      r: Math.random() * 5 + 3,
      life: 1
    });
  }
  setTimeout(() => toastBanner.classList.remove('show'), 3800);
}

function applyUiForState() {
  const pack = tPack();
  document.documentElement.lang = appState.lang || 'tr';
  document.title = pack.wallTitle;
  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setTxt('drawModeHeader', pack.drawGuessMode);
  setTxt('scoreHeader', pack.livePlayers);
  setTxt('dockPortal', pack.modePortal);
  setTxt('dockWindow', pack.modeWindow);
  setTxt('dockVis', pack.modeVis);
  setTxt('dockDraw', pack.modeDraw);
  setTxt('dockGun', pack.modeGun);
  setTxt('qrScanTitle', pack.scanTitle);
  soundToggleBtn.textContent = soundEnabled ? pack.soundOn : pack.soundOff;
  if (winterToggleBtn) {
    const isSnowOn = Boolean(appState.winterSnow);
    winterToggleBtn.textContent = pack.winterDock;
    winterToggleBtn.classList.toggle('winter-active', isSnowOn);
    winterToggleBtn.setAttribute('aria-pressed', String(isSnowOn));
    const snowAria = isSnowOn ? pack.winterAriaOn : pack.winterAriaOff;
    winterToggleBtn.setAttribute('aria-label', snowAria);
    winterToggleBtn.title = snowAria;
  }

  document.querySelectorAll('.mode-btn[data-mode]').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === appState.mode);
  });

  drawCanvas.classList.toggle('active', appState.mode === 'draw');
  portalClockCard.classList.toggle('visible', appState.mode === 'portal');
  qrCard.classList.toggle('hidden', !appState.showQrCorner);

  const hasChallenge = appState.mode === 'draw' && Boolean(appState.wordChallenge);
  challengeBanner.classList.toggle('visible', hasChallenge);
  if (hasChallenge) {
    drawerLabel.textContent = `${pack.drawingBy} ${appState.wordChallenge.drawerName}`;
    maskedWord.textContent = appState.wordChallenge.masked;
  }

  const showScores =
    appState.mode === 'lightgun' || (appState.mode === 'draw' && players.length > 0);
  scoreboardCard.classList.toggle('visible', showScores && players.length > 0);

  if (appState.mode === 'portal') {
    if (aiGeneratingCity) {
      sceneSubLabel.textContent = pack.subAiGenerating(aiGeneratingCity);
    } else if (portalMedia.source === 'nano-banana' && appState.portalMediaMode === 'ai') {
      sceneSubLabel.textContent = pack.subAiReady(weather.city);
    } else if (portalMedia.kind === 'video' && appState.portalMediaMode !== 'procedural') {
      sceneSubLabel.textContent = pack.subLiveVideo(weather.city);
    } else if (portalMedia.kind === 'image' && appState.portalMediaMode !== 'procedural') {
      sceneSubLabel.textContent = pack.subLivePhoto(weather.city);
    } else {
      sceneSubLabel.textContent = pack.subProcedural(weather.city);
    }
  } else if (appState.mode === 'window') {
    const wName = pack.windowScenes[appState.windowScene] || WINDOW_SCENES[appState.windowScene].name;
    sceneSubLabel.textContent = pack.subWindow(wName);
  } else if (appState.mode === 'visualizer') {
    const pName = pack.visPresets[appState.visualizerPreset] || VIS_PRESETS[appState.visualizerPreset];
    const bName = pack.beatStyles[appState.visualizerBeatStyle] || BEAT_STYLES[appState.visualizerBeatStyle];
    sceneSubLabel.textContent = pack.subVis(pName, bName);
  } else if (appState.mode === 'draw') {
    sceneSubLabel.textContent = pack.subDraw;
  } else if (appState.mode === 'lightgun') {
    sceneSubLabel.textContent = pack.subGun;
  }

  updateClock();
  updateMediaAttributionHud();
  refreshWeatherHud();
  renderScoreboard();
  wakeDock();
}

function renderScoreboard() {
  playerCountBadge.textContent = tPack().phonesConnected(players.length);
  const sorted = players.toSorted((a, b) => b.score - a.score);
  const items = sorted.map((p) => {
    const li = document.createElement('li');
    li.className = 'score-item';
    const left = document.createElement('span');
    const dot = document.createElement('span');
    dot.className = 'player-dot';
    dot.style.background = p.color;
    dot.style.boxShadow = `0 0 10px ${p.color}`;
    left.append(dot, document.createTextNode(p.name));
    const right = document.createElement('span');
    right.style.color = p.color;
    right.textContent = `${p.score} P`;
    li.append(left, right);
    return li;
  });
  scoreList.replaceChildren(...items);
}

// Drawing helpers
function renderStrokeSegment(seg) {
  dctx.save();
  dctx.lineCap = 'round';
  dctx.lineJoin = 'round';
  dctx.strokeStyle = seg.color;
  dctx.lineWidth = seg.size;
  if (seg.neon) {
    dctx.shadowColor = seg.color;
    dctx.shadowBlur = seg.size * 2.2;
  }
  dctx.beginPath();
  dctx.moveTo(seg.x0 * W, seg.y0 * H);
  dctx.lineTo(seg.x1 * W, seg.y1 * H);
  dctx.stroke();
  dctx.restore();
}

function renderStamp(stamp) {
  dctx.save();
  dctx.font = `${stamp.size}px system-ui, "Segoe UI Emoji", sans-serif`;
  dctx.textAlign = 'center';
  dctx.textBaseline = 'middle';
  dctx.fillText(stamp.emoji, stamp.x * W, stamp.y * H);
  dctx.restore();
}

function rebuildDrawCanvas() {
  dctx.clearRect(0, 0, W, H);
  for (const item of strokeHistory) {
    if (item.emoji) renderStamp(item);
    else renderStrokeSegment(item);
  }
}

// Light Gun Hit Detection
function handlePlayerShot(shot) {
  const sx = shot.x * W;
  const sy = shot.y * H;
  shotFlashes.push({ x: sx, y: sy, color: shot.color, life: 1 });

  let hitAny = false;
  for (let i = targets.length - 1; i >= 0; i--) {
    const t = targets[i];
    const dist = Math.hypot(sx - t.x, sy - t.y);
    if (dist <= t.r * 1.28) {
      targets.splice(i, 1);
      hitAny = true;

      const prevCombo = playerCombos.get(shot.id) || 0;
      const newCombo = t.kind === 'bomb' ? 0 : prevCombo + 1;
      playerCombos.set(shot.id, newCombo);

      const basePoints = t.kind === 'gold' ? 50 : t.kind === 'bomb' ? -30 : 20;
      const points = t.kind === 'bomb' ? basePoints : basePoints + Math.min(40, (newCombo - 1) * 5);

      sendWs({ type: 'hit_confirm', playerId: shot.id, points, combo: newCombo });

      for (let k = 0; k < 26; k++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = Math.random() * 9 + 2;
        fxParticles.push({
          x: t.x,
          y: t.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          color: t.kind === 'bomb' ? '#FF3B30' : t.color,
          r: Math.random() * 4.5 + 2,
          life: 1
        });
      }

      guessBubbles.push({
        text: `${points > 0 ? '+' : ''}${points} ${newCombo > 1 ? `(x${newCombo}!)` : ''}`,
        x: t.x,
        y: t.y,
        color: points > 0 ? shot.color : '#FF3B30',
        life: 1
      });
      break;
    }
  }

  if (!hitAny) {
    playerCombos.set(shot.id, 0);
  }
  playLaserSfx(hitAny);
}

// WebSocket Connection
function connectWs() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${proto}//${location.host}`);

  ws.addEventListener('open', () => {
    sendWs({ type: 'hello', role: 'wall', preferredLang: detectPreferredLang() });
  });

  ws.addEventListener('message', (ev) => {
    let msg;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }
    switch (msg.type) {
      case 'welcome':
        appState = { ...appState, ...msg.state };
        players = msg.players || [];
        strokeHistory = msg.strokes || [];
        if (msg.portalMedia) applyPortalMedia(msg.portalMedia);
        rebuildDrawCanvas();
        applyUiForState();
        break;
      case 'state':
        appState = { ...appState, ...msg.state };
        if (appState.portalMediaMode === 'procedural') {
          applyPortalMedia({ kind: 'procedural', url: '', source: 'procedural' });
        }
        applyUiForState();
        break;
      case 'portal_media':
        if (msg.media) applyPortalMedia(msg.media);
        applyUiForState();
        break;
      case 'ai_scene_status':
        if (msg.status === 'generating') {
          aiGeneratingCity = msg.city || weather.city;
          applyUiForState();
        } else {
          aiGeneratingCity = '';
          if (msg.status === 'error' && msg.message) {
            showToast('ℹ️ Bilgi', msg.message);
          }
          applyUiForState();
        }
        break;
      case 'weather':
        weather = msg.weather;
        refreshWeatherHud();
        break;
      case 'players':
        players = msg.players || [];
        renderScoreboard();
        break;
      case 'draw_segment':
        strokeHistory.push(msg.seg);
        renderStrokeSegment(msg.seg);
        break;
      case 'draw_stamp':
        strokeHistory.push(msg.stamp);
        renderStamp(msg.stamp);
        break;
      case 'draw_rebuild':
        strokeHistory = msg.strokes || [];
        rebuildDrawCanvas();
        break;
      case 'draw_clear':
        strokeHistory = [];
        dctx.clearRect(0, 0, W, H);
        break;
      case 'word_solved':
        showToast(tPack().wordSolvedTitle(msg.winnerName), tPack().wordSolvedSub(msg.word));
        break;
      case 'guess_bubble':
        guessBubbles.push({
          text: `${msg.playerName}: ${msg.guess}`,
          x: W * (0.25 + Math.random() * 0.5),
          y: H * 0.84,
          color: msg.color,
          life: 1.3
        });
        break;
      case 'aim': {
        const p = players.find((pl) => pl.id === msg.id);
        if (p) {
          p.x = msg.x;
          p.y = msg.y;
        }
        break;
      }
      case 'shoot':
        handlePlayerShot(msg);
        break;
      case 'audio_fft':
        remoteAudioTimestamp = Date.now();
        audioEnergy = {
          bass: msg.bass,
          mid: msg.mid,
          treble: msg.treble,
          bins: msg.bins.length ? msg.bins : audioEnergy.bins
        };
        break;
      case 'wall_action':
        if (msg.action === 'toggle_sound') toggleSound();
        if (msg.action === 'reset_game') targets.length = 0;
        break;
    }
  });

  ws.addEventListener('close', () => setTimeout(connectWs, 2000));
}

function sendWs(obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}

// ============================================================================
// SCENE RENDERERS (60 FPS 1080p Projector-Black Optimized)
// ============================================================================

function drawSkyWeatherParticles(cond, t, clipBounds) {
  if (cond === 'rain' || cond === 'storm') {
    ctx.strokeStyle = 'rgba(185, 222, 255, 0.54)';
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    for (const d of raindrops) {
      d.y += d.speed;
      d.x -= d.speed * 0.18;
      if (d.y > 1) {
        d.y = -0.05;
        d.x = Math.random();
      }
      if (d.x < 0) d.x = 1;
      const px = clipBounds.x + d.x * clipBounds.w;
      const py = clipBounds.y + d.y * clipBounds.h;
      ctx.moveTo(px, py);
      ctx.lineTo(px - 6, py + d.len);
    }
    ctx.stroke();

    // Realistic window-pane water droplets gently sliding down glass
    for (const d of raindrops) {
      if (!d.glass) continue;
      const gx = clipBounds.x + ((d.x * 1.37) % 1) * clipBounds.w;
      const gy = clipBounds.y + ((d.y * 0.35 + t * 0.00004) % 1) * clipBounds.h;
      ctx.fillStyle = 'rgba(215, 240, 255, 0.28)';
      ctx.beginPath();
      ctx.ellipse(gx, gy, 2.2, 3.8, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    if (cond === 'storm' && Math.random() < 0.007) {
      lightningFlash = 0.88;
    }
    if (lightningFlash > 0.01) {
      ctx.fillStyle = `rgba(224, 240, 255, ${lightningFlash})`;
      ctx.fillRect(clipBounds.x, clipBounds.y, clipBounds.w, clipBounds.h);
      lightningFlash *= 0.84;
    }
  } else if (cond === 'snow') {
    for (const s of snowflakes) {
      s.y += s.speed;
      if (s.y > 1) {
        s.y = -0.02;
        s.x = Math.random();
      }
      const px = clipBounds.x + (s.x + Math.sin(t * 0.001 + s.drift) * 0.022) * clipBounds.w;
      const py = clipBounds.y + s.y * clipBounds.h;
      ctx.fillStyle = `rgba(255, 255, 255, ${s.r > 3 ? 0.88 : 0.62})`;
      ctx.beginPath();
      ctx.arc(px, py, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawCoverMediaInPortal(sourceEl, srcW, srcH, px, py, pw, ph, kenBurnsTime = 0) {
  if (!srcW || !srcH) return;
  const scaleBase = Math.max(pw / srcW, ph / srcH);
  const zoom = kenBurnsTime > 0 ? 1.075 + 0.032 * Math.sin(kenBurnsTime * 0.00011) : 1.02;
  const scale = scaleBase * zoom;
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const panX = kenBurnsTime > 0 ? Math.sin(kenBurnsTime * 0.000075) * Math.min(36, (drawW - pw) * 0.35) : 0;
  const panY = kenBurnsTime > 0 ? Math.cos(kenBurnsTime * 0.000055) * Math.min(20, (drawH - ph) * 0.3) : 0;
  const dx = px + (pw - drawW) / 2 + panX;
  const dy = py + (ph - drawH) / 2 + panY;
  ctx.drawImage(sourceEl, dx, dy, drawW, drawH);
}

function drawPortalAtmosphericGrade(px, py, pw, ph, cond, isNight, isSunset, t, isAiBaked) {
  // Subtle time-of-day & weather optical grade for real web photos/videos
  if (!isAiBaked) {
    if (cond === 'storm') {
      ctx.fillStyle = 'rgba(8, 15, 28, 0.36)';
      ctx.fillRect(px, py, pw, ph);
    } else if (cond === 'rain') {
      ctx.fillStyle = 'rgba(10, 22, 40, 0.22)';
      ctx.fillRect(px, py, pw, ph);
    } else if (isNight) {
      ctx.fillStyle = 'rgba(5, 13, 32, 0.38)';
      ctx.fillRect(px, py, pw, ph);
    } else if (isSunset) {
      const sg = ctx.createLinearGradient(0, py, 0, py + ph);
      sg.addColorStop(0, 'rgba(72, 24, 108, 0.18)');
      sg.addColorStop(0.65, 'rgba(255, 112, 48, 0.16)');
      sg.addColorStop(1, 'rgba(18, 12, 28, 0.24)');
      ctx.fillStyle = sg;
      ctx.fillRect(px, py, pw, ph);
    }
  }

  // Drifting volumetric mist / horizon cloud wisps (zero CPU blur)
  if (cond === 'cloudy' || cond === 'rain' || cond === 'storm' || cond === 'snow') {
    for (let i = 0; i < 3; i++) {
      const mx = px + ((0.2 + i * 0.34 + t * (0.000018 + i * 0.000006)) % 1.3 - 0.15) * pw;
      const my = py + ph * (0.28 + i * 0.18);
      const mr = pw * 0.32;
      const mg = ctx.createRadialGradient(mx, my, 10, mx, my, mr);
      mg.addColorStop(0, cond === 'storm' ? 'rgba(30, 44, 66, 0.22)' : 'rgba(220, 235, 255, 0.11)');
      mg.addColorStop(1, 'rgba(220, 235, 255, 0)');
      ctx.fillStyle = mg;
      ctx.fillRect(px, py, pw, ph);
    }
  }

  // Architectural inner window depth vignette
  const vig = ctx.createRadialGradient(
    px + pw * 0.5,
    py + ph * 0.5,
    pw * 0.32,
    px + pw * 0.5,
    py + ph * 0.5,
    pw * 0.68
  );
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(px, py, pw, ph);
}

function renderLivingPortal(t) {
  // Pure #000000 outer wall so only the portal radiates light onto the room wall
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);

  const pw = W * 0.78;
  const ph = H * 0.82;
  const px = (W - pw) / 2;
  const py = (H - ph) / 2 + H * 0.02;
  const archR = pw * 0.28;

  ctx.save();
  // Create giant architectural rounded-arch portal path
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, [archR, archR, 36, 36]);
  ctx.clip();

  const hour = new Date().getHours() + new Date().getMinutes() / 60;
  const isNight = hour < 6.2 || hour >= 19.5;
  const isSunset = (hour >= 17 && hour < 19.5) || (hour >= 6.2 && hour < 8);
  const cond = getEffectiveWeatherCondition();

  const hasLiveVideo =
    appState.portalMediaMode !== 'procedural' &&
    portalMedia.kind === 'video' &&
    activePortalVideoReady &&
    portalVideo &&
    portalVideo.videoWidth > 0;
  const hasLiveImage =
    appState.portalMediaMode !== 'procedural' &&
    portalMedia.kind === 'image' &&
    activePortalImage &&
    activePortalImage.naturalWidth > 0;

  if (hasLiveVideo || hasLiveImage) {
    const elapsedSec = Math.max(0, (performance.now() - mediaFadeStartMs) / 1000);
    mediaFadeAlpha = Math.min(1, 0.05 + elapsedSec / 0.75);
  } else {
    mediaFadeAlpha = 0;
  }

  // Render lightweight procedural portal underneath while crossfading or in procedural mode
  if (mediaFadeAlpha < 0.995) {
    const skyGrad = ctx.createLinearGradient(0, py, 0, py + ph);
    if (cond === 'storm') {
      skyGrad.addColorStop(0, '#090d16');
      skyGrad.addColorStop(0.6, '#1a2639');
      skyGrad.addColorStop(1, '#2c3e55');
    } else if (isSunset) {
      skyGrad.addColorStop(0, '#1a103c');
      skyGrad.addColorStop(0.48, '#7b2cbf');
      skyGrad.addColorStop(0.78, '#ff6b35');
      skyGrad.addColorStop(1, '#ffd166');
    } else if (isNight) {
      skyGrad.addColorStop(0, '#030613');
      skyGrad.addColorStop(0.55, '#0b1536');
      skyGrad.addColorStop(1, '#19335a');
    } else {
      skyGrad.addColorStop(0, '#0c4a8a');
      skyGrad.addColorStop(0.6, '#3898ec');
      skyGrad.addColorStop(1, '#a8e6ff');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(px, py, pw, ph);

    if (isNight || isSunset) {
      for (const s of stars) {
        const alpha = (0.35 + 0.65 * Math.sin(t * 0.002 + s.phase)) * (isSunset ? 0.45 : 1);
        ctx.fillStyle = `rgba(255,255,255,${alpha})`;
        ctx.beginPath();
        ctx.arc(px + s.x * pw, py + s.y * ph * 0.62, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const celX = px + pw * (0.25 + 0.5 * Math.sin(t * 0.00005 + 0.9));
    const celY = py + ph * 0.27;
    const celGlow = ctx.createRadialGradient(celX, celY, 8, celX, celY, pw * 0.16);
    if (isNight) {
      celGlow.addColorStop(0, 'rgba(240, 248, 255, 0.96)');
      celGlow.addColorStop(0.25, 'rgba(170, 215, 255, 0.32)');
      celGlow.addColorStop(1, 'rgba(170, 215, 255, 0)');
    } else {
      celGlow.addColorStop(0, 'rgba(255, 245, 190, 1)');
      celGlow.addColorStop(0.3, 'rgba(255, 160, 70, 0.45)');
      celGlow.addColorStop(1, 'rgba(255, 120, 40, 0)');
    }
    ctx.fillStyle = celGlow;
    ctx.beginPath();
    ctx.arc(celX, celY, pw * 0.16, 0, Math.PI * 2);
    ctx.fill();

    const lakeTop = py + ph * 0.72;
    const layers = [
      { h: 0.46, color: isNight ? '#0e1d3a' : '#2a5885', amp: 55, freq: 0.0035, speed: 0.00008 },
      { h: 0.57, color: isNight ? '#091326' : '#1d3e63', amp: 42, freq: 0.0052, speed: 0.00014 },
      { h: 0.67, color: isNight ? '#050b16' : '#112640', amp: 26, freq: 0.0075, speed: 0.00022 }
    ];

    for (const l of layers) {
      ctx.fillStyle = l.color;
      ctx.beginPath();
      ctx.moveTo(px, lakeTop);
      for (let x = 0; x <= pw; x += 14) {
        const n =
          Math.sin((x + t * l.speed * 1000) * l.freq) * l.amp +
          Math.cos(x * l.freq * 2.1) * (l.amp * 0.45);
        ctx.lineTo(px + x, py + ph * l.h + n);
      }
      ctx.lineTo(px + pw, lakeTop);
      ctx.closePath();
      ctx.fill();
    }

    const waterGrad = ctx.createLinearGradient(0, lakeTop, 0, py + ph);
    waterGrad.addColorStop(0, isNight ? '#0b1b36' : isSunset ? '#642b58' : '#1b5d99');
    waterGrad.addColorStop(1, '#02040a');
    ctx.fillStyle = waterGrad;
    ctx.fillRect(px, lakeTop, pw, py + ph - lakeTop);

    ctx.strokeStyle = isNight ? 'rgba(180, 225, 255, 0.22)' : 'rgba(255, 220, 150, 0.32)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      const ry = lakeTop + 10 + i * ((ph * 0.26) / 24);
      const spread = 24 + i * 5;
      const offset = Math.sin(t * 0.003 + i) * 14;
      ctx.beginPath();
      ctx.moveTo(celX - spread + offset, ry);
      ctx.lineTo(celX + spread + offset, ry);
      ctx.stroke();
    }
  }

  // Real City HD Video / Real City Skyline / Nano Banana AI Scene Layer
  if (mediaFadeAlpha > 0) {
    ctx.save();
    ctx.globalAlpha = mediaFadeAlpha;
    if (hasLiveVideo) {
      drawCoverMediaInPortal(
        portalVideo,
        portalVideo.videoWidth,
        portalVideo.videoHeight,
        px,
        py,
        pw,
        ph,
        0
      );
    } else if (hasLiveImage) {
      drawCoverMediaInPortal(
        activePortalImage,
        activePortalImage.naturalWidth,
        activePortalImage.naturalHeight,
        px,
        py,
        pw,
        ph,
        t
      );
    }
    drawPortalAtmosphericGrade(
      px,
      py,
      pw,
      ph,
      cond,
      isNight,
      isSunset,
      t,
      portalMedia.source === 'nano-banana'
    );
    ctx.restore();
  }

  // Weather Particles inside Portal (skip flat snow dots when 3-layer winter overlay is active)
  if (!(cond === 'snow' && appState.winterSnow)) {
    drawSkyWeatherParticles(cond, t, { x: px, y: py, w: pw, h: ph });
  }

  ctx.restore();

  // Architectural Glowing Inner Bezel
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, [archR, archR, 36, 36]);
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(0, 245, 212, 0.26)';
  ctx.shadowColor = isSunset ? '#ff6b35' : '#00f5d4';
  ctx.shadowBlur = 32;
  ctx.stroke();
  ctx.restore();
}

function renderFakeWindow(t) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);

  const scene = WINDOW_SCENES[appState.windowScene] || WINDOW_SCENES[0];
  const ww = W * 0.82;
  const wh = H * 0.78;
  const wx = (W - ww) / 2;
  const wy = (H - wh) / 2 - H * 0.01;

  ctx.save();
  if (scene.theme === 'space') {
    // ISS Octagonal/Circular Cupola Viewport
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, Math.min(ww, wh) * 0.48, 0, Math.PI * 2);
    ctx.clip();
  } else {
    ctx.beginPath();
    ctx.roundRect(wx, wy, ww, wh, scene.theme === 'mediterranean' ? [ww * 0.25, ww * 0.25, 12, 12] : 14);
    ctx.clip();
  }

  if (scene.theme === 'tokyo') {
    const g = ctx.createLinearGradient(0, wy, 0, wy + wh);
    g.addColorStop(0, '#070514');
    g.addColorStop(0.6, '#1a0f36');
    g.addColorStop(1, '#2d1448');
    ctx.fillStyle = g;
    ctx.fillRect(wx, wy, ww, wh);

    // Cyberpunk Skyline Towers & Glowing Kanji/Neon Bars
    for (let i = 0; i < 22; i++) {
      const bw = ww * 0.055;
      const bx = wx + i * (ww / 21) - 10;
      const bh = wh * (0.28 + ((i * 37) % 45) / 100);
      const by = wy + wh - bh;
      ctx.fillStyle = i % 2 === 0 ? '#090b18' : '#0f1328';
      ctx.fillRect(bx, by, bw, bh);

      const neonColor = ['#ff2a85', '#00f5d4', '#00bbf9', '#fee440'][i % 4];
      ctx.fillStyle = neonColor;
      if (i % 3 === 0) {
        ctx.save();
        ctx.shadowColor = neonColor;
        ctx.shadowBlur = 18;
        ctx.fillRect(bx + bw * 0.2, by + 24, bw * 0.6, 10);
        ctx.fillRect(bx + bw * 0.35, by + 46, 8, bh * 0.32);
        ctx.restore();
      }
      // Lit apartment windows
      ctx.fillStyle = 'rgba(255, 232, 175, 0.55)';
      for (let r = 0; r < 9; r++) {
        if ((i + r) % 3 === 0) {
          ctx.fillRect(bx + 10, by + 30 + r * 26, 12, 8);
          ctx.fillRect(bx + 30, by + 30 + r * 26, 12, 8);
        }
      }
    }
    drawSkyWeatherParticles('rain', t, { x: wx, y: wy, w: ww, h: wh });
  } else if (scene.theme === 'train') {
    const g = ctx.createLinearGradient(0, wy, 0, wy + wh);
    g.addColorStop(0, '#061124');
    g.addColorStop(0.65, '#193459');
    g.addColorStop(1, '#cfddee');
    ctx.fillStyle = g;
    ctx.fillRect(wx, wy, ww, wh);

    // Passing Snowy Mountains & Pine Trees
    const scroll = (t * 0.24) % ww;
    ctx.fillStyle = '#dce8f5';
    ctx.fillRect(wx, wy + wh * 0.72, ww, wh * 0.28);

    for (let i = -2; i < 18; i++) {
      const tx = wx + ((i * 120 - scroll * 1.4 + ww * 4) % (ww + 240)) - 120;
      const ty = wy + wh * 0.74;
      ctx.fillStyle = '#0a1c2e';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 110);
      ctx.lineTo(tx - 38, ty);
      ctx.lineTo(tx + 38, ty);
      ctx.closePath();
      ctx.fill();
    }
    if (!appState.winterSnow) {
      drawSkyWeatherParticles('snow', t, { x: wx, y: wy, w: ww, h: wh });
    }
  } else if (scene.theme === 'space') {
    ctx.fillStyle = '#010308';
    ctx.fillRect(0, 0, W, H);
    for (const s of stars) {
      ctx.fillStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(t * 0.001 + s.phase)})`;
      ctx.fillRect(s.x * W, s.y * H, s.r * 1.3, s.r * 1.3);
    }
    // Glowing Curved Earth Limb + Aurora
    const ex = W / 2;
    const ey = H * 1.32;
    const er = H * 0.92;
    const atmos = ctx.createRadialGradient(ex, ey, er * 0.94, ex, ey, er * 1.07);
    atmos.addColorStop(0, '#0a3d91');
    atmos.addColorStop(0.55, '#00bbf9');
    atmos.addColorStop(0.8, 'rgba(0, 245, 212, 0.45)');
    atmos.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = atmos;
    ctx.beginPath();
    ctx.arc(ex, ey, er * 1.07, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#071b42';
    ctx.beginPath();
    ctx.arc(ex, ey, er * 0.96, 0, Math.PI * 2);
    ctx.fill();
  } else if (scene.theme === 'mediterranean') {
    const g = ctx.createLinearGradient(0, wy, 0, wy + wh);
    g.addColorStop(0, '#ff7b54');
    g.addColorStop(0.48, '#ffb26b');
    g.addColorStop(0.62, '#ffd56b');
    g.addColorStop(0.63, '#0077b6');
    g.addColorStop(1, '#023e8a');
    ctx.fillStyle = g;
    ctx.fillRect(wx, wy, ww, wh);

    // Sun & Sailboat
    ctx.fillStyle = 'rgba(255, 248, 210, 0.95)';
    ctx.beginPath();
    ctx.arc(wx + ww * 0.5, wy + wh * 0.52, 54, 0, Math.PI * 2);
    ctx.fill();

    const boatX = wx + ww * (0.3 + 0.4 * ((t * 0.00002) % 1));
    const boatY = wy + wh * 0.66;
    ctx.fillStyle = '#141b29';
    ctx.beginPath();
    ctx.moveTo(boatX - 24, boatY);
    ctx.lineTo(boatX + 24, boatY);
    ctx.lineTo(boatX + 16, boatY + 9);
    ctx.lineTo(boatX - 16, boatY + 9);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(boatX, boatY - 42);
    ctx.lineTo(boatX + 20, boatY - 3);
    ctx.lineTo(boatX - 14, boatY - 3);
    ctx.closePath();
    ctx.fill();
  } else {
    // Aurora Mountain Cabin
    const g = ctx.createLinearGradient(0, wy, 0, wy + wh);
    g.addColorStop(0, '#020712');
    g.addColorStop(1, '#0d2238');
    ctx.fillStyle = g;
    ctx.fillRect(wx, wy, ww, wh);

    for (let band = 0; band < 3; band++) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = band === 0 ? 'rgba(0, 245, 212, 0.28)' : band === 1 ? 'rgba(155, 93, 229, 0.24)' : 'rgba(56, 176, 0, 0.22)';
      ctx.lineWidth = 65;
      ctx.filter = 'blur(18px)';
      ctx.beginPath();
      for (let x = 0; x <= ww; x += 24) {
        const y =
          wy +
          wh * (0.28 + band * 0.09) +
          Math.sin(x * 0.006 + t * 0.0012 + band) * 48;
        if (x === 0) ctx.moveTo(wx + x, y);
        else ctx.lineTo(wx + x, y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  // Realistic Window Mullions (Crossbars) & Frame Shadow
  if (scene.theme !== 'space') {
    ctx.fillStyle = '#07090e';
    ctx.fillRect(wx + ww / 2 - 11, wy, 22, wh);
    ctx.fillRect(wx, wy + wh * 0.52 - 9, ww, 18);
  }
  ctx.restore();

  // Outer Frame Border
  ctx.save();
  ctx.strokeStyle = '#181e2c';
  ctx.lineWidth = 18;
  if (scene.theme === 'space') {
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, Math.min(ww, wh) * 0.48, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.roundRect(wx, wy, ww, wh, scene.theme === 'mediterranean' ? [ww * 0.25, ww * 0.25, 12, 12] : 14);
    ctx.stroke();
    // Window sill
    ctx.fillStyle = '#121621';
    ctx.fillRect(wx - 28, wy + wh, ww + 56, 22);
  }
  ctx.restore();
}

function renderVisualizer(t) {
  // Decay energy smoothly
  if (Date.now() - remoteAudioTimestamp > 120) {
    audioEnergy.bass *= 0.92;
    audioEnergy.mid *= 0.93;
    audioEnergy.treble *= 0.93;
    if (!soundEnabled) {
      // Autonomous hypnotic rhythm when muted
      audioEnergy.bass = 0.35 + 0.35 * Math.pow(Math.sin(t * 0.0042), 4);
      audioEnergy.mid = 0.3 + 0.25 * Math.sin(t * 0.0027);
      audioEnergy.treble = 0.25 + 0.25 * Math.cos(t * 0.0061);
    }
  }

  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(0, 0, W, H);

  const cx = W / 2;
  const cy = H / 2;
  const preset = appState.visualizerPreset;

  if (preset === 0) {
    // Warp Neon Tunnel
    const rings = 18;
    for (let i = 0; i < rings; i++) {
      const depth = ((i / rings + t * 0.00045) % 1);
      const radius = Math.pow(depth, 2.2) * Math.hypot(cx, cy) * (1 + audioEnergy.bass * 0.22);
      const hue = (t * 0.04 + i * 20) % 360;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.0005 * (i % 2 === 0 ? 1 : -1) + depth * 1.4);
      ctx.strokeStyle = `hsla(${hue}, 95%, 60%, ${depth})`;
      ctx.lineWidth = 2 + depth * 6 * (0.6 + audioEnergy.bass);
      ctx.beginPath();
      const sides = 6;
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        const px = Math.cos(a) * radius;
        const py = Math.sin(a) * radius;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }
  } else if (preset === 1) {
    // Supernova Kaleidoscope Mandala
    const petals = 12;
    ctx.save();
    ctx.translate(cx, cy);
    for (let p = 0; p < petals; p++) {
      ctx.save();
      ctx.rotate((p / petals) * Math.PI * 2 + t * 0.0004);
      const hue = (t * 0.05 + p * 30) % 360;
      ctx.strokeStyle = `hsla(${hue}, 100%, 62%, 0.78)`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      const r1 = 80 + audioEnergy.bass * 220;
      const r2 = 220 + audioEnergy.mid * 240;
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(r1, -90, r2, 110, r2 + 90 * audioEnergy.treble, 0);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  } else if (preset === 2) {
    // Synthwave Outrun Horizon & Spectrum
    ctx.fillStyle = '#05020d';
    ctx.fillRect(0, 0, W, H);
    const horizon = H * 0.56;

    // Retro Sun
    const sunR = H * 0.22 * (1 + audioEnergy.bass * 0.12);
    const sunGrad = ctx.createLinearGradient(0, horizon - sunR * 1.5, 0, horizon);
    sunGrad.addColorStop(0, '#fee440');
    sunGrad.addColorStop(0.5, '#ff2a85');
    sunGrad.addColorStop(1, '#7b2cbf');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(cx, horizon - sunR * 0.25, sunR, Math.PI, 0);
    ctx.fill();

    // 32 Spectrum Bars
    const barCount = 32;
    const totalW = W * 0.74;
    const startX = (W - totalW) / 2;
    const bw = totalW / barCount - 6;
    for (let i = 0; i < barCount; i++) {
      const symIdx = Math.abs(i - barCount / 2);
      const val =
        audioEnergy.bins[i] && Date.now() - remoteAudioTimestamp < 500
          ? audioEnergy.bins[i]
          : (1 - symIdx / 18) * audioEnergy.bass * 0.8 +
            0.35 * Math.abs(Math.sin(t * 0.006 + i * 0.45));
      const bh = Math.max(8, val * H * 0.34);
      ctx.fillStyle = i % 2 === 0 ? '#00f5d4' : '#ff2a85';
      ctx.fillRect(startX + i * (bw + 6), horizon - bh, bw, bh);
    }

    // Perspective Grid
    ctx.strokeStyle = 'rgba(0, 245, 212, 0.42)';
    ctx.lineWidth = 1.5;
    for (let i = -12; i <= 12; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 35, horizon);
      ctx.lineTo(cx + i * 220, H);
      ctx.stroke();
    }
    const gridScroll = (t * 0.08) % 40;
    for (let y = horizon; y < H; y += 28) {
      const yy = y + gridScroll * ((y - horizon) / (H - horizon));
      ctx.beginPath();
      ctx.moveTo(0, yy);
      ctx.lineTo(W, yy);
      ctx.stroke();
    }
  } else {
    // Quantum Particle Storm
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      s.x += Math.cos(t * 0.001 + s.phase) * (0.001 + audioEnergy.bass * 0.006);
      s.y += Math.sin(t * 0.0012 + s.phase) * (0.001 + audioEnergy.mid * 0.006);
      if (s.x < 0) s.x += 1;
      if (s.x > 1) s.x -= 1;
      if (s.y < 0) s.y += 1;
      if (s.y > 1) s.y -= 1;

      const px = s.x * W;
      const py = s.y * H;
      const hue = (i * 4 + t * 0.06) % 360;
      ctx.fillStyle = `hsla(${hue}, 95%, 65%, 0.9)`;
      ctx.beginPath();
      ctx.arc(px, py, s.r * (1.2 + audioEnergy.bass * 2.5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function renderDrawBackdrop(t) {
  ctx.fillStyle = '#03050a';
  ctx.fillRect(0, 0, W, H);
  // Subtle dot grid so artists can orient on the 100" wall
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  const step = 64;
  for (let x = step; x < W; x += step) {
    for (let y = step; y < H; y += step) {
      ctx.fillRect(x, y, 2, 2);
    }
  }
  // Subtle glowing frame border
  ctx.strokeStyle = 'rgba(0, 245, 212, 0.16)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, W - 36, H - 36);
}

function renderLightGunArena(t) {
  // Deep Arcade Space Horizon
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#02040d');
  g.addColorStop(0.72, '#0b132b');
  g.addColorStop(1, '#1c2541');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Spawn targets periodically
  if (t - lastTargetSpawn > 950 && targets.length < 9) {
    lastTargetSpawn = t;
    const roll = Math.random();
    const kind = roll < 0.16 ? 'gold' : roll < 0.28 ? 'bomb' : roll < 0.64 ? 'duck' : 'drone';
    const fromLeft = Math.random() < 0.5;
    targets.push({
      kind,
      x: fromLeft ? -50 : W + 50,
      y: H * (0.18 + Math.random() * 0.56),
      vx: (fromLeft ? 1 : -1) * (2.6 + Math.random() * 3.4) * (kind === 'gold' ? 1.45 : 1),
      vy: (Math.random() - 0.5) * 1.8,
      r: kind === 'gold' ? 34 : kind === 'bomb' ? 40 : 46,
      color: kind === 'gold' ? '#FEE440' : kind === 'bomb' ? '#FF3B30' : '#00F5D4',
      phase: Math.random() * Math.PI * 2
    });
  }

  // Update & render targets
  for (let i = targets.length - 1; i >= 0; i--) {
    const tg = targets[i];
    tg.x += tg.vx;
    tg.y += tg.vy + Math.sin(t * 0.006 + tg.phase) * 1.2;

    if (tg.x < -100 || tg.x > W + 100 || tg.y < 60 || tg.y > H - 80) {
      if (tg.y < 60 || tg.y > H - 80) tg.vy *= -1;
      else {
        targets.splice(i, 1);
        continue;
      }
    }

    ctx.save();
    ctx.translate(tg.x, tg.y);
    ctx.shadowColor = tg.color;
    ctx.shadowBlur = 22;

    if (tg.kind === 'duck') {
      // Neon Cyber Duck
      const dir = tg.vx >= 0 ? 1 : -1;
      ctx.scale(dir, 1);
      ctx.fillStyle = '#00f5d4';
      ctx.beginPath();
      ctx.ellipse(0, 6, 32, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(22, -12, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath();
      ctx.moveTo(35, -15);
      ctx.lineTo(50, -10);
      ctx.lineTo(35, -5);
      ctx.closePath();
      ctx.fill();
      // Flapping wing
      const wingY = Math.sin(t * 0.025 + tg.phase) * 14;
      ctx.fillStyle = '#ff2a85';
      ctx.beginPath();
      ctx.moveTo(-8, 2);
      ctx.lineTo(-24, -12 + wingY);
      ctx.lineTo(8, 2);
      ctx.closePath();
      ctx.fill();
    } else if (tg.kind === 'bomb') {
      ctx.fillStyle = '#2b0909';
      ctx.strokeStyle = '#ff3b30';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, tg.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '32px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('💣', 0, 2);
    } else {
      // Bullseye Drone / Gold Bonus Disc
      ctx.strokeStyle = tg.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, tg.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, tg.r * 0.58, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = tg.color;
      ctx.beginPath();
      ctx.arc(0, 0, tg.r * 0.24, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function renderFxOverlay(ts = 0) {
  fctx.clearRect(0, 0, W, H);

  // 3-layer parallax winter snowfall & frosted corner shimmer over any active scene
  renderWinterAtmosphere(ts);

  // Live Player Cursors / Light Gun Crosshairs
  if (appState.mode === 'lightgun' || appState.mode === 'draw') {
    for (const p of players) {
      const px = (p.x ?? 0.5) * W;
      const py = (p.y ?? 0.5) * H;
      fctx.save();
      fctx.strokeStyle = p.color;
      fctx.fillStyle = p.color;
      fctx.shadowColor = p.color;
      fctx.shadowBlur = 14;

      if (appState.mode === 'lightgun') {
        fctx.lineWidth = 2.6;
        fctx.beginPath();
        fctx.arc(px, py, 24, 0, Math.PI * 2);
        fctx.stroke();
        fctx.beginPath();
        fctx.moveTo(px - 34, py);
        fctx.lineTo(px - 12, py);
        fctx.moveTo(px + 12, py);
        fctx.lineTo(px + 34, py);
        fctx.moveTo(px, py - 34);
        fctx.lineTo(px, py - 12);
        fctx.moveTo(px, py + 12);
        fctx.lineTo(px, py + 34);
        fctx.stroke();
        fctx.beginPath();
        fctx.arc(px, py, 4, 0, Math.PI * 2);
        fctx.fill();
      } else {
        fctx.beginPath();
        fctx.arc(px, py, 7, 0, Math.PI * 2);
        fctx.fill();
      }

      fctx.font = '600 14px system-ui, sans-serif';
      fctx.fillText(p.name, px + 18, py - 18);
      fctx.restore();
    }
  }

  // Shot Laser Flashes
  for (let i = shotFlashes.length - 1; i >= 0; i--) {
    const s = shotFlashes[i];
    fctx.save();
    fctx.strokeStyle = s.color;
    fctx.globalAlpha = s.life;
    fctx.lineWidth = 4;
    fctx.beginPath();
    fctx.arc(s.x, s.y, (1.2 - s.life) * 52, 0, Math.PI * 2);
    fctx.stroke();
    fctx.restore();
    s.life -= 0.08;
    if (s.life <= 0) shotFlashes.splice(i, 1);
  }

  // Explosion / Confetti Particles
  for (let i = fxParticles.length - 1; i >= 0; i--) {
    const pt = fxParticles[i];
    pt.x += pt.vx;
    pt.y += pt.vy;
    pt.vy += 0.22;
    pt.life -= 0.022;
    if (pt.life <= 0) {
      fxParticles.splice(i, 1);
      continue;
    }
    fctx.save();
    fctx.globalAlpha = pt.life;
    fctx.fillStyle = pt.color;
    fctx.beginPath();
    fctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
    fctx.fill();
    fctx.restore();
  }

  // Floating Guess / Score Bubbles
  for (let i = guessBubbles.length - 1; i >= 0; i--) {
    const b = guessBubbles[i];
    b.y -= 1.2;
    b.life -= 0.014;
    if (b.life <= 0) {
      guessBubbles.splice(i, 1);
      continue;
    }
    fctx.save();
    fctx.globalAlpha = Math.min(1, b.life);
    fctx.font = '700 22px system-ui, sans-serif';
    fctx.fillStyle = b.color;
    fctx.textAlign = 'center';
    fctx.shadowColor = '#000';
    fctx.shadowBlur = 10;
    fctx.fillText(b.text, b.x, b.y);
    fctx.restore();
  }
}

function animate(t) {
  if (appState.mode === 'portal') renderLivingPortal(t);
  else if (appState.mode === 'window') renderFakeWindow(t);
  else if (appState.mode === 'visualizer') renderVisualizer(t);
  else if (appState.mode === 'draw') renderDrawBackdrop(t);
  else if (appState.mode === 'lightgun') renderLightGunArena(t);

  renderFxOverlay(t);
  requestAnimationFrame(animate);
}

initServerInfo();
connectWs();
requestAnimationFrame(animate);
