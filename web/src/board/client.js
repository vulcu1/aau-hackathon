const DEFAULT_BROKER = 'wss://broker.emqx.io:8084/mqtt';
const REQUEST_TIMEOUT_MS = 1800;
const encoder = new TextEncoder();
const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
const isHex = (value, length) => typeof value === 'string' && value.length === length && /^[0-9a-f]+$/.test(value);

export function decodeBoardReply(text) {
  const fields = text.split(' ');
  if (fields.length !== 7 && fields.length !== 8) return null;
  const [id, booking, occupancy, input, result, challenge] = fields;
  const signature = fields.at(-1);
  const sound = fields.length === 8 ? fields[6] : '-1';
  if (!isHex(id, 16) || !isHex(challenge, 16) || !isHex(signature, 64) ||
      !['reserved', 'grace', 'confirmed', 'released', 'claimed'].includes(booking) ||
      !['unknown', 'empty', 'occupied'].includes(occupancy) || !['serial', 'camera', 'replay'].includes(input) ||
      !/^(?:-1|[0-9]{1,2}|100)$/.test(sound)) return null;
  return {
    id,
    body: fields.slice(0, -1).join(' '),
    digest: Uint8Array.from(signature.match(/../g), (byte) => parseInt(byte, 16)),
    snapshot: { booking, occupancy, input, result, challenge, soundLevel: sound === '-1' ? null : Number(sound) },
  };
}

export async function openBoardLink(code, broker = import.meta.env?.VITE_MIRA_MQTT_URL || DEFAULT_BROKER) {
  if (!isHex(code, 32)) throw new Error('Invalid board pairing code');
  const key = await crypto.subtle.importKey('raw', encoder.encode(code), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  const sign = async (body) => hex(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(body))));
  const channel = `mira-demo/v1/${(await sign('mira-topic-v1')).slice(0, 32)}`;
  const responseTopic = `${channel}/reply`;
  const { default: mqtt } = await import('mqtt');
  const client = mqtt.connect(broker, { connectTimeout: 4000, reconnectPeriod: 1500, queueQoSZero: false, resubscribe: false });
  const pending = new Map();
  let ready = false;

  const finish = (id, error, response) => {
    const request = pending.get(id);
    if (!request) return;
    pending.delete(id);
    clearTimeout(request.timer);
    if (error) request.reject(error);
    else request.resolve(response);
  };

  const disconnect = () => {
    ready = false;
    for (const id of pending.keys()) finish(id, new Error('Board connection closed'));
  };

  client.on('connect', () => client.subscribe(responseTopic, (error, granted) => {
    ready = client.connected && !error && granted?.[0]?.qos === 0;
  }));
  client.on('close', disconnect);
  client.on('error', disconnect);
  client.on('message', async (topic, payload, packet) => {
    if (topic !== responseTopic || packet.retain || payload.length > 160) return;
    const reply = decodeBoardReply(payload.toString());
    if (!reply) return;
    const { id, snapshot, digest, body } = reply;
    const request = pending.get(id);
    if (!request || !(request.action === 'q' ? snapshot.result === 'status' : ['accepted', 'refused', 'changed'].includes(snapshot.result))) return;
    if (await crypto.subtle.verify('HMAC', key, digest, encoder.encode(body))) {
      finish(id, null, snapshot);
    }
  });

  async function request(action, challenge = '0') {
    if (!ready) throw new Error('Board broker unavailable');
    const id = hex(crypto.getRandomValues(new Uint8Array(8)));
    const body = `${action} ${id} ${challenge}`;
    const payload = `${body} ${await sign(body)}`;
    if (!ready) throw new Error('Board broker unavailable');
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(id, new Error('Board response timed out')), REQUEST_TIMEOUT_MS);
      pending.set(id, { action, resolve, reject, timer });
      client.publish(`${channel}/request`, payload, { qos: 0, retain: false }, (error) => {
        if (error) finish(id, error);
      });
    });
  }

  return {
    status: () => request('q'),
    claim: (challenge) => request('c', challenge),
    close() {
      disconnect();
      client.end(true);
    },
  };
}
