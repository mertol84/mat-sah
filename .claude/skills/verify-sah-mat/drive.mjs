#!/usr/bin/env node
// Drives the real app in a private headless Chrome. Usage: node drive.mjs <run> <command> [args]
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(SELF), '../../..');
const LIVE = 'https://mertol84.github.io/mat-sah/';
const [run, command, ...args] = process.argv.slice(2);
const HELP = `node drive.mjs <run> <command>
  launch [--live]        start server and Chrome with an empty profile; --live opens the published site
  doctor                 read-only health check
  click <name>           click the visible button with this text or aria-label
  move <e2e4>            click the piece, then the target square
  drag <e2e4>            drag the piece to the target square
  key <Key> [times]      press Tab, Enter, Space or an arrow key
  focus-board            focus the board without selecting a piece
  wait <text> [seconds]  wait until the screen shows this text (default 10)
  state                  route, text, buttons, board and saved keys
  storage <key>          print one localStorage value
  shot <name>            save a screenshot in the evidence folder
  size <width>x<height>  change the viewport (default 1280x900)
  open <route>           load #route in the address bar
  reload                 reload the page; saved progress stays
  layout                 check play, training and a lesson at every screen size
  errors                 uncaught exceptions since launch
  stop                   close this run's Chrome and server; evidence stays`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const fail = (message) => {
  throw new Error(message);
};
if (!/^[\w-]+$/.test(run ?? '') || !command) {
  console.log(HELP);
  process.exit(1);
}

const DIR = path.join(os.tmpdir(), 'verify-sah-mat', run);
const PROFILE = path.join(DIR, 'profile');
const EVIDENCE = path.join(DIR, 'evidence');
const STATE = path.join(DIR, 'state.json');
const CHROME_LOG = path.join(EVIDENCE, 'chrome.log');
const readState = () =>
  fs.existsSync(STATE)
    ? JSON.parse(fs.readFileSync(STATE, 'utf8'))
    : fail(`Run "${run}" is not started. Use: launch`);
const writeState = (state) => fs.writeFileSync(STATE, JSON.stringify(state));

async function until(probe, seconds, message) {
  const end = Date.now() + seconds * 1000;
  for (;;) {
    const value = await probe();
    if (value) return value;
    if (Date.now() > end) fail(message);
    await sleep(100);
  }
}

function serve() {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  const server = http.createServer((req, res) => {
    const name = new URL(req.url, 'http://x').pathname.replace(/^\/$/, '/index.html');
    const headers = { 'x-verify-run': run, 'cache-control': 'no-store' };
    const type = types[path.extname(name)];
    // No segment may start with a dot, so the server never leaves the repo or reads .git.
    if (!type || !/^(\/[\w-][\w.-]*)+$/.test(name)) return res.writeHead(404, headers).end();
    fs.readFile(path.join(ROOT, name), (error, body) =>
      error
        ? res.writeHead(404, headers).end()
        : res.writeHead(200, { ...headers, 'content-type': type }).end(body),
    );
  });
  server.listen(0, '127.0.0.1', () =>
    fs.writeFileSync(path.join(DIR, 'port'), String(server.address().port)),
  );
}

const chromePath = () =>
  [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].find((file) => file && fs.existsSync(file)) ?? fail('Chrome not found. Set CHROME_PATH.');

