import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  anchorsOf,
  APP_ROOT,
  docMarkdown,
  exampleImports,
  exampleSource,
  getInterface,
  llmsFull,
  llmsIndex,
  loadAllDocs,
  searchIndex,
  type Doc,
  type DocBlock,
} from '../app/site/docs';
import type { Inline } from '../app/site/markdown';
import { hrefFor, HOME_SLUG, SLUGS } from '../app/site/nav';
import { UNRELEASED } from '../app/site/unreleased';

/*
 * These read the pages in `content/` the way the site does, and hold them to the grid itself: a
 * page may only name options and methods that exist, and only link to places that are there.
 */

const docs = loadAllDocs();
const bySlug = new Map(docs.map((doc) => [doc.slug, doc]));
const byHref = new Map(docs.map((doc) => [doc.href, doc]));

const walk = (blocks: DocBlock[], visit: (block: DocBlock) => void) => {
  for (const block of blocks) {
    visit(block);
    if (block.t === 'note') walk(block.c, visit);
  }
};

const inlineOf = (block: DocBlock): Inline[] => {
  switch (block.t) {
    case 'p':
    case 'heading':
      return block.c;
    case 'list':
      return block.items.flat();
    case 'table':
      return [...block.head.flat(), ...block.rows.flat(2)];
    case 'api':
      return block.items.flatMap((item) => item.doc);
    default:
      return [];
  }
};

const links = (content: Inline[]): string[] =>
  content.flatMap((part) =>
    part.t === 'link' ? [part.href, ...links(part.c)] : part.t === 'strong' || part.t === 'em' ? links(part.c) : []
  );

const inlineCode = (content: Inline[]): string[] =>
  content.flatMap((part) =>
    part.t === 'code' ? [part.v] : part.t === 'link' || part.t === 'strong' || part.t === 'em' ? inlineCode(part.c) : []
  );

const each = (doc: Doc, visit: (block: DocBlock) => void) => walk(doc.blocks, visit);

