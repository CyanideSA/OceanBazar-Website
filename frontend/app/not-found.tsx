import Link from 'next/link';

export default function RootNotFound() {
  return (
    <div style={{ margin: 0, fontFamily: 'system-ui, sans-serif', background: 'linear-gradient(180deg, #FFF7FB 0%, #FAF8F4 100%)', color: '#201428' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', textAlign: 'center', padding: '2rem' }}>
        <img
          src="/brand/storefront-app-icon.png"
          alt="Blooming Buy"
          style={{ width: 88, height: 88, borderRadius: 22, border: '2px solid #E5D3B3', boxShadow: '0 14px 32px -10px rgba(75,0,75,0.35)', marginBottom: '1.25rem' }}
        />
        <h1 style={{ fontSize: '5.5rem', fontWeight: 900, color: '#4B004B', margin: 0, lineHeight: 1 }}>404</h1>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: '#4B004B', margin: '0.75rem 0 0.5rem' }}>Page Not Found</h2>
        <p style={{ color: '#5E4863', maxWidth: '360px', marginBottom: '2rem', fontSize: '0.95rem' }}>
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center' }}>
          <Link
            href="/en"
            style={{ display: 'inline-block', padding: '12px 28px', background: 'linear-gradient(100deg, #4B004B 0%, #830283 54%, #D9266E 100%)', color: '#fff', borderRadius: '14px', textDecoration: 'none', fontWeight: 800 }}
          >
            Back to Blooming Buy
          </Link>
          <Link
            href="/en/download"
            style={{ display: 'inline-block', padding: '12px 24px', background: '#fff', color: '#4B004B', border: '1.5px solid #E5D3B3', borderRadius: '14px', textDecoration: 'none', fontWeight: 800 }}
          >
            Download Mobile App
          </Link>
        </div>
      </div>
    </div>
  );
}