async function launch() {
  if (args[0] && args[0] !== '--live') fail(HELP);
  if (fs.existsSync(STATE)) fail(`Run "${run}" already exists. Use another name, or: stop`);
  const chrome = chromePath();
  // Old evidence under the same name would mix two runs.
  if (fs.existsSync(EVIDENCE)) fail(`Evidence exists in ${EVIDENCE}. Use another run name.`);
  fs.mkdirSync(EVIDENCE, { recursive: true });
  const state = { size: [1280, 900] };
  if (args[0] === '--live') state.url = LIVE;
  else {
    const portFile = path.join(DIR, 'port');
    const server = spawn(process.execPath, [SELF, run, 'serve'], { detached: true, stdio: 'ignore' });
    server.unref();
    writeState(Object.assign(state, { serverPid: server.pid }));
    state.port = +(await until(
      () => fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8'),
      10,
      'Server did not start',
    ));
    state.url = `http://127.0.0.1:${state.port}/`;
  }
  writeState(state);
  const log = fs.openSync(CHROME_LOG, 'a');
  const browser = spawn(
    chrome,
    [
      '--headless=new',
      `--user-data-dir=${PROFILE}`,
      '--remote-debugging-port=0',
      '--enable-logging=stderr',
      '--no-first-run',
      '--mute-audio',
      '--disable-background-timer-throttling',
      state.url,
    ],
    { detached: true, stdio: ['ignore', log, log] },
  );
  browser.unref();
  writeState(Object.assign(state, { chromePid: browser.pid }));
  const active = path.join(PROFILE, 'DevToolsActivePort');
  state.debug = await until(
    () => fs.existsSync(active) && fs.readFileSync(active, 'utf8').split('\n')[0],
    20,
    `Chrome did not start. See ${CHROME_LOG}`,
  );
  writeState(state);
  await withPage((page) => page.ready());
  return `READY ${run} ${state.url}\nevidence: ${EVIDENCE}`;
}

async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error('Cannot connect to Chrome'));
  });
  let id = 0;
  const waiting = new Map();
  socket.onmessage = ({ data }) => {
    const reply = JSON.parse(data);
    const job = waiting.get(reply.id);
    waiting.delete(reply.id);
    if (reply.error) job?.reject(new Error(reply.error.message));
    else job?.resolve(reply.result);
  };
  socket.onclose = () => waiting.forEach((job) => job.reject(new Error('Chrome closed')));
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      waiting.set(++id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  return { send, close: () => socket.close() };
}

async function withPage(use) {
  const { debug, url, size } = readState();
  const target = await until(
    async () => {
      const list = await fetch(`http://127.0.0.1:${debug}/json`).then((r) => r.json());
      return list.find((t) => t.type === 'page' && t.url.startsWith(url));
    },
    10,
    'App page not found',
  );
  const { send, close } = await connect(target.webSocketDebuggerUrl);
  const evaluate = async (fn, ...values) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression: `(${fn})(...${JSON.stringify(values)})`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) fail(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const mouse = (type, [x, y], buttons) =>
    send('Input.dispatchMouseEvent', { type, x, y, buttons, button: 'left', clickCount: 1 });
  const page = {
    send,
    evaluate,
    mouse,
    async click(point) {
      await mouse('mouseMoved', point, 0);
      await mouse('mousePressed', point, 1);
      await mouse('mouseReleased', point, 0);
    },
    ready: () =>
      until(
        () => evaluate(() => document.readyState === 'complete' && !!document.querySelector('#nav button')),
        15,
        'App did not render its menu',
      ),
  };
  try {
    // Chrome drops the emulated viewport when a client disconnects, so every command sets it.
    await send('Emulation.setDeviceMetricsOverride', {
      width: size[0],
      height: size[1],
      deviceScaleFactor: 1,
      mobile: false,
    });
    return await use(page);
  } finally {
    close();
  }
}

function findButton(name) {
  const words = (el) => [...el.childNodes].map((n) => (n.nodeType === 3 ? n.data : words(n))).join(' ');
  const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const all = [...document.querySelectorAll('button,summary')]
    .filter((el) => el.checkVisibility())
    .map((el) => ({ el, name: plain(el.getAttribute('aria-label') ?? words(el)) }));
  const exact = all.filter((x) => x.name === plain(name));
  const found = exact.length ? exact : all.filter((x) => x.name.includes(plain(name)));
  if (found.length !== 1)
    return { error: `${found.length} buttons match "${name}". Visible: ${all.map((x) => x.name).join(' | ')}` };
  const { el } = found[0];
  if (el.disabled) return { error: `"${name}" is disabled` };
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  const point = [r.x + r.width / 2, r.y + r.height / 2];
  if (!el.contains(document.elementFromPoint(...point))) return { error: `"${name}" is covered` };
  return { point };
}

