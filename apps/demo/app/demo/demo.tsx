'use client';

import {
  DataGrid,
  type CellRendererProps,
  type ColDef,
  type ColGroupDef,
  type DetailRendererProps,
  type GridApi,
  type GridDensity,
  type GridTheme,
  type RowNode,
} from '@gridfold/react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { setScheme, useDocsTheme } from '../site/scheme';
import {
  formatDay,
  formatPercent,
  formatWhole,
  LEVELS,
  makePeople,
  makeProjects,
  projectCount,
  STATUSES,
  type Level,
  type Person,
  type Project,
  type Status,
} from './data';

/* ------------------------------------------------------------------ */
/* Cells drawn by the demo                                             */
/* ------------------------------------------------------------------ */

const STATUS_CLASS: Record<Status, string> = {
  Active: 'status-active',
  'New starter': 'status-new',
  'On leave': 'status-leave',
  Leaving: 'status-leaving',
  Left: 'status-left',
};

function StatusCell({ value }: CellRendererProps<Person, Status>) {
  return <span className={`status ${STATUS_CLASS[value] ?? ''}`}>{value}</span>;
}

function ProgressCell({ value }: CellRendererProps<Person, number>) {
  const percent = typeof value === 'number' ? value : 0;
  return (
    <span className="progress">
      <span className="progress-track" aria-hidden="true">
        <span
          className={percent === 100 ? 'progress-fill progress-full' : 'progress-fill'}
          style={{ width: `${percent}%` }}
        />
      </span>
      <span className="progress-figure">{percent}%</span>
    </span>
  );
}

const PROJECT_COLUMNS: ColDef<Project>[] = [
  { field: 'project', headerName: 'Project', flex: 1, minWidth: 150 },
  { field: 'role', headerName: 'Role', width: 130 },
  { field: 'started', headerName: 'Started', width: 130, cellDataType: 'date', valueFormatter: (p) => formatDay(p.value) },
  { field: 'days', headerName: 'Days', width: 90, cellDataType: 'number' },
];

const PROJECT_DEFAULTS: ColDef<Project> = { sortable: true, suppressHeaderMenuButton: true };

