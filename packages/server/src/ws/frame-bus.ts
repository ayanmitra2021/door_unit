/** In-memory bus: door WS emits frames; console WS subscribes. */

export interface FrameEvent {
  jpeg: Buffer;
  seq: number;
  ts: number;
  deviceId: string;
}

type Handler = (event: FrameEvent) => void;
const handlers = new Set<Handler>();

let _latest: FrameEvent | null = null;

export const frameBus = {
  emit(event: FrameEvent): void {
    _latest = event;
    for (const h of handlers) h(event);
  },
  subscribe(handler: Handler): () => void {
    handlers.add(handler);
    return () => handlers.delete(handler);
  },
};

export function getLatestFrame(): FrameEvent | null {
  return _latest;
}
