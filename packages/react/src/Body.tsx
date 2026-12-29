import {
  getPath,
  rangeBounds,
  type CellParams,
  type CellPosition,
  type Column,
  type DisplayedColumns,
  type GridStore,
  type RangeBounds,
  type ResolvedColumn,
  type ResolvedColumns,
  type RowNode,
} from '@gridfold/core';
import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';
import { cx, formatCount } from './context';
import { alignOf, EditorHost, isBooleanColumn } from './editors';
import { ChevronRightIcon } from './icons';
import type { CellRendererProps, DetailRendererProps } from './types';

/** Indent of one group level, in pixels. Matches the width of the expand button. */
const INDENT = 22;

export interface RenderRange {
  rowStart: number;
  rowEnd: number;
  colStart: number;
  colEnd: number;
}

/* ------------------------------------------------------------------ */
/* Cell ranges                                                         */
/* ------------------------------------------------------------------ */

interface RangeSegment {
  left: number;
  right: number;
  top: boolean;
  bottom: boolean;
}

const NO_SEGMENTS: RangeSegment[] = [];

/**
 * The ranges crossing one row, as text. A string compares by value, so a row whose part of the
 * selection did not change is not drawn again while the user drags.
 */
function rangeSignature(bounds: RangeBounds[], rowIndex: number): string {
  let signature = '';
  for (const b of bounds) {
    if (rowIndex < b.top || rowIndex > b.bottom) continue;
    signature += `${b.left}-${b.right}${rowIndex === b.top ? 't' : ''}${rowIndex === b.bottom ? 'b' : ''};`;
  }
  return signature;
}

function parseSignature(signature: string): RangeSegment[] {
  if (signature === '') return NO_SEGMENTS;
  const segments: RangeSegment[] = [];
  for (const part of signature.split(';')) {
    const match = /^(\d+)-(\d+)(t?)(b?)$/.exec(part);
    if (match) segments.push({ left: Number(match[1]), right: Number(match[2]), top: !!match[3], bottom: !!match[4] });
  }
  return segments;
}

/** Classes for a cell inside a range (`range`), or inside the cells a fill would cover (`fill`). */
function rangeClass(segments: RangeSegment[], colIndex: number, name: 'range' | 'fill'): string {
  let inside = false;
  let top = false;
  let right = false;
  let bottom = false;
  let left = false;
  for (const s of segments) {
    if (colIndex < s.left || colIndex > s.right) continue;
    inside = true;
    if (s.top) top = true;
    if (s.bottom) bottom = true;
    if (colIndex === s.left) left = true;
    if (colIndex === s.right) right = true;
  }
  if (!inside) return '';
  const edge = (on: boolean, side: string) => (on ? ` gf-${name}-${side}` : '');
  return `gf-cell-${name}${edge(top, 't')}${edge(right, 'r')}${edge(bottom, 'b')}${edge(left, 'l')}`;
}

/* ------------------------------------------------------------------ */
/* Cell                                                                */
/* ------------------------------------------------------------------ */

interface CellProps {
  store: GridStore;
  resolved: ResolvedColumn;
  column: Column;
  node: RowNode;
  rowIndex: number;
  left: number;
  width: number;
  focused: boolean;
  editing: boolean;
  editKey: string | null;
  rangeClass: string;
  fillClass: string;
  /** This cell is the corner of the selected range, and carries the fill handle. */
  fillHandle: boolean;
  /** 0 none, 1 some, 2 all: the row's selection, for the checkbox column. */
  selectState: 0 | 1 | 2;
  expanded: boolean;
  /** Master/detail button in this cell: 0 none, 1 a spacer to keep rows aligned, 2 the button. */
  toggle: 0 | 1 | 2;
  /** This cell names the total row. */
  totalLabel: boolean;
  cellVersion: number;
  renderVersion: number;
}

function SelectionCheckbox({
  store,
  node,
  rowIndex,
  state,
}: {
  store: GridStore;
  node: RowNode;
  rowIndex: number;
  state: 0 | 1 | 2;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = state === 1;
  }, [state]);
  if (!store.isRowSelectable(node)) return null;
  return (
    <input
      ref={ref}
      type="checkbox"
      className="gf-checkbox"
      tabIndex={-1}
      checked={state === 2}
      aria-label={store.getLocaleText().selectRow}
      onChange={() => undefined}
      onClick={(e) => store.selectRowAt(rowIndex, { toggle: true, range: e.shiftKey })}
    />
  );
}

