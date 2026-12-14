// A Server Component that renders the client SmokeApp. tekivex-ui components
// use hooks and context, so they are imported from a 'use client' module.
import { SmokeApp } from './SmokeApp';

export default function Page() {
  return (
    <main>
      <h1>Server-rendered heading</h1>
      <SmokeApp />
    </main>
  );
}
