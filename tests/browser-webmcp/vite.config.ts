import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// A one-page app for the real-browser WebMCP tests (playwright.webmcp.config.ts).
// It imports the library from source, so the tests run against this checkout.
export default defineConfig({
  root: `${import.meta.dirname}/fixture`,
  plugins: [react()],
  server: { port: 5175, strictPort: true },
});
