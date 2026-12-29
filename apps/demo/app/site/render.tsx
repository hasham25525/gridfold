import Link from 'next/link';
import type { ReactNode } from 'react';
import { EXAMPLES } from '../examples';
import { CopyButton, ExampleFrame, Install } from './controls';
import { exampleImports, exampleSource, loadDoc, type ApiItem, type DocBlock } from './docs';
import { highlight } from './highlight';
import type { Inline } from './markdown';
import { hrefFor } from './nav';

/* ------------------------------------------------------------------ */
/* Code                                                                */
/* ------------------------------------------------------------------ */

const LANGUAGE_NAMES: Record<string, string> = {
  tsx: 'TSX',
  ts: 'TypeScript',
  jsx: 'JSX',
  js: 'JavaScript',
  css: 'CSS',
  sh: 'Terminal',
  bash: 'Terminal',
  json: 'JSON',
  html: 'HTML',
  text: 'Text',
};

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Coloured code as one piece of HTML. A page holds thousands of these spans, and as elements each
 * would be described twice: once in the HTML and once, at length, in the data React reads on load.
 * The code comes from this repository's own files and is escaped here.
 */
function highlightedHtml(code: string, lang: string): string {
  return highlight(code, lang)
    .map((token) => (token.kind ? `<span class="tk-${token.kind}">${escapeHtml(token.text)}</span>` : escapeHtml(token.text)))
    .join('');
}

export function CodeBlock({ code, lang, title }: { code: string; lang: string; title?: string | null }) {
  return (
    <figure className="code">
      <figcaption className="code-bar">
        <span className={title ? 'code-title code-file' : 'code-title'}>{title ?? LANGUAGE_NAMES[lang] ?? lang}</span>
        <CopyButton />
      </figcaption>
      {/* The block scrolls sideways when a line is long, so the keyboard must be able to reach it. */}
      <pre tabIndex={0}>
        <code dangerouslySetInnerHTML={{ __html: highlightedHtml(code, lang) }} />
      </pre>
    </figure>
  );
}

/* ------------------------------------------------------------------ */
/* Text                                                                */
/* ------------------------------------------------------------------ */

export function Text({ content }: { content: Inline[] }): ReactNode {
  return content.map((part, index) => {
    switch (part.t) {
      case 'text':
        return part.v;
      case 'code':
        return <code key={index}>{part.v}</code>;
      case 'kbd':
        return <kbd key={index}>{part.v}</kbd>;
      case 'badge':
        return (
          <span key={index} className="badge">
            {part.v}
          </span>
        );
      case 'strong':
        return (
          <strong key={index}>
            <Text content={part.c} />
          </strong>
        );
      case 'em':
        return (
          <em key={index}>
            <Text content={part.c} />
          </em>
        );
      case 'link':
        // Links inside the site go through the router, which also adds the path the site is served under.
        return part.href.startsWith('/') ? (
          <Link key={index} href={part.href}>
            <Text content={part.c} />
          </Link>
        ) : (
          <a key={index} href={part.href} rel={part.href.startsWith('#') ? undefined : 'noreferrer'}>
            <Text content={part.c} />
          </a>
        );
    }
  });
}

/* ------------------------------------------------------------------ */
/* Live examples                                                       */
/* ------------------------------------------------------------------ */

function Example({ name, codeFirst }: { name: string; codeFirst: boolean }) {
  const example = EXAMPLES[name];
  if (!example) throw new Error(`The example "${name}" is missing from app/examples/index.ts`);
  const source = exampleSource(name);
  const { Component } = example;
  const code = (
    <>
      <CodeBlock code={source} lang="tsx" title={`${name}.tsx`} />
      {exampleImports(name).map((file) => (
        <details key={file.name} className="example-file">
          <summary>
            <code>{file.name}</code>, which the code above imports
          </summary>
          <CodeBlock code={file.source} lang={file.name.split('.').pop()!} title={file.name} />
        </details>
      ))}
    </>
  );
  return (
    <ExampleFrame title={example.title} lines={source.split('\n').length} codeFirst={codeFirst} code={code}>
      <Component />
    </ExampleFrame>
  );
}

/* ------------------------------------------------------------------ */
/* The reference                                                       */
/* ------------------------------------------------------------------ */

