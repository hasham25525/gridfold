'use client';

import { DataGrid, type ColDef } from '@gridfold/react';
import { useDocsTheme } from '../site/scheme'; // docs-only
import { day, dollars, people, type Person } from './people';

const columns: ColDef<Person>[] = [
  { field: 'name', flex: 1, minWidth: 150 },
  { field: 'department', width: 150, filter: 'set' },
  { field: 'city', width: 130, filter: 'set' },
  { field: 'salary', width: 130, cellDataType: 'number', editable: true, valueFormatter: (p) => dollars(p.value) },
  { field: 'joined', width: 140, cellDataType: 'date', valueFormatter: (p) => day(p.value) },
];

// Merged into every column. A column that says otherwise wins.
const defaults: ColDef<Person> = { filter: true, floatingFilter: true };

export default function PeopleGrid() {
  const theme = useDocsTheme(); // docs-only
  return (
    <div style={{ height: 380 }}>
      <DataGrid
        theme={theme}
        columnDefs={columns}
        defaultColDef={defaults}
        rowData={people}
        getRowId={(row) => row.data.id}
        cellSelection
        statusBar
      />
    </div>
  );
}
