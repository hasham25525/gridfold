import { isBlank, toDateKey, toKey, toNumber } from './utils';

/** The tests a text filter can make. */
export type TextFilterType =
  | 'contains'
  | 'notContains'
  | 'equals'
  | 'notEqual'
  | 'startsWith'
  | 'endsWith'
  | 'blank'
  | 'notBlank';

/** The tests a number filter can make. */
export type NumberFilterType =
  | 'equals'
  | 'notEqual'
  | 'lessThan'
  | 'lessThanOrEqual'
  | 'greaterThan'
  | 'greaterThanOrEqual'
  | 'inRange'
  | 'blank'
  | 'notBlank';

/** The tests a date filter can make. */
export type DateFilterType = 'equals' | 'notEqual' | 'before' | 'after' | 'inRange' | 'blank' | 'notBlank';

export interface TextCondition {
  /** The test to make. */
  type: TextFilterType;
  /** The text to test against. Not needed for `blank` and `notBlank`. */
  filter?: string | null;
}

export interface NumberCondition {
  /** The test to make. */
  type: NumberFilterType;
  /** The number to test against, or the lower bound for `inRange`. */
  filter?: number | null;
  /** Upper bound, for `inRange`. */
  filterTo?: number | null;
}

export interface DateCondition {
  /** The test to make. */
  type: DateFilterType;
  /** `yyyy-mm-dd` */
  dateFrom?: string | null;
  /** `yyyy-mm-dd`, for `inRange`. */
  dateTo?: string | null;
}

/** How two conditions are joined. */
export type JoinOperator = 'AND' | 'OR';

export interface TextFilterModel {
  /** Marks this as the model of a text filter. */
  filterType: 'text';
  /** How the conditions are joined. Default `'AND'`. */
  operator?: JoinOperator;
  /** The conditions to test. */
  conditions: TextCondition[];
}

export interface NumberFilterModel {
  /** Marks this as the model of a number filter. */
  filterType: 'number';
  /** How the conditions are joined. Default `'AND'`. */
  operator?: JoinOperator;
  /** The conditions to test. */
  conditions: NumberCondition[];
}

export interface DateFilterModel {
  /** Marks this as the model of a date filter. */
  filterType: 'date';
  /** How the conditions are joined. Default `'AND'`. */
  operator?: JoinOperator;
  /** The conditions to test. */
  conditions: DateCondition[];
}

export interface SetFilterModel {
  /** Marks this as the model of a value-list filter. */
  filterType: 'set';
  /** Keys of the values to keep. The key of a blank value is ''. */
  values: string[];
}

export interface CustomFilterModel {
  /** Marks this as the model of a filter of your own. */
  filterType: 'custom';
  /** Whatever your filter needs. It is passed to `doesFilterPass`. */
  model: unknown;
}

/** What one column's filter is set to. */
export type ColumnFilterModel =
  | TextFilterModel
  | NumberFilterModel
  | DateFilterModel
  | SetFilterModel
  | CustomFilterModel;

/** The filter of every filtered column, by column id. */
export type FilterModel = Record<string, ColumnFilterModel>;

export interface SetFilterValue {
  /** The value as text. This is what a value-list filter model holds. */
  key: string;
  /** The text shown in the list. */
  label: string;
  /** The value itself. */
  value: unknown;
  /** Rows holding this value, among the rows the other filters let through. */
  count: number;
}

export type ValuePredicate = (value: unknown) => boolean;

const notBlank: ValuePredicate = (value) => !isBlank(value);

function compileTextCondition(condition: TextCondition, caseSensitive: boolean): ValuePredicate | null {
  if (condition.type === 'blank') return isBlank;
  if (condition.type === 'notBlank') return notBlank;
  const raw = condition.filter == null ? '' : String(condition.filter).trim();
  if (raw === '') return null;
  const needle = caseSensitive ? raw : raw.toLowerCase();
  const text = (value: unknown): string => {
    if (value == null) return '';
    const s = typeof value === 'string' ? value : value instanceof Date ? value.toISOString() : String(value);
    return caseSensitive ? s : s.toLowerCase();
  };
  switch (condition.type) {
    case 'contains':
      return (v) => text(v).includes(needle);
    case 'notContains':
      return (v) => !text(v).includes(needle);
    case 'equals':
      return (v) => text(v) === needle;
    case 'notEqual':
      return (v) => text(v) !== needle;
    case 'startsWith':
      return (v) => text(v).startsWith(needle);
    case 'endsWith':
      return (v) => text(v).endsWith(needle);
    default:
      return null;
  }
}

