'use client';

import { DataGrid, type ColDef } from '@gridfold/react';
import '@gridfold/react/styles.css';
import { useDocsTheme } from '../site/scheme'; // docs-only

interface Person {
  name: string;
  department: string;
  city: string;
  salary: number;
}

// One object for each row.
const rows: Person[] = [
  { name: 'Ada Okafor', department: 'Engineering', city: 'Lagos', salary: 98000 },
  { name: 'Bram Visser', department: 'Design', city: 'Lisbon', salary: 72000 },
  { name: 'Chen Wei', department: 'Engineering', city: 'Osaka', salary: 104000 },
  { name: 'Dalia Haddad', department: 'Sales', city: 'Toronto', salary: 66000 },
  { name: 'Emeka Nwosu', department: 'Support', city: 'Lagos', salary: 54000 },
  { name: 'Freya Lind', department: 'Design', city: 'Berlin', salary: 79000 },
];

// One object for each column. `field` names the property of the row to show.
const columns: ColDef<Person>[] = [
  { field: 'name', flex: 1 },
  { field: 'department' },
  { field: 'city' },
  { field: 'salary', cellDataType: 'number' },
];

export default function PeopleGrid() {
  const theme = useDocsTheme(); // docs-only
  return (
    // The grid fills its parent, so the parent needs a height.
    <div style={{ height: 280 }}>
      <DataGrid theme={theme} columnDefs={columns} rowData={rows} />
    </div>
  );
}
