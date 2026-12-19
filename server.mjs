import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';
import {
  loadDotEnv,
  getTimeBucket,
  getNanoBananaStatus,
  resolveLivePortalMedia,
  generateNanoBananaScene,
  readCachedNanoBananaImage,
  saveLocalGeminiKey
} from './portal-media.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
loadDotEnv(__dirname);

const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 3080);
let activePort = PORT;
const MAX_PORT_RETRIES = 20;
const WEATHER_PROVIDER =
  (process.env.WEATHER_PROVIDER || 'open-meteo').toLowerCase() === 'off' ? 'off' : 'open-meteo';

function resolveInitialWinterSnow(envVal = process.env.WINTER_SNOW_DEFAULT, now = new Date()) {
  const norm = String(envVal || 'auto').trim().toLowerCase();
  if (norm === 'on' || norm === '1' || norm === 'true') return true;
  if (norm === 'off' || norm === '0' || norm === 'false') return false;
  const m = now.getMonth(); // 0 = Jan, 1 = Feb, 11 = Dec
  return m === 11 || m === 0 || m === 1;
}
const WINDOW_SCENE_COUNT = 5;
const VISUALIZER_PRESET_COUNT = 4;
const VISUALIZER_BEAT_STYLE_COUNT = 4;
const VALID_WEATHER_OVERRIDES = new Set(['live', 'clear', 'rain', 'storm', 'snow']);
const VALID_PORTAL_MEDIA_MODES = new Set(['live', 'procedural', 'ai']);
const VALID_LANGS = new Set(['tr', 'en']);
const MAX_STROKES = 2500;
const TRIM_STROKES = 2000;
const MAX_WS_PAYLOAD = 64 * 1024; // 64 KB
const MAX_QR_TEXT_LENGTH = 256;

const PLAYER_COLORS = [
  '#00F5D4',
  '#FF2A85',
  '#FEE440',
  '#00BBF9',
  '#FF6B35',
  '#9B5DE5',
  '#38B000',
  '#FF9F1C'
];

const WORDS_BY_LANG = {
  tr: [
    'Uzayda Kebap', 'Uçan Halı', 'Korsan Kedi', 'Kapadokya Balonu', 'Robot Garson',
    'Denizaltı Kütüphanesi', 'Ejderha İtfaiyeci', 'Çay İçen Dinozor', 'Boğaz Köprüsü', 'Uyurgezer Penguen',
    'Zaman Makinesi', 'Görünmez Pelerin', 'Sörf Yapan Köpekbalığı', 'Bulut Şatosu', 'Kutup Yıldızı',
    'Disko Topu', 'Kamp Ateşi', 'Sihirli Lamba', 'Gitar Çalan Ahtapot', 'Kar Küresi',
    'Dönerci Astronot', 'Kaykaycı Kaplumbağa', 'Şimşek Kılıcı', 'Yüzen Adalar', 'Kız Kulesi',
    'Buzdolabı Pengueni', 'Paraşütçü Fil', 'Pamuk Şeker Bulutu', 'Mısır Piramidi', 'Deniz Feneri',
    'Korsan Hazinesi', 'Uçan Bisiklet', 'Sihirbaz Şapkası', ' Dev Kardan Adam', 'Gökkuşağı Köprüsü',
    'Kahve İçen Baykuş', 'Yanardağ Adası', 'Uzay İstasyonu', 'Rüzgar Gülü', 'Nostaljik Tramvay',
    'Su Altı Şehri', 'Kutup Ayısı', 'Balonlu Zürafa', 'Işın Kılıcı', 'Pizza Kulesi',
    'Çöl Kervanı', 'Buharlı Tren', 'Kelebek Vadisi', 'Güneş Tutulması', 'Yıldız Kayması',
    'Korsan Gemisi', 'Akıllı Projektör', 'Kuzey Işıkları', 'Bambu Ormanı', 'Robot Köpek',
    'Sıcak Hava Balonu', ' Altın Pusula', 'Kristal Mağara', 'Samuray Panda', 'Gece Treni'
  ].map((w) => w.trim()),
  en: [
    'Space Kebab', 'Flying Carpet', 'Pirate Cat', 'Hot Air Balloon', 'Robot Waiter',
    'Submarine Library', 'Firefighter Dragon', 'Dino Drinking Tea', 'Golden Gate Bridge', 'Sleepwalking Penguin',
    'Time Machine', 'Invisibility Cloak', 'Surfing Shark', 'Cloud Castle', 'North Star',
    'Disco Ball', 'Campfire', 'Magic Lamp', 'Guitar Octopus', 'Snow Globe',
    'Skateboarding Turtle', 'Lightning Sword', 'Floating Islands', 'Lighthouse', 'Pirate Treasure',
    'Flying Bicycle', 'Wizard Hat', 'Giant Snowman', 'Rainbow Bridge', 'Owl Drinking Coffee',
    'Volcano Island', 'Space Station', 'Windmill', 'Vintage Streetcar', 'Underwater City',
    'Polar Bear', 'Giraffe with Balloons', 'Laser Sword', 'Leaning Tower of Pisa', 'Desert Caravan',
    'Steam Train', 'Solar Eclipse', 'Shooting Star', 'Pirate Ship', 'Smart Projector',
    'Northern Lights', 'Bamboo Forest', 'Robot Dog', 'Golden Compass', 'Crystal Cave',
    'Samurai Panda', 'Night Train', 'Astronaut DJ', 'Cyberpunk Taxi', 'Jellyfish Lantern',
    'Treehouse Village', 'Moon Rollercoaster', 'Detective Fox', 'Ice Cream Truck', 'Paper Airplane'
  ].map((w) => w.trim())
};

