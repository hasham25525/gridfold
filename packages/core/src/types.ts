import type { ColumnFilterModel, FilterModel, SetFilterValue } from './filters';
import type { LocaleText } from './locale';

/** A row's id. Always text: what `getRowId` returns, or the row's index in `rowData`. */
export type RowId = string;
/** Ascending or descending. */
export type SortDirection = 'asc' | 'desc';
/** The side a column is pinned to; null when it is not pinned. */
export type PinnedSide = 'left' | 'right' | null;
/** 'total' is the row of totals that `totalRow` adds. */
export type RowKind = 'data' | 'group' | 'detail' | 'total';
/** The way a fill goes. */
export type FillDirection = 'up' | 'down' | 'left' | 'right';
/** The kind of value a column holds. It picks the default alignment, filter and editor. */
export type CellDataType = 'text' | 'number' | 'date' | 'boolean';
/** The filters that come with the grid. */
export type BuiltInFilter = 'text' | 'number' | 'date' | 'set';
/** The cell editors that come with the grid. */
export type BuiltInEditor = 'text' | 'number' | 'date' | 'select' | 'checkbox' | 'largeText';
/** The built-in ways to total a column. */
export type AggFuncName = 'sum' | 'avg' | 'min' | 'max' | 'count' | 'first' | 'last';

/** Column ids of the columns the grid adds by itself. */
export const GROUP_COLUMN_ID = 'gf:group';
export const SELECTION_COLUMN_ID = 'gf:select';

/* ------------------------------------------------------------------ */
/* Rows                                                                */
/* ------------------------------------------------------------------ */

export interface RowNode<TData = any> {
  /** Stable id: from `getRowId`, else the row's index in `rowData`. */
  readonly id: RowId;
  /** What the row is: one of your rows (`'data'`), a group row, a detail row or the total row. */
  readonly kind: RowKind;
  /** The row's data. Undefined for group rows; the master row's data for detail rows. */
  data: TData | undefined;
  /** Index in `rowData`; -1 for every row that is not in it. */
  readonly sourceIndex: number;
  /** Depth in the group tree, 0 at the top. */
  level: number;
  /** The group this row is in, or null at the top level. */
  parent: RowNode<TData> | null;
  /** Group rows: the group's key as text ('' for blank values). */
  key?: string;
  /** Group rows: the raw value the group was made from. */
  keyValue?: unknown;
  /** Group rows: the column the group was made from. */
  groupColId?: string;
  /** Group rows: direct children (groups or data rows). */
  children?: RowNode<TData>[];
  /** Group rows: every data row under this group. The total row: every row that passes the filters. */
  leafChildren?: RowNode<TData>[];
  /** Group rows and the total row: aggregated values by column id. */
  aggData?: Record<string, unknown>;
  /** Rows that stay in place while the others scroll: the edge they are kept at. */
  pinned?: 'top' | 'bottom';
  /** Detail rows: the master row this detail belongs to. */
  master?: RowNode<TData>;
}

/* ------------------------------------------------------------------ */
/* Columns                                                             */
/* ------------------------------------------------------------------ */

export interface BaseParams<TData = any> {
  /** The grid's API. */
  api: GridApi<TData>;
  /** The `context` given to the grid. */
  context: any;
}

export interface CellParams<TData = any, TValue = any> extends BaseParams<TData> {
  /** The cell's value. */
  value: TValue;
  /** The row's data. Undefined for group rows and the total row. */
  data: TData | undefined;
  /** The row. */
  node: RowNode<TData>;
  /** The column. */
  column: Column<TData>;
  /** The column's definition, with `defaultColDef` and `columnTypes` merged in. */
  colDef: ColDef<TData, TValue>;
  /** Index among the rows currently displayed; -1 when the row is not displayed. */
  rowIndex: number;
}

export interface ValueGetterParams<TData = any> extends BaseParams<TData> {
  /** The row's data. Undefined for group rows and the total row. */
  data: TData | undefined;
  /** The row. */
  node: RowNode<TData>;
  /** The column. */
  column: Column<TData>;
  /** The column's definition, with `defaultColDef` and `columnTypes` merged in. */
  colDef: ColDef<TData>;
  /** Reads another column's value for the same row. */
  getValue: (colId: string) => unknown;
}

export interface ValueFormatterParams<TData = any, TValue = any> extends BaseParams<TData> {
  /** The value to turn into text. */
  value: TValue;
  /** The row's data. Undefined for group rows and the total row. */
  data: TData | undefined;
  /** The row. */
  node: RowNode<TData>;
  /** The column. */
  column: Column<TData>;
  /** The column's definition, with `defaultColDef` and `columnTypes` merged in. */
  colDef: ColDef<TData, TValue>;
}

export interface ValueParserParams<TData = any, TValue = any> extends BaseParams<TData> {
  /** The value before the edit. */
  oldValue: TValue;
  /** What was typed or pasted. */
  newValue: unknown;
  /** The row's data. Undefined for group rows and the total row. */
  data: TData | undefined;
  /** The row. */
  node: RowNode<TData>;
  /** The column. */
  column: Column<TData>;
  /** The column's definition, with `defaultColDef` and `columnTypes` merged in. */
  colDef: ColDef<TData, TValue>;
}

