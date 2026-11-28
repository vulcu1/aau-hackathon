chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== 'get-replay' || !sender.url) return;
  const source = new URL(sender.url);
  if (source.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(source.hostname)) return;

  async function readReplay() {
    const tabs = await chrome.tabs.query({ url: ['https://velxio.dev/editor', 'https://velxio.dev/editor/*'] });
    const candidates = await Promise.all(tabs.map(({ id }) =>
      chrome.tabs.sendMessage(id, { type: 'read-replay' }).catch(() => null)));
    const snapshots = candidates.filter((candidate) => typeof candidate?.status === 'string');
    return snapshots.length === 1 ? snapshots[0] : null;
  }

  readReplay().then(respond, () => respond(null));
  return true;
});
