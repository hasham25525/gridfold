import type { AggFuncName, Comparator, RowNode, SortItem } from './types';
import { GROUP_COLUMN_ID } from './types';
import { defaultComparator, isBlank, toKey, toNumber } from './utils';

const SEPARATOR = '\u001f';

export interface GroupColumn<TData = any> {
  colId: string;
  getValue: (node: RowNode<TData>) => unknown;
}

export interface AggColumn<TData = any> {
  colId: string;
  getValue: (node: RowNode<TData>) => unknown;
  aggregate: (values: unknown[], node: RowNode<TData>) => unknown;
}

export interface GroupTree<TData = any> {
  roots: RowNode<TData>[];
  byId: Map<string, RowNode<TData>>;
}

export const aggFunctions: Record<AggFuncName, (values: unknown[]) => unknown> = {
  sum(values) {
    let sum = 0;
    let any = false;
    for (const value of values) {
      const n = toNumber(value);
      if (n !== null) {
        sum += n;
        any = true;
      }
    }
    return any ? sum : null;
  },
  avg(values) {
    let sum = 0;
    let count = 0;
    for (const value of values) {
      const n = toNumber(value);
      if (n !== null) {
        sum += n;
        count++;
      }
    }
    return count ? sum / count : null;
  },
  min(values) {
    let result: unknown = null;
    for (const value of values) {
      if (isBlank(value)) continue;
      if (result === null || defaultComparator(value, result) < 0) result = value;
    }
    return result;
  },
  max(values) {
    let result: unknown = null;
    for (const value of values) {
      if (isBlank(value)) continue;
      if (result === null || defaultComparator(value, result) > 0) result = value;
    }
    return result;
  },
  count(values) {
    let count = 0;
    for (const value of values) if (!isBlank(value)) count++;
    return count;
  },
  first(values) {
    return values.length ? values[0] : null;
  },
  last(values) {
    return values.length ? values[values.length - 1] : null;
  },
};

/** Clears what a previous grouping wrote on the data rows. */
export function ungroup<TData>(leaves: RowNode<TData>[]): void {
  for (const leaf of leaves) {
    leaf.parent = null;
    leaf.level = 0;
  }
}

/**
 * Builds the group tree. Groups appear in the order their first row appears,
 * so sorted rows give sorted leaves inside every group.
 */
export function buildGroupTree<TData>(
  leaves: RowNode<TData>[],
  groupColumns: GroupColumn<TData>[],
  aggColumns: AggColumn<TData>[]
): GroupTree<TData> {
  const roots: RowNode<TData>[] = [];
  const byId = new Map<string, RowNode<TData>>();
  const depth = groupColumns.length;

  for (const leaf of leaves) {
    let parent: RowNode<TData> | null = null;
    let parentId = 'group';
    for (let level = 0; level < depth; level++) {
      const column = groupColumns[level]!;
      const value = column.getValue(leaf);
      const key = toKey(Array.isArray(value) ? value[0] : value);
      const id: string = `${parentId}${SEPARATOR}${column.colId}=${key}`;
      let group = byId.get(id);
      if (!group) {
        group = {
          id,
          kind: 'group',
          data: undefined,
          sourceIndex: -1,
          level,
          parent,
          key,
          keyValue: key === '' ? null : value,
          groupColId: column.colId,
          children: [],
          leafChildren: [],
          aggData: {},
        };
        byId.set(id, group);
        (parent ? parent.children! : roots).push(group);
      }
      group.leafChildren!.push(leaf);
      parent = group;
      parentId = id;
    }
    leaf.parent = parent;
    leaf.level = depth;
    parent!.children!.push(leaf);
  }

  if (aggColumns.length > 0) {
    for (const group of byId.values()) {
      const rows = group.leafChildren!;
      for (const column of aggColumns) {
        const values = new Array<unknown>(rows.length);
        for (let i = 0; i < rows.length; i++) values[i] = column.getValue(rows[i]!);
        group.aggData![column.colId] = column.aggregate(values, group);
      }
    }
  }

  return { roots, byId };
}

/**
 * Orders the groups at every level. A sort on the group column, or on the column a level is
 * grouped by, orders by key; a sort on an aggregated column orders by the aggregate.
 * `comparatorFor` gives the comparator for the keys of a level, when its column has one.
 */
export function sortGroups<TData>(
  tree: GroupTree<TData>,
  sortModel: SortItem[],
  comparatorFor?: (sortColId: string, groupColId: string) => Comparator<TData> | undefined
): void {
  if (sortModel.length === 0) return;

  const compare = (a: RowNode<TData>, b: RowNode<TData>): number => {
    for (const item of sortModel) {
      const direction = item.sort === 'desc' ? -1 : 1;
      let result = 0;
      if (item.colId === GROUP_COLUMN_ID || item.colId === a.groupColId) {
        const custom = comparatorFor?.(item.colId, a.groupColId!);
        // A comparator may read the row's data, which a group has none of, so it gets the first row of each.
        result = custom
          ? custom(a.keyValue, b.keyValue, a.leafChildren![0]!, b.leafChildren![0]!, direction === -1)
          : defaultComparator(a.keyValue, b.keyValue);
      } else if (a.aggData && b.aggData && item.colId in a.aggData) {
        result = defaultComparator(a.aggData[item.colId], b.aggData[item.colId]);
      }
      if (result !== 0) return direction * result;
    }
    return 0;
  };

  const sortLevel = (nodes: RowNode<TData>[]) => {
    if (nodes.length === 0 || nodes[0]!.kind !== 'group') return;
    const order = nodes.map((node, i) => ({ node, i }));
    order.sort((x, y) => compare(x.node, y.node) || x.i - y.i);
    for (let i = 0; i < order.length; i++) nodes[i] = order[i]!.node;
    for (const node of nodes) sortLevel(node.children!);
  };
  sortLevel(tree.roots);
}
