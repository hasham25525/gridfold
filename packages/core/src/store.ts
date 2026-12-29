import {
  computeDisplayedColumns,
  computeHeaderGroups,
  DEFAULT_MIN_WIDTH,
  makeColumn,
  reconcileColumnState,
  resolveColumnDefs,
  stateFromDef,
  type ResolvedColumn,
  type ResolvedColumns,
} from './columns';
import {
  compileFilter,
  isFilterActive,
  type ColumnFilterModel,
  type FilterModel,
  type SetFilterValue,
} from './filters';
import { aggFunctions, buildGroupTree, sortGroups, ungroup, type AggColumn, type GroupTree } from './grouping';
import { RowLayout } from './layout';
import { defaultLocaleText, type LocaleText } from './locale';
import { findSeries } from './series';
import { sortNodes, type SortColumn } from './sorting';
import { parseTsv, toCsv, toTsv } from './text';
import type {
  CellParams,
  CellPosition,
  CellRange,
  ChangeSource,
  ColDef,
  Column,
  ColumnState,
  CsvExportParams,
  DisplayedColumns,
  EditingCell,
  FillDirection,
  GridApi,
  GridOptions,
  HeaderGroupRows,
  NavigateOptions,
  NavigationKey,
  PinnedSide,
  RangeSummary,
  RowId,
  RowNode,
  RowSelectionOptions,
  RowTransaction,
  SortDirection,
  SortItem,
  ValueGetterParams,
} from './types';
import {
  clamp,
  defaultComparator,
  defaultFormat,
  getPath,
  isBlank,
  memoLast,
  setPath,
  toKey,
  valuesEqual,
} from './utils';

export const DEFAULT_ROW_HEIGHT = 36;
export const DEFAULT_HEADER_HEIGHT = 40;
export const DEFAULT_DETAIL_ROW_HEIGHT = 300;
export const DEFAULT_PAGE_SIZE = 100;

/** Largest range, in cells, that the status bar totals are worked out for. */
const RANGE_SUMMARY_LIMIT = 2_000_000;
const EVENT_OPTION = /^on[A-Z]/;
const EMPTY_SET: ReadonlySet<string> = new Set();

/** What the grid needs from whatever draws it. */
export interface ViewBridge {
  /** Width that fits the column's header and visible cells, or null when it cannot be measured. */
  measureColumn?: (colId: string) => number | null;
  ensureIndexVisible?: (rowIndex: number) => void;
  ensureColumnVisible?: (colId: string) => void;
}

export interface RangeBounds {
  top: number;
  bottom: number;
  /** Indexes into the displayed columns. */
  left: number;
  right: number;
}

interface NormalizedSelection {
  mode: 'single' | 'multiple';
  checkboxes: boolean;
  headerCheckbox: boolean;
  selectAll: 'all' | 'filtered' | 'page';
  enableClickSelection: boolean;
}

interface CellChange {
  rowId: RowId;
  colId: string;
  oldValue: unknown;
  newValue: unknown;
}

interface GridState {
  columnState: ColumnState[];
  sortModel: SortItem[];
  filterModel: FilterModel;
  quickFilter: string;
  rowGroupCols: string[];
  groupDefault: number;
  groupOverrides: ReadonlyMap<string, boolean>;
  expandedDetails: ReadonlySet<RowId>;
  selectedIds: ReadonlySet<RowId>;
  page: number;
  pageSize: number;
  focusedCell: CellPosition | null;
  ranges: CellRange[];
  editing: EditingCell | null;
  viewportWidth: number;
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/** The rectangle a range covers, or null when one of its columns is no longer displayed. */
export function rangeBounds(range: CellRange, displayed: DisplayedColumns): RangeBounds | null {
  const start = displayed.byId.get(range.startColId);
  const end = displayed.byId.get(range.endColId);
  if (!start || !end) return null;
  return {
    top: Math.min(range.startRow, range.endRow),
    bottom: Math.max(range.startRow, range.endRow),
    left: Math.min(start.index, end.index),
    right: Math.max(start.index, end.index),
  };
}

/**
 * Holds everything a grid knows: options, state, and the rows and columns worked out from them.
 * It draws nothing. A view subscribes, reads what it needs, and calls the methods below.
 */
export class GridStore<TData = any> implements GridApi<TData> {
  private options: GridOptions<TData>;
  private state: GridState;
  private version = 0;
  private readonly listeners = new Set<() => void>();
  private batchDepth = 0;
  private pendingEmit = false;
  private bridge: ViewBridge = {};

  /** Bumped whenever a cell value may have changed. */
  private cellVersion = 0;
  /** Bumped to make filtering and sorting run again. */
  private refreshVersion = 0;
  private heightVersion = 0;
  private renderVersion = 0;

  private rowDataOverride: TData[] | null = null;
  private leaves: RowNode<TData>[] = [];
  private nodeById = new Map<RowId, RowNode<TData>>();
  private readonly detailNodes = new Map<RowId, RowNode<TData>>();
  private quickTextCache = new WeakMap<RowNode<TData>, string>();
  private quickTextColumns: ResolvedColumns<TData> | null = null;
  private wasGrouped = false;

  private lastResolved: ResolvedColumns<TData> | null = null;
  private lastDisplayed: DisplayedColumns<TData> | null = null;

  private selectionAnchor: RowId | null = null;
  private pendingEdit: { set: boolean; value: unknown } = { set: false, value: undefined };
  private undoStack: CellChange[][] = [];
  private redoStack: CellChange[][] = [];
  private changeBatch: CellChange[] | null = null;

  constructor(options: GridOptions<TData>) {
    this.options = options;

    // Read the definitions once without the grid's own columns, to find the initial sort and grouping.
    const plain = resolveColumnDefs<TData>({
      columnDefs: options.columnDefs,
      defaultColDef: options.defaultColDef,
      columnTypes: options.columnTypes,
      autoGroupColumnDef: undefined,
      groupColumn: false,
      selectionColumn: false,
      groupHeaderName: '',
    });

    this.state = {
      columnState: [],
      sortModel: initialSortModel(plain),
      filterModel: {},
      quickFilter: options.quickFilterText ?? '',
      rowGroupCols: initialRowGroupCols(plain),
      groupDefault: options.groupDefaultExpanded ?? 0,
      groupOverrides: new Map(),
      expandedDetails: new Set(),
      selectedIds: new Set(),
      page: 0,
      pageSize: options.pageSize ?? DEFAULT_PAGE_SIZE,
      focusedCell: null,
      ranges: [],
      editing: null,
      viewportWidth: 0,
    };

    const resolved = this.getResolved();
    this.state.columnState = reconcileColumnState([], null, resolved);
    this.lastResolved = resolved;
    this.syncRows();
  }

  /* ================================================================ */
  /* Subscription                                                      */
  /* ================================================================ */

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** A number that changes whenever anything a view shows may have changed. */
  getVersion = (): number => this.version;

  /** Changes when cell contents may have changed, so a view knows to redraw its cells. */
  getCellVersion(): number {
    return this.cellVersion;
  }

  /** Changes when an option that affects drawing was replaced, such as `getRowClass`. */
  getRenderVersion(): number {
    return this.renderVersion;
  }

  /** Runs several changes and tells the subscribers once. */
  batch(fn: () => void): void {
    this.batchDepth++;
    try {
      fn();
    } finally {
      this.batchDepth--;
      if (this.batchDepth === 0 && this.pendingEmit) {
        this.pendingEmit = false;
        this.emit();
      }
    }
  }

  setViewBridge(bridge: ViewBridge): void {
    this.bridge = bridge;
  }

  private commit(patch?: Partial<GridState>): void {
    if (patch) this.state = { ...this.state, ...patch };
    this.version++;
    if (this.batchDepth > 0) {
      this.pendingEmit = true;
      return;
    }
    this.emit();
  }

  private emit(): void {
    for (const listener of Array.from(this.listeners)) listener();
  }

  private fire(name: keyof GridOptions<TData>, payload: object = {}): void {
    const handler = this.options[name] as ((event: unknown) => void) | undefined;
    if (typeof handler === 'function') {
      handler({ api: this, context: this.options.context, ...payload });
    }
  }

  /* ================================================================ */
  /* Options                                                           */
  /* ================================================================ */

  getOptions(): GridOptions<TData> {
    return this.options;
  }

  getOption<K extends keyof GridOptions<TData>>(key: K): GridOptions<TData>[K] {
    return this.options[key];
  }

  private mLocale = memoLast(
    (custom: Partial<LocaleText> | undefined): LocaleText =>
      custom ? { ...defaultLocaleText, ...custom } : defaultLocaleText
  );

  getLocaleText(): LocaleText {
    return this.mLocale(this.options.localeText);
  }

  /** Replaces the options. Only what changed is worked out again. */
  setOptions(next: GridOptions<TData>): void {
    const prev = this.options;
    if (prev === next) return;
    this.options = next;

    let changed = false;
    let functionChanged = false;
    const keys = new Set([...Object.keys(prev), ...Object.keys(next)]) as Set<keyof GridOptions<TData>>;
    for (const key of keys) {
      if (prev[key] === next[key] || EVENT_OPTION.test(key)) continue;
      changed = true;
      if (typeof next[key] === 'function' || typeof prev[key] === 'function') functionChanged = true;
    }
    if (!changed) return;

    this.batch(() => {
      const patch: Partial<GridState> = {};
      if (prev.quickFilterText !== next.quickFilterText) patch.quickFilter = next.quickFilterText ?? '';
      if (prev.pageSize !== next.pageSize && next.pageSize) patch.pageSize = next.pageSize;
      if (prev.groupDefaultExpanded !== next.groupDefaultExpanded) {
        patch.groupDefault = next.groupDefaultExpanded ?? 0;
        patch.groupOverrides = new Map();
      }
      this.state = { ...this.state, ...patch };

      if (
        prev.columnDefs !== next.columnDefs ||
        prev.defaultColDef !== next.defaultColDef ||
        prev.columnTypes !== next.columnTypes ||
        prev.autoGroupColumnDef !== next.autoGroupColumnDef ||
        prev.rowSelection !== next.rowSelection ||
        prev.localeText !== next.localeText
      ) {
        this.reconcileColumns(true);
      }
      if (prev.rowData !== next.rowData) {
        this.rowDataOverride = null;
        this.onRowDataChanged();
      }
      if (functionChanged) this.renderVersion++;
      this.commit();
    });
  }

  /* ================================================================ */
  /* Columns                                                           */
  /* ================================================================ */

  private mSelection = memoLast((option: GridOptions<TData>['rowSelection']): NormalizedSelection | null => {
    if (!option) return null;
    if (typeof option === 'string') {
      return {
        mode: option,
        checkboxes: false,
        headerCheckbox: false,
        selectAll: 'filtered',
        enableClickSelection: true,
      };
    }
    const o: RowSelectionOptions = option;
    const checkboxes = o.checkboxes ?? o.mode === 'multiple';
    return {
      mode: o.mode,
      checkboxes,
      headerCheckbox: o.mode === 'multiple' && (o.headerCheckbox ?? checkboxes),
      selectAll: o.selectAll ?? 'filtered',
      enableClickSelection: o.enableClickSelection ?? !checkboxes,
    };
  });

  /** The row selection settings with every default filled in, or null when selection is off. */
  getSelectionSettings(): NormalizedSelection | null {
    return this.mSelection(this.options.rowSelection);
  }

