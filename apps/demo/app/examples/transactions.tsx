'use client';

import { DataGrid, type ColDef, type GridApi } from '@gridfold/react';
import { useRef, useState } from 'react';
import { useDocsTheme } from '../site/scheme'; // docs-only
import { dollars, people, type Person } from './people';

const columns: ColDef<Person>[] = [
  { field: 'name', flex: 1, minWidth: 150 },
  { field: 'department' },
  { field: 'salary', cellDataType: 'number', valueFormatter: (p) => dollars(p.value) },
];

export default function LiveRows() {
  const theme = useDocsTheme(); // docs-only
  const grid = useRef<GridApi<Person>>(null);
  const [rows] = useState(() => people.slice(0, 6));
  const added = useRef(0);

  const add = () => {
    added.current += 1;
    const person: Person = {
      id: `new-${added.current}`,
      name: `New starter ${added.current}`,
      department: 'Support',
      city: 'Berlin',
      salary: 50000,
      joined: '2026-01-05',
      fullTime: true,
    };
    grid.current?.applyTransaction({ add: [person], addIndex: 0 });
  };

  const raise = () => {
    const first = grid.current?.getDisplayedRowAt(0)?.data;
    // A new object with the same id replaces the row. The grid finds it through `getRowId`.
    if (first) grid.current?.applyTransaction({ update: [{ ...first, salary: first.salary + 1000 }] });
  };

  const remove = () => {
    const first = grid.current?.getDisplayedRowAt(0)?.data;
    if (first) grid.current?.applyTransaction({ remove: [first] });
  };

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
        <button type="button" onClick={add}>
          Add a person at the top
        </button>
        <button type="button" onClick={raise}>
          Give the first person a raise
        </button>
        <button type="button" onClick={remove}>
          Remove the first person
        </button>
      </div>
      <div style={{ height: 300 }}>
        <DataGrid ref={grid} theme={theme} columnDefs={columns} rowData={rows} getRowId={(row) => row.data.id} />
      </div>
    </div>
  );
}
