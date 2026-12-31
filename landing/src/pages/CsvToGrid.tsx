// ─────────────────────────────────────────────────────────────────────────────
// CsvToGrid — paste a CSV, get a working grid, share it as a link or copy the
// React code. Everything happens in the browser.
//
// This page promises that data stays there. Keep it true: link to it with a
// plain <a> (a client-side <Link> would carry over the ad script loaded by the
// page before), and keep `thirdPartyScripts: false` on it in prerender.mjs.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { TkxDataGrid } from 'tekivex-ui';
import { withBase } from '../base';
import { usePageMeta } from '../use-page-meta';
import about from '../csv/about.json';
import { INLINE_ROWS, generateCode } from '../csv/code';
import { defaultConfig, gridColumns, type GridConfig } from '../csv/config';
import { CsvError, MAX_TEXT_LENGTH, parseCsv, type CsvTable } from '../csv/parse';
import { decodeShare, encodeShare } from '../csv/share';

const ISSUES = 'https://github.com/novaai0401-ui/tekivex-ui/issues/new';

const SAMPLE = `Region,Rep,Product,Order date,Units,Amount
Europe,Ines,Gateway,2026-11-02,12,"$1,440.00"
Europe,Ines,Sensor,2026-11-04,40,"$1,180.00"
Europe,Tomas,Monitor,2026-11-09,6,"$1,914.50"
Europe,Tomas,Gateway,2026-11-17,9,"$1,080.00"
Americas,Dana,Monitor,2026-11-03,14,"$4,466.00"
Americas,Dana,Sensor,2026-11-11,65,"$1,917.50"
Americas,Luis,Gateway,2026-11-12,20,"$2,400.00"
Americas,Luis,Switch,2026-11-20,31,"$2,759.00"
Asia Pacific,Mei,Switch,2026-11-05,18,"$1,602.00"
Asia Pacific,Mei,Monitor,2026-11-13,8,"$2,552.00"
Asia Pacific,Arjun,Sensor,2026-11-16,120,"$3,540.00"
Asia Pacific,Arjun,Gateway,2026-11-24,15,"$1,800.00"`;

interface Loaded { text: string; table: CsvTable; config: GridConfig }

