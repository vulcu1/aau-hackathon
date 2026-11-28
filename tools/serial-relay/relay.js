// Background relay: Mira (localhost) asks for the board's Serial output, and this
// worker reads it from the Velxio tabs in the same browser profile.
const VELXIO_TABS = ['https://velxio.dev/*'];
const TAB_TIMEOUT_MS = 1500;
const injectedTabs = new Set();

// A sleeping or frozen tab must not hold up the others.
const withTimeout = (promise) => Promise.race([
  promise,
  new Promise((resolve) => setTimeout(() => resolve(null), TAB_TIMEOUT_MS)),
]);

async function inject(tabId) {
  // Tabs opened before the extension was installed or reloaded have no reader yet.
  if (injectedTabs.has(tabId)) return false;
  injectedTabs.add(tabId);
  try {
    await chrome.scripting.executeScript({ target: { tabId }, world: 'MAIN', files: ['velxio-hook.js'] });
    await chrome.scripting.executeScript({ target: { tabId }, files: ['velxio.js'] });
    return true;
  } catch {
    return false;
  }
}

async function readTab(tabId) {
  try {
    return await chrome.tabs.sendMessage(tabId, { type: 'read-serial' });
  } catch {
    if (!(await inject(tabId))) return null;
    try {
      return await chrome.tabs.sendMessage(tabId, { type: 'read-serial' });
    } catch {
      return null;
    }
  }
}

// Follow the board that is running, then a live simulator stream, then the most recent output.
const rank = (reply) => [reply.running === true ? 1 : 0, reply.source === 'socket' && reply.socketOpen ? 1 : 0, reply.updatedAt || 0];
const before = (a, b) => {
  const [x, y] = [rank(a), rank(b)];
  for (let i = 0; i < x.length; i += 1) if (x[i] !== y[i]) return y[i] - x[i];
  return 0;
};

async function readSerial() {
  const tabs = await chrome.tabs.query({ url: VELXIO_TABS });
  const replies = (await Promise.all(tabs.map(({ id }) => withTimeout(readTab(id))))).filter(Boolean).sort(before);
  const top = replies[0] ?? null;
  const hasText = (reply) => typeof reply?.text === 'string' && reply.text.length > 0;
  // A running board without visible output (Serial panel closed) outranks an old run in a
  // stopped tab, so Mira asks for the panel instead of showing the old run.
  const best = top?.running === true && !hasText(top) ? null : replies.find(hasText) ?? null;
  const shown = best ?? top;
  return {
    text: best?.text ?? null,
    source: best?.source ?? null,
    tabs: tabs.length,
    responding: replies.length,
    panel: shown ? Boolean(shown.panel) : false,
    running: shown?.running ?? null,
  };
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== 'get-serial' || !sender.url) return;
  const source = new URL(sender.url);
  if (source.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(source.hostname)) return;
  readSerial().then(respond, () => respond({ text: null, tabs: 0, responding: 0, error: 'read-failed' }));
  return true;
});

chrome.runtime.onInstalled.addListener(async () => {
  const tabs = await chrome.tabs.query({ url: VELXIO_TABS });
  await Promise.all(tabs.map(({ id }) => inject(id)));
});