const Cell = memo(function Cell(props: CellProps): ReactElement {
  const { store, resolved, column, node, rowIndex, expanded } = props;
  const def = column.def;
  const text = store.getLocaleText();
  const value = store.valueOf(resolved, node);
  const params: CellParams = {
    value,
    data: node.data,
    node,
    column,
    colDef: def,
    rowIndex,
    api: store,
    context: store.getOption('context'),
  };

  const editable = !!def.editable && node.kind === 'data' && store.isCellEditable(node, column.colId);
  let className = cx(
    'gf-cell',
    `gf-align-${alignOf(def)}`,
    props.focused && 'gf-cell-focused',
    props.editing && 'gf-cell-editing',
    editable && 'gf-cell-editable',
    props.rangeClass,
    props.fillClass
  );
  if (def.cellClass) {
    const extra = typeof def.cellClass === 'function' ? def.cellClass(params) : def.cellClass;
    if (extra) className += ` ${Array.isArray(extra) ? extra.join(' ') : extra}`;
  }
  if (def.cellClassRules) {
    for (const name of Object.keys(def.cellClassRules)) {
      if (def.cellClassRules[name]!(params)) className += ` ${name}`;
    }
  }
  const userStyle = typeof def.cellStyle === 'function' ? def.cellStyle(params) : def.cellStyle;
  const style: CSSProperties = { left: props.left, width: props.width, ...(userStyle as CSSProperties | undefined) };

  let tooltip: string | undefined;
  if (def.tooltipValueGetter) tooltip = def.tooltipValueGetter(params);
  else if (def.tooltipField) {
    const tip = getPath(node.data, def.tooltipField);
    tooltip = tip == null ? undefined : String(tip);
  }

  const renderValue = (): ReactNode => {
    // A group row has no data object, so it shows its key or aggregate as plain text.
    if (props.totalLabel) return text.total;
    if (node.kind === 'total') return store.formatValue(resolved, node, value);
    if (node.kind === 'group') return value === undefined ? null : store.formatValue(resolved, node, value);
    const formatted = store.formatValue(resolved, node, value);
    const Renderer = def.cellRenderer as ComponentType<CellRendererProps> | undefined;
    if (Renderer) return <Renderer {...params} formattedValue={formatted} />;
    if (isBooleanColumn(def)) {
      return (
        <input
          type="checkbox"
          className="gf-checkbox"
          tabIndex={-1}
          checked={!!value}
          disabled={!editable}
          aria-label={column.headerName}
          onChange={() => store.setCellValue(node, column.colId, !value, 'edit')}
        />
      );
    }
    return formatted;
  };

  let content: ReactNode;
  if (props.editing) {
    content = (
      <EditorHost
        store={store}
        resolved={resolved}
        column={column}
        node={node}
        rowIndex={rowIndex}
        initialKey={props.editKey}
      />
    );
  } else if (column.isSelection) {
    content = <SelectionCheckbox store={store} node={node} rowIndex={rowIndex} state={props.selectState} />;
  } else if (column.isAutoGroup && node.kind === 'group') {
    content = (
      <>
        <span className="gf-indent" style={{ width: node.level * INDENT }} />
        <button
          type="button"
          className={cx('gf-icon-button gf-toggle', expanded && 'gf-toggle-open')}
          tabIndex={-1}
          aria-expanded={expanded}
          aria-label={expanded ? text.collapseGroup : text.expandGroup}
          onClick={() => store.setGroupExpanded(node, !expanded)}
        >
          <ChevronRightIcon />
        </button>
        <span className="gf-cell-content">
          <span className="gf-group-key">{store.formatValue(resolved, node, value)}</span>
          <span className="gf-group-count">{formatCount(node.leafChildren ? node.leafChildren.length : 0)}</span>
        </span>
      </>
    );
  } else {
    content = (
      <>
        {column.isAutoGroup && node.kind === 'data' && <span className="gf-indent" style={{ width: (node.level + 1) * INDENT }} />}
        {props.toggle === 2 && (
          <button
            type="button"
            className={cx('gf-icon-button gf-toggle', expanded && 'gf-toggle-open')}
            tabIndex={-1}
            aria-expanded={expanded}
            aria-label={expanded ? text.collapseDetail : text.expandDetail}
            onClick={() => store.setDetailExpanded(node.id, !expanded)}
          >
            <ChevronRightIcon />
          </button>
        )}
        {props.toggle === 1 && <span className="gf-indent" style={{ width: INDENT }} />}
        <span className="gf-cell-content">{renderValue()}</span>
      </>
    );
  }

  return (
    <div
      role="gridcell"
      className={className}
      style={style}
      aria-colindex={column.index + 1}
      aria-selected={props.rangeClass !== '' ? true : undefined}
      data-col-id={column.colId}
      tabIndex={props.focused ? 0 : -1}
      title={tooltip}
    >
      {content}
      {props.fillHandle && <span className="gf-fill-handle" aria-hidden="true" />}
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* Row                                                                 */
/* ------------------------------------------------------------------ */

interface RowProps {
  store: GridStore;
  node: RowNode;
  /** Place among the rows that scroll; -1 for a row that stays in place. */
  rowIndex: number;
  ariaRowIndex: number;
  top: number;
  height: number;
  displayed: DisplayedColumns;
  resolved: ResolvedColumns;
  colStart: number;
  colEnd: number;
  selectState: 0 | 1 | 2;
  expanded: boolean;
  master: boolean;
  focusedColId: string | null;
  editingColId: string | null;
  editKey: string | null;
  rangeSig: string;
  fillSig: string;
  fillHandleColId: string | null;
  /** The column that carries the master/detail button, or null when the feature is off. */
  toggleColId: string | null;
  viewportWidth: number;
  hasColSpan: boolean;
  selectable: boolean;
  detailRenderer: ComponentType<DetailRendererProps> | undefined;
  cellVersion: number;
  renderVersion: number;
}

const Row = memo(function Row(props: RowProps): ReactElement {
  const { store, node, rowIndex, displayed, resolved } = props;
  const style: CSSProperties = { top: props.top, height: props.height };

  if (node.kind === 'detail') {
    const Detail = props.detailRenderer;
    return (
      <div
        role="row"
        className="gf-row gf-row-detail"
        style={style}
        aria-rowindex={props.ariaRowIndex}
        data-row-index={rowIndex}
        data-row-id={node.id}
      >
        <div
          role="gridcell"
          className="gf-detail"
          aria-colspan={displayed.all.length}
          style={{ width: props.viewportWidth > 0 ? props.viewportWidth : '100%' }}
        >
          {Detail && node.master ? (
            <Detail data={node.data} node={node.master} api={store} context={store.getOption('context')} />
          ) : null}
        </div>
      </div>
    );
  }

  const options = store.getOptions();
  const rowParams = { node, data: node.data, rowIndex, api: store, context: options.context };
  let className = cx(
    'gf-row',
    node.kind === 'group' ? 'gf-row-group' : rowIndex % 2 === 1 && 'gf-row-odd',
    props.selectState === 2 && 'gf-row-selected',
    node.kind === 'total' && 'gf-row-total'
  );
  if (options.getRowClass) {
    const extra = options.getRowClass(rowParams);
    if (extra) className += ` ${Array.isArray(extra) ? extra.join(' ') : extra}`;
  }
  if (options.rowClassRules) {
    for (const name of Object.keys(options.rowClassRules)) {
      if (options.rowClassRules[name]!(rowParams)) className += ` ${name}`;
    }
  }
  const rowStyle = options.getRowStyle?.(rowParams);
  const segments = parseSignature(props.rangeSig);
  const fillSegments = parseSignature(props.fillSig);
  // The first column without a total of its own has room for the name of the row.
  const totalColId =
    node.kind === 'total'
      ? displayed.all.find((c) => !c.isSelection && !(c.colId in node.aggData!))?.colId
      : undefined;

  const renderSection = (columns: Column[], from: number, to: number): ReactNode[] => {
    const cells: ReactNode[] = [];
    const draw = (column: Column, width: number, covered: Column[] = [column]) => {
      const toggle: 0 | 1 | 2 =
        props.toggleColId === column.colId && node.kind === 'data' ? (props.master ? 2 : 1) : 0;
      cells.push(
        <Cell
          key={column.colId}
          store={store}
          resolved={resolved.byId.get(column.colId)!}
          column={column}
          node={node}
          rowIndex={rowIndex}
          left={column.left}
          width={width}
          focused={props.focusedColId === column.colId}
          editing={props.editingColId === column.colId}
          editKey={props.editingColId === column.colId ? props.editKey : null}
          rangeClass={rangeClass(segments, column.index, 'range')}
          fillClass={rangeClass(fillSegments, column.index, 'fill')}
          fillHandle={covered.some((c) => c.colId === props.fillHandleColId)}
          selectState={column.isSelection ? props.selectState : 0}
          expanded={column.isAutoGroup || toggle === 2 ? props.expanded : false}
          toggle={toggle}
          totalLabel={totalColId === column.colId}
          cellVersion={props.cellVersion}
          renderVersion={props.renderVersion}
        />
      );
    };

    for (let i = from; i <= to; i++) {
      const column = columns[i]!;
      let width = column.width;
      if (props.hasColSpan && column.def.colSpan && node.kind === 'data') {
        const span = Math.min(
          columns.length - i,
          Math.max(1, Math.floor(column.def.colSpan(store.getCellParams(node, column.colId)!) || 1))
        );
        for (let k = 1; k < span; k++) width += columns[i + k]!.width;
        draw(column, width, columns.slice(i, i + span));
        i += span - 1;
        continue;
      }
      draw(column, width);
    }

    // The focused and edited cells stay drawn when their column scrolls out of view,
    // so keyboard focus and a half-typed value are never lost.
    for (const colId of [props.focusedColId, props.editingColId]) {
      if (colId === null) continue;
      const index = columns.findIndex((c) => c.colId === colId);
      if (index !== -1 && (index < from || index > to) && !cells.some((c) => (c as ReactElement).key === colId)) {
        draw(columns[index]!, columns[index]!.width);
      }
    }
    return cells;
  };

  return (
    <div
      role="row"
      className={className}
      style={rowStyle ? { ...(rowStyle as CSSProperties), ...style } : style}
      aria-rowindex={props.ariaRowIndex}
      aria-selected={props.selectable ? props.selectState === 2 : undefined}
      aria-expanded={node.kind === 'group' || props.master ? props.expanded : undefined}
      aria-level={node.level > 0 || node.kind === 'group' ? node.level + 1 : undefined}
      data-row-index={rowIndex === -1 ? undefined : rowIndex}
      data-row-id={node.id}
    >
      {displayed.left.length > 0 && (
        <div className="gf-pinned gf-pinned-left" style={{ width: displayed.leftWidth }}>
          {renderSection(displayed.left, 0, displayed.left.length - 1)}
        </div>
      )}
      <div className="gf-center" style={{ width: displayed.centerWidth }}>
        {renderSection(displayed.center, props.colStart, Math.min(props.colEnd, displayed.center.length - 1))}
      </div>
      {displayed.right.length > 0 && (
        <div className="gf-pinned gf-pinned-right" style={{ width: displayed.rightWidth }}>
          {renderSection(displayed.right, 0, displayed.right.length - 1)}
        </div>
      )}
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* Rows that stay in place                                             */
/* ------------------------------------------------------------------ */

/** The rows kept under the header or at the bottom. They are drawn as other rows are, but only to be read. */
export function PinnedRows({
  store,
  side,
  range,
  offset,
  firstAriaRowIndex,
  hasColSpan,
}: {
  store: GridStore;
  side: 'top' | 'bottom';
  range: RenderRange;
  /** How far from the edge the rows stay, to clear the header. */
  offset: number;
  firstAriaRowIndex: number;
  hasColSpan: boolean;
}): ReactElement | null {
  const rows = store.getPinnedRows(side);
  if (rows.length === 0) return null;
  const layout = store.getPinnedLayout(side);
  return (
    <div
      className={`gf-pinned-rows gf-pinned-rows-${side}`}
      role="rowgroup"
      style={{ height: layout.totalHeight, [side]: offset }}
    >
      {rows.map((node, i) => (
        <Row
          key={node.id}
          store={store}
          node={node}
          rowIndex={-1}
          ariaRowIndex={firstAriaRowIndex + i}
          top={layout.top(i)}
          height={layout.height(i)}
          displayed={store.getDisplayedColumns()}
          resolved={store.getResolved()}
          colStart={range.colStart}
          colEnd={range.colEnd}
          selectState={0}
          expanded={false}
          master={false}
          focusedColId={null}
          editingColId={null}
          editKey={null}
          rangeSig=""
          fillSig=""
          fillHandleColId={null}
          toggleColId={null}
          viewportWidth={0}
          hasColSpan={hasColSpan}
          selectable={false}
          detailRenderer={undefined}
          cellVersion={store.getCellVersion()}
          renderVersion={store.getRenderVersion()}
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Body                                                                */
/* ------------------------------------------------------------------ */

interface BodyProps {
  store: GridStore;
  range: RenderRange;
  viewportRef: RefObject<HTMLDivElement | null>;
  viewportWidth: number;
  /** Height of the header and the pinned rows under it, which cover the top of the view. */
  topInset: number;
  /** Height of the pinned rows that cover the bottom of the view. */
  bottomInset: number;
  /** Rows above the body, so `aria-rowindex` counts from the top of the grid. */
  rowsAbove: number;
  hasColSpan: boolean;
  detailRenderer: ComponentType<DetailRendererProps> | undefined;
  requestCellFocus: () => void;
}

const INTERACTIVE = 'input, textarea, select, button, a[href], [contenteditable="true"]';

export function Body(props: BodyProps): ReactElement {
  const { store, range, viewportRef } = props;
  const bodyRef = useRef<HTMLDivElement>(null);
  /** What the drag under way does with each cell it reaches, or null when there is none. */
  const dragTo = useRef<((cell: CellPosition) => void) | null>(null);
  const skipClick = useRef(false);
  /** The cell the fill handle has been dragged to. */
  const [fillTo, setFillTo] = useState<CellPosition | null>(null);

  const rows = store.getRows();
  const layout = store.getRowLayout();
  const displayed = store.getDisplayedColumns();
  const resolved = store.getResolved();
  const focus = store.getFocusedCell();
  const editing = store.getEditingCell();
  const selected = store.getSelectedIdSet();
  const settings = store.getSelectionSettings();
  const ranges = store.getCellRanges();
  const cellVersion = store.getCellVersion();
  const renderVersion = store.getRenderVersion();
  const cellSelection = !!store.getOption('cellSelection');
  const masterDetail = !!store.getOption('masterDetail');
  const canFill = cellSelection && !!store.getOption('fillHandle') && !editing;

  const bounds = useMemo(() => {
    // One selected cell is shown by the focus ring alone.
    const only = ranges.length === 1 ? ranges[0]! : null;
    if (only && only.startRow === only.endRow && only.startColId === only.endColId) return [];
    const list: RangeBounds[] = [];
    for (const r of ranges) {
      const b = rangeBounds(r, displayed);
      if (b) list.push(b);
    }
    return list;
  }, [ranges, displayed]);

  const fillBounds = useMemo(() => {
    const target = fillTo ? store.getFillRange(fillTo.rowIndex, fillTo.colId) : null;
    const b = target ? rangeBounds(target, displayed) : null;
    return b ? [b] : [];
  }, [store, fillTo, ranges, displayed]);

  // The handle sits on the last cell of the range, when the range has a column that can be edited.
  const fillCorner = useMemo(() => {
    if (!canFill || ranges.length !== 1) return null;
    const b = rangeBounds(ranges[0]!, displayed);
    if (!b || !displayed.all.slice(b.left, b.right + 1).some((c) => c.def.editable)) return null;
    return { rowIndex: Math.min(b.bottom, rows.length - 1), colId: displayed.all[b.right]!.colId };
  }, [canFill, ranges, displayed, rows.length]);

  const toggleColId = useMemo(() => {
    if (!masterDetail) return null;
    const marked = displayed.all.find((c) => c.def.showDetailToggle);
    return (marked ?? displayed.all.find((c) => !c.isSelection && !c.isAutoGroup))?.colId ?? null;
  }, [masterDetail, displayed]);

  /* ---------------- which rows to draw ---------------- */

  const indexes: number[] = [];
  for (let i = range.rowStart; i <= range.rowEnd && i < rows.length; i++) indexes.push(i);
  const keep = (index: number) => {
    if (index >= 0 && index < rows.length && (index < range.rowStart || index > range.rowEnd) && !indexes.includes(index)) {
      indexes.push(index);
    }
  };
  if (focus) keep(focus.rowIndex);
  const editingIndex = editing ? store.getRowIndex(editing.rowId) : -1;
  if (editing) keep(editingIndex);

  /* ---------------- pointer handling, delegated from the cells ---------------- */

  const cellAt = (target: EventTarget | null): { rowIndex: number; colId: string; el: HTMLElement } | null => {
    if (!(target instanceof Element)) return null;
    const el = target.closest<HTMLElement>('.gf-cell, .gf-detail');
    if (!el || !el.classList.contains('gf-cell')) return null;
    const rowEl = el.closest<HTMLElement>('.gf-row');
    // A grid inside a detail row has rows of its own; those are not ours.
    if (!rowEl || rowEl.parentElement !== bodyRef.current) return null;
    const colId = el.dataset.colId;
    const rowIndex = Number(rowEl.dataset.rowIndex);
    return colId === undefined || Number.isNaN(rowIndex) ? null : { rowIndex, colId, el };
  };

  const isInteractive = (target: EventTarget | null, cell: HTMLElement): boolean => {
    if (!(target instanceof Element)) return false;
    const control = target.closest(INTERACTIVE);
    return !!control && cell.contains(control);
  };

  /** Follows the pointer from cell to cell, scrolling at the edges, until the button is let go. */
  const startDrag = (
    event: ReactMouseEvent,
    onCell: (cell: CellPosition) => void,
    onEnd?: (released: boolean, event: MouseEvent) => void
  ): (() => void) | undefined => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    dragTo.current = onCell;
    const origin = { x: event.clientX, y: event.clientY };
    let x = origin.x;
    let y = origin.y;
    let moved = false;
    let frame = 0;
    // A drag inside a pinned section scrolls sideways only once it has left that section.
    let inCenter = false;

    let last = performance.now();
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      // By the clock, not by the frame, so a slow computer and a fast screen scroll alike.
      const elapsed = Math.min(Math.max(now - last, 0), 100);
      last = now;
      if (!moved) return;
      const rect = viewport.getBoundingClientRect();
      const d = store.getDisplayedColumns();
      const edge = 24;
      const speed = 1.1 * elapsed;
      // The part of the viewport that shows cells, without its scrollbars.
      const right = rect.left + viewport.clientLeft + viewport.clientWidth;
      const bottom = rect.top + viewport.clientTop + viewport.clientHeight - props.bottomInset;
      const centerLeft = rect.left + d.leftWidth;
      const centerRight = right - d.rightWidth;
      if (origin.x < centerLeft) inCenter ||= x >= centerLeft + edge;
      else if (origin.x > centerRight) inCenter ||= x <= centerRight - edge;
      else inCenter = true;
      // A drag may begin beside an edge. It scrolls that way only once it has clearly gone that way,
      // or when the pointer is at the end of the window and can go no further.
      const goneUp = origin.y - y > edge || (y <= 0 && y < origin.y);
      const goneDown = y - origin.y > edge || (y >= window.innerHeight - 1 && y > origin.y);
      const goneLeft = origin.x - x > edge || (x <= 0 && x < origin.x);
      const goneRight = x - origin.x > edge || (x >= window.innerWidth - 1 && x > origin.x);
      let dx = 0;
      let dy = 0;
      if (goneUp && y < rect.top + props.topInset + edge) dy = -speed;
      else if (goneDown && y > bottom - edge) dy = speed;
      if (inCenter && goneLeft && x < centerLeft + edge) dx = -speed;
      else if (inCenter && goneRight && x > centerRight - edge) dx = speed;
      if (dx === 0 && dy === 0) return;
      // Near an edge: scroll, and carry on to whatever cell is now under the pointer.
      const { scrollLeft } = viewport;
      viewport.scrollBy(dx, dy);
      const scrolledX = viewport.scrollLeft !== scrollLeft;
      const px = scrolledX
        ? Math.min(Math.max(x, centerLeft + 2), centerRight - 2)
        : Math.min(Math.max(x, rect.left + 2), right - 2);
      const py = Math.min(Math.max(y, rect.top + props.topInset + 2), bottom - 2);
      const cell = cellAt(document.elementFromPoint(px, py));
      if (cell) onCell(cell);
    };

    const onMove = (e: MouseEvent) => {
      // The button was let go where the page could not see it, in another window for example.
      if ((e.buttons & 1) === 0) {
        stop();
        onEnd?.(false, e);
        return;
      }
      x = e.clientX;
      y = e.clientY;
      if (!moved && (Math.abs(x - origin.x) > 4 || Math.abs(y - origin.y) > 4)) moved = true;
    };
    const stop = () => {
      dragTo.current = null;
      cancelAnimationFrame(frame);
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    const onUp = (e: MouseEvent) => {
      stop();
      onEnd?.(true, e);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    frame = requestAnimationFrame(tick);
    return stop;
  };

  const startDragSelect = (event: ReactMouseEvent) => {
    startDrag(event, (cell) => store.extendRangeTo(cell.rowIndex, cell.colId));
  };

  const startDragFill = (event: ReactMouseEvent) => {
    // Keeps the browser from selecting text, and the focus where it is.
    event.preventDefault();
    let target: CellPosition | null = null;
    const allowClicks = () => setTimeout(() => (skipClick.current = false));
    document.addEventListener('mouseup', allowClicks, { once: true });
    const finish = () => {
      setFillTo(null);
      document.removeEventListener('keydown', onKey, true);
    };
    const stop = startDrag(
      event,
      ({ rowIndex, colId }) => {
        if (target && target.rowIndex === rowIndex && target.colId === colId) return;
        target = { rowIndex, colId };
        setFillTo(target);
        // Coming back and letting go over the cell the drag began in is not a click on that cell.
        skipClick.current = true;
      },
      (released, e) => {
        finish();
        if (!released) allowClicks();
        else if (target) {
          store.fillRangeTo(target.rowIndex, target.colId, { series: !e.ctrlKey && !e.metaKey });
        }
        props.requestCellFocus();
      }
    );
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Escape gives up the fill, and only that: the range stays selected.
      e.preventDefault();
      e.stopPropagation();
      stop?.();
      finish();
    };
    document.addEventListener('keydown', onKey, true);
  };

  const onMouseDown = (event: ReactMouseEvent) => {
    if (event.button !== 0) return;
    const cell = cellAt(event.target);
    if (!cell) return;
    if (event.target instanceof Element && event.target.classList.contains('gf-fill-handle')) {
      startDragFill(event);
      return;
    }
    const current = store.getEditingCell();
    if (current && current.colId === cell.colId && store.getRowIndex(current.rowId) === cell.rowIndex) return;
    if (store.getColumn(cell.colId)?.def.suppressNavigable) return;

    const interactive = isInteractive(event.target, cell.el);
    if (event.shiftKey && cellSelection && store.getFocusedCell()) {
      // Keeps the browser from selecting text between the two cells.
      event.preventDefault();
      store.extendRangeTo(cell.rowIndex, cell.colId);
    } else if ((event.ctrlKey || event.metaKey) && cellSelection) {
      store.addRangeAt(cell.rowIndex, cell.colId);
    } else {
      store.setFocusedCell(cell.rowIndex, cell.colId);
    }
    if (cellSelection && !interactive) startDragSelect(event);
  };

  const onMouseOver = (event: ReactMouseEvent) => {
    if (!dragTo.current) return;
    const cell = cellAt(event.target);
    if (cell) dragTo.current(cell);
  };

  const fire = (
    cellEvent: 'onCellClicked' | 'onCellDoubleClicked',
    rowEvent: 'onRowClicked' | 'onRowDoubleClicked',
    node: RowNode,
    cell: { rowIndex: number; colId: string },
    event: ReactMouseEvent
  ) => {
    const onCell = store.getOption(cellEvent);
    if (onCell) {
      const params = store.getCellParams(node, cell.colId);
      if (params) onCell({ ...params, rowIndex: cell.rowIndex, event });
    }
    store.getOption(rowEvent)?.({
      node,
      data: node.data,
      rowIndex: cell.rowIndex,
      event,
      api: store,
      context: store.getOption('context'),
    });
  };

  const onClick = (event: ReactMouseEvent) => {
    if (skipClick.current) return;
    const cell = cellAt(event.target);
    const node = cell ? rows[cell.rowIndex] : undefined;
    if (!cell || !node) return;
    fire('onCellClicked', 'onRowClicked', node, cell, event);
    if (isInteractive(event.target, cell.el)) return;
    if (settings?.enableClickSelection) {
      store.selectRowAt(cell.rowIndex, { range: event.shiftKey, toggle: event.ctrlKey || event.metaKey });
    }
    if (store.getOption('singleClickEdit') && node.kind === 'data') {
      const column = store.getColumn(cell.colId);
      if (column && !isBooleanColumn(column.def)) store.startEditing(cell.rowIndex, cell.colId);
    }
  };

  const onDoubleClick = (event: ReactMouseEvent) => {
    const cell = cellAt(event.target);
    const node = cell ? rows[cell.rowIndex] : undefined;
    if (!cell || !node) return;
    fire('onCellDoubleClicked', 'onRowDoubleClicked', node, cell, event);
    if (isInteractive(event.target, cell.el)) return;
    if (node.kind === 'group') {
      store.setGroupExpanded(node, !store.isGroupExpanded(node));
      return;
    }
    const column = store.getColumn(cell.colId);
    if (column && !isBooleanColumn(column.def)) store.startEditing(cell.rowIndex, cell.colId);
  };

  /* ---------------- rows ---------------- */

  return (
    <div
      ref={bodyRef}
      className={cx('gf-body', fillTo && 'gf-body-filling')}
      role="rowgroup"
      style={{ height: layout.totalHeight }}
      onMouseDown={onMouseDown}
      onMouseOver={onMouseOver}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
    >
      {indexes.map((index) => {
        const node = rows[index]!;
        const isGroup = node.kind === 'group';
        let selectState: 0 | 1 | 2 = 0;
        if (settings) {
          if (isGroup) {
            const state = settings.checkboxes ? store.getGroupSelectionState(node) : 'none';
            selectState = state === 'all' ? 2 : state === 'some' ? 1 : 0;
          } else if (selected.has(node.id)) {
            selectState = 2;
          }
        }
        const master = masterDetail && node.kind === 'data' && store.isRowMaster(node);
        return (
          <Row
            key={node.id}
            store={store}
            node={node}
            rowIndex={index}
            ariaRowIndex={props.rowsAbove + index + 1}
            top={layout.top(index)}
            height={layout.height(index)}
            displayed={displayed}
            resolved={resolved}
            colStart={range.colStart}
            colEnd={range.colEnd}
            selectState={selectState}
            expanded={isGroup ? store.isGroupExpanded(node) : master && store.isDetailExpanded(node.id)}
            master={master}
            focusedColId={focus && focus.rowIndex === index ? focus.colId : null}
            editingColId={editing && editingIndex === index ? editing.colId : null}
            editKey={editing && editingIndex === index ? editing.initialKey : null}
            rangeSig={bounds.length > 0 ? rangeSignature(bounds, index) : ''}
            fillSig={fillBounds.length > 0 ? rangeSignature(fillBounds, index) : ''}
            fillHandleColId={fillCorner && fillCorner.rowIndex === index ? fillCorner.colId : null}
            toggleColId={toggleColId}
            viewportWidth={props.viewportWidth}
            hasColSpan={props.hasColSpan}
            selectable={!!settings}
            detailRenderer={props.detailRenderer}
            cellVersion={cellVersion}
            renderVersion={renderVersion}
          />
        );
      })}
    </div>
  );
}
