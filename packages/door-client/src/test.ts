const listEl = document.getElementById('camera-list') as HTMLDivElement;
const videoEl = document.getElementById('preview') as HTMLVideoElement;
const statusEl = document.getElementById('status') as HTMLParagraphElement;
const infoEl = document.getElementById('info') as HTMLDivElement;

let currentStream: MediaStream | null = null;

async function startCamera(deviceId: string, label: string): Promise<void> {
  if (currentStream) {
    currentStream.getTracks().forEach((t) => t.stop());
    currentStream = null;
  }

  statusEl.textContent = `Opening "${label}"…`;
  try {
    currentStream = await navigator.mediaDevices.getUserMedia({
      video: {
        deviceId: { exact: deviceId },
        width: { ideal: 640 },
        height: { ideal: 480 },
      },
    });
    videoEl.srcObject = currentStream;

    const track = currentStream.getVideoTracks()[0];
    const settings = track?.getSettings();
    statusEl.textContent = `Camera active: ${label}`;
    if (settings) {
      infoEl.textContent = `${settings.width ?? '?'} × ${settings.height ?? '?'}  ${settings.frameRate?.toFixed(0) ?? '?'} fps`;
    }
  } catch (err) {
    statusEl.textContent = `Error: ${(err as Error).message}`;
  }
}

async function init(): Promise<void> {
  // Request permission first so labels are populated
  try {
    const tempStream = await navigator.mediaDevices.getUserMedia({ video: true });
    tempStream.getTracks().forEach((t) => t.stop());
  } catch {
    statusEl.textContent = 'Camera permission denied — allow access and reload.';
    return;
  }

  const devices = await navigator.mediaDevices.enumerateDevices();
  const cameras = devices.filter((d) => d.kind === 'videoinput');

  statusEl.textContent = `${cameras.length} camera(s) found`;
  listEl.innerHTML = '';

  for (const cam of cameras) {
    const btn = document.createElement('button');
    const label = cam.label || `Camera ${cam.deviceId.slice(0, 8)}…`;
    btn.textContent = label;
    btn.addEventListener('click', () => void startCamera(cam.deviceId, label));
    listEl.appendChild(btn);
  }

  if (cameras[0]) {
    const first = cameras[0];
    const firstLabel = first.label || `Camera ${first.deviceId.slice(0, 8)}…`;
    void startCamera(first.deviceId, firstLabel);
  }
}

document.addEventListener('DOMContentLoaded', () => void init());
