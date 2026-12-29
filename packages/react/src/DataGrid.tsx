import {
  formatText,
  GridStore,
  rangeBounds,
  type DisplayedColumns,
  type GridApi,
  type GridOptions,
  type NavigationKey,
  type RowLayout,
} from '@gridfold/core';
import {
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type CSSProperties,
  type FocusEvent,
  type ForwardedRef,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactElement,
  type Ref,
  type UIEvent,
} from 'react';
import { Body, PinnedRows, type RenderRange } from './Body';
import { CellMenu } from './CellMenu';
import { writeClipboard } from './clipboard';
import { ColumnMenu } from './ColumnMenu';
import {
  cx,
  GridContext,
  useIsomorphicLayoutEffect,
  useStoreVersion,
  type GridContextValue,
  type PopoverRequest,
} from './context';
import { isBooleanColumn } from './editors';
import { filterKindOf, FilterPanel } from './filters';
import { GroupBar, Pagination, StatusBar } from './Footer';
import { Header, type HeaderMetrics } from './Header';
import { Popover } from './Popover';
import type { DataGridProps, GridDensity } from './types';

const DENSITY: Record<GridDensity, { row: number; header: number }> = {
  compact: { row: 28, header: 32 },
  standard: { row: 36, header: 40 },
  comfortable: { row: 44, header: 48 },
};

/** Assumed until the grid has been measured, which also covers rendering on the server. */
const UNMEASURED = { width: 1280, height: 640 };
/** Rows drawn beyond each edge of the view, so a scroll shows rows at once. */
const OVERSCAN_ROWS = 6;
/** Width drawn beyond each side of the view, in pixels. */
const OVERSCAN_PX = 240;

const NAVIGATION_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

interface ViewState {
  size: { width: number; height: number };
  layout: RowLayout;
  displayed: DisplayedColumns;
  /** Height of what stays in place while the rows scroll: the header and the pinned rows. */
  fixedHeight: number;
  rowHeight: number;
  autoHeight: boolean;
  hasColSpan: boolean;
  range: RenderRange;
}

/** The rows and centre columns to draw for a scroll position. */
function computeRange(
  top: number,
  left: number,
  view: Omit<ViewState, 'range' | 'rowHeight'>
): RenderRange {
  const { layout, displayed, size } = view;
  let rowStart = 0;
  let rowEnd = -1;
  if (layout.count > 0) {
    if (view.autoHeight) {
      rowEnd = layout.count - 1;
    } else {
      const bodyHeight = Math.max(0, size.height - view.fixedHeight);
      rowStart = Math.max(0, layout.indexAt(top) - OVERSCAN_ROWS);
      rowEnd = Math.min(layout.count - 1, layout.indexAt(top + bodyHeight) + OVERSCAN_ROWS);
    }
  }

  const center = displayed.center;
  let colStart = 0;
  let colEnd = center.length - 1;
  // A cell that spans columns may start outside the view, so spans turn column virtualization off.
  if (!view.hasColSpan && center.length > 0) {
    const from = left - OVERSCAN_PX;
    const to = left + Math.max(0, size.width - displayed.leftWidth - displayed.rightWidth) + OVERSCAN_PX;
    while (colStart < colEnd && center[colStart]!.left + center[colStart]!.width < from) colStart++;
    while (colEnd > colStart && center[colEnd]!.left > to) colEnd--;
  }
  return { rowStart, rowEnd, colStart, colEnd };
}

function sameRange(a: RenderRange, b: RenderRange): boolean {
  return a.rowStart === b.rowStart && a.rowEnd === b.rowEnd && a.colStart === b.colStart && a.colEnd === b.colEnd;
}