  private mResolved = memoLast(
    (
      columnDefs: GridOptions<TData>['columnDefs'],
      defaultColDef: GridOptions<TData>['defaultColDef'],
      columnTypes: GridOptions<TData>['columnTypes'],
      autoGroupColumnDef: GridOptions<TData>['autoGroupColumnDef'],
      groupColumn: boolean,
      selectionColumn: boolean,
      groupHeaderName: string
    ): ResolvedColumns<TData> =>
      resolveColumnDefs<TData>({
        columnDefs,
        defaultColDef,
        columnTypes,
        autoGroupColumnDef,
        groupColumn,
        selectionColumn,
        groupHeaderName,
      })
  );

  /** Every column, displayed or not, with its definition merged with the defaults. */
  getResolved(): ResolvedColumns<TData> {
    const o = this.options;
    return this.mResolved(
      o.columnDefs,
      o.defaultColDef,
      o.columnTypes,
      o.autoGroupColumnDef,
      this.state.rowGroupCols.length > 0,
      !!this.getSelectionSettings()?.checkboxes,
      this.getLocaleText().group
    );
  }

  /** Brings the column state in line with the current definitions. Changes state without committing. */
  private reconcileColumns(applyDefinitionChanges: boolean): void {
    const before = this.lastResolved;
    let next = this.getResolved();

    if (applyDefinitionChanges) {
      let sortModel = this.state.sortModel.filter((item) => next.byId.has(item.colId));
      let rowGroupCols = this.state.rowGroupCols.filter((id) => next.byId.has(id));
      for (const column of next.list) {
        const old = before?.byId.get(column.colId)?.def;
        const def = column.def;
        if ((old ? old.sort : undefined) !== def.sort && (old || def.sort)) {
          sortModel = sortModel.filter((item) => item.colId !== column.colId);
          if (def.sort) sortModel.push({ colId: column.colId, sort: def.sort });
        }
        if (!!(old && old.rowGroup) !== !!def.rowGroup) {
          rowGroupCols = rowGroupCols.filter((id) => id !== column.colId);
          if (def.rowGroup) rowGroupCols.push(column.colId);
        }
      }
      const filterModel: FilterModel = {};
      for (const colId of Object.keys(this.state.filterModel)) {
        if (next.byId.has(colId)) filterModel[colId] = this.state.filterModel[colId]!;
      }
      const sameFilters = Object.keys(filterModel).length === Object.keys(this.state.filterModel).length;
      this.state = {
        ...this.state,
        sortModel: sameList(sortModel, this.state.sortModel, sameSortItem) ? this.state.sortModel : sortModel,
        rowGroupCols: sameList(rowGroupCols, this.state.rowGroupCols) ? this.state.rowGroupCols : rowGroupCols,
        filterModel: sameFilters ? this.state.filterModel : filterModel,
      };
      this.clearGroupingIfEnded();
      // Grouping may have added or removed the group column.
      next = this.getResolved();
    }

    this.state = {
      ...this.state,
      columnState: reconcileColumnState(this.state.columnState, before, next),
    };
    this.lastResolved = next;
  }

  private mHasFlex = memoLast((columnState: ColumnState[]): boolean =>
    columnState.some((s) => s.flex !== null && !s.hide)
  );

  private mHidden = memoLast((rowGroupCols: string[], show: boolean): ReadonlySet<string> =>
    show || rowGroupCols.length === 0 ? EMPTY_SET : new Set(rowGroupCols)
  );

  private mDisplayed = memoLast(
    (
      resolved: ResolvedColumns<TData>,
      columnState: ColumnState[],
      viewportWidth: number,
      hidden: ReadonlySet<string>
    ): DisplayedColumns<TData> => {
      const displayed = computeDisplayedColumns(resolved, columnState, viewportWidth, hidden, this.lastDisplayed);
      this.lastDisplayed = displayed;
      return displayed;
    }
  );

  getDisplayedColumns(): DisplayedColumns<TData> {
    const columnState = this.state.columnState;
    return this.mDisplayed(
      this.getResolved(),
      columnState,
      // The viewport width only matters to flex columns.
      this.mHasFlex(columnState) ? this.state.viewportWidth : 0,
      this.mHidden(this.state.rowGroupCols, !!this.options.showGroupedColumns)
    );
  }

  private mHeaderGroups = memoLast((displayed: DisplayedColumns<TData>): HeaderGroupRows =>
    computeHeaderGroups(displayed)
  );

  getHeaderGroups(): HeaderGroupRows {
    return this.mHeaderGroups(this.getDisplayedColumns());
  }

  private mOffscreen = memoLast(
    (_resolved: ResolvedColumns<TData>, _columnState: ColumnState[]) => new Map<string, Column<TData>>()
  );

  /** A `Column` for a resolved column, also when it is not displayed. */
  private columnFor(resolved: ResolvedColumn<TData>): Column<TData> {
    const displayed = this.getDisplayedColumns().byId.get(resolved.colId);
    if (displayed) return displayed;
    const cache = this.mOffscreen(this.getResolved(), this.state.columnState);
    let column = cache.get(resolved.colId);
    if (!column) {
      const state = this.state.columnState.find((s) => s.colId === resolved.colId) ?? stateFromDef(resolved);
      column = makeColumn(resolved, state, state.width, 0, -1);
      cache.set(resolved.colId, column);
    }
    return column;
  }

  getColumn(colId: string): Column<TData> | null {
    const resolved = this.getResolved().byId.get(colId);
    return resolved ? this.columnFor(resolved) : null;
  }

  getColumns(): Column<TData>[] {
    return this.getResolved().list.map((resolved) => this.columnFor(resolved));
  }

  getColumnState(): ColumnState[] {
    return this.state.columnState.map((s) => ({ ...s }));
  }

  /** The live column state. Do not change it. */
  getColumnStateRef(): readonly ColumnState[] {
    return this.state.columnState;
  }

  applyColumnState(state: Partial<ColumnState>[], options: { applyOrder?: boolean } = {}): void {
    const resolved = this.getResolved();
    const incoming = new Map<string, Partial<ColumnState>>();
    for (const item of state) if (item.colId && resolved.byId.has(item.colId)) incoming.set(item.colId, item);

    let next = this.state.columnState.map((current) => {
      const patch = incoming.get(current.colId);
      if (!patch) return current;
      const column = resolved.byId.get(current.colId)!;
      const merged: ColumnState = {
        colId: current.colId,
        // A property that is missing or undefined keeps what the column has; null is a value of its own.
        width: patch.width ?? current.width,
        flex: patch.flex === undefined ? current.flex : patch.flex,
        hide: patch.hide ?? current.hide,
        pinned: patch.pinned === undefined ? current.pinned : patch.pinned,
      };
      merged.width = clamp(
        merged.width,
        column.def.minWidth ?? DEFAULT_MIN_WIDTH,
        column.def.maxWidth ?? Number.MAX_SAFE_INTEGER
      );
      return merged;
    });
    if (options.applyOrder) {
      const order = new Map<string, number>();
      state.forEach((item, i) => item.colId && order.set(item.colId, i));
      const indexed = next.map((s, i) => ({ s, i }));
      indexed.sort((a, b) => {
        const ai = order.get(a.s.colId);
        const bi = order.get(b.s.colId);
        if (ai === undefined && bi === undefined) return a.i - b.i;
        if (ai === undefined) return 1;
        if (bi === undefined) return -1;
        return ai - bi;
      });
      next = indexed.map((x) => x.s);
    }
    this.commit({ columnState: next });
    this.fire('onColumnMoved', { colId: null, columnState: this.getColumnState() });
  }

  resetColumnState(): void {
    const resolved = this.getResolved();
    this.commit({ columnState: reconcileColumnState([], null, resolved) });
    this.fire('onColumnMoved', { colId: null, columnState: this.getColumnState() });
  }

  private patchColumn(colId: string, patch: Partial<ColumnState>): boolean {
    let found = false;
    const columnState = this.state.columnState.map((s) => {
      if (s.colId !== colId) return s;
      found = true;
      return { ...s, ...patch };
    });
    if (found) this.commit({ columnState });
    return found;
  }

  setColumnWidth(colId: string, width: number, finished = true): void {
    const resolved = this.getResolved().byId.get(colId);
    if (!resolved) return;
    const next = Math.round(
      clamp(width, resolved.def.minWidth ?? DEFAULT_MIN_WIDTH, resolved.def.maxWidth ?? Number.MAX_SAFE_INTEGER)
    );
    const current = this.state.columnState.find((s) => s.colId === colId);
    if (!current) return;
    if (current.width !== next || current.flex !== null) {
      // A column sized by hand stops flexing.
      this.patchColumn(colId, { width: next, flex: null });
    }
    this.fire('onColumnResized', { colId, columnState: this.getColumnState(), finished });
  }

  setColumnPinned(colId: string, pinned: PinnedSide): void {
    if (this.patchColumn(colId, { pinned })) {
      this.fire('onColumnPinned', { colId, columnState: this.getColumnState() });
    }
  }

  setColumnVisible(colId: string, visible: boolean): void {
    if (this.patchColumn(colId, { hide: !visible })) {
      this.fire('onColumnVisible', { colId, columnState: this.getColumnState() });
    }
  }

  moveColumn(colId: string, targetColId: string, position: 'before' | 'after'): void {
    if (colId === targetColId) return;
    const state = this.state.columnState;
    const moving = state.find((s) => s.colId === colId);
    const target = state.find((s) => s.colId === targetColId);
    if (!moving || !target) return;
    const rest = state.filter((s) => s.colId !== colId);
    const at = rest.findIndex((s) => s.colId === targetColId) + (position === 'after' ? 1 : 0);
    // Dropping next to a pinned column pins the moved column the same way.
    rest.splice(at, 0, moving.pinned === target.pinned ? moving : { ...moving, pinned: target.pinned });
    this.commit({ columnState: rest });
    this.fire('onColumnMoved', { colId, columnState: this.getColumnState() });
  }

  autoSizeColumn(colId: string): void {
    const width = this.bridge.measureColumn?.(colId);
    if (width != null && width > 0) this.setColumnWidth(colId, width);
  }

  autoSizeAllColumns(): void {
    this.batch(() => {
      for (const column of this.getDisplayedColumns().all) {
        if (column.def.resizable !== false && !column.isSelection) this.autoSizeColumn(column.colId);
      }
    });
  }

  setViewportWidth(width: number): void {
    if (width !== this.state.viewportWidth) this.commit({ viewportWidth: width });
  }

  /* ================================================================ */
  /* Values                                                            */
  /* ================================================================ */

  private getterParams(resolved: ResolvedColumn<TData>, node: RowNode<TData>): ValueGetterParams<TData> {
    return {
      data: node.data,
      node,
      column: this.columnFor(resolved),
      colDef: resolved.def,
      api: this,
      context: this.options.context,
      getValue: (colId: string) => this.getValue(colId, node),
    };
  }

  /** The raw value of a cell. */
  valueOf(resolved: ResolvedColumn<TData>, node: RowNode<TData>): unknown {
    if (node.kind === 'detail' || resolved.isSelection) return undefined;
    if (node.kind === 'total') return node.aggData?.[resolved.colId];
    if (node.kind === 'group') {
      if (resolved.isAutoGroup) return node.keyValue;
      if (node.aggData && resolved.colId in node.aggData) return node.aggData[resolved.colId];
      // A group shows its key in its own column too, when that column is still displayed.
      if (node.groupColId === resolved.colId) return node.keyValue;
      return undefined;
    }
    const def = resolved.def;
    if (def.valueGetter) return def.valueGetter(this.getterParams(resolved, node));
    if (def.field) return getPath(node.data, def.field);
    return undefined;
  }

