'use client';

import { DataGrid, type ColDef } from '@gridfold/react';
import { useDocsTheme } from '../site/scheme'; // docs-only
import { dollars, people, type Person } from './people';

const columns: ColDef<Person>[] = [
  { field: 'name', flex: 1, minWidth: 150 },
  { field: 'department' },
  { field: 'city' },
  { field: 'salary', cellDataType: 'number', valueFormatter: (p) => dollars(p.value) },
];

export default function PagedGrid() {
  const theme = useDocsTheme(); // docs-only
  return (
    // `autoHeight` makes the grid as tall as its rows, so it needs no height from its parent.
    <DataGrid
      theme={theme}
      columnDefs={columns}
      rowData={people}
      getRowId={(row) => row.data.id}
      autoHeight
      pagination
      pageSize={5}
      pageSizeOptions={[5, 10, 20]}
    />
  );
}