export interface ValueSetterParams<TData = any, TValue = any> extends BaseParams<TData> {
  /** The value before the edit. */
  oldValue: TValue;
  /** The value to write, after `valueParser`. */
  newValue: TValue;
  /** The row's data, to write the value into. */
  data: TData;
  /** The row. */
  node: RowNode<TData>;
  /** The column. */
  column: Column<TData>;
  /** The column's definition, with `defaultColDef` and `columnTypes` merged in. */
  colDef: ColDef<TData, TValue>;
}

export interface AggFuncParams<TData = any> extends BaseParams<TData> {
  /** Values of every data row under the group, or of every row that passes the filters for the total row. */
  values: unknown[];
  /** The column being totalled. */
  column: Column<TData>;
  /** The column's definition, with `defaultColDef` and `columnTypes` merged in. */
  colDef: ColDef<TData>;
  /** The group row, or the total row. */
  node: RowNode<TData>;
}

/** Works out a group's value from the values of the rows under it. */
export type AggFunc<TData = any> = (params: AggFuncParams<TData>) => unknown;

/** Orders two values for sorting: negative when `a` comes first, positive when `b` does, 0 when they tie. */
export type Comparator<TData = any, TValue = any> = (
  a: TValue,
  b: TValue,
  nodeA: RowNode<TData>,
  nodeB: RowNode<TData>,
  isDescending: boolean
) => number;

export interface CustomFilter<TData = any> {
  /** Returns true when the row passes. `model` is whatever was set for the column. */
  doesFilterPass: (params: {
    value: unknown;
    model: unknown;
    data: TData | undefined;
    node: RowNode<TData>;
  }) => boolean;
}

export interface FilterParams {
  /** Text filter: match case. Default false. */
  caseSensitive?: boolean;
  /** Text and number filters: wait this long after typing before filtering. Default 250. */
  debounceMs?: number;
  /** Set filter: the values to list, in place of the values found in the rows. */
  values?: unknown[];
  /** Set filter: sort the listed values. Default true. */
  sortValues?: boolean;
  /** Reads the value to filter on, in place of the cell value. */
  filterValueGetter?: (params: ValueGetterParams) => unknown;
}

export interface ColDef<TData = any, TValue = any> {
  /* identity */
  /** Unique id. Defaults to `field`. */
  colId?: string;
  /** Property of the row data to show. Dots reach into nested objects: `address.city`. */
  field?: string;
  /** Text of the header. Defaults to the field name in words: `jobTitle` becomes "Job Title". */
  headerName?: string;
  /** Tooltip of the header. */
  headerTooltip?: string;
  /** Class added to the header cell. */
  headerClass?: string;
  /** Names of entries in `columnTypes` to merge in, before this definition. */
  type?: string | string[];
  /** The kind of value the column holds. Sets the alignment, and the filter and editor used by default. */
  cellDataType?: CellDataType;

  /* size and position */
  /** Width in pixels. Default 160. */
  width?: number;
  /** Smallest width the column can be given. Default 48. */
  minWidth?: number;
  /** Largest width the column can be given. */
  maxWidth?: number;
  /** Share of the free width this column takes. */
  flex?: number;
  /** Starts hidden. The user can show it again from the column chooser. */
  hide?: boolean;
  /** Keeps the column at an edge while the others scroll. `true` means 'left'. */
  pinned?: 'left' | 'right' | boolean | null;
  /** Lets the user drag the edge of the header to resize the column. Default true. */
  resizable?: boolean;
  /** Stops the user dragging this column to another position. */
  suppressMovable?: boolean;
  /** Hides the menu button in the header. */
  suppressHeaderMenuButton?: boolean;
  /** Keeps cell focus and range selection out of this column. */
  suppressNavigable?: boolean;

  /* sorting */
  /** Lets the user sort by this column. Default true. */
  sortable?: boolean;
  /** Sorts by this column to begin with. */
  sort?: SortDirection | null;
  /** Place of this column among several sorted to begin with, lowest first. */
  sortIndex?: number;
  /** Puts two values in order, in place of the built-in order: negative when `a` comes first. */
  comparator?: Comparator<TData, TValue>;

  /* filtering */
  /** The filter. `true` picks one from `cellDataType`; or name one, or give an object with `doesFilterPass`. */
  filter?: boolean | BuiltInFilter | CustomFilter<TData>;
  /** Settings of the filter. */
  filterParams?: FilterParams;
  /** Shows a filter box under the header. */
  floatingFilter?: boolean;
  /** Text this column contributes to the quick filter. */
  getQuickFilterText?: (params: CellParams<TData, TValue>) => string;

  /* values */
  /** Computes the value, in place of reading `field`. */
  valueGetter?: (params: ValueGetterParams<TData>) => TValue;
  /** Turns the value into the text the cell shows. */
  valueFormatter?: (params: ValueFormatterParams<TData, TValue>) => string;
  /** Turns what was typed or pasted into a value. */
  valueParser?: (params: ValueParserParams<TData, TValue>) => TValue;
  /** Writes an edited value. Return true when the data changed. */
  valueSetter?: (params: ValueSetterParams<TData, TValue>) => boolean;