  /** The text a cell shows. */
  formatValue(resolved: ResolvedColumn<TData>, node: RowNode<TData>, value: unknown): string {
    if (node.kind === 'detail') return '';
    // Most columns have no total, and formatters expect a value.
    if (node.kind === 'total' && value == null) return '';
    let column = resolved;
    if (node.kind === 'group' && resolved.isAutoGroup) {
      // The group column shows the key the way its source column would.
      const source = node.groupColId ? this.getResolved().byId.get(node.groupColId) : undefined;
      if (isBlank(value)) return this.getLocaleText().blanks;
      if (!source) return defaultFormat(value);
      column = source;
    }
    const formatter = column.def.valueFormatter;
    if (formatter) {
      const text = formatter({
        value,
        data: node.data,
        node,
        column: this.columnFor(column),
        colDef: column.def,
        api: this,
        context: this.options.context,
      });
      return text == null ? '' : String(text);
    }
    return defaultFormat(value);
  }

  getValue(colId: string, node: RowNode<TData>): unknown {
    const resolved = this.getResolved().byId.get(colId);
    return resolved ? this.valueOf(resolved, node) : undefined;
  }

  getFormattedValue(colId: string, node: RowNode<TData>): string {
    const resolved = this.getResolved().byId.get(colId);
    return resolved ? this.formatValue(resolved, node, this.valueOf(resolved, node)) : '';
  }

  private cellParams(resolved: ResolvedColumn<TData>, node: RowNode<TData>, value?: unknown): CellParams<TData> {
    return {
      value: arguments.length > 2 ? value : this.valueOf(resolved, node),
      data: node.data,
      node,
      column: this.columnFor(resolved),
      colDef: resolved.def,
      rowIndex: this.getRowIndex(node.id),
      api: this,
      context: this.options.context,
    };
  }

  /** The parameters handed to cell callbacks, for a cell of a row. */
  getCellParams(node: RowNode<TData>, colId: string): CellParams<TData> | null {
    const resolved = this.getResolved().byId.get(colId);
    return resolved ? this.cellParams(resolved, node) : null;
  }

  /* ================================================================ */
  /* Rows                                                              */
  /* ================================================================ */

  private getRowData(): TData[] {
    return this.rowDataOverride ?? this.options.rowData ?? [];
  }

  /** Builds the row nodes from the row data, keeping the node of every row that did not change. */
  private syncRows(): void {
    const data = this.getRowData();
    const getRowId = this.options.getRowId;
    const previous = this.nodeById;
    const next = new Map<RowId, RowNode<TData>>();
    const leaves = new Array<RowNode<TData>>(data.length);

    for (let i = 0; i < data.length; i++) {
      const item = data[i]!;
      let id = getRowId ? String(getRowId({ data: item, index: i })) : String(i);
      if (next.has(id)) id = `${id}#${i}`;
      const old = previous.get(id);
      let node: RowNode<TData>;
      if (old && old.data === item) {
        node = old;
        (node as Mutable<RowNode<TData>>).sourceIndex = i;
      } else {
        node = { id, kind: 'data', data: item, sourceIndex: i, level: 0, parent: null };
      }
      next.set(id, node);
      leaves[i] = node;
    }
    this.nodeById = next;
    this.leaves = leaves;
  }

  private onRowDataChanged(): void {
    this.syncRows();
    this.cellVersion++;
    this.quickTextCache = new WeakMap();

    const patch: Partial<GridState> = {};
    const selected = this.state.selectedIds;
    if (selected.size > 0) {
      const kept = new Set<RowId>();
      for (const id of selected) if (this.nodeById.has(id)) kept.add(id);
      if (kept.size !== selected.size) patch.selectedIds = kept;
    }
    const details = this.state.expandedDetails;
    if (details.size > 0) {
      const kept = new Set<RowId>();
      for (const id of details) if (this.nodeById.has(id)) kept.add(id);
      if (kept.size !== details.size) patch.expandedDetails = kept;
    }
    for (const id of Array.from(this.detailNodes.keys())) {
      if (!this.nodeById.has(id)) this.detailNodes.delete(id);
    }
    if (this.state.editing && !this.nodeById.has(this.state.editing.rowId)) patch.editing = null;

    this.commit(patch);
    if (patch.selectedIds) this.fire('onSelectionChanged', { selectedIds: Array.from(patch.selectedIds) });
  }

  private filterValueGetter(resolved: ResolvedColumn<TData>): (node: RowNode<TData>) => unknown {
    const getter = resolved.def.filterParams?.filterValueGetter;
    if (getter) return (node) => getter(this.getterParams(resolved, node));
    return (node) => this.valueOf(resolved, node);
  }

  private quickTextOf(node: RowNode<TData>, resolved: ResolvedColumns<TData>): string {
    const parts: string[] = [];
    for (const column of resolved.list) {
      if (column.isAutoGroup || column.isSelection) continue;
      const value = this.valueOf(column, node);
      const getText = column.def.getQuickFilterText;
      const text = getText ? getText(this.cellParams(column, node, value)) : isBlank(value) ? '' : defaultFormat(value);
      if (text) parts.push(text.toLowerCase());
    }
    return parts.join('\n');
  }

  /** The tests a data row must pass. `exceptColId` leaves one column's filter out. */
  private buildRowTests(
    filterModel: FilterModel,
    quickFilter: string,
    resolved: ResolvedColumns<TData>,
    exceptColId?: string
  ): ((node: RowNode<TData>) => boolean)[] {
    const tests: ((node: RowNode<TData>) => boolean)[] = [];

    for (const colId of Object.keys(filterModel)) {
      if (colId === exceptColId) continue;
      const column = resolved.byId.get(colId);
      if (!column) continue;
      const model = filterModel[colId]!;
      const read = this.filterValueGetter(column);
      if (model.filterType === 'custom') {
        const filter = column.def.filter;
        if (filter && typeof filter === 'object' && model.model != null) {
          tests.push((node) =>
            filter.doesFilterPass({ value: read(node), model: model.model, data: node.data, node })
          );
        }
        continue;
      }
      const predicate = compileFilter(model, { caseSensitive: column.def.filterParams?.caseSensitive });
      if (predicate) tests.push((node) => predicate(read(node)));
    }

    const words = quickFilter.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length > 0) {
      if (this.quickTextColumns !== resolved) {
        this.quickTextColumns = resolved;
        this.quickTextCache = new WeakMap();
      }
      const cache = this.quickTextCache;
      tests.push((node) => {
        let text = cache.get(node);
        if (text === undefined) {
          text = this.quickTextOf(node, resolved);
          cache.set(node, text);
        }
        for (const word of words) if (!text.includes(word)) return false;
        return true;
      });
    }

    const external = this.options.doesExternalFilterPass;
    if (external && this.options.isExternalFilterPresent?.()) tests.push((node) => external(node));

    return tests;
  }

  private mFiltered = memoLast(
    (
      leaves: RowNode<TData>[],
      filterModel: FilterModel,
      quickFilter: string,
      resolved: ResolvedColumns<TData>,
      _refresh: number
    ): RowNode<TData>[] => {
      const tests = this.buildRowTests(filterModel, quickFilter, resolved);
      if (tests.length === 0) return leaves;
      const out: RowNode<TData>[] = [];
      rows: for (const node of leaves) {
        for (const test of tests) if (!test(node)) continue rows;
        out.push(node);
      }
      return out;
    }
  );

  /** Data rows that pass the filters, in `rowData` order. */
  getFilteredRows(): RowNode<TData>[] {
    return this.mFiltered(
      this.leaves,
      this.state.filterModel,
      this.state.quickFilter,
      this.getResolved(),
      this.refreshVersion
    );
  }

  private mSorted = memoLast(
    (
      filtered: RowNode<TData>[],
      sortModel: SortItem[],
      resolved: ResolvedColumns<TData>,
      _refresh: number
    ): RowNode<TData>[] => {
      const columns: SortColumn<TData>[] = [];
      for (const item of sortModel) {
        const column = resolved.byId.get(item.colId);
        if (!column || column.isSelection) continue;
        // The group column orders the groups; it has no value on data rows unless given one.
        if (column.isAutoGroup && !column.def.field && !column.def.valueGetter) continue;
        columns.push({
          item,
          comparator: column.def.comparator,
          getValue: (node) => this.valueOf(column, node),
        });
      }
      return columns.length > 0 ? sortNodes(filtered, columns) : filtered;
    }
  );

  /** Data rows that pass the filters, sorted. */
  getSortedRows(): RowNode<TData>[] {
    return this.mSorted(this.getFilteredRows(), this.state.sortModel, this.getResolved(), this.refreshVersion);
  }

  private aggColumns(resolved: ResolvedColumns<TData>): AggColumn<TData>[] {
    return resolved.list
      .filter((column) => column.def.aggFunc && !column.isAutoGroup)
      .map((column) => {
        const aggFunc = column.def.aggFunc!;
        return {
          colId: column.colId,
          getValue: (node: RowNode<TData>) => this.valueOf(column, node),
          aggregate:
            typeof aggFunc === 'function'
              ? (values: unknown[], node: RowNode<TData>) =>
                  aggFunc({
                    values,
                    node,
                    column: this.columnFor(column),
                    colDef: column.def,
                    api: this,
                    context: this.options.context,
                  })
              : (values: unknown[]) => aggFunctions[aggFunc]?.(values),
        };
      });
  }

  private mTree = memoLast(
    (
      sorted: RowNode<TData>[],
      rowGroupCols: string[],
      resolved: ResolvedColumns<TData>,
      sortModel: SortItem[],
      _cellVersion: number
    ): GroupTree<TData> | null => {
      const groupColumns = rowGroupCols
        .map((id) => resolved.byId.get(id))
        .filter((column): column is ResolvedColumn<TData> => !!column)
        .map((column) => ({
          colId: column.colId,
          getValue: (node: RowNode<TData>) => this.valueOf(column, node),
        }));

      if (groupColumns.length === 0) {
        if (this.wasGrouped) {
          ungroup(this.leaves);
          this.wasGrouped = false;
        }
        return null;
      }
      this.wasGrouped = true;

      const tree = buildGroupTree(sorted, groupColumns, this.aggColumns(resolved));
      sortGroups(
        tree,
        sortModel,
        (sortColId, groupColId) =>
          resolved.byId.get(sortColId)?.def.comparator ?? resolved.byId.get(groupColId)?.def.comparator
      );
      return tree;
    }
  );

  /** Data rows keep their level and parent from the last grouping; reset them once it ends. */
  private clearGroupingIfEnded(): void {
    if (this.wasGrouped && this.state.rowGroupCols.length === 0) {
      ungroup(this.leaves);
      this.wasGrouped = false;
    }
  }

  getGroupTree(): GroupTree<TData> | null {
    return this.mTree(
      this.getSortedRows(),
      this.state.rowGroupCols,
      this.getResolved(),
      this.state.sortModel,
      this.cellVersion
    );
  }

  private isMaster(node: RowNode<TData>): boolean {
    if (node.kind !== 'data') return false;
    const isRowMaster = this.options.isRowMaster;
    return isRowMaster ? !!isRowMaster(node.data as TData) : true;
  }

  private detailNodeFor(master: RowNode<TData>): RowNode<TData> {
    let detail = this.detailNodes.get(master.id);
    if (!detail || detail.master !== master) {
      detail = {
        id: `detail:${master.id}`,
        kind: 'detail',
        data: master.data,
        sourceIndex: -1,
        level: master.level,
        parent: master.parent,
        master,
      };
      this.detailNodes.set(master.id, detail);
    }
    return detail;
  }