function Api({ items, given }: { items: ApiItem[]; given: boolean }) {
  return (
    <dl className="api">
      {items.map((item) => (
        // Each entry can be linked to, and takes focus when a link lands on it.
        <div key={item.id} id={item.id} tabIndex={-1} className="api-item">
          <dt>
            <a className="api-name" href={`#${item.id}`}>
              <code>{item.name}</code>
            </a>
            {item.method ? null : given && !item.optional ? (
              <span className="badge badge-quiet">required</span>
            ) : !given && item.optional ? (
              <span className="badge badge-quiet">optional</span>
            ) : null}
            {item.unreleased ? <span className="badge">Next release</span> : null}
            <code
              className="api-type"
              dangerouslySetInnerHTML={{
                __html: highlightedHtml(item.method ? item.signature.slice(item.name.length) : item.signature, 'ts'),
              }}
            />
          </dt>
          <dd>
            <Text content={item.doc} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/* ------------------------------------------------------------------ */
/* Blocks                                                              */
/* ------------------------------------------------------------------ */

const NOTE_TITLES = { note: 'Note', tip: 'Tip', warning: 'Careful' } as const;

function BlockView({ block }: { block: DocBlock }): ReactNode {
  switch (block.t) {
    case 'p':
      return (
        <p>
          <Text content={block.c} />
        </p>
      );
    case 'list': {
      const List = block.ordered ? 'ol' : 'ul';
      return (
        <List>
          {block.items.map((item, index) => (
            <li key={index}>
              <Text content={item} />
            </li>
          ))}
        </List>
      );
    }
    case 'code':
      return <CodeBlock code={block.code} lang={block.lang} title={block.title} />;
    case 'table':
      return (
        <div className="table-wrap" tabIndex={0}>
          <table>
            <thead>
              <tr>
                {block.head.map((cell, index) => (
                  <th key={index} scope="col">
                    <Text content={cell} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, index) => (
                    <td key={index}>
                      <Text content={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'note':
      return (
        <aside className={`note note-${block.kind}`} role="note">
          <p className="note-title">{NOTE_TITLES[block.kind]}</p>
          <Blocks blocks={block.c} />
        </aside>
      );
    case 'api':
      return <Api items={block.items} given={block.given} />;
    case 'example':
      return <Example name={block.name} codeFirst={block.codeFirst} />;
    case 'install':
      return <Install />;
    case 'pages':
      return (
        <ul className="cards">
          {block.slugs.map((slug) => {
            const doc = loadDoc(slug);
            return (
              <li key={slug}>
                <Link href={hrefFor(slug)} className="card">
                  <strong>{doc.title}</strong>
                  <span>{doc.description}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      );
    case 'heading':
      return null;
  }
}

function Blocks({ blocks }: { blocks: DocBlock[] }) {
  return blocks.map((block, index) => <BlockView key={index} block={block} />);
}

type Heading = Extract<DocBlock, { t: 'heading' }>;

interface Section {
  heading: Heading;
  blocks: DocBlock[];
  parts: Section[];
}

/** Puts the blocks under their headings: each `##` holds what follows it, and its `###` parts. */
function outline(blocks: DocBlock[]): { intro: DocBlock[]; sections: Section[] } {
  const intro: DocBlock[] = [];
  const sections: Section[] = [];
  let section: Section | null = null;
  let part: Section | null = null;
  for (const block of blocks) {
    if (block.t === 'heading' && (block.level === 2 || !section)) {
      section = { heading: block, blocks: [], parts: [] };
      part = null;
      sections.push(section);
    } else if (block.t === 'heading') {
      part = { heading: block, blocks: [], parts: [] };
      section!.parts.push(part);
    } else {
      const under = part ?? section;
      if (under) under.blocks.push(block);
      else intro.push(block);
    }
  }
  return { intro, sections };
}

function SectionView({ section }: { section: Section }) {
  const { heading } = section;
  const Title = heading.level === 2 ? 'h2' : 'h3';
  return (
    // A link in "On this page" lands here: the section takes focus, so the next Tab goes on from it.
    <section id={heading.id} tabIndex={-1} className="section">
      <Title>
        <Text content={heading.c} />
        <a className="anchor" href={`#${heading.id}`} aria-label={`Link to “${heading.text}”`}>
          #
        </a>
      </Title>
      <Blocks blocks={section.blocks} />
      {section.parts.map((part) => (
        <SectionView key={part.heading.id} section={part} />
      ))}
    </section>
  );
}

/** A whole page: what comes before the first heading, then each section. */
export function Page({ blocks }: { blocks: DocBlock[] }) {
  const { intro, sections } = outline(blocks);
  return (
    <>
      <Blocks blocks={intro} />
      {sections.map((section) => (
        <SectionView key={section.heading.id} section={section} />
      ))}
    </>
  );
}
