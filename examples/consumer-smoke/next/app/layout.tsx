import 'tekivex-ui/styles';
import type { ReactNode } from 'react';

export const metadata = { title: 'tekivex-ui consumer smoke (Next.js)' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
