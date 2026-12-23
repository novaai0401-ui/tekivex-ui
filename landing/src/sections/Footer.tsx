import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer
      style={{
        padding: '64px 24px 48px',
        marginTop: 48,
        borderTop: '1px solid var(--tk-border)',
        background:
          'linear-gradient(to bottom, transparent, rgba(79, 70, 229, 0.04))',
        position: 'relative',
        zIndex: 1,
        color: 'var(--tk-fg)',
      }}
    >
      <div
        style={{
          maxWidth: 1280,
          margin: '0 auto',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 32,
        }}
      >
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontWeight: 700,
              fontSize: 18,
              marginBottom: 12,
            }}
          >
            <span style={{ fontSize: 22 }} aria-hidden="true">⚡</span>
            <span className="tk-gradient-text">TekiVex UI</span>
          </div>
          <p style={{ color: 'var(--tk-fg-muted)', fontSize: 13, margin: 0, maxWidth: 280, lineHeight: 1.65 }}>
            A free React data grid and component library.
            MIT licensed.
          </p>
        </div>

        <FooterCol
          title="Product"
          internal={[
            { label: 'Documentation', to: '/docs' },
            { label: 'Engineering blog', to: '/blog' },
            { label: 'About', to: '/about' },
            { label: 'Contact', to: '/contact' },
          ]}
        />

        <FooterCol
          title="Examples"
          internal={[
            { label: 'All examples', to: '/examples' },
            { label: 'Configurable blog', to: '/examples/blog' },
          ]}
        />

        <FooterCol
          title="Packages"
          external={[
            { label: 'tekivex-ui', href: 'https://www.npmjs.com/package/tekivex-ui' },
          ]}
        />

        <FooterCol
          title="Legal"
          internal={[
            { label: 'Privacy Policy', to: '/privacy' },
            { label: 'Terms of Service', to: '/terms' },
          ]}
          external={[
            { label: 'License (MIT)', href: 'https://opensource.org/licenses/MIT' },
            { label: 'Report an issue', href: 'https://github.com/novaai0401-ui/tekivex-ui/issues' },
          ]}
        />
      </div>

      <div
        style={{
          maxWidth: 1280,
          margin: '48px auto 0',
          paddingTop: 24,
          borderTop: '1px solid var(--tk-border)',
          fontSize: 13,                     // bumped from 12 — AAA prefers larger small-print
          color: 'var(--tk-fg-muted)',      // now slate-700 ~10:1 (was slate-600 ~7.3:1)
          textAlign: 'center',
        }}
      >
        © 2026 TekiVex UI contributors · MIT licensed · Built with{' '}
        <code style={{ color: 'var(--tk-prose-link)', fontFamily: 'ui-monospace, monospace' }}>tekivex-ui</code>
      </div>
    </footer>
  );
}

interface FooterColProps {
  title: string;
  internal?: { label: string; to: string }[];
  external?: { label: string; href: string }[];
}

function FooterCol({ title, internal, external }: FooterColProps) {
  return (
    <div>
      <div
        style={{
          fontSize: 11,
          color: 'var(--tk-fg-muted)',
          fontWeight: 700,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          marginBottom: 14,
        }}
      >
        {title}
      </div>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {internal?.map((l) => (
          <li key={l.to}>
            <Link
              to={l.to}
              style={{ color: 'var(--tk-fg)', fontSize: 13, transition: 'color 0.15s', textDecoration: 'none', fontWeight: 500 }}
              onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--tk-prose-link)')}
              onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--tk-fg)')}
            >
              {l.label}
            </Link>
          </li>
        ))}
        {external?.map((l) => (
          <li key={l.href}>
            <a
              href={l.href}
              {...(l.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              style={{ color: 'var(--tk-fg)', fontSize: 13, transition: 'color 0.15s', textDecoration: 'none', fontWeight: 500 }}
              onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--tk-prose-link)')}
              onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--tk-fg)')}
            >
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