function getLanIp() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const [name, list] of Object.entries(nets)) {
    if (!list) continue;
    const lower = name.toLowerCase();
    if (
      lower.includes('wsl') ||
      lower.includes('vethernet') ||
      lower.includes('docker') ||
      lower.includes('vmware') ||
      lower.includes('virtual') ||
      lower.includes('loopback')
    ) {
      continue;
    }
    for (const iface of list) {
      if (iface.family === 'IPv4' && !iface.internal) {
        const priority = iface.address.startsWith('192.168.')
          ? 1
          : iface.address.startsWith('10.')
            ? 2
            : 3;
        candidates.push({ address: iface.address, priority });
      }
    }
  }
  candidates.sort((a, b) => a.priority - b.priority);
  return candidates[0]?.address || '127.0.0.1';
}

// Shared studio state
const state = {
  lang: 'tr', // 'tr' | 'en'
  mode: 'portal', // 'portal' | 'window' | 'visualizer' | 'draw' | 'lightgun'
  windowScene: 0,
  visualizerPreset: 0,
  visualizerBeatStyle: 0,
  portalCity: 'Istanbul',
  portalWeatherOverride: 'live', // 'live' | 'clear' | 'rain' | 'storm' | 'snow'
  portalMediaMode: 'live', // 'live' ($0 web video/skyline) | 'procedural' | 'ai' (Nano Banana)
  showQrCorner: true,
  winterSnow: resolveInitialWinterSnow(),
  wordChallenge: null // { word, drawerId, drawerName, masked }
};

let currentPortalMedia = {
  kind: 'procedural',
  url: '',
  source: 'procedural',
  attribution: '',
  attributionUrl: '',
  city: 'Istanbul',
  condition: 'clear',
  timeBucket: getTimeBucket(),
  cached: false
};

function getEffectivePortalCondition() {
  return state.portalWeatherOverride && state.portalWeatherOverride !== 'live'
    ? state.portalWeatherOverride
    : weatherCache.condition || 'clear';
}

async function refreshPortalMedia() {
  const media = await resolveLivePortalMedia({
    rootDir: __dirname,
    cityQuery: state.portalCity,
    condition: getEffectivePortalCondition(),
    timeBucket: getTimeBucket(),
    weatherProvider: WEATHER_PROVIDER,
    mediaMode: state.portalMediaMode
  });
  currentPortalMedia = media;
  return media;
}

let strokes = []; // Max MAX_STROKES (2500) strokes/stamps in memory
let nextColorIdx = 0;
const clients = new Map(); // ws -> { id, role, name, color, score, x, y, sessionToken }
const sessionVault = new Map(); // sessionToken -> { name, color, score, updatedAt }
let langAutoInitialized = false;

