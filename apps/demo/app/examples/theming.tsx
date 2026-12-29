'use client';

import { DataGrid, type ColDef, type GridDensity, type GridTheme } from '@gridfold/react';
import { useState } from 'react';
import { dollars, people, type Person } from './people';
import './theming.css';

const columns: ColDef<Person>[] = [
  { field: 'name', flex: 1, minWidth: 150 },
  { field: 'department', filter: 'set' },
  { field: 'salary', cellDataType: 'number', valueFormatter: (p) => dollars(p.value) },
];

export default function ThemedGrid() {
  const [look, setLook] = useState<GridTheme>('light');
  const [density, setDensity] = useState<GridDensity>('standard');

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginBottom: 8 }}>
        <label>
          Theme{' '}
          <select value={look} onChange={(event) => setLook(event.target.value as GridTheme)}>
            <option value="light">light</option>
            <option value="dark">dark</option>
            <option value="auto">auto (follows the system)</option>
          </select>
        </label>
        <label>
          Density{' '}
          <select value={density} onChange={(event) => setDensity(event.target.value as GridDensity)}>
            <option value="compact">compact</option>
            <option value="standard">standard</option>
            <option value="comfortable">comfortable</option>
          </select>
        </label>
      </div>
      <div style={{ height: 320 }}>
        <DataGrid
          className="brand-grid"
          theme={look}
          density={density}
          columnDefs={columns}
          defaultColDef={{ floatingFilter: true }}
          rowData={people}
          getRowId={(row) => row.data.id}
          rowSelection="multiple"
        />
      </div>
    </div>
  );
}
