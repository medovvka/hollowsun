// A local capture rig: serves the repository, drives real Chrome over the DevTools protocol, renders each
// deterministic shot from the game's own code, saves the PNG, and prints the probe plus any console error.
// This is how the screenshots in screenshots/ are made — never an image from anywhere else.

import { createReadStream, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const chromePath = process.env.CHROME ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const port = Number(process.env.SERVE_PORT ?? 8791);
const debugPort = Number(process.env.DEBUG_PORT ?? 9333);
const shots = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const wanted = shots.length > 0 ? shots : ['cover', 'day', 'craft', 'night'];
const outDir = join(root, 'screenshots');
mkdirSync(outDir, { recursive: true });

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
  const rel = normalize(url === '/' ? '/game/index.html' : url).replace(/^(\.\.[/\\])+/, '');
  const file = join(root, rel);
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));

const profile = mkdtempSync(join(tmpdir(), 'hollowsun-chrome-'));
const chrome = spawn(chromePath, [
  '--headless=new',
  `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=${profile}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--disable-background-networking',
  '--hide-scrollbars',
  '--window-size=1280,720',
  '--force-device-scale-factor=1',
  'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] });
let chromeLog = '';
chrome.stderr.on('data', (d) => { chromeLog += d.toString(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForTarget() {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(150);
  }
  throw new Error(`Chrome did not expose a page target. ${chromeLog.slice(-600)}`);
}

class Cdp {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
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
      }, 30000);
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error(`eval threw: ${res.exceptionDetails.text} ${res.exceptionDetails.exception?.description ?? ''}`);
    return res.result?.value;
  }
}

const wsUrl = await waitForTarget();
const cdp = new Cdp(wsUrl);
await cdp.ready();
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
await cdp.send('Log.enable');
// Capture a true 1280x720 frame at device scale 1, so the canvas fills the image and the dossier's
// contact sheet has no letterbox bars.
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

const report = [];
for (const shot of wanted) {
  cdp.events.length = 0;
  const url = `http://127.0.0.1:${port}/game/index.html?shot=${shot}&seed=20261201`;
  await cdp.send('Page.navigate', { url });
  let probe = null;
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    await sleep(200);
    try {
      const ready = await cdp.eval('window.__shotReady === true');
      if (ready) {
        probe = await cdp.eval('JSON.stringify(window.__probe ?? null)');
        break;
      }
    } catch {}
  }
  if (!probe) {
    report.push({ shot, ok: false, error: 'the page never reported __shotReady', console: consoleErrors(cdp) });
    continue;
  }
  const errors = await cdp.eval('JSON.stringify(window.__errors ?? [])');
  // Layout audit: record every string the game draws in this frozen frame and check it lands inside
  // the canvas and is big enough for a judge to read in a 768px-wide contact sheet.
  await cdp.eval(`(() => {
    const proto = CanvasRenderingContext2D.prototype;
    if (!proto.__hollowsunFillText) {
      proto.__hollowsunFillText = proto.fillText;
      window.__textRecords = [];
      proto.fillText = function (t, x, y) {
        if (window.__textRecords.length < 4000) window.__textRecords.push({ t: String(t), x, y, font: this.font, align: this.textAlign, w: this.measureText(String(t)).width });
        return proto.__hollowsunFillText.call(this, t, x, y);
      };
    }
    window.__textRecords.length = 0;
    return true;
  })()`);
  await sleep(400);
  const rawRecords = JSON.parse(await cdp.eval('JSON.stringify(window.__textRecords ?? [])'));
  // Ask the page to check that each recorded string actually painted pixels where it says it did: a
  // string hidden under a later panel would come back flat, and nobody could see that from a file name.
  const textAudit = JSON.parse(await cdp.eval(`(() => {
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const out = [];
    const seen = new Set();
    for (const r of window.__textRecords ?? []) {
      const key = r.t + '|' + Math.round(r.x) + '|' + Math.round(r.y) + '|' + r.font;
      if (seen.has(key)) continue;
      seen.add(key);
      const size = Number((r.font.match(/(\\d+(?:\\.\\d+)?)px/) ?? [0, 12])[1]);
      const left = r.align === 'center' ? r.x - r.w / 2 : r.align === 'right' ? r.x - r.w : r.x;
      const top = r.y - size;
      const x = Math.max(0, Math.floor(left) - 1);
      const y = Math.max(0, Math.floor(top) - 1);
      const w = Math.min(canvas.width - x, Math.ceil(r.w) + 3);
      const h = Math.min(canvas.height - y, Math.ceil(size * 1.35) + 3);
      if (w < 2 || h < 2) { out.push({ t: r.t, var: 0, ink: 0, w: 0, h: 0 }); continue; }
      const d = ctx.getImageData(x, y, w, h).data;
      const lums = [];
      for (let i = 0; i < d.length; i += 4) lums.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
      lums.sort((a, b) => a - b);
      const median = lums[Math.floor(lums.length / 2)] ?? 0;
      let sum = 0, sumSq = 0, ink = 0;
      for (const lum of lums) {
        sum += lum; sumSq += lum * lum;
        if (Math.abs(lum - median) > 22) ink++;
      }
      const n = lums.length;
      const mean = sum / n;
      out.push({ t: r.t, var: Math.sqrt(Math.max(0, sumSq / n - mean * mean)), ink: ink / n, w, h });
    }
    return JSON.stringify(out);
  })()`));
  const covered = textAudit.filter((a) => a.var < 4.5);
  const uninked = textAudit.filter((a) => a.ink < 0.004);
  const seen = new Set();
  const texts = [];
  for (const r of rawRecords) {
    const key = `${r.t}|${Math.round(r.x)}|${Math.round(r.y)}|${r.font}`;
    if (seen.has(key)) continue;
    seen.add(key);
    texts.push(r);
  }
  const outOfCanvas = texts.filter((r) => {
    const left = r.align === 'center' ? r.x - r.w / 2 : r.align === 'right' ? r.x - r.w : r.x;
    return left < 0 || left + r.w > 1280 || r.y < 8 || r.y > 714;
  });
  const tiny = texts.filter((r) => Number((r.font.match(/(\d+(?:\.\d+)?)px/) ?? [0, 99])[1]) < 10);
  const frame = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 88, captureBeyondViewport: false, fromSurface: true });
  const order = ['cover', 'day', 'craft', 'night'];
  const file = join(outDir, `${order.indexOf(shot) + 1}-${shot}.jpg`);
  writeFileSync(file, Buffer.from(frame.data, 'base64'));
  const parsed = JSON.parse(probe);
  const errs = JSON.parse(errors);
  report.push({
    shot,
    ok: parsed.pass,
    phase: parsed.phase,
    day: parsed.day,
    checks: parsed.checks,
    errors: errs,
    console: consoleErrors(cdp),
    layout: {
      strings: texts.length,
      outOfCanvas: outOfCanvas.map((r) => `${r.t} @${Math.round(r.x)},${Math.round(r.y)}`),
      tinyCount: tiny.length,
      tiny: tiny.slice(0, 8).map((r) => r.t),
      covered: covered.map((a) => a.t),
      uninked: uninked.map((a) => a.t),
    },
    bytes: Buffer.from(frame.data, 'base64').length,
  });
}

writeFileSync(join(root, 'tools', 'shot-report.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report.map((r) => ({ shot: r.shot, ok: r.ok, phase: r.phase, fails: (r.checks ?? []).filter((c) => !c.pass).map((c) => c.detail), errors: r.errors, console: r.console, bytes: r.bytes })), null, 1));
server.close();
chrome.kill();
await sleep(300);
try { rmSync(profile, { recursive: true, force: true }); } catch {}
process.exit(report.every((r) => r.ok) ? 0 : 1);

function consoleErrors(cdp) {
  const out = [];
  for (const e of cdp.events) {
    if (e.method === 'Runtime.exceptionThrown') out.push(`exception: ${e.params.exceptionDetails?.exception?.description ?? e.params.exceptionDetails?.text}`);
    if (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') out.push(`log: ${e.params.entry.text}`);
    if (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') out.push(`console: ${e.params.args.map((a) => a.value ?? a.description).join(' ')}`);
  }
  return out;
}
