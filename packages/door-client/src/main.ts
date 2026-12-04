import { DoorToServerMsg, ServerToDoorMsg } from '@door-unit/shared';
import { FrameCapture } from './capture.js';

// ── DOM refs ──────────────────────────────────────────────────────────────────
const screens = {
  pair:    document.getElementById('screen-pair')!,
  idle:    document.getElementById('screen-idle')!,
  running: document.getElementById('screen-running')!,
};
const codeInput  = document.getElementById('code-input')    as HTMLInputElement;
const btnPair    = document.getElementById('btn-pair')       as HTMLButtonElement;
const pairError  = document.getElementById('pair-error')!;
const deviceLabel = document.getElementById('device-label')!;
const btnStart   = document.getElementById('btn-start')      as HTMLButtonElement;
const runStatus  = document.getElementById('run-status')!;
const runFps     = document.getElementById('run-fps')!;
const btnBell    = document.getElementById('btn-bell')       as HTMLButtonElement;

// ── State ─────────────────────────────────────────────────────────────────────
const TOKEN_KEY    = 'door-unit-token';
const DEVICE_KEY   = 'door-unit-device-id';

let ws: WebSocket | null = null;
let capture: FrameCapture | null = null;
let wakeLock: WakeLockSentinel | null = null;
let reconnectDelay = 1000;
let serverConfig = { fps: 1, width: 640, height: 480, quality: 70, facingMode: 'environment' as string, gate: 'always' };
let statusTimer: ReturnType<typeof setInterval> | undefined;

// ── Screens ───────────────────────────────────────────────────────────────────
function showScreen(name: keyof typeof screens): void {
  for (const [k, el] of Object.entries(screens)) {
    el.classList.toggle('active', k === name);
  }
}

// ── Pairing ───────────────────────────────────────────────────────────────────
async function doPair(): Promise<void> {
  const code = codeInput.value.trim();
  if (!/^\d{6}$/.test(code)) { pairError.textContent = 'Enter exactly 6 digits.'; return; }
  btnPair.disabled = true;
  pairError.textContent = '';
  try {
    const res = await fetch('/api/pair', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, capabilities: ['jpeg'] }),
    });
    const data = await res.json() as { token?: string; deviceId?: string; error?: string };
    if (!res.ok || !data.token) { pairError.textContent = data.error ?? 'Pairing failed.'; return; }
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(DEVICE_KEY, data.deviceId ?? '');
    history.replaceState(null, '', location.pathname);
    enterIdle();
  } catch {
    pairError.textContent = 'Network error — is the server running?';
  } finally {
    btnPair.disabled = false;
  }
}

btnPair.addEventListener('click', () => void doPair());
codeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') void doPair(); });

// Pre-fill code from ?code= URL param
const urlCode = new URLSearchParams(location.search).get('code');
if (urlCode) codeInput.value = urlCode;

// ── Idle ──────────────────────────────────────────────────────────────────────
function enterIdle(): void {
  const deviceId = localStorage.getItem(DEVICE_KEY) ?? '';
  deviceLabel.textContent = deviceId ? `Device: ${deviceId.slice(0, 8)}…` : '';
  showScreen('idle');
}

btnStart.addEventListener('click', () => void startRunning());

// ── Wake lock ─────────────────────────────────────────────────────────────────
async function acquireWakeLock(): Promise<void> {
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => { wakeLock = null; });
  } catch {
    // Wake lock API unavailable — acceptable degradation
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && ws?.readyState === WebSocket.OPEN) {
    void acquireWakeLock();
  }
});

// ── WebSocket connect ─────────────────────────────────────────────────────────
function connect(token: string): void {
  if (ws) { ws.onclose = null; ws.close(); }

  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${proto}//${location.host}/ws/door`);

  ws.binaryType = 'arraybuffer';
  runStatus.textContent = 'Connecting…';

  ws.onopen = () => {
    reconnectDelay = 1000;
    runStatus.textContent = 'Authenticating…';
    ws!.send(JSON.stringify({
      t: 'hello',
      token,
      deviceId: localStorage.getItem(DEVICE_KEY) ?? '',
      capabilities: ['jpeg'],
    } satisfies DoorToServerMsg));
  };

  ws.onmessage = (event) => {
    if (typeof event.data !== 'string') return;
    try {
      const msg = ServerToDoorMsg.parse(JSON.parse(event.data));
      handleServerMsg(msg);
    } catch {
      // ignore malformed
    }
  };

  ws.onclose = () => {
    capture?.stop();
    runStatus.textContent = `Reconnecting in ${(reconnectDelay / 1000).toFixed(0)} s…`;
    setTimeout(() => connect(token), reconnectDelay + Math.random() * 500);
    reconnectDelay = Math.min(reconnectDelay * 2, 30_000);
  };

  ws.onerror = () => { ws?.close(); };
}

