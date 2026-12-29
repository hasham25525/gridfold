'use client';

import { DataGrid, type CellRendererProps, type ColDef, type ColGroupDef } from '@gridfold/react';
import { useDocsTheme } from '../site/scheme'; // docs-only
import { day, dollars, people, type Person } from './people';

// A cell renderer is an ordinary component. It gets the value, the row and more.
function Department({ value }: CellRendererProps<Person, string>) {
  return (
    <span style={{ padding: '2px 8px', border: '1px solid currentColor', borderRadius: 999, fontSize: 12 }}>
      {value}
    </span>
  );
}

const columns: (ColDef<Person> | ColGroupDef<Person>)[] = [
  // Stays in view while the other columns scroll sideways.
  { field: 'name', pinned: 'left', width: 160 },
  {
    headerName: 'Work',
    children: [
      { field: 'department', cellRenderer: Department },
      { field: 'city', width: 120 },
    ],
  },
  {
    headerName: 'Pay in US dollars',
    children: [
      { field: 'salary', headerName: 'A year', cellDataType: 'number', valueFormatter: (p) => dollars(p.value) },
      {
        // No field: the value is worked out from the row.
        colId: 'monthly',
        headerName: 'A month',
        cellDataType: 'number',
        valueGetter: (p) => (p.data ? Math.round(p.data.salary / 12) : undefined),
        valueFormatter: (p) => dollars(p.value),
      },
    ],
  },
  { field: 'joined', cellDataType: 'date', valueFormatter: (p) => day(p.value) },
  { field: 'fullTime', headerName: 'Full time', cellDataType: 'boolean', width: 110 },
];

export default function ColumnsGrid() {
  const theme = useDocsTheme(); // docs-only
  return (
    <div style={{ height: 360 }}>
      <DataGrid theme={theme} columnDefs={columns} rowData={people} getRowId={(row) => row.data.id} />
    </div>
  );
}