  /* editing */
  /** Lets the user edit the cells. A function decides cell by cell. */
  editable?: boolean | ((params: CellParams<TData, TValue>) => boolean);
  /** A built-in editor name, or a component of the UI layer in use. */
  cellEditor?: unknown;
  /** Passed to the editor. The 'select' editor reads its choices from `values`. */
  cellEditorParams?: any;

  /* drawing */
  /** A component of the UI layer in use. */
  cellRenderer?: unknown;
  /** Anything. The renderer finds it at `colDef.cellRendererParams`. */
  cellRendererParams?: any;
  /** Side the cell's content sits on. Default: right for numbers, centre for booleans, left for the rest. */
  align?: 'left' | 'center' | 'right';
  /** Classes added to the cells. */
  cellClass?: string | string[] | ((params: CellParams<TData, TValue>) => string | string[] | undefined);
  /** Classes by name, each added to a cell while its rule returns true. */
  cellClassRules?: Record<string, (params: CellParams<TData, TValue>) => boolean>;
  /** Inline styles of the cells. */
  cellStyle?:
    | Record<string, string | number>
    | ((params: CellParams<TData, TValue>) => Record<string, string | number> | undefined);
  /** Property of the row data to show as the cell's tooltip. */
  tooltipField?: string;
  /** Computes the cell's tooltip. */
  tooltipValueGetter?: (params: CellParams<TData, TValue>) => string | undefined;
  /** Number of columns this cell covers. */
  colSpan?: (params: CellParams<TData, TValue>) => number;

  /* grouping and totals */
  /** Groups rows by this column. */
  rowGroup?: boolean;
  /** Place of this column among several the rows are grouped by, lowest first. */
  rowGroupIndex?: number;
  /** Lets the user group by this column from the column menu. Default true. */
  enableRowGroup?: boolean;
  /** How a group row and the total row sum up this column: a built-in name, or a function. */
  aggFunc?: AggFuncName | AggFunc<TData> | null;

  /* master/detail */
  /** Master/detail: shows the expand button in this column. Defaults to the first column. */
  showDetailToggle?: boolean;
}

/** A header that sits over several columns. */
export interface ColGroupDef<TData = any> {
  /** Unique id. Defaults to one made from the group's place among the columns. */
  groupId?: string;
  /** Text of the group's header. */
  headerName?: string;
  /** Class added to the group's header cell. */
  headerClass?: string;
  /** The columns under this header, or more groups for another level of headers. */
  children: (ColDef<TData> | ColGroupDef<TData>)[];
}

/** A group header a column sits under. */
export interface ColumnGroup {
  groupId: string;
  headerName: string;
  headerClass?: string;
}

/** A column as displayed: its definition merged with defaults, plus its current layout. */
export interface Column<TData = any> {
  /** The id of the column: `colId` from its definition, else its `field`. */
  readonly colId: string;
  /** The definition after `defaultColDef` and `columnTypes` are merged in. */
  readonly def: ColDef<TData>;
  /** Text of the header. */
  readonly headerName: string;
  /** Current width in pixels. */
  readonly width: number;
  /** Smallest width the column can take. */
  readonly minWidth: number;
  /** Largest width the column can take. */
  readonly maxWidth: number;
  /** Its share of the free width, or null when its width is fixed. */
  readonly flex: number | null;
  /** The side it is pinned to, or null. */
  readonly pinned: PinnedSide;
  /** Offset from the start of the column's section (left, centre or right). */
  readonly left: number;
  /** Index among all displayed columns. */
  readonly index: number;
  /** Group headers above this column, outermost first. */
  readonly groups: readonly ColumnGroup[];
  /** True for the column the grid adds to show row groups. */
  readonly isAutoGroup: boolean;
  /** True for the checkbox column the grid adds for row selection. */
  readonly isSelection: boolean;
}

export interface ColumnState {
  /** The column this entry is about. */
  colId: string;
  /** Width in pixels. */
  width: number;
  /** Share of the free width, or null for a fixed width. */
  flex: number | null;
  /** True when the column is hidden. */
  hide: boolean;
  /** The side it is pinned to, or null. */
  pinned: PinnedSide;
}

export interface DisplayedColumns<TData = any> {
  all: Column<TData>[];
  left: Column<TData>[];
  center: Column<TData>[];
  right: Column<TData>[];
  leftWidth: number;
  centerWidth: number;
  rightWidth: number;
  totalWidth: number;
  byId: Map<string, Column<TData>>;
}

export interface HeaderGroupCell {
  key: string;
  /** Null for the empty cell above a column that has no group at this level. */
  group: ColumnGroup | null;
  colIds: string[];
  left: number;
  width: number;
}

export interface HeaderGroupRows {
  /** Number of group header rows. */
  depth: number;
  /** For each depth, the cells of each section. */
  left: HeaderGroupCell[][];
  center: HeaderGroupCell[][];
  right: HeaderGroupCell[][];
}

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

export interface SortItem {
  /** The column to sort by. */
  colId: string;
  /** The direction. */
  sort: SortDirection;
}