  private mFlat = memoLast(
    (
      sorted: RowNode<TData>[],
      tree: GroupTree<TData> | null,
      groupDefault: number,
      groupOverrides: ReadonlyMap<string, boolean>
    ): RowNode<TData>[] => {
      if (!tree) return sorted;
      const out: RowNode<TData>[] = [];
      const visit = (nodes: RowNode<TData>[]) => {
        for (const node of nodes) {
          out.push(node);
          if (node.kind !== 'group') continue;
          const override = groupOverrides.get(node.id);
          const open = override !== undefined ? override : groupDefault === -1 || node.level < groupDefault;
          if (open) visit(node.children!);
        }
      };
      visit(tree.roots);
      return out;
    }
  );

  /** Every row that pagination counts: open groups and their rows. Detail rows are left out. */
  getFlatRows(): RowNode<TData>[] {
    return this.mFlat(this.getSortedRows(), this.getGroupTree(), this.state.groupDefault, this.state.groupOverrides);
  }

  private mPaged = memoLast((flat: RowNode<TData>[], page: number, pageSize: number): RowNode<TData>[] =>
    flat.slice(page * pageSize, (page + 1) * pageSize)
  );

  // A detail row rides along with its master, so it is added after paging and never fills a page.
  private mWithDetails = memoLast(
    (rows: RowNode<TData>[], expandedDetails: ReadonlySet<RowId>, masterDetail: boolean): RowNode<TData>[] => {
      if (!masterDetail || expandedDetails.size === 0) return rows;
      const out: RowNode<TData>[] = [];
      for (const row of rows) {
        out.push(row);
        if (row.kind === 'data' && expandedDetails.has(row.id) && this.isMaster(row)) {
          out.push(this.detailNodeFor(row));
        }
      }
      return out;
    }
  );

  /** The rows displayed right now: the current page when paginating, with open detail rows. */
  getRows(): RowNode<TData>[] {
    const flat = this.getFlatRows();
    const paged = this.options.pagination ? this.mPaged(flat, this.getPage(), this.getPageSize()) : flat;
    return this.mWithDetails(paged, this.state.expandedDetails, !!this.options.masterDetail);
  }

  private mLayout = memoLast(
    (
      rows: RowNode<TData>[],
      rowHeight: number,
      detailHeight: number,
      _heightVersion: number,
      custom: boolean,
      details: boolean
    ): RowLayout => {
      if (!custom && !details) return RowLayout.uniform(rows.length, rowHeight);
      const getRowHeight = this.options.getRowHeight;
      return RowLayout.variable(rows.length, (i) => {
        const node = rows[i]!;
        const height = getRowHeight?.({ node, data: node.data });
        if (height != null && height > 0) return height;
        return node.kind === 'detail' ? detailHeight : rowHeight;
      });
    }
  );

  getRowLayout(): RowLayout {
    return this.mLayout(
      this.getRows(),
      this.options.rowHeight ?? DEFAULT_ROW_HEIGHT,
      this.options.detailRowHeight ?? DEFAULT_DETAIL_ROW_HEIGHT,
      this.heightVersion,
      !!this.options.getRowHeight,
      !!this.options.masterDetail && this.state.expandedDetails.size > 0
    );
  }

  private pinnedNodes(data: TData[] | null | undefined, side: 'top' | 'bottom'): RowNode<TData>[] {
    return (data ?? []).map((item, i) => ({
      id: `pinned-${side}:${i}`,
      kind: 'data',
      data: item,
      sourceIndex: -1,
      level: 0,
      parent: null,
      pinned: side,
    }));
  }

  private mPinnedTop = memoLast((data: TData[] | null | undefined) => this.pinnedNodes(data, 'top'));
  private mPinnedBottom = memoLast((data: TData[] | null | undefined) => this.pinnedNodes(data, 'bottom'));

  private mTotal = memoLast(
    (rows: RowNode<TData>[], resolved: ResolvedColumns<TData>, _cellVersion: number): RowNode<TData> => {
      const total: RowNode<TData> = {
        id: 'total',
        kind: 'total',
        data: undefined,
        sourceIndex: -1,
        level: 0,
        parent: null,
        pinned: 'bottom',
        leafChildren: rows,
        aggData: {},
      };
      for (const column of this.aggColumns(resolved)) {
        total.aggData![column.colId] = column.aggregate(rows.map(column.getValue), total);
      }
      return total;
    }
  );

  private mWithTotal = memoLast((pinned: RowNode<TData>[], total: RowNode<TData>) => [...pinned, total]);

  getPinnedRows(side: 'top' | 'bottom'): RowNode<TData>[] {
    if (side === 'top') return this.mPinnedTop(this.options.pinnedTopRows);
    const pinned = this.mPinnedBottom(this.options.pinnedBottomRows);
    const rows = this.options.totalRow ? this.getFilteredRows() : [];
    // Without rows there is nothing to add up.
    if (rows.length === 0) return pinned;
    return this.mWithTotal(pinned, this.mTotal(rows, this.getResolved(), this.cellVersion));
  }

  private pinnedLayout(rows: RowNode<TData>[], rowHeight: number): RowLayout {
    const getRowHeight = this.options.getRowHeight;
    return RowLayout.variable(rows.length, (i) => {
      const height = getRowHeight?.({ node: rows[i]!, data: rows[i]!.data });
      return height != null && height > 0 ? height : rowHeight;
    });
  }

  private mTopLayout = memoLast((rows: RowNode<TData>[], rowHeight: number, _heightVersion: number) =>
    this.pinnedLayout(rows, rowHeight)
  );
  private mBottomLayout = memoLast((rows: RowNode<TData>[], rowHeight: number, _heightVersion: number) =>
    this.pinnedLayout(rows, rowHeight)
  );

  /** Where the rows kept in place at an edge sit within that edge. */
  getPinnedLayout(side: 'top' | 'bottom'): RowLayout {
    const layout = side === 'top' ? this.mTopLayout : this.mBottomLayout;
    return layout(this.getPinnedRows(side), this.options.rowHeight ?? DEFAULT_ROW_HEIGHT, this.heightVersion);
  }

  private mIndexById = memoLast((rows: RowNode<TData>[]): Map<RowId, number> => {
    const map = new Map<RowId, number>();
    for (let i = 0; i < rows.length; i++) map.set(rows[i]!.id, i);
    return map;
  });

  getRowIndex(id: RowId): number {
    return this.mIndexById(this.getRows()).get(id) ?? -1;
  }

  getRowNode(id: RowId | number): RowNode<TData> | null {
    const key = String(id);
    return this.nodeById.get(key) ?? this.getGroupTree()?.byId.get(key) ?? null;
  }

  getDisplayedRowCount(): number {
    return this.getRows().length;
  }

  getDisplayedRowAt(index: number): RowNode<TData> | null {
    return this.getRows()[index] ?? null;
  }

  /** Number of data rows before any filter. */
  getTotalRowCount(): number {
    return this.leaves.length;
  }

  forEachNode(callback: (node: RowNode<TData>, index: number) => void): void {
    this.leaves.forEach(callback);
  }

  forEachNodeAfterFilter(callback: (node: RowNode<TData>, index: number) => void): void {
    this.getFilteredRows().forEach(callback);
  }

  forEachNodeAfterFilterAndSort(callback: (node: RowNode<TData>, index: number) => void): void {
    this.getSortedRows().forEach(callback);
  }

  applyTransaction(transaction: RowTransaction<TData>): void {
    let data = this.getRowData().slice();
    const getRowId = this.options.getRowId;
    const idOf = (item: TData, index: number) => String(getRowId!({ data: item, index }));

    if (transaction.remove?.length) {
      if (getRowId) {
        const ids = new Set(transaction.remove.map((item) => idOf(item, -1)));
        data = data.filter((item, i) => !ids.has(idOf(item, i)));
      } else {
        const gone = new Set(transaction.remove);
        data = data.filter((item) => !gone.has(item));
      }
    }
    if (transaction.update?.length && getRowId) {
      const updates = new Map(transaction.update.map((item) => [idOf(item, -1), item]));
      data = data.map((item, i) => updates.get(idOf(item, i)) ?? item);
    }
    if (transaction.add?.length) {
      const at = clamp(transaction.addIndex ?? data.length, 0, data.length);
      data.splice(at, 0, ...transaction.add);
    }
    this.rowDataOverride = data;
    this.batch(() => {
      this.onRowDataChanged();
      this.refreshVersion++;
      this.commit();
    });
  }

  refreshCells(): void {
    this.cellVersion++;
    this.quickTextCache = new WeakMap();
    this.commit();
  }

  refreshRowModel(): void {
    this.cellVersion++;
    this.refreshVersion++;
    this.quickTextCache = new WeakMap();
    this.commit();
  }

  resetRowHeights(): void {
    this.heightVersion++;
    this.commit();
  }

  /** What changes when the set or order of displayed rows is about to change. */
  private beforeRowsChange(): Partial<GridState> {
    if (this.state.editing) this.stopEditing(false);
    return this.state.ranges.length > 0 ? { ranges: [] } : {};
  }

  /* ================================================================ */
  /* Sort                                                              */
  /* ================================================================ */

  getSortModel(): SortItem[] {
    return this.state.sortModel;
  }

  setSortModel(model: SortItem[]): void {
    if (sameList(model, this.state.sortModel, sameSortItem)) return;
    this.batch(() => {
      this.commit({ ...this.beforeRowsChange(), sortModel: model.map((item) => ({ ...item })) });
      this.fire('onSortChanged', { sortModel: this.state.sortModel });
    });
  }

  toggleSort(colId: string, multi = false): void {
    const order: (SortDirection | null)[] = this.options.sortingOrder ?? ['asc', 'desc', null];
    const current = this.state.sortModel.find((item) => item.colId === colId)?.sort ?? null;
    const next = order[(order.indexOf(current) + 1) % order.length] ?? null;
    let model: SortItem[];
    if (multi && !this.options.suppressMultiSort) {
      const exists = this.state.sortModel.some((item) => item.colId === colId);
      if (next === null) model = this.state.sortModel.filter((item) => item.colId !== colId);
      else if (exists) model = this.state.sortModel.map((item) => (item.colId === colId ? { colId, sort: next } : item));
      else model = [...this.state.sortModel, { colId, sort: next }];
    } else {
      model = next === null ? [] : [{ colId, sort: next }];
    }
    this.setSortModel(model);
  }

  /* ================================================================ */
  /* Filter                                                            */
  /* ================================================================ */

  getFilterModel(): FilterModel {
    return this.state.filterModel;
  }

  private commitFilter(patch: Partial<GridState>): void {
    this.batch(() => {
      this.commit({ ...this.beforeRowsChange(), ...patch });
      this.fire('onFilterChanged', {
        filterModel: this.state.filterModel,
        quickFilterText: this.state.quickFilter,
      });
    });
  }

  setFilterModel(model: FilterModel | null): void {
    this.commitFilter({ filterModel: { ...(model ?? {}) } });
  }

  getColumnFilter(colId: string): ColumnFilterModel | null {
    return this.state.filterModel[colId] ?? null;
  }

  setColumnFilter(colId: string, model: ColumnFilterModel | null): void {
    const next = { ...this.state.filterModel };
    if (model === null) {
      if (!(colId in next)) return;
      delete next[colId];
    } else {
      next[colId] = model;
    }
    this.commitFilter({ filterModel: next });
  }

  isColumnFilterActive(colId: string): boolean {
    return isFilterActive(this.state.filterModel[colId]);
  }

  isAnyFilterPresent(): boolean {
    if (this.state.quickFilter.trim() !== '') return true;
    if (this.options.doesExternalFilterPass && this.options.isExternalFilterPresent?.()) return true;
    for (const colId of Object.keys(this.state.filterModel)) {
      if (isFilterActive(this.state.filterModel[colId])) return true;
    }
    return false;
  }

  getQuickFilter(): string {
    return this.state.quickFilter;
  }