function persistSession(info) {
  if (!info?.sessionToken || info.role !== 'phone') return;
  sessionVault.set(info.sessionToken, {
    name: info.name,
    color: info.color,
    score: info.score,
    updatedAt: Date.now()
  });
  if (sessionVault.size > 200) {
    const oldestKey = sessionVault.keys().next().value;
    if (oldestKey) sessionVault.delete(oldestKey);
  }
}

// Cached live weather
let weatherCache = {
  provider: WEATHER_PROVIDER,
  city: 'İstanbul',
  temp: 18,
  windSpeed: 12,
  weatherCode: 1,
  condition: 'clear', // 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow'
  description: WEATHER_PROVIDER === 'off' ? 'Çevrimdışı Mod' : 'Açık ve Berrak',
  fetchedAt: 0
};

function mapWmoCode(code) {
  if (code === 0 || code === 1) return { condition: 'clear', description: 'Açık Gökyüzü' };
  if (code === 2 || code === 3 || code === 45 || code === 48) {
    return { condition: 'cloudy', description: 'Parçalı Bulutlu' };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { condition: 'rain', description: 'Yağmurlu' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { condition: 'snow', description: 'Kar Yağışlı' };
  }
  if (code >= 95) {
    return { condition: 'storm', description: 'Gök Gürültülü Fırtına' };
  }
  return { condition: 'clear', description: 'Açık' };
}

async function fetchLiveWeather(cityQuery = 'Istanbul') {
  if (WEATHER_PROVIDER === 'off') {
    return {
      provider: 'off',
      query: cityQuery,
      city: cityQuery || 'İstanbul',
      temp: 18,
      windSpeed: 0,
      weatherCode: 0,
      condition: 'clear',
      description: 'Çevrimdışı Mod',
      fetchedAt: Date.now()
    };
  }
  const now = Date.now();
  if (
    now - weatherCache.fetchedAt < 10 * 60 * 1000 &&
    weatherCache.query?.toLowerCase() === cityQuery.toLowerCase()
  ) {
    return weatherCache;
  }
  try {
    let lat = 41.0082;
    let lon = 28.9784;
    let resolvedName = 'İstanbul';

    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery)}&count=1&language=tr&format=json`;
    const geoRes = await fetch(geoUrl, { signal: AbortSignal.timeout(4000) });
    if (geoRes.ok) {
      const geoData = await geoRes.json();
      if (geoData.results && geoData.results.length > 0) {
        lat = geoData.results[0].latitude;
        lon = geoData.results[0].longitude;
        resolvedName = geoData.results[0].name;
      }
    }

    const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto`;
    const wxRes = await fetch(wxUrl, { signal: AbortSignal.timeout(4000) });
    if (wxRes.ok) {
      const wxData = await wxRes.json();
      const cur = wxData.current;
      const mapped = mapWmoCode(cur.weather_code);
      weatherCache = {
        provider: 'open-meteo',
        query: cityQuery,
        city: resolvedName,
        temp: Math.round(cur.temperature_2m),
        windSpeed: Math.round(cur.wind_speed_10m),
        weatherCode: cur.weather_code,
        condition: mapped.condition,
        description: mapped.description,
        fetchedAt: now
      };
    }
  } catch {
    weatherCache.fetchedAt = now - 8 * 60 * 1000;
  }
  return weatherCache;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function parseRequestUrl(req) {
  const rawHost = typeof req.headers.host === 'string' ? req.headers.host.trim() : '';
  const safeHost = /^[a-zA-Z0-9.\-:\[\]]+$/.test(rawHost) ? rawHost : `${getLanIp()}:${activePort}`;
  try {
    return new URL(req.url || '/', `http://${safeHost}`);
  } catch {
    return new URL('/', `http://127.0.0.1:${activePort}`);
  }
}