export function CsvToGrid() {
  usePageMeta(
    'CSV to React data grid: paste, share, copy the code | TekiVex UI',
    'Paste a CSV or spreadsheet rows and get a sortable, grouped React data grid with totals. Share it as a link or copy the code. Free, and your data stays in your browser.',
  );

  const [draft, setDraft] = useState('');
  const [grid, setGrid] = useState<Loaded | null>(null);
  const [fromLink, setFromLink] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [link, setLink] = useState('');
  const [dragging, setDragging] = useState(false);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const moveFocus = useRef<'grid' | 'input' | null>(null);

  const fail = (e: unknown) => {
    setError(e instanceof CsvError ? e.message : 'Something went wrong while reading that. Please try again.');
  };

  const show = (text: string) => {
    setError('');
    try {
      const table = parseCsv(text);
      moveFocus.current = 'grid';
      setFromLink(false);
      setDraft(text);
      setGrid({ text, table, config: defaultConfig(table) });
    } catch (e) {
      fail(e);
    }
  };

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    if (/\.(xlsx?|ods|numbers)$/i.test(file.name)) {
      setError('That is a spreadsheet file. Save it as CSV first, or copy the cells and paste them here.');
      return;
    }
    // Bytes, not characters: no more than a guard against reading a huge file.
    if (file.size > MAX_TEXT_LENGTH * 4) {
      setError('That file is too big for this page. Try fewer rows.');
      return;
    }
    try { show(await file.text()); } catch (e) { fail(e); }
  };

  // Open a shared grid, also when a second link is pasted into the same tab.
  useEffect(() => {
    let current = true;
    const open = () => {
      decodeShare(window.location.hash).then(
        (shared) => {
          if (!current || !shared) return;
          setError('');
          setDraft(shared.text);
          setGrid(shared);
          setFromLink(true);
        },
        (e: unknown) => { if (current) fail(e); },
      );
    };
    open();
    window.addEventListener('hashchange', open);
    return () => { current = false; window.removeEventListener('hashchange', open); };
  }, []);

  useEffect(() => {
    if (moveFocus.current === 'grid') resultHeading.current?.focus();
    if (moveFocus.current === 'input') input.current?.focus();
    moveFocus.current = null;
  }, [grid]);

  const setConfig = (change: Partial<GridConfig>) => {
    setLink('');
    setStatus('');
    setGrid((g) => g && { ...g, config: { ...g.config, ...change } });
  };

  const editData = () => {
    moveFocus.current = 'input';
    setGrid(null);
    setLink('');
    setStatus('');
    // The address must not keep showing a grid that is no longer on screen.
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
  };

  const copy = async (text: string, done: string, failed: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(done);
    } catch {
      setStatus(failed);
    }
  };

  const share = async () => {
    if (!grid) return;
    setError('');
    setStatus('');
    try {
      const hash = await encodeShare(grid.text, grid.config);
      const url = `${window.location.origin}${withBase('/csv-to-grid/')}${hash}`;
      setLink(url);
      await copy(url, 'Link copied.', 'Your browser blocked copying. Select the link and copy it.');
    } catch (e) {
      fail(e);
    }
  };

  const download = (table: CsvTable) => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(table.rows, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'data.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const drop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void readFile(e.dataTransfer.files[0]);
  };

  return (
    <div className="csv-page">
      <h1>{fromLink && grid ? 'Someone shared this grid with you' : 'Turn a CSV into a React data grid'}</h1>
      <p className="csv-lead">
        {fromLink && grid
          ? 'Sort it, regroup it, or start again with your own data. The data came inside the link itself.'
          : 'Paste your rows, pick the grouping and totals, then share a link or copy the code. Free, no sign-up.'}
      </p>

      {error && <p role="alert" className="csv-error">{error}</p>}

      {!grid && (
        <section
          aria-label="Your data"
          className={dragging ? 'csv-input csv-dragging' : 'csv-input'}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={drop}
        >
          <label htmlFor="csv-text">Paste a CSV, or cells copied from Excel or Google Sheets</label>
          <textarea
            id="csv-text"
            ref={input}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={10}
            spellCheck={false}
            aria-describedby="csv-hint"
            placeholder={'Region,Product,Amount\nEurope,Gateway,1440'}
          />
          <p id="csv-hint" className="csv-hint">
            The first row is used for column names. Your data stays in your browser: this page has no ads or
            trackers and uploads nothing.
          </p>
          <div className="csv-actions">
            <button type="button" className="csv-primary" onClick={() => show(draft)}>Make the grid</button>
            <label className="csv-file">
              Choose a file
              <input
                type="file"
                accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
                onChange={(e) => { void readFile(e.target.files?.[0]); e.target.value = ''; }}
              />
            </label>
            <button type="button" onClick={() => show(SAMPLE)}>Try sample data</button>
          </div>
        </section>
      )}

      {grid && (
        <>
          <section aria-labelledby="csv-result">
            <div className="csv-bar">
              <h2 id="csv-result" ref={resultHeading} tabIndex={-1}>
                {grid.table.rows.length.toLocaleString('en-US')} {grid.table.rows.length === 1 ? 'row' : 'rows'},{' '}
                {grid.table.columns.length} {grid.table.columns.length === 1 ? 'column' : 'columns'}
              </h2>
              <div className="csv-actions">
                <button type="button" onClick={editData}>{fromLink ? 'Use your own data' : 'Change the data'}</button>
                <button type="button" className="csv-primary" onClick={() => void share()}>Copy share link</button>
              </div>
            </div>
            <Options table={grid.table} config={grid.config} onChange={setConfig} />
            {link && (
              <div className="csv-link">
                <label htmlFor="csv-link">Share link</label>
                <input id="csv-link" readOnly value={link} onFocus={(e) => e.target.select()} />
                <p className="csv-hint">
                  The link contains your data, so anyone who has it can read all the rows.
                  {link.length > 2000 && ' It is long, and some chat apps may cut it short. Test it before relying on it.'}
                </p>
              </div>
            )}
            <p role="status" className="csv-status">{status}</p>
            <Preview table={grid.table} config={grid.config} />
          </section>
          <Code
            table={grid.table}
            config={grid.config}
            onCopy={(code) => void copy(code, 'Code copied.', 'Your browser blocked copying. Select the code and copy it.')}
            onDownload={() => download(grid.table)}
          />
        </>
      )}

      {about.map(({ heading, ordered, items }) => {
        const List = ordered ? 'ol' : 'ul';
        return (
          <section key={heading} className="csv-about">
            <h2>{heading}</h2>
            <List>{items.map((item) => <li key={item}>{item}</li>)}</List>
          </section>
        );
      })}
      <p>
        See <a href={withBase('/mui-data-grid-alternative/')}>how the grid compares with MUI X and AG Grid</a>, or
        read <a href="https://www.tekivex.com/use-cases/react-table-row-grouping-free">three free ways to group
        rows in a React table</a>.
      </p>

      <p className="csv-feedback">
        Did something look wrong, or is a feature missing?{' '}
        <a href={`${ISSUES}?title=${encodeURIComponent('CSV to grid: ')}`}>Tell us on GitHub</a>. It is read by the
        person who builds this.
      </p>
      <style>{STYLES}</style>
    </div>
  );
}

