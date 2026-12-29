/**
 * Loads the documentation: the Markdown pages in `content/`, with their `{{…}}` lines replaced by
 * live parts. It runs while the site is built (and in the tests), never in the browser.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  blocksText,
  inlineText,
  parseBlocks,
  parseDoc,
  parseInline,
  slugify,
  type Block,
  type Inline,
  type NoteKind,
} from './markdown';
import { BASE_PATH, HOME_SLUG, NAV, SLUGS, hrefFor } from './nav';
import {
  mergeMembers,
  parseInterfaces,
  parseLocale,
  parseThemeTokens,
  parseTypeAliases,
  type Interface,
  type Member,
  type TypeAlias,
} from './reference';
import { UNRELEASED } from './unreleased';

const cwd = process.cwd();
/** `apps/demo`, whether the command runs there (the build) or at the repository root (the tests). */
export const APP_ROOT = fs.existsSync(path.join(cwd, 'content')) ? cwd : path.join(cwd, 'apps', 'demo');
const REPO_ROOT = path.join(APP_ROOT, '..', '..');
const read = (...parts: string[]) => fs.readFileSync(path.join(...parts), 'utf8').replace(/\r\n?/g, '\n');

/* ------------------------------------------------------------------ */
/* What a page is made of                                              */
/* ------------------------------------------------------------------ */

export interface ApiItem {
  id: string;
  name: string;
  optional: boolean;
  method: boolean;
  signature: string;
  doc: Inline[];
  docText: string;
  /** On the main branch, but not in the latest release on npm. */
  unreleased: boolean;
}

export type DocBlock =
  | Exclude<Block, { t: 'directive' } | { t: 'note' }>
  | { t: 'note'; kind: NoteKind; c: DocBlock[] }
  /** `given`: a list of what you pass in, where the few required entries are marked. Else the optional ones are. */
  | { t: 'api'; items: ApiItem[]; given: boolean }
  | { t: 'example'; name: string; codeFirst: boolean }
  | { t: 'install' }
  | { t: 'pages'; slugs: string[] };

export interface TocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface Doc {
  slug: string;
  href: string;
  title: string;
  description: string;
  blocks: DocBlock[];
  toc: TocItem[];
  /** The page as written, for the plain-text copy. */
  source: string;
}

/* ------------------------------------------------------------------ */
/* The types the reference is made from                                */
/* ------------------------------------------------------------------ */

interface TypeSources {
  interfaces: Map<string, Interface>;
  aliases: Map<string, TypeAlias>;
}

let typeSources: TypeSources | null = null;

function types(): TypeSources {
  if (typeSources) return typeSources;
  const core = read(REPO_ROOT, 'packages/core/src/types.ts');
  const filters = read(REPO_ROOT, 'packages/core/src/filters.ts');
  const react = read(REPO_ROOT, 'packages/react/src/types.ts');
  const coreTypes = new Map([...parseInterfaces(filters), ...parseInterfaces(core)]);
  const reactTypes = parseInterfaces(react);
  const interfaces = new Map([...coreTypes, ...reactTypes]);

  // The React package lays its own members over three of the engine's types.
  for (const [name, base] of [
    ['DataGridProps', 'GridOptions'],
    ['ColDef', 'ColDef'],
    ['ColGroupDef', 'ColGroupDef'],
  ] as const) {
    const under = coreTypes.get(base);
    const over = reactTypes.get(name);
    if (!under || !over) throw new Error(`Cannot find ${base} and ${name} in the packages`);
    interfaces.set(name, { ...over, base: null, members: mergeMembers(under.members, over.members) });
  }
  typeSources = {
    interfaces,
    aliases: new Map([...parseTypeAliases(filters), ...parseTypeAliases(core), ...parseTypeAliases(react)]),
  };
  return typeSources;
}

export function getInterface(name: string): Interface {
  const found = types().interfaces.get(name);
  if (!found) throw new Error(`There is no interface named ${name} in the packages`);
  return found;
}

function getAlias(name: string): TypeAlias {
  const found = types().aliases.get(name);
  if (!found) throw new Error(`There is no type named ${name} in the packages`);
  return found;
}

