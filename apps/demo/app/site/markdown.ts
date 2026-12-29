/**
 * Reads the small part of Markdown the documentation is written in. It has no dependencies, so the
 * pages build with nothing but the repository.
 *
 * Blocks: `##` and `###` headings, paragraphs, `-` and `1.` lists, fenced code, pipe tables,
 * `> [!NOTE]` callouts, and `{{name args}}` lines, which the site replaces with live parts.
 * Inline: `code`, **strong**, *emphasis*, [links](href), <kbd>keys</kbd> and {{badge Text}}.
 */

export type Inline =
  | { t: 'text'; v: string }
  | { t: 'code'; v: string }
  | { t: 'kbd'; v: string }
  | { t: 'badge'; v: string }
  | { t: 'strong'; c: Inline[] }
  | { t: 'em'; c: Inline[] }
  | { t: 'link'; href: string; c: Inline[] };

export type NoteKind = 'note' | 'tip' | 'warning';

export type Block =
  | { t: 'heading'; level: 2 | 3; id: string; text: string; c: Inline[] }
  | { t: 'p'; c: Inline[] }
  | { t: 'list'; ordered: boolean; items: Inline[][] }
  | { t: 'code'; lang: string; title: string | null; code: string }
  | { t: 'table'; head: Inline[][]; rows: Inline[][][] }
  | { t: 'note'; kind: NoteKind; c: Block[] }
  | { t: 'directive'; name: string; args: string[]; opts: Record<string, string> };

export interface ParsedDoc {
  meta: Record<string, string>;
  blocks: Block[];
}

const INLINE =
  /\\([\\`*_[\]{}<>|])|`([^`]+)`|\*\*([^*]+(?:\*[^*]+)*?)\*\*|\*([^*\s][^*]*?)\*|\[([^\]]+)\]\(([^)\s]+)\)|<kbd>(.+?)<\/kbd>|\{\{badge ([^}]+)\}\}/g;

export function parseInline(source: string): Inline[] {
  const out: Inline[] = [];
  const text = (value: string) => {
    if (!value) return;
    const last = out[out.length - 1];
    if (last && last.t === 'text') last.v += value;
    else out.push({ t: 'text', v: value });
  };
  let at = 0;
  for (const match of source.matchAll(INLINE)) {
    text(source.slice(at, match.index));
    at = match.index + match[0].length;
    if (match[1] !== undefined) text(match[1]);
    else if (match[2] !== undefined) out.push({ t: 'code', v: match[2] });
    else if (match[3] !== undefined) out.push({ t: 'strong', c: parseInline(match[3]) });
    else if (match[4] !== undefined) out.push({ t: 'em', c: parseInline(match[4]) });
    else if (match[5] !== undefined) out.push({ t: 'link', href: match[6]!, c: parseInline(match[5]) });
    else if (match[7] !== undefined) out.push({ t: 'kbd', v: match[7] });
    else if (match[8] !== undefined) out.push({ t: 'badge', v: match[8].trim() });
  }
  text(source.slice(at));
  return out;
}

/** The words of inline content, without its marks. */
export function inlineText(content: Inline[]): string {
  return content
    .map((part) => {
      if (part.t === 'strong' || part.t === 'em' || part.t === 'link') return inlineText(part.c);
      return part.t === 'badge' ? '' : part.v;
    })
    .join('');
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`'"‘’“”]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const FENCE = /^```(\w*)(?:\s+title="([^"]*)")?\s*$/;
const HEADING = /^(#{2,3})\s+(.+?)(?:\s+\{#([\w-]+)\})?\s*$/;
const DIRECTIVE = /^\{\{(\w+)((?:\s+[^}]+)?)\}\}\s*$/;
const LIST_ITEM = /^(-|\d+\.)\s+(.*)$/;
const TABLE_RULE = /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const NOTE = /^\[!(NOTE|TIP|WARNING)\]\s*$/;

function splitRow(line: string): string[] {
  const cells: string[] = [];
  let cell = '';
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i]!;
    if (ch === '\\' && trimmed[i + 1] === '|') {
      cell += '\\|';
      i++;
    } else if (ch === '`') {
      // A pipe inside code is part of the code.
      const end = trimmed.indexOf('`', i + 1);
      const stop = end < 0 ? trimmed.length - 1 : end;
      cell += trimmed.slice(i, stop + 1);
      i = stop;
    } else if (ch === '|') {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += ch;
    }
  }
  cells.push(cell.trim());
  return cells;
}

function parseOptions(text: string): { args: string[]; opts: Record<string, string> } {
  const args: string[] = [];
  const opts: Record<string, string> = {};
  for (const match of text.matchAll(/([\w-]+)="([^"]*)"|([\w-]+)=(\S+)|(\S+)/g)) {
    if (match[1]) opts[match[1]] = match[2]!;
    else if (match[3]) opts[match[3]] = match[4]!;
    else args.push(match[5]!);
  }
  return { args, opts };
}

