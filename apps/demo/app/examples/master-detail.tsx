'use client';

import { DataGrid, type ColDef, type DetailRendererProps } from '@gridfold/react';
import { useMemo } from 'react';
import { useDocsTheme } from '../site/scheme'; // docs-only
import { dollars, people, type Person } from './people';

interface Review {
  year: number;
  score: number;
  note: string;
}

const NOTES = ['Met every goal', 'Led a project', 'Mentored a new starter', 'Changed teams'];

/** Made-up reviews, the same every time for the same person. */
function reviewsOf(person: Person): Review[] {
  return [2024, 2025, 2026].map((year, index) => ({
    year,
    score: 3 + ((person.name.length + index) % 3),
    note: NOTES[(person.salary / 1000 + index) % NOTES.length]!,
  }));
}

const reviewColumns: ColDef<Review>[] = [
  { field: 'year', width: 90, cellDataType: 'number' },
  { field: 'score', headerName: 'Score out of 5', width: 140, cellDataType: 'number' },
  { field: 'note', flex: 1 },
];

// The detail row is drawn by a component of yours. This one holds another grid.
function Reviews({ data }: DetailRendererProps<Person>) {
  const theme = useDocsTheme(); // docs-only
  const reviews = useMemo(() => reviewsOf(data), [data]);
  return (
    <div style={{ padding: '12px 16px' }}>
      <p style={{ margin: '0 0 8px', fontWeight: 600 }}>Reviews of {data.name}</p>
      <DataGrid
        theme={theme}
        columnDefs={reviewColumns}
        rowData={reviews}
        autoHeight
        density="compact"
        aria-label={`Reviews of ${data.name}`}
      />
    </div>
  );
}

const columns: ColDef<Person>[] = [
  { field: 'name', flex: 1, minWidth: 170 },
  { field: 'department' },
  { field: 'salary', cellDataType: 'number', valueFormatter: (p) => dollars(p.value) },
];

export default function MasterDetailGrid() {
  const theme = useDocsTheme(); // docs-only
  return (
    <div style={{ height: 420 }}>
      <DataGrid
        theme={theme}
        columnDefs={columns}
        rowData={people}
        getRowId={(row) => row.data.id}
        masterDetail
        detailRenderer={Reviews}
        detailRowHeight={176}
      />
    </div>
  );
}
