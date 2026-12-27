// Renders the link-preview image, public/og.jpg (1200x630), from real screens of the built app.
// Run: `npm run og` (builds first). Needs Google Chrome; set CHROME to its path if it isn't found.
// It uses a throwaway browser profile, so nobody's entries are read or changed.
// If the words change, update og:image:alt in src/layouts/Base.astro too.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'astro';
import sharp from 'sharp';

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const b64 = async (p) => (await readFile(path(p))).toString('base64');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const profile = await mkdtemp(join(tmpdir(), 'journal-og-'));
const server = await preview({ root: path('../'), logLevel: 'error', server: { port: 4399 } });
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const exited = new Promise((r) => { chrome.once('exit', r); chrome.once('error', r); });

try {
  // Chrome writes the port it picked into its profile once it is ready.
  let target;
  for (let i = 0; i < 75 && !target; i++) {
    await sleep(200);
    try {
      const [port] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n');
      target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
    } catch {}
  }
  if (!target) throw new Error(`Chrome did not start (${CHROME})`);

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  const waiting = new Map();
  let id = 0;
  ws.onmessage = (e) => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); };
  const send = async (method, params = {}) => {
    const m = await new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    if (m.error || m.result.exceptionDetails) throw new Error(`${method}: ${JSON.stringify(m.error ?? m.result.exceptionDetails)}`);
    return m.result;
  };
  const run = (expression) => send('Runtime.evaluate', { expression, awaitPromise: true });
  const shoot = async () => (await send('Page.captureScreenshot', { format: 'png' })).data;

  // The app's own screens: morning and habits at phone size, evening at desktop size.
  await send('Emulation.setScrollbarsHidden', { hidden: true });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: `http://localhost:${server.port}/` });
  await sleep(1500);
  const screen = async (tab, setup = '') => {
    await run(`document.getElementById('${tab}').click(); scrollTo(0, 0); ${setup}`);
    await sleep(1200);
    return shoot();
  };
  const morning = await screen('tm');
  // Tick some habits (the list redraws after each tick), then scroll so the list fills the screen.
  const habits = await screen('tb', `
    document.querySelector('#hseg [data-p="d"]').click();
    for (const n of [0, 1, 2, 4, 5, 7, 8, 11, 12, 14, 15]) document.querySelectorAll('#habits .habit__box')[n]?.click();
    scrollTo(0, document.getElementById('hseg').getBoundingClientRect().top + scrollY - 28);`);

  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 860, deviceScaleFactor: 1.5, mobile: false });
  const evening = await screen('te');

  // The card: a sunrise-to-dusk gradient, the desktop window, and the two phones in front of it.
  const phone = (cls, png) => `<div class="phone ${cls}"><img src="data:image/png;base64,${png}"></div>`;
  const font = await b64('../node_modules/@fontsource/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-500-normal.woff2');
  const html = `<!doctype html><meta charset="utf-8"><style>
    @font-face { font-family: A; src: url(data:font/woff2;base64,${font}); }
    * { box-sizing: border-box; margin: 0; }
    body { width: 1200px; height: 630px; overflow: hidden; position: relative; color: #1d1830; font: 500 32px/1.25 A;
      background:
        radial-gradient(60% 80% at 0% 0%, #fff0cf 0%, #fff0cf00 100%),
        radial-gradient(55% 75% at 30% 110%, #ff8f7a 0%, #ff8f7a00 100%),
        radial-gradient(50% 80% at 62% -10%, #f7a3a0 0%, #f7a3a000 100%),
        radial-gradient(60% 90% at 105% 100%, #2b2a66 0%, #2b2a6600 100%),
        linear-gradient(100deg, #ffd08a 0%, #ffb488 30%, #e27a94 55%, #8a559f 78%, #45428a 100%); }
    .icon { position: absolute; left: 64px; top: 92px; width: 92px; }
    h1 { position: absolute; left: 60px; top: 208px; font: 500 96px/1 A; letter-spacing: -0.035em; }
    p { position: absolute; left: 64px; top: 322px; }
    .win, .phone { position: absolute; overflow: hidden; box-shadow: 0 2px 6px rgb(40 16 60 / 0.18), 0 24px 56px rgb(40 16 60 / 0.38); }
    .win { left: 456px; top: 56px; width: 690px; border-radius: 14px; background: #fdfaf4; }
    .win::before { content: ""; display: block; height: 28px; background: radial-gradient(circle, #d8cfc6 4.5px, transparent 5px) 10px 0 / 17px 28px repeat-x; clip-path: inset(0 calc(100% - 61px) 0 10px); }
    .win img, .phone img { display: block; width: 100%; }
    .phone { padding: 6px; background: #14121c; border-radius: 34px; }
    .phone img { border-radius: 28px; }
    .am { left: 398px; top: 316px; width: 190px; }
    .habits { left: 952px; top: 138px; width: 212px; }
  </style>
  <img class="icon" src="data:image/svg+xml;base64,${await b64('../public/icons/icon.svg')}">
  <h1>Journal</h1><p>Daily journal<br>and habit tracker</p>
  <div class="win"><img src="data:image/png;base64,${evening}"></div>
  ${phone('am', morning)}${phone('habits', habits)}`;
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 2, mobile: false });
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(300);
  await run(`document.open(); document.write(${JSON.stringify(html)}); document.close();
    Promise.all([document.fonts.load('500 34px A'), ...[...document.images].map((i) => i.decode())]).then(() => {})`);
  await sleep(200);
  await sharp(Buffer.from(await shoot(), 'base64')).resize(1200, 630).jpeg({ quality: 88, mozjpeg: true }).toFile(path('../public/og.jpg'));
  ws.close();
  console.log('Wrote public/og.jpg');
} finally {
  chrome.kill('SIGKILL'); // the profile is thrown away, so skip the slow clean exit
  await exited;
  await server.stop();
  await rm(profile, { recursive: true, force: true, maxRetries: 5 });
}