function findSquares(move) {
  const board = document.querySelector('#bd');
  if (!board) return { error: 'No playable board on this screen' };
  if (!board.querySelector(`[data-p=${move.slice(0, 2)}]`))
    return { error: `No piece on ${move.slice(0, 2)}` };
  board.scrollIntoView({ block: 'center' });
  const r = board.getBoundingClientRect();
  // The first label is the top-left rank: 8 from White's side, 1 from Black's.
  const flipped = board.querySelector('text').textContent === '1';
  const points = [move.slice(0, 2), move.slice(2, 4)].map((q) => {
    const x = 'abcdefgh'.indexOf(q[0]);
    const y = 8 - q[1];
    return [r.x + (((flipped ? 7 - x : x) + 0.5) * r.width) / 8, r.y + (((flipped ? 7 - y : y) + 0.5) * r.height) / 8];
  });
  if (points.some((p) => !board.contains(document.elementFromPoint(...p))))
    return { error: 'The board is partly outside the viewport or covered. Use a taller size.' };
  return { points };
}

function describe() {
  const text = (el) => el.textContent.replace(/\s+/g, ' ').trim();
  const words = (el) => [...el.childNodes].map((n) => (n.nodeType === 3 ? n.data : words(n))).join(' ');
  const label = (el) => el.getAttribute('aria-label') ?? words(el).replace(/\s+/g, ' ').trim();
  const board = document.querySelector('#bd');
  const lines = [`route: ${location.hash}`];
  if (board) {
    const flipped = board.querySelector('text').textContent === '1';
    const pieces = {};
    for (const use of board.querySelectorAll('[data-p]')) {
      const [color, type] = use.getAttribute('href').slice(1);
      pieces[use.dataset.p] = color === 'w' ? type.toUpperCase() : type;
    }
    lines.push(`board (${flipped ? 'Black' : 'White'} at the bottom):`);
    for (let rank = 8; rank; rank--)
      lines.push(`  ${rank} ${[...'abcdefgh'].map((f) => pieces[f + rank] ?? '.').join(' ')}`);
    lines.push('    a b c d e f g h');
  }
  const message = document.querySelector('#msg');
  if (message) lines.push(`message [${message.className}]: ${text(message)}`);
  const walker = document.createTreeWalker(document.querySelector('#m'), NodeFilter.SHOW_TEXT);
  let shown = '';
  let last = {};
  while (walker.nextNode()) {
    const { parentElement: el, data } = walker.currentNode;
    if (el.closest('svg') || !el.checkVisibility()) continue;
    // Chess notation sits in its own span inside a sentence: "Tg8" + "#".
    const notation = el.closest('.nt');
    const parent = notation?.parentElement ?? el;
    shown += (parent === last.parent && (notation || last.notation) ? '' : ' ') + data;
    last = { parent, notation };
  }
  lines.push(`text: ${shown.replace(/\s+/g, ' ').trim()}`);
  const buttons = [...document.querySelectorAll('button')].filter((b) => b.checkVisibility());
  lines.push(
    `buttons: ${buttons.map((b) => label(b) + (b.disabled ? ' (disabled)' : '')).join(' | ')}`,
  );
  lines.push(`saved keys: ${Object.keys(localStorage).join(', ') || 'none'}`);
  return lines.join('\n');
}

const SIZES =
  '320x568 360x640 390x844 430x932 480x320 568x320 740x360 844x390 896x414 768x1024 1024x768 1280x720 1366x768 1920x1080 2560x1440';
const PLAY_CONTROLS = ['lv', 'Joc nou: alb', 'Joc nou: negru'];

