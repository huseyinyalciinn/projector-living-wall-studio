import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const USER_AGENT =
  'ProjectorLivingWallStudio/1.1 (https://github.com/huseyinyalciinn/projector-living-wall-studio; MIT Open Source)';

const EXCLUDED_MEDIA_RE =
  /(\.svg($|\?)|locator|coat[_ ]of[_ ]arms|coatofarms|\bflag\b|\bseal\b|\blemblem\b|\blogo\b|\barms\b|\bmap\b|harita|bayrak|districts?|provinces?|belediye|portrait|people|person|crowd|\bmen\b|\bwomen\b|\bman\b|\bwoman\b|\bboy\b|\bgirl\b|children|selfie|family|wedding|politician|president|mayor|soldier|military|police|protest|rally|football|stadium|player|food|meal|dish|kebab|bus|truck|taxi|aircraft|airport|classroom|hospital|office|interior|statue|bust|grave|tomb|cemetery|document|signature|stamp|coin|banknote|chart|diagram|graph|table|statistic|census|icon|symbol|speech|interview|conference|lecture)/i;

const SCENIC_BONUS_RE =
  /(skyline|panorama|panoramic|view|vista|landscape|bosphorus|boğaz|bridge|night|sunset|sunrise|twilight|aerial|cityscape|harbor|bay|coast|mountain|lake|river|tower|mosque|cathedral|castle|old[_ ]town|downtown|street|rain|snow|winter|storm)/i;

const CONDITION_KEYWORDS = {
  clear: 'clear sky skyline',
  cloudy: 'cloudy skyline',
  rain: 'rain street lights',
  storm: 'thunderstorm lightning sky',
  snow: 'snow winter landscape'
};

const TIME_KEYWORDS = {
  day: 'daylight',
  sunset: 'sunset golden hour',
  night: 'night city lights'
};

const liveMediaCache = new Map(); // key -> { expiresAt, media }
const LIVE_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
let aiGenerationInFlight = null;

