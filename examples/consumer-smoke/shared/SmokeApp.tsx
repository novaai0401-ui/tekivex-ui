'use client';
// Rendered by every consumer smoke app (Vite + React 18, Vite + React 19,
// Next.js App Router). scripts/consumer-smoke.mjs drives it in a real browser
// and checks each data-testid below, so keep them stable.
import { useState } from 'react';
import { ThemeProvider, TkxBadge, TkxButton, TkxCard, TkxInput, TkxModal } from 'tekivex-ui';
import { useDisclosure } from 'tekivex-ui/headless';

export function SmokeApp() {
  const [clicks, setClicks] = useState(0);
  const [name, setName] = useState('');
  const modal = useDisclosure();

  return (
    <ThemeProvider mode="light">
      <TkxCard>
        <h2>tekivex-ui consumer smoke test</h2>
        <TkxBadge variant="success">installed from the packed tarball</TkxBadge>

        <TkxButton data-testid="counter" onClick={() => setClicks((c) => c + 1)}>
          {`Clicked ${clicks} times`}
        </TkxButton>

        <TkxInput label="Your name" value={name} onChange={(e) => setName(e.target.value)} />
        <p data-testid="greeting">{name ? `Hello, ${name}` : 'Type your name'}</p>

        <TkxButton data-testid="open-modal" onClick={modal.open}>
          Open dialog
        </TkxButton>
        <TkxModal isOpen={modal.isOpen} onClose={modal.close} title="Smoke dialog">
          <p>Dialog content</p>
        </TkxModal>
      </TkxCard>
    </ThemeProvider>
  );
}
