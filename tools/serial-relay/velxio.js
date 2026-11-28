const replayMarker = 'Demo 1 of 2: An empty reserved room.';
const replayStatus = /^Nexus O\.1\.09 \| (?:RESERVED \(Group 7\)|GRACE PERIOD \(Group 7\)|CONFIRMED \(Group 7\)|RELEASED|CLAIMED \(Lena\)) \| occupancy=(?:EMPTY|OCCUPIED|UNKNOWN) \| input=replay$/;

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== 'read-replay' || sender.id !== chrome.runtime.id) return;
  const matches = [];
  for (const output of document.querySelectorAll('pre')) {
    const lines = output.textContent.split(/\r?\n/);
    const boot = lines.findLastIndex((line) => line.includes('Serial scenario started.'));
    const start = lines.findLastIndex((line) => line.startsWith(replayMarker));
    if (start < 0 || start < boot) continue;
    const status = lines.slice(start + 1).findLast((line) => replayStatus.test(line.trim()));
    if (status) matches.push(status.trim());
  }
  respond(matches.length === 1 ? { status: matches[0] } : null);
});