export interface CellPosition {
  /** Index among the rows currently displayed. */
  rowIndex: number;
  /** Id of the column. */
  colId: string;
}

/** A rectangle of cells. `start` is where the selection began; `end` is where it reaches now. */
export interface CellRange {
  /** Row index where the selection began. */
  startRow: number;
  /** Row index it reaches now. */
  endRow: number;
  /** Column where the selection began. */
  startColId: string;
  /** Column it reaches now. */
  endColId: string;
}

export interface EditingCell {
  /** Id of the row being edited. */
  rowId: RowId;
  /** Id of the column being edited. */
  colId: string;
  /** The key that started the edit, when typing started it. */
  initialKey: string | null;
}

export interface RangeSummary {
  /** Cells in the selection. */
  cellCount: number;
  /** How many of them hold a number. */
  numberCount: number;
  /** Sum of the numbers. */
  sum: number;
  /** Their average, or null when there are no numbers. */
  avg: number | null;
  /** The smallest number, or null when there are none. */
  min: number | null;
  /** The largest number, or null when there are none. */
  max: number | null;
}

export interface RowSelectionOptions {
  /** One row at a time, or any number of rows. */
  mode: 'single' | 'multiple';
  /** Adds a checkbox column. Default true for 'multiple'. */
  checkboxes?: boolean;
  /** Adds a select-all checkbox to the header. Default true for 'multiple'. */
  headerCheckbox?: boolean;
  /** Select-all covers: every row, the filtered rows, or the current page. Default 'filtered'. */
  selectAll?: 'all' | 'filtered' | 'page';
  /** Clicking a row selects it. Default: true without checkboxes, false with them. */
  enableClickSelection?: boolean;
}

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

/** What changed a value: an editor, a paste, a fill, Delete, the API, or undo and redo. */
export type ChangeSource = 'edit' | 'paste' | 'fill' | 'clear' | 'api' | 'undo' | 'redo';

export interface CellValueChangedEvent<TData = any, TValue = any> extends CellParams<TData, TValue> {
  /** The value before the change. */
  oldValue: TValue;
  /** The value after it. */
  newValue: TValue;
  /** What made the change. */
  source: ChangeSource;
}

export interface CellEditRequestEvent<TData = any, TValue = any> extends CellValueChangedEvent<TData, TValue> {}

export interface CellClickedEvent<TData = any, TValue = any> extends CellParams<TData, TValue> {
  /** The browser's mouse event. */
  event: unknown;
}

export interface RowClickedEvent<TData = any> extends BaseParams<TData> {
  /** The row. */
  node: RowNode<TData>;
  /** The row's data. Undefined for group rows and the total row. */
  data: TData | undefined;
  /** Index among the rows currently displayed. */
  rowIndex: number;
  /** The browser's mouse event. */
  event: unknown;
}

export interface GridReadyEvent<TData = any> extends BaseParams<TData> {}

export interface SortChangedEvent<TData = any> extends BaseParams<TData> {
  /** The sort after the change. */
  sortModel: SortItem[];
}

export interface FilterChangedEvent<TData = any> extends BaseParams<TData> {
  /** Every column filter after the change. */
  filterModel: FilterModel;
  /** The quick filter's text. */
  quickFilterText: string;
}

export interface SelectionChangedEvent<TData = any> extends BaseParams<TData> {
  /** Ids of every selected row. */
  selectedIds: RowId[];
}

export interface ColumnEvent<TData = any> extends BaseParams<TData> {
  /** The column that changed, or null when several did. */
  colId: string | null;
  /** The state of every column after the change. */
  columnState: ColumnState[];
}

export interface ColumnResizedEvent<TData = any> extends ColumnEvent<TData> {
  /** False while the user is still dragging. */
  finished: boolean;
}

export interface PaginationChangedEvent<TData = any> extends BaseParams<TData> {
  /** The current page, counted from 0. */
  page: number;
  /** Rows on a page. */
  pageSize: number;
  /** Number of pages. */
  pageCount: number;
}

export interface RowGroupOpenedEvent<TData = any> extends BaseParams<TData> {
  /** The group row. */
  node: RowNode<TData>;
  /** True when it was opened, false when it was closed. */
  expanded: boolean;
}

export interface CellFocusedEvent<TData = any> extends BaseParams<TData> {
  /** Row index of the focused cell, or null when no cell has focus. */
  rowIndex: number | null;
  /** Column of the focused cell, or null when no cell has focus. */
  colId: string | null;
}

export interface RangeSelectionChangedEvent<TData = any> extends BaseParams<TData> {
  /** The selected ranges of cells. */
  ranges: CellRange[];
}

export interface CellEditingEvent<TData = any, TValue = any> extends CellParams<TData, TValue> {}

/* ------------------------------------------------------------------ */
/* Options                                                             */
/* ------------------------------------------------------------------ */

export interface RowClassParams<TData = any> extends BaseParams<TData> {
  /** The row. */
  node: RowNode<TData>;
  /** The row's data. Undefined for group rows and the total row. */
  data: TData | undefined;
  /** Index among the rows currently displayed. */
  rowIndex: number;
}