export function loadDotEnv(rootDir) {
  const envPath = path.join(rootDir, '.env');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

export function getTimeBucket(date = new Date()) {
  const hour = date.getHours() + date.getMinutes() / 60;
  if (hour < 6.2 || hour >= 19.5) return 'night';
  if ((hour >= 17 && hour < 19.5) || (hour >= 6.2 && hour < 8)) return 'sunset';
  return 'day';
}

function normalizeAscii(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function isPlausibleApiKey(val) {
  const s = String(val || '').trim();
  if (s.length < 24 || s.length > 160) return false;
  if (/\s/.test(s)) return false;
  if (/^(no|none|null|undefined|false|off|your[_-]|placeholder|replace[_-])/i.test(s)) return false;
  return true;
}

function getGeminiApiKey() {
  const g1 = String(process.env.GEMINI_API_KEY || '').trim();
  if (isPlausibleApiKey(g1)) return g1;
  const g2 = String(process.env.GOOGLE_API_KEY || '').trim();
  if (isPlausibleApiKey(g2)) return g2;
  return '';
}

export function saveLocalGeminiKey(rootDir, rawKey) {
  const clean = String(rawKey || '').trim();
  if (!isPlausibleApiKey(clean)) {
    return {
      ok: false,
      message: 'Geçersiz API anahtarı formatı (en az 24 karakter, boşluksuz bir Google AI Studio anahtarı girin).'
    };
  }
  process.env.GEMINI_API_KEY = clean;
  const envPath = path.join(rootDir, '.env');
  let lines = [];
  if (fs.existsSync(envPath)) {
    lines = fs
      .readFileSync(envPath, 'utf8')
      .split(/\r?\n/)
      .filter((l) => !/^\s*GEMINI_API_KEY\s*=/.test(l));
  }
  lines.push(`GEMINI_API_KEY=${clean}`);
  fs.writeFileSync(envPath, lines.filter((l, i, a) => l || i < a.length - 1).join('\n') + '\n', 'utf8');
  return { ok: true, nanoBanana: getNanoBananaStatus(rootDir) };
}

function getGeminiImageModel() {
  return String(process.env.GEMINI_IMAGE_MODEL || 'gemini-nano-banana-2.1').trim();
}

function getDailyLimit() {
  const n = Number(process.env.NANO_BANANA_DAILY_LIMIT ?? 10);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 10;
}

function getCacheDir(rootDir) {
  return path.join(rootDir, 'cache', 'nano-banana');
}

function getTodayIso() {
  return new Date().toISOString().slice(0, 10);
}

function readDailyUsage(rootDir) {
  const usagePath = path.join(getCacheDir(rootDir), 'usage.json');
  const today = getTodayIso();
  if (!fs.existsSync(usagePath)) return { date: today, count: 0 };
  try {
    const parsed = JSON.parse(fs.readFileSync(usagePath, 'utf8'));
    if (parsed && parsed.date === today && typeof parsed.count === 'number') {
      return { date: today, count: parsed.count };
    }
  } catch {
    // ignore corrupt usage file
  }
  return { date: today, count: 0 };
}

function incrementDailyUsage(rootDir) {
  const dir = getCacheDir(rootDir);
  fs.mkdirSync(dir, { recursive: true });
  const usage = readDailyUsage(rootDir);
  const next = { date: getTodayIso(), count: usage.count + 1 };
  fs.writeFileSync(path.join(dir, 'usage.json'), JSON.stringify(next, null, 2), 'utf8');
  return next;
}

export function getNanoBananaStatus(rootDir) {
  const usage = readDailyUsage(rootDir);
  const dailyLimit = getDailyLimit();
  return {
    available: Boolean(getGeminiApiKey()),
    model: getGeminiImageModel(),
    dailyUsed: usage.count,
    dailyLimit,
    dailyRemaining: Math.max(0, dailyLimit - usage.count)
  };
}

function computeSceneHash(model, cityQuery, condition, timeBucket) {
  const key = `nb-v1|${model}|${normalizeAscii(cityQuery)}|${condition}|${timeBucket}`;
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 24);
}

export function readCachedNanoBananaImage(rootDir, hash) {
  if (!/^[a-f0-9]{24}$/.test(String(hash || ''))) return null;
  const dir = getCacheDir(rootDir);
  const metaPath = path.join(dir, `${hash}.meta.json`);
  if (!fs.existsSync(metaPath)) return null;
  try {
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    const filePath = path.join(dir, meta.fileName || '');
    if (!filePath.startsWith(dir) || !fs.existsSync(filePath)) return null;
    return { filePath, mimeType: meta.mimeType || 'image/jpeg', meta };
  } catch {
    return null;
  }
}

async function searchPexelsVideo(cityQuery, condition, timeBucket) {
  const pexelsKey = String(process.env.PEXELS_API_KEY || '').trim();
  if (!pexelsKey) return null;

  const cityClean = normalizeAscii(cityQuery) || 'city';
  const condKw = CONDITION_KEYWORDS[condition] || 'skyline';
  const timeKw = TIME_KEYWORDS[timeBucket] || '';
  const queries = [
    `${cityClean} ${condKw} ${timeKw}`.trim(),
    `${cityClean} skyline ${timeKw}`.trim(),
    `${condKw} ${timeKw} city landscape`.trim()
  ];

  for (const q of queries) {
    try {
      const apiUrl = `https://api.pexels.com/videos/search?query=${encodeURIComponent(q)}&orientation=landscape&per_page=6`;
      const res = await fetch(apiUrl, {
        headers: { Authorization: pexelsKey, 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(4500)
      });
      if (!res.ok) continue;
      const data = await res.json();
      const videos = Array.isArray(data?.videos) ? data.videos : [];
      for (const vid of videos) {
        if (!Array.isArray(vid.video_files)) continue;
        const mp4s = vid.video_files
          .filter(
            (f) =>
              f.file_type === 'video/mp4' &&
              f.width >= 1280 &&
              f.width <= 1920 &&
              f.width > f.height &&
              f.link
          )
          .sort((a, b) => Math.abs(1920 - a.width) - Math.abs(1920 - b.width));
        if (mp4s.length > 0) {
          const author = vid.user?.name ? stripHtml(vid.user.name).slice(0, 32) : 'Pexels';
          return {
            kind: 'video',
            url: mp4s[0].link,
            source: 'pexels',
            attribution: `Canlı Video: ${author} (Pexels)`,
            attributionUrl: vid.url || 'https://www.pexels.com'
          };
        }
      }
    } catch {
      // try next query
    }
  }
  return null;
}

async function searchWikimediaVideo(cityQuery) {
  const cityToken = normalizeAscii(cityQuery).split(' ')[0];
  if (!cityToken || cityToken.length < 2) return null;

  const queries = [
    `${cityQuery} timelapse filetype:video`,
    `${cityQuery} filetype:video`
  ];

  for (const searchQ of queries) {
    const apiUrl =
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
      `&gsrsearch=${encodeURIComponent(searchQ)}&gsrnamespace=6&gsrlimit=12` +
      `&prop=imageinfo&iiprop=url|size|mime|extmetadata&format=json`;

    try {
      const res = await fetch(apiUrl, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(4500)
      });
      if (!res.ok) continue;
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {});
      const candidates = [];

      for (const p of pages) {
        const title = String(p.title || '');
        const normTitle = normalizeAscii(title);
        if (!normTitle.includes(cityToken)) continue;
        if (EXCLUDED_MEDIA_RE.test(title)) continue;

        const ii = p.imageinfo?.[0];
        if (!ii || !ii.url) continue;
        if (ii.mime !== 'video/webm' && ii.mime !== 'video/mp4') continue;
        const w = Number(ii.width) || 0;
        const h = Number(ii.height) || 1;
        const bytes = Number(ii.size) || 0;
        if (w < 1280 || w / h < 1.3) continue;
        if (bytes < 150_000 || bytes > 26 * 1024 * 1024) continue;

        let score = w >= 1920 ? 22 : 12;
        if (SCENIC_BONUS_RE.test(title)) score += 18;
        if (/timelapse|aerial|drone|skyline|panorama|bosphorus|shibuya|harbor|night|rain|snow/i.test(title)) {
          score += 20;
        }
        candidates.push({ score, ii, title });
      }

      candidates.sort((a, b) => b.score - a.score);
      if (candidates.length > 0) {
        const best = candidates[0].ii;
        const artist = stripHtml(best.extmetadata?.Artist?.value || 'Wikimedia Commons').slice(0, 34);
        const license = stripHtml(best.extmetadata?.LicenseShortName?.value || 'CC').slice(0, 18);
        return {
          kind: 'video',
          url: best.url,
          source: 'wikimedia-video',
          attribution: `Gerçek Video: ${artist} (${license})`,
          attributionUrl: best.descriptionurl || 'https://commons.wikimedia.org'
        };
      }
    } catch {
      // try next video query
    }
  }
  return null;
}