/** A value made safe for use inside a quoted attribute selector. */
function quoted(value: string): string {
  return value.replace(/["\\]/g, '\\$&');
}

function isTextEntry(target: Element): boolean {
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) return target.type !== 'checkbox' && target.type !== 'radio';
  return (target as HTMLElement).isContentEditable;
}

function DataGridInner<TData>(props: DataGridProps<TData>, ref: ForwardedRef<GridApi<TData>>): ReactElement {
  const {
    className,
    style,
    theme: themeProp,
    density: densityProp,
    autoHeight = false,
    statusBar = false,
    detailRenderer,
    loadingOverlay,
    noRowsOverlay,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
    ...rest
  } = props;

  // A grid drawn inside another one, in a detail row, looks like its parent unless told otherwise.
  const parent = useContext(GridContext);
  const theme = themeProp ?? parent?.theme ?? 'light';
  const density = densityProp ?? parent?.density ?? 'standard';
  const sizes = DENSITY[density];
  const options = {
    ...rest,
    rowHeight: rest.rowHeight ?? sizes.row,
    headerHeight: rest.headerHeight ?? sizes.header,
  } as GridOptions<TData>;

  const [store] = useState(() => new GridStore<TData>(options));
  // The store compares the options key by key, so handing them over on every render is cheap.
  useIsomorphicLayoutEffect(() => {
    store.setOptions(options);
  });
  useStoreVersion(store);
  useImperativeHandle(ref, () => store, [store]);

  const rootRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [, setScrollTick] = useState(0);
  const [popover, setPopover] = useState<PopoverRequest | null>(null);

  /* ---------------- measuring ---------------- */

  useIsomorphicLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      setSize((current) => (current && current.width === width && current.height === height ? current : { width, height }));
      store.setViewportWidth(width);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [store]);

  /* ---------------- what to draw ---------------- */

  const displayed = store.getDisplayedColumns();
  const layout = store.getRowLayout();
  const groups = store.getHeaderGroups();
  const text = store.getLocaleText();

  const headerHeight = options.headerHeight!;
  const groupHeight = options.groupHeaderHeight ?? headerHeight;
  const hasFloating = useMemo(
    () => displayed.all.some((c) => c.def.floatingFilter && filterKindOf(c.def) !== null),
    [displayed]
  );
  const hasColSpan = useMemo(() => displayed.all.some((c) => !!c.def.colSpan), [displayed]);
  const floatingHeight = hasFloating ? (options.floatingFilterHeight ?? headerHeight) : 0;
  const metrics: HeaderMetrics = {
    depth: groups.depth,
    groupHeight,
    labelHeight: headerHeight,
    floatingHeight,
    total: groups.depth * groupHeight + headerHeight + floatingHeight,
  };

  const topHeight = store.getPinnedLayout('top').totalHeight;
  const bottomHeight = store.getPinnedLayout('bottom').totalHeight;
  const pinnedTopCount = store.getPinnedRows('top').length;
  const pinnedCount = pinnedTopCount + store.getPinnedRows('bottom').length;
  const fixedHeight = metrics.total + topHeight + bottomHeight;

  const viewSize = size ?? UNMEASURED;
  const view = { size: viewSize, layout, displayed, fixedHeight, autoHeight, hasColSpan };
  // The scroll position is read from the element itself, so the range can never lag behind it.
  const scroller = viewportRef.current;
  const range = computeRange(scroller ? scroller.scrollTop : 0, scroller ? scroller.scrollLeft : 0, view);
  const latest = useRef<ViewState>(null as unknown as ViewState);
  latest.current = { ...view, rowHeight: options.rowHeight!, range };

  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    const el = event.currentTarget;
    if (event.target !== el) return;
    rootRef.current?.toggleAttribute('data-gf-scrolled', el.scrollLeft > 0);
    const next = computeRange(el.scrollTop, el.scrollLeft, latest.current);
    // Most scroll events stay inside the rows already drawn; only a new range draws again.
    if (!sameRange(next, latest.current.range)) setScrollTick((n) => n + 1);
  };

  /* ---------------- focus ---------------- */

  const focusRequested = useRef(false);

  const applyCellFocus = useCallback(() => {
    if (!focusRequested.current) return;
    const focus = store.getFocusedCell();
    if (!focus || store.getEditingCell()) {
      focusRequested.current = false;
      return;
    }
    const cell = viewportRef.current?.querySelector<HTMLElement>(
      `:scope > .gf-canvas > .gf-body > .gf-row[data-row-index="${focus.rowIndex}"] .gf-cell[data-col-id="${quoted(focus.colId)}"]`
    );
    if (cell) {
      focusRequested.current = false;
      if (document.activeElement !== cell) cell.focus({ preventScroll: true });
    }
  }, [store]);

  const requestCellFocus = useCallback(() => {
    focusRequested.current = true;
    // Usually the next render moves focus. This covers the case where nothing had to be drawn again.
    queueMicrotask(applyCellFocus);
    setTimeout(() => {
      focusRequested.current = false;
    }, 400);
  }, [applyCellFocus]);

  useIsomorphicLayoutEffect(applyCellFocus);

  /* ---------------- what the store needs from the view ---------------- */

  useEffect(() => {
    store.setViewBridge({
      ensureIndexVisible(index) {
        const el = viewportRef.current;
        const rows = store.getRowLayout();
        if (!el || index < 0 || index >= rows.count) return;
        const top = rows.top(index);
        const bottom = top + rows.height(index);
        const bodyHeight = el.clientHeight - latest.current.fixedHeight;
        if (top < el.scrollTop) el.scrollTop = top;
        else if (bottom > el.scrollTop + bodyHeight) el.scrollTop = bottom - bodyHeight;
      },
      ensureColumnVisible(colId) {
        const el = viewportRef.current;
        const columns = store.getDisplayedColumns();
        const column = columns.byId.get(colId);
        if (!el || !column || column.pinned) return;
        const width = el.clientWidth - columns.leftWidth - columns.rightWidth;
        if (column.left < el.scrollLeft) el.scrollLeft = column.left;
        else if (column.left + column.width > el.scrollLeft + width) el.scrollLeft = column.left + column.width - width;
      },
      measureColumn(colId) {
        const root = rootRef.current;
        if (!root) return null;
        const attribute = `[data-col-id="${quoted(colId)}"]`;
        let widest = 0;
        root.querySelectorAll<HTMLElement>(`.gf-header-leaf${attribute}, .gf-cell${attribute}`).forEach((cell) => {
          if (cell.closest('.gf-grid') !== root) return;
          const content = cell.querySelector<HTMLElement>('.gf-header-text, .gf-cell-content');
          if (!content) return;
          // The text's own width, whether it is cut short now or has room to spare.
          const textRange = document.createRange();
          textRange.selectNodeContents(content);
          const natural = textRange.getBoundingClientRect().width;
          const rest = cell.offsetWidth - content.clientWidth;
          widest = Math.max(widest, Math.ceil(natural + rest) + 2);
        });
        return widest > 0 ? widest : null;
      },
    });
    return () => store.setViewBridge({});
  }, [store]);

  const readyFired = useRef(false);
  useEffect(() => {
    if (readyFired.current) return;
    readyFired.current = true;
    store.getOption('onGridReady')?.({ api: store, context: store.getOption('context') });
  }, [store]);

  /* ---------------- keyboard and clipboard ---------------- */

  const ownsEvent = (target: EventTarget): target is HTMLElement =>
    target instanceof HTMLElement && target.closest('.gf-grid') === rootRef.current;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target;
    // Keys from a grid inside a detail row, or from a popover, are not this grid's.
    if (!ownsEvent(target) || target.closest('.gf-header') || store.getEditingCell() || isTextEntry(target)) return;

    const mod = event.ctrlKey || event.metaKey;
    const focus = store.getFocusedCell();
    const node = focus ? store.getDisplayedRowAt(focus.rowIndex) : null;
    const column = focus ? store.getColumn(focus.colId) : null;
    const onControl = target.matches('button, input, a[href]');
    const key = event.key;

    const toggleBoolean = (): boolean => {
      if (!focus || !node || !column || node.kind !== 'data' || !isBooleanColumn(column.def)) return false;
      if (store.isCellEditable(node, column.colId)) {
        store.setCellValue(node, column.colId, !store.getValue(column.colId, node), 'edit');
      }
      return true;
    };

    // Alt+Down opens what hangs under the row, its group or its detail; Alt+Up closes it.
    if (event.altKey && (key === 'ArrowDown' || key === 'ArrowUp') && node) {
      const open = key === 'ArrowDown';
      if (node.kind === 'group') {
        event.preventDefault();
        store.setGroupExpanded(node, open);
      } else if (node.kind === 'data' && store.getOption('masterDetail') && store.isRowMaster(node)) {
        event.preventDefault();
        store.setDetailExpanded(node.id, open);
      }
      return;
    }

    if (NAVIGATION_KEYS.has(key)) {
      if (event.altKey) return;
      const el = event.currentTarget;
      const pageRows = Math.max(1, Math.floor((el.clientHeight - latest.current.fixedHeight) / latest.current.rowHeight) - 1);
      if (store.navigate(key as NavigationKey, { extend: event.shiftKey, toEdge: mod, pageRows })) {
        event.preventDefault();
        requestCellFocus();
      }
      return;
    }

    switch (key) {
      case 'Tab':
        if (store.getOption('tabToNextCell') === false) return;
        if (store.navigate('Tab', { backwards: event.shiftKey })) {
          event.preventDefault();
          requestCellFocus();
        }
        return;
      case 'Enter':
        if (onControl || !focus || !node) return;
        event.preventDefault();
        if (node.kind === 'group') store.setGroupExpanded(node, !store.isGroupExpanded(node));
        else if (!toggleBoolean() && !store.startEditing(focus.rowIndex, focus.colId)) {
          // A cell that cannot be edited: Enter presses the arrow it holds, if it holds one,
          // and otherwise moves down, as it does in a spreadsheet.
          const toggle = target.querySelector<HTMLElement>(':scope > .gf-toggle');
          if (toggle) toggle.click();
          else if (store.navigate('ArrowDown')) requestCellFocus();
        }
        return;
      case 'F2':
        if (focus && column && !isBooleanColumn(column.def) && store.startEditing(focus.rowIndex, focus.colId)) {
          event.preventDefault();
        }
        return;
      case ' ':
        if (onControl || !focus || !node) return;
        event.preventDefault();
        if (node.kind === 'group' && column?.isAutoGroup) store.setGroupExpanded(node, !store.isGroupExpanded(node));
        else if (!toggleBoolean() && store.getSelectionSettings()) {
          store.selectRowAt(focus.rowIndex, { toggle: true, range: event.shiftKey });
        }
        return;
      case 'Delete':
      case 'Backspace':
        if (!focus) return;
        event.preventDefault();
        store.clearRangeCells();
        return;
      case 'Escape':
        if (focus && store.getCellRanges().length > 0) store.setFocusedCell(focus.rowIndex, focus.colId);
        return;
    }

    if (mod && !event.altKey) {
      const letter = key.toLowerCase();
      if (letter === 'a') {
        event.preventDefault();
        if (store.getOption('cellSelection')) store.selectAllCells();
        else if (store.getSelectionSettings()?.mode === 'multiple') store.selectAll();
      } else if (letter === 'c' || letter === 'x') {
        // Text the user selected with the mouse is theirs to copy.
        const selection = window.getSelection();
        if (!focus || (selection && !selection.isCollapsed)) return;
        event.preventDefault();
        writeClipboard(store.getRangesAsText());
        if (letter === 'x') store.clearRangeCells();
      } else if (letter === 'd') {
        if (!store.getOption('fillHandle') || !store.getOption('cellSelection')) return;
        event.preventDefault();
        store.fillSelection(event.shiftKey ? 'up' : 'down');
      } else if (letter === 'r') {
        if (!store.getOption('fillHandle') || !store.getOption('cellSelection')) return;
        // With one column selected there is nothing to fill, and the keys reload the page as ever.
        const columns = store.getDisplayedColumns();
        const wide = store.getCellRanges().some((range) => {
          const bounds = rangeBounds(range, columns);
          return !!bounds && bounds.right > bounds.left;
        });
        if (!wide) return;
        event.preventDefault();
        store.fillSelection(event.shiftKey ? 'left' : 'right');
      } else if (letter === 'z') {
        event.preventDefault();
        if (event.shiftKey) store.redo();
        else store.undo();
      } else if (letter === 'y') {
        event.preventDefault();
        store.redo();
      }
      return;
    }

    // Typing on a cell starts editing it, with what was typed.
    if (key.length === 1 && !event.altKey && focus && node?.kind === 'data' && column && !isBooleanColumn(column.def)) {
      if (store.startEditing(focus.rowIndex, focus.colId, key)) event.preventDefault();
    }
  };

  const onPaste = (event: ClipboardEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!ownsEvent(target) || target.closest('.gf-header') || store.getEditingCell() || isTextEntry(target)) return;
    if (!store.getFocusedCell()) return;
    const pasted = event.clipboardData.getData('text/plain');
    if (pasted === '') return;
    event.preventDefault();
    store.pasteText(pasted);
  };

  const onContextMenu = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!store.getOption('contextMenu') || !ownsEvent(target)) return;
    // Text boxes and links keep the browser's own menu, which knows more about them.
    if (isTextEntry(target) || target.closest('a[href]')) return;
    const cell = target.closest<HTMLElement>('.gf-body .gf-cell');
    const rowIndex = Number(cell?.closest<HTMLElement>('.gf-row')?.dataset.rowIndex ?? NaN);
    const colId = cell?.dataset.colId;
    const column = colId === undefined ? undefined : store.getDisplayedColumns().byId.get(colId);
    if (!cell || !column || Number.isNaN(rowIndex) || column.isSelection || column.def.suppressNavigable) return;
    event.preventDefault();

    // The menu acts on the selected cells. A cell outside them becomes the selection first.
    const inside = store.getCellRanges().some((range) => {
      const b = rangeBounds(range, store.getDisplayedColumns());
      return !!b && rowIndex >= b.top && rowIndex <= b.bottom && column.index >= b.left && column.index <= b.right;
    });
    if (!inside || store.getEditingCell()) store.setFocusedCell(rowIndex, column.colId);
    // From the keyboard there is no pointer to open at, so the menu hangs from the cell.
    const byPointer = event.button === 2 || event.ctrlKey;
    setPopover({
      kind: 'cell',
      colId: column.colId,
      anchor: cell,
      point: byPointer ? { x: event.clientX, y: event.clientY } : undefined,
    });
  };

  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    // Tabbing into the grid lands on the scroll area; pass focus on to a cell.
    if (event.target !== event.currentTarget || !event.currentTarget.matches(':focus-visible')) return;
    if (store.getDisplayedRowCount() === 0) return;
    if (!store.getFocusedCell()) store.navigate('ArrowDown');
    requestCellFocus();
  };

  /* ---------------- popovers ---------------- */

  const closePopover = useCallback(() => setPopover(null), []);
  const openPopover = useRef(popover);
  openPopover.current = popover;
  // Choosing something in a column's menu closes it and puts focus back on that column's header.
  // The header is looked up afresh, because the choice may have moved the column or hidden it.
  const closeMenu = useCallback(() => {
    const colId = openPopover.current?.colId;
    setPopover(null);
    if (colId === undefined) return;
    setTimeout(() => {
      const root = rootRef.current;
      const label = Array.from(root?.querySelectorAll<HTMLElement>('.gf-header-leaf') ?? [])
        .find((cell) => cell.dataset.colId === colId && cell.closest('.gf-grid') === root)
        ?.querySelector<HTMLElement>('.gf-header-label');
      (label ?? viewportRef.current)?.focus({ preventScroll: true });
    }, 0);
  }, []);
  const closeCellMenu = useCallback(() => {
    setPopover(null);
    requestCellFocus();
  }, [requestCellFocus]);
  const togglePopover = useCallback((request: PopoverRequest) => {
    setPopover((current) =>
      current && current.kind === request.kind && current.colId === request.colId ? null : request
    );
  }, []);

  const context = useMemo<GridContextValue>(
    () => ({
      store,
      rootRef,
      popover,
      togglePopover,
      closePopover,
      requestCellFocus,
      detailRenderer: detailRenderer as GridContextValue['detailRenderer'],
      theme,
      density,
      className,
      style,
    }),
    [store, popover, togglePopover, closePopover, requestCellFocus, detailRenderer, theme, density, className, style]
  );

  const popoverColumn = popover ? store.getColumn(popover.colId) : null;
  // Cut and paste are offered when some selected cell could be changed.
  const canEditSelection = () => {
    const at = store.getFocusedCell();
    const node = at ? store.getDisplayedRowAt(at.rowIndex) : null;
    if (at && node && store.isCellEditable(node, at.colId)) return true;
    return store.getCellRanges().some((range) => {
      const b = rangeBounds(range, displayed);
      return !!b && displayed.all.slice(b.left, b.right + 1).some((c) => !!c.def.editable);
    });
  };
  const popoverLabel = (request: PopoverRequest, column: string) =>
    request.kind === 'cell'
      ? text.cellMenu
      : formatText(request.kind === 'menu' ? text.columnMenuFor : text.filterFor, { column });
  const popoverFilterKind = popoverColumn ? filterKindOf(popoverColumn.def) : null;

  /* ---------------- overlays ---------------- */

  const totalRows = store.getTotalRowCount();
  const shownRows = layout.count;
  let overlay: ReactElement | null = null;
  if (options.loading) {
    overlay = (
      <div className="gf-overlay gf-overlay-loading" role="status" style={{ top: metrics.total + topHeight, bottom: bottomHeight }}>
        {loadingOverlay ?? (
          <span className="gf-overlay-message">
            <span className="gf-spinner" aria-hidden="true" />
            {text.loading}
          </span>
        )}
      </div>
    );
  } else if (shownRows === 0) {
    overlay = (
      <div className="gf-overlay" role="status" style={{ top: metrics.total + topHeight, bottom: bottomHeight }}>
        {noRowsOverlay ?? (
          <span className="gf-overlay-message">{totalRows === 0 ? text.noRows : text.noMatchingRows}</span>
        )}
      </div>
    );
  }

  const focus = store.getFocusedCell();
  // The header is one row to assistive technology, however many levels of groups it shows.
  const headerRowCount = 1;
  const selection = store.getSelectionSettings();

  return (
    <GridContext.Provider value={context}>
      <div
        ref={rootRef}
        className={cx(
          'gf-grid',
          `gf-density-${density}`,
          autoHeight && 'gf-auto-height',
          !!options.cellSelection && 'gf-cell-selection',
          className
        )}
        data-gf-theme={theme}
        style={style}
      >
        {options.showGroupBar && <GroupBar store={store} />}
        <div className="gf-main">
          <div
            ref={viewportRef}
            className="gf-viewport"
            role="grid"
            aria-label={ariaLabel}
            aria-labelledby={ariaLabelledBy}
            aria-rowcount={headerRowCount + pinnedCount + shownRows}
            aria-colcount={displayed.all.length}
            aria-multiselectable={selection ? selection.mode === 'multiple' : undefined}
            aria-busy={options.loading ? true : undefined}
            tabIndex={focus && focus.rowIndex < shownRows ? -1 : 0}
            onScroll={onScroll}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            onContextMenu={onContextMenu}
            onFocus={onFocus}
          >
            <div
              className="gf-canvas"
              style={
                {
                  width: displayed.totalWidth,
                  height: fixedHeight + layout.totalHeight,
                  // Lets a group header keep its label in view, clear of the pinned columns.
                  '--gf-left-width': `${displayed.leftWidth}px`,
                } as CSSProperties
              }
            >
              <Header
                store={store}
                metrics={metrics}
                colStart={range.colStart}
                colEnd={range.colEnd}
                rootRef={rootRef}
                viewportRef={viewportRef}
                popover={popover}
                onPopover={togglePopover}
                requestCellFocus={requestCellFocus}
              />
              <PinnedRows
                store={store}
                side="top"
                range={range}
                offset={metrics.total}
                firstAriaRowIndex={headerRowCount + 1}
                hasColSpan={hasColSpan}
              />
              <Body
                store={store}
                range={range}
                viewportRef={viewportRef}
                viewportWidth={size ? size.width : 0}
                topInset={metrics.total + topHeight}
                bottomInset={bottomHeight}
                rowsAbove={headerRowCount + pinnedTopCount}
                hasColSpan={hasColSpan}
                detailRenderer={detailRenderer as GridContextValue['detailRenderer']}
                requestCellFocus={requestCellFocus}
              />
              <PinnedRows
                store={store}
                side="bottom"
                range={range}
                offset={0}
                firstAriaRowIndex={headerRowCount + pinnedTopCount + shownRows + 1}
                hasColSpan={hasColSpan}
              />
            </div>
          </div>
          {overlay}
        </div>
        {statusBar && <StatusBar store={store} />}
        {options.pagination && <Pagination store={store} />}
        {popover && popoverColumn && (
          <Popover
            key={`${popover.kind}:${popover.colId}:${popover.point ? `${popover.point.x},${popover.point.y}` : ''}`}
            anchor={popover.anchor}
            point={popover.point}
            onClose={closePopover}
            label={popoverLabel(popover, popoverColumn.headerName)}
            className={popover.kind === 'filter' ? 'gf-popover-filter' : 'gf-popover-menu'}
          >
            {popover.kind === 'cell' ? (
              <CellMenu store={store} editable={canEditSelection()} onClose={closeCellMenu} />
            ) : popover.kind === 'menu' ? (
              <ColumnMenu
                store={store}
                column={popoverColumn}
                onClose={closeMenu}
                onFilter={
                  popoverFilterKind !== null && popoverFilterKind !== 'custom'
                    ? () => setPopover({ kind: 'filter', colId: popover.colId, anchor: popover.anchor })
                    : undefined
                }
              />
            ) : (
              <FilterPanel store={store} column={popoverColumn} />
            )}
          </Popover>
        )}
      </div>
    </GridContext.Provider>
  );
}

/**
 * The grid. It fills its parent, so give the parent a height (or pass `autoHeight`).
 * A ref receives the grid API.
 */
export const DataGrid = forwardRef(DataGridInner) as <TData = any>(
  props: DataGridProps<TData> & { ref?: Ref<GridApi<TData>> }
) => ReactElement;