export interface GridOptions<TData = any> {
  /* data and columns */
  /** The columns, or groups of columns under a shared header. */
  columnDefs: (ColDef<TData> | ColGroupDef<TData>)[];
  /** The rows, one object each. */
  rowData?: TData[] | null;
  /** Merged into every column definition. */
  defaultColDef?: ColDef<TData>;
  /** Named partial definitions, used through `ColDef.type`. */
  columnTypes?: Record<string, ColDef<TData>>;
  /** Gives each row a stable id. Without it, rows are identified by their index. */
  getRowId?: (params: { data: TData; index: number }) => string | number;
  /** Anything; passed back in every callback. */
  context?: any;
  /** Replaces the text the grid shows, key by key. */
  localeText?: Partial<LocaleText>;

  /* sizes */
  /** Height of a row in pixels. Default 36. */
  rowHeight?: number;
  /** Height of the row of headers. Default 40. */
  headerHeight?: number;
  /** Height of each row of group headers. Defaults to `headerHeight`. */
  groupHeaderHeight?: number;
  /** Height of the row of filter boxes under the headers. Defaults to `headerHeight`. */
  floatingFilterHeight?: number;
  /**
   * Height of one row. Return undefined to use `rowHeight`, or `detailRowHeight` for a detail
   * row (`node.kind === 'detail'`, with the master row's data).
   */
  getRowHeight?: (params: { node: RowNode<TData>; data: TData | undefined }) => number | undefined;

  /* selection */
  /** Lets the user select rows: one at a time, several, or an object with more settings. */
  rowSelection?: 'single' | 'multiple' | RowSelectionOptions | null;
  /** Decides which rows can be selected. */
  isRowSelectable?: (node: RowNode<TData>) => boolean;
  /** Lets the user select ranges of cells, copy them and paste into them. */
  cellSelection?: boolean;
  /**
   * Adds a handle to the corner of the selected range. Dragging it copies the range's values over the
   * cells it passes, and carries on a series of two or more numbers or dates in even steps; hold Ctrl to
   * copy them instead. Ctrl+D and Ctrl+R fill the range down and to the right, and with Shift up and to
   * the left. Needs `cellSelection`.
   */
  fillHandle?: boolean;
  /** Opens a menu on a right-click on a cell: cut, copy, paste and CSV export. */
  contextMenu?: boolean;

  /* pinned rows and totals */
  /** Rows kept in place under the header. They are not sorted, filtered, selected, edited or exported. */
  pinnedTopRows?: TData[] | null;
  /** Rows kept in place at the bottom, treated as `pinnedTopRows` are. */
  pinnedBottomRows?: TData[] | null;
  /**
   * Adds a row at the bottom that stays in place and shows the total of each column with an `aggFunc`,
   * over every row that passes the filters.
   */
  totalRow?: boolean;

  /* sorting */
  /** Order a header click cycles through. Default ['asc', 'desc', null]. */
  sortingOrder?: (SortDirection | null)[];
  /** Sorts by one column at a time, even with Shift held. */
  suppressMultiSort?: boolean;

  /* filtering */
  /** Keeps the rows that hold every word of this text, in any column. */
  quickFilterText?: string;
  /** Returns true while a filter of your own is on. */
  isExternalFilterPresent?: () => boolean;
  /** A filter of your own: returns true for the rows to keep. */
  doesExternalFilterPass?: (node: RowNode<TData>) => boolean;

  /* grouping */
  /** How many group levels open by default: 0 none, -1 all. */
  groupDefaultExpanded?: number;
  /** Merged into the column that shows the groups. */
  autoGroupColumnDef?: ColDef<TData>;
  /** Keeps a column visible while rows are grouped by it. Default false. */
  showGroupedColumns?: boolean;
  /** Shows the bar listing the columns rows are grouped by. */
  showGroupBar?: boolean;

  /* master/detail */
  /** Gives rows a detail row that opens under them. */
  masterDetail?: boolean;
  /** Decides which rows have a detail row. Default: every row. */
  isRowMaster?: (data: TData) => boolean;
  /** Height of a detail row. Default 300. */
  detailRowHeight?: number;

  /* pagination */
  /** Splits the rows into pages. */
  pagination?: boolean;
  /** Rows on a page. Default 100. */
  pageSize?: number;
  /** Page sizes the user can pick from. Default [25, 50, 100, 250]. */
  pageSizeOptions?: number[];

  /* editing */
  /** Opens the editor on a single click. Default: a double click, Enter, F2 or typing. */
  singleClickEdit?: boolean;
  /**
   * Tab moves from cell to cell, as in a spreadsheet. Default true. Set false to have Tab leave
   * the cells, as it leaves any other control; Tab still moves on from a cell being edited.
   */
  tabToNextCell?: boolean;
  /** Commits the edit when focus leaves the cell. Default true. */
  stopEditingWhenCellsLoseFocus?: boolean;
  /** Leaves the data untouched on edit and fires `onCellEditRequest` instead. */
  readOnlyEdit?: boolean;
  /** Number of edits kept for undo. Default 50; 0 turns undo off. */
  undoRedoLimit?: number;