  setQuickFilter(text: string): void {
    if (text === this.state.quickFilter) return;
    this.commitFilter({ quickFilter: text });
  }

  onExternalFilterChanged(): void {
    this.refreshVersion++;
    this.commitFilter({});
  }

  /** What the last list of set filter values was made from, and the list. */
  private lastSetValues: { from: unknown[]; values: SetFilterValue[] } | null = null;

  /** The distinct values of a column, among the rows every other filter lets through. */
  getSetFilterValues(colId: string): SetFilterValue[] {
    // Ticking a value changes this column's own filter, which its list does not depend on. Reading
    // every row again for each tick would be slow, so the list is kept until something else changes.
    const others = Object.entries(this.state.filterModel).filter(([id]) => id !== colId);
    const from = [
      colId,
      this.leaves,
      this.getResolved(),
      this.state.quickFilter,
      this.cellVersion,
      this.refreshVersion,
      this.getLocaleText().blanks,
      this.options.doesExternalFilterPass,
      !!this.options.isExternalFilterPresent?.(),
      ...others.flat(),
    ];
    if (!this.lastSetValues || !sameList(from, this.lastSetValues.from)) {
      this.lastSetValues = { from, values: this.readSetFilterValues(colId) };
    }
    return this.lastSetValues.values;
  }

  private readSetFilterValues(colId: string): SetFilterValue[] {
    const resolved = this.getResolved();
    const column = resolved.byId.get(colId);
    if (!column) return [];
    const blanks = this.getLocaleText().blanks;
    const params = column.def.filterParams;

    if (params?.values) {
      return params.values.map((value) => {
        const key = toKey(value);
        return { key, value, count: 0, label: key === '' ? blanks : defaultFormat(value) || String(value) };
      });
    }

    const tests = this.buildRowTests(this.state.filterModel, this.state.quickFilter, resolved, colId);
    const read = this.filterValueGetter(column);
    const found = new Map<string, SetFilterValue>();
    const add = (value: unknown, node: RowNode<TData>) => {
      const key = toKey(value);
      const entry = found.get(key);
      if (entry) {
        entry.count++;
        return;
      }
      const label =
        key === '' ? blanks : Array.isArray(read(node)) ? defaultFormat(value) : this.formatValue(column, node, value);
      found.set(key, { key, value, count: 1, label: label === '' ? String(value) : label });
    };

    rows: for (const node of this.leaves) {
      for (const test of tests) if (!test(node)) continue rows;
      const value = read(node);
      if (Array.isArray(value)) {
        if (value.length === 0) add(null, node);
        else for (const item of value) add(item, node);
      } else {
        add(value, node);
      }
    }

    const values = Array.from(found.values());
    if (params?.sortValues !== false) {
      // Blanks lead, then the values in their natural order.
      values.sort((a, b) => {
        if (a.key === '' || b.key === '') return a.key === b.key ? 0 : a.key === '' ? -1 : 1;
        return defaultComparator(a.value, b.value);
      });
    }
    return values;
  }

  /* ================================================================ */
  /* Row selection                                                     */
  /* ================================================================ */

  private canSelect(node: RowNode<TData>): boolean {
    if (node.kind !== 'data' || node.pinned) return false;
    const isRowSelectable = this.options.isRowSelectable;
    return isRowSelectable ? !!isRowSelectable(node) : true;
  }

  isRowSelectable(node: RowNode<TData>): boolean {
    if (node.kind === 'group') return node.leafChildren!.some((leaf) => this.canSelect(leaf));
    return this.canSelect(node);
  }

  private setSelection(next: Set<RowId>): void {
    const current = this.state.selectedIds;
    if (next.size === current.size) {
      let same = true;
      for (const id of next) {
        if (!current.has(id)) {
          same = false;
          break;
        }
      }
      if (same) return;
    }
    this.batch(() => {
      this.commit({ selectedIds: next });
      this.fire('onSelectionChanged', { selectedIds: Array.from(next) });
    });
  }

  getSelectedIdSet(): ReadonlySet<RowId> {
    return this.state.selectedIds;
  }

  getSelectedIds(): RowId[] {
    return Array.from(this.state.selectedIds);
  }

  getSelectedNodes(): RowNode<TData>[] {
    const selected = this.state.selectedIds;
    return selected.size === 0 ? [] : this.leaves.filter((node) => selected.has(node.id));
  }

  getSelectedRows(): TData[] {
    return this.getSelectedNodes().map((node) => node.data as TData);
  }

  isRowSelected(id: RowId): boolean {
    return this.state.selectedIds.has(id);
  }

  /** For a group row: whether all, some or none of its rows are selected. */
  getGroupSelectionState(node: RowNode<TData>): 'all' | 'some' | 'none' {
    const selected = this.state.selectedIds;
    let on = 0;
    let total = 0;
    for (const leaf of node.leafChildren ?? []) {
      if (!this.canSelect(leaf)) continue;
      total++;
      if (selected.has(leaf.id)) on++;
    }
    return on === 0 ? 'none' : on === total ? 'all' : 'some';
  }

  private rowsInScope(scope: 'all' | 'filtered' | 'page'): RowNode<TData>[] {
    if (scope === 'all') return this.leaves;
    if (scope === 'filtered') return this.getFilteredRows();
    return this.getRows().filter((node) => node.kind === 'data');
  }

  private mSelectAllState = memoLast(
    (selected: ReadonlySet<RowId>, rows: RowNode<TData>[], _render: number): 'all' | 'some' | 'none' => {
      if (selected.size === 0) return 'none';
      let on = 0;
      let total = 0;
      for (const node of rows) {
        if (!this.canSelect(node)) continue;
        total++;
        if (selected.has(node.id)) on++;
      }
      return on === 0 ? 'none' : on === total ? 'all' : 'some';
    }
  );

  /** For the header checkbox: whether all, some or none of the rows it covers are selected. */
  getSelectAllState(): 'all' | 'some' | 'none' {
    const settings = this.getSelectionSettings();
    if (!settings) return 'none';
    return this.mSelectAllState(this.state.selectedIds, this.rowsInScope(settings.selectAll), this.renderVersion);
  }

  setRowSelected(id: RowId, selected: boolean, clearOthers = false): void {
    const settings = this.getSelectionSettings();
    const node = this.getRowNode(id);
    if (!settings || !node) return;
    const targets = (node.kind === 'group' ? node.leafChildren! : [node]).filter((n) => this.canSelect(n));
    const single = settings.mode === 'single';
    // Selecting in single mode replaces the selection; so does `clearOthers`.
    const next = new Set<RowId>(clearOthers || (single && selected) ? [] : this.state.selectedIds);
    if (selected) {
      for (const target of single ? targets.slice(0, 1) : targets) next.add(target.id);
    } else {
      for (const target of targets) next.delete(target.id);
    }
    this.setSelection(next);
  }

  setSelectedIds(ids: Iterable<RowId | number>): void {
    const single = this.getSelectionSettings()?.mode === 'single';
    const next = new Set<RowId>();
    for (const id of ids) {
      const node = this.nodeById.get(String(id));
      if (node && this.canSelect(node)) next.add(node.id);
      if (single && next.size === 1) break;
    }
    this.setSelection(next);
  }

  selectAll(scope?: 'all' | 'filtered' | 'page'): void {
    const settings = this.getSelectionSettings();
    if (!settings || settings.mode !== 'multiple') return;
    const next = new Set<RowId>(this.state.selectedIds);
    for (const node of this.rowsInScope(scope ?? settings.selectAll)) {
      if (this.canSelect(node)) next.add(node.id);
    }
    this.setSelection(next);
  }

  deselectAll(scope?: 'all' | 'filtered' | 'page'): void {
    if (!scope || scope === 'all') {
      this.setSelection(new Set());
      return;
    }
    const next = new Set<RowId>(this.state.selectedIds);
    for (const node of this.rowsInScope(scope)) next.delete(node.id);
    this.setSelection(next);
  }

  /**
   * Selection as a click or a key changes it. `range` selects from the last row acted on to
   * this one (Shift); `toggle` flips this row and keeps the rest (Ctrl, Cmd, or a checkbox).
   */
  selectRowAt(rowIndex: number, modifiers: { range?: boolean; toggle?: boolean } = {}): void {
    const settings = this.getSelectionSettings();
    const rows = this.getRows();
    const node = rows[rowIndex];
    if (!settings || !node || node.kind === 'detail') return;
    const selected = this.state.selectedIds;
    const leavesOf = (n: RowNode<TData>) =>
      (n.kind === 'group' ? n.leafChildren! : n.kind === 'data' ? [n] : []).filter((leaf) => this.canSelect(leaf));

    if (settings.mode === 'single') {
      if (node.kind !== 'data' || !this.canSelect(node)) return;
      this.selectionAnchor = node.id;
      this.setSelection(selected.has(node.id) && modifiers.toggle ? new Set() : new Set([node.id]));
      return;
    }

    if (modifiers.range && this.selectionAnchor !== null) {
      const anchorIndex = this.getRowIndex(this.selectionAnchor);
      if (anchorIndex !== -1) {
        const from = Math.min(anchorIndex, rowIndex);
        const to = Math.max(anchorIndex, rowIndex);
        const next = new Set<RowId>(modifiers.toggle ? selected : []);
        for (let i = from; i <= to; i++) for (const leaf of leavesOf(rows[i]!)) next.add(leaf.id);
        this.setSelection(next);
        return;
      }
    }

    const targets = leavesOf(node);
    this.selectionAnchor = node.id;
    if (modifiers.toggle) {
      const allOn = targets.length > 0 && targets.every((leaf) => selected.has(leaf.id));
      const next = new Set<RowId>(selected);
      for (const leaf of targets) {
        if (allOn) next.delete(leaf.id);
        else next.add(leaf.id);
      }
      this.setSelection(next);
    } else {
      this.setSelection(new Set(targets.map((leaf) => leaf.id)));
    }
  }

  /* ================================================================ */
  /* Groups and details                                                */
  /* ================================================================ */

  getRowGroupColumns(): string[] {
    return this.state.rowGroupCols;
  }

  setRowGroupColumns(colIds: string[]): void {
    const resolved = this.getResolved();
    const next = colIds.filter((id, i) => resolved.byId.has(id) && colIds.indexOf(id) === i);
    if (sameList(next, this.state.rowGroupCols)) return;
    this.batch(() => {
      this.state = { ...this.state, ...this.beforeRowsChange(), rowGroupCols: next, groupOverrides: new Map() };
      this.clearGroupingIfEnded();
      this.reconcileColumns(false);
      this.commit();
      this.fire('onColumnRowGroupChanged', { rowGroupColumns: next });
    });
  }

  addRowGroupColumn(colId: string): void {
    if (!this.state.rowGroupCols.includes(colId)) this.setRowGroupColumns([...this.state.rowGroupCols, colId]);
  }

  removeRowGroupColumn(colId: string): void {
    this.setRowGroupColumns(this.state.rowGroupCols.filter((id) => id !== colId));
  }

  isGroupExpanded(node: RowNode<TData>): boolean {
    const override = this.state.groupOverrides.get(node.id);
    if (override !== undefined) return override;
    return this.state.groupDefault === -1 || node.level < this.state.groupDefault;
  }

  setGroupExpanded(node: RowNode<TData>, expanded: boolean): void {
    if (node.kind !== 'group' || this.isGroupExpanded(node) === expanded) return;
    const groupOverrides = new Map(this.state.groupOverrides);
    groupOverrides.set(node.id, expanded);
    this.batch(() => {
      this.commit({ ...this.beforeRowsChange(), groupOverrides });
      this.fire('onRowGroupOpened', { node, expanded });
    });
  }

