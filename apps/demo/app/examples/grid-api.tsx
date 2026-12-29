'use client';

import { DataGrid, type ColDef, type GridApi } from '@gridfold/react';
import { useRef } from 'react';
import { useDocsTheme } from '../site/scheme'; // docs-only
import { dollars, people, type Person } from './people';

const columns: ColDef<Person>[] = [
  { field: 'name', flex: 1, minWidth: 150 },
  { field: 'department', filter: 'set' },
  { field: 'city' },
  { field: 'salary', cellDataType: 'number', valueFormatter: (p) => dollars(p.value) },
];

export default function PeopleGrid() {
  const theme = useDocsTheme(); // docs-only
  // The ref holds the grid's API once the grid is on the page.
  const grid = useRef<GridApi<Person>>(null);

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
        <button type="button" onClick={() => grid.current?.setSortModel([{ colId: 'salary', sort: 'desc' }])}>
          Highest paid first
        </button>
        <button
          type="button"
          onClick={() => grid.current?.setColumnFilter('department', { filterType: 'set', values: ['Engineering'] })}
        >
          Only Engineering
        </button>
        <button
          type="button"
          onClick={() => {
            grid.current?.setSortModel([]);
            grid.current?.setFilterModel(null);
          }}
        >
          Clear
        </button>
        <button type="button" onClick={() => grid.current?.exportDataAsCsv({ fileName: 'people.csv' })}>
          Download CSV
        </button>
      </div>
      <div style={{ height: 320 }}>
        <DataGrid ref={grid} theme={theme} columnDefs={columns} rowData={people} getRowId={(row) => row.data.id} />
      </div>
    </div>
  );
}