  /* styling rows */
  /** Classes added to a row. */
  getRowClass?: (params: RowClassParams<TData>) => string | string[] | undefined;
  /** Classes by name, each added to a row while its rule returns true. */
  rowClassRules?: Record<string, (params: RowClassParams<TData>) => boolean>;
  /** Inline styles of a row. */
  getRowStyle?: (params: RowClassParams<TData>) => Record<string, string | number> | undefined;

  /* clipboard */
  /** Changes a value on its way to the clipboard. */
  processCellForClipboard?: (params: CellParams<TData>) => unknown;
  /** Changes a pasted value before it is parsed. */
  processCellFromClipboard?: (params: CellParams<TData>) => unknown;

  /* loading */
  /** Shows the loading message over the grid. */
  loading?: boolean;

  /* events */
  /** Fired once, when the grid is on the page and its API can be used. */
  onGridReady?: (event: GridReadyEvent<TData>) => void;
  /** The sort changed. */
  onSortChanged?: (event: SortChangedEvent<TData>) => void;
  /** A column filter or the quick filter changed. */
  onFilterChanged?: (event: FilterChangedEvent<TData>) => void;
  /** The selected rows changed. */
  onSelectionChanged?: (event: SelectionChangedEvent<TData>) => void;
  /** A cell's value changed. `source` says how: an edit, a paste, a fill, a clear, undo, redo or the API. */
  onCellValueChanged?: (event: CellValueChangedEvent<TData>) => void;
  /** With `readOnlyEdit`: the user asked for a change, and it is yours to apply. */
  onCellEditRequest?: (event: CellEditRequestEvent<TData>) => void;
  /** An editor opened. */
  onCellEditingStarted?: (event: CellEditingEvent<TData>) => void;
  /** An editor closed, with or without a change. */
  onCellEditingStopped?: (event: CellEditingEvent<TData>) => void;
  /** A cell was clicked. */
  onCellClicked?: (event: CellClickedEvent<TData>) => void;
  /** A cell was double-clicked. */
  onCellDoubleClicked?: (event: CellClickedEvent<TData>) => void;
  /** A row was clicked. */
  onRowClicked?: (event: RowClickedEvent<TData>) => void;
  /** A row was double-clicked. */
  onRowDoubleClicked?: (event: RowClickedEvent<TData>) => void;
  /** A column's width changed. `finished` is false while the user is still dragging. */
  onColumnResized?: (event: ColumnResizedEvent<TData>) => void;
  /** A column moved, or the columns were reset. */
  onColumnMoved?: (event: ColumnEvent<TData>) => void;
  /** A column was pinned or unpinned. */
  onColumnPinned?: (event: ColumnEvent<TData>) => void;
  /** A column was hidden or shown. */
  onColumnVisible?: (event: ColumnEvent<TData>) => void;
  /** The columns rows are grouped by changed. */
  onColumnRowGroupChanged?: (event: BaseParams<TData> & { rowGroupColumns: string[] }) => void;
  /** The page, the page size or the number of pages changed. */
  onPaginationChanged?: (event: PaginationChangedEvent<TData>) => void;
  /** A group was opened or closed. */
  onRowGroupOpened?: (event: RowGroupOpenedEvent<TData>) => void;
  /** Focus moved to another cell, or left the cells: then both values are null. */
  onCellFocused?: (event: CellFocusedEvent<TData>) => void;
  /** The selected ranges of cells changed. */
  onRangeSelectionChanged?: (event: RangeSelectionChangedEvent<TData>) => void;
}

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */

export interface CsvExportParams {
  /** Name of the downloaded file. Default `export.csv`. */
  fileName?: string;
  /** Column ids to export. Default: the displayed columns. */
  columnKeys?: string[];
  /** Export only the selected rows. */
  onlySelected?: boolean;
  /** Skip the header line. */
  skipHeader?: boolean;
  /** Leave group rows out. Default false. */
  skipGroups?: boolean;
  /** Character between values. Default a comma. */
  separator?: string;
  /** Export formatted text in place of raw values. Default true. */
  useFormatter?: boolean;
}

export interface RowTransaction<TData = any> {
  /** Rows to add. */
  add?: TData[];
  /** Position to add at. Default: the end. */
  addIndex?: number;
  /** Rows to replace. Each takes the place of the row with the same id, so this needs `getRowId`. */
  update?: TData[];
  /** Rows to take away: found by id when there is a `getRowId`, else they must be the objects that were passed in. */
  remove?: TData[];
}

/** The keys that move the focused cell. */
export type NavigationKey =
  | 'ArrowUp'
  | 'ArrowDown'
  | 'ArrowLeft'
  | 'ArrowRight'
  | 'Home'
  | 'End'
  | 'PageUp'
  | 'PageDown'
  | 'Tab';

export interface NavigateOptions {
  /** Extend the cell range in place of moving it (Shift). */
  extend?: boolean;
  /** Jump to the edge (Ctrl/Cmd). */
  toEdge?: boolean;
  /** Tab backwards (Shift+Tab). */
  backwards?: boolean;
  /** Rows in one page, for PageUp/PageDown. */
  pageRows?: number;
}

