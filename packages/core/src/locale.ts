/** Every piece of text the grid shows. Pass `localeText` to translate or reword any of it. */
export interface LocaleText {
  // overlays
  loading: string;
  noRows: string;
  noMatchingRows: string;

  // header and column menu
  sortAscending: string;
  sortDescending: string;
  clearSort: string;
  pinLeft: string;
  pinRight: string;
  unpin: string;
  autoSizeColumn: string;
  autoSizeAllColumns: string;
  /** The menu item that opens the box for an exact width, and the title over that box. */
  setColumnWidth: string;
  /** The name of the box an exact width is typed in. */
  columnWidth: string;
  apply: string;
  groupBy: string;
  ungroupBy: string;
  hideColumn: string;
  chooseColumns: string;
  resetColumns: string;
  /** The name of a column's menu button. `{column}` is the header name. */
  columnMenuFor: string;
  /** The name of a column's filter button, filter box and filter panel. */
  filterFor: string;
  moveLeft: string;
  moveRight: string;
  searchColumns: string;
  back: string;

  // filters
  filterPlaceholder: string;
  /** The name of the list that picks how to compare: contains, equals, greater than… */
  filterCondition: string;
  /** The name of the box the value to compare with is typed in. */
  filterValue: string;
  /** The name of the choice between "and" and "or". */
  joinConditions: string;
  numberFilterHint: string;
  contains: string;
  notContains: string;
  equals: string;
  notEqual: string;
  startsWith: string;
  endsWith: string;
  blank: string;
  notBlank: string;
  lessThan: string;
  lessThanOrEqual: string;
  greaterThan: string;
  greaterThanOrEqual: string;
  inRange: string;
  before: string;
  after: string;
  and: string;
  or: string;
  from: string;
  to: string;
  clearFilter: string;
  searchValues: string;
  selectAll: string;
  selectAllResults: string;
  blanks: string;
  noValues: string;
  selectedCount: string;
  allValues: string;

  // menu of a cell
  cellMenu: string;
  cut: string;
  copy: string;
  paste: string;
  /** Shown when the browser does not let the menu read the clipboard. `{keys}` is the shortcut to use. */
  pasteBlocked: string;
  exportCsv: string;
  exportSelectedCsv: string;

  /** Names the row of totals. */
  total: string;

  // groups
  group: string;
  groupBarEmpty: string;
  expandGroup: string;
  collapseGroup: string;
  expandDetail: string;
  collapseDetail: string;
  removeGroup: string;

  // selection
  selectRow: string;
  selectAllRows: string;

  // pagination
  /** The name of the paging controls as a whole. */
  pagination: string;
  rowsPerPage: string;
  pageRange: string;
  firstPage: string;
  previousPage: string;
  nextPage: string;
  lastPage: string;

  // status bar
  totalRows: string;
  filteredRows: string;
  selectedRows: string;
  average: string;
  count: string;
  min: string;
  max: string;
  sum: string;
}

export const defaultLocaleText: LocaleText = {
  loading: 'Loading…',
  noRows: 'No rows to show',
  noMatchingRows: 'No rows match the filters',

  sortAscending: 'Sort ascending',
  sortDescending: 'Sort descending',
  clearSort: 'Clear sort',
  pinLeft: 'Pin left',
  pinRight: 'Pin right',
  unpin: 'Unpin',
  autoSizeColumn: 'Autosize this column',
  autoSizeAllColumns: 'Autosize all columns',
  setColumnWidth: 'Set width',
  columnWidth: 'Width in pixels',
  apply: 'Apply',
  groupBy: 'Group by {column}',
  ungroupBy: 'Ungroup by {column}',
  hideColumn: 'Hide column',
  chooseColumns: 'Choose columns',
  resetColumns: 'Reset columns',
  columnMenuFor: 'Column menu: {column}',
  filterFor: 'Filter: {column}',
  moveLeft: 'Move left',
  moveRight: 'Move right',
  searchColumns: 'Search columns',
  back: 'Back',

  filterPlaceholder: 'Filter…',
  filterCondition: 'Condition',
  filterValue: 'Value',
  joinConditions: 'Combine the two conditions',
  numberFilterHint: 'For example: 120, >100, <=50, 10..20',
  contains: 'Contains',
  notContains: 'Does not contain',
  equals: 'Equals',
  notEqual: 'Does not equal',
  startsWith: 'Starts with',
  endsWith: 'Ends with',
  blank: 'Blank',
  notBlank: 'Not blank',
  lessThan: 'Less than',
  lessThanOrEqual: 'Less than or equal to',
  greaterThan: 'Greater than',
  greaterThanOrEqual: 'Greater than or equal to',
  inRange: 'Between',
  before: 'Before',
  after: 'After',
  and: 'And',
  or: 'Or',
  from: 'From',
  to: 'To',
  clearFilter: 'Clear filter',
  searchValues: 'Search values',
  selectAll: 'Select all',
  selectAllResults: 'Select all results',
  blanks: '(Blanks)',
  noValues: 'No values',
  selectedCount: '{count} selected',
  allValues: 'All',

  cellMenu: 'Cell menu',
  cut: 'Cut',
  copy: 'Copy',
  paste: 'Paste',
  pasteBlocked: 'The browser did not allow this. Press {keys} to paste.',
  exportCsv: 'Download as CSV',
  exportSelectedCsv: 'Download selected rows as CSV',

  total: 'Total',

  group: 'Group',
  groupBarEmpty: 'Group rows from a column menu',
  expandGroup: 'Expand group',
  collapseGroup: 'Collapse group',
  expandDetail: 'Show details',
  collapseDetail: 'Hide details',
  removeGroup: 'Stop grouping by {column}',

  selectRow: 'Select row',
  selectAllRows: 'Select all rows',

  pagination: 'Pages',
  rowsPerPage: 'Rows per page',
  pageRange: '{from}–{to} of {total}',
  firstPage: 'First page',
  previousPage: 'Previous page',
  nextPage: 'Next page',
  lastPage: 'Last page',

  totalRows: 'Rows',
  filteredRows: 'Filtered',
  selectedRows: 'Selected',
  average: 'Average',
  count: 'Count',
  min: 'Min',
  max: 'Max',
  sum: 'Sum',
};

/** Fills `{name}` placeholders in a locale string. */
export function formatText(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match
  );
}
