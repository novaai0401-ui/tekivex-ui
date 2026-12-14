import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'tekivex-ui/styles';
import { SmokeApp } from './SmokeApp';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SmokeApp />
  </StrictMode>,
);
