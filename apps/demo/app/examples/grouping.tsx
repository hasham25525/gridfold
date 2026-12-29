'use client';

import { DataGrid, type ColDef } from '@gridfold/react';
import { useDocsTheme } from '../site/scheme'; // docs-only
import { dollars, people, type Person } from './people';

const columns: ColDef<Person>[] = [
  { field: 'name', flex: 1, minWidth: 150 },
  // Rows start out grouped by department.
  { field: 'department', rowGroup: true },
  { field: 'city', width: 120 },
  // What a group row and the total row show for this column.
  { field: 'salary', width: 140, cellDataType: 'number', aggFunc: 'avg', valueFormatter: (p) => dollars(p.value) },
  {
    colId: 'payroll',
    headerName: 'Payroll',
    width: 140,
    cellDataType: 'number',
    aggFunc: 'sum',
    valueGetter: (p) => p.data?.salary,
    valueFormatter: (p) => dollars(p.value),
  },
];

export default function GroupedGrid() {
  const theme = useDocsTheme(); // docs-only
  return (
    <div style={{ height: 420 }}>
      <DataGrid
        theme={theme}
        columnDefs={columns}
        rowData={people}
        getRowId={(row) => row.data.id}
        autoGroupColumnDef={{ headerName: 'Department', width: 190 }}
        groupDefaultExpanded={1}
        showGroupBar
        totalRow
      />
    </div>
  );
}
