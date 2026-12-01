// Play-test: drives the real game in real Chrome through the DevTools protocol and checks that the
// survival loop works end to end — walk, gather, craft, build, night, damage, and the beacon win — and
// that nothing loads over the network. Prints one line per step and exits nonzero on a failure.

import { createReadStream, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const chromePath = process.env.CHROME ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const port = 8793;
const debugPort = 9335;

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg' };
const server = createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
  const rel = normalize(url === '/' ? '/game/index.html' : url).replace(/^(\.\.[/\\])+/, '');
  const file = join(root, rel);
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));

const profile = mkdtempSync(join(tmpdir(), 'hollowsun-play-'));
const chrome = spawn(chromePath, [
  '--headless=new', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking',
  '--window-size=1280,720', '--force-device-scale-factor=1', 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function pageTarget() {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(150);
  }
  throw new Error('no chrome page target');
}

class Cdp {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.id = 0;
    this.pending = new Map();
    this.network = [];
    this.errors = [];
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Network.requestWillBeSent') {
        this.network.push(msg.params.request.url);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.errors.push(msg.params.exceptionDetails?.exception?.description ?? msg.params.exceptionDetails?.text);
      }
    };
  }
  ready() {
    return new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = () => reject(new Error('cdp socket error'));
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`cdp timeout: ${method}`));
        }
      }, 20000);
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error(`eval threw: ${res.exceptionDetails.exception?.description ?? res.exceptionDetails.text}`);
    return res.result?.value;
  }
  async key(type, code, key = code) {
    await this.send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: keyCode(code) });
  }
  async mouse(type, x, y, button = 'left') {
    await this.send('Input.dispatchMouseEvent', { type, x, y, button, clickCount: type === 'mousePressed' ? 1 : 0 });
  }
}

function keyCode(code) {
  if (code.startsWith('Key')) return code.charCodeAt(3);
  if (code.startsWith('Digit')) return 48 + Number(code.slice(5));
  return { Space: 32, Enter: 13, ShiftLeft: 16, Escape: 27 }[code] ?? 0;
}

