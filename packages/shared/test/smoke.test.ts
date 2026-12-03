import { describe, expect, it } from 'vitest';
import {
  ConfigSchema,
  DoorConfigSchema,
  DoorToServerMsg,
  ServerToDoorMsg,
  ConsoleToServerMsg,
  ServerToConsoleMsg,
  EventKindSchema,
  parseFrame,
  buildFrame,
  FRAME_MSG_TYPE,
} from '@door-unit/shared';

describe('shared — config schemas', () => {
  it('parses an empty object with defaults', () => {
    const cfg = ConfigSchema.parse({});
    expect(cfg.fps.idle).toBe(1);
    expect(cfg.fps.active).toBe(4);
    expect(cfg.capture.width).toBe(320);
    expect(cfg.egress.monthlyBudgetMB).toBe(1024);
  });

  it('validates DoorConfig', () => {
    const doorCfg = DoorConfigSchema.parse({
      fps: 4,
      width: 320,
      height: 240,
      quality: 0.6,
      gate: 'always',
      facingMode: 'user',
    });
    expect(doorCfg.fps).toBe(4);
  });
});

describe('shared — door-to-server messages', () => {
  it('parses a hello message', () => {
    const msg = DoorToServerMsg.parse({
      t: 'hello',
      token: 'abc123',
      clientVersion: '0.1.0',
      userAgent: 'Chrome/110',
      caps: { webrtc: true, mic: true, speaker: true },
    });
    expect(msg.t).toBe('hello');
  });

  it('parses a ping message', () => {
    const msg = DoorToServerMsg.parse({ t: 'ping', ts: Date.now() });
    expect(msg.t).toBe('ping');
  });

  it('rejects unknown message types', () => {
    expect(() => DoorToServerMsg.parse({ t: 'unknown' })).toThrow();
  });
});

describe('shared — server-to-door messages', () => {
  it('parses a welcome message', () => {
    const msg = ServerToDoorMsg.parse({
      t: 'welcome',
      deviceId: 'dev-1',
      config: { fps: 1, width: 320, height: 240, quality: 0.6, gate: 'always', facingMode: 'user' },
    });
    expect(msg.t).toBe('welcome');
  });

  it('parses a reject message', () => {
    const msg = ServerToDoorMsg.parse({ t: 'reject', reason: 'bad token' });
    expect(msg.t).toBe('reject');
  });
});

describe('shared — console-to-server messages', () => {
  it('parses live_request', () => {
    const msg = ConsoleToServerMsg.parse({ t: 'live_request' });
    expect(msg.t).toBe('live_request');
  });

  it('parses ack', () => {
    const msg = ConsoleToServerMsg.parse({ t: 'ack', eventId: 'ev-1' });
    expect(msg.t).toBe('ack');
  });
});

describe('shared — server-to-console messages', () => {
  it('parses door_status', () => {
    const msg = ServerToConsoleMsg.parse({
      t: 'door_status',
      online: true,
      fps: 1,
      lastFrameTs: null,
    });
    expect(msg.t).toBe('door_status');
  });
});

describe('shared — EventKind', () => {
  it('accepts all defined event kinds', () => {
    const kinds = ['bell', 'person_family', 'person_unknown', 'person_unclear', 'animal', 'vehicle', 'motion_only'];
    for (const k of kinds) {
      expect(() => EventKindSchema.parse(k)).not.toThrow();
    }
  });
});

describe('shared — frame binary helpers', () => {
  it('round-trips a frame through build/parse', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0x01, 0x02]);
    const ts = Date.now();
    const buf = buildFrame(42, ts, jpeg, { foo: 'bar' });
    const parsed = parseFrame(buf);
    expect(parsed.header.seq).toBe(42);
    expect(parsed.header.captureTs).toBeCloseTo(ts, 0);
    expect(parsed.header.hints).toEqual({ foo: 'bar' });
    expect(parsed.jpeg).toEqual(jpeg);
  });

  it('builds a frame with no hints', () => {
    const jpeg = new Uint8Array([0xff, 0xd8]);
    const buf = buildFrame(1, 0, jpeg);
    const parsed = parseFrame(buf);
    expect(parsed.header.hints).toEqual({});
    expect(new DataView(buf).getUint8(0)).toBe(FRAME_MSG_TYPE);
  });

  it('throws on unknown frame type', () => {
    const buf = new ArrayBuffer(1);
    new DataView(buf).setUint8(0, 0xff);
    expect(() => parseFrame(buf)).toThrow();
  });
});
