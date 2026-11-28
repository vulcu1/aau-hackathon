// Content script on local Mira pages. Announces the extension and forwards Mira's
// requests to the background relay. Every request gets a reply, so Mira can explain
// what is missing (no Velxio tab, Serial panel closed, board stopped, extension reloaded).
const REPLY_TIMEOUT_MS = 3000;
const post = (data) => window.postMessage({ type: 'mira:velxio-serial', ...data }, location.origin);
let awaitingReply = false;

const ask = () => Promise.race([
  chrome.runtime.sendMessage({ type: 'get-serial' }),
  new Promise((_, reject) => setTimeout(() => reject(new Error('Relay timed out')), REPLY_TIMEOUT_MS)),
]);

window.addEventListener('message', async (event) => {
  if (event.source !== window || event.origin !== location.origin || event.data?.type !== 'mira:request-velxio-serial' || awaitingReply) return;
  awaitingReply = true;
  try {
    const reply = await ask();
    post({
      text: typeof reply?.text === 'string' ? reply.text : null,
      source: reply?.source ?? null,
      tabs: Number(reply?.tabs) || 0,
      responding: Number(reply?.responding) || 0,
      panel: Boolean(reply?.panel),
      running: typeof reply?.running === 'boolean' ? reply.running : null,
      ...(reply?.error ? { error: String(reply.error) } : {}),
    });
  } catch (error) {
    // After the extension is reloaded, this old content script can no longer reach it.
    const reloaded = !globalThis.chrome?.runtime?.id || /context invalidated/i.test(String(error?.message));
    post({ text: null, error: reloaded ? 'extension-reloaded' : 'read-failed' });
  } finally {
    awaitingReply = false;
  }
});

post({ ready: true });
