import { describe, expect, it } from 'vitest';
import { mergeMembers, parseInterfaces, parseLocale, parseThemeTokens, parseTypeAliases } from '../app/site/reference';

const SOURCE = `
import type { Other } from './other';

/** A row as the grid sees it. */
export interface Row<TData = any> extends Base<TData> {
  /* identity */
  /** Stable id. */
  readonly id: string;
  kind: 'data' | 'group';

  /* values */
  /**
   * The row's data.
   * Undefined for group rows.
   */
  data?: TData;
  /** Reads a value; \`colId\` names the column. */
  getValue: (colId: string) => unknown;
  /** Options of the row's own filter. */
  params?: {
    /** Not a member of Row. */
    inner: boolean;
    other: { deep: string };
  };
  // events
  /** Called when the row's opened. */
  onOpen?: (event: { row: Row<TData>; open: boolean }) => void;
  /** Moves the row. */
  moveTo(index: number, options?: { animate?: boolean }): void;
  /** Reads the row at a place. */
  getAt<K extends keyof TData>(key: K): TData[K];
}

export interface Empty {}

interface NotExported {
  hidden: string;
}

/** The side a column sits on. */
export type Side = 'left' | 'right' | null;
export type Compare<TData = any, TValue = any> = (
  a: TValue,
  b: TValue
) => number;
export type Model = Record<string, { a: string }>;
`;

describe('reading interfaces', () => {
  const row = parseInterfaces(SOURCE).get('Row')!;
  const member = (name: string) => row.members.find((item) => item.name === name)!;

  it('finds each exported interface with its description and what it extends', () => {
    const found = parseInterfaces(SOURCE);
    expect([...found.keys()]).toEqual(['Row', 'Empty']);
    expect(row.doc).toBe('A row as the grid sees it.');
    expect(row.base).toBe('Base<TData>');
    expect(found.get('Empty')).toMatchObject({ members: [], base: null });
  });

  it('lists the members of the interface itself, not of the objects inside them', () => {
    expect(row.members.map((item) => item.name)).toEqual(['id', 'kind', 'data', 'getValue', 'params', 'onOpen', 'moveTo', 'getAt']);
  });

  it('reads the type, whether a member is optional, and its description', () => {
    expect(member('id')).toMatchObject({ signature: 'string', optional: false, method: false, doc: 'Stable id.' });
    expect(member('kind')).toMatchObject({ signature: "'data' | 'group'", doc: '' });
    expect(member('data')).toMatchObject({ signature: 'TData', optional: true });
    expect(member('getValue').signature).toBe('(colId: string) => unknown');
  });

  it('joins a description that runs over several lines', () => {
    expect(member('data').doc).toBe("The row's data. Undefined for group rows.");
  });

  it('is not thrown by an apostrophe in a description', () => {
    expect(member('onOpen')).toMatchObject({ doc: "Called when the row's opened.", optional: true });
    expect(member('moveTo').doc).toBe('Moves the row.');
  });

  it('reads a method with its whole signature', () => {
    expect(member('moveTo')).toMatchObject({
      method: true,
      signature: 'moveTo(index: number, options?: { animate?: boolean }): void',
    });
    expect(member('getAt')).toMatchObject({ method: true, signature: 'getAt<K extends keyof TData>(key: K): TData[K]' });
  });

  it('puts members under the last group written above them', () => {
    expect(row.members.map((item) => item.group)).toEqual([
      'identity', 'identity', 'values', 'values', 'values', 'events', 'events', 'events',
    ]);
  });
});

describe('reading named types', () => {
  const found = parseTypeAliases(SOURCE);

  it('finds each with its definition and description', () => {
    expect([...found.keys()]).toEqual(['Side', 'Compare', 'Model']);
    expect(found.get('Side')).toEqual({ name: 'Side', doc: 'The side a column sits on.', definition: "'left' | 'right' | null" });
    expect(found.get('Model')!.definition).toBe('Record<string, { a: string }>');
  });

  it('reads one with defaults in its parameters, and puts several lines on one', () => {
    expect(found.get('Compare')!.definition).toBe('(a: TValue, b: TValue) => number');
  });
});

describe('laying one interface over another', () => {
  const base = parseInterfaces(`export interface A {
  /* first */
  /** The columns. */
  columns: string[];
  /** The rows. */
  rows: string[];
  /* second */
  /** The end. */
  end: boolean;
}`).get('A')!.members;
  const over = parseInterfaces(`export interface A {
  columns: number[];
  /* first */
  /** Added here. */
  extra: string;
  /* third */
  /** New group. */
  last: string;
}`).get('A')!.members;
  const merged = mergeMembers(base, over);

  it('takes the new type and keeps the description it had', () => {
    expect(merged.find((item) => item.name === 'columns')).toMatchObject({
      signature: 'number[]',
      doc: 'The columns.',
      group: 'first',
    });
  });

  it('adds a new member at the end of its group, and a new group at the end', () => {
    expect(merged.map((item) => item.name)).toEqual(['columns', 'rows', 'extra', 'end', 'last']);
  });
});

describe('reading the text of the grid', () => {
  it('pairs each key with its English text, description and group', () => {
    const entries = parseLocale(`export interface LocaleText {
  // overlays
  noRows: string;
  /** \`{count}\` is the number of rows. */
  rows: string;
  // menus
  quote: string;
}

export const defaultLocaleText: LocaleText = {
  noRows: 'No rows to show',
  rows: '{count} rows',
  quote: 'It\\'s "here"',
};`);
    expect(entries).toEqual([
      { key: 'noRows', text: 'No rows to show', doc: '', group: 'overlays' },
      { key: 'rows', text: '{count} rows', doc: '`{count}` is the number of rows.', group: 'overlays' },
      { key: 'quote', text: 'It\'s "here"', doc: '', group: 'menus' },
    ]);
  });

  it('says so when a key has no text', () => {
    expect(() => parseLocale('export interface LocaleText {\n  a: string;\n}\nexport const defaultLocaleText: LocaleText = {\n};')).toThrow(/"a"/);
  });
});

describe('reading the theme', () => {
  it('lists the custom properties of the first rule, by group', () => {
    const tokens = parseThemeTokens(`/* intro */
:where(.gf-grid, .gf-popover-root) {
  color-scheme: light;

  /* Paper and ink */
  --gf-bg: #ffffff;
  --gf-header-bg: var(--gf-bg);

  /* Shape */
  --gf-shadow: 0 1px 2px rgba(28, 35, 51, 0.1), 0 10px 28px -6px rgba(28, 35, 51, 0.22);
}

:where(.gf-grid[data-gf-theme='dark']) {
  --gf-bg: #151923;
}`);
    expect(tokens).toEqual([
      { name: '--gf-bg', value: '#ffffff', group: 'Paper and ink' },
      { name: '--gf-header-bg', value: 'var(--gf-bg)', group: 'Paper and ink' },
      { name: '--gf-shadow', value: '0 1px 2px rgba(28, 35, 51, 0.1), 0 10px 28px -6px rgba(28, 35, 51, 0.22)', group: 'Shape' },
    ]);
  });
});
