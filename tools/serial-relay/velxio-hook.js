// Runs in Velxio's own page (MAIN world) before its scripts. When Velxio runs an
// ESP32 on its server (QEMU mode), the board's Serial output reaches the page over a
// WebSocket as {"type":"serial_output","data":{"data":"<text>"}}. This hook listens
// to those messages without changing them and hands the text to velxio.js.
// By default Velxio runs the XIAO ESP32S3 Sense in an in-browser Web Worker instead,
// and velxio.js reads the Serial panel. See velxio.js.
(() => {
  if (window.__miraSerialHook) return;
  window.__miraSerialHook = true;
  const Native = window.WebSocket;
  if (typeof Native !== 'function') return;

  const forward = (text) => {
    document.dispatchEvent(new CustomEvent('mira-velxio-serial', { detail: text }));
  };

  const watch = (socket, url) => {
    if (!String(url).includes('/simulation/ws/')) return;
    document.dispatchEvent(new CustomEvent('mira-velxio-socket', { detail: 'open' }));
    socket.addEventListener('close', () => {
      document.dispatchEvent(new CustomEvent('mira-velxio-socket', { detail: 'close' }));
    });
    socket.addEventListener('message', (event) => {
      if (typeof event.data !== 'string' || !event.data.includes('serial_output')) return;
      try {
        const message = JSON.parse(event.data);
        const text = message?.type === 'serial_output' ? message.data?.data : null;
        if (typeof text === 'string' && text) forward(text);
      } catch {
        // Not a JSON simulator message. Velxio ignores these too.
      }
    });
  };

  // A Proxy keeps WebSocket.prototype, the static constants and instanceof working as before.
  window.WebSocket = new Proxy(Native, {
    construct(target, args, newTarget) {
      const socket = Reflect.construct(target, args, newTarget);
      try {
        watch(socket, args[0]);
      } catch {
        // Never let the relay break Velxio.
      }
      return socket;
    },
  });
})();
