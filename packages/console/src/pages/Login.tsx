export default function Login() {
  return (
    <main style={{ maxWidth: 360, margin: '8rem auto', padding: '0 1rem', fontFamily: 'sans-serif' }}>
      <h1 style={{ fontSize: '1.5rem', marginBottom: '1.5rem' }}>Door Unit</h1>
      <form onSubmit={(e) => e.preventDefault()}>
        <div style={{ marginBottom: '1rem' }}>
          <label style={{ display: 'block', marginBottom: 4 }}>Password</label>
          <input
            type="password"
            autoComplete="current-password"
            style={{ width: '100%', padding: '8px', boxSizing: 'border-box', border: '1px solid #ccc', borderRadius: 4 }}
          />
        </div>
        <button
          type="submit"
          style={{ width: '100%', padding: '10px', background: '#1a1a1a', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer' }}
        >
          Sign in
        </button>
      </form>
      <p style={{ marginTop: '1rem', color: '#888', fontSize: '0.8rem' }}>
        Phase 1 scaffold — auth wired in Phase 2
      </p>
    </main>
  );
}