// What a student cannot see without scrolling. The menu covers the bottom of the page when it is fixed.
function layoutProblems(names) {
  scrollTo(0, 0);
  const nav = document.querySelector('nav');
  const covered = nav.checkVisibility() && getComputedStyle(nav).position === 'fixed';
  const bottom = covered ? nav.getBoundingClientRect().top : innerHeight;
  const hidden = (el) => {
    const r = el.getBoundingClientRect();
    return !r.width || r.top < -1 || r.left < -1 || r.bottom > bottom + 1 || r.right > innerWidth + 1;
  };
  const board = document.querySelector('#bd');
  const problems = [];
  if (hidden(board)) problems.push('board is cut');
  const share = board.getBoundingClientRect().width / Math.min(innerWidth, innerHeight);
  if (share < 0.6) problems.push(`board takes only ${Math.round(share * 100)}% of the short side`);
  if (hidden(document.querySelector('#msg'))) problems.push('message is cut');
  if (document.documentElement.scrollWidth > innerWidth) problems.push('page scrolls sideways');
  // A button has its text as its name, and a list has its id.
  const controls = [...document.querySelectorAll('main button, main select')];
  for (const name of names) {
    const control = controls.find((c) => c.id === name || c.textContent.trim() === name);
    if (!control || hidden(control)) problems.push(`"${name}" is cut`);
  }
  return problems;
}

const checked = (found) => (found.error ? fail(found.error) : found);
const checkMove = (move) =>
  /^([a-h][1-8]){2}$/.test(move ?? '') ? move : fail('Give a move such as e2e4');

const errorLines = () =>
  fs
    .readFileSync(CHROME_LOG, 'utf8')
    .split('\n')
    .filter((line) => /:CONSOLE[:(]/.test(line) && line.includes('Uncaught'));

// Chrome gives its children the profile folder too, and no other program has this run's folder.
function chromePids() {
  const [file, list] =
    process.platform === 'win32'
      ? [
          'powershell',
          [
            '-NoProfile',
            '-Command',
            '[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.CommandLine)" }',
          ],
        ]
      : ['ps', ['-A', '-ww', '-o', 'pid=,args=']];
  return execFileSync(file, list, { encoding: 'utf8', maxBuffer: 1e8 })
    .split('\n')
    .filter((line) => line.includes('--user-data-dir') && line.includes(PROFILE))
    .map((line) => parseInt(line, 10));
}

const serverIsOurs = ({ port }) =>
  fetch(`http://127.0.0.1:${port}/`)
    .then((r) => r.headers.get('x-verify-run') === run)
    .catch(() => false);

async function doctor() {
  const state = readState();
  const lines = state.port
    ? [`${(await serverIsOurs(state)) ? 'OK  ' : 'FAIL'} server on port ${state.port} belongs to this run`]
    : [];
  const info = await withPage((page) =>
    page.evaluate(() => {
      const urls = [...document.querySelectorAll('script[src], link[rel=stylesheet]')]
        .map((tag) => new URL(tag.src || tag.href))
        .filter((url) => url.origin === location.origin);
      return {
        menu: document.querySelectorAll('#nav button').length,
        loaded: performance.timeOrigin,
        urls: urls.map((url) => url.href),
      };
    }),
  ).catch((error) => ({ error: error.message }));
  if (info.error) return [...lines, `FAIL page: ${info.error}`].join('\n');
  lines.push(`${info.menu === 6 ? 'OK  ' : 'FAIL'} page shows ${info.menu} of 6 menu buttons`);
  const local = (url) => path.join(ROOT, url.slice(state.url.length).replace(/\?.*/, '') || 'index.html');
  const urls = [state.url, ...info.urls];
  if (state.port) {
    const stale = urls.map(local).filter((f) => !fs.existsSync(f) || fs.statSync(f).mtimeMs > info.loaded);
    lines.push(
      stale.length
        ? `FAIL page is older than ${stale.map((f) => path.basename(f)).join(', ')}. Use: reload`
        : 'OK   page runs the current files',
    );
  } else {
    // The deploy job changes only the version, and Windows checkouts have CRLF.
    const plain = (text) => text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\?v=\w+/g, '');
    const same = await Promise.all(
      urls.map(async (url) => {
        const response = await fetch(url);
        const file = local(url);
        return response.ok && fs.existsSync(file) && plain(await response.text()) === plain(fs.readFileSync(file, 'utf8'));
      }),
    );
    const different = urls.filter((_, i) => !same[i]).map((url) => path.basename(local(url)));
    lines.push(
      different.length
        ? `FAIL site differs from this checkout in ${different.join(', ')}`
        : 'OK   site has the same files as this checkout',
    );
    if (info.urls.some((url) => url.endsWith('?v=dev')))
      lines.push('FAIL site still has ?v=dev. Users could get old cached files.');
  }
  const errors = errorLines().length;
  lines.push(errors ? `WARN ${errors} uncaught exceptions. Use: errors` : 'OK   no uncaught exceptions');
  return lines.join('\n');
}