function handleServerMsg(msg: ReturnType<typeof ServerToDoorMsg.parse>): void {
  if (msg.t === 'welcome') {
    serverConfig = { ...serverConfig, ...msg.config, quality: msg.config.quality * 100 };
    runStatus.textContent = 'Live';
    startCapture();
    return;
  }
  if (msg.t === 'config') {
    serverConfig = { ...serverConfig, fps: msg.fps, width: msg.width, height: msg.height, quality: msg.quality * 100, gate: msg.gate, facingMode: msg.facingMode };
    capture?.updateConfig({ fps: serverConfig.fps, quality: serverConfig.quality });
    return;
  }
  if (msg.t === 'ping') {
    ws?.send(JSON.stringify({ t: 'pong_door' }));
    return;
  }
  if (msg.t === 'reject') {
    runStatus.textContent = `Rejected: ${msg.reason}`;
    ws?.close();
    // Token may be revoked — unpair
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(DEVICE_KEY);
    setTimeout(() => showScreen('pair'), 2000);
  }
}

// ── Camera + capture ──────────────────────────────────────────────────────────
let videoEl: HTMLVideoElement | null = null;
let watchdogTimer: ReturnType<typeof setInterval> | undefined;
let lastFrameTs = 0;

async function startCapture(): Promise<void> {
  if (!videoEl) {
    videoEl = document.createElement('video');
    videoEl.autoplay = true;
    videoEl.playsInline = true;
    videoEl.muted = true;
    videoEl.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;';
    document.body.appendChild(videoEl);
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: serverConfig.facingMode,
        width:  { ideal: serverConfig.width },
        height: { ideal: serverConfig.height },
      },
    });
    videoEl.srcObject = stream;
    await videoEl.play();
  } catch (err) {
    runStatus.textContent = `Camera error: ${(err as Error).message}`;
    return;
  }

  capture?.stop();
  capture = new FrameCapture(
    videoEl,
    { width: serverConfig.width, height: serverConfig.height, quality: serverConfig.quality, fps: serverConfig.fps },
    (frame, _encodeMs) => {
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(frame);
        lastFrameTs = Date.now();
      }
    },
    (fps) => { runFps.textContent = `${fps} fps`; },
  );
  capture.start();

  // Status message every 15 s
  clearInterval(statusTimer);
  statusTimer = setInterval(() => {
    if (ws?.readyState === WebSocket.OPEN && capture) {
      ws.send(JSON.stringify({ t: 'status', avgEncodeMs: capture.getLastEncodeMs() }));
    }
  }, 15_000);

  // Watchdog: reload if no frame sent for 30 s
  clearInterval(watchdogTimer);
  lastFrameTs = Date.now();
  watchdogTimer = setInterval(() => {
    if (Date.now() - lastFrameTs > 30_000) location.reload();
  }, 10_000);
}

// ── Bell ──────────────────────────────────────────────────────────────────────
let bellCooldown = false;
btnBell.addEventListener('click', () => {
  if (bellCooldown || ws?.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ t: 'bell', ts: Date.now() }));
  bellCooldown = true;
  setTimeout(() => { bellCooldown = false; }, 3000);
});

// ── Start running ─────────────────────────────────────────────────────────────
async function startRunning(): Promise<void> {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) { showScreen('pair'); return; }

  showScreen('running');
  await acquireWakeLock();
  connect(token);
}

// ── Boot ──────────────────────────────────────────────────────────────────────
const token = localStorage.getItem(TOKEN_KEY);
if (token) {
  enterIdle();
} else {
  showScreen('pair');
}
