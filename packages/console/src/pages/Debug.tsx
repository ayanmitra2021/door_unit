import { useEffect, useRef, useState } from 'react';

interface FrameTick { t: 'frame_tick'; seq: number; ts: number; bytes: number; deviceId: string }
interface DoorStatus { t: 'door_status'; online: boolean; deviceId: string | null }
interface EgressMsg { t: 'egress'; usedMB: number; monthlyBudgetMB: number; pct: number; month: string }
interface SnapshotState { t: 'snapshot_state'; doorStatus: { online: boolean; deviceId: string | null }; egress: { usedMB: number; monthlyBudgetMB: number; pct: number; month: string } }
type ConsoleMsg = FrameTick | DoorStatus | EgressMsg | SnapshotState | { t: string };

export default function Debug() {
  const [doorOnline, setDoorOnline] = useState<boolean | null>(null);
  const [deviceId, setDeviceId]     = useState<string | null>(null);
  const [lastSeq, setLastSeq]       = useState<number | null>(null);
  const [fps, setFps]               = useState<number | null>(null);
  const [egress, setEgress]         = useState<{ usedMB: number; pct: number; month: string } | null>(null);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [pairError, setPairError]   = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const fpsCountRef = useRef({ count: 0, ts: Date.now() });

  // WebSocket connection
  useEffect(() => {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${location.host}/ws/console`);

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as ConsoleMsg;
        if (msg.t === 'snapshot_state') {
          const m = msg as SnapshotState;
          setDoorOnline(m.doorStatus.online);
          setDeviceId(m.doorStatus.deviceId);
          setEgress(m.egress);
        } else if (msg.t === 'door_status') {
          const m = msg as DoorStatus;
          setDoorOnline(m.online);
          setDeviceId(m.deviceId);
        } else if (msg.t === 'frame_tick') {
          const m = msg as FrameTick;
          setLastSeq(m.seq);
          // Refresh image with cache-busting timestamp
          if (imgRef.current) {
            imgRef.current.src = `/api/snapshot/latest?t=${m.ts}`;
          }
          // Track FPS
          fpsCountRef.current.count++;
          const elapsed = Date.now() - fpsCountRef.current.ts;
          if (elapsed >= 5000) {
            setFps(Math.round((fpsCountRef.current.count * 1000) / elapsed));
            fpsCountRef.current = { count: 0, ts: Date.now() };
          }
        } else if (msg.t === 'egress') {
          const m = msg as EgressMsg;
          setEgress({ usedMB: m.usedMB, pct: m.pct, month: m.month });
        }
      } catch { /* ignore */ }
    };

    ws.onclose = () => setDoorOnline(null);

    return () => ws.close();
  }, []);

  async function generateCode() {
    setPairError(null);
    try {
      const res = await fetch('/api/pair/code', { method: 'POST' });
      if (!res.ok) { setPairError('Not logged in'); return; }
      const data = await res.json() as { code?: string };
      if (data.code) setPairingCode(data.code);
    } catch {
      setPairError('Request failed');
    }
  }

  const statusColor = doorOnline === null ? '#888' : doorOnline ? '#22c55e' : '#ef4444';

  return (
    <main style={{ maxWidth: 900, margin: '0 auto', padding: '1.5rem', fontFamily: 'sans-serif', background: '#111', minHeight: '100vh', color: '#eee' }}>
      <h1 style={{ fontSize: '1.4rem', marginBottom: '1.5rem' }}>Debug View</h1>

      {/* Status row */}
      <div style={{ display: 'flex', gap: '1.5rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
        <Stat label="Door" value={doorOnline === null ? 'unknown' : doorOnline ? 'online' : 'offline'} color={statusColor} />
        {deviceId && <Stat label="Device" value={deviceId.slice(0, 8) + '…'} />}
        {lastSeq !== null && <Stat label="Last seq" value={String(lastSeq)} />}
        {fps !== null && <Stat label="FPS" value={String(fps)} />}
        {egress && <Stat label={`Egress ${egress.month}`} value={`${egress.usedMB.toFixed(1)} MB (${egress.pct.toFixed(1)}%)`} />}
      </div>

      {/* Live frame */}
      <div style={{ marginBottom: '1.5rem' }}>
        <p style={{ color: '#888', fontSize: '0.85rem', margin: '0 0 0.5rem' }}>Latest frame</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imgRef}
          alt="Latest door frame"
          style={{ maxWidth: '100%', borderRadius: 8, background: '#222', display: 'block', aspectRatio: '4/3' }}
        />
      </div>

      {/* Pairing */}
      <div style={{ background: '#1a1a1a', border: '1px solid #333', borderRadius: 8, padding: '1rem' }}>
        <h2 style={{ fontSize: '1rem', margin: '0 0 0.75rem' }}>Pair a new door unit</h2>
        {pairingCode ? (
          <div>
            <p style={{ margin: 0, color: '#aaa', fontSize: '0.85rem' }}>Enter this code on the door client (expires in 10 min):</p>
            <p style={{ fontSize: '3rem', letterSpacing: '0.6rem', margin: '0.5rem 0', fontFamily: 'monospace', color: '#fbbf24' }}>{pairingCode}</p>
            <button onClick={() => setPairingCode(null)} style={{ background: '#333', color: '#eee', border: 'none', padding: '0.5rem 1rem', borderRadius: 6, cursor: 'pointer' }}>
              Clear
            </button>
          </div>
        ) : (
          <button onClick={() => void generateCode()} style={{ background: '#3b82f6', color: '#fff', border: 'none', padding: '0.6rem 1.5rem', borderRadius: 6, cursor: 'pointer', fontSize: '0.95rem' }}>
            Generate pairing code
          </button>
        )}
        {pairError && <p style={{ color: '#f87171', margin: '0.5rem 0 0', fontSize: '0.85rem' }}>{pairError}</p>}
      </div>
    </main>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div style={{ background: '#1a1a1a', border: '1px solid #333', borderRadius: 6, padding: '0.5rem 0.75rem', minWidth: 90 }}>
      <div style={{ color: '#888', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</div>
      <div style={{ color: color ?? '#eee', fontWeight: 600, fontSize: '1rem' }}>{value}</div>
    </div>
  );
}