function Projects({ data }: DetailRendererProps<Person>) {
  const rows = useMemo(() => makeProjects(data), [data]);
  return (
    <div className="detail">
      <p className="detail-title">
        Projects for {data.name}: {rows.length} this year
      </p>
      <DataGrid<Project>
        columnDefs={PROJECT_COLUMNS}
        defaultColDef={PROJECT_DEFAULTS}
        rowData={rows}
        autoHeight
        density="compact"
        aria-label={`Projects for ${data.name}`}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Columns                                                             */
/* ------------------------------------------------------------------ */

const COLUMNS: (ColDef<Person> | ColGroupDef<Person>)[] = [
  { field: 'name', headerName: 'Name', width: 200, pinned: 'left', showDetailToggle: true, enableRowGroup: false },
  {
    headerName: 'Job',
    children: [
      { field: 'department', headerName: 'Department', width: 170, filter: 'set' },
      { field: 'jobTitle', headerName: 'Job title', width: 180 },
      {
        field: 'level',
        headerName: 'Level',
        width: 120,
        filter: 'set',
        filterParams: { values: [...LEVELS], sortValues: false },
        // Junior, Mid, Senior, Lead: the order of the ladder, not of the alphabet.
        comparator: (a: Level, b: Level) => LEVELS.indexOf(a) - LEVELS.indexOf(b),
      },
    ],
  },
  {
    headerName: 'Place',
    children: [
      { field: 'country', headerName: 'Country', width: 160, filter: 'set' },
      { field: 'city', headerName: 'City', width: 140, filter: 'set' },
    ],
  },
  {
    headerName: 'Pay in US dollars a year',
    children: [
      {
        field: 'salary',
        headerName: 'Salary',
        width: 120,
        cellDataType: 'number',
        editable: true,
        aggFunc: 'avg',
        enableRowGroup: false,
        valueFormatter: (p) => formatWhole(p.value),
      },
      {
        field: 'bonusPct',
        headerName: 'Bonus',
        width: 100,
        cellDataType: 'number',
        editable: true,
        enableRowGroup: false,
        valueFormatter: (p) => formatPercent(p.value),
      },
      {
        colId: 'totalPay',
        headerName: 'Total pay',
        width: 140,
        cellDataType: 'number',
        aggFunc: 'sum',
        enableRowGroup: false,
        valueGetter: (p) => (p.data ? Math.round(p.data.salary * (1 + p.data.bonusPct / 100)) : undefined),
        valueFormatter: (p) => formatWhole(p.value),
      },
    ],
  },
  {
    headerName: 'Record',
    children: [
      {
        field: 'joined',
        headerName: 'Joined',
        width: 140,
        cellDataType: 'date',
        // Thousands of different days, to show that a long list of values stays quick.
        filter: 'set',
        enableRowGroup: false,
        valueFormatter: (p) => formatDay(p.value),
      },
      {
        field: 'reviewDate',
        headerName: 'Next review',
        width: 140,
        cellDataType: 'date',
        editable: true,
        enableRowGroup: false,
        valueFormatter: (p) => formatDay(p.value),
      },
      {
        field: 'status',
        headerName: 'Status',
        width: 150,
        filter: 'set',
        filterParams: { values: [...STATUSES], sortValues: false },
        editable: true,
        cellEditor: 'select',
        cellEditorParams: { values: STATUSES },
        cellRenderer: StatusCell,
      },
      {
        field: 'trainingPct',
        headerName: 'Training done',
        width: 150,
        cellDataType: 'number',
        align: 'left',
        enableRowGroup: false,
        cellRenderer: ProgressCell,
      },
      { field: 'fullTime', headerName: 'Full time', width: 120, cellDataType: 'boolean', editable: true },
    ],
  },
];

/** A detail row is as tall as its projects: the note above them, a compact header and one row each. */
function detailHeight({ node, data }: { node: RowNode<Person>; data: Person | undefined }) {
  return node.kind === 'detail' && data ? 92 + 28 * projectCount(data) : undefined;
}

const DEFAULTS: ColDef<Person> = { sortable: true, resizable: true, filter: true, floatingFilter: true };
const GROUP_COLUMN: ColDef<Person> = { headerName: 'Group', width: 230, pinned: 'left' };
const SELECTION = { mode: 'multiple' } as const;

const GROUP_CHOICES: { value: string; label: string }[] = [
  { value: '', label: 'Nothing' },
  { value: 'department', label: 'Department' },
  { value: 'country', label: 'Country' },
  { value: 'status', label: 'Status' },
  { value: 'department,level', label: 'Department, then level' },
  { value: 'country,city', label: 'Country, then city' },
];

const ROW_CHOICES = [1_000, 10_000, 100_000];
const THEMES: { value: GridTheme; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'auto', label: 'System' },
];
const DENSITIES: { value: GridDensity; label: string }[] = [
  { value: 'compact', label: 'Compact' },
  { value: 'standard', label: 'Standard' },
  { value: 'comfortable', label: 'Roomy' },
];

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

function Segmented<T extends string>({
  legend,
  name,
  value,
  choices,
  onChange,
}: {
  legend: string;
  name: string;
  value: T;
  choices: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="segmented">
      <legend>{legend}</legend>
      <div className="segmented-track">
        {choices.map((choice) => (
          <label key={choice.value} className="segment">
            <input
              type="radio"
              name={name}
              value={choice.value}
              checked={value === choice.value}
              onChange={() => onChange(choice.value)}
            />
            <span>{choice.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Demo() {
  const api = useRef<GridApi<Person>>(null);
  const [rowCount, setRowCount] = useState(100_000);
  const [search, setSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState('');
  const [groupBy, setGroupBy] = useState('');
  // Light or dark is one choice for the whole site, kept by the switch in the header too.
  const theme = useDocsTheme();
  const setTheme = (value: GridTheme) => setScheme(value === 'auto' ? null : value);
  const [density, setDensity] = useState<GridDensity>('standard');
  const [paged, setPaged] = useState(false);
  const [pinned, setPinned] = useState(false);

  const people = useMemo(() => makePeople(rowCount), [rowCount]);
  const pinnedPeople = useMemo(() => (pinned ? people.slice(0, 2) : null), [people, pinned]);
  const rowData = useMemo(() => (pinned ? people.slice(2) : people), [people, pinned]);

  // Searching 100,000 rows on every keystroke would lag behind the typing, so wait for a pause.
  useEffect(() => {
    const timer = setTimeout(() => setQuickFilter(search), 200);
    return () => clearTimeout(timer);
  }, [search]);

  const groupChoices = GROUP_CHOICES.some((choice) => choice.value === groupBy)
    ? GROUP_CHOICES
    : [...GROUP_CHOICES, { value: groupBy, label: 'Your own choice' }];

  return (
    <div className="demo">
      <aside className="rail">
        <header className="intro">
          <h1>GridFold</h1>
          <p>
            An open-source data grid for React and Next.js. The {formatWhole(rowCount)} people in this grid are sorted,
            filtered and grouped in your browser. The <Link href="/">documentation</Link> shows how to put it in your
            own app.
          </p>
        </header>

        <section aria-labelledby="try-heading">
          <h2 id="try-heading">Things to try</h2>
          <ul className="tries">
            <li>
              Drag across some cells. Their count, sum and average appear under the grid, and <kbd>Ctrl</kbd>{' '}
              <kbd>C</kbd> copies them.
            </li>
            <li>
              Type on a Salary or Bonus cell to change it. Total pay follows, and <kbd>Ctrl</kbd> <kbd>Z</kbd> takes it
              back.
            </li>
            <li>Click a Salary and drag the small square in its corner down, to copy it into the cells below.</li>
            <li>
              Type 1 and 2 into two Bonus cells, one under the other, select both and drag the square down: it counts on.
            </li>
            <li>Right-click a cell to copy, paste or download.</li>
            <li>Open a person with the arrow beside their name to see their projects.</li>
            <li>
              Filter under any header. Under Salary, try <kbd>&gt;90000</kbd> or <kbd>50000..60000</kbd>.
            </li>
            <li>
              Group rows by Department, above the grid. Each group shows how many people it has, their average salary
              and their total pay.
            </li>
            <li>
              Point at a header for its menu: pin, hide, move, autosize or group by that column. Drag a header to move
              it, or its right edge to resize it.
            </li>
            <li>
              Click a header to sort. Hold <kbd>Shift</kbd> and click another to sort by both.
            </li>
          </ul>
        </section>

        <section aria-labelledby="look-heading" className="look">
          <h2 id="look-heading">Appearance</h2>
          <Segmented legend="Theme" name="theme" value={theme} choices={THEMES} onChange={setTheme} />
          <Segmented legend="Row height" name="density" value={density} choices={DENSITIES} onChange={setDensity} />
          <label className="check">
            <input type="checkbox" checked={paged} onChange={(e) => setPaged(e.target.checked)} />
            <span>Split the rows into pages</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
            <span>Keep the first two people in place</span>
          </label>
        </section>

        <p className="colophon">
          Free to use under the MIT licence, with the{' '}
          <a href="https://github.com/hammad2914/gridfold">source on GitHub</a>. Every person and project here is
          made up.
        </p>
      </aside>

      <main id="content" className="work" tabIndex={-1}>
        <div className="toolbar">
          <label className="field field-grow">
            <span>Search every column</span>
            <input
              type="search"
              value={search}
              placeholder="A name, a city, a job title…"
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Group rows by</span>
            <select
              value={groupBy}
              onChange={(e) => api.current?.setRowGroupColumns(e.target.value ? e.target.value.split(',') : [])}
            >
              {groupChoices.map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Rows</span>
            <select value={rowCount} onChange={(e) => setRowCount(Number(e.target.value))}>
              {ROW_CHOICES.map((count) => (
                <option key={count} value={count}>
                  {formatWhole(count)}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="action" onClick={() => api.current?.exportDataAsCsv({ fileName: 'people.csv' })}>
            Download CSV
          </button>
        </div>

        <div className="sheet">
          <DataGrid<Person>
            ref={api}
            aria-label="People"
            columnDefs={COLUMNS}
            defaultColDef={DEFAULTS}
            autoGroupColumnDef={GROUP_COLUMN}
            rowData={rowData}
            getRowId={(params) => params.data.id}
            theme={theme}
            density={density}
            quickFilterText={quickFilter}
            rowSelection={SELECTION}
            cellSelection
            fillHandle
            contextMenu
            totalRow
            pinnedTopRows={pinnedPeople}
            showGroupBar
            statusBar
            masterDetail
            detailRenderer={Projects}
            getRowHeight={detailHeight}
            pagination={paged}
            pageSize={100}
            onColumnRowGroupChanged={(event) => setGroupBy(event.rowGroupColumns.join(','))}
          />
        </div>
      </main>
    </div>
  );
}
