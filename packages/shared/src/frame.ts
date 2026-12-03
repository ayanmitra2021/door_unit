// Binary frame layout (§5.2 of SPEC.md):
// Byte 0:        message type, 0x01 for a frame
// Bytes 1–4:     uint32 sequence number, big-endian
// Bytes 5–12:    float64 capture time in ms since Unix epoch, big-endian
// Bytes 13–14:   uint16 hints JSON length (0 if none), big-endian
// Bytes 15..(15+n-1): hints JSON as UTF-8
// Bytes (15+n)..: JPEG bytes

export const FRAME_MSG_TYPE = 0x01;

export interface FrameHeader {
  seq: number;
  captureTs: number;
  hints: Record<string, unknown>;
}

export interface ParsedFrame {
  header: FrameHeader;
  jpeg: Uint8Array;
}

export function parseFrame(buf: ArrayBuffer): ParsedFrame {
  const view = new DataView(buf);
  if (view.getUint8(0) !== FRAME_MSG_TYPE) {
    throw new Error(`Unknown frame type: 0x${view.getUint8(0).toString(16)}`);
  }
  const seq = view.getUint32(1, false);
  const captureTs = view.getFloat64(5, false);
  const hintsLen = view.getUint16(13, false);
  let hints: Record<string, unknown> = {};
  if (hintsLen > 0) {
    const hintsBytes = new Uint8Array(buf, 15, hintsLen);
    hints = JSON.parse(new TextDecoder().decode(hintsBytes)) as Record<string, unknown>;
  }
  const jpegStart = 15 + hintsLen;
  const jpeg = new Uint8Array(buf, jpegStart, buf.byteLength - jpegStart);
  return { header: { seq, captureTs, hints }, jpeg };
}

export function buildFrame(
  seq: number,
  captureTs: number,
  jpeg: Uint8Array,
  hints?: Record<string, unknown>,
): ArrayBuffer {
  const hintsJson =
    hints && Object.keys(hints).length > 0 ? JSON.stringify(hints) : '';
  const hintsBytes = new TextEncoder().encode(hintsJson);
  const hintsLen = hintsBytes.length;
  const totalLen = 15 + hintsLen + jpeg.length;
  const buf = new ArrayBuffer(totalLen);
  const view = new DataView(buf);
  view.setUint8(0, FRAME_MSG_TYPE);
  view.setUint32(1, seq, false);
  view.setFloat64(5, captureTs, false);
  view.setUint16(13, hintsLen, false);
  if (hintsLen > 0) {
    new Uint8Array(buf, 15, hintsLen).set(hintsBytes);
  }
  new Uint8Array(buf, 15 + hintsLen).set(jpeg);
  return buf;
}