function startsBlock(line: string, next: string | undefined): boolean {
  return (
    FENCE.test(line) ||
    HEADING.test(line) ||
    DIRECTIVE.test(line) ||
    LIST_ITEM.test(line) ||
    line.startsWith('>') ||
    (line.trim().startsWith('|') && next !== undefined && TABLE_RULE.test(next))
  );
}

export function parseBlocks(source: string, ids: Map<string, number> = new Map()): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;
    if (line.trim() === '') {
      i++;
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i]!)) code.push(lines[i++]!);
      if (i >= lines.length) throw new Error(`A code block that starts "${line}" is never closed`);
      i++;
      blocks.push({ t: 'code', lang: fence[1] || 'text', title: fence[2] ?? null, code: code.join('\n') });
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      const content = parseInline(heading[2]!);
      const text = inlineText(content).trim();
      let id = heading[3] ?? slugify(text);
      const seen = ids.get(id) ?? 0;
      ids.set(id, seen + 1);
      if (seen > 0) id = `${id}-${seen + 1}`;
      blocks.push({ t: 'heading', level: heading[1]!.length as 2 | 3, id, text, c: content });
      i++;
      continue;
    }

    const directive = DIRECTIVE.exec(line);
    if (directive && directive[1] !== 'badge') {
      blocks.push({ t: 'directive', name: directive[1]!, ...parseOptions(directive[2] ?? '') });
      i++;
      continue;
    }

    if (line.startsWith('>')) {
      const inner: string[] = [];
      while (i < lines.length && lines[i]!.startsWith('>')) inner.push(lines[i++]!.replace(/^>\s?/, ''));
      const kind = NOTE.exec(inner[0] ?? '');
      blocks.push({
        t: 'note',
        kind: kind ? (kind[1]!.toLowerCase() as NoteKind) : 'note',
        c: parseBlocks((kind ? inner.slice(1) : inner).join('\n'), ids),
      });
      continue;
    }

    if (line.trim().startsWith('|') && lines[i + 1] !== undefined && TABLE_RULE.test(lines[i + 1]!)) {
      const head = splitRow(line).map(parseInline);
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && lines[i]!.trim().startsWith('|')) {
        const cells = splitRow(lines[i++]!).map(parseInline);
        if (cells.length !== head.length) {
          throw new Error(`A table row has ${cells.length} cells under ${head.length} headers: ${lines[i - 1]}`);
        }
        rows.push(cells);
      }
      blocks.push({ t: 'table', head, rows });
      continue;
    }

    const item = LIST_ITEM.exec(line);
    if (item) {
      const ordered = item[1] !== '-';
      const items: Inline[][] = [];
      while (i < lines.length) {
        const next = LIST_ITEM.exec(lines[i]!);
        if (!next || (next[1] !== '-') !== ordered) break;
        let text = next[2]!;
        i++;
        // A line indented under an item carries the item on.
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]!)) text += ` ${lines[i++]!.trim()}`;
        items.push(parseInline(text));
      }
      blocks.push({ t: 'list', ordered, items });
      continue;
    }

    const paragraph: string[] = [];
    while (i < lines.length && lines[i]!.trim() !== '' && !(paragraph.length && startsBlock(lines[i]!, lines[i + 1]))) {
      paragraph.push(lines[i++]!.trim());
    }
    blocks.push({ t: 'p', c: parseInline(paragraph.join(' ')) });
  }
  return blocks;
}

/** Splits the `---` block of `key: value` lines at the top of a page from the rest. */
export function parseDoc(source: string): ParsedDoc {
  const text = source.replace(/\r\n?/g, '\n');
  const meta: Record<string, string> = {};
  let body = text;
  if (text.startsWith('---\n')) {
    const end = text.indexOf('\n---\n', 4);
    if (end < 0) throw new Error('The block of settings at the top of the page is never closed');
    for (const line of text.slice(4, end).split('\n')) {
      const colon = line.indexOf(':');
      if (colon > 0) meta[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
    }
    body = text.slice(end + 5);
  }
  return { meta, blocks: parseBlocks(body) };
}

/** The words of a run of blocks, for the search index. */
export function blocksText(blocks: Block[]): string {
  const parts: string[] = [];
  for (const block of blocks) {
    if (block.t === 'p') parts.push(inlineText(block.c));
    else if (block.t === 'heading') parts.push(block.text);
    else if (block.t === 'list') parts.push(...block.items.map(inlineText));
    else if (block.t === 'note') parts.push(blocksText(block.c));
    else if (block.t === 'table') {
      parts.push(block.head.map(inlineText).join(' '));
      for (const row of block.rows) parts.push(row.map(inlineText).join(' '));
    }
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}
