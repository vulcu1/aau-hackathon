let awaitingReply = false;
window.addEventListener('message', async (event) => {
  if (event.source !== window || event.origin !== location.origin || event.data?.type !== 'mira:request-velxio-replay' || awaitingReply) return;
  awaitingReply = true;
  try {
    const reply = await chrome.runtime.sendMessage({ type: 'get-replay' });
    if (typeof reply?.status !== 'string') return;
    window.postMessage({ type: 'mira:velxio-replay-status', line: reply.status }, location.origin);
  } catch {
    // The app can keep running when the extension is reloaded or disabled.
  } finally {
    awaitingReply = false;
  }
});
