import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import { TkxDataGrid, groupPathKey, GROUP_KEY_SEPARATOR } from '../src/components/TkxDataGrid';
import { ThemeProvider } from '../src/themes';
import { quantumDark } from '../src/themes';
import type { DataGridColumn } from '../src/components/TkxDataGrid';

function Wrapper({ children }: { children: React.ReactNode }) {
  return <ThemeProvider theme={quantumDark}>{children}</ThemeProvider>;
}

interface Row {
  id: string;
  name: string;
  age: number;
}

const columns: DataGridColumn<Row>[] = [
  { key: 'name', header: 'Name' },
  { key: 'age', header: 'Age' },
];

const data: Row[] = [
  { id: '1', name: 'Alice', age: 30 },
  { id: '2', name: 'Bob', age: 25 },
];

describe('TkxDataGrid', () => {
  it('renders column headers', () => {
    render(<TkxDataGrid columns={columns} data={data} rowKey="id" />, { wrapper: Wrapper });
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Age')).toBeInTheDocument();
  });

  it('renders data rows', () => {
    render(<TkxDataGrid columns={columns} data={data} rowKey="id" />, { wrapper: Wrapper });
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
  });

  it('renders empty message when data is empty', () => {
    render(<TkxDataGrid columns={columns} data={[]} rowKey="id" emptyMessage="No records" />, { wrapper: Wrapper });
    expect(screen.getByText('No records')).toBeInTheDocument();
  });

  it('renders checkboxes when selectable is true', () => {
    render(<TkxDataGrid columns={columns} data={data} rowKey="id" selectable />, { wrapper: Wrapper });
    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes.length).toBeGreaterThan(0);
  });

  it('calls onSelectionChange when a row checkbox is clicked', () => {
    const onSelectionChange = vi.fn();
    render(
      <TkxDataGrid columns={columns} data={data} rowKey="id" selectable onSelectionChange={onSelectionChange} />,
      { wrapper: Wrapper },
    );
    const checkboxes = screen.getAllByRole('checkbox');
    // Click the first row checkbox (index 1 since 0 is the header select-all)
    checkboxes[1].click();
    expect(onSelectionChange).toHaveBeenCalled();
  });

  // ── Sorting ────────────────────────────────────────────────────────────────

  describe('sorting', () => {
    function getDataRowsText(): string[] {
      const allRows = screen.getAllByRole('row');
      // Drop header rows (those containing columnheader cells)
      const dataRows = allRows.filter(r => within(r).queryAllByRole('columnheader').length === 0);
      return dataRows.map(r => r.textContent || '');
    }

    it('clicking a sortable column header sorts ascending, then descending', () => {
      const sortCols: DataGridColumn<Row>[] = [
        { key: 'name', header: 'Name', sortable: true },
        { key: 'age', header: 'Age', sortable: true },
      ];
      render(<TkxDataGrid columns={sortCols} data={data} rowKey="id" sortable />, { wrapper: Wrapper });

      const nameHeader = screen.getByRole('columnheader', { name: /Name/i });

      // First click: ascending → Alice, Bob
      fireEvent.click(nameHeader);
      let rows = getDataRowsText();
      expect(rows[0]).toContain('Alice');
      expect(rows[1]).toContain('Bob');
      expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');

      // Second click: descending → Bob, Alice
      fireEvent.click(nameHeader);
      rows = getDataRowsText();
      expect(rows[0]).toContain('Bob');
      expect(rows[1]).toContain('Alice');
      expect(nameHeader).toHaveAttribute('aria-sort', 'descending');
    });

    it('numeric columns use numeric comparator (not lexical)', () => {
      const numData: Row[] = [
        { id: '1', name: 'A', age: 2 },
        { id: '2', name: 'B', age: 10 },
        { id: '3', name: 'C', age: 1 },
      ];
      render(
        <TkxDataGrid
          columns={[{ key: 'age', header: 'Age', sortable: true }]}
          data={numData}
          rowKey="id"
          sortable
        />,
        { wrapper: Wrapper },
      );
      fireEvent.click(screen.getByRole('columnheader', { name: /Age/i }));
      const cells = screen.getAllByRole('gridcell').map(c => c.textContent);
      // ascending: 1, 2, 10 (not 1, 10, 2)
      expect(cells).toEqual(['1', '2', '10']);
    });

    it('string columns sort alphabetically (case-insensitive)', () => {
      const strData: Row[] = [
        { id: '1', name: 'banana', age: 0 },
        { id: '2', name: 'Apple', age: 0 },
        { id: '3', name: 'cherry', age: 0 },
      ];
      render(
        <TkxDataGrid
          columns={[{ key: 'name', header: 'Name', sortable: true }]}
          data={strData}
          rowKey="id"
          sortable
        />,
        { wrapper: Wrapper },
      );
      fireEvent.click(screen.getByRole('columnheader', { name: /Name/i }));
      const cells = screen.getAllByRole('gridcell').map(c => c.textContent);
      expect(cells).toEqual(['Apple', 'banana', 'cherry']);
    });

    it('column with sortable: false does not sort on click', () => {
      const cols: DataGridColumn<Row>[] = [
        { key: 'name', header: 'Name', sortable: false },
      ];
      render(<TkxDataGrid columns={cols} data={data} rowKey="id" sortable />, { wrapper: Wrapper });
      const header = screen.getByRole('columnheader', { name: /Name/i });
      // aria-sort should NOT be set on non-sortable columns
      expect(header).not.toHaveAttribute('aria-sort');
      fireEvent.click(header);
      // Order should remain original
      const cells = screen.getAllByRole('gridcell').map(c => c.textContent);
      expect(cells[0]).toBe('Alice');
      expect(cells[1]).toBe('Bob');
    });

    it('external onSort callback is called with key and direction', () => {
      const onSort = vi.fn();
      const cols: DataGridColumn<Row>[] = [
        { key: 'name', header: 'Name', sortable: true },
      ];
      render(
        <TkxDataGrid columns={cols} data={data} rowKey="id" sortable onSort={onSort} />,
        { wrapper: Wrapper },
      );
      fireEvent.click(screen.getByRole('columnheader', { name: /Name/i }));
      expect(onSort).toHaveBeenCalledWith('name', 'asc');
      fireEvent.click(screen.getByRole('columnheader', { name: /Name/i }));
      expect(onSort).toHaveBeenLastCalledWith('name', 'desc');
    });
  });

  // ── Filtering ──────────────────────────────────────────────────────────────

  describe('filtering', () => {
    it('per-column text filter narrows visible rows', () => {
      const cols: DataGridColumn<Row>[] = [
        { key: 'name', header: 'Name', filterable: true },
        { key: 'age', header: 'Age' },
      ];
      render(<TkxDataGrid columns={cols} data={data} rowKey="id" />, { wrapper: Wrapper });
      const filter = screen.getByLabelText('Filter by Name') as HTMLInputElement;
      fireEvent.change(filter, { target: { value: 'Ali' } });
      expect(screen.getByText('Alice')).toBeInTheDocument();
      expect(screen.queryByText('Bob')).not.toBeInTheDocument();
    });

    it('filter is case-insensitive', () => {
      const cols: DataGridColumn<Row>[] = [
        { key: 'name', header: 'Name', filterable: true },
      ];
      render(<TkxDataGrid columns={cols} data={data} rowKey="id" />, { wrapper: Wrapper });
      const filter = screen.getByLabelText('Filter by Name') as HTMLInputElement;
      fireEvent.change(filter, { target: { value: 'BOB' } });
      expect(screen.getByText('Bob')).toBeInTheDocument();
      expect(screen.queryByText('Alice')).not.toBeInTheDocument();
    });

    it('empty filter value shows all rows', () => {
      const cols: DataGridColumn<Row>[] = [
        { key: 'name', header: 'Name', filterable: true },
      ];
      render(<TkxDataGrid columns={cols} data={data} rowKey="id" />, { wrapper: Wrapper });
      const filter = screen.getByLabelText('Filter by Name') as HTMLInputElement;
      fireEvent.change(filter, { target: { value: 'Ali' } });
      expect(screen.queryByText('Bob')).not.toBeInTheDocument();
      fireEvent.change(filter, { target: { value: '' } });
      expect(screen.getByText('Alice')).toBeInTheDocument();
      expect(screen.getByText('Bob')).toBeInTheDocument();
    });

    it('multiple column filters combine with AND', () => {
      const multiData: Row[] = [
        { id: '1', name: 'Alice', age: 30 },
        { id: '2', name: 'Alex', age: 25 },
        { id: '3', name: 'Bob', age: 30 },
      ];
      const cols: DataGridColumn<Row>[] = [
        { key: 'name', header: 'Name', filterable: true },
        { key: 'age', header: 'Age', filterable: true },
      ];
      render(<TkxDataGrid columns={cols} data={multiData} rowKey="id" />, { wrapper: Wrapper });
      fireEvent.change(screen.getByLabelText('Filter by Name'), { target: { value: 'Al' } });
      fireEvent.change(screen.getByLabelText('Filter by Age'), { target: { value: '30' } });
      expect(screen.getByText('Alice')).toBeInTheDocument();
      expect(screen.queryByText('Alex')).not.toBeInTheDocument(); // Al matches but age 25 fails
      expect(screen.queryByText('Bob')).not.toBeInTheDocument();  // age 30 matches but name fails
    });
  });

  // ── Pagination ─────────────────────────────────────────────────────────────

  describe('pagination', () => {
    const bigData: Row[] = Array.from({ length: 12 }, (_, i) => ({
      id: String(i + 1),
      name: `User${i + 1}`,
      age: 20 + i,
    }));

    it('respects pageSize and next/prev buttons navigate pages', () => {
      render(
        <TkxDataGrid columns={columns} data={bigData} rowKey="id" pageSize={5} />,
        { wrapper: Wrapper },
      );
      // First page: User1..User5 visible
      expect(screen.getByText('User1')).toBeInTheDocument();
      expect(screen.getByText('User5')).toBeInTheDocument();
      expect(screen.queryByText('User6')).not.toBeInTheDocument();

      fireEvent.click(screen.getByLabelText('Next page'));
      expect(screen.getByText('User6')).toBeInTheDocument();
      expect(screen.getByText('User10')).toBeInTheDocument();
      expect(screen.queryByText('User1')).not.toBeInTheDocument();

      fireEvent.click(screen.getByLabelText('Previous page'));
      expect(screen.getByText('User1')).toBeInTheDocument();
      expect(screen.queryByText('User6')).not.toBeInTheDocument();
    });

    it('last page renders partial rows correctly', () => {
      // 12 rows, pageSize 5 → page 3 has 2 rows
      render(
        <TkxDataGrid columns={columns} data={bigData} rowKey="id" pageSize={5} />,
        { wrapper: Wrapper },
      );
      fireEvent.click(screen.getByLabelText('Last page'));
      expect(screen.getByText('User11')).toBeInTheDocument();
      expect(screen.getByText('User12')).toBeInTheDocument();
      expect(screen.queryByText('User10')).not.toBeInTheDocument();
      // Range label should show "11–12 of 12"
      expect(screen.getByText(/11.*12.*of.*12/)).toBeInTheDocument();
    });

    it('changing filter resets to page 1', () => {
      const cols: DataGridColumn<Row>[] = [
        { key: 'name', header: 'Name', filterable: true },
        { key: 'age', header: 'Age' },
      ];
      render(
        <TkxDataGrid columns={cols} data={bigData} rowKey="id" pageSize={5} />,
        { wrapper: Wrapper },
      );
      // Navigate to last page
      fireEvent.click(screen.getByLabelText('Last page'));
      expect(screen.getByText('User12')).toBeInTheDocument();
      // Apply a filter — should bounce back to page 1
      fireEvent.change(screen.getByLabelText('Filter by Name'), { target: { value: 'User' } });
      // Page 1 of full filtered set
      expect(screen.getByText('User1')).toBeInTheDocument();
    });

    it('range label reflects total filtered row count', () => {
      render(
        <TkxDataGrid columns={columns} data={bigData} rowKey="id" pageSize={5} />,
        { wrapper: Wrapper },
      );
      // "1–5 of 12"
      expect(screen.getByText(/1.*5.*of.*12/)).toBeInTheDocument();
    });
  });

  // ── Selection ──────────────────────────────────────────────────────────────

  describe('selection', () => {
    it('select-all checkbox selects every visible row', () => {
      const onSelectionChange = vi.fn();
      render(
        <TkxDataGrid columns={columns} data={data} rowKey="id" selectable onSelectionChange={onSelectionChange} />,
        { wrapper: Wrapper },
      );
      const selectAll = screen.getByLabelText('Select all rows');
      fireEvent.click(selectAll);
      expect(onSelectionChange).toHaveBeenCalledWith(['1', '2']);
    });

    it('select-all when all selected deselects every row', () => {
      const onSelectionChange = vi.fn();
      render(
        <TkxDataGrid
          columns={columns}
          data={data}
          rowKey="id"
          selectable
          selectedRows={['1', '2']}
          onSelectionChange={onSelectionChange}
        />,
        { wrapper: Wrapper },
      );
      const deselectAll = screen.getByLabelText('Deselect all rows');
      fireEvent.click(deselectAll);
      expect(onSelectionChange).toHaveBeenCalledWith([]);
    });

    it('indeterminate state when only some rows selected', () => {
      render(
        <TkxDataGrid
          columns={columns}
          data={data}
          rowKey="id"
          selectable
          selectedRows={['1']}
        />,
        { wrapper: Wrapper },
      );
      const headerCheckbox = screen.getAllByRole('checkbox')[0] as HTMLInputElement;
      expect(headerCheckbox.indeterminate).toBe(true);
      expect(headerCheckbox.checked).toBe(false);
    });

    it('onSelectionChange fires with correct row IDs when toggling a row', () => {
      const onSelectionChange = vi.fn();
      render(
        <TkxDataGrid
          columns={columns}
          data={data}
          rowKey="id"
          selectable
          selectedRows={[]}
          onSelectionChange={onSelectionChange}
        />,
        { wrapper: Wrapper },
      );
      // Click Bob's row checkbox by aria-label
      fireEvent.click(screen.getByLabelText('Select row 2'));
      expect(onSelectionChange).toHaveBeenCalledWith(['2']);
    });
  });

  // ── CSV Export ─────────────────────────────────────────────────────────────

  describe('CSV export', () => {
    let createObjectURLSpy: ReturnType<typeof vi.fn>;
    let revokeObjectURLSpy: ReturnType<typeof vi.fn>;
    let clickSpy: ReturnType<typeof vi.spyOn>;
    let anchorHrefs: string[];
    let anchorDownloads: string[];
    let blobContents: string[];

    beforeEach(() => {
      anchorHrefs = [];
      anchorDownloads = [];
      blobContents = [];

      createObjectURLSpy = vi.fn((blob: Blob) => {
        // Read the blob contents synchronously via the constructor parts
        // Note: Blob.text() is async; we hook into Blob construction instead.
        return 'blob:mock-url';
      });
      revokeObjectURLSpy = vi.fn();
      (URL as any).createObjectURL = createObjectURLSpy;
      (URL as any).revokeObjectURL = revokeObjectURLSpy;

      // Intercept Blob to capture CSV content
      const RealBlob = global.Blob;
      (global as any).Blob = class extends RealBlob {
        constructor(parts: BlobPart[], opts?: BlobPropertyBag) {
          super(parts, opts);
          blobContents.push(parts.map(p => String(p)).join(''));
        }
      };

      clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        anchorHrefs.push(this.href);
        anchorDownloads.push(this.download);
      });
    });

    afterEach(() => {
      clickSpy.mockRestore();
      delete (URL as any).createObjectURL;
      delete (URL as any).revokeObjectURL;
    });

    it('renders an Export CSV button when showExport is true', () => {
      render(
        <TkxDataGrid columns={columns} data={data} rowKey="id" showExport />,
        { wrapper: Wrapper },
      );
      expect(screen.getByRole('button', { name: /Export.*CSV/i })).toBeInTheDocument();
    });

    it('CSV content escapes commas, quotes, and newlines per RFC 4180', () => {
      const trickyData = [
        { id: '1', name: 'Smith, John', age: 30 },
        { id: '2', name: 'Quote "inside"', age: 25 },
        { id: '3', name: 'Multi\nLine', age: 40 },
      ];
      render(
        <TkxDataGrid columns={columns} data={trickyData} rowKey="id" showExport />,
        { wrapper: Wrapper },
      );
      fireEvent.click(screen.getByRole('button', { name: /Export.*CSV/i }));

      expect(blobContents.length).toBeGreaterThan(0);
      const csv = blobContents[blobContents.length - 1];
      // Comma → quoted
      expect(csv).toContain('"Smith, John"');
      // Quote → doubled
      expect(csv).toContain('"Quote ""inside"""');
      // Newline → quoted
      expect(csv).toContain('"Multi\nLine"');
      // Header line present
      expect(csv.startsWith('Name,Age')).toBe(true);
    });

    it('exported filename uses exportFileName prop', () => {
      render(
        <TkxDataGrid
          columns={columns}
          data={data}
          rowKey="id"
          showExport
          exportFileName="my-users"
        />,
        { wrapper: Wrapper },
      );
      fireEvent.click(screen.getByRole('button', { name: /Export.*CSV/i }));
      expect(anchorDownloads).toContain('my-users.csv');
    });
  });

  // ── Keyboard / ARIA ────────────────────────────────────────────────────────

  describe('accessibility', () => {
    it('renders grid role with row and gridcell roles', () => {
      render(<TkxDataGrid columns={columns} data={data} rowKey="id" />, { wrapper: Wrapper });
      expect(screen.getByRole('grid')).toBeInTheDocument();
      expect(screen.getAllByRole('row').length).toBeGreaterThan(0);
      expect(screen.getAllByRole('gridcell').length).toBeGreaterThan(0);
      expect(screen.getAllByRole('columnheader').length).toBe(columns.length);
    });

    it('grouped rows sit in a treegrid, because they carry aria-level', () => {
      render(<TkxDataGrid columns={columns} data={data} rowKey="id" groupBy="name" />, { wrapper: Wrapper });
      expect(screen.getByRole('treegrid')).toBeInTheDocument();
      expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    });

    it('filter row: columns without a filter get a plain cell, not an empty header', () => {
      const cols: DataGridColumn<Row>[] = [
        { key: 'name', header: 'Name', filterable: true },
        { key: 'age', header: 'Age' },
      ];
      const { container } = render(
        <TkxDataGrid columns={cols} data={data} rowKey="id" selectable />,
        { wrapper: Wrapper },
      );
      const filterRow = container.querySelector('tr[aria-label="Column filters"]')!;
      expect([...filterRow.children].map(c => c.tagName)).toEqual(['TD', 'TH', 'TD']);
    });

    it('export button: the accessible name starts with the visible text', () => {
      render(<TkxDataGrid columns={columns} data={data} rowKey="id" showExport />, { wrapper: Wrapper });
      const button = screen.getByRole('button', { name: /^Export CSV/ });
      expect(button.textContent).toBe('Export CSV');
    });

    it('headers follow the column alignment', () => {
      const cols: DataGridColumn<Row>[] = [
        { key: 'name', header: 'Name' },
        { key: 'age', header: 'Age', align: 'right' },
      ];
      render(<TkxDataGrid columns={cols} data={data} rowKey="id" />, { wrapper: Wrapper });
      const [name, age] = screen.getAllByRole('columnheader').map(h => h.firstElementChild as HTMLElement);
      expect(name.style.justifyContent).toBe('');
      expect(age.style.justifyContent).toBe('flex-end');
    });

    it('sort headers expose aria-sort reflecting current state', () => {
      const cols: DataGridColumn<Row>[] = [
        { key: 'name', header: 'Name', sortable: true },
      ];
      render(<TkxDataGrid columns={cols} data={data} rowKey="id" sortable />, { wrapper: Wrapper });
      const header = screen.getByRole('columnheader', { name: /Name/i });
      // initial: sortable but unsorted → "none"
      expect(header).toHaveAttribute('aria-sort', 'none');
      fireEvent.click(header);
      expect(header).toHaveAttribute('aria-sort', 'ascending');
      fireEvent.click(header);
      expect(header).toHaveAttribute('aria-sort', 'descending');
    });

    it('selected rows expose aria-selected="true"', () => {
      render(
        <TkxDataGrid
          columns={columns}
          data={data}
          rowKey="id"
          selectable
          selectedRows={['1']}
        />,
        { wrapper: Wrapper },
      );
      const allRows = screen.getAllByRole('row');
      const dataRows = allRows.filter(r => within(r).queryAllByRole('gridcell').length > 0);
      // Row for id=1 should be selected; row for id=2 should not
      const selected = dataRows.filter(r => r.getAttribute('aria-selected') === 'true');
      const unselected = dataRows.filter(r => r.getAttribute('aria-selected') === 'false');
      expect(selected).toHaveLength(1);
      expect(unselected).toHaveLength(1);
    });
  });

  // ── Column pinning ─────────────────────────────────────────────────────────

  describe('column pinning', () => {
    interface PRow { id: string; first: string; second: string; third: string; }
    const pData: PRow[] = [
      { id: '1', first: 'a1', second: 'b1', third: 'c1' },
      { id: '2', first: 'a2', second: 'b2', third: 'c2' },
    ];

    /**
     * Find a header <th> cell by its visible text. screen.getByRole avoids
     * accidentally matching filter inputs.
     */
    function getHeader(name: string): HTMLElement {
      return screen.getByRole('columnheader', { name: new RegExp(name, 'i') });
    }

    it('column with pinned: left renders position: sticky and left: 0px', () => {
      const cols: DataGridColumn<PRow>[] = [
        { key: 'first', header: 'First', pinned: 'left', width: 100 },
        { key: 'second', header: 'Second' },
      ];
      render(<TkxDataGrid columns={cols} data={pData} rowKey="id" />, { wrapper: Wrapper });
      const header = getHeader('First');
      expect(header.style.position).toBe('sticky');
      expect(header.style.left).toBe('0px');
      // Logical DOM order preserved
      const allHeaders = screen.getAllByRole('columnheader');
      expect(allHeaders[0].textContent).toContain('First');
      expect(allHeaders[1].textContent).toContain('Second');
    });

    it('two columns pinned left compute cumulative offset from explicit width', () => {
      const cols: DataGridColumn<PRow>[] = [
        { key: 'first', header: 'First', pinned: 'left', width: 120 },
        { key: 'second', header: 'Second', pinned: 'left', width: 80 },
        { key: 'third', header: 'Third' },
      ];
      render(<TkxDataGrid columns={cols} data={pData} rowKey="id" />, { wrapper: Wrapper });
      const first = getHeader('First');
      const second = getHeader('Second');
      expect(first.style.left).toBe('0px');
      // Second pinned-left column offsets by the width of First (120px)
      expect(second.style.left).toBe('120px');
    });

    it('column with pinned: right renders position: sticky and right: 0px', () => {
      const cols: DataGridColumn<PRow>[] = [
        { key: 'first', header: 'First' },
        { key: 'second', header: 'Second', pinned: 'right', width: 100 },
      ];
      render(<TkxDataGrid columns={cols} data={pData} rowKey="id" />, { wrapper: Wrapper });
      const header = getHeader('Second');
      expect(header.style.position).toBe('sticky');
      expect(header.style.right).toBe('0px');
    });

    it('pinned columns keep DOM order matching logical column order (a11y)', () => {
      const cols: DataGridColumn<PRow>[] = [
        { key: 'first', header: 'First' },
        { key: 'second', header: 'Second', pinned: 'left', width: 100 },
        { key: 'third', header: 'Third', pinned: 'right', width: 100 },
      ];
      render(<TkxDataGrid columns={cols} data={pData} rowKey="id" />, { wrapper: Wrapper });
      const headers = screen.getAllByRole('columnheader');
      // DOM order must match the columns[] array order even though pinned
      // columns visually float to the edges via CSS sticky.
      expect(headers[0].textContent).toContain('First');
      expect(headers[1].textContent).toContain('Second');
      expect(headers[2].textContent).toContain('Third');
    });

    it('sort still works when clicking a pinned column header', () => {
      const sortData: PRow[] = [
        { id: '1', first: 'b', second: 'x', third: 'x' },
        { id: '2', first: 'a', second: 'y', third: 'y' },
      ];
      const cols: DataGridColumn<PRow>[] = [
        { key: 'first', header: 'First', sortable: true, pinned: 'left', width: 100 },
        { key: 'second', header: 'Second' },
      ];
      render(<TkxDataGrid columns={cols} data={sortData} rowKey="id" sortable />, { wrapper: Wrapper });
      const header = getHeader('First');
      fireEvent.click(header);
      expect(header).toHaveAttribute('aria-sort', 'ascending');
      const cells = screen.getAllByRole('gridcell').map(c => c.textContent);
      // first cell of first data row should be 'a' after asc sort
      expect(cells[0]).toBe('a');
    });

    it('row selection still works when the grid has pinned columns', () => {
      const onSelectionChange = vi.fn();
      const cols: DataGridColumn<PRow>[] = [
        { key: 'first', header: 'First', pinned: 'left', width: 100 },
        { key: 'second', header: 'Second' },
      ];
      render(
        <TkxDataGrid
          columns={cols}
          data={pData}
          rowKey="id"
          selectable
          selectedRows={[]}
          onSelectionChange={onSelectionChange}
        />,
        { wrapper: Wrapper },
      );
      fireEvent.click(screen.getByLabelText('Select row 2'));
      expect(onSelectionChange).toHaveBeenCalledWith(['2']);
    });

    it('CSV export includes pinned columns in their logical (column-array) order, not reordered', () => {
      // Set up Blob capture inline — this test sits outside the outer
      // CSV describe block so it doesn't share the beforeEach there.
      const blobContents: string[] = [];
      const RealBlob = global.Blob;
      (global as any).Blob = class extends RealBlob {
        constructor(parts: BlobPart[], opts?: BlobPropertyBag) {
          super(parts, opts);
          blobContents.push(parts.map(p => String(p)).join(''));
        }
      };
      (URL as any).createObjectURL = vi.fn(() => 'blob:mock');
      (URL as any).revokeObjectURL = vi.fn();
      const clickSpy = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => {});

      try {
        const cols: DataGridColumn<PRow>[] = [
          { key: 'first', header: 'First' },
          { key: 'second', header: 'Second', pinned: 'left', width: 100 },
          { key: 'third', header: 'Third', pinned: 'right', width: 100 },
        ];
        render(
          <TkxDataGrid columns={cols} data={pData} rowKey="id" showExport />,
          { wrapper: Wrapper },
        );
        fireEvent.click(screen.getByRole('button', { name: /Export.*CSV/i }));
        const csv = blobContents[blobContents.length - 1];
        // Header line must match the column-array order, NOT pinned-first
        expect(csv.split('\n')[0]).toBe('First,Second,Third');
        // First data row must be 'a1,b1,c1' (logical, not visually reordered)
        expect(csv.split('\n')[1]).toBe('a1,b1,c1');
      } finally {
        (global as any).Blob = RealBlob;
        delete (URL as any).createObjectURL;
        delete (URL as any).revokeObjectURL;
        clickSpy.mockRestore();
      }
    });

    it('data-scrolled-left attribute appears on scroll container after horizontal scroll', () => {
      const cols: DataGridColumn<PRow>[] = [
        { key: 'first', header: 'First', pinned: 'left', width: 100 },
        { key: 'second', header: 'Second' },
        { key: 'third', header: 'Third' },
      ];
      const { container } = render(
        <TkxDataGrid columns={cols} data={pData} rowKey="id" />,
        { wrapper: Wrapper },
      );
      // The scroll container is the div with overflowX: auto that wraps the
      // <table role="grid"> — it is the one with onScroll wired.
      const scrollDiv = container.querySelector('table[role="grid"]')
        ?.parentElement as HTMLElement | null;
      expect(scrollDiv).not.toBeNull();
      // Initially scrollLeft is 0, so no data-scrolled-left attribute
      expect(scrollDiv!.hasAttribute('data-scrolled-left')).toBe(false);

      // Simulate the user scrolling horizontally: jsdom does not lay out so
      // we mock scrollLeft/scrollWidth/clientWidth, then fire a scroll event
      // and flush the rAF the component uses to throttle updates.
      Object.defineProperty(scrollDiv, 'scrollLeft', { configurable: true, value: 50 });
      Object.defineProperty(scrollDiv, 'scrollWidth', { configurable: true, value: 1000 });
      Object.defineProperty(scrollDiv, 'clientWidth', { configurable: true, value: 200 });

      // Flush rAF synchronously
      const rafSpy = vi
        .spyOn(window, 'requestAnimationFrame')
        .mockImplementation((cb: FrameRequestCallback): number => {
          cb(0);
          return 0;
        });

      fireEvent.scroll(scrollDiv!);
      expect(scrollDiv!.hasAttribute('data-scrolled-left')).toBe(true);
      rafSpy.mockRestore();
    });
  });

  // ── Row grouping + aggregations ────────────────────────────────────────────

  describe('row grouping', () => {
    interface GRow {
      id: string;
      name: string;
      category: string;
      price: number;
    }
    const gData: GRow[] = [
      { id: '1', name: 'Phone', category: 'Electronics', price: 600 },
      { id: '2', name: 'Laptop', category: 'Electronics', price: 1200 },
      { id: '3', name: 'TV', category: 'Electronics', price: 800 },
      { id: '4', name: 'Shirt', category: 'Clothing', price: 30 },
      { id: '5', name: 'Pants', category: 'Clothing', price: 50 },
    ];
    const baseCols: DataGridColumn<GRow>[] = [
      { key: 'category', header: 'Category' },
      { key: 'name', header: 'Name' },
      { key: 'price', header: 'Price' },
    ];

    function getGroupRows(): HTMLElement[] {
      // Group header rows carry data-group-row="" via the component.
      return Array.from(document.querySelectorAll('[data-group-row]')) as HTMLElement[];
    }
    function getDetailRows(): HTMLElement[] {
      // Detail rows under a group carry data-group-key but NOT data-group-row.
      return Array.from(
        document.querySelectorAll('tr[data-group-key]:not([data-group-row])'),
      ) as HTMLElement[];
    }

    it('groupBy="category" renders one group header per distinct value with correct row counts', () => {
      render(
        <TkxDataGrid columns={baseCols} data={gData} rowKey="id" groupBy="category" />,
        { wrapper: Wrapper },
      );
      const groupRows = getGroupRows();
      expect(groupRows.length).toBe(2);
      const text = groupRows.map(r => r.textContent || '').join(' | ');
      expect(text).toContain('Electronics');
      expect(text).toContain('3 rows');
      expect(text).toContain('Clothing');
      expect(text).toContain('2 rows');
    });

    it('clicking a group header collapses the group (detail rows leave the DOM)', () => {
      render(
        <TkxDataGrid columns={baseCols} data={gData} rowKey="id" groupBy="category" />,
        { wrapper: Wrapper },
      );
      expect(getDetailRows().length).toBe(5);
      const electronicsHeader = getGroupRows().find(r =>
        (r.textContent || '').includes('Electronics'),
      )!;
      fireEvent.click(electronicsHeader);
      // 3 electronics rows gone; 2 clothing rows remain
      expect(getDetailRows().length).toBe(2);
    });

    it('clicking a collapsed group header re-expands it', () => {
      render(
        <TkxDataGrid
          columns={baseCols}
          data={gData}
          rowKey="id"
          groupBy="category"
          defaultExpandedGroups="none"
        />,
        { wrapper: Wrapper },
      );
      expect(getDetailRows().length).toBe(0);
      const electronicsHeader = getGroupRows().find(r =>
        (r.textContent || '').includes('Electronics'),
      )!;
      fireEvent.click(electronicsHeader);
      expect(getDetailRows().length).toBe(3);
    });

    it("aggregate: 'sum' renders sum of numeric column in the group header", () => {
      const cols: DataGridColumn<GRow>[] = [
        { key: 'category', header: 'Category' },
        { key: 'name', header: 'Name' },
        { key: 'price', header: 'Price', aggregate: 'sum' },
      ];
      render(
        <TkxDataGrid columns={cols} data={gData} rowKey="id" groupBy="category" />,
        { wrapper: Wrapper },
      );
      const electronicsHeader = getGroupRows().find(r =>
        (r.textContent || '').includes('Electronics'),
      )!;
      // 600 + 1200 + 800 = 2600
      expect(electronicsHeader.textContent).toContain('2600');
    });

    it("aggregate: 'avg' renders average", () => {
      const cols: DataGridColumn<GRow>[] = [
        { key: 'category', header: 'Category' },
        { key: 'price', header: 'Price', aggregate: 'avg' },
      ];
      render(
        <TkxDataGrid columns={cols} data={gData} rowKey="id" groupBy="category" />,
        { wrapper: Wrapper },
      );
      const clothingHeader = getGroupRows().find(r =>
        (r.textContent || '').includes('Clothing'),
      )!;
      // (30 + 50) / 2 = 40
      expect(clothingHeader.textContent).toContain('40');
    });

    it("aggregate: 'count' works on non-numeric columns", () => {
      const cols: DataGridColumn<GRow>[] = [
        { key: 'category', header: 'Category' },
        { key: 'name', header: 'Name', aggregate: 'count' },
      ];
      render(
        <TkxDataGrid columns={cols} data={gData} rowKey="id" groupBy="category" />,
        { wrapper: Wrapper },
      );
      const electronicsHeader = getGroupRows().find(r =>
        (r.textContent || '').includes('Electronics'),
      )!;
      // Count aggregate cell rendered in the Name column → '3'
      const nameAgg = electronicsHeader.querySelector('[data-group-agg="name"]');
      expect(nameAgg?.textContent).toBe('3');
    });

    it("aggregate: 'min' and 'max' both work", () => {
      const cols: DataGridColumn<GRow>[] = [
        { key: 'category', header: 'Category' },
        { key: 'price', header: 'Price', aggregate: 'min' },
      ];
      const { rerender } = render(
        <TkxDataGrid columns={cols} data={gData} rowKey="id" groupBy="category" />,
        { wrapper: Wrapper },
      );
      let electronicsHeader = getGroupRows().find(r =>
        (r.textContent || '').includes('Electronics'),
      )!;
      expect(electronicsHeader.querySelector('[data-group-agg="price"]')?.textContent).toBe('600');

      rerender(
        <Wrapper>
          <TkxDataGrid
            columns={[
              { key: 'category', header: 'Category' },
              { key: 'price', header: 'Price', aggregate: 'max' },
            ]}
            data={gData}
            rowKey="id"
            groupBy="category"
          />
        </Wrapper>,
      );
      electronicsHeader = getGroupRows().find(r =>
        (r.textContent || '').includes('Electronics'),
      )!;
      expect(electronicsHeader.querySelector('[data-group-agg="price"]')?.textContent).toBe('1200');
    });

    it('custom aggregate function runs and its result renders', () => {
      const cols: DataGridColumn<GRow>[] = [
        { key: 'category', header: 'Category' },
        { key: 'price', header: 'Price', aggregate: (rows) => `~$${rows.length * 100}` },
      ];
      render(
        <TkxDataGrid columns={cols} data={gData} rowKey="id" groupBy="category" />,
        { wrapper: Wrapper },
      );
      const electronicsHeader = getGroupRows().find(r =>
        (r.textContent || '').includes('Electronics'),
      )!;
      expect(electronicsHeader.querySelector('[data-group-agg="price"]')?.textContent).toBe('~$300');
    });

    it('defaultExpandedGroups="none" starts everything collapsed', () => {
      render(
        <TkxDataGrid
          columns={baseCols}
          data={gData}
          rowKey="id"
          groupBy="category"
          defaultExpandedGroups="none"
        />,
        { wrapper: Wrapper },
      );
      expect(getGroupRows().length).toBe(2);
      expect(getDetailRows().length).toBe(0);
    });

    it('defaultExpandedGroups=["Electronics"] starts only that group expanded', () => {
      render(
        <TkxDataGrid
          columns={baseCols}
          data={gData}
          rowKey="id"
          groupBy="category"
          defaultExpandedGroups={['Electronics']}
        />,
        { wrapper: Wrapper },
      );
      // Only the 3 Electronics rows are rendered as details
      expect(getDetailRows().length).toBe(3);
    });

    it('onGroupToggle fires with (key, expanded) when a group is toggled', () => {
      const onGroupToggle = vi.fn();
      render(
        <TkxDataGrid
          columns={baseCols}
          data={gData}
          rowKey="id"
          groupBy="category"
          onGroupToggle={onGroupToggle}
        />,
        { wrapper: Wrapper },
      );
      const electronicsHeader = getGroupRows().find(r =>
        (r.textContent || '').includes('Electronics'),
      )!;
      fireEvent.click(electronicsHeader);
      expect(onGroupToggle).toHaveBeenCalledWith('Electronics', false);
      fireEvent.click(electronicsHeader);
      expect(onGroupToggle).toHaveBeenLastCalledWith('Electronics', true);
    });

    it('aria-expanded on the disclosure cell reflects state', () => {
      render(
        <TkxDataGrid
          columns={baseCols}
          data={gData}
          rowKey="id"
          groupBy="category"
        />,
        { wrapper: Wrapper },
      );
      const electronicsHeader = getGroupRows().find(r =>
        (r.textContent || '').includes('Electronics'),
      )!;
      const disclosure = electronicsHeader.querySelector('[aria-expanded]');
      expect(disclosure).not.toBeNull();
      expect(disclosure!.getAttribute('aria-expanded')).toBe('true');
      fireEvent.click(electronicsHeader);
      const after = electronicsHeader.querySelector('[aria-expanded]');
      expect(after!.getAttribute('aria-expanded')).toBe('false');
    });

    it('CSV export skips group headers — only detail rows are exported', () => {
      const blobContents: string[] = [];
      const RealBlob = global.Blob;
      (global as any).Blob = class extends RealBlob {
        constructor(parts: BlobPart[], opts?: BlobPropertyBag) {
          super(parts, opts);
          blobContents.push(parts.map(p => String(p)).join(''));
        }
      };
      (URL as any).createObjectURL = vi.fn(() => 'blob:mock');
      (URL as any).revokeObjectURL = vi.fn();
      const clickSpy = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => {});
      try {
        render(
          <TkxDataGrid
            columns={baseCols}
            data={gData}
            rowKey="id"
            groupBy="category"
            showExport
          />,
          { wrapper: Wrapper },
        );
        fireEvent.click(screen.getByRole('button', { name: /Export.*CSV/i }));
        const csv = blobContents[blobContents.length - 1];
        const lines = csv.split('\n');
        // 1 header line + 5 data rows, no group separator lines
        expect(lines.length).toBe(6);
        expect(lines[0]).toBe('Category,Name,Price');
        // "(3 rows)" or similar group-header text must NOT appear anywhere
        expect(csv).not.toContain('rows)');
      } finally {
        (global as any).Blob = RealBlob;
        delete (URL as any).createObjectURL;
        delete (URL as any).revokeObjectURL;
        clickSpy.mockRestore();
      }
    });

    it('groupBy + filter compose: only matching rows appear inside groups', () => {
      const cols: DataGridColumn<GRow>[] = [
        { key: 'category', header: 'Category' },
        { key: 'name', header: 'Name', filterable: true },
        { key: 'price', header: 'Price' },
      ];
      render(
        <TkxDataGrid columns={cols} data={gData} rowKey="id" groupBy="category" />,
        { wrapper: Wrapper },
      );
      fireEvent.change(screen.getByLabelText('Filter by Name'), { target: { value: 'phone' } });
      // Only Electronics group survives, with 1 row
      const groupRows = getGroupRows();
      expect(groupRows.length).toBe(1);
      expect(groupRows[0].textContent).toContain('Electronics');
      expect(groupRows[0].textContent).toContain('1 row');
      expect(getDetailRows().length).toBe(1);
    });

    it('groupBy referencing a non-existent column logs a warning and renders ungrouped', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      render(
        <TkxDataGrid columns={baseCols} data={gData} rowKey="id" groupBy="bogus" />,
        { wrapper: Wrapper },
      );
      // No group rows rendered
      expect(getGroupRows().length).toBe(0);
      // But all data rows still rendered
      const allRows = screen.getAllByRole('row');
      const dataRows = allRows.filter(r => within(r).queryAllByRole('gridcell').length > 0);
      expect(dataRows.length).toBe(5);
      expect(warn).toHaveBeenCalled();
      warn.mockRestore();
    });

    it('column pinning still works under grouping (pinned column DOM order preserved)', () => {
      const cols: DataGridColumn<GRow>[] = [
        { key: 'category', header: 'Category' },
        { key: 'name', header: 'Name', pinned: 'left', width: 100 },
        { key: 'price', header: 'Price' },
      ];
      render(
        <TkxDataGrid columns={cols} data={gData} rowKey="id" groupBy="category" />,
        { wrapper: Wrapper },
      );
      // Header order matches column order
      const headers = screen.getAllByRole('columnheader');
      expect(headers[0].textContent).toContain('Category');
      expect(headers[1].textContent).toContain('Name');
      expect(headers[2].textContent).toContain('Price');
      // Group rows render and pinned-name cell still has data-pinned attr
      const groupRow = getGroupRows()[0];
      const pinnedCell = groupRow.querySelector('td[data-pinned="left"]');
      expect(pinnedCell).not.toBeNull();
    });
  });

  // ── Multi-level row grouping ───────────────────────────────────────────────

  describe('multi-level row grouping', () => {
    interface MRow {
      id: string;
      region: string;
      dept: string;
      team: string;
      name: string;
      amount: number;
    }
    const mData: MRow[] = [
      { id: '1', region: 'EMEA', dept: 'Sales', team: 'North', name: 'Ann', amount: 100 },
      { id: '2', region: 'EMEA', dept: 'Sales', team: 'South', name: 'Ben', amount: 200 },
      { id: '3', region: 'EMEA', dept: 'Eng', team: 'Core', name: 'Cat', amount: 300 },
      { id: '4', region: 'APAC', dept: 'Sales', team: 'North', name: 'Dan', amount: 400 },
      { id: '5', region: 'APAC', dept: 'Eng', team: 'Core', name: 'Eve', amount: 500 },
      { id: '6', region: 'APAC', dept: 'Eng', team: 'Infra', name: 'Fay', amount: 600 },
    ];
    const mCols: DataGridColumn<MRow>[] = [
      { key: 'region', header: 'Region' },
      { key: 'dept', header: 'Dept' },
      { key: 'team', header: 'Team' },
      { key: 'name', header: 'Name' },
      { key: 'amount', header: 'Amount', aggregate: 'sum' },
    ];

    const groupRows = () =>
      Array.from(document.querySelectorAll('[data-group-row]')) as HTMLElement[];
    const detailRows = () =>
      Array.from(
        document.querySelectorAll('tr[data-group-key]:not([data-group-row])'),
      ) as HTMLElement[];
    const headerByKey = (key: string) =>
      document.querySelector(`[data-group-row][data-group-key="${key}"]`) as HTMLElement | null;
    const aggOf = (row: HTMLElement, col: string) =>
      row.querySelector(`[data-group-agg="${col}"]`)?.textContent ?? null;

    it('two-level groupBy renders level-0 and level-1 headers with leaf row counts', () => {
      render(
        <TkxDataGrid columns={mCols} data={mData} rowKey="id" groupBy={['region', 'dept']} />,
        { wrapper: Wrapper },
      );
      const rows = groupRows();
      // 2 regions + (EMEA: Sales, Eng) + (APAC: Sales, Eng) = 6 headers
      expect(rows.length).toBe(6);
      expect(rows.filter(r => r.dataset.groupLevel === '0').length).toBe(2);
      expect(rows.filter(r => r.dataset.groupLevel === '1').length).toBe(4);
      expect(headerByKey('EMEA')!.textContent).toContain('3 rows');
      expect(headerByKey(groupPathKey('EMEA', 'Sales'))!.textContent).toContain('2 rows');
      expect(headerByKey(groupPathKey('EMEA', 'Eng'))!.textContent).toContain('1 row');
      expect(detailRows().length).toBe(6);
    });

    it('three-level groupBy nests headers in document order (parent before children)', () => {
      render(
        <TkxDataGrid
          columns={mCols}
          data={mData}
          rowKey="id"
          groupBy={['region', 'dept', 'team']}
        />,
        { wrapper: Wrapper },
      );
      const levels = groupRows().map(r => r.dataset.groupLevel);
      // EMEA > Sales > North, South ; EMEA > Eng > Core ; APAC > Sales > North ; APAC > Eng > Core, Infra
      expect(levels).toEqual(['0', '1', '2', '2', '1', '2', '0', '1', '2', '1', '2', '2']);
      expect(headerByKey(groupPathKey('APAC', 'Eng', 'Infra'))!.textContent).toContain('Infra');
    });

    it('aggregates roll up per level over all leaf rows beneath each header', () => {
      render(
        <TkxDataGrid
          columns={mCols}
          data={mData}
          rowKey="id"
          groupBy={['region', 'dept', 'team']}
        />,
        { wrapper: Wrapper },
      );
      expect(aggOf(headerByKey('EMEA')!, 'amount')).toBe('600');
      expect(aggOf(headerByKey('APAC')!, 'amount')).toBe('1500');
      expect(aggOf(headerByKey(groupPathKey('EMEA', 'Sales'))!, 'amount')).toBe('300');
      expect(aggOf(headerByKey(groupPathKey('APAC', 'Eng'))!, 'amount')).toBe('1100');
      expect(aggOf(headerByKey(groupPathKey('APAC', 'Eng', 'Infra'))!, 'amount')).toBe('600');
    });

    it('collapsing a level-0 header hides all descendant headers and detail rows', () => {
      render(
        <TkxDataGrid columns={mCols} data={mData} rowKey="id" groupBy={['region', 'dept']} />,
        { wrapper: Wrapper },
      );
      fireEvent.click(headerByKey('EMEA')!);
      expect(headerByKey(groupPathKey('EMEA', 'Sales'))).toBeNull();
      expect(headerByKey(groupPathKey('EMEA', 'Eng'))).toBeNull();
      expect(detailRows().length).toBe(3); // only APAC rows remain
      expect(groupRows().length).toBe(4); // EMEA, APAC, APAC/Sales, APAC/Eng
      // Re-expanding brings the sub-groups back with their own prior state
      fireEvent.click(headerByKey('EMEA')!);
      expect(headerByKey(groupPathKey('EMEA', 'Sales'))).not.toBeNull();
      expect(detailRows().length).toBe(6);
    });

    it('collapsing a nested header hides only its own detail rows', () => {
      render(
        <TkxDataGrid columns={mCols} data={mData} rowKey="id" groupBy={['region', 'dept']} />,
        { wrapper: Wrapper },
      );
      fireEvent.click(headerByKey(groupPathKey('EMEA', 'Sales'))!);
      expect(detailRows().length).toBe(4);
      expect(screen.queryByText('Ann')).not.toBeInTheDocument();
      expect(screen.getByText('Cat')).toBeInTheDocument();
      expect(groupRows().length).toBe(6);
    });

    it('defaultExpandedGroups accepts path keys', () => {
      render(
        <TkxDataGrid
          columns={mCols}
          data={mData}
          rowKey="id"
          groupBy={['region', 'dept']}
          defaultExpandedGroups={['APAC', groupPathKey('APAC', 'Eng')]}
        />,
        { wrapper: Wrapper },
      );
      // EMEA collapsed → no EMEA sub-headers; APAC open; APAC/Sales closed; APAC/Eng open
      expect(headerByKey(groupPathKey('EMEA', 'Sales'))).toBeNull();
      expect(headerByKey(groupPathKey('APAC', 'Sales'))).not.toBeNull();
      expect(detailRows().map(r => r.textContent)).toEqual(
        expect.arrayContaining([expect.stringContaining('Eve'), expect.stringContaining('Fay')]),
      );
      expect(detailRows().length).toBe(2);
    });

    it('onGroupToggle fires with the path key for nested headers', () => {
      const onGroupToggle = vi.fn();
      render(
        <TkxDataGrid
          columns={mCols}
          data={mData}
          rowKey="id"
          groupBy={['region', 'dept']}
          onGroupToggle={onGroupToggle}
        />,
        { wrapper: Wrapper },
      );
      fireEvent.click(headerByKey(groupPathKey('EMEA', 'Eng'))!);
      expect(onGroupToggle).toHaveBeenCalledWith(groupPathKey('EMEA', 'Eng'), false);
      fireEvent.click(headerByKey('APAC')!);
      expect(onGroupToggle).toHaveBeenLastCalledWith('APAC', false);
    });

    it('path keys use a separator that cannot collide with "/" in values', () => {
      const slashData: MRow[] = [
        { id: '1', region: 'A/B', dept: 'C', team: 't', name: 'x', amount: 1 },
        { id: '2', region: 'A', dept: 'B/C', team: 't', name: 'y', amount: 2 },
      ];
      render(
        <TkxDataGrid
          columns={mCols}
          data={slashData}
          rowKey="id"
          groupBy={['region', 'dept']}
        />,
        { wrapper: Wrapper },
      );
      expect(GROUP_KEY_SEPARATOR).toBe('\u001F');
      expect(groupPathKey('A/B', 'C')).not.toBe(groupPathKey('A', 'B/C'));
      expect(headerByKey(groupPathKey('A/B', 'C'))).not.toBeNull();
      expect(headerByKey(groupPathKey('A', 'B/C'))).not.toBeNull();
    });

    it('aria-level reflects nesting: headers at level+1, detail rows at depth+1', () => {
      render(
        <TkxDataGrid
          columns={mCols}
          data={mData}
          rowKey="id"
          groupBy={['region', 'dept', 'team']}
        />,
        { wrapper: Wrapper },
      );
      expect(headerByKey('EMEA')!.getAttribute('aria-level')).toBe('1');
      expect(headerByKey(groupPathKey('EMEA', 'Sales'))!.getAttribute('aria-level')).toBe('2');
      expect(
        headerByKey(groupPathKey('EMEA', 'Sales', 'North'))!.getAttribute('aria-level'),
      ).toBe('3');
      expect(detailRows()[0].getAttribute('aria-level')).toBe('4');
      // Every row in the body has role="row"
      for (const r of [...groupRows(), ...detailRows()]) {
        expect(r.getAttribute('role')).toBe('row');
      }
    });

    it('nested header disclosure cell exposes aria-expanded and aria-controls over descendants', () => {
      render(
        <TkxDataGrid columns={mCols} data={mData} rowKey="id" groupBy={['region', 'dept']} />,
        { wrapper: Wrapper },
      );
      const emea = headerByKey('EMEA')!;
      const disclosure = emea.querySelector('[aria-expanded]')!;
      expect(disclosure.getAttribute('aria-expanded')).toBe('true');
      const ids = disclosure.getAttribute('aria-controls')!.trim().split(/\s+/);
      // EMEA controls: 2 sub-headers + 3 detail rows
      expect(ids.length).toBe(5);
      for (const id of ids) expect(document.getElementById(id)).not.toBeNull();
      expect(ids).toContain(headerByKey(groupPathKey('EMEA', 'Sales'))!.id);
      const sub = headerByKey(groupPathKey('EMEA', 'Sales'))!.querySelector('[aria-expanded]')!;
      expect(sub.getAttribute('aria-controls')!.trim().split(/\s+/).length).toBe(2);
    });

    it('nested headers indent by level * indentSize', () => {
      render(
        <TkxDataGrid
          columns={mCols}
          data={mData}
          rowKey="id"
          groupBy={['region', 'dept', 'team']}
          indentSize={20}
        />,
        { wrapper: Wrapper },
      );
      const spacerWidth = (row: HTMLElement) => {
        const spacer = row.querySelector('td span span[aria-hidden="true"]') as HTMLElement | null;
        return spacer ? spacer.style.width : '0';
      };
      expect(spacerWidth(headerByKey('EMEA')!)).toBe('0');
      expect(spacerWidth(headerByKey(groupPathKey('EMEA', 'Sales'))!)).toBe('20px');
      expect(spacerWidth(headerByKey(groupPathKey('EMEA', 'Sales', 'North'))!)).toBe('40px');
    });

    it('keyboard: ArrowLeft/ArrowRight on a nested header cell collapse/expand it; Enter toggles', () => {
      render(
        <TkxDataGrid columns={mCols} data={mData} rowKey="id" groupBy={['region', 'dept']} />,
        { wrapper: Wrapper },
      );
      const sub = headerByKey(groupPathKey('EMEA', 'Sales'))!;
      const cell = sub.querySelector('td[role="rowheader"]') as HTMLTableCellElement;
      cell.focus();
      fireEvent.keyDown(cell, { key: 'ArrowLeft' });
      expect(screen.queryByText('Ann')).not.toBeInTheDocument();
      const subAgain = headerByKey(groupPathKey('EMEA', 'Sales'))!;
      const cellAgain = subAgain.querySelector('td[role="rowheader"]') as HTMLTableCellElement;
      fireEvent.keyDown(cellAgain, { key: 'ArrowRight' });
      expect(screen.getByText('Ann')).toBeInTheDocument();
      fireEvent.keyDown(
        headerByKey(groupPathKey('EMEA', 'Sales'))!.querySelector('td[role="rowheader"]')!,
        { key: 'Enter' },
      );
      expect(screen.queryByText('Ann')).not.toBeInTheDocument();
    });

    it('keyboard: ArrowDown walks from a level-0 header through nested headers and detail rows', () => {
      render(
        <TkxDataGrid columns={mCols} data={mData} rowKey="id" groupBy={['region', 'dept']} />,
        { wrapper: Wrapper },
      );
      const first = headerByKey('EMEA')!.querySelector('td[role="rowheader"]') as HTMLTableCellElement;
      first.focus();
      fireEvent.keyDown(first, { key: 'ArrowDown' });
      expect(document.activeElement!.closest('tr')).toBe(headerByKey(groupPathKey('EMEA', 'Sales')));
      fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
      expect(document.activeElement!.closest('tr')!.textContent).toContain('Ann');
    });

    it('sorting applies within leaf groups while group structure is preserved', () => {
      render(
        <TkxDataGrid
          columns={mCols.map(c => ({ ...c, sortable: true }))}
          data={mData}
          rowKey="id"
          sortable
          groupBy={['region', 'dept']}
        />,
        { wrapper: Wrapper },
      );
      const amountHeader = screen.getByRole('columnheader', { name: /amount/i });
      fireEvent.click(amountHeader); // asc
      fireEvent.click(amountHeader); // desc
      const names = detailRows().map(r => r.querySelectorAll('td')[3].textContent);
      // Groups ordered by first appearance in the sorted list (APAC first,
      // since Fay=600 sorts first), rows descending inside each leaf group.
      expect(names).toEqual(['Fay', 'Eve', 'Dan', 'Cat', 'Ben', 'Ann']);
      expect(groupRows()[0].textContent).toContain('APAC');
      expect(groupRows()[1].textContent).toContain('Eng');
    });

    it('filter composes with multi-level grouping (empty groups disappear)', () => {
      render(
        <TkxDataGrid
          columns={mCols.map(c => ({ ...c, filterable: true }))}
          data={mData}
          rowKey="id"
          showFilters
          groupBy={['region', 'dept']}
        />,
        { wrapper: Wrapper },
      );
      const inputs = screen.getAllByRole('textbox');
      fireEvent.change(inputs[3], { target: { value: 'Fay' } });
      expect(detailRows().length).toBe(1);
      expect(groupRows().map(r => r.dataset.groupKey)).toEqual(['APAC', groupPathKey('APAC', 'Eng')]);
    });

    it('backward compat: groupBy="region" and groupBy={["region"]} are equivalent and keep plain keys', () => {
      const onGroupToggle = vi.fn();
      const { unmount } = render(
        <TkxDataGrid
          columns={mCols}
          data={mData}
          rowKey="id"
          groupBy="region"
          defaultExpandedGroups={['APAC']}
          onGroupToggle={onGroupToggle}
        />,
        { wrapper: Wrapper },
      );
      const single = groupRows().map(r => [r.dataset.groupKey, r.dataset.groupLevel, r.textContent]);
      expect(single.map(s => s[0])).toEqual(['EMEA', 'APAC']);
      expect(detailRows().length).toBe(3);
      expect(detailRows()[0].getAttribute('data-group-key')).toBe('APAC');
      fireEvent.click(headerByKey('EMEA')!);
      expect(onGroupToggle).toHaveBeenCalledWith('EMEA', true);
      unmount();
      render(
        <TkxDataGrid
          columns={mCols}
          data={mData}
          rowKey="id"
          groupBy={['region']}
          defaultExpandedGroups={['APAC']}
        />,
        { wrapper: Wrapper },
      );
      const arr = groupRows().map(r => [r.dataset.groupKey, r.dataset.groupLevel, r.textContent]);
      expect(arr).toEqual(single);
      expect(detailRows().length).toBe(3);
    });

    it('an unknown key anywhere in the array logs a warning and renders ungrouped', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      render(
        <TkxDataGrid columns={mCols} data={mData} rowKey="id" groupBy={['region', 'nope']} />,
        { wrapper: Wrapper },
      );
      expect(groupRows().length).toBe(0);
      expect(screen.getAllByRole('row').length).toBe(7); // header + 6
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('nope'));
      warn.mockRestore();
    });
  });

  // ── Cell editing ───────────────────────────────────────────────────────────

  describe('cell editing', () => {
    interface ERow {
      id: string;
      name: string;
      age: number;
      role: string;
      locked?: boolean;
    }
    const eData: ERow[] = [
      { id: '1', name: 'Alice', age: 30, role: 'admin' },
      { id: '2', name: 'Bob', age: 25, role: 'user' },
    ];

    function getCellByText(text: string): HTMLElement {
      // Walks gridcells and finds one containing the supplied text. Avoids
      // false matches against header cells.
      const cells = screen.getAllByRole('gridcell');
      const found = cells.find(c => (c.textContent || '').trim() === text);
      if (!found) throw new Error(`No cell with exact text "${text}"`);
      return found;
    }

    it('column without `editable` does not enter edit mode on double-click', () => {
      const cols: DataGridColumn<ERow>[] = [
        { key: 'name', header: 'Name' },
        { key: 'age', header: 'Age' },
      ];
      render(
        <TkxDataGrid columns={cols} data={eData} rowKey="id" />,
        { wrapper: Wrapper },
      );
      const cell = getCellByText('Alice');
      fireEvent.doubleClick(cell);
      // No editor input should appear
      expect(screen.queryByLabelText('Edit Name')).not.toBeInTheDocument();
    });

    it('column with editable: true enters edit mode on double-click', () => {
      const cols: DataGridColumn<ERow>[] = [
        { key: 'name', header: 'Name', editable: true },
      ];
      render(
        <TkxDataGrid columns={cols} data={eData} rowKey="id" />,
        { wrapper: Wrapper },
      );
      fireEvent.doubleClick(getCellByText('Alice'));
      const input = screen.getByLabelText('Edit Name') as HTMLInputElement;
      expect(input).toBeInTheDocument();
      expect(input.value).toBe('Alice');
    });

    it('editing + Enter commits and fires onCellEdit with correct args', () => {
      const onCellEdit = vi.fn();
      const cols: DataGridColumn<ERow>[] = [
        { key: 'name', header: 'Name', editable: true },
      ];
      render(
        <TkxDataGrid
          columns={cols}
          data={eData}
          rowKey="id"
          onCellEdit={onCellEdit}
        />,
        { wrapper: Wrapper },
      );
      fireEvent.doubleClick(getCellByText('Alice'));
      const input = screen.getByLabelText('Edit Name') as HTMLInputElement;
      fireEvent.change(input, { target: { value: 'Alicia' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(onCellEdit).toHaveBeenCalledWith(
        expect.objectContaining({
          rowId: '1',
          columnKey: 'name',
          newValue: 'Alicia',
          oldValue: 'Alice',
        }),
      );
      // Editor leaves the DOM
      expect(screen.queryByLabelText('Edit Name')).not.toBeInTheDocument();
    });

    it('editing + Escape cancels, fires onCellEditCancel, cell text reverts', () => {
      const onCellEdit = vi.fn();
      const onCellEditCancel = vi.fn();
      const cols: DataGridColumn<ERow>[] = [
        { key: 'name', header: 'Name', editable: true },
      ];
      render(
        <TkxDataGrid
          columns={cols}
          data={eData}
          rowKey="id"
          onCellEdit={onCellEdit}
          onCellEditCancel={onCellEditCancel}
        />,
        { wrapper: Wrapper },
      );
      fireEvent.doubleClick(getCellByText('Alice'));
      const input = screen.getByLabelText('Edit Name') as HTMLInputElement;
      fireEvent.change(input, { target: { value: 'Bogus' } });
      fireEvent.keyDown(input, { key: 'Escape' });
      expect(onCellEditCancel).toHaveBeenCalledWith(
        expect.objectContaining({ rowId: '1', columnKey: 'name' }),
      );
      expect(onCellEdit).not.toHaveBeenCalled();
      // Original text still visible
      expect(screen.getByText('Alice')).toBeInTheDocument();
    });

    it('blur commits the edit (same as Enter)', () => {
      const onCellEdit = vi.fn();
      const cols: DataGridColumn<ERow>[] = [
        { key: 'name', header: 'Name', editable: true },
      ];
      render(
        <TkxDataGrid
          columns={cols}
          data={eData}
          rowKey="id"
          onCellEdit={onCellEdit}
        />,
        { wrapper: Wrapper },
      );
      fireEvent.doubleClick(getCellByText('Alice'));
      const input = screen.getByLabelText('Edit Name') as HTMLInputElement;
      fireEvent.change(input, { target: { value: 'Allison' } });
      fireEvent.blur(input);
      expect(onCellEdit).toHaveBeenCalledWith(
        expect.objectContaining({ newValue: 'Allison', oldValue: 'Alice' }),
      );
    });

    it('validateCell returning a string blocks commit and shows error message', () => {
      const onCellEdit = vi.fn();
      const cols: DataGridColumn<ERow>[] = [
        {
          key: 'name',
          header: 'Name',
          editable: true,
          validateCell: (v: any) => (String(v).length < 2 ? 'Too short' : null),
        },
      ];
      render(
        <TkxDataGrid
          columns={cols}
          data={eData}
          rowKey="id"
          onCellEdit={onCellEdit}
        />,
        { wrapper: Wrapper },
      );
      fireEvent.doubleClick(getCellByText('Alice'));
      const input = screen.getByLabelText('Edit Name') as HTMLInputElement;
      fireEvent.change(input, { target: { value: 'X' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      // Editor remains, onCellEdit not called, error visible
      expect(onCellEdit).not.toHaveBeenCalled();
      expect(screen.getByLabelText('Edit Name')).toBeInTheDocument();
      expect(screen.getByRole('alert').textContent).toBe('Too short');
    });

    it('number editor renders type="number"', () => {
      const cols: DataGridColumn<ERow>[] = [
        { key: 'age', header: 'Age', editable: true, editor: 'number' },
      ];
      render(
        <TkxDataGrid columns={cols} data={eData} rowKey="id" />,
        { wrapper: Wrapper },
      );
      fireEvent.doubleClick(getCellByText('30'));
      const input = screen.getByLabelText('Edit Age') as HTMLInputElement;
      expect(input.type).toBe('number');
    });

    it('select editor renders a <select> with supplied options', () => {
      const cols: DataGridColumn<ERow>[] = [
        {
          key: 'role',
          header: 'Role',
          editable: true,
          editor: 'select',
          editorOptions: {
            options: [
              { value: 'admin', label: 'Administrator' },
              { value: 'user', label: 'User' },
            ],
          },
        },
      ];
      render(
        <TkxDataGrid columns={cols} data={eData} rowKey="id" />,
        { wrapper: Wrapper },
      );
      fireEvent.doubleClick(getCellByText('admin'));
      const select = screen.getByLabelText('Edit Role') as HTMLSelectElement;
      expect(select.tagName).toBe('SELECT');
      expect(select.querySelectorAll('option').length).toBe(2);
      expect(select.value).toBe('admin');
    });

    it('custom editor function receives onCommit/onCancel callbacks', () => {
      const onCellEdit = vi.fn();
      const cols: DataGridColumn<ERow>[] = [
        {
          key: 'name',
          header: 'Name',
          editable: true,
          editor: ({ value, onCommit, onCancel }) => (
            <div>
              <button onClick={() => onCommit(`${value}!`)}>commit-custom</button>
              <button onClick={onCancel}>cancel-custom</button>
            </div>
          ),
        },
      ];
      render(
        <TkxDataGrid
          columns={cols}
          data={eData}
          rowKey="id"
          onCellEdit={onCellEdit}
        />,
        { wrapper: Wrapper },
      );
      fireEvent.doubleClick(getCellByText('Alice'));
      fireEvent.click(screen.getByText('commit-custom'));
      expect(onCellEdit).toHaveBeenCalledWith(
        expect.objectContaining({ newValue: 'Alice!' }),
      );
    });

    it('editable predicate disables editing for rows that fail it', () => {
      const lockedData: ERow[] = [
        { id: '1', name: 'Alice', age: 30, role: 'admin', locked: false },
        { id: '2', name: 'Bob', age: 25, role: 'user', locked: true },
      ];
      const cols: DataGridColumn<ERow>[] = [
        {
          key: 'name',
          header: 'Name',
          editable: (row: ERow) => row.locked === false,
        },
      ];
      render(
        <TkxDataGrid columns={cols} data={lockedData} rowKey="id" />,
        { wrapper: Wrapper },
      );
      // Alice (unlocked) → editor appears
      fireEvent.doubleClick(getCellByText('Alice'));
      expect(screen.getByLabelText('Edit Name')).toBeInTheDocument();
      // Cancel out
      fireEvent.keyDown(screen.getByLabelText('Edit Name'), { key: 'Escape' });
      // Bob (locked) → no editor
      fireEvent.doubleClick(getCellByText('Bob'));
      expect(screen.queryByLabelText('Edit Name')).not.toBeInTheDocument();
    });

    it('editing a pinned column still opens the editor inside the sticky cell', () => {
      const cols: DataGridColumn<ERow>[] = [
        {
          key: 'name',
          header: 'Name',
          editable: true,
          pinned: 'left',
          width: 100,
        },
        { key: 'age', header: 'Age' },
      ];
      render(
        <TkxDataGrid columns={cols} data={eData} rowKey="id" />,
        { wrapper: Wrapper },
      );
      const cell = getCellByText('Alice');
      // Sanity: cell is sticky-positioned (pinned)
      expect(cell.getAttribute('data-pinned')).toBe('left');
      fireEvent.doubleClick(cell);
      const input = screen.getByLabelText('Edit Name');
      // Editor lives inside the same sticky <td>
      expect(cell.contains(input)).toBe(true);
    });

    it('group header rows cannot be edited (double-click is a no-op for editor)', () => {
      interface PRow { id: string; category: string; name: string; }
      const pData: PRow[] = [
        { id: '1', category: 'A', name: 'one' },
        { id: '2', category: 'A', name: 'two' },
      ];
      const cols: DataGridColumn<PRow>[] = [
        { key: 'category', header: 'Category' },
        // Name column is editable on detail rows
        { key: 'name', header: 'Name', editable: true },
      ];
      render(
        <TkxDataGrid
          columns={cols}
          data={pData}
          rowKey="id"
          groupBy="category"
        />,
        { wrapper: Wrapper },
      );
      // Group header carries data-group-row. Double-click anywhere on it
      // should NOT open an editor (it toggles collapse instead).
      const groupRow = document.querySelector('[data-group-row]') as HTMLElement;
      expect(groupRow).not.toBeNull();
      // Find the cell inside the group header that aligns with the editable
      // column. It's a rowheader/gridcell within the group <tr>, NOT a real
      // editable cell.
      fireEvent.doubleClick(groupRow);
      expect(screen.queryByLabelText('Edit Name')).not.toBeInTheDocument();
    });

    it('onCellEdit returning a Promise shows a saving state until resolved', async () => {
      let resolveFn: () => void = () => {};
      const onCellEdit = vi.fn(
        () =>
          new Promise<void>(r => {
            resolveFn = r;
          }),
      );
      const cols: DataGridColumn<ERow>[] = [
        { key: 'name', header: 'Name', editable: true },
      ];
      render(
        <TkxDataGrid
          columns={cols}
          data={eData}
          rowKey="id"
          onCellEdit={onCellEdit}
        />,
        { wrapper: Wrapper },
      );
      fireEvent.doubleClick(getCellByText('Alice'));
      const input = screen.getByLabelText('Edit Name') as HTMLInputElement;
      fireEvent.change(input, { target: { value: 'Allison' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      // While the promise is pending, the cell carries data-saving
      const savingCell = document.querySelector('td[data-saving]');
      expect(savingCell).not.toBeNull();
      // Resolve and flush microtasks inside act so React commits the state
      // update before the assertion.
      await act(async () => {
        resolveFn();
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(document.querySelector('td[data-saving]')).toBeNull();
    });

    it('editor input has aria-label="Edit {header}"', () => {
      const cols: DataGridColumn<ERow>[] = [
        { key: 'name', header: 'Full Name', editable: true },
      ];
      render(
        <TkxDataGrid columns={cols} data={eData} rowKey="id" />,
        { wrapper: Wrapper },
      );
      fireEvent.doubleClick(getCellByText('Alice'));
      expect(screen.getByLabelText('Edit Full Name')).toBeInTheDocument();
    });

    it('F2 on a focused editable cell enters edit mode', () => {
      const cols: DataGridColumn<ERow>[] = [
        { key: 'name', header: 'Name', editable: true },
      ];
      render(
        <TkxDataGrid columns={cols} data={eData} rowKey="id" />,
        { wrapper: Wrapper },
      );
      const cell = getCellByText('Alice');
      // Editable cells get tabIndex=0
      expect(cell.getAttribute('tabindex')).toBe('0');
      fireEvent.keyDown(cell, { key: 'F2' });
      expect(screen.getByLabelText('Edit Name')).toBeInTheDocument();
    });

    it('editable cell has aria-readonly="false"', () => {
      const cols: DataGridColumn<ERow>[] = [
        { key: 'name', header: 'Name', editable: true },
        { key: 'age', header: 'Age' },
      ];
      render(
        <TkxDataGrid columns={cols} data={eData} rowKey="id" />,
        { wrapper: Wrapper },
      );
      const editableCell = getCellByText('Alice');
      const readOnlyCell = getCellByText('30');
      expect(editableCell.getAttribute('aria-readonly')).toBe('false');
      expect(readOnlyCell.hasAttribute('aria-readonly')).toBe(false);
    });
  });

  // ── Tree data ──────────────────────────────────────────────────────────────

  describe('tree data', () => {
    interface TRow {
      id: string;
      name: string;
      size: number;
      children?: TRow[];
    }
    const tData: TRow[] = [
      {
        id: 'root-1',
        name: 'docs',
        size: 0,
        children: [
          { id: 'leaf-1', name: 'README.md', size: 12 },
          {
            id: 'sub-1',
            name: 'guides',
            size: 0,
            children: [
              { id: 'leaf-2', name: 'intro.md', size: 8 },
              { id: 'leaf-3', name: 'advanced.md', size: 15 },
            ],
          },
        ],
      },
      {
        id: 'root-2',
        name: 'src',
        size: 0,
        children: [{ id: 'leaf-4', name: 'index.ts', size: 5 }],
      },
    ];
    const tCols: DataGridColumn<TRow>[] = [
      { key: 'name', header: 'Name', tree: true },
      { key: 'size', header: 'Size' },
    ];

    function getTreeRows(): HTMLElement[] {
      return Array.from(document.querySelectorAll('[data-tree-row]')) as HTMLElement[];
    }
    function getCarets(): HTMLElement[] {
      return Array.from(document.querySelectorAll('[data-tree-caret]')) as HTMLElement[];
    }
    function getLeafPlaceholders(): HTMLElement[] {
      return Array.from(document.querySelectorAll('[data-tree-leaf]')) as HTMLElement[];
    }

    it('parent rows render a disclosure caret', () => {
      render(
        <TkxDataGrid columns={tCols} data={tData} rowKey="id" childRowsKey="children" />,
        { wrapper: Wrapper },
      );
      // Initially collapsed → only top-level rows shown. Both top-level
      // rows have children, so 2 carets visible.
      expect(getCarets().length).toBe(2);
    });

    it('leaf rows render a space-reserving placeholder (no caret)', () => {
      render(
        <TkxDataGrid
          columns={tCols}
          data={tData}
          rowKey="id"
          childRowsKey="children"
          defaultExpandedRows="all"
        />,
        { wrapper: Wrapper },
      );
      // 3 leaves shown when fully expanded: README.md, intro.md, advanced.md, index.ts
      // = 4 leaves; carets = 3 parents (docs, guides, src)
      expect(getCarets().length).toBe(3);
      expect(getLeafPlaceholders().length).toBe(4);
    });

    it('clicking caret expands children with aria-level=2', () => {
      render(
        <TkxDataGrid columns={tCols} data={tData} rowKey="id" childRowsKey="children" />,
        { wrapper: Wrapper },
      );
      // initially 2 top-level rows
      expect(getTreeRows().length).toBe(2);
      // expand "docs" (first caret)
      fireEvent.click(getCarets()[0]);
      // Now docs + its 2 children + src = 4 rows
      const rows = getTreeRows();
      expect(rows.length).toBe(4);
      // README.md sits at depth 1 → aria-level=2
      const readme = rows.find(r => (r.textContent || '').includes('README.md'))!;
      expect(readme.getAttribute('aria-level')).toBe('2');
    });

    it('clicking caret again collapses children', () => {
      render(
        <TkxDataGrid columns={tCols} data={tData} rowKey="id" childRowsKey="children" />,
        { wrapper: Wrapper },
      );
      const caret = getCarets()[0];
      fireEvent.click(caret); // expand
      expect(getTreeRows().length).toBe(4);
      fireEvent.click(getCarets()[0]); // collapse again
      expect(getTreeRows().length).toBe(2);
    });

    it('defaultExpandedRows="all" expands every parent recursively', () => {
      render(
        <TkxDataGrid
          columns={tCols}
          data={tData}
          rowKey="id"
          childRowsKey="children"
          defaultExpandedRows="all"
        />,
        { wrapper: Wrapper },
      );
      // 2 roots + 2 first-level children of docs (one is the "guides" parent)
      // + 2 leaves under guides + 1 leaf under src = 7 rows
      expect(getTreeRows().length).toBe(7);
      expect(screen.getByText('advanced.md')).toBeInTheDocument();
    });

    it('defaultExpandedRows=[id] only expands the listed parent', () => {
      render(
        <TkxDataGrid
          columns={tCols}
          data={tData}
          rowKey="id"
          childRowsKey="children"
          defaultExpandedRows={['root-2']}
        />,
        { wrapper: Wrapper },
      );
      // root-1 collapsed, root-2 expanded → 2 roots + 1 leaf under src = 3 rows
      expect(getTreeRows().length).toBe(3);
      expect(screen.getByText('index.ts')).toBeInTheDocument();
      expect(screen.queryByText('README.md')).not.toBeInTheDocument();
    });

    it('onRowExpand fires with correct (rowId, expanded) args', () => {
      const onRowExpand = vi.fn();
      render(
        <TkxDataGrid
          columns={tCols}
          data={tData}
          rowKey="id"
          childRowsKey="children"
          onRowExpand={onRowExpand}
        />,
        { wrapper: Wrapper },
      );
      fireEvent.click(getCarets()[0]); // expand root-1
      expect(onRowExpand).toHaveBeenLastCalledWith('root-1', true);
      fireEvent.click(getCarets()[0]); // collapse root-1
      expect(onRowExpand).toHaveBeenLastCalledWith('root-1', false);
    });

    it('deep nesting (3 levels) renders with correct aria-level + indent', () => {
      render(
        <TkxDataGrid
          columns={tCols}
          data={tData}
          rowKey="id"
          childRowsKey="children"
          defaultExpandedRows="all"
          indentSize={20}
        />,
        { wrapper: Wrapper },
      );
      const rows = getTreeRows();
      const advanced = rows.find(r => (r.textContent || '').includes('advanced.md'))!;
      // advanced.md is at depth 2 (root → guides → advanced.md) → aria-level=3
      expect(advanced.getAttribute('aria-level')).toBe('3');
      expect(advanced.getAttribute('data-tree-depth')).toBe('2');
    });

    it('table role becomes treegrid when childRowsKey is set', () => {
      render(
        <TkxDataGrid columns={tCols} data={tData} rowKey="id" childRowsKey="children" />,
        { wrapper: Wrapper },
      );
      expect(screen.getByRole('treegrid')).toBeInTheDocument();
      expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    });

    it('cell editing works on a child row', () => {
      const onCellEdit = vi.fn();
      const editCols: DataGridColumn<TRow>[] = [
        { key: 'name', header: 'Name', tree: true, editable: true },
        { key: 'size', header: 'Size' },
      ];
      render(
        <TkxDataGrid
          columns={editCols}
          data={tData}
          rowKey="id"
          childRowsKey="children"
          defaultExpandedRows="all"
          onCellEdit={onCellEdit}
        />,
        { wrapper: Wrapper },
      );
      // README.md is a child row at depth 1
      const readmeCell = screen.getByText('README.md').closest('td')!;
      fireEvent.doubleClick(readmeCell);
      const input = screen.getByLabelText('Edit Name') as HTMLInputElement;
      fireEvent.change(input, { target: { value: 'README-v2.md' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(onCellEdit).toHaveBeenCalledWith(
        expect.objectContaining({ rowId: 'leaf-1', newValue: 'README-v2.md' }),
      );
    });

    it('groupBy wins when both groupBy and childRowsKey are set (tree ignored, warning logged)', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const flatData: TRow[] = [
        { id: '1', name: 'A', size: 1, children: [{ id: '1a', name: 'A1', size: 2 }] },
        { id: '2', name: 'B', size: 3, children: [{ id: '2a', name: 'B1', size: 4 }] },
      ];
      render(
        <TkxDataGrid
          columns={tCols}
          data={flatData}
          rowKey="id"
          childRowsKey="children"
          groupBy="name"
        />,
        { wrapper: Wrapper },
      );
      // Group headers, not tree rows → groupBy won
      expect(screen.getAllByRole('rowheader').length).toBe(2);
      // No tree carets present
      expect(getCarets().length).toBe(0);
      // Warning logged
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('childRowsKey is ignored when groupBy is set'),
      );
      warn.mockRestore();
    });
  });

  // ── Grid keyboard navigation (A11Y-AUDIT MEDIUM #22, full APG model) ───────

  describe('grid keyboard navigation', () => {
    // v3.30 shipped an interim model where the CONTAINER was the tab stop
    // (tabIndex=0) and every cell was -1. The full roving-tabindex model
    // replaces it: the container is only a programmatic-focus fallback
    // (tabIndex=-1) and exactly one cell carries tabIndex=0.
    it('D12: the grid role is on the <table> itself, not on a wrapper <div>', () => {
      render(<TkxDataGrid columns={columns} data={data} rowKey="id" />, { wrapper: Wrapper });
      const grid = screen.getByRole('grid');
      expect(grid.tagName).toBe('TABLE');
      expect(document.querySelector('div[role="grid"], div[role="treegrid"]')).toBeNull();
      // Every direct child of the grid is a native row group.
      Array.from(grid.children).forEach((c) => expect(['THEAD', 'TBODY']).toContain(c.tagName));
    });

    it('grid container is NOT a Tab stop but grid.focus() still forwards to the first cell', () => {
      render(<TkxDataGrid columns={columns} data={data} rowKey="id" />, { wrapper: Wrapper });
      const grid = screen.getByRole('grid');
      expect(grid.getAttribute('tabindex')).toBe('-1');
      grid.focus();
      const cells = screen.getAllByRole('gridcell');
      expect(document.activeElement).toBe(cells[0]);
    });

    it('roving tabindex: exactly one cell has tabIndex=0 (initially the first)', () => {
      render(<TkxDataGrid columns={columns} data={data} rowKey="id" />, { wrapper: Wrapper });
      const cells = screen.getAllByRole('gridcell');
      const tabStops = cells.filter(c => c.getAttribute('tabindex') === '0');
      expect(tabStops).toHaveLength(1);
      expect(tabStops[0]).toBe(cells[0]);
      cells.slice(1).forEach(c => expect(c.getAttribute('tabindex')).toBe('-1'));
    });

    it('roving tabindex moves with arrow-key navigation', () => {
      render(<TkxDataGrid columns={columns} data={data} rowKey="id" />, { wrapper: Wrapper });
      const cells = screen.getAllByRole('gridcell');
      cells[0].focus();
      fireEvent.keyDown(cells[0], { key: 'ArrowDown' });
      // Tab stop followed focus to cells[2] (Bob's name); the old stop
      // reverted to -1 so the grid still has exactly one Tab stop.
      expect(document.activeElement).toBe(cells[2]);
      expect(cells[2].getAttribute('tabindex')).toBe('0');
      expect(cells[0].getAttribute('tabindex')).toBe('-1');
      expect(cells.filter(c => c.getAttribute('tabindex') === '0')).toHaveLength(1);
    });

    it('arrow keys move cell focus in all four directions', () => {
      render(<TkxDataGrid columns={columns} data={data} rowKey="id" />, { wrapper: Wrapper });
      // 2 rows x 2 cols: [0]=Alice [1]=30 / [2]=Bob [3]=25
      const cells = screen.getAllByRole('gridcell');
      cells[0].focus();
      fireEvent.keyDown(cells[0], { key: 'ArrowRight' });
      expect(document.activeElement).toBe(cells[1]);
      fireEvent.keyDown(cells[1], { key: 'ArrowDown' });
      expect(document.activeElement).toBe(cells[3]);
      fireEvent.keyDown(cells[3], { key: 'ArrowLeft' });
      expect(document.activeElement).toBe(cells[2]);
      fireEvent.keyDown(cells[2], { key: 'ArrowUp' });
      expect(document.activeElement).toBe(cells[0]);
    });

    it('Home/End move to row start/end; Ctrl+Home/Ctrl+End to grid corners', () => {
      render(<TkxDataGrid columns={columns} data={data} rowKey="id" />, { wrapper: Wrapper });
      const cells = screen.getAllByRole('gridcell');
      cells[3].focus(); // last cell (Bob's age)
      fireEvent.keyDown(cells[3], { key: 'Home' });
      expect(document.activeElement).toBe(cells[2]);
      fireEvent.keyDown(cells[2], { key: 'End' });
      expect(document.activeElement).toBe(cells[3]);
      fireEvent.keyDown(cells[3], { key: 'Home', ctrlKey: true });
      expect(document.activeElement).toBe(cells[0]);
      fireEvent.keyDown(cells[0], { key: 'End', ctrlKey: true });
      expect(document.activeElement).toBe(cells[3]);
    });

    it('non-active gridcells are programmatically focusable (tabIndex=-1)', () => {
      // Under the roving model only the active cell is 0 — every other
      // cell (editable or not) must stay reachable via element.focus().
      render(<TkxDataGrid columns={columns} data={data} rowKey="id" />, { wrapper: Wrapper });
      const cells = screen.getAllByRole('gridcell');
      cells.slice(1).forEach(c => expect(c.getAttribute('tabindex')).toBe('-1'));
      cells[3].focus();
      expect(document.activeElement).toBe(cells[3]);
    });

    it('PageDown moves down a page of rows and clamps at the last row; PageUp mirrors', () => {
      const manyRows: Row[] = Array.from({ length: 15 }, (_, i) => ({
        id: String(i + 1),
        name: `User${i + 1}`,
        age: 20 + i,
      }));
      render(<TkxDataGrid columns={columns} data={manyRows} rowKey="id" />, { wrapper: Wrapper });
      const cells = screen.getAllByRole('gridcell');
      // 15 rows x 2 cols. Non-virtual page step is ~10 rows.
      cells[0].focus(); // row 0, col 0
      fireEvent.keyDown(cells[0], { key: 'PageDown' });
      expect(document.activeElement).toBe(cells[10 * 2]); // row 10
      fireEvent.keyDown(document.activeElement!, { key: 'PageDown' });
      expect(document.activeElement).toBe(cells[14 * 2]); // clamped at row 14
      fireEvent.keyDown(document.activeElement!, { key: 'PageUp' });
      expect(document.activeElement).toBe(cells[4 * 2]); // row 14 - 10 = 4
      fireEvent.keyDown(document.activeElement!, { key: 'PageUp' });
      expect(document.activeElement).toBe(cells[0]); // clamped at row 0
    });

    it('treegrid: ArrowRight expands and ArrowLeft collapses from the tree cell', () => {
      interface TRow { id: string; name: string; children?: TRow[] }
      const tData: TRow[] = [
        { id: 'p1', name: 'parent', children: [{ id: 'c1', name: 'child' }] },
      ];
      const tCols: DataGridColumn<TRow>[] = [{ key: 'name', header: 'Name', tree: true }];
      render(
        <TkxDataGrid columns={tCols} data={tData} rowKey="id" childRowsKey="children" />,
        { wrapper: Wrapper },
      );
      const parentCell = screen.getByText('parent').closest('td')!;
      parentCell.focus();
      expect(screen.queryByText('child')).not.toBeInTheDocument();
      fireEvent.keyDown(parentCell, { key: 'ArrowRight' });
      expect(screen.getByText('child')).toBeInTheDocument();
      fireEvent.keyDown(parentCell, { key: 'ArrowLeft' });
      expect(screen.queryByText('child')).not.toBeInTheDocument();
    });

    it('arrow keys inside a cell editor are NOT hijacked by grid navigation', () => {
      const cols: DataGridColumn<Row>[] = [
        { key: 'name', header: 'Name', editable: true },
        { key: 'age', header: 'Age' },
      ];
      render(<TkxDataGrid columns={cols} data={data} rowKey="id" />, { wrapper: Wrapper });
      const cell = screen.getAllByRole('gridcell')[0];
      fireEvent.doubleClick(cell);
      const input = screen.getByLabelText('Edit Name') as HTMLInputElement;
      input.focus();
      fireEvent.keyDown(input, { key: 'ArrowRight' });
      // Editor still mounted and focused — grid nav did not steal focus
      expect(screen.getByLabelText('Edit Name')).toBeInTheDocument();
      expect(document.activeElement).toBe(input);
    });
  });

  // ── Virtualization-aware keyboard navigation ───────────────────────────────
  // jsdom has no layout, so clientHeight reads 0 unless mocked: the initial
  // rendered window is rows [0, OVERSCAN) = 0..9 and programmatic scrolls are
  // driven through the component's own scrollTop state (same technique as the
  // virtual-list hook tests).

  describe('grid keyboard navigation — virtual scrolling', () => {
    const virtualData: Row[] = Array.from({ length: 100 }, (_, i) => ({
      id: String(i + 1),
      name: `User${i + 1}`,
      age: 20 + i,
    }));

    function renderVirtualGrid() {
      return render(
        <TkxDataGrid
          columns={columns}
          data={virtualData}
          rowKey="id"
          maxHeight={200}
          virtualScroll
        />,
        { wrapper: Wrapper },
      );
    }

    it('sanity: only a window of rows is rendered', () => {
      renderVirtualGrid();
      expect(screen.getByText('User1')).toBeInTheDocument();
      expect(screen.queryByText('User100')).not.toBeInTheDocument();
    });

    it('Ctrl+End reaches the true last row even when it is not rendered', () => {
      renderVirtualGrid();
      const firstCell = screen.getAllByRole('gridcell')[0];
      firstCell.focus();
      fireEvent.keyDown(firstCell, { key: 'End', ctrlKey: true });
      // The viewport scrolled so the last row rendered, and focus moved to
      // the LAST cell of the last row (User100, age 20 + 99 = 119).
      const active = document.activeElement as HTMLElement;
      expect(active.getAttribute('role')).toBe('gridcell');
      expect(active.closest('tr')!.textContent).toContain('User100');
      expect(active.textContent).toBe('119');
      // The roving tab stop followed the focus move.
      expect(active.getAttribute('tabindex')).toBe('0');
      // Rows at the top of the list left the rendered window.
      expect(screen.queryByText('User1')).not.toBeInTheDocument();
    });

    it('ArrowDown past the rendered window scrolls the viewport and focuses the target row', () => {
      renderVirtualGrid();
      const rows = screen
        .getAllByRole('row')
        .filter(r => within(r).queryAllByRole('gridcell').length > 0);
      const lastRendered = rows[rows.length - 1];
      expect(lastRendered.textContent).toContain('User10');
      expect(screen.queryByText('User11')).not.toBeInTheDocument();
      const cell = within(lastRendered).getAllByRole('gridcell')[0];
      cell.focus();
      fireEvent.keyDown(cell, { key: 'ArrowDown' });
      const active = document.activeElement as HTMLElement;
      expect(active.getAttribute('role')).toBe('gridcell');
      expect(active.closest('tr')!.textContent).toContain('User11');
    });

    it('PageDown pages by the virtualization viewport row count when measurable', () => {
      // Mock layout: 200px viewport / 40px rows → 5 rows per page.
      const spy = vi
        .spyOn(HTMLElement.prototype, 'clientHeight', 'get')
        .mockReturnValue(200);
      try {
        renderVirtualGrid();
        const firstCell = screen.getAllByRole('gridcell')[0];
        firstCell.focus();
        fireEvent.keyDown(firstCell, { key: 'PageDown' });
        const active = document.activeElement as HTMLElement;
        expect(active.closest('tr')!.textContent).toContain('User6'); // row index 5
        fireEvent.keyDown(active, { key: 'PageUp' });
        expect(
          (document.activeElement as HTMLElement).closest('tr')!.textContent,
        ).toContain('User1');
      } finally {
        spy.mockRestore();
      }
    });

    it('Ctrl+Home returns to the first cell from a scrolled-away window', () => {
      renderVirtualGrid();
      const firstCell = screen.getAllByRole('gridcell')[0];
      firstCell.focus();
      fireEvent.keyDown(firstCell, { key: 'End', ctrlKey: true });
      expect(screen.queryByText('User1')).not.toBeInTheDocument();
      fireEvent.keyDown(document.activeElement!, { key: 'Home', ctrlKey: true });
      const active = document.activeElement as HTMLElement;
      expect(active.textContent).toBe('User1');
      expect(active.getAttribute('tabindex')).toBe('0');
    });
  });

  describe('virtual scrolling — grouped and tree rows', () => {
    const N = 300;
    const rows = Array.from({ length: N }, (_, i) => ({
      id: String(i),
      name: `Row${i}`,
      team: i < 150 ? 'A' : 'B',
      amount: i,
    }));
    const cols = [
      { key: 'team', header: 'Team' },
      { key: 'name', header: 'Name' },
      { key: 'amount', header: 'Amount', aggregate: 'sum' as const },
    ];
    const tree = [{ id: 'root', name: 'Root', amount: 0, children: rows }];
    const treeCols = [{ key: 'name', header: 'Name', tree: true }, { key: 'amount', header: 'Amount' }];

    const spacerHeight = (c: HTMLElement) =>
      Array.from(c.querySelectorAll<HTMLElement>('tbody tr[aria-hidden] td')).reduce(
        (sum, td) => sum + parseFloat(td.style.height),
        0,
      );
    const dataRows = (c: HTMLElement) =>
      Array.from(c.querySelectorAll<HTMLElement>('tbody tr[role="row"]'));

    function renderGrouped(extra: Record<string, unknown> = {}) {
      return render(
        <TkxDataGrid columns={cols} data={rows} rowKey="id" groupBy="team" maxHeight={200} {...extra} />,
        { wrapper: Wrapper },
      );
    }

    it('grouped: windows automatically and reserves the height of every unrendered row', () => {
      const { container } = renderGrouped();
      const rendered = dataRows(container);
      expect(rendered.length).toBeLessThan(40);
      // 300 rows + 2 group headers, 40px each
      expect(rendered.length * 40 + spacerHeight(container)).toBe((N + 2) * 40);
    });

    it('grouped: small lists and grids without maxHeight still render every row', () => {
      const { container } = renderGrouped({ maxHeight: undefined });
      expect(dataRows(container)).toHaveLength(N + 2);
      expect(spacerHeight(container)).toBe(0);
    });

    it('grouped: Ctrl+End reaches the last row, with absolute aria-rowindex', () => {
      const { container } = renderGrouped();
      const first = screen.getAllByRole('rowheader')[0];
      first.focus();
      fireEvent.keyDown(first, { key: 'End', ctrlKey: true });
      const tr = (document.activeElement as HTMLElement).closest('tr')!;
      expect(tr.textContent).toContain('Row299');
      expect(tr.getAttribute('aria-rowindex')).toBe(String(N + 2));
      expect(container.querySelector('[role="treegrid"]')!.getAttribute('aria-rowcount')).toBe(String(N + 2));
    });

    it('grouped: aria-controls only references rows in the document', () => {
      const { container } = renderGrouped();
      const controls = container.querySelector('[aria-controls]')!.getAttribute('aria-controls')!.split(' ');
      expect(controls.length).toBeGreaterThan(0);
      for (const id of controls) expect(document.getElementById(id)).not.toBeNull();
    });

    it('grouped: shrinking the list while scrolled to the end keeps rows on screen', () => {
      const { container, rerender } = renderGrouped();
      const first = screen.getAllByRole('rowheader')[0];
      first.focus();
      fireEvent.keyDown(first, { key: 'End', ctrlKey: true });
      rerender(
        <TkxDataGrid columns={cols} data={rows.slice(0, 60)} rowKey="id" groupBy="team" maxHeight={200} />,
      );
      expect(dataRows(container).length).toBeGreaterThan(0);
      expect(dataRows(container).length * 40 + spacerHeight(container)).toBe(61 * 40);
    });

    it('grouped: aggregates are computed once per group, not on every scroll', () => {
      const agg = vi.fn((r: unknown[]) => r.length);
      const { container } = renderGrouped({ columns: [cols[0], cols[1], { ...cols[2], aggregate: agg }] });
      const calls = agg.mock.calls.length;
      const scroller = container.querySelector('table')!.parentElement!;
      for (const top of [40, 80, 120]) {
        scroller.scrollTop = top;
        fireEvent.scroll(scroller);
      }
      expect(agg.mock.calls.length).toBe(calls);
    });

    it('grouped: the toolbar counts data rows, not group headers', () => {
      renderGrouped({ showExport: true });
      expect(screen.getByText(/300 rows/)).toBeInTheDocument();
    });

    it('min/max survive groups too large to spread as arguments', () => {
      const big = Array.from({ length: 200_000 }, (_, i) => ({ id: String(i), team: 'A', amount: i }));
      const { container } = render(
        <TkxDataGrid
          columns={[{ key: 'team', header: 'Team' }, { key: 'amount', header: 'Amount', aggregate: 'max' }]}
          data={big} rowKey="id" groupBy="team" maxHeight={200}
        />,
        { wrapper: Wrapper },
      );
      expect(container.querySelector('[data-group-agg="amount"]')!.textContent).toBe('199999');
    });

    it('tree: reserves the full scroll height and Ctrl+End reaches the last row', () => {
      const { container } = render(
        <TkxDataGrid
          columns={treeCols} data={tree as never[]} rowKey="id"
          childRowsKey="children" defaultExpandedRows="all" maxHeight={200}
        />,
        { wrapper: Wrapper },
      );
      expect(dataRows(container).length).toBeLessThan(40);
      expect(dataRows(container).length * 40 + spacerHeight(container)).toBe((N + 1) * 40);
      const first = screen.getAllByRole('gridcell')[0];
      first.focus();
      fireEvent.keyDown(first, { key: 'End', ctrlKey: true });
      expect((document.activeElement as HTMLElement).closest('tr')!.textContent).toContain('Row299');
    });
  });

  // ── Edge cases ─────────────────────────────────────────────────────────────

  describe('edge cases', () => {
    it('empty data renders empty state without crashing', () => {
      expect(() =>
        render(<TkxDataGrid columns={columns} data={[]} rowKey="id" />, { wrapper: Wrapper }),
      ).not.toThrow();
      expect(screen.getByRole('grid')).toBeInTheDocument();
    });

    it('null/undefined cell values do not render literal "undefined" or "null"', () => {
      const sparseData = [
        { id: '1', name: undefined as any, age: null as any },
        { id: '2', name: null as any, age: undefined as any },
      ];
      render(<TkxDataGrid columns={columns} data={sparseData} rowKey="id" />, { wrapper: Wrapper });
      const cells = screen.getAllByRole('gridcell').map(c => c.textContent);
      // No cell should literally contain the word "undefined" or "null"
      cells.forEach(text => {
        expect(text).not.toBe('undefined');
        expect(text).not.toBe('null');
      });
    });
  });
});

// ── Regression: WAI-ARIA 1.2 idref integrity (dangling-idref) ──────────────
// The group-header rowheader pointed aria-controls at `${gridId}-group-${key}`,
// an id that was never rendered on any element — so the reference dangled
// unconditionally. It now lists the ids of the detail rows actually present.
describe('TkxDataGrid — group header aria-controls idref integrity', () => {
  interface GRow { id: string; name: string; category: string; price: number; }
  const gData: GRow[] = [
    { id: '1', name: 'Phone', category: 'Electronics', price: 600 },
    { id: '2', name: 'Laptop', category: 'Electronics', price: 1200 },
    { id: '3', name: 'TV', category: 'Electronics', price: 800 },
    { id: '4', name: 'Shirt', category: 'Clothing', price: 30 },
    { id: '5', name: 'Pants', category: 'Clothing', price: 50 },
  ];
  const gCols: DataGridColumn<GRow>[] = [
    { key: 'category', header: 'Category' },
    { key: 'name', header: 'Name' },
    { key: 'price', header: 'Price' },
  ];

  const groupRows = () =>
    Array.from(document.querySelectorAll('[data-group-row]')) as HTMLElement[];
  const detailRows = () =>
    Array.from(
      document.querySelectorAll('tr[data-group-key]:not([data-group-row])'),
    ) as HTMLElement[];
  const headerFor = (label: string) =>
    groupRows().find(r => (r.textContent || '').includes(label))!;
  const controlsOf = (groupRow: HTMLElement) =>
    groupRow.querySelector('[aria-controls]')?.getAttribute('aria-controls') ?? null;

  /** Every aria-controls token anywhere in the grid must resolve. */
  function expectAllIdrefsResolve() {
    for (const el of Array.from(document.querySelectorAll('[aria-controls]'))) {
      for (const id of el.getAttribute('aria-controls')!.trim().split(/\s+/)) {
        expect(document.getElementById(id), `aria-controls="${id}" does not resolve`).not.toBeNull();
      }
    }
  }

  it('an expanded group header controls exactly its rendered detail rows', () => {
    render(
      <TkxDataGrid columns={gCols} data={gData} rowKey="id" groupBy="category" />,
      { wrapper: Wrapper },
    );
    expectAllIdrefsResolve();

    const ids = controlsOf(headerFor('Electronics'))!.trim().split(/\s+/);
    expect(ids).toHaveLength(3);
    const controlled = ids.map(id => document.getElementById(id)!);
    controlled.forEach(el => expect(el).not.toBeNull());
    expect(controlled.map(el => el.textContent)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Phone'),
        expect.stringContaining('Laptop'),
        expect.stringContaining('TV'),
      ]),
    );
    // Every controlled node is a real detail row of this grid.
    const detail = detailRows();
    controlled.forEach(el => expect(detail).toContain(el));
  });

  it('a collapsed group header drops aria-controls rather than dangling', () => {
    render(
      <TkxDataGrid columns={gCols} data={gData} rowKey="id" groupBy="category" />,
      { wrapper: Wrapper },
    );
    fireEvent.click(headerFor('Electronics'));
    expect(controlsOf(headerFor('Electronics'))).toBeNull();
    expectAllIdrefsResolve();

    // Re-expanding restores a resolvable reference.
    fireEvent.click(headerFor('Electronics'));
    expect(controlsOf(headerFor('Electronics'))!.trim().split(/\s+/)).toHaveLength(3);
    expectAllIdrefsResolve();
  });

  it('groups starting collapsed carry no aria-controls', () => {
    render(
      <TkxDataGrid
        columns={gCols}
        data={gData}
        rowKey="id"
        groupBy="category"
        defaultExpandedGroups="none"
      />,
      { wrapper: Wrapper },
    );
    expect(detailRows()).toHaveLength(0);
    groupRows().forEach(r => expect(controlsOf(r)).toBeNull());
    expectAllIdrefsResolve();
  });

  it('a group split across pages only references the rows on this page', () => {
    // rowItems = [Electronics, r1, r2, r3, Clothing, r4, r5];
    // pageSize 3 → page 1 renders [Electronics, r1, r2] only.
    render(
      <TkxDataGrid
        columns={gCols}
        data={gData}
        rowKey="id"
        groupBy="category"
        pageSize={3}
      />,
      { wrapper: Wrapper },
    );
    const rendered = detailRows();
    expect(rendered).toHaveLength(2);
    const ids = controlsOf(headerFor('Electronics'))!.trim().split(/\s+/);
    expect(ids).toHaveLength(2);
    expect(ids.map(id => document.getElementById(id))).toEqual(rendered);
    expectAllIdrefsResolve();
  });

  it('detail row ids are unique even when the data has duplicate row keys', () => {
    const dupes: GRow[] = [
      { id: 'dup', name: 'Phone', category: 'Electronics', price: 600 },
      { id: 'dup', name: 'Laptop', category: 'Electronics', price: 1200 },
    ];
    render(
      <TkxDataGrid columns={gCols} data={dupes} rowKey="id" groupBy="category" />,
      { wrapper: Wrapper },
    );
    const ids = Array.from(document.querySelectorAll('tr[id]')).map(r => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expectAllIdrefsResolve();
  });
});

// ── Regression: blank cells in aggregates ──────────────────────────────────
// Number(null) and Number('') are 0, so blanks used to pull averages down and
// win every `min`.
describe('TkxDataGrid — aggregates skip blank cells', () => {
  const blanks = [
    { id: '1', team: 'A', n: 10 },
    { id: '2', team: 'A', n: null },
    { id: '3', team: 'A', n: '' },
    { id: '4', team: 'A', n: 20 },
  ];
  it.each([['avg', '15'], ['min', '10'], ['sum', '30']] as const)('%s', (aggregate, expected) => {
    render(
      <TkxDataGrid
        columns={[{ key: 'team', header: 'Team' }, { key: 'n', header: 'N', aggregate }]}
        data={blanks}
        rowKey="id"
        groupBy="team"
      />,
      { wrapper: Wrapper },
    );
    const header = screen.getByRole('rowheader').closest('tr')!;
    expect(header.lastElementChild!.textContent).toBe(expected);
  });
});
