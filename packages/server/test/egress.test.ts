import { describe, it, expect, vi, afterEach } from 'vitest';

// We test readProcNetDevTx in isolation by mocking node:fs
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return { ...actual, readFileSync: vi.fn() };
});

import { readFileSync } from 'node:fs';
import { readProcNetDevTx } from '../src/egress/counter.js';

const mockReadFileSync = readFileSync as ReturnType<typeof vi.fn>;

afterEach(() => { mockReadFileSync.mockReset(); });

const PROC_NET_DEV_SAMPLE = `
Inter-|   Receive                                                |  Transmit
 face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed
    lo:  123456     100    0    0    0     0          0         0   123456     100    0    0    0     0       0          0
  eth0: 9876543    5000    0    0    0     0          0         0  4567890    3000    0    0    0     0       0          0
  wlan0: 111111      50    0    0    0     0          0         0    22222      30    0    0    0     0       0          0
`.trim();

describe('readProcNetDevTx', () => {
  it('parses tx bytes for a known interface', () => {
    mockReadFileSync.mockReturnValue(PROC_NET_DEV_SAMPLE);
    expect(readProcNetDevTx('eth0')).toBe(4567890);
  });

  it('parses tx bytes for loopback', () => {
    mockReadFileSync.mockReturnValue(PROC_NET_DEV_SAMPLE);
    expect(readProcNetDevTx('lo')).toBe(123456);
  });

  it('returns undefined for an interface not present', () => {
    mockReadFileSync.mockReturnValue(PROC_NET_DEV_SAMPLE);
    expect(readProcNetDevTx('eth1')).toBeUndefined();
  });

  it('returns undefined when /proc/net/dev cannot be read', () => {
    mockReadFileSync.mockImplementation(() => { throw new Error('ENOENT'); });
    expect(readProcNetDevTx('eth0')).toBeUndefined();
  });

  it('handles counter wrap-around — caller takes diff, not raw value', () => {
    // Simulate wrap: first read returns a large number just before 32-bit wrap
    const wrap = 2 ** 32 - 100;
    const afterWrap = 500;
    const wrapContent = PROC_NET_DEV_SAMPLE.replace('4567890', String(wrap));
    const afterContent = PROC_NET_DEV_SAMPLE.replace('4567890', String(afterWrap));

    mockReadFileSync.mockReturnValueOnce(wrapContent).mockReturnValueOnce(afterContent);

    const before = readProcNetDevTx('eth0')!;
    const after  = readProcNetDevTx('eth0')!;

    // Caller computes diff accounting for wrap
    const diff = after < before ? after + 2 ** 32 - before : after - before;
    expect(diff).toBe(600); // 500 + (2^32 - wrap) = 500 + 100
  });
});