const cdp = new Cdp(await pageTarget());
await cdp.ready();
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
await cdp.send('Network.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

const results = [];
const check = (name, pass, detail) => {
  results.push({ name, pass: Boolean(pass), detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  — ${detail}`);
};

await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/game/index.html?seed=20261201` });
let ready = false;
for (let i = 0; i < 120 && !ready; i++) {
  await sleep(200);
  try { ready = await cdp.eval('Boolean(window.__HOLLOWSUN)'); } catch {}
}
check('boots', ready, 'the game module booted and exposed its state');
if (!ready) {
  console.log(JSON.stringify({ results }, null, 1));
  process.exit(1);
}

const state = (expr) => cdp.eval(`(() => { const g = window.__HOLLOWSUN; return ${expr}; })()`);

// 1. Click to wake: title -> play.
await cdp.mouse('mousePressed', 640, 360);
await cdp.mouse('mouseReleased', 640, 360);
await sleep(400);
check('starts', (await state("g.mode === 'play'")) === true, 'a click on the title starts a run');

// 2. Walk with the keyboard.
const before = await state('({ x: g.player.x, y: g.player.y })');
await cdp.key('keyDown', 'KeyD', 'd');
await sleep(700);
await cdp.key('keyUp', 'KeyD', 'd');
const after = await state('({ x: g.player.x, y: g.player.y })');
check('walks', after.x - before.x > 40, `the wanderer moved ${(after.x - before.x).toFixed(0)}px right on D`);

// 3. The clock runs and the sun sets.
const clock0 = await state('g.clock');
await sleep(600);
const clock1 = await state('g.clock');
check('clock', clock1 > clock0, `the desert clock advanced ${(clock1 - clock0).toFixed(2)}s`);

// 4. Gather: stand at a brush and hold E.
await state("(() => { const g = window.__HOLLOWSUN; const n = g.world.resources.find((r) => r.kind === 'brush' && r.amount > 0); g.player.x = n.x; g.player.y = n.y + 34; g.camera.x = g.player.x; g.camera.y = g.player.y; return true; })()");
await sleep(120);
const wood0 = await state('g.inventory.counts.wood');
await cdp.key('keyDown', 'KeyE', 'e');
await sleep(1400);
await cdp.key('keyUp', 'KeyE', 'e');
const wood1 = await state('g.inventory.counts.wood');
check('gathers', wood1 > wood0, `holding E at a brush took wood ${wood0} -> ${wood1}`);

// 5. Craft at the bench: give the goods, open the bench, click the campfire card.
await state("(() => { const g = window.__HOLLOWSUN; Object.assign(g.inventory.counts, { wood: 9, fiber: 9, stone: 9, ember: 9 }); return true; })()");
await cdp.key('keyDown', 'KeyC', 'c');
await cdp.key('keyUp', 'KeyC', 'c');
await sleep(250);
const craftOpen = await state('g.craftOpen');
await cdp.mouse('mousePressed', 447, 226);
await cdp.mouse('mouseReleased', 447, 226);
await sleep(250);
const stock = await state('g.bench.stock.campfire');
check('crafts', craftOpen === true && stock >= 1, `the bench opened and made a campfire (stock ${stock})`);
await cdp.key('keyDown', 'KeyC', 'c');
await cdp.key('keyUp', 'KeyC', 'c');
await sleep(200);

// 6. Build: select slot 1 and place it a step away from the boots.
await state("(() => { const g = window.__HOLLOWSUN; g.selectedBuild = 'campfire'; return true; })()");
const screen = await state('g.camera.worldToScreen(g.player.x + 70, g.player.y)');
await cdp.mouse('mouseMoved', Math.round(screen.x), Math.round(screen.y));
await sleep(150);
await cdp.mouse('mousePressed', Math.round(screen.x), Math.round(screen.y));
await cdp.mouse('mouseReleased', Math.round(screen.x), Math.round(screen.y));
await sleep(250);
const structures = await state('g.buildings.structures.length');
check('builds', structures > 0, `${structures} structure(s) standing after a click on the sand`);

// 6b. The day's hunter: a kite that dives takes health.
await state("(() => { const g = window.__HOLLOWSUN; g.vitals.health = 100; g.creatures.kites.push({ id: 77, x: g.player.x + 160, y: g.player.y - 140, state: 'dive', angle: 0, timer: 3, hp: 18, maxHp: 18, phase: 1, diveT: 0, hurtFlash: 0, wing: 0 }); return true; })()");
await sleep(2200);
const hpKite = await state('g.vitals.health');
check('kite dives', hpKite < 100, `a diving kite took health 100 -> ${hpKite.toFixed(0)}`);

// 7. Night brings the Hollow.
await state('(() => { const g = window.__HOLLOWSUN; g.clock = 144 + 101; return true; })()');
await sleep(1600);
const wraiths = await state('g.creatures.wraiths.length');
check('night pack', wraiths > 0, `${wraiths} Hollow out at the start of the night`);

// 8. A Hollow that reaches you takes health — tested out in the open, where no fire is keeping it back.
const hp0 = await state('g.vitals.health');
await state("(() => { const g = window.__HOLLOWSUN; g.player.x = g.world.spawn.x + 420; g.player.y = g.world.spawn.y + 120; g.camera.x = g.player.x; g.camera.y = g.player.y; const w = g.creatures.wraiths[0]; w.x = g.player.x + 12; w.y = g.player.y; w.state = 'hunt'; w.stagger = 0; return true; })()");
await sleep(2000);
const hp1 = await state('g.vitals.health');
check('danger', hp1 < hp0, `a Hollow at arm's length took health ${hp0.toFixed(0)} -> ${hp1.toFixed(0)}`);

// 8b. A fire keeps the Hollow out: put one between you and it, and it will not cross the light.
await state("(() => { const g = window.__HOLLOWSUN; g.player.x = g.world.spawn.x - 200; g.player.y = g.world.spawn.y - 60; g.camera.x = g.player.x; g.camera.y = g.player.y; g.bench.stock.campfire = 2; g.buildings.structures.push({ id: 900, type: 'campfire', x: g.player.x - 60, y: g.player.y, hp: 60, maxHp: 60, born: 0, fuel: 90, lit: true, cooled: 0, wobble: 0, phase: 1 }); const w = g.creatures.wraiths[0]; w.x = g.player.x - 260; w.y = g.player.y; w.state = 'hunt'; return true; })()");
await sleep(2500);
const fear = await state("(() => { const g = window.__HOLLOWSUN; const f = g.buildings.structures.find((s) => s.id === 900); const w = g.creatures.wraiths[0]; return { d: Math.hypot(w.x - f.x, w.y - f.y), alive: Boolean(w) }; })()");
check('fire repels', fear.d > 140, `the Hollow kept ${fear.d.toFixed(0)}px from a burning fire`);

// 9. Craft, place and light the beacon: the win condition, on clear sand away from the camp.
await state("(() => { const g = window.__HOLLOWSUN; Object.assign(g.inventory.counts, { wood: 12, stone: 12, ember: 12 }); g.player.x = g.world.spawn.x + 180; g.player.y = g.world.spawn.y - 240; g.camera.x = g.player.x; g.camera.y = g.player.y; return true; })()");
await cdp.key('keyDown', 'KeyC', 'c');
await cdp.key('keyUp', 'KeyC', 'c');
await sleep(200);
// The beacon card is the fourth recipe: second column, second row.
await cdp.mouse('mousePressed', 831, 372);
await cdp.mouse('mouseReleased', 831, 372);
await sleep(250);
const beaconStock = await state('g.bench.stock.beacon');
await cdp.key('keyDown', 'KeyC', 'c');
await cdp.key('keyUp', 'KeyC', 'c');
await sleep(200);
await state("(() => { const g = window.__HOLLOWSUN; g.selectedBuild = 'beacon'; return true; })()");
// Find a spot the game itself accepts (the ghost turns green), then click it.
let placed = null;
for (const [dx, dy] of [[80, 0], [0, 90], [-80, 0], [0, -90], [90, 70], [-90, 70]]) {
  const spot = await state(`g.camera.worldToScreen(g.player.x + ${dx}, g.player.y + ${dy})`);
  await cdp.mouse('mouseMoved', Math.round(spot.x), Math.round(spot.y));
  await sleep(220);
  const ghost = await state('g.ghost ? { x: g.ghost.x, y: g.ghost.y, ok: g.ghost.ok, reason: g.ghost.reason ?? null } : null');
  if (ghost && ghost.ok) {
    await cdp.mouse('mousePressed', Math.round(spot.x), Math.round(spot.y));
    await cdp.mouse('mouseReleased', Math.round(spot.x), Math.round(spot.y));
    await sleep(250);
    placed = ghost;
    break;
  }
  placed = ghost;
}
const beacon = await state("(() => { const g = window.__HOLLOWSUN; const b = g.buildings.structures.find((s) => s.type === 'beacon'); return b ? { x: b.x, y: b.y, lit: b.lit } : null; })()");
if (beacon && !beacon.lit) {
  await state("(() => { const g = window.__HOLLOWSUN; const b = g.buildings.structures.find((s) => s.type === 'beacon'); g.player.x = b.x - 30; g.player.y = b.y; g.camera.x = g.player.x; g.camera.y = g.player.y; return true; })()");
  await sleep(200);
  await cdp.key('keyDown', 'KeyE', 'e');
  await sleep(800);
  await cdp.key('keyUp', 'KeyE', 'e');
  await sleep(300);
}
const mode = await state('g.mode');
check('wins', beaconStock >= 1 && Boolean(beacon) && mode === 'win', `beacon crafted (${beaconStock}), placed ${Boolean(beacon)}, mode ${mode}`);

// 10. Nothing over the network, and no page errors.
const external = cdp.network.filter((u) => !u.startsWith(`http://127.0.0.1:${port}/`) && !u.startsWith('data:'));
check('offline', external.length === 0, external.length === 0 ? 'no request left the local static server' : `unexpected requests: ${external.slice(0, 3).join(', ')}`);
const errs = (await state('window.__errors')) ?? [];
check('no errors', cdp.errors.length === 0 && errs.length === 0, `page errors ${errs.length}, protocol exceptions ${cdp.errors.length}`);

console.log(JSON.stringify({ passed: results.filter((r) => r.pass).length, total: results.length, network: cdp.network.length }, null, 1));
server.close();
chrome.kill();
await sleep(300);
try { rmSync(profile, { recursive: true, force: true }); } catch {}
process.exit(results.every((r) => r.pass) ? 0 : 1);