async function searchWikimediaPhoto(cityQuery, condition, timeBucket) {
  const cityToken = normalizeAscii(cityQuery).split(' ')[0];
  const queries = [
    `${cityQuery} skyline filetype:bitmap`,
    `${cityQuery} panorama filetype:bitmap`,
    `${cityQuery} landscape filetype:bitmap`,
    `${cityQuery} filetype:bitmap`
  ];

  for (const q of queries) {
    const apiUrl =
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
      `&gsrsearch=${encodeURIComponent(q)}&gsrnamespace=6&gsrlimit=12` +
      `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1920&format=json`;

    try {
      const res = await fetch(apiUrl, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(4500)
      });
      if (!res.ok) continue;
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {});
      const candidates = [];

      for (const p of pages) {
        const title = String(p.title || '');
        const normTitle = normalizeAscii(title);
        if (cityToken && cityToken.length >= 3 && !normTitle.includes(cityToken)) {
          const desc = normalizeAscii(
            stripHtml(p.imageinfo?.[0]?.extmetadata?.ImageDescription?.value || '')
          );
          if (!desc.includes(cityToken)) continue;
        }
        if (EXCLUDED_MEDIA_RE.test(title)) continue;

        const ii = p.imageinfo?.[0];
        if (!ii) continue;
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(ii.mime)) continue;
        const w = Number(ii.width) || 0;
        const h = Number(ii.height) || 1;
        const ratio = w / h;
        if (w < 960 || ratio < 1.25 || ratio > 3.6) continue;

        const imgUrl = ii.thumburl || ii.url;
        if (!imgUrl || EXCLUDED_MEDIA_RE.test(imgUrl)) continue;

        let score = Math.min(20, Math.round(w / 150));
        if (ratio >= 1.5 && ratio <= 2.2) score += 14; // ideal 16:9 projector framing
        if (SCENIC_BONUS_RE.test(title)) score += 18;
        if (timeBucket === 'night' && /night|evening|blue_hour/i.test(title)) score += 16;
        if (timeBucket === 'sunset' && /sunset|dusk|sunrise|golden/i.test(title)) score += 16;
        if (condition === 'snow' && /snow|winter/i.test(title)) score += 16;
        if ((condition === 'rain' || condition === 'storm') && /rain|storm|cloud/i.test(title)) score += 14;

        candidates.push({ score, ii, imgUrl });
      }

      candidates.sort((a, b) => b.score - a.score);
      if (candidates.length > 0) {
        const best = candidates[0];
        const artist = stripHtml(best.ii.extmetadata?.Artist?.value || 'Wikimedia Commons').slice(0, 34);
        const license = stripHtml(best.ii.extmetadata?.LicenseShortName?.value || 'CC').slice(0, 18);
        return {
          kind: 'image',
          url: best.imgUrl,
          source: 'wikimedia-photo',
          attribution: `Gerçek Manzara: ${artist} (${license})`,
          attributionUrl: best.ii.descriptionurl || 'https://commons.wikimedia.org'
        };
      }
    } catch {
      // try next query
    }
  }

  // Final $0 fallback: Wikipedia Page Summary (TR then EN)
  for (const lang of ['tr', 'en']) {
    try {
      const sumUrl = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cityQuery)}`;
      const res = await fetch(sumUrl, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(3500)
      });
      if (!res.ok) continue;
      const data = await res.json();
      const orig = data?.originalimage;
      if (
        orig?.source &&
        !EXCLUDED_MEDIA_RE.test(orig.source) &&
        Number(orig.width) >= 800 &&
        Number(orig.width) / Math.max(1, Number(orig.height)) >= 1.2
      ) {
        return {
          kind: 'image',
          url: orig.source,
          source: 'wikipedia-photo',
          attribution: `Gerçek Manzara: Wikipedia (${lang.toUpperCase()} CC BY-SA)`,
          attributionUrl: data?.content_urls?.desktop?.page || 'https://www.wikipedia.org'
        };
      }
    } catch {
      // ignore
    }
  }

  return null;
}

export async function resolveLivePortalMedia({
  rootDir,
  cityQuery = 'Istanbul',
  condition = 'clear',
  timeBucket = getTimeBucket(),
  weatherProvider = 'open-meteo',
  mediaMode = 'live'
}) {
  const cleanCity = String(cityQuery || 'Istanbul').trim().slice(0, 40) || 'Istanbul';

  if (weatherProvider === 'off' || mediaMode === 'procedural') {
    return {
      kind: 'procedural',
      url: '',
      source: 'procedural',
      attribution: '',
      attributionUrl: '',
      city: cleanCity,
      condition,
      timeBucket,
      cached: false
    };
  }

  // If in 'ai' mode, check disk cache first ($0) before falling back to live media
  if (mediaMode === 'ai') {
    const hash = computeSceneHash(getGeminiImageModel(), cleanCity, condition, timeBucket);
    const cached = readCachedNanoBananaImage(rootDir, hash);
    if (cached) {
      return {
        kind: 'image',
        url: `/api/nano-banana/image/${hash}`,
        source: 'nano-banana',
        attribution: `🍌 Nano Banana AI • ${cleanCity} (Önbellek • 0 TL)`,
        attributionUrl: '',
        city: cleanCity,
        condition,
        timeBucket,
        cached: true
      };
    }
  }

  const cacheKey = `${normalizeAscii(cleanCity)}|${condition}|${timeBucket}|${Boolean(process.env.PEXELS_API_KEY)}`;
  const hit = liveMediaCache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) {
    return { ...hit.media, cached: true };
  }

  const found =
    (await searchPexelsVideo(cleanCity, condition, timeBucket)) ||
    (await searchWikimediaVideo(cleanCity)) ||
    (await searchWikimediaPhoto(cleanCity, condition, timeBucket));

  const resolved = found
    ? {
        ...found,
        city: cleanCity,
        condition,
        timeBucket,
        cached: false
      }
    : {
        kind: 'procedural',
        url: '',
        source: 'procedural',
        attribution: '',
        attributionUrl: '',
        city: cleanCity,
        condition,
        timeBucket,
        cached: false
      };

  if (resolved.kind !== 'procedural') {
    liveMediaCache.set(cacheKey, {
      expiresAt: Date.now() + LIVE_CACHE_TTL_MS,
      media: resolved
    });
  }
  return resolved;
}

function extractImageFromInteraction(data) {
  if (data?.output_image?.data) {
    return {
      base64: data.output_image.data,
      mimeType: data.output_image.mime_type || 'image/jpeg'
    };
  }
  const steps = Array.isArray(data?.steps) ? data.steps : [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    const content = Array.isArray(step?.content) ? step.content : [];
    for (const part of content) {
      if (part?.type === 'image' && part?.data) {
        return {
          base64: part.data,
          mimeType: part.mime_type || 'image/jpeg'
        };
      }
    }
  }
  return null;
}

export async function generateNanoBananaScene({
  rootDir,
  cityQuery = 'Istanbul',
  condition = 'clear',
  timeBucket = getTimeBucket()
}) {
  const cleanCity = String(cityQuery || 'Istanbul').trim().slice(0, 40) || 'Istanbul';
  const model = getGeminiImageModel();
  const hash = computeSceneHash(model, cleanCity, condition, timeBucket);

  // 1. Check SHA-256 disk cache FIRST ($0 cost, works even if daily limit reached!)
  const cached = readCachedNanoBananaImage(rootDir, hash);
  if (cached) {
    return {
      ok: true,
      cached: true,
      media: {
        kind: 'image',
        url: `/api/nano-banana/image/${hash}`,
        source: 'nano-banana',
        attribution: `🍌 Nano Banana AI • ${cleanCity} (Önbellek • 0 TL)`,
        attributionUrl: '',
        city: cleanCity,
        condition,
        timeBucket,
        cached: true
      },
      nanoBanana: getNanoBananaStatus(rootDir)
    };
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return {
      ok: false,
      code: 'NO_API_KEY',
      message:
        'Nano Banana AI üretimi için proje klasöründeki .env dosyasına GEMINI_API_KEY=... ekleyin. Şu an ücretsiz ($0) Canlı Gerçek Manzara / Video modu aktif!',
      nanoBanana: getNanoBananaStatus(rootDir)
    };
  }

  const statusBefore = getNanoBananaStatus(rootDir);
  if (statusBefore.dailyRemaining <= 0) {
    return {
      ok: false,
      code: 'DAILY_LIMIT_REACHED',
      message: `FinOps Kalkanı: Günlük Nano Banana üretim limitine (${statusBefore.dailyLimit}/${statusBefore.dailyLimit}) ulaşıldı. Önbellekteki AI sahneler ve ücretsiz gerçek manzara modu sınırsız çalışmaya devam ediyor.`,
      nanoBanana: statusBefore
    };
  }

  if (aiGenerationInFlight) {
    return aiGenerationInFlight;
  }

  aiGenerationInFlight = (async () => {
    try {
      const timeDescriptions = {
        day: 'crisp natural daylight with atmospheric depth',
        sunset: 'dramatic golden hour sunset with warm amber and violet horizon glow',
        night: 'cinematic night with glowing city lights, reflections, and deep midnight sky'
      };
      const weatherDescriptions = {
        clear: 'crystal-clear sky and vivid natural visibility',
        cloudy: 'dramatic layered clouds drifting across the sky',
        rain: 'active rain shower, glistening wet reflections, moody rain atmosphere',
        storm: 'dramatic dark storm clouds, distant lightning glow on the horizon, moody rain',
        snow: 'gentle snowfall, snow-dusted rooftops and landscape, serene winter atmosphere'
      };

      const prompt =
        `Ultra-photorealistic 16:9 widescreen architectural landscape photograph looking out over the real-world iconic skyline, landmarks, and natural geography of ${cleanCity} ` +
        `during ${timeDescriptions[timeBucket] || timeDescriptions.day}, featuring ${weatherDescriptions[condition] || weatherDescriptions.clear}. ` +
        `Shot on a full-frame cinema camera, natural colors, authentic geography, completely clean frame with zero text, zero watermarks, zero window frames, and zero UI overlays.`;

      const endpoint = 'https://generativelanguage.googleapis.com/v1beta/interactions';
      const headers = {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
        'Api-Revision': '2026-05-20'
      };

      let res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          input: [{ type: 'text', text: prompt }],
          response_modalities: ['image'],
          response_format: {
            type: 'image',
            aspect_ratio: '16:9'
          },
          store: false
        }),
        signal: AbortSignal.timeout(90_000)
      });

      // Fallback if strict v1beta revision expects image_options or bare input without response_format
      if (res.status === 400) {
        res = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model,
            input: [{ type: 'text', text: prompt }],
            store: false
          }),
          signal: AbortSignal.timeout(90_000)
        });
      }

      if (!res.ok) {
        const rawErr = (await res.text()).slice(0, 240);
        const safeErr = apiKey.length >= 12 ? rawErr.split(apiKey).join('[REDACTED]') : rawErr;
        return {
          ok: false,
          code: `HTTP_${res.status}`,
          message:
            res.status === 400 || res.status === 403
              ? 'Google AI Studio API anahtarı geçersiz veya yetkisiz. Lütfen geçerli bir GEMINI_API_KEY girin.'
              : `Nano Banana API yanıt hatası (${res.status}). Ücretsiz gerçek manzara modu devam ediyor.`,
          detail: safeErr,
          nanoBanana: getNanoBananaStatus(rootDir)
        };
      }

      const data = await res.json();
      const extracted = extractImageFromInteraction(data);
      if (!extracted?.base64) {
        return {
          ok: false,
          code: 'EMPTY_IMAGE',
          message: 'Nano Banana yanıtında görsel verisi dönmedi.',
          nanoBanana: getNanoBananaStatus(rootDir)
        };
      }

      const ext = extracted.mimeType.includes('png') ? 'png' : 'jpg';
      const fileName = `${hash}.${ext}`;
      const dir = getCacheDir(rootDir);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, fileName), Buffer.from(extracted.base64, 'base64'));
      fs.writeFileSync(
        path.join(dir, `${hash}.meta.json`),
        JSON.stringify(
          {
            hash,
            fileName,
            mimeType: extracted.mimeType,
            model,
            city: cleanCity,
            condition,
            timeBucket,
            createdAt: new Date().toISOString()
          },
          null,
          2
        ),
        'utf8'
      );

      incrementDailyUsage(rootDir);
      const statusAfter = getNanoBananaStatus(rootDir);

      return {
        ok: true,
        cached: false,
        media: {
          kind: 'image',
          url: `/api/nano-banana/image/${hash}`,
          source: 'nano-banana',
          attribution: `🍌 Nano Banana AI • ${cleanCity} (${statusAfter.dailyUsed}/${statusAfter.dailyLimit})`,
          attributionUrl: '',
          city: cleanCity,
          condition,
          timeBucket,
          cached: false
        },
        nanoBanana: statusAfter
      };
    } catch (err) {
      return {
        ok: false,
        code: 'NETWORK_ERROR',
        message: 'Nano Banana bağlantısı zaman aşımına uğradı veya ağ hatası oluştu.',
        detail: String(err?.message || err).slice(0, 160),
        nanoBanana: getNanoBananaStatus(rootDir)
      };
    } finally {
      aiGenerationInFlight = null;
    }
  })();

  return aiGenerationInFlight;
}