async function stop() {
  const state = readState();
  if (state.debug)
    try {
      const { webSocketDebuggerUrl } = await fetch(
        `http://127.0.0.1:${state.debug}/json/version`,
      ).then((r) => r.json());
      const browser = await connect(webSocketDebuggerUrl);
      await browser.send('Browser.close').catch(() => {});
      browser.close();
    } catch {
      console.error('Chrome did not answer; checking its processes.');
    }
  const closed = (seconds) =>
    until(() => !chromePids().length, seconds, `Chrome with the profile ${PROFILE} is still running.`);
  // On a busy computer Chrome can need longer than this, and its children can outlive it.
  await closed(10).catch(async () => {
    for (const pid of chromePids())
      try {
        process.kill(pid, 'SIGKILL');
      } catch {
        // It is closing already. The next check reports it if it stays.
      }
    // A busy Windows removes ended processes slowly, one after another. It took 75 s in a test.
    await closed(180);
  });
  // A reused pid could belong to another program, so check the server first.
  if (state.port && (await serverIsOurs(state))) process.kill(state.serverPid);
  let problem;
  await until(
    () => {
      try {
        fs.rmSync(PROFILE, { recursive: true, force: true });
        return true;
      } catch (error) {
        problem = error;
      }
    },
    20,
    `Cannot remove ${PROFILE}`,
  ).catch((error) => fail(`${error.message}: ${problem.message}`));
  fs.rmSync(path.join(DIR, 'port'), { force: true });
  fs.rmSync(STATE);
  return `STOPPED ${run}\nevidence kept: ${EVIDENCE}`;
}

const KEYS = {
  Tab: 9,
  Enter: 13,
  Space: 32,
  ArrowLeft: 37,
  ArrowUp: 38,
  ArrowRight: 39,
  ArrowDown: 40,
};

