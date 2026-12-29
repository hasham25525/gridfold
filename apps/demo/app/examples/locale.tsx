'use client';

import { DataGrid, type ColDef, type LocaleText } from '@gridfold/react';
import { useDocsTheme } from '../site/scheme'; // docs-only
import { people, type Person } from './people';

// Only the text you give is replaced. Everything else stays as it was.
const german: Partial<LocaleText> = {
  filterPlaceholder: 'Filtern…',
  noMatchingRows: 'Keine Zeile passt zu den Filtern',
  sortAscending: 'Aufsteigend sortieren',
  sortDescending: 'Absteigend sortieren',
  clearSort: 'Sortierung aufheben',
  pinLeft: 'Links anheften',
  pinRight: 'Rechts anheften',
  hideColumn: 'Spalte ausblenden',
  chooseColumns: 'Spalten wählen',
  // `{column}` is replaced by the header of the column.
  columnMenuFor: 'Spaltenmenü: {column}',
  filterFor: 'Filter: {column}',
  totalRows: 'Zeilen',
  filteredRows: 'Gefiltert',
};

const columns: ColDef<Person>[] = [
  { field: 'name', headerName: 'Name', flex: 1, minWidth: 150 },
  { field: 'department', headerName: 'Abteilung' },
  { field: 'city', headerName: 'Stadt' },
];

export default function GermanGrid() {
  const theme = useDocsTheme(); // docs-only
  return (
    <div style={{ height: 300 }}>
      <DataGrid
        theme={theme}
        columnDefs={columns}
        defaultColDef={{ filter: true, floatingFilter: true }}
        rowData={people}
        localeText={german}
        getRowId={(row) => row.data.id}
        statusBar
      />
    </div>
  );
}
