import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { parseSerialSession } from '../src/board/serial.js';

const script = (name) => readFileSync(new URL(`../../tools/serial-relay/${name}.js`, import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../../tools/serial-relay/manifest.json', import.meta.url), 'utf8'));
const BOOT = 'Serial scenario started. O.1.09 is empty and reserved for Group 7. Send r to replay.\n';
const SIM_URL = 'wss://velxio.dev/simulation/ws/abc%3A%3Asense';
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const serialOutput = (data) => JSON.stringify({ type: 'serial_output', data: { data, uart: 0 } });

// A Velxio tab: page document, the page's WebSocket, the canvas status dot, and the two extension scripts.
function velxioTab({ panel = null, status = 'running', withReader = true, frozen = false } = {}) {
  const document = new EventTarget();
  const tab = { panel, status };
  document.querySelectorAll = (selector) => (selector === 'pre' && tab.panel != null ? [{ textContent: tab.panel }] : []);
  document.querySelector = (selector) => (selector === `.status-dot.${tab.status}` ? {} : null);
  class NativeSocket extends EventTarget {
    constructor(url) {
      super();
      this.url = url;
    }

    receive(data) {
      this.dispatchEvent(Object.assign(new Event('message'), { data }));
    }

    close() {
      this.dispatchEvent(new Event('close'));
    }
  }
  const page = { WebSocket: NativeSocket, document, CustomEvent };
  page.window = page;
  let onRead = null;
  const extensionId = 'mira-extension';
  tab.install = () => {
    runInNewContext(script('velxio-hook'), page);
    runInNewContext(script('velxio'), {
      document, Date, setInterval: () => 0,
      chrome: { runtime: { id: extensionId, onMessage: { addListener: (fn) => { onRead = fn; } } } },
    });
  };
  if (withReader) tab.install();
  tab.page = page;
  tab.open = () => new page.WebSocket(SIM_URL);
  tab.read = (message) => {
    if (frozen) return new Promise(() => {});
    if (!onRead) return Promise.reject(new Error('Could not establish connection. Receiving end does not exist.'));
    return new Promise((resolve) => onRead(message, { id: extensionId }, resolve));
  };
  return tab;
}

function relayWith(tabs, { injected = [] } = {}) {
  let onRequest = null;
  runInNewContext(script('relay'), {
    URL, setTimeout,
    chrome: {
      runtime: { onMessage: { addListener: (fn) => { onRequest = fn; } }, onInstalled: { addListener: () => {} } },
      tabs: {
        query: async ({ url }) => {
          assert.deepEqual(Array.from(url), ['https://velxio.dev/*']);
          return tabs.map((_, id) => ({ id }));
        },
        sendMessage: async (id, message) => tabs[id].read(message),
      },
      scripting: {
        executeScript: async ({ target, world, files }) => {
          injected.push([target.tabId, world ?? 'ISOLATED', ...files]);
          if (files.includes('velxio.js')) tabs[target.tabId].install();
        },
      },
    },
  });
  return { request: (url = 'http://localhost:5173/') => new Promise((resolve) => onRequest({ type: 'get-serial' }, { url }, resolve)) };
}

function miraPage(relay, { origin = 'http://localhost:5173', runtimeId = 'mira-extension', failure = null } = {}) {
  const messages = [];
  let onMessage = null;
  const window = {
    addEventListener: (_type, listener) => { onMessage = listener; },
    // JSON copy: objects from the vm sandbox have a different prototype (as with structured clone).
    postMessage: (message, target) => { if (target === origin) messages.push(JSON.parse(JSON.stringify(message))); },
  };
  const chrome = { runtime: { id: runtimeId, sendMessage: async () => {
    if (failure) throw new Error(failure);
    return relay.request(`${origin}/`);
  } } };
  runInNewContext(script('mira'), { window, location: { origin }, chrome, globalThis: { chrome }, setTimeout });
  return {
    messages,
    ask: async () => {
      await onMessage({ source: window, origin, data: { type: 'mira:request-velxio-serial' } });
      await flush();
      return messages.at(-1);
    },
  };
}

test('the manifest reads every Velxio address, including language versions, plus the server-mode stream', () => {
  const [hook, reader, mira] = manifest.content_scripts;
  assert.deepEqual(hook, { matches: ['https://velxio.dev/*'], js: ['velxio-hook.js'], world: 'MAIN', run_at: 'document_start' });
  assert.deepEqual(reader.matches, ['https://velxio.dev/*']);
  assert.deepEqual(mira.matches, ['http://localhost/*', 'http://127.0.0.1/*']);
  assert.ok(manifest.permissions.includes('scripting'));
});

test('Mira reads the XIAO Serial panel and reports whether Velxio is running', async () => {
  const tab = velxioTab({ panel: `ESP-ROM:esp32s3\n${BOOT}O.1.09 occupancy=EMPTY\nPossible no-show. Reminder to Group 7. Grace period is 5 seconds.\n` });
  const mira = miraPage(relayWith([tab]));
  assert.deepEqual(mira.messages[0], { type: 'mira:velxio-serial', ready: true });
  let reply = await mira.ask();
  assert.deepEqual({ ...reply, text: reply.text.slice(0, 24) }, {
    type: 'mira:velxio-serial', text: 'Serial scenario started.', source: 'panel', tabs: 1, responding: 1, panel: true, running: true,
  });
  assert.equal(parseSerialSession(reply.text).booking, 'grace');

  tab.panel += 'O.1.09 released after an empty grace period. Lena can send c to claim.\n';
  reply = await mira.ask();
  assert.equal(parseSerialSession(reply.text).booking, 'released');

  // Closing the panel or stopping the board is reported, so Mira can pause claims.
  tab.panel = null;
  reply = await mira.ask();
  assert.deepEqual([reply.text, reply.panel, reply.running], [null, false, true]);
  tab.status = 'stopped';
  assert.equal((await mira.ask()).running, false);
});

test('in Velxio server mode the simulator stream works with the panel closed and tracks reruns', async () => {
  const tab = velxioTab();
  const mira = miraPage(relayWith([tab]));
  const socket = tab.open();
  assert.ok(socket instanceof tab.page.WebSocket, 'Velxio still gets a real WebSocket');
  socket.receive(serialOutput('ESP-ROM:esp32s3\n' + BOOT.slice(0, 20)));
  socket.receive(serialOutput(BOOT.slice(20) + 'O.1.09 occupancy=EMPTY\nPossible no-show. Remin'));
  socket.receive(JSON.stringify({ type: 'gpio_change', data: { pin: 21, state: 1 } }));
  socket.receive('not json serial_output');
  let reply = await mira.ask();
  assert.equal(reply.source, 'socket');
  assert.ok(reply.text.startsWith('Serial scenario started.'));
  assert.equal(parseSerialSession(reply.text).booking, 'reserved');
  socket.receive(serialOutput('der to Group 7. Grace period is 5 seconds.\n'));
  assert.equal(parseSerialSession((await mira.ask()).text).booking, 'grace');

  // Stop and Run opens a new simulator connection: Mira follows the new run.
  socket.close();
  const rerun = tab.open();
  rerun.receive(serialOutput(BOOT));
  assert.equal((await mira.ask()).text, BOOT);
  // Other WebSockets on the page are ignored.
  const other = new tab.page.WebSocket('wss://velxio.dev/collab');
  other.receive(serialOutput('Nexus O.1.09 | RELEASED | occupancy=EMPTY | input=replay\n'));
  assert.equal((await mira.ask()).text, BOOT);
});

test('a complete panel run beats a stream that started mid-run', async () => {
  const tab = velxioTab({ panel: `${BOOT}Possible no-show. Reminder to Group 7. Grace period is 5 seconds.\n` });
  const mira = miraPage(relayWith([tab]));
  tab.open().receive(serialOutput('O.1.09 released after an empty grace period.\n'));
  tab.panel += 'O.1.09 released after an empty grace period. Lena can send c to claim.\n';
  const reply = await mira.ask();
  assert.equal(reply.source, 'panel');
  assert.equal(parseSerialSession(reply.text).booking, 'released');
});

test('older tabs get a reader, a running board beats a stopped one, and a frozen tab cannot block the relay', async () => {
  const injected = [];
  const stopped = velxioTab({ panel: `${BOOT}Nexus O.1.09 | CLAIMED (Lena) | occupancy=EMPTY | input=replay\n`, status: 'stopped', withReader: false });
  const frozen = velxioTab({ frozen: true });
  const live = velxioTab({ panel: `${BOOT}O.1.09 occupancy=EMPTY\n` });
  const mira = miraPage(relayWith([stopped, frozen, live], { injected }));
  const reply = await mira.ask();
  assert.deepEqual(injected, [[0, 'MAIN', 'velxio-hook.js'], [0, 'ISOLATED', 'velxio.js']]);
  assert.deepEqual([reply.tabs, reply.responding, reply.running], [3, 2, true]);
  assert.equal(parseSerialSession(reply.text).booking, 'reserved');
  await mira.ask();
  assert.equal(injected.length, 2, 'A tab is injected at most once');
});

test('Mira gets a diagnostic reply when Velxio is missing, the relay fails, or the extension was reloaded', async () => {
  const empty = miraPage(relayWith([]));
  assert.deepEqual(await empty.ask(), { type: 'mira:velxio-serial', text: null, source: null, tabs: 0, responding: 0, panel: false, running: null });

  const idle = miraPage(relayWith([velxioTab({ status: 'stopped' })]));
  assert.deepEqual(await idle.ask(), { type: 'mira:velxio-serial', text: null, source: null, tabs: 1, responding: 1, panel: false, running: false });

  const reloaded = miraPage(null, { runtimeId: undefined, failure: 'Extension context invalidated.' });
  assert.deepEqual(await reloaded.ask(), { type: 'mira:velxio-serial', text: null, error: 'extension-reloaded' });
  const transient = miraPage(null, { failure: 'The message port closed before a response was received.' });
  assert.deepEqual(await transient.ask(), { type: 'mira:velxio-serial', text: null, error: 'read-failed' });

  const relay = relayWith([velxioTab()]);
  assert.equal(await Promise.race([relay.request('https://example.com/'), flush().then(() => 'ignored')]), 'ignored');
});

test('pressing Run again shows no old state: the ROM banner starts a new run', async () => {
  const oldRun = `ESP-ROM:esp32s3-20210327\n${BOOT}Nexus O.1.09 | CONFIRMED (Group 7) | occupancy=OCCUPIED | input=replay\n`;
  const tab = velxioTab({ panel: oldRun });
  const mira = miraPage(relayWith([tab]));
  assert.equal(parseSerialSession((await mira.ask()).text).booking, 'confirmed');
  // Velxio keeps the old output in the panel when the board restarts.
  tab.panel = `${oldRun}ESP-ROM:esp32s3-20210327\nentry 0x403c88b8\nNexus | Ask the Room | O.1.09\n`;
  let reply = await mira.ask();
  assert.ok(reply.text.startsWith('ESP-ROM:'));
  assert.equal(parseSerialSession(reply.text), null);
  tab.panel += BOOT;
  reply = await mira.ask();
  assert.equal(parseSerialSession(reply.text).booking, 'reserved');
});

test('a running board with the Serial panel closed outranks an old run in a stopped tab', async () => {
  const stopped = velxioTab({ panel: `${BOOT}Nexus O.1.09 | CLAIMED (Lena) | occupancy=EMPTY | input=replay\n`, status: 'stopped' });
  const running = velxioTab({ panel: null, status: 'running' });
  const reply = await miraPage(relayWith([stopped, running])).ask();
  assert.deepEqual([reply.text, reply.running, reply.panel], [null, true, false]);
});

test('pressing Run hides the previous run even before the new boot banner appears', async () => {
  const oldRun = `${BOOT}Nexus O.1.09 | CONFIRMED (Group 7) | occupancy=OCCUPIED | input=replay\n`;
  const tab = velxioTab({ panel: oldRun, status: 'stopped' });
  const mira = miraPage(relayWith([tab]));
  let reply = await mira.ask();
  assert.deepEqual([reply.running, parseSerialSession(reply.text).booking], [false, 'confirmed']);
  // Run: the status dot turns to running while the panel still shows only the old run.
  tab.status = 'running';
  reply = await mira.ask();
  assert.deepEqual([reply.text, reply.panel, reply.running], [null, true, true]);
  tab.panel += 'ESP-ROM:esp32s3-20210327\n';
  assert.equal(parseSerialSession((await mira.ask()).text), null);
  tab.panel += BOOT;
  assert.equal(parseSerialSession((await mira.ask()).text).booking, 'reserved');
  // If Velxio clears the panel, the cut is dropped.
  tab.panel = BOOT;
  assert.equal(parseSerialSession((await mira.ask()).text).booking, 'reserved');
});