describe('the pages', () => {
  it('there is a page for every entry of the navigation, and no page outside it', () => {
    const files = fs
      .readdirSync(path.join(APP_ROOT, 'content'))
      .filter((name) => name.endsWith('.md'))
      .map((name) => name.slice(0, -3));
    expect(files.sort()).toEqual([...SLUGS].sort());
    expect(docs.map((doc) => doc.slug)).toEqual(SLUGS);
  });

  it('each has a title, and a description of a length that suits a search result', () => {
    for (const doc of docs) {
      expect(doc.title, doc.slug).not.toBe('');
      expect(doc.description.length, `${doc.slug}: description`).toBeGreaterThan(50);
      expect(doc.description.length, `${doc.slug}: description`).toBeLessThan(170);
    }
    expect(new Set(docs.map((doc) => doc.title)).size).toBe(docs.length);
  });

  it('no id is used twice on a page', () => {
    for (const doc of docs) {
      const seen = new Set<string>();
      const twice: string[] = [];
      each(doc, (block) => {
        const ids = block.t === 'heading' ? [block.id] : block.t === 'api' ? block.items.map((item) => item.id) : [];
        for (const id of ids) (seen.has(id) ? twice : []).push(id), seen.add(id);
      });
      expect(twice, doc.slug).toEqual([]);
    }
  });

  it('headings go down one level at a time', () => {
    for (const doc of docs) {
      let last = 1;
      for (const item of doc.toc) {
        expect(item.level - last, `${doc.slug}: "${item.text}" comes after a level ${last} heading`).toBeLessThanOrEqual(1);
        last = item.level;
      }
    }
  });

  it('every link inside the site leads to a page, and to a place on it', () => {
    const broken: string[] = [];
    for (const doc of docs) {
      each(doc, (block) => {
        for (const href of links(inlineOf(block))) {
          if (/^(https?:|mailto:)/.test(href)) continue;
          const [page, anchor] = href.split('#') as [string, string | undefined];
          const target = page === '' ? doc : page === '/demo/' ? null : byHref.get(page);
          if (target === undefined) broken.push(`${doc.slug}: ${href} (no such page; pages end with a slash)`);
          else if (target && anchor && !anchorsOf(target).has(anchor)) broken.push(`${doc.slug}: ${href} (no such place)`);
        }
      });
    }
    expect(broken).toEqual([]);
  });

  it('links to other sites are written in full and use https', () => {
    for (const doc of docs) {
      each(doc, (block) => {
        for (const href of links(inlineOf(block))) {
          if (!href.startsWith('/') && !href.startsWith('#')) expect(href, doc.slug).toMatch(/^https:\/\//);
        }
      });
    }
  });
});

describe('the reference', () => {
  it('describes every option, column option and method', () => {
    for (const name of ['DataGridProps', 'ColDef', 'ColGroupDef', 'GridApi']) {
      const blank = getInterface(name)
        .members.filter((member) => member.doc.trim() === '')
        .map((member) => member.name);
      expect(blank, `${name}: members without a one-line comment in the package's types`).toEqual([]);
    }
  });

  it('describes everything it lists on the Types page', () => {
    const blank: string[] = [];
    each(bySlug.get('types')!, (block) => {
      if (block.t === 'api') for (const item of block.items) if (item.docText.trim() === '') blank.push(item.id);
    });
    expect(blank).toEqual([]);
  });

  it('lists every option on the Grid options page, every column option and every method', () => {
    const listed = (slug: string) => {
      const ids = new Set<string>();
      each(bySlug.get(slug)!, (block) => {
        if (block.t === 'api') for (const item of block.items) ids.add(item.id);
      });
      return ids;
    };
    for (const [slug, name] of [
      ['grid-options', 'DataGridProps'],
      ['column-options', 'ColDef'],
      ['grid-api', 'GridApi'],
    ] as const) {
      const ids = listed(slug);
      const missing = getInterface(name).members.filter((member) => !ids.has(member.name));
      expect(missing.map((member) => member.name), slug).toEqual([]);
    }
  });

  it('marks as unreleased only names that exist', () => {
    const known = new Set(['DataGridProps', 'ColDef', 'GridApi'].flatMap((name) => getInterface(name).members.map((m) => m.name)));
    expect(UNRELEASED.filter((name) => !known.has(name))).toEqual([]);
  });
});

describe('what the guides say about the grid', () => {
  const api = new Set(getInterface('GridApi').members.map((member) => member.name));
  const props = new Set(getInterface('DataGridProps').members.map((member) => member.name));
  const column = new Set(getInterface('ColDef').members.map((member) => member.name));
  // What React itself takes on any component.
  const ALWAYS = new Set(['ref', 'key']);

  const codeOf = (doc: Doc): string[] => {
    const found: string[] = [];
    each(doc, (block) => {
      if (block.t === 'code' && /^[jt]sx?$/.test(block.lang)) found.push(block.code);
      if (block.t === 'example') found.push(exampleSource(block.name));
    });
    return found;
  };

  it('calls only methods that the API has', () => {
    const unknown: string[] = [];
    for (const doc of docs) {
      const called = [
        ...codeOf(doc).flatMap((code) => [...code.matchAll(/\b(?:api|grid\.current)\??\.(\w+)\(/g)].map((match) => match[1]!)),
        ...(() => {
          const names: string[] = [];
          each(doc, (block) => {
            for (const code of inlineCode(inlineOf(block))) {
              const match = /^api\.(\w+)\(/.exec(code);
              if (match) names.push(match[1]!);
            }
          });
          return names;
        })(),
      ];
      for (const name of called) if (!api.has(name)) unknown.push(`${doc.slug}: ${name}()`);
    }
    expect(unknown).toEqual([]);
  });

  it('gives <DataGrid> only props that it takes', () => {
    const unknown: string[] = [];
    for (const doc of docs) {
      for (const code of codeOf(doc)) {
        for (const tag of code.matchAll(/<DataGrid\b([\s\S]*?)\/>/g)) {
          // Take away what is inside braces and quotes, so that only the names of the props are left.
          let body = tag[1]!.replace(/\/\/[^\n]*/g, '');
          for (let before = ''; before !== body; ) {
            before = body;
            body = body.replace(/\{[^{}]*\}/g, '').replace(/"[^"]*"/g, '');
          }
          for (const name of body.match(/[A-Za-z][\w-]*/g) ?? []) {
            if (!props.has(name) && !ALWAYS.has(name)) unknown.push(`${doc.slug}: ${name}`);
          }
        }
      }
    }
    expect(unknown).toEqual([]);
  });

  it('names in its tables only options that exist', () => {
    // The first cell of a row in an options table: `pageSize`, or `filter` and `floatingFilter`.
    const unknown: string[] = [];
    for (const doc of docs) {
      each(doc, (block) => {
        if (block.t !== 'table') return;
        const head = block.head[0]?.map((part) => (part.t === 'text' ? part.v : '')).join('') ?? '';
        if (head !== 'Option' && head !== 'Setting') return;
        for (const row of block.rows) {
          for (const name of inlineCode(row[0] ?? [])) {
            const known = props.has(name) || column.has(name) || getInterface('FilterParams').members.some((m) => m.name === name);
            if (/^\w+$/.test(name) && !known) unknown.push(`${doc.slug}: ${name}`);
          }
        }
      });
    }
    expect(unknown).toEqual([]);
  });
});

describe('the live examples', () => {
  const folder = path.join(APP_ROOT, 'app', 'examples');
  const files = fs
    .readdirSync(folder)
    .filter((name) => name.endsWith('.tsx'))
    .map((name) => name.slice(0, -4));
  const registry = fs.readFileSync(path.join(folder, 'index.ts'), 'utf8');
  const used = new Set<string>();
  for (const doc of docs) each(doc, (block) => block.t === 'example' && used.add(block.name));

  it('every example is on a page, and every page shows examples that exist', () => {
    expect([...used].sort()).toEqual(files.sort());
    for (const name of files) expect(registry, `index.ts lists ${name}`).toMatch(new RegExp(`['"]?${name}['"]?:`));
  });

  it('the code shown is what a reader can copy: nothing from this site is left in it', () => {
    for (const name of files) {
      const shown = exampleSource(name);
      expect(shown, name).not.toMatch(/docs-only|useDocsTheme|theme=\{theme\}|\.\.\/site/);
      expect(shown, name).toContain("from '@gridfold/react'");
      expect(shown, `${name}: a blank line was left where a line was taken out`).not.toMatch(/\n\n\n/);
      expect(shown, `${name}: a tag was left empty`).not.toMatch(/<DataGrid\s*\/>/);
    }
  });

  it('files an example imports are shown with it', () => {
    for (const name of files) {
      const imported = [...exampleSource(name).matchAll(/from '\.\/([\w-]+)'|import '\.\/([\w.-]+)'/g)].map((m) => m[1] ?? m[2]!);
      const shown = exampleImports(name).map((file) => file.name.replace(/\.tsx?$/, ''));
      expect(shown.sort(), name).toEqual(imported.sort());
    }
  });
});

describe('the search and the plain-text copies', () => {
  it('every search result leads to a place that is there', () => {
    const entries = searchIndex();
    expect(entries.length).toBeGreaterThan(300);
    const lost: string[] = [];
    for (const entry of entries) {
      const [page, anchor] = entry.h.split('#') as [string, string | undefined];
      const doc = byHref.get(page);
      if (!doc || (anchor && !anchorsOf(doc).has(anchor))) lost.push(entry.h);
      expect(entry.t, entry.h).not.toBe('');
    }
    expect(lost).toEqual([]);
  });

  it('finds an option, a method and a page by name', () => {
    const titles = new Set(searchIndex().map((entry) => `${entry.k}:${entry.t}`));
    for (const wanted of ['api:pinnedTopRows', 'api:exportDataAsCsv', 'api:cellRenderer', 'page:Editing', 'section:Pagination']) {
      expect(titles.has(wanted), wanted).toBe(true);
    }
  });

  it('llms.txt lists every page, with the first page at the root', () => {
    const index = llmsIndex();
    for (const doc of docs) expect(index).toContain(`[${doc.title}](${hrefFor(doc.slug)})`);
    expect(hrefFor(HOME_SLUG)).toBe('/');
  });

  it('the plain-text copy of a page has its code and its reference, and no part left to fill in', () => {
    const full = llmsFull();
    expect(full).not.toMatch(/^\{\{/m);
    expect(full).toContain('npm install @gridfold/react');
    expect(full).toContain('export default function PeopleGrid()');
    expect(docMarkdown(bySlug.get('grid-api')!)).toMatch(/- `exportDataAsCsv\(params\?: CsvExportParams\): void`: /);
    expect(docMarkdown(bySlug.get('theming')!)).toContain('--gf-accent');
  });
});