function Options({ table, config, onChange }: {
  table: CsvTable;
  config: GridConfig;
  onChange: (change: Partial<GridConfig>) => void;
}) {
  const [first = '', second = ''] = config.groupBy;
  const numeric = table.columns.filter((c) => c.type === 'number');
  const group = (a: string, b: string) => onChange({ groupBy: a ? [a, ...(b && b !== a ? [b] : [])] : [] });
  return (
    <div className="csv-options">
      <label>
        Group by
        <select value={first} onChange={(e) => group(e.target.value, second)}>
          <option value="">Nothing</option>
          {table.columns.map((c) => <option key={c.key} value={c.key}>{c.header}</option>)}
        </select>
      </label>
      {first && (
        <label>
          Then by
          <select value={second} onChange={(e) => group(first, e.target.value)}>
            <option value="">Nothing</option>
            {table.columns.filter((c) => c.key !== first).map((c) => (
              <option key={c.key} value={c.key}>{c.header}</option>
            ))}
          </select>
        </label>
      )}
      {first && numeric.length > 0 && (
        <>
          <label>
            In each group, show the
            <select
              value={config.totalKind}
              onChange={(e) => onChange({ totalKind: e.target.value === 'avg' ? 'avg' : 'sum' })}
            >
              <option value="sum">Sum</option>
              <option value="avg">Average</option>
            </select>
          </label>
          <fieldset>
            <legend>of</legend>
            {numeric.map((c) => (
              <label key={c.key} className="csv-check">
                <input
                  type="checkbox"
                  checked={config.totals.includes(c.key)}
                  onChange={(e) => onChange({
                    totals: e.target.checked ? [...config.totals, c.key] : config.totals.filter((k) => k !== c.key),
                  })}
                />
                {c.header}
              </label>
            ))}
          </fieldset>
        </>
      )}
      <label className="csv-check">
        <input type="checkbox" checked={config.filters} onChange={(e) => onChange({ filters: e.target.checked })} />
        Column filters
      </label>
      <label className="csv-check">
        <input type="checkbox" checked={config.pinFirst} onChange={(e) => onChange({ pinFirst: e.target.checked })} />
        Pin first column
      </label>
    </div>
  );
}

function Preview({ table, config }: { table: CsvTable; config: GridConfig }) {
  const columns = useMemo(() => gridColumns(table, config), [table, config]);
  const groupBy = config.groupBy.length > 0 ? config.groupBy : undefined;
  return (
    <TkxDataGrid
      // The grid sets up its groups once, so start fresh for each grouping.
      key={config.groupBy.join()}
      columns={columns}
      data={table.rows}
      rowKey="rowId"
      groupBy={groupBy}
      showFilters={config.filters}
      maxHeight={480}
      stickyHeader
    />
  );
}

function Code({ table, config, onCopy, onDownload }: {
  table: CsvTable;
  config: GridConfig;
  onCopy: (code: string) => void;
  onDownload: () => void;
}) {
  const code = useMemo(() => generateCode(table, config), [table, config]);
  const separate = table.rows.length > INLINE_ROWS;
  return (
    <section aria-labelledby="csv-code">
      <div className="csv-bar">
        <h2 id="csv-code">Use it in your app</h2>
        <div className="csv-actions">
          {separate && <button type="button" onClick={onDownload}>Download data.json</button>}
          <button type="button" className="csv-primary" onClick={() => onCopy(code)}>Copy code</button>
        </div>
      </div>
      <p>
        Run <code>npm install tekivex-ui</code>, then save this as <code>DataTable.tsx</code>
        {separate && <> with <code>data.json</code> next to it</>}. It is MIT licensed and adds no other packages.
      </p>
      <pre tabIndex={0} aria-label="Code for this grid"><code>{code}</code></pre>
    </section>
  );
}

