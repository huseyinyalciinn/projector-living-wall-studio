// Self-contained test suite: spawns server.mjs on an ephemeral test port,
// runs 21 HTTP/WebSocket/security/FinOps/winter-atmosphere scenarios, and stops the server cleanly.
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { WebSocket } from 'ws';

const BASE_PORT = Number(process.env.TEST_PORT || 3480);

function startServer(port, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['server.mjs'], {
      env: {
        ...process.env,
        PORT: String(port),
        WEATHER_PROVIDER: 'off',
        WINTER_SNOW_DEFAULT: 'off',
        GEMINI_API_KEY: '',
        GOOGLE_API_KEY: '',
        PEXELS_API_KEY: '',
        ...extraEnv
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill();
        reject(new Error(`Server startup timeout on port ${port}\n${stdout}\n${stderr}`));
      }
    }, 18000);

    child.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      stdout += text;
      const match = stdout.match(/http:\/\/[^:]+:(\d+)\//);
      if (match && !settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ child, port: Number(match[1]) });
      }
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('exit', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Server exited early with code ${code}\n${stdout}\n${stderr}`));
      }
    });
  });
}

function stopServer(child) {
  return new Promise((resolve) => {
    if (!child || child.killed) return resolve();
    child.once('exit', () => resolve());
    child.kill();
    setTimeout(resolve, 1000);
  });
}

function connectWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue = [];
    const waiters = [];

    ws.on('message', (buf) => {
      const msg = JSON.parse(buf.toString());
      const idx = waiters.findIndex((w) => w.pred(msg));
      if (idx !== -1) {
        const [w] = waiters.splice(idx, 1);
        clearTimeout(w.timer);
        w.resolve(msg);
      } else {
        queue.push(msg);
      }
    });

    ws.waitFor = (pred, timeoutMs = 2500) => {
      const idx = queue.findIndex(pred);
      if (idx !== -1) return Promise.resolve(queue.splice(idx, 1)[0]);
      return new Promise((res, rej) => {
        const timer = setTimeout(() => {
          const wIdx = waiters.indexOf(entry);
          if (wIdx !== -1) waiters.splice(wIdx, 1);
          rej(new Error('Timed out waiting for WebSocket message'));
        }, timeoutMs);
        const entry = { pred, resolve: res, timer };
        waiters.push(entry);
      });
    };

    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

function rawHttpGet(port, path, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path, method: 'GET', headers }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

const results = [];
async function runCase(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`PASS: ${name}`);
  } catch (err) {
    results.push({ name, ok: false, err });
    console.error(`FAIL: ${name} -> ${err.message}`);
  }
}

let primary;
let fallbackSrv;
const sockets = [];

try {
  primary = await startServer(BASE_PORT);
  const httpBase = `http://127.0.0.1:${primary.port}`;
  const wsUrl = `ws://127.0.0.1:${primary.port}`;

  await runCase('1. GET /api/info returns port and WEATHER_PROVIDER=off', async () => {
    const res = await fetch(`${httpBase}/api/info`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.port, primary.port);
    assert.equal(data.weatherProvider, 'off');
  });

  await runCase('2. GET /api/weather respects WEATHER_PROVIDER=off', async () => {
    const res = await fetch(`${httpBase}/api/weather?city=Ankara`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.provider, 'off');
  });

  await runCase('3. GET /api/qr returns SVG for valid HTTP URL', async () => {
    const res = await fetch(`${httpBase}/api/qr?text=${encodeURIComponent(`${httpBase}/phone`)}`);
    assert.equal(res.status, 200);
    const svg = await res.text();
    assert.ok(svg.includes('<svg'));
  });

  await runCase('4. GET /api/qr rejects javascript: protocol and oversized text', async () => {
    const badProto = await fetch(`${httpBase}/api/qr?text=${encodeURIComponent('javascript:alert(1)')}`);
    assert.equal(badProto.status, 400);
    const tooLong = await fetch(`${httpBase}/api/qr?text=${encodeURIComponent('http://example.com/' + 'a'.repeat(300))}`);
    assert.equal(tooLong.status, 400);
  });

  await runCase('5. Malformed Host header does not trigger HTTP 500', async () => {
    const res = await rawHttpGet(primary.port, '/api/info', { Host: 'bad host :///invalid' });
    assert.equal(res.status, 200);
  });

  const wall = await connectWs(wsUrl);
  const drawer = await connectWs(wsUrl);
  const guesser = await connectWs(wsUrl);
  sockets.push(wall, drawer, guesser);

  await runCase('6. WebSocket handshake for wall and phone clients', async () => {
    wall.send(JSON.stringify({ type: 'hello', role: 'wall' }));
    const wWelcome = await wall.waitFor((m) => m.type === 'welcome');
    assert.equal(wWelcome.self.role, 'wall');

    drawer.send(JSON.stringify({ type: 'hello', role: 'phone', name: 'Drawer' }));
    const dWelcome = await drawer.waitFor((m) => m.type === 'welcome');
    assert.equal(dWelcome.self.name, 'Drawer');

    guesser.send(JSON.stringify({ type: 'hello', role: 'phone', name: 'Guesser' }));
    const gWelcome = await guesser.waitFor((m) => m.type === 'welcome');
    assert.equal(gWelcome.self.name, 'Guesser');
  });

  await runCase('7. Mode switching accepts valid modes and ignores invalid mode', async () => {
    drawer.send(JSON.stringify({ type: 'set_mode', mode: 'lightgun' }));
    const st = await wall.waitFor((m) => m.type === 'state' && m.state.mode === 'lightgun');
    assert.equal(st.state.mode, 'lightgun');

    drawer.send(JSON.stringify({ type: 'set_mode', mode: 'nonexistent_mode' }));
    drawer.send(JSON.stringify({ type: 'set_mode', mode: 'portal' }));
    const st2 = await wall.waitFor((m) => m.type === 'state' && m.state.mode === 'portal');
    assert.equal(st2.state.mode, 'portal');
  });

  await runCase('8. update_state enforces bounds on windowScene, visualizerPreset, visualizerBeatStyle', async () => {
    drawer.send(
      JSON.stringify({
        type: 'update_state',
        windowScene: 99,
        visualizerPreset: -5,
        visualizerBeatStyle: 42
      })
    );
    const badRes = await wall.waitFor((m) => m.type === 'state');
    assert.equal(badRes.state.windowScene, 0);
    assert.equal(badRes.state.visualizerPreset, 0);
    assert.equal(badRes.state.visualizerBeatStyle, 0);

    drawer.send(
      JSON.stringify({
        type: 'update_state',
        windowScene: 4,
        visualizerPreset: 3,
        visualizerBeatStyle: 2
      })
    );
    const okRes = await wall.waitFor((m) => m.type === 'state' && m.state.windowScene === 4);
    assert.equal(okRes.state.visualizerPreset, 3);
    assert.equal(okRes.state.visualizerBeatStyle, 2);
  });

  await runCase('9. Drawing, stamp, aim, and shoot broadcast to wall', async () => {
    drawer.send(JSON.stringify({ type: 'draw_segment', x0: 0.1, y0: 0.1, x1: 0.2, y1: 0.2, color: '#fff', size: 6 }));
    await wall.waitFor((m) => m.type === 'draw_segment');
    drawer.send(JSON.stringify({ type: 'draw_stamp', emoji: '🔥', x: 0.5, y: 0.5, size: 64 }));
    await wall.waitFor((m) => m.type === 'draw_stamp');
    drawer.send(JSON.stringify({ type: 'aim', x: 0.4, y: 0.4 }));
    await wall.waitFor((m) => m.type === 'aim');
    drawer.send(JSON.stringify({ type: 'shoot', x: 0.4, y: 0.4 }));
    await wall.waitFor((m) => m.type === 'shoot');
  });

  await runCase('10. Drawer cannot guess own Pictionary word; another player can solve it', async () => {
    drawer.send(JSON.stringify({ type: 'new_word' }));
    const secret = await drawer.waitFor((m) => m.type === 'secret_word');
    assert.ok(secret.word.length > 0);

    // Drawer attempts to self-guess — must be ignored
    drawer.send(JSON.stringify({ type: 'guess_word', guess: secret.word }));
    await new Promise((r) => setTimeout(r, 150));

    // Another player guesses correctly — must solve
    guesser.send(JSON.stringify({ type: 'guess_word', guess: secret.word }));
    const solved = await wall.waitFor((m) => m.type === 'word_solved');
    assert.equal(solved.winnerName, 'Guesser');
    assert.equal(solved.word, secret.word);
  });

  await runCase('11. Invalid JSON WebSocket payload is safely ignored', async () => {
    drawer.send('{not-valid-json');
    drawer.send(JSON.stringify({ type: 'set_mode', mode: 'draw' }));
    const st = await wall.waitFor((m) => m.type === 'state' && m.state.mode === 'draw');
    assert.equal(st.state.mode, 'draw');
  });

  await runCase('12. draw_undo and draw_clear broadcast draw_rebuild and draw_clear', async () => {
    drawer.send(JSON.stringify({ type: 'draw_segment', strokeId: 'undo-test', x0: 0.2, y0: 0.2, x1: 0.3, y1: 0.3, color: '#00F5D4', size: 6 }));
    await wall.waitFor((m) => m.type === 'draw_segment' && m.seg?.strokeId === 'undo-test');
    drawer.send(JSON.stringify({ type: 'draw_undo' }));
    const rebuilt = await wall.waitFor((m) => m.type === 'draw_rebuild');
    assert.ok(Array.isArray(rebuilt.strokes));

    drawer.send(JSON.stringify({ type: 'draw_clear' }));
    await wall.waitFor((m) => m.type === 'draw_clear');
  });

  await runCase('13. Oversized WebSocket payload (>64 KB) is rejected', async () => {
    const attacker = await connectWs(wsUrl);
    sockets.push(attacker);
    const closed = new Promise((resolve) => {
      attacker.once('close', (code) => resolve(code));
      attacker.once('error', () => resolve(1009));
    });
    attacker.send('x'.repeat(70 * 1024));
    const closeCode = await closed;
    assert.equal(closeCode, 1009);
  });

  await runCase('14. GET /api/portal-media respects WEATHER_PROVIDER=off and exposes safe Nano Banana status', async () => {
    const res = await fetch(`${httpBase}/api/portal-media`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.media.kind, 'procedural');
    assert.equal(data.nanoBanana.available, false);
    assert.equal(typeof data.nanoBanana.dailyLimit, 'number');
  });

  await runCase('15. GET /api/nano-banana/image rejects invalid and path-traversal hashes with 404', async () => {
    const bad1 = await fetch(`${httpBase}/api/nano-banana/image/..%2Fserver.mjs`);
    assert.equal(bad1.status, 404);
    const bad2 = await fetch(`${httpBase}/api/nano-banana/image/not-a-valid-hex-hash`);
    assert.equal(bad2.status, 404);
  });

  await runCase('16. portalMediaMode validation and graceful NO_API_KEY response on generate_ai_scene', async () => {
    drawer.send(JSON.stringify({ type: 'update_state', portalMediaMode: 'invalid_mode' }));
    drawer.send(JSON.stringify({ type: 'update_state', portalMediaMode: 'procedural' }));
    const st = await wall.waitFor((m) => m.type === 'state' && m.state.portalMediaMode === 'procedural');
    assert.equal(st.state.portalMediaMode, 'procedural');

    drawer.send(JSON.stringify({ type: 'generate_ai_scene' }));
    const aiErr = await drawer.waitFor((m) => m.type === 'ai_scene_status' && m.status === 'error');
    assert.equal(aiErr.code, 'NO_API_KEY');
  });

  await runCase('17. POST /api/nano-banana/config-key rejects short/placeholder keys like "no" with HTTP 400', async () => {
    const res = await fetch(`${httpBase}/api/nano-banana/config-key`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey: 'no' })
    });
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.ok, false);
  });

  await runCase('18. Bilingual lang switch (tr <-> en) syncs state and serves English Pictionary words', async () => {
    drawer.send(JSON.stringify({ type: 'update_state', lang: 'en' }));
    const stEn = await wall.waitFor((m) => m.type === 'state' && m.state.lang === 'en');
    assert.equal(stEn.state.lang, 'en');

    drawer.send(JSON.stringify({ type: 'new_word' }));
    const enSecret = await drawer.waitFor((m) => m.type === 'secret_word');
    assert.ok(/^[A-Za-z ]+$/.test(enSecret.word), `Expected ASCII English word, got: ${enSecret.word}`);

    drawer.send(JSON.stringify({ type: 'update_state', lang: 'tr' }));
    const stTr = await wall.waitFor((m) => m.type === 'state' && m.state.lang === 'tr');
    assert.equal(stTr.state.lang, 'tr');
  });

  await runCase('19. sessionToken reconnect restores player score and color after phone disconnect', async () => {
    const token = 'session_tok_test_restore_99';
    const p1 = await connectWs(wsUrl);
    p1.send(JSON.stringify({ type: 'hello', role: 'phone', name: 'Hero', sessionToken: token }));
    const w1 = await p1.waitFor((m) => m.type === 'welcome');
    const originalColor = w1.self.color;

    // Award points via wall hit_confirm
    wall.send(JSON.stringify({ type: 'hit_confirm', playerId: w1.self.id, points: 75, combo: 2 }));
    await p1.waitFor((m) => m.type === 'shot_hit' && m.points === 75);
    p1.close();
    await new Promise((r) => setTimeout(r, 120));

    // Reconnect with same sessionToken
    const p2 = await connectWs(wsUrl);
    sockets.push(p2);
    p2.send(JSON.stringify({ type: 'hello', role: 'phone', sessionToken: token }));
    const w2 = await p2.waitFor((m) => m.type === 'welcome');
    assert.equal(w2.self.score, 75);
    assert.equal(w2.self.color, originalColor);
    assert.equal(w2.self.name, 'Hero');
  });

  await runCase('20. set_winter_snow toggles winterSnow safely, ignores invalid payloads, and syncs via update_state', async () => {
    // Default state should be false (opt-in safe)
    const infoRes = await fetch(`${httpBase}/api/info`);
    const infoData = await infoRes.json();
    assert.equal(infoData.state.winterSnow, false);
    assert.equal(infoData.weatherProvider, 'off');

    // Toggle on via set_winter_snow
    drawer.send(JSON.stringify({ type: 'set_winter_snow', enabled: true }));
    const onWall = await wall.waitFor((m) => m.type === 'state' && m.state.winterSnow === true);
    assert.equal(onWall.state.winterSnow, true);
    const onPhone = await guesser.waitFor((m) => m.type === 'state' && m.state.winterSnow === true);
    assert.equal(onPhone.state.winterSnow, true);

    // Invalid payload must be ignored without flipping winterSnow
    drawer.send(JSON.stringify({ type: 'set_winter_snow', enabled: 'yes' }));
    drawer.send(JSON.stringify({ type: 'set_winter_snow', enabled: 123 }));
    drawer.send(JSON.stringify({ type: 'update_state', windowScene: 2 }));
    const stillOn = await wall.waitFor((m) => m.type === 'state' && m.state.windowScene === 2);
    assert.equal(stillOn.state.winterSnow, true);

    // Toggle back off via update_state
    drawer.send(JSON.stringify({ type: 'update_state', winterSnow: false, windowScene: 0 }));
    const offWall = await wall.waitFor((m) => m.type === 'state' && m.state.winterSnow === false && m.state.windowScene === 0);
    assert.equal(offWall.state.winterSnow, false);
  });

  await runCase('21. WINTER_SNOW_DEFAULT=auto activates seasonal snow in Dec-Feb and stays off in Mar-Nov', async () => {
    fallbackSrv = await startServer(primary.port + 1, { WINTER_SNOW_DEFAULT: 'auto' });
    const res = await fetch(`http://127.0.0.1:${fallbackSrv.port}/api/info`);
    assert.equal(res.status, 200);
    const data = await res.json();
    const m = new Date().getMonth();
    const expectedSeasonal = m === 11 || m === 0 || m === 1;
    assert.equal(data.state.winterSnow, expectedSeasonal);
  });
} finally {
  for (const s of sockets) {
    try {
      s.close();
    } catch {
      // ignore
    }
  }
  await stopServer(fallbackSrv?.child);
  await stopServer(primary?.child);
}

const passed = results.filter((r) => r.ok).length;
const failed = results.length - passed;
console.log(`\nSummary: ${passed}/${results.length} passed, ${failed} failed`);
if (failed > 0 || results.length < 10) {
  process.exit(1);
}
process.exit(0);