export interface GridApi<TData = any> {
  /* options */
  /** The current value of an option. */
  getOption<K extends keyof GridOptions<TData>>(key: K): GridOptions<TData>[K];
  /** The text in use: the built-in text with `localeText` laid over it. */
  getLocaleText(): LocaleText;

  /* columns */
  /** A column by its id, shown or hidden. Null when there is none. */
  getColumn(colId: string): Column<TData> | null;
  /** Every column, shown or hidden. */
  getColumns(): Column<TData>[];
  /** The columns on screen in their order, split into the left, centre and right sections. */
  getDisplayedColumns(): DisplayedColumns<TData>;
  /** Width, visibility and pinning of every column, in order. Save it, and give it back to `applyColumnState`. */
  getColumnState(): ColumnState[];
  /** Applies saved column state. Properties left out stay as they are; `applyOrder` restores the order too. */
  applyColumnState(state: Partial<ColumnState>[], options?: { applyOrder?: boolean }): void;
  /** Puts every column back to what its definition says. */
  resetColumnState(): void;
  /** Sets a column's width in pixels. Pass `finished` as false while a drag is still under way. */
  setColumnWidth(colId: string, width: number, finished?: boolean): void;
  /** Pins a column to 'left' or 'right'. Null unpins it. */
  setColumnPinned(colId: string, pinned: PinnedSide): void;
  /** Shows or hides a column. */
  setColumnVisible(colId: string, visible: boolean): void;
  /** Moves a column to just before or just after another. */
  moveColumn(colId: string, targetColId: string, position: 'before' | 'after'): void;
  /** Sizes a column to fit its content. */
  autoSizeColumn(colId: string): void;
  /** Sizes every resizable column to fit its content. */
  autoSizeAllColumns(): void;

  /* sort */
  /** The columns sorted by, the first one first. */
  getSortModel(): SortItem[];
  /** Replaces the sort. An empty list clears it. */
  setSortModel(model: SortItem[]): void;
  /** Moves a column to its next sort state, as a click on its header does. `multi` keeps the other sorts, as Shift does. */
  toggleSort(colId: string, multi?: boolean): void;

  /* filter */
  /** Every column filter, by column id. */
  getFilterModel(): FilterModel;
  /** Replaces every column filter. Null clears them. */
  setFilterModel(model: FilterModel | null): void;
  /** One column's filter. Null when it has none. */
  getColumnFilter(colId: string): ColumnFilterModel | null;
  /** Sets one column's filter. Null clears it. */
  setColumnFilter(colId: string, model: ColumnFilterModel | null): void;
  /** True while a column filter, the quick filter or an external filter is on. */
  isAnyFilterPresent(): boolean;
  /** The quick filter text. */
  getQuickFilter(): string;
  /** Sets the quick filter text. */
  setQuickFilter(text: string): void;
  /** The distinct values of a column, as its value-list filter lists them. */
  getSetFilterValues(colId: string): SetFilterValue[];
  /** Call when the result of `doesExternalFilterPass` may have changed. */
  onExternalFilterChanged(): void;

  /* rows */
  /** A row by its id. Null when there is none. */
  getRowNode(id: RowId | number): RowNode<TData> | null;
  /** Number of rows displayed: data, group and detail rows, on the current page. */
  getDisplayedRowCount(): number;
  /** The displayed row at an index. Null when there is none. */
  getDisplayedRowAt(index: number): RowNode<TData> | null;
  /** Index of a row among the displayed rows; -1 when it is not displayed. */
  getRowIndex(id: RowId): number;
  /** The rows kept in place at an edge. At the bottom, the total row comes last. */
  getPinnedRows(side: 'top' | 'bottom'): RowNode<TData>[];
  /** Calls back for every data row, in the order of `rowData`. */
  forEachNode(callback: (node: RowNode<TData>, index: number) => void): void;
  /** Calls back for every data row that passes the filters. */
  forEachNodeAfterFilter(callback: (node: RowNode<TData>, index: number) => void): void;
  /** Calls back for every data row that passes the filters, in sorted order. */
  forEachNodeAfterFilterAndSort(callback: (node: RowNode<TData>, index: number) => void): void;
  /** The value of a cell. */
  getValue(colId: string, node: RowNode<TData>): unknown;
  /** The value of a cell as the text the grid shows. */
  getFormattedValue(colId: string, node: RowNode<TData>): string;
  /** Adds, updates and removes rows in one step. Updating rows needs `getRowId`, which says which row is which. */
  applyTransaction(transaction: RowTransaction<TData>): void;
  /** Re-reads cell values, and re-runs aggregation. */
  refreshCells(): void;
  /** Re-runs filtering, sorting and grouping. */
  refreshRowModel(): void;
  /** Asks `getRowHeight` again for every row. */
  resetRowHeights(): void;