const STYLES = `
  .csv-page { max-width: 1080px; margin: 0 auto; padding: 56px 24px 96px; color: #1f2937; line-height: 1.6; }
  .csv-page h1 { font-size: clamp(1.9rem, 4.2vw, 2.9rem); line-height: 1.1; letter-spacing: -0.03em; font-weight: 800; color: #0a0a0f; margin: 0 0 16px; text-wrap: balance; }
  .csv-page h2 { font-size: 1.35rem; line-height: 1.25; letter-spacing: -0.02em; font-weight: 700; color: #0a0a0f; margin: 0; }
  .csv-page p { max-width: 68ch; margin: 0 0 16px; }
  .csv-page .csv-lead { font-size: 18px; margin-bottom: 32px; }
  .csv-page p a { color: #0f766e; text-decoration: underline; }
  .csv-page .csv-error { border: 1px solid #b91c1c; border-radius: 8px; background: #fef2f2; color: #7f1d1d; padding: 12px 16px; }
  .csv-page .csv-hint { font-size: 14px; color: #4b5563; margin: 8px 0 16px; }
  .csv-page .csv-status { min-height: 1.6em; font-size: 14px; color: #0f766e; margin: 8px 0; }
  .csv-page .csv-feedback { margin-top: 32px; }
  .csv-input > label { display: block; font-weight: 600; margin-bottom: 8px; }
  .csv-input textarea, .csv-link input { box-sizing: border-box; width: 100%; border: 1px solid #6b7280; border-radius: 8px; background: #fff; color: #1f2937; padding: 12px; font: 14px/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  .csv-input textarea::placeholder { color: #6b7280; }
  .csv-dragging textarea { border-color: #0f766e; background: #f0fdfa; }
  .csv-link label { display: block; font-size: 14px; font-weight: 600; margin: 0 0 6px; }
  .csv-actions, .csv-bar, .csv-options { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
  .csv-bar { justify-content: space-between; margin-bottom: 16px; }
  .csv-options { gap: 12px 20px; font-size: 14px; margin-bottom: 16px; }
  .csv-options label, .csv-options fieldset { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .csv-options fieldset { border: 0; margin: 0; padding: 0; gap: 8px 14px; min-width: 0; }
  .csv-options legend { float: left; padding: 0; }
  .csv-options select { min-height: 36px; max-width: 220px; border: 1px solid #6b7280; border-radius: 8px; background: #fff; color: #1f2937; padding: 0 8px; font: inherit; }
  .csv-options input[type="checkbox"] { width: 18px; height: 18px; accent-color: #0f766e; }
  .csv-page button, .csv-file { box-sizing: border-box; }
  .csv-actions button, .csv-file { position: relative; display: inline-flex; align-items: center; min-height: 44px; padding: 0 18px; border: 1px solid #6b7280; border-radius: 8px; background: #fff; color: #1f2937; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; }
  .csv-actions button:hover, .csv-file:hover { background: #f3f4f6; }
  .csv-actions .csv-primary { background: #0f766e; border-color: #0f766e; color: #fff; }
  .csv-actions .csv-primary:hover { background: #115e59; }
  .csv-file input { position: absolute; inset: 0; opacity: 0; width: 100%; height: 100%; cursor: pointer; font-size: 0; }
  .csv-page :is(a, button, textarea, select, input, pre):focus-visible, .csv-file:focus-within { outline: 3px solid #0f766e; outline-offset: 2px; }
  .csv-page h2:focus { outline: none; }
  .csv-page section + section { margin-top: 48px; }
  .csv-page .csv-about { max-width: 68ch; }
  .csv-about :is(ol, ul) { margin: 12px 0 0; padding-left: 24px; }
  .csv-about ol { list-style: decimal; }
  .csv-about ul { list-style: disc; }
  .csv-about li { margin-bottom: 8px; }
  .csv-about + p { margin-top: 32px; }
  .csv-page pre { margin: 0; padding: 20px; max-height: 480px; overflow: auto; border-radius: 10px; border: 1px solid #e5e7eb; background: #f9fafb; color: #1f2937; font-size: 14px; line-height: 1.6; }
`;
