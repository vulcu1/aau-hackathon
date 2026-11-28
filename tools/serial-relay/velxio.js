// Isolated content script on velxio.dev. Collects the board's Serial output for Mira.
//
// Sources, verified against Velxio's production bundle on 28 November 2026:
// - Serial monitor panel: Velxio runs the XIAO ESP32S3 Sense in an in-browser Web
//   Worker by default and shows its output in the Serial panel's <pre>. This is the
//   main source, so the panel must be open on the XIAO tab.
// - Simulator WebSocket (velxio-hook.js): only used when Velxio runs the board on its
//   server (QEMU mode, e.g. ?esp32sim=qemu). Then the panel can be closed.
// The reply also says whether Velxio shows the board as running (canvas status dot).
(() => {
  const BOOT = 'Serial scenario started.';
  const BOARD_TEXT = 'Nexus O.1.09';
  const LIMIT = 200_000;

  const ROM = 'ESP-ROM:';
  // The current run starts at the last boot line. Velxio keeps old output in the panel
  // when Run is pressed again, so a ROM banner after the last boot line means the board
  // rebooted and has not reached the firmware yet: return only the new run's text.
  const sessionOf = (text) => {
    const boot = text.lastIndexOf(BOOT);
    const rom = text.lastIndexOf(ROM);
    const at = rom > boot ? rom : boot;
    if (at < 0) return text.slice(-LIMIT);
    const lineStart = text.lastIndexOf('\n', at) + 1;
    return text.slice(lineStart).slice(-LIMIT);
  };

  const socket = { text: '', updatedAt: 0, open: false };
  document.addEventListener('mira-velxio-socket', (event) => {
    if (event.detail === 'close') {
      socket.open = false;
      return;
    }
    // A new simulator connection is a new run.
    socket.text = '';
    socket.open = true;
    socket.updatedAt = Date.now();
  });
  document.addEventListener('mira-velxio-serial', (event) => {
    if (typeof event.detail !== 'string') return;
    socket.text = sessionOf(socket.text + event.detail);
    socket.updatedAt = Date.now();
  });

  const panelText = () => {
    let best = '';
    for (const output of document.querySelectorAll('pre')) {
      const text = output.textContent || '';
      if (text.includes(BOOT) || text.includes(BOARD_TEXT) || text.includes(ROM)) best = text;
    }
    return best;
  };

  const running = () => {
    if (document.querySelector('.status-dot.running')) return true;
    if (document.querySelector('.status-dot.stopped')) return false;
    return null;
  };

  // Velxio keeps the previous run in the panel when Run is pressed again. When the status
  // dot turns from stopped to running, everything already in the panel belongs to the old run.
  let lastRunning = null;
  let runStartsAt = 0;
  const watchRun = () => {
    const now = running();
    const length = panelText().length;
    if (lastRunning === false && now === true) runStartsAt = length;
    if (length < runStartsAt) runStartsAt = 0; // The panel was cleared.
    lastRunning = now;
  };
  watchRun();
  setInterval(watchRun, 200);

  // updatedAt only moves when the panel text changes, so an old tab that nobody is
  // running does not look recent just because it was read for the first time.
  const page = { text: '', updatedAt: 0, read: false };
  const readPage = () => {
    watchRun();
    const best = panelText().slice(runStartsAt);
    const session = best ? sessionOf(best) : '';
    if (session !== page.text) {
      page.updatedAt = page.read ? Date.now() : 0;
      page.text = session;
    }
    page.read = true;
    return page;
  };

  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (message?.type !== 'read-serial' || sender.id !== chrome.runtime.id) return;
    const fromPage = readPage();
    // Prefer a complete run (one that includes the boot line). A hook added mid-run only
    // has part of the stream, while the panel still holds the whole output.
    const socketComplete = socket.text.includes(BOOT);
    const pageComplete = fromPage.text.includes(BOOT);
    const useSocket = socketComplete || (!pageComplete && socket.text.length > 0);
    const chosen = useSocket ? socket : fromPage;
    respond({
      text: chosen.text || null,
      source: chosen.text ? (useSocket ? 'socket' : 'panel') : null,
      updatedAt: chosen.updatedAt,
      panel: panelText().length > 0,
      socketOpen: socket.open,
      running: running(),
    });
  });
})();
