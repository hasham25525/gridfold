/**
 * Reads the public types of the packages and turns them into reference pages. The one-line comments
 * in `packages/core/src/types.ts` are the reference documentation, so the pages never drift from the
 * code: an option that is added there appears here on the next build.
 *
 * It reads only what those files use: `export interface` blocks whose members carry `/** … *\/`
 * comments, grouped by plain `/* group *\/` or `// group` comments, and `export type` lines.
 */

export interface Member {
  name: string;
  optional: boolean;
  /** Functions written as methods: `getColumn(colId: string): Column | null`. */
  method: boolean;
  /** For a property its type; for a method its whole signature. */
  signature: string;
  doc: string;
  group: string | null;
}

export interface Interface {
  name: string;
  doc: string;
  /** What comes after `extends`, as written. */
  base: string | null;
  members: Member[];
}

export interface TypeAlias {
  name: string;
  doc: string;
  definition: string;
}

function cleanDoc(comment: string): string {
  return comment
    .replace(/^\/\*\*?/, '')
    .replace(/\*\/$/, '')
    .split('\n')
    .map((line) => line.replace(/^\s*\*?\s?/, '').trim())
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function squeeze(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/^\| /, '')
    .replace(/\( /g, '(')
    .replace(/ \)/g, ')')
    .trim();
}

/** Index of the brace that closes the one at `open`, skipping strings and comments. */
function closingBrace(source: string, open: number): number {
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    const ch = source[i]!;
    if (ch === '/' && source[i + 1] === '*') {
      i = source.indexOf('*/', i + 2) + 1;
    } else if (ch === '/' && source[i + 1] === '/') {
      i = source.indexOf('\n', i);
    } else if (ch === "'" || ch === '"' || ch === '`') {
      i++;
      while (i < source.length && source[i] !== ch) i += source[i] === '\\' ? 2 : 1;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) return i;
    }
    if (i < 0) break;
  }
  throw new Error('An interface is never closed');
}

