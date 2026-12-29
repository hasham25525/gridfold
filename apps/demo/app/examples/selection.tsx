'use client';

import { DataGrid, type ColDef } from '@gridfold/react';
import { useState } from 'react';
import { useDocsTheme } from '../site/scheme'; // docs-only
import { dollars, people, type Person } from './people';

const columns: ColDef<Person>[] = [
  { field: 'name', flex: 1, minWidth: 150 },
  { field: 'department' },
  { field: 'city' },
  { field: 'salary', cellDataType: 'number', editable: true, valueFormatter: (p) => dollars(p.value) },
];

export default function SelectableGrid() {
  const theme = useDocsTheme(); // docs-only
  const [rows] = useState(() => people.map((person) => ({ ...person })));
  const [chosen, setChosen] = useState(0);

  return (
    <div>
      <p role="status" style={{ margin: '0 0 8px' }}>
        {chosen === 1 ? '1 person selected' : `${chosen} people selected`}
      </p>
      <div style={{ height: 360 }}>
        <DataGrid
          theme={theme}
          columnDefs={columns}
          rowData={rows}
          getRowId={(row) => row.data.id}
          // Rows: a checkbox column, with select-all in its header.
          rowSelection="multiple"
          onSelectionChanged={(event) => setChosen(event.selectedIds.length)}
          // Cells: ranges, copy and paste, the fill handle and the right-click menu.
          cellSelection
          fillHandle
          contextMenu
          // Count, sum, average, min and max of the selected cells, under the grid.
          statusBar
        />
      </div>
    </div>
  );
}