  expandAll(): void {
    this.commit({ ...this.beforeRowsChange(), groupDefault: -1, groupOverrides: new Map() });
  }

  collapseAll(): void {
    this.commit({ ...this.beforeRowsChange(), groupDefault: 0, groupOverrides: new Map() });
  }

  /** True when the row can open a detail row. */
  isRowMaster(node: RowNode<TData>): boolean {
    return !!this.options.masterDetail && this.isMaster(node);
  }

  isDetailExpanded(id: RowId): boolean {
    return this.state.expandedDetails.has(id);
  }

  setDetailExpanded(id: RowId, expanded: boolean): void {
    if (this.state.expandedDetails.has(id) === expanded) return;
    const expandedDetails = new Set(this.state.expandedDetails);
    if (expanded) expandedDetails.add(id);
    else expandedDetails.delete(id);
    this.commit({ ...this.beforeRowsChange(), expandedDetails });
  }

  /* ================================================================ */
  /* Pagination                                                        */
  /* ================================================================ */

  getPageSize(): number {
    return Math.max(1, this.state.pageSize);
  }

  getPaginationRowCount(): number {
    return this.getFlatRows().length;
  }

  getPageCount(): number {
    if (!this.options.pagination) return 1;
    return Math.max(1, Math.ceil(this.getFlatRows().length / this.getPageSize()));
  }

  getPage(): number {
    if (!this.options.pagination) return 0;
    return clamp(this.state.page, 0, this.getPageCount() - 1);
  }

  setPage(page: number): void {
    const next = clamp(Math.floor(page), 0, this.getPageCount() - 1);
    if (next === this.getPage()) return;
    this.batch(() => {
      this.commit({ ...this.beforeRowsChange(), page: next, focusedCell: null });
      this.firePagination();
    });
  }

  setPageSize(pageSize: number): void {
    const next = Math.max(1, Math.floor(pageSize));
    if (next === this.state.pageSize) return;
    this.batch(() => {
      // Keep the first row of the current page on screen.
      const firstRow = this.getPage() * this.getPageSize();
      this.commit({
        ...this.beforeRowsChange(),
        pageSize: next,
        page: Math.floor(firstRow / next),
        focusedCell: null,
      });
      this.firePagination();
    });
  }

  private firePagination(): void {
    this.fire('onPaginationChanged', {
      page: this.getPage(),
      pageSize: this.getPageSize(),
      pageCount: this.getPageCount(),
    });
  }

  /* ================================================================ */
  /* Focus and cell ranges                                             */
  /* ================================================================ */

  getFocusedCell(): CellPosition | null {
    return this.state.focusedCell;
  }

  private commitFocus(focusedCell: CellPosition | null, ranges: CellRange[]): void {
    const focusChanged = !samePosition(focusedCell, this.state.focusedCell);
    const rangesChanged = !sameList(ranges, this.state.ranges, sameRange);
    if (!focusChanged && !rangesChanged) return;
    this.batch(() => {
      this.commit({ focusedCell, ranges: rangesChanged ? ranges : this.state.ranges });
      if (focusChanged) {
        this.fire('onCellFocused', {
          rowIndex: focusedCell ? focusedCell.rowIndex : null,
          colId: focusedCell ? focusedCell.colId : null,
        });
      }
      if (rangesChanged) this.fire('onRangeSelectionChanged', { ranges });
    });
  }

  private singleRange(rowIndex: number, colId: string): CellRange[] {
    if (!this.options.cellSelection) return [];
    return [{ startRow: rowIndex, endRow: rowIndex, startColId: colId, endColId: colId }];
  }

  /** Focuses a cell, and makes it the only selected range. */
  setFocusedCell(rowIndex: number, colId: string): void {
    if (this.state.editing) {
      const editing = this.state.editing;
      if (editing.colId !== colId || this.getRowIndex(editing.rowId) !== rowIndex) this.stopEditing(false);
    }
    this.commitFocus({ rowIndex, colId }, this.singleRange(rowIndex, colId));
  }

  clearFocusedCell(): void {
    this.commitFocus(null, []);
  }

  getCellRanges(): CellRange[] {
    return this.state.ranges;
  }

  setCellRanges(ranges: CellRange[]): void {
    if (!this.options.cellSelection) return;
    this.commitFocus(this.state.focusedCell, ranges);
  }

  clearCellRanges(): void {
    this.commitFocus(this.state.focusedCell, []);
  }

  /** Stretches the last range to a cell (Shift+click, or dragging). */
  extendRangeTo(rowIndex: number, colId: string): void {
    if (!this.options.cellSelection) return;
    const ranges = this.state.ranges;
    const last = ranges[ranges.length - 1];
    const focus = this.state.focusedCell;
    if (!last) {
      if (!focus) {
        this.setFocusedCell(rowIndex, colId);
        return;
      }
      this.commitFocus(focus, [
        { startRow: focus.rowIndex, startColId: focus.colId, endRow: rowIndex, endColId: colId },
      ]);
      return;
    }
    if (last.endRow === rowIndex && last.endColId === colId) return;
    this.commitFocus(focus, [...ranges.slice(0, -1), { ...last, endRow: rowIndex, endColId: colId }]);
  }

  /** Starts another range at a cell and keeps the existing ones (Ctrl+click). */
  addRangeAt(rowIndex: number, colId: string): void {
    if (!this.options.cellSelection) {
      this.setFocusedCell(rowIndex, colId);
      return;
    }
    if (this.state.editing) this.stopEditing(false);
    this.commitFocus({ rowIndex, colId }, [
      ...this.state.ranges,
      { startRow: rowIndex, endRow: rowIndex, startColId: colId, endColId: colId },
    ]);
  }

  /** Selects every cell (Ctrl+A). */
  selectAllCells(): void {
    if (!this.options.cellSelection) return;
    const rows = this.getRows();
    const columns = this.getDisplayedColumns().all.filter((c) => !c.isSelection);
    if (rows.length === 0 || columns.length === 0) return;
    this.commitFocus(this.state.focusedCell ?? { rowIndex: 0, colId: columns[0]!.colId }, [
      {
        startRow: 0,
        endRow: rows.length - 1,
        startColId: columns[0]!.colId,
        endColId: columns[columns.length - 1]!.colId,
      },
    ]);
  }

  navigate(key: NavigationKey, options: NavigateOptions = {}): boolean {
    const rows = this.getRows();
    const columns = this.getDisplayedColumns().all.filter((c) => !c.def.suppressNavigable);
    if (rows.length === 0 || columns.length === 0) return false;
    const lastRow = rows.length - 1;
    const lastCol = columns.length - 1;

    const focus = this.state.focusedCell;
    if (!focus) {
      this.setFocusedCell(0, columns[0]!.colId);
      this.bridge.ensureIndexVisible?.(0);
      this.bridge.ensureColumnVisible?.(columns[0]!.colId);
      return true;
    }

    const extend = !!options.extend && !!this.options.cellSelection && key !== 'Tab';
    const lastRange = this.state.ranges[this.state.ranges.length - 1];
    const from: CellPosition =
      extend && lastRange ? { rowIndex: lastRange.endRow, colId: lastRange.endColId } : focus;

    const startRow = clamp(from.rowIndex, 0, lastRow);
    let row = startRow;
    let col = columns.findIndex((c) => c.colId === from.colId);
    if (col === -1) col = 0;
    const startCol = col;

    // Detail rows span the grid and hold no cells, so steps pass over them.
    const step = (start: number, delta: number): number => {
      let r = start + delta;
      while (r >= 0 && r <= lastRow && rows[r]!.kind === 'detail') r += delta;
      return r < 0 || r > lastRow ? start : r;
    };
    const settle = (r: number, delta: number): number => {
      if (rows[r]!.kind !== 'detail') return r;
      const moved = step(r, delta);
      return moved === r ? step(r, -delta) : moved;
    };

    switch (key) {
      case 'ArrowUp':
        row = options.toEdge ? settle(0, 1) : step(row, -1);
        break;
      case 'ArrowDown':
        row = options.toEdge ? settle(lastRow, -1) : step(row, 1);
        break;
      case 'ArrowLeft':
        col = options.toEdge ? 0 : Math.max(0, col - 1);
        break;
      case 'ArrowRight':
        col = options.toEdge ? lastCol : Math.min(lastCol, col + 1);
        break;
      case 'Home':
        col = 0;
        if (options.toEdge) row = settle(0, 1);
        break;
      case 'End':
        col = lastCol;
        if (options.toEdge) row = settle(lastRow, -1);
        break;
      case 'PageUp':
        row = settle(Math.max(0, row - Math.max(1, options.pageRows ?? 10)), -1);
        break;
      case 'PageDown':
        row = settle(Math.min(lastRow, row + Math.max(1, options.pageRows ?? 10)), 1);
        break;
      case 'Tab':
        if (options.backwards) {
          if (col > 0) col--;
          else {
            const previous = step(row, -1);
            if (previous === row) return false;
            row = previous;
            col = lastCol;
          }
        } else if (col < lastCol) col++;
        else {
          const nextRow = step(row, 1);
          if (nextRow === row) return false;
          row = nextRow;
          col = 0;
        }
        break;
    }

    const colId = columns[col]!.colId;
    if (row === startRow && col === startCol && from.rowIndex === startRow) return true;

    if (extend) {
      const anchor = lastRange
        ? { rowIndex: lastRange.startRow, colId: lastRange.startColId }
        : { rowIndex: focus.rowIndex, colId: focus.colId };
      this.commitFocus(focus, [
        ...this.state.ranges.slice(0, -1),
        { startRow: anchor.rowIndex, startColId: anchor.colId, endRow: row, endColId: colId },
      ]);
    } else {
      this.setFocusedCell(row, colId);
    }
    this.bridge.ensureIndexVisible?.(row);
    this.bridge.ensureColumnVisible?.(colId);
    return true;
  }

  ensureIndexVisible(rowIndex: number): void {
    this.bridge.ensureIndexVisible?.(rowIndex);
  }

  ensureColumnVisible(colId: string): void {
    this.bridge.ensureColumnVisible?.(colId);
  }

  /** Calls back for every cell in the ranges, once per cell. */
  private forEachRangeCell(
    callback: (node: RowNode<TData>, column: Column<TData>, rowIndex: number) => void
  ): number {
    const rows = this.getRows();
    const displayed = this.getDisplayedColumns();
    const ranges = this.state.ranges;
    const seen = ranges.length > 1 ? new Set<string>() : null;
    let cells = 0;
    for (const range of ranges) {
      const bounds = rangeBounds(range, displayed);
      if (!bounds) continue;
      const bottom = Math.min(bounds.bottom, rows.length - 1);
      for (let r = Math.max(0, bounds.top); r <= bottom; r++) {
        const node = rows[r]!;
        if (node.kind === 'detail') continue;
        for (let c = bounds.left; c <= bounds.right; c++) {
          const column = displayed.all[c]!;
          if (column.isSelection) continue;
          if (seen) {
            const key = `${r}:${c}`;
            if (seen.has(key)) continue;
            seen.add(key);
          }
          cells++;
          callback(node, column, r);
        }
      }
    }
    return cells;
  }

  private rangeCellCount(): number {
    const rows = this.getRows().length;
    const displayed = this.getDisplayedColumns();
    let total = 0;
    for (const range of this.state.ranges) {
      const bounds = rangeBounds(range, displayed);
      if (bounds) total += (Math.min(bounds.bottom, rows - 1) - bounds.top + 1) * (bounds.right - bounds.left + 1);
    }
    return total;
  }