function validateQrTarget(rawText) {
  if (!rawText) return `http://${getLanIp()}:${activePort}/phone`;
  if (rawText.length > MAX_QR_TEXT_LENGTH) return null;
  try {
    const parsed = new URL(rawText);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = parseRequestUrl(req);

    if (url.pathname === '/favicon.ico') {
      const iconSvg =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#070b14"/><circle cx="32" cy="32" r="18" fill="none" stroke="#00f5d4" stroke-width="5"/><circle cx="32" cy="32" r="7" fill="#38bdf8"/></svg>';
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml',
        'Cache-Control': 'public, max-age=86400'
      });
      res.end(iconSvg);
      return;
    }

    if (url.pathname === '/api/info') {
      const lanIp = getLanIp();
      const phoneUrl = `http://${lanIp}:${activePort}/phone`;
      const wallUrl = `http://${lanIp}:${activePort}/`;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          lanIp,
          port: activePort,
          phoneUrl,
          wallUrl,
          weatherProvider: WEATHER_PROVIDER,
          nanoBanana: getNanoBananaStatus(__dirname),
          portalMedia: currentPortalMedia,
          state: getPublicState()
        })
      );
      return;
    }

    if (url.pathname === '/api/portal-media') {
      const media = await refreshPortalMedia();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ media, nanoBanana: getNanoBananaStatus(__dirname) }));
      return;
    }

    if (url.pathname.startsWith('/api/nano-banana/image/')) {
      const hash = url.pathname.slice('/api/nano-banana/image/'.length);
      const cached = readCachedNanoBananaImage(__dirname, hash);
      if (!cached) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': cached.mimeType,
        'Cache-Control': 'public, max-age=86400'
      });
      fs.createReadStream(cached.filePath).pipe(res);
      return;
    }

    if (url.pathname === '/api/nano-banana/config-key' && req.method === 'POST') {
      const remoteIp = String(req.socket?.remoteAddress || '').replace(/^::ffff:/, '');
      const isLocalOrLan =
        remoteIp === '127.0.0.1' ||
        remoteIp === '::1' ||
        remoteIp.startsWith('192.168.') ||
        remoteIp.startsWith('10.') ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(remoteIp);
      if (!isLocalOrLan) {
        res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, message: 'Yalnızca yerel ağdan yapılandırılabilir.' }));
        return;
      }
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 4096) break;
      }
      let parsed = {};
      try {
        parsed = JSON.parse(body || '{}');
      } catch {}
      const saved = saveLocalGeminiKey(__dirname, parsed.apiKey);
      if (saved.ok) {
        broadcast({ type: 'portal_media', nanoBanana: saved.nanoBanana });
      }
      res.writeHead(saved.ok ? 200 : 400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(saved));
      return;
    }

    if (url.pathname === '/api/nano-banana/generate' && req.method === 'POST') {
      broadcast({ type: 'ai_scene_status', status: 'generating', city: state.portalCity });
      const result = await generateNanoBananaScene({
        rootDir: __dirname,
        cityQuery: state.portalCity,
        condition: getEffectivePortalCondition(),
        timeBucket: getTimeBucket()
      });
      if (result.ok) {
        state.portalMediaMode = 'ai';
        currentPortalMedia = result.media;
        broadcast({ type: 'state', state: getPublicState() });
        broadcast({ type: 'portal_media', media: result.media, nanoBanana: result.nanoBanana });
        broadcast({
          type: 'ai_scene_status',
          status: 'done',
          cached: result.cached,
          nanoBanana: result.nanoBanana
        });
      } else {
        broadcast({
          type: 'ai_scene_status',
          status: 'error',
          code: result.code,
          message: result.message,
          nanoBanana: result.nanoBanana
        });
      }
      const statusCode = result.ok ? 200 : result.code === 'DAILY_LIMIT_REACHED' ? 429 : 400;
      res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(result));
      return;
    }

    if (url.pathname === '/api/qr') {
      const target = validateQrTarget(url.searchParams.get('text'));
      if (!target) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Invalid QR text parameter' }));
        return;
      }
      const svg = await QRCode.toString(target, {
        type: 'svg',
        margin: 1,
        color: { dark: '#FFFFFF', light: '#00000000' }
      });
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml',
        'Cache-Control': 'no-cache'
      });
      res.end(svg);
      return;
    }

    if (url.pathname === '/api/weather') {
      const city = url.searchParams.get('city') || state.portalCity || 'Istanbul';
      const wx = await fetchLiveWeather(city);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(wx));
      return;
    }

    let relPath = url.pathname;
    if (relPath === '/' || relPath === '/wall') relPath = '/wall.html';
    if (relPath === '/phone' || relPath === '/controller') relPath = '/phone.html';

    const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
    const filePath = path.join(PUBLIC_DIR, safePath);

    if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bulunamadı');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Sunucu hatası: ' + err.message);
  }
});

