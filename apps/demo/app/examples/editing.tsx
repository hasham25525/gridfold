'use client';

import { DataGrid, type CellValueChangedEvent, type ColDef, type GridApi } from '@gridfold/react';
import { useRef, useState } from 'react';
import { useDocsTheme } from '../site/scheme'; // docs-only
import { day, DEPARTMENTS, dollars, people, type Person } from './people';

const columns: ColDef<Person>[] = [
  { field: 'name', flex: 1, minWidth: 150 },
  // A list to pick from.
  { field: 'department', cellEditor: 'select', cellEditorParams: { values: DEPARTMENTS } },
  // The editor follows the kind of value: a number box, a date picker, a checkbox.
  { field: 'salary', cellDataType: 'number', valueFormatter: (p) => dollars(p.value) },
  { field: 'joined', cellDataType: 'date', valueFormatter: (p) => day(p.value) },
  { field: 'fullTime', headerName: 'Full time', cellDataType: 'boolean', width: 110 },
];

export default function EditableGrid() {
  const theme = useDocsTheme(); // docs-only
  const grid = useRef<GridApi<Person>>(null);
  // Edits are written into the row objects, so the grid gets copies of its own.
  const [rows] = useState(() => people.map((person) => ({ ...person })));
  const [last, setLast] = useState('Nothing yet. Double-click a cell, or press Enter on it.');

  const onChanged = (event: CellValueChangedEvent<Person>) => {
    setLast(`${event.column.headerName} of ${event.data?.name}: ${event.oldValue} → ${event.newValue} (${event.source})`);
  };

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <button type="button" onClick={() => grid.current?.undo()}>
          Undo
        </button>
        <button type="button" onClick={() => grid.current?.redo()}>
          Redo
        </button>
        <span role="status">Last change: {last}</span>
      </div>
      <div style={{ height: 340 }}>
        <DataGrid
          ref={grid}
          theme={theme}
          columnDefs={columns}
          defaultColDef={{ editable: true }}
          rowData={rows}
          getRowId={(row) => row.data.id}
          onCellValueChanged={onChanged}
        />
      </div>
    </div>
  );
}