  private mRangeSummary = memoLast(
    (
      ranges: CellRange[],
      _rows: RowNode<TData>[],
      _displayed: DisplayedColumns<TData>,
      _cellVersion: number
    ): RangeSummary | null => {
      if (ranges.length === 0) return null;
      const approximate = this.rangeCellCount();
      if (approximate > RANGE_SUMMARY_LIMIT) {
        return { cellCount: approximate, numberCount: 0, sum: 0, avg: null, min: null, max: null };
      }
      const resolved = this.getResolved();
      let numberCount = 0;
      let sum = 0;
      let min = Infinity;
      let max = -Infinity;
      const cellCount = this.forEachRangeCell((node, column) => {
        const value = this.valueOf(resolved.byId.get(column.colId)!, node);
        if (typeof value === 'number' && !Number.isNaN(value)) {
          numberCount++;
          sum += value;
          if (value < min) min = value;
          if (value > max) max = value;
        }
      });
      return {
        cellCount,
        numberCount,
        sum,
        avg: numberCount ? sum / numberCount : null,
        min: numberCount ? min : null,
        max: numberCount ? max : null,
      };
    }
  );

  getRangeSummary(): RangeSummary | null {
    return this.mRangeSummary(this.state.ranges, this.getRows(), this.getDisplayedColumns(), this.cellVersion);
  }

  private clipboardText(resolved: ResolvedColumn<TData>, node: RowNode<TData>): string {
    let value = this.valueOf(resolved, node);
    const process = this.options.processCellForClipboard;
    if (process) value = process(this.cellParams(resolved, node, value));
    if (value == null) return '';
    if (value instanceof Date || (node.kind === 'group' && resolved.isAutoGroup)) {
      return this.formatValue(resolved, node, value);
    }
    return defaultFormat(value);
  }

  /** The selected ranges as tab-separated text; the focused cell when there is no range. */
  getRangesAsText(): string {
    const rows = this.getRows();
    const displayed = this.getDisplayedColumns();
    const resolved = this.getResolved();
    const ranges = this.state.ranges;

    if (ranges.length === 0) {
      const focus = this.state.focusedCell;
      const node = focus ? rows[focus.rowIndex] : undefined;
      const column = focus ? resolved.byId.get(focus.colId) : undefined;
      return node && column ? this.clipboardText(column, node) : '';
    }

    const blocks: string[] = [];
    for (const range of ranges) {
      const bounds = rangeBounds(range, displayed);
      if (!bounds) continue;
      const lines: string[][] = [];
      const bottom = Math.min(bounds.bottom, rows.length - 1);
      for (let r = Math.max(0, bounds.top); r <= bottom; r++) {
        const node = rows[r]!;
        if (node.kind === 'detail') continue;
        const line: string[] = [];
        for (let c = bounds.left; c <= bounds.right; c++) {
          const column = displayed.all[c]!;
          if (column.isSelection) continue;
          line.push(this.clipboardText(resolved.byId.get(column.colId)!, node));
        }
        lines.push(line);
      }
      blocks.push(toTsv(lines));
    }
    return blocks.join('\n');
  }

  /**
   * Pastes tab-separated text. One value fills every selected cell; a block of values is
   * written from the top-left cell of the selection. Only editable cells are changed.
   */
  pasteText(text: string): void {
    const grid = parseTsv(text);
    if (grid.length === 0) return;
    const rows = this.getRows();
    const displayed = this.getDisplayedColumns();
    const resolved = this.getResolved();
    const process = this.options.processCellFromClipboard;

    const write = (node: RowNode<TData>, column: Column<TData>, raw: string) => {
      if (node.kind !== 'data' || !this.isCellEditable(node, column.colId)) return;
      const r = resolved.byId.get(column.colId)!;
      let value: unknown = raw;
      if (process) value = process(this.cellParams(r, node, raw));
      this.setCellValue(node, column.colId, this.parseInput(r, node, value), 'paste');
    };

    const single = grid.length === 1 && grid[0]!.length === 1;
    if (single && this.state.ranges.length > 0) {
      this.runChangeBatch(() => {
        this.forEachRangeCell((node, column) => write(node, column, grid[0]![0]!));
      });
      return;
    }

    const lastRange = this.state.ranges[this.state.ranges.length - 1];
    const bounds = lastRange ? rangeBounds(lastRange, displayed) : null;
    const focus = this.state.focusedCell;
    const top = bounds ? bounds.top : focus ? focus.rowIndex : -1;
    const left = bounds ? bounds.left : focus ? (displayed.byId.get(focus.colId)?.index ?? -1) : -1;
    if (top < 0 || left < 0) return;

    let lastRowWritten = top;
    let widest = 1;
    this.runChangeBatch(() => {
      let r = top;
      for (const line of grid) {
        while (r < rows.length && rows[r]!.kind === 'detail') r++;
        if (r >= rows.length) break;
        widest = Math.max(widest, line.length);
        for (let i = 0; i < line.length; i++) {
          const column = displayed.all[left + i];
          if (!column) break;
          write(rows[r]!, column, line[i]!);
        }
        lastRowWritten = r;
        r++;
      }
    });

    if (this.options.cellSelection) {
      const right = Math.min(displayed.all.length - 1, left + widest - 1);
      this.commitFocus(this.state.focusedCell, [
        {
          startRow: top,
          startColId: displayed.all[left]!.colId,
          endRow: lastRowWritten,
          endColId: displayed.all[right]!.colId,
        },
      ]);
    }
  }

  /**
   * The cells a fill out to a cell would cover: whole rows above or below the selected range, or
   * whole columns beside it, whichever way the cell lies further. Null inside the range.
   */
  getFillRange(rowIndex: number, colId: string): CellRange | null {
    const range = this.state.ranges.length === 1 ? this.state.ranges[0]! : null;
    const displayed = this.getDisplayedColumns();
    const bounds = range ? rangeBounds(range, displayed) : null;
    const target = displayed.byId.get(colId);
    if (!bounds || !target) return null;
    const row = Math.min(Math.max(0, rowIndex), this.getRows().length - 1);
    const rowsAway = Math.max(bounds.top - row, row - bounds.bottom, 0);
    const colsAway = Math.max(bounds.left - target.index, target.index - bounds.right, 0);
    if (rowsAway === 0 && colsAway === 0) return null;

    let { top, bottom, left, right } = bounds;
    if (rowsAway >= colsAway) {
      if (row > bounds.bottom) [top, bottom] = [bounds.bottom + 1, row];
      else [top, bottom] = [row, bounds.top - 1];
    } else if (target.index > bounds.right) [left, right] = [bounds.right + 1, target.index];
    else [left, right] = [target.index, bounds.left - 1];
    return {
      startRow: top,
      endRow: bottom,
      startColId: displayed.all[left]!.colId,
      endColId: displayed.all[right]!.colId,
    };
  }

  /** The data rows and the columns of a rectangle: what a fill reads from and writes to. */
  private fillArea(bounds: RangeBounds): { nodes: RowNode<TData>[]; columns: Column<TData>[] } {
    return {
      nodes: this.getRows()
        .slice(Math.max(0, bounds.top), bounds.bottom + 1)
        .filter((node) => node.kind === 'data'),
      columns: this.getDisplayedColumns()
        .all.slice(bounds.left, bounds.right + 1)
        .filter((column) => !column.isSelection && !column.isAutoGroup),
    };
  }

  /**
   * Writes the values of `from` over `to`, repeating them. Before the source (above it, or to its
   * left) they are laid backwards from its edge, so the pattern carries on without a break. With
   * `series`, each column (or each row, when filling sideways) that holds a series carries it on.
   */
  private fill(from: RangeBounds, to: RangeBounds, series = false): void {
    const source = this.fillArea(from);
    const target = this.fillArea(to);
    const rowCount = source.nodes.length;
    const colCount = source.columns.length;
    if (rowCount === 0 || colCount === 0) return;
    const resolved = this.getResolved();
    // Read first: writing a cell may change what another one computes.
    const values = source.nodes.map((node) =>
      source.columns.map((column) => this.valueOf(resolved.byId.get(column.colId)!, node))
    );
    const rowShift = to.top < from.top ? rowCount - (target.nodes.length % rowCount) : 0;
    const colShift = to.left < from.left ? colCount - (target.columns.length % colCount) : 0;

    const sideways = to.left > from.right || to.right < from.left;
    const lines = sideways ? values : source.columns.map((_, c) => values.map((row) => row[c]));
    const carryOn = series ? lines.map(findSeries) : [];
    /** Place in the series of the first target cell, counted from the first source cell. */
    const start = sideways
      ? to.left < from.left ? -target.columns.length : colCount
      : to.top < from.top ? -target.nodes.length : rowCount;

    this.runChangeBatch(() => {
      target.nodes.forEach((node, r) => {
        target.columns.forEach((column, c) => {
          if (!this.isCellEditable(node, column.colId)) return;
          const sourceCol = (c + colShift) % colCount;
          const sourceRow = (r + rowShift) % rowCount;
          const next = carryOn[sideways ? sourceRow : sourceCol];
          let value = next ? next(start + (sideways ? c : r)) : values[sourceRow]![sourceCol];
          if (value != null && source.columns[sourceCol]!.colId !== column.colId) {
            value = this.convertForColumn(value, resolved.byId.get(column.colId)!, node);
          }
          this.setCellValue(node, column.colId, value, 'fill');
        });
      });
    });
  }

  /** A value from one column, as another column holds it. */
  private convertForColumn(value: unknown, into: ResolvedColumn<TData>, node: RowNode<TData>): unknown {
    const oldValue = this.valueOf(into, node);
    if (typeof value !== 'string' && !into.def.valueParser) {
      const type = this.inputType(into.def, oldValue) ?? (typeof oldValue === 'string' ? 'text' : null);
      const kind = value instanceof Date ? 'date' : typeof value;
      // A date column may hold its dates as text; then a Date has to become text too.
      if (type === null || (type === kind && !(kind === 'date' && typeof oldValue === 'string'))) return value;
    }
    // Year first, because the usual text of a date depends on the user's language.
    return this.parseInput(into, node, value instanceof Date ? isoDay(value) : defaultFormat(value));
  }

  fillRangeTo(rowIndex: number, colId: string, options: { series?: boolean } = {}): void {
    const displayed = this.getDisplayedColumns();
    const target = this.getFillRange(rowIndex, colId);
    const to = target ? rangeBounds(target, displayed) : null;
    const from = to ? rangeBounds(this.state.ranges[0]!, displayed) : null;
    if (!from || !to) return;
    this.batch(() => {
      this.fill(from, to, options.series);
      this.commitFocus(this.state.focusedCell, [
        {
          startRow: Math.min(from.top, to.top),
          endRow: Math.max(from.bottom, to.bottom),
          startColId: displayed.all[Math.min(from.left, to.left)]!.colId,
          endColId: displayed.all[Math.max(from.right, to.right)]!.colId,
        },
      ]);
    });
  }

  fillDown(): void {
    this.fillSelection('down');
  }

  fillSelection(direction: FillDirection): void {
    const displayed = this.getDisplayedColumns();
    const rows = this.getRows();
    const holdsData = (index: number) => rows[index]?.kind === 'data';
    const holdsValues = (index: number) => {
      const column = displayed.all[index];
      return !!column && !column.isSelection && !column.isAutoGroup;
    };
    this.runChangeBatch(() => {
      for (const range of this.state.ranges) {
        const bounds = rangeBounds(range, displayed);
        if (!bounds) continue;
        // The edge to copy is the first row or column that holds values: a range may start on a group row.
        let { top, bottom, left, right } = bounds;
        top = Math.max(0, top);
        bottom = Math.min(bottom, rows.length - 1);
        if (direction === 'down') {
          while (top < bottom && !holdsData(top)) top++;
          if (top < bottom) this.fill({ top, bottom: top, left, right }, { top: top + 1, bottom, left, right });
        } else if (direction === 'up') {
          while (bottom > top && !holdsData(bottom)) bottom--;
          if (top < bottom) this.fill({ top: bottom, bottom, left, right }, { top, bottom: bottom - 1, left, right });
        } else if (direction === 'right') {
          while (left < right && !holdsValues(left)) left++;
          if (left < right) this.fill({ top, bottom, left, right: left }, { top, bottom, left: left + 1, right });
        } else {
          while (right > left && !holdsValues(right)) right--;
          if (left < right) this.fill({ top, bottom, left: right, right }, { top, bottom, left, right: right - 1 });
        }
      }
    });
  }

