'use client';

import { DataGrid, type ColDef, type GridApi } from '@gridfold/react';
import { useRef, useState } from 'react';
import { useDocsTheme } from '../site/scheme'; // docs-only
import { day, dollars, people, type Person } from './people';

const columns: ColDef<Person>[] = [
  // `filter: true` picks the filter from the kind of value: text here.
  { field: 'name', flex: 1, minWidth: 150 },
  // A list of the values in the column, to tick.
  { field: 'department', filter: 'set' },
  { field: 'salary', cellDataType: 'number', valueFormatter: (p) => dollars(p.value) },
  { field: 'joined', cellDataType: 'date', valueFormatter: (p) => day(p.value) },
];

const defaults: ColDef<Person> = { filter: true, floatingFilter: true };

export default function FilteredGrid() {
  const theme = useDocsTheme(); // docs-only
  const grid = useRef<GridApi<Person>>(null);
  const [search, setSearch] = useState('');

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <label>
          Search every column{' '}
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <button
          type="button"
          onClick={() =>
            grid.current?.setColumnFilter('salary', {
              filterType: 'number',
              conditions: [{ type: 'greaterThan', filter: 80000 }],
            })
          }
        >
          Salary over $80,000
        </button>
        <button type="button" onClick={() => grid.current?.setFilterModel(null)}>
          Clear the filters
        </button>
      </div>
      <div style={{ height: 340 }}>
        <DataGrid
          ref={grid}
          theme={theme}
          columnDefs={columns}
          defaultColDef={defaults}
          rowData={people}
          quickFilterText={search}
          getRowId={(row) => row.data.id}
          statusBar
        />
      </div>
    </div>
  );
}