const wss = new WebSocketServer({ server, maxPayload: MAX_WS_PAYLOAD });

function getPlayersSnapshot() {
  const list = [];
  for (const c of clients.values()) {
    if (c.role === 'phone') {
      list.push({
        id: c.id,
        name: c.name,
        color: c.color,
        score: c.score,
        x: c.x,
        y: c.y
      });
    }
  }
  return list;
}

function broadcast(payload, excludeWs = null, targetRole = null) {
  const raw = JSON.stringify(payload);
  for (const [ws, info] of clients.entries()) {
    if (ws === excludeWs || ws.readyState !== 1) continue;
    if (targetRole && info.role !== targetRole) continue;
    ws.send(raw);
  }
}

function maskWord(word) {
  return word
    .split(' ')
    .map((part) => Array.from(part).map(() => '_').join(' '))
    .join('   ');
}

wss.on('connection', (ws) => {
  const id = Math.random().toString(36).slice(2, 9);
  const color = PLAYER_COLORS[nextColorIdx % PLAYER_COLORS.length];
  nextColorIdx += 1;

  const clientInfo = {
    id,
    role: 'phone',
    name: `Oyuncu ${nextColorIdx}`,
    color,
    score: 0,
    x: 0.5,
    y: 0.5
  };
  clients.set(ws, clientInfo);

  ws.on('message', async (buf) => {
    let msg;
    try {
      msg = JSON.parse(buf.toString());
    } catch {
      return;
    }

    switch (msg.type) {
      case 'hello': {
        clientInfo.role = msg.role === 'wall' ? 'wall' : 'phone';
        if (
          !langAutoInitialized &&
          typeof msg.preferredLang === 'string' &&
          VALID_LANGS.has(msg.preferredLang)
        ) {
          state.lang = msg.preferredLang;
          langAutoInitialized = true;
        }
        if (
          clientInfo.role === 'phone' &&
          typeof msg.sessionToken === 'string' &&
          /^[a-zA-Z0-9_-]{8,64}$/.test(msg.sessionToken)
        ) {
          clientInfo.sessionToken = msg.sessionToken;
          const prev = sessionVault.get(msg.sessionToken);
          if (prev) {
            clientInfo.score = prev.score;
            clientInfo.color = prev.color;
            if (!msg.name) clientInfo.name = prev.name;
          } else if (state.lang === 'en' && clientInfo.name.startsWith('Oyuncu ')) {
            clientInfo.name = clientInfo.name.replace('Oyuncu ', 'Player ');
          }
        } else if (state.lang === 'en' && clientInfo.name.startsWith('Oyuncu ')) {
          clientInfo.name = clientInfo.name.replace('Oyuncu ', 'Player ');
        }
        if (msg.name && typeof msg.name === 'string' && msg.name.trim()) {
          clientInfo.name = msg.name.trim().slice(0, 18);
        }
        persistSession(clientInfo);
        ws.send(
          JSON.stringify({
            type: 'welcome',
            self: clientInfo,
            state: getPublicState(),
            nanoBanana: getNanoBananaStatus(__dirname),
            portalMedia: currentPortalMedia,
            players: getPlayersSnapshot(),
            strokes: clientInfo.role === 'wall' ? strokes : []
          })
        );
        broadcast({ type: 'players', players: getPlayersSnapshot() });
        if (
          clientInfo.role === 'wall' &&
          WEATHER_PROVIDER !== 'off' &&
          state.portalMediaMode !== 'procedural' &&
          currentPortalMedia.kind === 'procedural'
        ) {
          refreshPortalMedia()
            .then((media) => {
              broadcast({
                type: 'portal_media',
                media,
                nanoBanana: getNanoBananaStatus(__dirname)
              });
            })
            .catch(() => {});
        }
        break;
      }

      case 'set_name': {
        if (typeof msg.name === 'string' && msg.name.trim()) {
          clientInfo.name = msg.name.trim().slice(0, 18);
          persistSession(clientInfo);
          broadcast({ type: 'players', players: getPlayersSnapshot() });
        }
        break;
      }

      case 'set_mode': {
        const valid = ['portal', 'window', 'visualizer', 'draw', 'lightgun'];
        if (valid.includes(msg.mode)) {
          state.mode = msg.mode;
          broadcast({ type: 'state', state: getPublicState() });
        }
        break;
      }

      case 'update_state': {
        if (typeof msg.lang === 'string' && VALID_LANGS.has(msg.lang)) {
          state.lang = msg.lang;
          langAutoInitialized = true;
        }
        if (typeof msg.windowScene === 'number' && Number.isFinite(msg.windowScene)) {
          const v = Math.trunc(msg.windowScene);
          if (v >= 0 && v < WINDOW_SCENE_COUNT) state.windowScene = v;
        }
        if (typeof msg.visualizerPreset === 'number' && Number.isFinite(msg.visualizerPreset)) {
          const v = Math.trunc(msg.visualizerPreset);
          if (v >= 0 && v < VISUALIZER_PRESET_COUNT) state.visualizerPreset = v;
        }
        if (typeof msg.visualizerBeatStyle === 'number' && Number.isFinite(msg.visualizerBeatStyle)) {
          const v = Math.trunc(msg.visualizerBeatStyle);
          if (v >= 0 && v < VISUALIZER_BEAT_STYLE_COUNT) state.visualizerBeatStyle = v;
        }
        if (typeof msg.showQrCorner === 'boolean') state.showQrCorner = msg.showQrCorner;
        if (typeof msg.winterSnow === 'boolean') state.winterSnow = msg.winterSnow;
        let portalChanged = false;
        if (typeof msg.portalMediaMode === 'string' && VALID_PORTAL_MEDIA_MODES.has(msg.portalMediaMode)) {
          if (state.portalMediaMode !== msg.portalMediaMode) {
            state.portalMediaMode = msg.portalMediaMode;
            portalChanged = true;
          }
        }
        if (typeof msg.portalWeatherOverride === 'string' && VALID_WEATHER_OVERRIDES.has(msg.portalWeatherOverride)) {
          if (state.portalWeatherOverride !== msg.portalWeatherOverride) {
            state.portalWeatherOverride = msg.portalWeatherOverride;
            portalChanged = true;
          }
        }
        if (typeof msg.portalCity === 'string' && msg.portalCity.trim()) {
          const nextCity = msg.portalCity.trim().slice(0, 30);
          state.portalCity = nextCity;
          portalChanged = true;
          // Switch back to $0 live scene automatically when user picks a new city unless explicitly procedural
          if (state.portalMediaMode === 'ai') state.portalMediaMode = 'live';
          const wx = await fetchLiveWeather(state.portalCity);
          broadcast({ type: 'weather', weather: wx }, null, 'wall');
        }
        broadcast({ type: 'state', state: getPublicState() });
        if (portalChanged) {
          const media = await refreshPortalMedia();
          broadcast({
            type: 'portal_media',
            media,
            nanoBanana: getNanoBananaStatus(__dirname)
          });
        }
        break;
      }

      case 'generate_ai_scene': {
        broadcast({ type: 'ai_scene_status', status: 'generating', city: state.portalCity });
        const result = await generateNanoBananaScene({
          rootDir: __dirname,
          cityQuery: state.portalCity,
          condition: getEffectivePortalCondition(),
          timeBucket: getTimeBucket()
        });
        if (result.ok) {
          state.portalMediaMode = 'ai';
          currentPortalMedia = result.media;
          broadcast({ type: 'state', state: getPublicState() });
          broadcast({ type: 'portal_media', media: result.media, nanoBanana: result.nanoBanana });
          broadcast({
            type: 'ai_scene_status',
            status: 'done',
            cached: result.cached,
            nanoBanana: result.nanoBanana
          });
        } else {
          ws.send(
            JSON.stringify({
              type: 'ai_scene_status',
              status: 'error',
              code: result.code,
              message: result.message,
              nanoBanana: result.nanoBanana
            })
          );
          broadcast(
            {
              type: 'ai_scene_status',
              status: 'error',
              code: result.code,
              message: result.message,
              nanoBanana: result.nanoBanana
            },
            null,
            'wall'
          );
        }
        break;
      }

      case 'wall_action': {
        broadcast({ type: 'wall_action', action: msg.action, value: msg.value }, null, 'wall');
        break;
      }

      case 'set_winter_snow': {
        const nextSnow =
          typeof msg.enabled === 'boolean'
            ? msg.enabled
            : typeof msg.winterSnow === 'boolean'
              ? msg.winterSnow
              : null;
        if (nextSnow !== null) {
          state.winterSnow = nextSnow;
          broadcast({ type: 'state', state: getPublicState() });
        }
        break;
      }

      case 'draw_segment': {
        const seg = {
          strokeId: String(msg.strokeId || id),
          playerId: clientInfo.id,
          playerName: clientInfo.name,
          x0: Number(msg.x0) || 0,
          y0: Number(msg.y0) || 0,
          x1: Number(msg.x1) || 0,
          y1: Number(msg.y1) || 0,
          color: typeof msg.color === 'string' ? msg.color : clientInfo.color,
          size: Math.min(48, Math.max(2, Number(msg.size) || 6)),
          neon: Boolean(msg.neon)
        };
        clientInfo.x = seg.x1;
        clientInfo.y = seg.y1;
        strokes.push(seg);
        if (strokes.length > MAX_STROKES) strokes = strokes.slice(-TRIM_STROKES);
        broadcast({ type: 'draw_segment', seg }, ws, 'wall');
        break;
      }

      case 'draw_stamp': {
        const stamp = {
          strokeId: `stamp_${Date.now()}_${id}`,
          playerId: clientInfo.id,
          emoji: String(msg.emoji || '✨').slice(0, 4),
          x: Math.min(1, Math.max(0, Number(msg.x) || 0.5)),
          y: Math.min(1, Math.max(0, Number(msg.y) || 0.5)),
          size: Math.min(120, Math.max(28, Number(msg.size) || 64))
        };
        strokes.push(stamp);
        if (strokes.length > MAX_STROKES) strokes = strokes.slice(-TRIM_STROKES);
        broadcast({ type: 'draw_stamp', stamp }, null, 'wall');
        break;
      }

      case 'draw_undo': {
        // Remove last strokeId belonging to this player
        let targetStrokeId = null;
        for (let i = strokes.length - 1; i >= 0; i--) {
          if (strokes[i].playerId === clientInfo.id) {
            targetStrokeId = strokes[i].strokeId;
            break;
          }
        }
        if (targetStrokeId) {
          strokes = strokes.filter((s) => s.strokeId !== targetStrokeId);
          broadcast({ type: 'draw_rebuild', strokes }, null, 'wall');
        }
        break;
      }

      case 'draw_clear': {
        strokes = [];
        state.wordChallenge = null;
        broadcast({ type: 'draw_clear' });
        broadcast({ type: 'state', state: getPublicState() });
        break;
      }

      case 'new_word': {
        const pool = WORDS_BY_LANG[state.lang] || WORDS_BY_LANG.tr;
        const word = pool[Math.floor(Math.random() * pool.length)];
        state.wordChallenge = {
          word,
          drawerId: clientInfo.id,
          drawerName: clientInfo.name,
          masked: maskWord(word)
        };
        ws.send(JSON.stringify({ type: 'secret_word', word }));
        broadcast({ type: 'state', state: getPublicState() });
        break;
      }

      case 'guess_word': {
        if (!state.wordChallenge || typeof msg.guess !== 'string') break;
        if (clientInfo.id === state.wordChallenge.drawerId) break;
        const locale = state.lang === 'en' ? 'en-US' : 'tr-TR';
        const cleanGuess = msg.guess.trim().toLocaleLowerCase(locale);
        const cleanTarget = state.wordChallenge.word.toLocaleLowerCase(locale);
        if (cleanGuess === cleanTarget) {
          clientInfo.score += 100;
          persistSession(clientInfo);
          const solvedWord = state.wordChallenge.word;
          state.wordChallenge = null;
          broadcast({
            type: 'word_solved',
            winnerName: clientInfo.name,
            winnerColor: clientInfo.color,
            word: solvedWord
          });
          broadcast({ type: 'players', players: getPlayersSnapshot() });
          broadcast({ type: 'state', state: getPublicState() });
        } else {
          broadcast(
            {
              type: 'guess_bubble',
              playerName: clientInfo.name,
              color: clientInfo.color,
              guess: msg.guess.trim().slice(0, 28)
            },
            null,
            'wall'
          );
        }
        break;
      }

      case 'aim': {
        clientInfo.x = Math.min(1, Math.max(0, Number(msg.x) || 0.5));
        clientInfo.y = Math.min(1, Math.max(0, Number(msg.y) || 0.5));
        broadcast(
          {
            type: 'aim',
            id: clientInfo.id,
            name: clientInfo.name,
            color: clientInfo.color,
            x: clientInfo.x,
            y: clientInfo.y
          },
          ws,
          'wall'
        );
        break;
      }

      case 'shoot': {
        const sx = Math.min(1, Math.max(0, Number(msg.x ?? clientInfo.x)));
        const sy = Math.min(1, Math.max(0, Number(msg.y ?? clientInfo.y)));
        broadcast(
          {
            type: 'shoot',
            id: clientInfo.id,
            name: clientInfo.name,
            color: clientInfo.color,
            x: sx,
            y: sy
          },
          null,
          'wall'
        );
        break;
      }

      case 'hit_confirm': {
        // Sent by wall when a player's shot hits a target
        if (clientInfo.role !== 'wall') break;
        for (const [pWs, pInfo] of clients.entries()) {
          if (pInfo.id === msg.playerId) {
            pInfo.score += Number(msg.points) || 10;
            persistSession(pInfo);
            if (pWs.readyState === 1) {
              pWs.send(JSON.stringify({ type: 'shot_hit', points: msg.points, combo: msg.combo }));
            }
            break;
          }
        }
        broadcast({ type: 'players', players: getPlayersSnapshot() });
        break;
      }

      case 'reset_scores': {
        for (const pInfo of clients.values()) {
          pInfo.score = 0;
          persistSession(pInfo);
        }
        for (const saved of sessionVault.values()) {
          saved.score = 0;
        }
        broadcast({ type: 'players', players: getPlayersSnapshot() });
        broadcast({ type: 'wall_action', action: 'reset_game' }, null, 'wall');
        break;
      }

      case 'audio_fft': {
        broadcast(
          {
            type: 'audio_fft',
            bass: Number(msg.bass) || 0,
            mid: Number(msg.mid) || 0,
            treble: Number(msg.treble) || 0,
            bins: Array.isArray(msg.bins) ? msg.bins.slice(0, 32) : []
          },
          ws,
          'wall'
        );
        break;
      }
    }
  });

  ws.on('error', () => {
    // Prevent unhandled socket errors (e.g. maxPayload exceeded) from crashing the server
  });

  ws.on('close', () => {
    clients.delete(ws);
    if (state.wordChallenge?.drawerId === id) {
      state.wordChallenge = null;
      broadcast({ type: 'state', state: getPublicState() });
    }
    broadcast({ type: 'players', players: getPlayersSnapshot() });
  });
});

function getPublicState() {
  return {
    ...state,
    wordChallenge: state.wordChallenge
      ? {
          drawerId: state.wordChallenge.drawerId,
          drawerName: state.wordChallenge.drawerName,
          masked: state.wordChallenge.masked
        }
      : null
  };
}

let portRetries = 0;

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE' && portRetries < MAX_PORT_RETRIES) {
    portRetries += 1;
    activePort += 1;
    console.warn(`Port ${activePort - 1} kullanımda, ${activePort} deneniyor...`);
    server.listen({ port: activePort, host: '0.0.0.0', exclusive: true });
    return;
  }
  console.error('Sunucu başlatılamadı:', err);
  process.exit(1);
});

server.on('listening', () => {
  const lanIp = getLanIp();
  console.log('====================================================');
  console.log(' PROJEKTOR YASAYAN DUVAR STUDYOSU AKTIF!');
  console.log(` Duvar Ekrani (Projektor) : http://${lanIp}:${activePort}/`);
  console.log(` Telefon Kumanda & Oyun   : http://${lanIp}:${activePort}/phone`);
  console.log('====================================================');
});

server.listen({ port: activePort, host: '0.0.0.0', exclusive: true });