  /** Empties every editable cell in the ranges, or the focused cell (Delete). */
  clearRangeCells(): void {
    this.runChangeBatch(() => {
      if (this.state.ranges.length > 0) {
        this.forEachRangeCell((node, column) => {
          if (node.kind === 'data' && this.isCellEditable(node, column.colId)) {
            this.setCellValue(node, column.colId, null, 'clear');
          }
        });
        return;
      }
      const focus = this.state.focusedCell;
      const node = focus ? this.getRows()[focus.rowIndex] : undefined;
      if (focus && node && this.isCellEditable(node, focus.colId)) {
        this.setCellValue(node, focus.colId, null, 'clear');
      }
    });
  }

  /* ================================================================ */
  /* Editing                                                           */
  /* ================================================================ */

  isCellEditable(node: RowNode<TData>, colId: string): boolean {
    if (node.kind !== 'data' || node.pinned) return false;
    const resolved = this.getResolved().byId.get(colId);
    if (!resolved) return false;
    const editable = resolved.def.editable;
    if (typeof editable === 'function') return !!editable(this.cellParams(resolved, node));
    return !!editable;
  }

  getEditingCell(): EditingCell | null {
    return this.state.editing;
  }

  startEditing(rowIndex: number, colId: string, initialKey: string | null = null): boolean {
    const node = this.getRows()[rowIndex];
    if (!node || !this.isCellEditable(node, colId)) return false;
    const current = this.state.editing;
    if (current && current.rowId === node.id && current.colId === colId) return true;
    this.batch(() => {
      if (current) this.stopEditing(false);
      this.pendingEdit = { set: false, value: undefined };
      this.commit({
        editing: { rowId: node.id, colId, initialKey },
        focusedCell: { rowIndex, colId },
        ranges: this.singleRange(rowIndex, colId),
      });
      this.fire('onCellEditingStarted', this.cellParams(this.getResolved().byId.get(colId)!, node));
    });
    return true;
  }

  /** Called by an editor as its value changes. The value is written when editing stops. */
  setEditingValue(value: unknown): void {
    this.pendingEdit = { set: true, value };
  }

  stopEditing(cancel = false): void {
    const editing = this.state.editing;
    if (!editing) return;
    const pending = this.pendingEdit;
    this.pendingEdit = { set: false, value: undefined };
    const node = this.nodeById.get(editing.rowId);
    const resolved = this.getResolved().byId.get(editing.colId);
    this.batch(() => {
      this.commit({ editing: null });
      if (!node || !resolved) return;
      if (!cancel && pending.set) {
        this.setCellValue(node, resolved.colId, this.parseInput(resolved, node, pending.value), 'edit');
      }
      this.fire('onCellEditingStopped', this.cellParams(resolved, node));
    });
  }

  /** The kind of value a cell takes, as far as the column and the value it holds now tell; else null. */
  private inputType(def: ColDef<TData>, oldValue: unknown): ColDef<TData>['cellDataType'] | null {
    if (def.cellDataType) return def.cellDataType;
    if (typeof oldValue === 'number' || def.cellEditor === 'number' || def.filter === 'number') return 'number';
    if (typeof oldValue === 'boolean' || def.cellEditor === 'checkbox') return 'boolean';
    return oldValue instanceof Date ? 'date' : null;
  }

  /** Turns what an editor or the clipboard produced into the column's kind of value. */
  private parseInput(resolved: ResolvedColumn<TData>, node: RowNode<TData>, input: unknown): unknown {
    const def = resolved.def;
    const oldValue = this.valueOf(resolved, node);
    if (def.valueParser) {
      return def.valueParser({
        oldValue,
        newValue: input,
        data: node.data,
        node,
        column: this.columnFor(resolved),
        colDef: def,
        api: this,
        context: this.options.context,
      });
    }
    if (typeof input !== 'string') return input;

    const text = input.trim();
    switch (this.inputType(def, oldValue)) {
      case 'number': {
        if (text === '') return null;
        const n = Number(text.replace(/,/g, ''));
        return Number.isNaN(n) ? oldValue : n;
      }
      case 'boolean':
        if (text === '') return null;
        if (/^(true|yes|y|1)$/i.test(text)) return true;
        if (/^(false|no|n|0)$/i.test(text)) return false;
        return oldValue;
      case 'date': {
        if (text === '') return null;
        if (!(oldValue instanceof Date)) return text;
        const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
        const date = iso ? new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])) : new Date(text);
        return Number.isNaN(date.getTime()) ? oldValue : date;
      }
      default:
        return input;
    }
  }

  setCellValue(node: RowNode<TData>, colId: string, newValue: unknown, source: ChangeSource = 'api'): boolean {
    const resolved = this.getResolved().byId.get(colId);
    if (!resolved || node.kind !== 'data' || node.pinned || node.data == null) return false;
    const def = resolved.def;
    const oldValue = this.valueOf(resolved, node);
    if (valuesEqual(oldValue, newValue)) return false;

    if (this.options.readOnlyEdit) {
      this.fire('onCellEditRequest', { ...this.cellParams(resolved, node, oldValue), oldValue, newValue, source });
      return false;
    }

    if (def.valueSetter) {
      const changed = def.valueSetter({
        oldValue,
        newValue,
        data: node.data,
        node,
        column: this.columnFor(resolved),
        colDef: def,
        api: this,
        context: this.options.context,
      });
      if (!changed) return false;
    } else if (def.field) {
      setPath(node.data, def.field, newValue);
    } else {
      return false;
    }

    this.cellVersion++;
    this.quickTextCache.delete(node);
    if (source !== 'undo' && source !== 'redo') {
      this.recordChange({ rowId: node.id, colId, oldValue, newValue });
    }
    this.batch(() => {
      this.commit();
      this.fire('onCellValueChanged', {
        ...this.cellParams(resolved, node, newValue),
        oldValue,
        newValue,
        source,
      });
    });
    return true;
  }

  private undoLimit(): number {
    return this.options.undoRedoLimit ?? 50;
  }

  private pushUndo(batch: CellChange[]): void {
    const limit = this.undoLimit();
    if (limit <= 0 || batch.length === 0) return;
    this.undoStack.push(batch);
    if (this.undoStack.length > limit) this.undoStack.shift();
    this.redoStack = [];
  }

  private recordChange(change: CellChange): void {
    if (this.changeBatch) this.changeBatch.push(change);
    else this.pushUndo([change]);
  }

  /** Runs several cell changes as one step for undo. */
  private runChangeBatch(fn: () => void): void {
    if (this.changeBatch) {
      fn();
      return;
    }
    const batch: CellChange[] = [];
    this.changeBatch = batch;
    try {
      this.batch(fn);
    } finally {
      this.changeBatch = null;
      this.pushUndo(batch);
    }
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  undo(): void {
    if (this.state.editing) this.stopEditing(true);
    const batch = this.undoStack.pop();
    if (!batch) return;
    this.batch(() => {
      for (let i = batch.length - 1; i >= 0; i--) {
        const change = batch[i]!;
        const node = this.nodeById.get(change.rowId);
        if (node) this.setCellValue(node, change.colId, change.oldValue, 'undo');
      }
      this.commit();
    });
    this.redoStack.push(batch);
  }

  redo(): void {
    if (this.state.editing) this.stopEditing(true);
    const batch = this.redoStack.pop();
    if (!batch) return;
    this.batch(() => {
      for (const change of batch) {
        const node = this.nodeById.get(change.rowId);
        if (node) this.setCellValue(node, change.colId, change.newValue, 'redo');
      }
      this.commit();
    });
    this.undoStack.push(batch);
  }

  /* ================================================================ */
  /* Export                                                            */
  /* ================================================================ */

  getDataAsCsv(params: CsvExportParams = {}): string {
    const resolved = this.getResolved();
    const ids = params.columnKeys ?? this.getDisplayedColumns().all.map((c) => c.colId);
    const columns = ids
      .map((id) => resolved.byId.get(id))
      .filter((c): c is ResolvedColumn<TData> => !!c && !c.isSelection);
    const useFormatter = params.useFormatter !== false;

    const lines: string[][] = [];
    if (!params.skipHeader) lines.push(columns.map((c) => c.headerName));

    const pushNode = (node: RowNode<TData>) => {
      lines.push(
        columns.map((c) => {
          const value = this.valueOf(c, node);
          if (useFormatter || (node.kind === 'group' && c.isAutoGroup)) return this.formatValue(c, node, value);
          return value instanceof Date ? value.toISOString() : defaultFormat(value);
        })
      );
    };

    const tree = this.getGroupTree();
    if (tree && !params.onlySelected) {
      const visit = (nodes: RowNode<TData>[]) => {
        for (const node of nodes) {
          if (node.kind === 'group') {
            if (!params.skipGroups) pushNode(node);
            visit(node.children!);
          } else {
            pushNode(node);
          }
        }
      };
      visit(tree.roots);
    } else {
      const selected = params.onlySelected ? this.state.selectedIds : null;
      for (const node of this.getSortedRows()) {
        if (selected && !selected.has(node.id)) continue;
        pushNode(node);
      }
    }
    return toCsv(lines, params.separator ?? ',');
  }

  exportDataAsCsv(params: CsvExportParams = {}): void {
    if (typeof document === 'undefined') return;
    const csv = this.getDataAsCsv(params);
    // The byte order mark makes spreadsheet programs read the file as UTF-8.
    const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = params.fileName ?? 'export.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function initialSortModel(resolved: ResolvedColumns): SortItem[] {
  return resolved.list
    .filter((column) => column.def.sort)
    .map((column, i) => ({ column, i }))
    .sort((a, b) => (a.column.def.sortIndex ?? a.i) - (b.column.def.sortIndex ?? b.i) || a.i - b.i)
    .map(({ column }) => ({ colId: column.colId, sort: column.def.sort as SortDirection }));
}

function initialRowGroupCols(resolved: ResolvedColumns): string[] {
  return resolved.list
    .filter((column) => column.def.rowGroup || column.def.rowGroupIndex != null)
    .map((column, i) => ({ column, i }))
    .sort((a, b) => (a.column.def.rowGroupIndex ?? a.i) - (b.column.def.rowGroupIndex ?? b.i) || a.i - b.i)
    .map(({ column }) => column.colId);
}

function sameList<T>(a: readonly T[], b: readonly T[], equal: (x: T, y: T) => boolean = Object.is): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (!equal(a[i]!, b[i]!)) return false;
  return true;
}

function sameSortItem(a: SortItem, b: SortItem): boolean {
  return a.colId === b.colId && a.sort === b.sort;
}

/** A date as 2026-03-04, in local time. */
function isoDay(date: Date): string {
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number, length: number) => String(n).padStart(length, '0');
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`;
}

function sameRange(a: CellRange, b: CellRange): boolean {
  return (
    a.startRow === b.startRow && a.endRow === b.endRow && a.startColId === b.startColId && a.endColId === b.endColId
  );
}

function samePosition(a: CellPosition | null, b: CellPosition | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.rowIndex === b.rowIndex && a.colId === b.colId;
}
