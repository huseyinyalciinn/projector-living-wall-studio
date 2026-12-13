// Smoke test: start the server first (npm start), then run `npm test`.
// Override the target with WALL_URL=ws://<ip>:3080 if needed.
import { WebSocket } from 'ws';

const URL = process.env.WALL_URL || 'ws://127.0.0.1:3080';
const EXPECTED = ['welcome', 'draw_segment', 'aim', 'shoot', 'state'];

const wall = new WebSocket(URL);
const phone = new WebSocket(URL);
const got = new Set();

const done = () => {
  const missing = EXPECTED.filter((t) => !got.has(t));
  console.log('RECEIVED ON WALL:', [...got].join(', '));
  if (missing.length) {
    console.error('MISSING:', missing.join(', '));
    process.exit(1);
  }
  console.log('OK');
  process.exit(0);
};

for (const s of [wall, phone]) {
  s.on('error', (err) => {
    console.error(`Cannot connect to ${URL}: ${err.message}`);
    process.exit(1);
  });
}

wall.on('open', () => wall.send(JSON.stringify({ type: 'hello', role: 'wall' })));
wall.on('message', (b) => got.add(JSON.parse(b).type));
phone.on('open', () => {
  phone.send(JSON.stringify({ type: 'hello', role: 'phone', name: 'Test' }));
  setTimeout(() => {
    phone.send(JSON.stringify({ type: 'draw_segment', x0: 0.1, y0: 0.1, x1: 0.2, y1: 0.2, color: '#fff', size: 6 }));
    phone.send(JSON.stringify({ type: 'aim', x: 0.4, y: 0.4 }));
    phone.send(JSON.stringify({ type: 'shoot', x: 0.4, y: 0.4 }));
    phone.send(JSON.stringify({ type: 'set_mode', mode: 'portal' }));
  }, 300);
  setTimeout(done, 1200);
});
