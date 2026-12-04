import { buildFrame } from '@door-unit/shared';

export interface CaptureConfig {
  width: number;
  height: number;
  quality: number; // 1–100
  fps: number;
}

export class FrameCapture {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private encoding = false;
  private seq = 0;
  private lastEncodeMs = 0;
  private frameCount = 0;
  private frameCountTs = Date.now();

  constructor(
    private video: HTMLVideoElement,
    private config: CaptureConfig,
    private onFrame: (frame: ArrayBuffer, encodeMs: number) => void,
    private onFps: (fps: number) => void,
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = config.width;
    this.canvas.height = config.height;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Cannot get 2D canvas context');
    this.ctx = ctx;
  }

  start(): void {
    this.schedule();
  }

  stop(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
  }

  updateConfig(cfg: Partial<CaptureConfig>): void {
    if (cfg.fps !== undefined) this.config.fps = cfg.fps;
    if (cfg.quality !== undefined) this.config.quality = cfg.quality;
  }

  getLastEncodeMs(): number {
    return this.lastEncodeMs;
  }

  private schedule(): void {
    const intervalMs = 1000 / this.config.fps;
    this.timer = setTimeout(() => void this.capture(), intervalMs);
  }

  private async capture(): Promise<void> {
    if (this.encoding) {
      this.schedule();
      return;
    }

    const ws = (this as unknown as { _ws?: WebSocket })._ws;
    if (ws && ws.bufferedAmount > 65536) {
      this.schedule();
      return;
    }

    this.encoding = true;
    const startMs = Date.now();
    try {
      this.ctx.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);
      const blob = await new Promise<Blob | null>((res) =>
        this.canvas.toBlob(res, 'image/jpeg', this.config.quality / 100),
      );
      if (blob) {
        const jpeg = new Uint8Array(await blob.arrayBuffer());
        const frame = buildFrame(this.seq++, Date.now(), jpeg);
        this.lastEncodeMs = Date.now() - startMs;
        this.onFrame(frame, this.lastEncodeMs);

        this.frameCount++;
        const elapsed = Date.now() - this.frameCountTs;
        if (elapsed >= 5000) {
          this.onFps(Math.round((this.frameCount * 1000) / elapsed));
          this.frameCount = 0;
          this.frameCountTs = Date.now();
        }
      }
    } finally {
      this.encoding = false;
    }
    this.schedule();
  }
}
