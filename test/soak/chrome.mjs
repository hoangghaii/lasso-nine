// Drives a Chrome of its own over the DevTools protocol, with nothing but Node.
// It uses a new temporary profile, closes only the Chrome it started, and deletes only that profile.
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export async function startChrome(width = 1920, height = 1080) {
  const profile = mkdtempSync(join(tmpdir(), 'lasso-nine-chrome-'));
  const child = spawn(
    CHROME,
    [
      `--user-data-dir=${profile}`, '--remote-debugging-port=0', `--window-size=${width},${height}`,
      '--no-first-run', '--no-default-browser-check', '--mute-audio', '--disable-sync', '--disable-extensions',
      '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding', '--disable-popup-blocking',
      // Scripted clicks do not count as a user's, and without this the sound would wait for one for ever.
      '--autoplay-policy=no-user-gesture-required', 'about:blank',
    ],
    { stdio: 'ignore' },
  );
  const gone = new Promise((done) => child.once('exit', done));
  const waiting = new Map();
  const listeners = [];
  let socket;
  const close = async () => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ id: 1e9, method: 'Browser.close' }));
    await Promise.race([gone, sleep(5000)]);
    if (child.exitCode === null) child.kill();
    await Promise.race([gone, sleep(5000)]);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  try {
    const portFile = join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
    await sleep(100);
    const [port, path] = readFileSync(portFile, 'utf8').split('\n');
    socket = new WebSocket(`ws://127.0.0.1:${port}${path}`);
    await new Promise((done, fail) => ((socket.onopen = done), (socket.onerror = fail)));
  } catch (error) {
    await close();
    throw error;
  }
  let next = 0;
  const send = (method, params = {}, sessionId) =>
    new Promise((done, fail) => {
      waiting.set(++next, { done, fail, method });
      socket.send(JSON.stringify({ id: next, method, params, sessionId }));
    });
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    const call = waiting.get(m.id);
    waiting.delete(m.id);
    if (call) m.error ? call.fail(new Error(`${call.method}: ${m.error.message}`)) : call.done(m.result);
    else for (const run of listeners) run(m);
  };

  async function attach(targetId) {
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    const page = {
      targetId, call,
      /** Exceptions, console errors, failed requests. */
      errors: [],
      /** Every address the page asked for. */
      requests: [],
      async run(expression) {
        const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
        return r.result.value;
      },
      async go(url) {
        const loaded = new Promise((done) =>
          listeners.push((m) => m.sessionId === sessionId && m.method === 'Page.loadEventFired' && done()),
        );
        await call('Page.navigate', { url });
        await loaded;
      },
      mouse: (type, x, y, buttons = 0) =>
        call('Input.dispatchMouseEvent', {
          type, x, y, buttons, button: type === 'mouseMoved' ? (buttons ? 'left' : 'none') : 'left', clickCount: 1,
        }),
      screenshot: async () => Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
      size: (w, h) =>
        call('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }),
    };
    listeners.push((m) => {
      if (m.sessionId !== sessionId) return;
      const p = m.params;
      if (m.method === 'Runtime.exceptionThrown') page.errors.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && p.type === 'error') page.errors.push(p.args.map((a) => a.value ?? a.description).join(' '));
      if (m.method === 'Log.entryAdded' && p.entry.level === 'error') page.errors.push(`${p.entry.text} ${p.entry.url ?? ''}`);
      if (m.method === 'Network.requestWillBeSent') page.requests.push(p.request.url);
    });
    for (const domain of ['Runtime', 'Page', 'Log', 'Network', 'Performance']) await call(`${domain}.enable`);
    return page;
  }
  return {
    close, send, attach,
    pages: async () => (await send('Target.getTargets')).targetInfos.filter((t) => t.type === 'page'),
    firstPage: async () => attach((await send('Target.getTargets')).targetInfos.find((t) => t.type === 'page').targetId),
  };
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
/** Serves one folder on this computer only. */
export async function serve(folder) {
  const server = createServer((request, answer) => {
    const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname));
    const file = join(folder, path === '/' ? 'index.html' : path);
    if (!file.startsWith(folder) || !existsSync(file)) return void answer.writeHead(404).end();
    answer.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(answer);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => (server.closeAllConnections(), server.close()) };
}
