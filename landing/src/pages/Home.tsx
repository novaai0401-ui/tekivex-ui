// ─────────────────────────────────────────────────────────────────────────────
// Home page — one message: a free React data grid with the features MUI X
// charges for. Everything on the page is in sections/GridHome.
//
// 2026-12: replaced a 14-section page (security, agents, spreadsheets, flow
// charts, companion packages, roadmap, …) that gave first-time visitors no
// single reason to stay. Those section files are kept in ../sections, unused,
// and the topics they cover still have their own docs pages.
// ─────────────────────────────────────────────────────────────────────────────

import { GridHome } from '../sections/GridHome';
import { usePageMeta } from '../use-page-meta';

export function Home() {
  usePageMeta(
    'Free React data grid with row grouping, tree rows and pinned columns | TekiVex UI',
    'A free, MIT-licensed React data grid with row grouping, totals, tree rows, pinned columns and editing. No paid tier, no runtime dependencies.',
  );
  return <GridHome />;
}