function compileNumberCondition(condition: NumberCondition): ValuePredicate | null {
  if (condition.type === 'blank') return (v) => toNumber(v) === null;
  if (condition.type === 'notBlank') return (v) => toNumber(v) !== null;
  const a = toNumber(condition.filter);
  if (a === null) return null;
  const test = (fn: (n: number) => boolean): ValuePredicate => (v) => {
    const n = toNumber(v);
    return n !== null && fn(n);
  };
  switch (condition.type) {
    case 'equals':
      return test((n) => n === a);
    case 'notEqual':
      // Blank cells are not equal to a number either.
      return (v) => toNumber(v) !== a;
    case 'lessThan':
      return test((n) => n < a);
    case 'lessThanOrEqual':
      return test((n) => n <= a);
    case 'greaterThan':
      return test((n) => n > a);
    case 'greaterThanOrEqual':
      return test((n) => n >= a);
    case 'inRange': {
      const b = toNumber(condition.filterTo);
      if (b === null) return null;
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      return test((n) => n >= lo && n <= hi);
    }
    default:
      return null;
  }
}

function compileDateCondition(condition: DateCondition): ValuePredicate | null {
  if (condition.type === 'blank') return (v) => toDateKey(v) === null;
  if (condition.type === 'notBlank') return (v) => toDateKey(v) !== null;
  const a = toDateKey(condition.dateFrom);
  if (a === null) return null;
  const test = (fn: (key: string) => boolean): ValuePredicate => (v) => {
    const key = toDateKey(v);
    return key !== null && fn(key);
  };
  switch (condition.type) {
    case 'equals':
      return test((k) => k === a);
    case 'notEqual':
      return (v) => toDateKey(v) !== a;
    case 'before':
      return test((k) => k < a);
    case 'after':
      return test((k) => k > a);
    case 'inRange': {
      const b = toDateKey(condition.dateTo);
      if (b === null) return null;
      const lo = a < b ? a : b;
      const hi = a < b ? b : a;
      return test((k) => k >= lo && k <= hi);
    }
    default:
      return null;
  }
}

function join(predicates: (ValuePredicate | null)[], operator: JoinOperator | undefined): ValuePredicate | null {
  const active = predicates.filter((p): p is ValuePredicate => p !== null);
  if (active.length === 0) return null;
  if (active.length === 1) return active[0]!;
  if (operator === 'OR') return (v) => active.some((p) => p(v));
  return (v) => active.every((p) => p(v));
}

/**
 * Turns a column's filter model into a test on the cell value.
 * Returns null when the model filters nothing, for example while a condition is still empty.
 */
export function compileFilter(
  model: ColumnFilterModel,
  options: { caseSensitive?: boolean } = {}
): ValuePredicate | null {
  switch (model.filterType) {
    case 'text':
      return join(
        model.conditions.map((c) => compileTextCondition(c, !!options.caseSensitive)),
        model.operator
      );
    case 'number':
      return join(model.conditions.map(compileNumberCondition), model.operator);
    case 'date':
      return join(model.conditions.map(compileDateCondition), model.operator);
    case 'set': {
      const keys = new Set(model.values);
      return (value) => {
        if (Array.isArray(value)) {
          if (value.length === 0) return keys.has('');
          for (const item of value) if (keys.has(toKey(item))) return true;
          return false;
        }
        return keys.has(toKey(value));
      };
    }
    default:
      return null;
  }
}

/** True when the model would filter rows. */
export function isFilterActive(model: ColumnFilterModel | null | undefined): boolean {
  if (!model) return false;
  if (model.filterType === 'custom') return model.model != null;
  return compileFilter(model) !== null;
}

/**
 * Reads what a user typed into a number filter box:
 * `120`, `>100`, `>=100`, `<5`, `<=5`, `!=3`, `=3`, `10..20`. Commas between digits are ignored.
 */
export function parseNumberExpression(text: string): NumberCondition | null {
  const input = text.replace(/,/g, '').trim();
  if (input === '') return null;
  const range = /^(-?\d*\.?\d+)\s*(?:\.\.|to)\s*(-?\d*\.?\d+)$/i.exec(input);
  if (range) return { type: 'inRange', filter: Number(range[1]), filterTo: Number(range[2]) };
  const match = /^(>=|<=|!=|<>|>|<|=)?\s*(-?\d*\.?\d+(?:e[+-]?\d+)?)$/i.exec(input);
  if (!match) return null;
  const value = Number(match[2]);
  if (Number.isNaN(value)) return null;
  const types: Record<string, NumberFilterType> = {
    '>': 'greaterThan',
    '>=': 'greaterThanOrEqual',
    '<': 'lessThan',
    '<=': 'lessThanOrEqual',
    '=': 'equals',
    '!=': 'notEqual',
    '<>': 'notEqual',
  };
  return { type: types[match[1] ?? '='] ?? 'equals', filter: value };
}

/** The reverse of `parseNumberExpression`, for showing a model in a filter box. */
export function formatNumberCondition(condition: NumberCondition | undefined): string {
  if (!condition || condition.filter == null) return '';
  const symbols: Partial<Record<NumberFilterType, string>> = {
    greaterThan: '>',
    greaterThanOrEqual: '>=',
    lessThan: '<',
    lessThanOrEqual: '<=',
    notEqual: '!=',
    equals: '',
  };
  if (condition.type === 'inRange') {
    return condition.filterTo == null ? '' : `${condition.filter}..${condition.filterTo}`;
  }
  const symbol = symbols[condition.type];
  return symbol === undefined ? '' : `${symbol}${condition.filter}`;
}