function parseMembers(body: string): Member[] {
  const members: Member[] = [];
  let doc = '';
  let group: string | null = null;
  let i = 0;
  while (i < body.length) {
    const ch = body[i]!;
    if (/\s/.test(ch)) {
      i++;
    } else if (body.startsWith('/*', i)) {
      const end = body.indexOf('*/', i + 2) + 2;
      const comment = body.slice(i, end);
      if (comment.startsWith('/**')) doc = cleanDoc(comment);
      else group = cleanDoc(comment);
      i = end;
    } else if (body.startsWith('//', i)) {
      const end = body.indexOf('\n', i);
      group = body.slice(i + 2, end).trim();
      i = end + 1;
    } else {
      let depth = 0;
      let end = i;
      for (; end < body.length; end++) {
        const c = body[end]!;
        if (body.startsWith('/*', end)) {
          end = body.indexOf('*/', end + 2) + 1;
        } else if (c === "'" || c === '"') {
          end = body.indexOf(c, end + 1);
        } else if (c === '(' || c === '{' || c === '[') {
          depth++;
        } else if (c === ')' || c === '}' || c === ']') {
          depth--;
        } else if (c === ';' && depth === 0) {
          break;
        }
      }
      const text = body.slice(i, end);
      const head = /^(?:readonly\s+)?(['"]?)([\w$-]+)\1(\?)?\s*(<[^(]*>)?\s*([:(])/.exec(text);
      if (!head) throw new Error(`Cannot read the member that starts "${text.slice(0, 60)}"`);
      const method = head[5] === '(';
      members.push({
        name: head[2]!,
        optional: head[3] === '?',
        method,
        signature: squeeze(method ? text.replace(/^readonly\s+/, '') : text.slice(head[0].length)),
        doc,
        group,
      });
      doc = '';
      i = end + 1;
    }
  }
  return members;
}

export function parseInterfaces(source: string): Map<string, Interface> {
  const text = source.replace(/\r\n?/g, '\n');
  const found = new Map<string, Interface>();
  const start = /(\/\*\*(?:[^*]|\*(?!\/))*\*\/\n)?export interface (\w+)(?:<[^{]*?>)?(?:\s+extends\s+([^{]+?))?\s*\{/g;
  for (const match of text.matchAll(start)) {
    const open = match.index + match[0].length - 1;
    const close = closingBrace(text, open);
    found.set(match[2]!, {
      name: match[2]!,
      doc: match[1] ? cleanDoc(match[1].trim()) : '',
      base: match[3] ? squeeze(match[3]) : null,
      members: parseMembers(text.slice(open + 1, close)),
    });
  }
  return found;
}

export function parseTypeAliases(source: string): Map<string, TypeAlias> {
  const text = source.replace(/\r\n?/g, '\n');
  const found = new Map<string, TypeAlias>();
  const alias = /(\/\*\*(?:[^*]|\*(?!\/))*\*\/\n)?export type (\w+)(?:<.*?>)?\s*=\s*([\s\S]*?);\n/g;
  for (const match of text.matchAll(alias)) {
    found.set(match[2]!, {
      name: match[2]!,
      doc: match[1] ? cleanDoc(match[1].trim()) : '',
      definition: squeeze(match[3]!),
    });
  }
  return found;
}

/**
 * One interface laid over another, as `DataGridProps` is laid over `GridOptions`: a member of the
 * same name replaces the first one in its place, and a new member joins its group, or starts one.
 */
export function mergeMembers(base: Member[], over: Member[]): Member[] {
  // A member that is typed again keeps the description and the group it had, unless it brings its own.
  const merged = base.map((member) => {
    const again = over.find((o) => o.name === member.name);
    return again ? { ...again, doc: again.doc || member.doc, group: again.group ?? member.group } : member;
  });
  for (const member of over) {
    if (base.some((b) => b.name === member.name)) continue;
    let at = -1;
    merged.forEach((m, index) => {
      if (m.group === member.group) at = index;
    });
    if (at >= 0) merged.splice(at + 1, 0, member);
    else merged.push(member);
  }
  return merged;
}

export interface LocaleEntry {
  key: string;
  text: string;
  doc: string;
  group: string | null;
}

/** The keys of `LocaleText` with the English text the grid ships with. */
export function parseLocale(source: string): LocaleEntry[] {
  const text = source.replace(/\r\n?/g, '\n');
  const keys = parseInterfaces(text).get('LocaleText');
  if (!keys) throw new Error('LocaleText is missing from locale.ts');
  const start = text.indexOf('export const defaultLocaleText');
  const open = text.indexOf('{', start);
  const body = text.slice(open + 1, closingBrace(text, open));
  const english = new Map<string, string>();
  for (const match of body.matchAll(/^\s*(\w+):\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")\s*,?\s*$/gm)) {
    english.set(match[1]!, (match[2] ?? match[3] ?? '').replace(/\\(['"\\])/g, '$1'));
  }
  return keys.members.map((member) => {
    if (!english.has(member.name)) throw new Error(`defaultLocaleText has no text for "${member.name}"`);
    return { key: member.name, text: english.get(member.name)!, doc: member.doc, group: member.group };
  });
}

export interface ThemeToken {
  name: string;
  value: string;
  group: string | null;
}

/** The custom properties declared in the first rule of the grid's stylesheet, with their light values. */
export function parseThemeTokens(css: string): ThemeToken[] {
  const text = css.replace(/\r\n?/g, '\n');
  const start = text.indexOf(':where(.gf-grid, .gf-popover-root) {');
  if (start < 0) throw new Error('The theme block is missing from styles.css');
  const body = text.slice(text.indexOf('{', start) + 1, text.indexOf('\n}', start));
  const tokens: ThemeToken[] = [];
  let group: string | null = null;
  for (const line of body.split('\n')) {
    const comment = /^\s*\/\*\s*(.+?)\s*\*\/\s*$/.exec(line);
    const token = /^\s*(--gf-[\w-]+):\s*(.+?);\s*$/.exec(line);
    if (comment) group = comment[1]!;
    else if (token) tokens.push({ name: token[1]!, value: token[2]!, group });
  }
  return tokens;
}