  /* row selection */
  /** Ids of the selected rows. */
  getSelectedIds(): RowId[];
  /** The selected rows. */
  getSelectedNodes(): RowNode<TData>[];
  /** The data of the selected rows. */
  getSelectedRows(): TData[];
  /** Whether a row is selected. */
  isRowSelected(id: RowId): boolean;
  /** Selects or deselects a row; for a group row, every row under it. `clearOthers` deselects the rest first. */
  setRowSelected(id: RowId, selected: boolean, clearOthers?: boolean): void;
  /** Replaces the selection. With single selection, only the first row that can be selected is kept. */
  setSelectedIds(ids: Iterable<RowId | number>): void;
  /** Selects every row in a scope. Default: the `selectAll` setting of `rowSelection`. */
  selectAll(scope?: 'all' | 'filtered' | 'page'): void;
  /** Deselects every row. */
  deselectAll(): void;

  /* groups and details */
  /** Ids of the columns rows are grouped by, the outermost first. */
  getRowGroupColumns(): string[];
  /** Groups rows by these columns. An empty list ungroups them. */
  setRowGroupColumns(colIds: string[]): void;
  /** Groups by one more column, inside the others. */
  addRowGroupColumn(colId: string): void;
  /** Stops grouping by a column. */
  removeRowGroupColumn(colId: string): void;
  /** Whether a group row is open. */
  isGroupExpanded(node: RowNode<TData>): boolean;
  /** Opens or closes a group row. */
  setGroupExpanded(node: RowNode<TData>, expanded: boolean): void;
  /** Opens every group. */
  expandAll(): void;
  /** Closes every group. */
  collapseAll(): void;
  /** Whether the detail of a row is open. */
  isDetailExpanded(id: RowId): boolean;
  /** Opens or closes the detail of a row. */
  setDetailExpanded(id: RowId, expanded: boolean): void;

  /* pagination */
  /** The current page, counted from 0. */
  getPage(): number;
  /** Rows on a page. */
  getPageSize(): number;
  /** Number of pages; 1 without pagination. */
  getPageCount(): number;
  /** Number of rows across every page. */
  getPaginationRowCount(): number;
  /** Goes to a page, counted from 0. */
  setPage(page: number): void;
  /** Changes how many rows a page holds. */
  setPageSize(pageSize: number): void;

  /* focus, ranges, clipboard */
  /** The cell that has focus. Null when none has. */
  getFocusedCell(): CellPosition | null;
  /** Moves focus to a cell. */
  setFocusedCell(rowIndex: number, colId: string): void;
  /** Takes focus away from the cells. */
  clearFocusedCell(): void;
  /** Moves focus as a key would. Returns false when there was nowhere to go. */
  navigate(key: NavigationKey, options?: NavigateOptions): boolean;
  /** The selected ranges of cells. */
  getCellRanges(): CellRange[];
  /** Replaces the selected ranges of cells. */
  setCellRanges(ranges: CellRange[]): void;
  /** Deselects every range of cells. */
  clearCellRanges(): void;
  /** Count, sum, average, smallest and largest of the selected cells. Null when there is nothing to sum up. */
  getRangeSummary(): RangeSummary | null;
  /** The selected cells as tab-separated text, as copying them gives. */
  getRangesAsText(): string;
  /** Writes tab-separated text into the cells, as pasting it does. */
  pasteText(text: string): void;
  /** Empties the selected cells that can be edited. */
  clearRangeCells(): void;
  /**
   * Copies the selected range out to a cell above, below or beside it, repeating its values. With
   * `series`, numbers and dates in even steps carry on (1, 2, 3…) in place of repeating.
   * Only editable cells are changed. Needs exactly one selected range.
   */
  fillRangeTo(rowIndex: number, colId: string, options?: { series?: boolean }): void;
  /** Copies one edge of each selected range over the rest of it: 'down' copies its top row, 'left' its last column. */
  fillSelection(direction: FillDirection): void;
  /** Copies the top row of each selected range into the rows below it. */
  fillDown(): void;
  /** Scrolls until a displayed row is in view. */
  ensureIndexVisible(rowIndex: number): void;
  /** Scrolls until a column is in view. */
  ensureColumnVisible(colId: string): void;

  /* editing */
  /** Whether a cell can be edited. */
  isCellEditable(node: RowNode<TData>, colId: string): boolean;
  /** The cell being edited. Null when none is. */
  getEditingCell(): EditingCell | null;
  /** Opens the editor of a cell. Returns false when the cell cannot be edited. */
  startEditing(rowIndex: number, colId: string, initialKey?: string | null): boolean;
  /** Closes the editor and writes its value. `cancel` discards the value. */
  stopEditing(cancel?: boolean): void;
  /** Writes a value into a cell. Returns true when the value changed. */
  setCellValue(node: RowNode<TData>, colId: string, newValue: unknown, source?: ChangeSource): boolean;
  /** Takes back the last change. */
  undo(): void;
  /** Makes again the change that was taken back. */
  redo(): void;
  /** Whether there is a change to take back. */
  canUndo(): boolean;
  /** Whether there is a change to make again. */
  canRedo(): boolean;

  /* export */
  /** The rows as CSV text. */
  getDataAsCsv(params?: CsvExportParams): string;
  /** Downloads the rows as a CSV file, named export.csv unless `fileName` says otherwise. */
  exportDataAsCsv(params?: CsvExportParams): void;
}