const commands = {
  launch,
  doctor,
  stop,
  errors: () => errorLines().join('\n') || 'none',
  size: () => {
    const size = /^(\d+)x(\d+)$/.exec(args[0])?.slice(1).map(Number) ?? fail('Give a size such as 390x844');
    writeState({ ...readState(), size });
    return `viewport ${args[0]}`;
  },
  click: () =>
    withPage(async (page) => {
      await page.click(checked(await page.evaluate(findButton, args.join(' '))).point);
      return page.evaluate(describe);
    }),
  move: () =>
    withPage(async (page) => {
      const { points } = checked(await page.evaluate(findSquares, checkMove(args[0])));
      await page.click(points[0]);
      await page.click(points[1]);
      return page.evaluate(describe);
    }),
  drag: () =>
    withPage(async (page) => {
      const [from, to] = checked(await page.evaluate(findSquares, checkMove(args[0]))).points;
      await page.mouse('mouseMoved', from, 0);
      await page.mouse('mousePressed', from, 1);
      await page.mouse('mouseMoved', [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], 1);
      await page.mouse('mouseMoved', to, 1);
      await page.mouse('mouseReleased', to, 0);
      return page.evaluate(describe);
    }),
  key: () =>
    withPage(async (page) => {
      const [name, times = 1] = args;
      const windowsVirtualKeyCode = KEYS[name] ?? fail(`Keys: ${Object.keys(KEYS).join(', ')}`);
      const text = { Enter: '\r', Space: ' ' }[name];
      const event = { key: name === 'Space' ? ' ' : name, code: name, windowsVirtualKeyCode };
      for (let i = 0; i < +times; i++) {
        await page.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', text, ...event });
        await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
      }
      return page.evaluate(describe);
    }),
  'focus-board': () =>
    withPage((page) =>
      page.evaluate(() => {
        document.querySelector('#bd').focus();
        return `focused: ${document.activeElement.getAttribute('aria-label')}`;
      }),
    ),
  wait: () =>
    withPage(async (page) => {
      const [text, seconds = 10] = args;
      if (!text) fail('Give the text to wait for');
      await until(
        () => page.evaluate((t) => document.querySelector('#m').textContent.includes(t), text),
        +seconds,
        `Timed out after ${seconds} s waiting for "${text}"`,
      );
      return page.evaluate(describe);
    }),
  state: () => withPage((page) => page.evaluate(describe)),
  storage: () =>
    withPage(async (page) => `${args[0]} = ${await page.evaluate((k) => localStorage.getItem(k), args[0])}`),
  shot: () =>
    withPage(async (page) => {
      if (!/^[\w-]+$/.test(args[0] ?? '')) fail('Give a name with letters, digits, - or _');
      // The slide animation lasts 220 ms.
      await sleep(300);
      const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
      const file = path.join(EVIDENCE, `${args[0]}.png`);
      fs.writeFileSync(file, data, 'base64');
      return file;
    }),
  layout: () =>
    withPage(async (page) => {
      const lines = [];
      for (const [screen, route, path, names] of [
        ['play', 'joaca', [], PLAY_CONTROLS],
        ['training', 'acasa', ['.hero .go'], ['Ajutor']],
        ['lesson', 'lectii', ['main .row', '[data-a=demo]'], []],
      ]) {
        await page.evaluate((r) => void (location.hash = r), route);
        for (const selector of [...path, '#bd'])
          await until(
            () =>
              page.evaluate((s) => {
                const el = document.querySelector(s);
                if (el && s !== '#bd') el.click();
                return !!el;
              }, selector),
            5,
            `No ${selector} on the ${screen} screen`,
          );
        for (const size of SIZES.split(' ')) {
          const [width, height] = size.split('x').map(Number);
          await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
          // The slide animation lasts 220 ms.
          await sleep(300);
          const problems = await page.evaluate(layoutProblems, names);
          lines.push(`${problems.length ? 'FAIL' : 'OK  '} ${screen} ${size} ${problems.join(', ')}`.trimEnd());
        }
      }
      return lines.join('\n');
    }),
  open: () =>
    withPage(async (page) => {
      await page.send('Page.navigate', { url: `${readState().url}#${args[0] ?? ''}` });
      await page.ready();
      return page.evaluate(describe);
    }),
  reload: () =>
    withPage(async (page) => {
      const before = await page.evaluate(() => performance.timeOrigin);
      await page.send('Page.reload');
      await until(
        () => page.evaluate(() => performance.timeOrigin).then((t) => t !== before, () => false),
        15,
        'Page did not reload',
      );
      await page.ready();
      return page.evaluate(describe);
    }),
};

if (command === 'serve') serve();
else {
  const record = (text) => {
    if (fs.existsSync(EVIDENCE))
      fs.appendFileSync(
        path.join(EVIDENCE, 'transcript.log'),
        `[${new Date().toISOString()}] $ ${[command, ...args].join(' ')}\n${text}\n\n`,
      );
  };
  try {
    const output = await (commands[command] ?? (() => fail(HELP)))();
    record(output);
    console.log(output);
    if (['doctor', 'layout'].includes(command) && output.includes('FAIL')) process.exitCode = 1;
  } catch (error) {
    record(`ERROR ${error.message}`);
    console.error(`ERROR ${error.message}`);
    process.exitCode = 1;
  }
}
