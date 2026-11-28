import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { parseSerialSnapshot } from '../src/board/serial.js';

const script = (name) => readFileSync(new URL(`../../tools/serial-relay/${name}.js`, import.meta.url), 'utf8');
const boot = 'Serial scenario started. O.1.09 is empty and reserved for Group 7.';
const start = 'Demo 1 of 2: An empty reserved room. Prerecorded camera input.';
const claimed = 'Nexus O.1.09 | CLAIMED (Lena) | occupancy=EMPTY | input=replay';
const kept = 'Nexus O.1.09 | CONFIRMED (Group 7) | occupancy=OCCUPIED | input=replay';
const editorUrls = ['https://velxio.dev/editor', 'https://velxio.dev/editor/*'];

test('the relay sends only the latest replay snapshot from Velxio to Mira', async () => {
  const manifest = JSON.parse(readFileSync(new URL('../../tools/serial-relay/manifest.json', import.meta.url), 'utf8'));
  assert.deepEqual(manifest.content_scripts.find(({ js }) => js.includes('velxio.js')).matches, editorUrls);
  let output = [boot, start, claimed].join('\n');
  let onRead;
  let onRequest;
  let queriedUrls;
  const sender = { id: 'mira-extension' };
  runInNewContext(script('velxio'), {
    chrome: { runtime: { id: sender.id, onMessage: { addListener: (fn) => { onRead = fn; } } } },
    document: { querySelectorAll: () => [{ textContent: output }] },
  });
  runInNewContext(script('relay'), {
    URL,
    chrome: {
      runtime: { onMessage: { addListener: (fn) => { onRequest = fn; } } },
      tabs: {
        query: async ({ url }) => {
          queriedUrls = Array.from(url);
          return [{ id: 1 }];
        },
        sendMessage: async (_id, message) => new Promise((resolve) => onRead(message, sender, resolve)),
      },
    },
  });
  const origin = 'http://localhost:5173';
  const browserMessages = [];
  let onMessage;
  const window = {
    addEventListener: (_event, listener) => { onMessage = listener; },
    postMessage: (message, destination) => browserMessages.push({ message, destination }),
  };
  runInNewContext(script('mira'), {
    window,
    location: { origin },
    chrome: {
      runtime: { sendMessage: async (message) => new Promise((resolve) => onRequest(message, { url: origin }, resolve)) },
    },
  });
  const request = { source: window, origin, data: { type: 'mira:request-velxio-replay' } };
  await onMessage(request);
  assert.deepEqual(queriedUrls, editorUrls);
  output += `\nDemo 2 of 2: Someone arrives.\nClaim refused.\n${kept}`;
  await onMessage(request);
  output += `\n${boot}`;
  await onMessage(request);
  assert.deepEqual(browserMessages.map(({ destination, message }) => [destination, parseSerialSnapshot(message.line).booking]), [
    [origin, 'claimed'], [origin, 'confirmed'],
  ]);
});