function apiItem(member: Member, prefix: string): ApiItem {
  return {
    id: `${prefix}${member.name}`,
    name: member.name,
    optional: member.optional,
    method: member.method,
    signature: member.signature,
    doc: parseInline(member.doc),
    docText: member.doc.replace(/`/g, ''),
    unreleased: prefix === '' && UNRELEASED.includes(member.name),
  };
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/* ------------------------------------------------------------------ */
/* The `{{…}}` lines                                                   */
/* ------------------------------------------------------------------ */

const heading = (level: 2 | 3, text: string, id: string): DocBlock => ({
  t: 'heading',
  level,
  id,
  text,
  c: parseInline(text),
});

const code = (value: string): Inline => ({ t: 'code', v: value });

type Directive = Extract<Block, { t: 'directive' }>;

function expand(block: Directive, slug: string): DocBlock[] {
  const { name, args, opts } = block;
  switch (name) {
    case 'example': {
      const example = args[0];
      if (!example || !fs.existsSync(path.join(APP_ROOT, 'app', 'examples', `${example}.tsx`))) {
        throw new Error(`${slug}: there is no example named "${example}"`);
      }
      return [{ t: 'example', name: example, codeFirst: opts.show === 'code-first' }];
    }
    case 'install':
      return [{ t: 'install' }];
    case 'pages':
      for (const page of args) if (!SLUGS.includes(page)) throw new Error(`${slug}: there is no page "${page}"`);
      return [{ t: 'pages', slugs: args }];
    case 'api': {
      // {{api GridApi}}: every member, under a heading for each group.
      // `only="events"` and `except="events"` pick groups, `level=2` makes each group a section of
      // its own, and `prefix` keeps ids apart on a shared page.
      const members = getInterface(args[0] ?? '').members;
      const only = opts.only?.split(',');
      const except = opts.except?.split(',') ?? [];
      const groups: string[] = [];
      for (const member of members) {
        const group = member.group ?? '';
        if (!groups.includes(group) && !except.includes(group) && (!only || only.includes(group))) groups.push(group);
      }
      const prefix = opts.prefix ?? '';
      const out: DocBlock[] = [];
      for (const group of groups) {
        if (groups.length > 1 && group) {
          // A group can share its name with one of its members, as `pagination` does. The member keeps the id.
          const id = slugify(group);
          const taken = members.some((member) => member.name === id);
          out.push(heading(opts.level === '2' ? 2 : 3, capital(group), `${prefix}${id}${taken ? '-group' : ''}`));
        }
        out.push({
          t: 'api',
          given: true,
          items: members.filter((member) => (member.group ?? '') === group).map((member) => apiItem(member, prefix)),
        });
      }
      return out;
    }
    case 'types': {
      const out: DocBlock[] = [];
      for (const typeName of args) {
        const found = getInterface(typeName);
        out.push(heading(3, typeName, typeName));
        const about = [found.doc, found.base ? `Extends \`${found.base}\`.` : ''].filter(Boolean).join(' ');
        if (about) out.push({ t: 'p', c: parseInline(about) });
        if (found.members.length) {
          out.push({ t: 'api', given: false, items: found.members.map((member) => apiItem(member, `${typeName}-`)) });
        }
      }
      return out;
    }
    case 'aliases':
      return [
        {
          t: 'api',
          given: false,
          items: args.map((typeName) => {
            const alias = getAlias(typeName);
            return {
              id: typeName,
              name: typeName,
              optional: false,
              method: false,
              signature: alias.definition,
              doc: parseInline(alias.doc),
              docText: alias.doc.replace(/`/g, ''),
              unreleased: false,
            };
          }),
        },
      ];
    case 'locale': {
      const entries = parseLocale(read(REPO_ROOT, 'packages/core/src/locale.ts'));
      const groups = [...new Set(entries.map((entry) => entry.group ?? ''))];
      return groups.flatMap((group): DocBlock[] => [
        ...(group ? [heading(3, capital(group), `text-${slugify(group)}`)] : []),
        {
          t: 'table',
          head: [parseInline('Key'), parseInline('English text'), parseInline('Where it shows')],
          rows: entries
            .filter((entry) => (entry.group ?? '') === group)
            .map((entry) => [[code(entry.key)], [{ t: 'text', v: entry.text }], parseInline(entry.doc)]),
        },
      ]);
    }
    case 'tokens': {
      const tokens = parseThemeTokens(read(REPO_ROOT, 'packages/react/src/styles.css'));
      const groups = [...new Set(tokens.map((token) => token.group ?? ''))];
      return groups.flatMap((group): DocBlock[] => [
        ...(group ? [heading(3, group, `properties-${slugify(group)}`)] : []),
        {
          t: 'table',
          head: [parseInline('Property'), parseInline('Value in the light theme')],
          rows: tokens
            .filter((token) => (token.group ?? '') === group)
            .map((token) => [[code(token.name)], [code(token.value)]]),
        },
      ]);
    }
    default:
      throw new Error(`${slug}: there is no part named {{${name}}}`);
  }
}

function expandAll(blocks: Block[], slug: string): DocBlock[] {
  return blocks.flatMap((block): DocBlock[] => {
    if (block.t === 'directive') return expand(block, slug);
    if (block.t === 'note') return [{ ...block, c: expandAll(block.c, slug) }];
    return [block];
  });
}

/* ------------------------------------------------------------------ */
/* Pages                                                               */
/* ------------------------------------------------------------------ */

const loaded = new Map<string, Doc>();

export function loadDoc(slug: string): Doc {
  const cached = loaded.get(slug);
  if (cached) return cached;
  if (!SLUGS.includes(slug)) throw new Error(`There is no page "${slug}" in app/site/nav.ts`);
  const source = read(APP_ROOT, 'content', `${slug}.md`);
  const { meta, blocks: parsed } = parseDoc(source);
  if (!meta.title || !meta.description) throw new Error(`${slug}.md needs a title and a description at its top`);
  const blocks = expandAll(parsed, slug);

  const ids = new Set<string>();
  const toc: TocItem[] = [];
  for (const block of blocks) {
    const found = block.t === 'heading' ? [block.id] : block.t === 'api' ? block.items.map((item) => item.id) : [];
    for (const id of found) {
      if (ids.has(id)) throw new Error(`${slug}.md has two parts with the id "${id}"`);
      ids.add(id);
    }
    if (block.t === 'heading') toc.push({ id: block.id, text: block.text, level: block.level });
  }

  const doc: Doc = { slug, href: hrefFor(slug), title: meta.title, description: meta.description, blocks, toc, source };
  loaded.set(slug, doc);
  return doc;
}

export function loadAllDocs(): Doc[] {
  return SLUGS.map(loadDoc);
}

/** Every id a link can point at on a page. */
export function anchorsOf(doc: Doc): Set<string> {
  const ids = new Set<string>();
  for (const block of doc.blocks) {
    if (block.t === 'heading') ids.add(block.id);
    if (block.t === 'api') for (const item of block.items) ids.add(item.id);
  }
  return ids;
}

/* ------------------------------------------------------------------ */
/* Examples                                                            */
/* ------------------------------------------------------------------ */

export interface ExampleFile {
  name: string;
  source: string;
}

/**
 * The code of an example as the reader should copy it: the file the page runs, without the two
 * things only this site needs, which are the hook that follows the site's light and dark switch
 * and the `theme` it passes on.
 */
export function exampleSource(name: string): string {
  return read(APP_ROOT, 'app', 'examples', `${name}.tsx`)
    .split('\n')
    .filter((line) => !line.includes('// docs-only') && line.trim() !== 'theme={theme}')
    .join('\n')
    .replaceAll(' theme={theme}', '')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();
}

/** The files an example imports from beside it, such as its rows. */
export function exampleImports(name: string): ExampleFile[] {
  const files: ExampleFile[] = [];
  for (const match of exampleSource(name).matchAll(/from '\.\/([\w-]+)'/g)) {
    const file = ['.ts', '.tsx', '.css'].map((ext) => `${match[1]}${ext}`).find((candidate) =>
      fs.existsSync(path.join(APP_ROOT, 'app', 'examples', candidate))
    );
    if (file) files.push({ name: file, source: read(APP_ROOT, 'app', 'examples', file).trimEnd() });
  }
  for (const match of exampleSource(name).matchAll(/import '\.\/([\w-]+\.css)'/g)) {
    files.push({ name: match[1]!, source: read(APP_ROOT, 'app', 'examples', match[1]!).trimEnd() });
  }
  return files;
}

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

export interface SearchEntry {
  /** Title: a page, a section, or an option. */
  t: string;
  /** Where it is: the page, or the page and section. */
  p: string;
  /** Link, without the base path. */
  h: string;
  /** Text to search and to show. */
  x: string;
  k: 'page' | 'section' | 'api';
}

const clip = (text: string, length: number) => (text.length > length ? `${text.slice(0, length).trimEnd()}…` : text);

export function searchIndex(): SearchEntry[] {
  const entries: SearchEntry[] = [];
  for (const doc of loadAllDocs()) {
    let section: { title: string; id: string } | null = null;
    let run: Block[] = [];
    const flush = () => {
      const text = blocksText(run);
      if (!section) entries.push({ t: doc.title, p: 'Page', h: doc.href, x: clip(`${doc.description} ${text}`, 900), k: 'page' });
      else if (text) entries.push({ t: section.title, p: doc.title, h: `${doc.href}#${section.id}`, x: clip(text, 900), k: 'section' });
      run = [];
    };
    for (const block of doc.blocks) {
      if (block.t === 'heading') {
        flush();
        section = { title: block.text, id: block.id };
      } else if (block.t === 'api') {
        for (const item of block.items) {
          entries.push({
            t: item.name,
            p: section && section.title !== item.name ? `${doc.title} › ${section.title}` : doc.title,
            h: `${doc.href}#${item.id}`,
            x: item.docText,
            k: 'api',
          });
        }
      } else if (block.t !== 'example' && block.t !== 'install' && block.t !== 'pages' && block.t !== 'code') {
        run.push(block as Block);
      }
    }
    flush();
  }
  return entries;
}

/* ------------------------------------------------------------------ */
/* Plain text, for people and programs that read Markdown              */
/* ------------------------------------------------------------------ */

/** Where the site is published, for links in files that are read away from it. */
const ORIGIN = (process.env.DEMO_ORIGIN ?? '').replace(/\/$/, '');
const absolute = (href: string) => `${ORIGIN}${BASE_PATH}${href}`;

function apiMarkdown(items: ApiItem[]): string {
  return items
    .map((item) => {
      const name = item.method ? item.signature : `${item.name}${item.optional ? '?' : ''}: ${item.signature}`;
      return `- \`${name}\`${item.docText ? `: ${item.docText}` : ''}`;
    })
    .join('\n');
}

const inlineMarkdown = (content: Inline[]) =>
  content.map((part) => (part.t === 'code' ? `\`${part.v}\`` : part.t === 'text' ? part.v : inlineText([part]))).join('');

function blockMarkdown(block: DocBlock): string {
  switch (block.t) {
    case 'heading':
      return `${'#'.repeat(block.level)} ${block.text}`;
    case 'p':
      return inlineMarkdown(block.c);
    case 'heading':
      return `${'#'.repeat(block.level)} ${block.text}`;
    case 'api':
      return apiMarkdown(block.items);
    case 'example': {
      const files = [{ name: `${block.name}.tsx`, source: exampleSource(block.name) }, ...exampleImports(block.name)];
      return files.map((file) => `\`\`\`${path.extname(file.name).slice(1)} title="${file.name}"\n${file.source}\n\`\`\``).join('\n\n');
    }
    case 'install':
      return '```sh\nnpm install @gridfold/react\n```';
    case 'pages':
      return block.slugs.map((slug) => `- [${loadDoc(slug).title}](${absolute(hrefFor(slug))})`).join('\n');
    case 'table':
      return [
        `| ${block.head.map(inlineMarkdown).join(' | ')} |`,
        `| ${block.head.map(() => '---').join(' | ')} |`,
        ...block.rows.map((row) => `| ${row.map((cell) => inlineMarkdown(cell).replace(/\|/g, '\\|')).join(' | ')} |`),
      ].join('\n');
    default:
      return '';
  }
}

/**
 * A page as Markdown that stands on its own: the text as written, with each `{{…}}` line replaced
 * by what it shows on the site, and links that work from anywhere.
 */
export function docMarkdown(doc: Doc): string {
  const body = doc.source.replace(/^---\n[\s\S]*?\n---\n/, '');
  let fenced = false;
  const text = body
    .split('\n')
    .map((line) => {
      if (line.startsWith('```')) fenced = !fenced;
      if (fenced || !line.startsWith('{{')) return line;
      const [block] = parseBlocks(line);
      if (!block || block.t !== 'directive') return line;
      return expand(block, doc.slug).map(blockMarkdown).filter(Boolean).join('\n\n');
    })
    .join('\n')
    .replace(/\{\{badge ([^}]+)\}\}/g, '($1)')
    .replace(/\]\((\/[^)\s]*)\)/g, (_, href: string) => `](${absolute(href)})`);
  return `# ${doc.title}\n\n${doc.description}\n\n${text.trim()}\n`;
}

export function llmsIndex(): string {
  const lines = [
    '# GridFold',
    '',
    '> An open-source data grid for React and Next.js, written in TypeScript and licensed under MIT, with no runtime dependencies besides React.',
    '',
    `The whole documentation in one file: ${absolute('/llms-full.txt')}`,
  ];
  for (const group of NAV) {
    lines.push('', `## ${group.title}`, '');
    for (const page of group.pages) {
      const doc = loadDoc(page.slug);
      lines.push(`- [${doc.title}](${absolute(doc.href)}): ${doc.description}`);
    }
  }
  lines.push('', '## More', '', `- [Live demo with 100,000 rows](${absolute('/demo/')})`, '- [Source on GitHub](https://github.com/hammad2914/gridfold)');
  return `${lines.join('\n')}\n`;
}

export function llmsFull(): string {
  return loadAllDocs().map(docMarkdown).join('\n\n---\n\n');
}

export { HOME_SLUG };
