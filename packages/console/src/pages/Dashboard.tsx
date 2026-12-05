import { useEffect, useRef, useState } from 'react';

interface EventRecord {
  id: string;
  ts: number;
  deviceId: string;
  kind: string;
  snapshotPath?: string | null;
  ackedAt?: number | null;
  notifiedChannels: string[];
}

const KIND_LABEL: Record<string, string> = {
  bell: '🔔 Bell',
  person_unknown: '🧍 Person (unknown)',
  person_unclear: '🧍 Person (unclear)',
  person_family: '🏠 Family',
  animal: '🐾 Animal',
  vehicle: '🚗 Vehicle',
  motion_only: '🌀 Motion',
};

function EventCard({ event }: { event: EventRecord }) {
  const label = KIND_LABEL[event.kind] ?? event.kind;
  const time = new Date(event.ts).toLocaleTimeString();
  const isBell = event.kind === 'bell';
  const style: React.CSSProperties = {
    border: `2px solid ${isBell ? '#e53935' : '#ccc'}`,
    borderRadius: 8,
    padding: '0.75rem 1rem',
    marginBottom: '0.5rem',
    background: isBell ? '#fff3f3' : '#fff',
    display: 'flex',
    gap: '1rem',
    alignItems: 'flex-start',
  };
  return (
    <div style={style}>
      {event.snapshotPath && (
        <img
          src={`/api/snapshot/${event.id}`}
          alt="snapshot"
          style={{ width: 80, height: 60, objectFit: 'cover', borderRadius: 4 }}
        />
      )}
      <div>
        <strong>{label}</strong>
        <div style={{ fontSize: '0.85rem', color: '#555' }}>{time}</div>
        {event.ackedAt && (
          <div style={{ fontSize: '0.75rem', color: '#888' }}>Acknowledged</div>
        )}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [doorOnline, setDoorOnline] = useState(false);
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    function connect() {
      const ws = new WebSocket(`ws://${location.host}/ws/console`);
      wsRef.current = ws;

      ws.onopen = () => setConnected(true);
      ws.onclose = () => {
        setConnected(false);
        setTimeout(connect, 3000);
      };

      ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data as string) as { t: string; [k: string]: unknown };

          if (msg.t === 'reject') {
            ws.close();
            window.location.href = '/';
            return;
          }

          if (msg.t === 'snapshot_state') {
            const snap = msg as { t: string; doorStatus: { online: boolean }; events: EventRecord[] };
            setDoorOnline(snap.doorStatus.online);
            setEvents(snap.events ?? []);
          } else if (msg.t === 'event') {
            const ev = (msg as { event: EventRecord }).event;
            setEvents((prev) => [ev, ...prev].slice(0, 20));
          } else if (msg.t === 'door_status') {
            const ds = msg as { online: boolean };
            setDoorOnline(ds.online);
          }
        } catch { /* ignore */ }
      };
    }

    connect();
    return () => wsRef.current?.close();
  }, []);

  const statusColor = doorOnline ? '#43a047' : '#e53935';

  return (
    <main style={{ maxWidth: 800, margin: '2rem auto', padding: '0 1rem', fontFamily: 'sans-serif' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <h1 style={{ margin: 0 }}>Door Unit</h1>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <span style={{ color: statusColor, fontWeight: 600 }}>
            {doorOnline ? '● Online' : '● Offline'}
          </span>
          <span style={{ color: connected ? '#43a047' : '#888', fontSize: '0.8rem' }}>
            {connected ? 'Live' : 'Reconnecting…'}
          </span>
        </div>
      </div>

      <h2 style={{ fontSize: '1rem', color: '#555', marginBottom: '0.75rem' }}>Recent Events</h2>

      {events.length === 0 ? (
        <p style={{ color: '#aaa', textAlign: 'center', marginTop: '3rem' }}>No events yet.</p>
      ) : (
        events.map((ev) => <EventCard key={ev.id} event={ev} />)
      )}
    </main>
  );
}
