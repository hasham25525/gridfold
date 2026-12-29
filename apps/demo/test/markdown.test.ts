import { describe, expect, it } from 'vitest';
import { blocksText, inlineText, parseBlocks, parseDoc, parseInline, slugify } from '../app/site/markdown';

describe('inline text', () => {
  it('reads code, strong, emphasis, links, keys and badges', () => {
    expect(parseInline('Set `flex` to **share** the *free* width, see [Columns](/docs/columns/#width).')).toEqual([
      { t: 'text', v: 'Set ' },
      { t: 'code', v: 'flex' },
      { t: 'text', v: ' to ' },
      { t: 'strong', c: [{ t: 'text', v: 'share' }] },
      { t: 'text', v: ' the ' },
      { t: 'em', c: [{ t: 'text', v: 'free' }] },
      { t: 'text', v: ' width, see ' },
      { t: 'link', href: '/docs/columns/#width', c: [{ t: 'text', v: 'Columns' }] },
      { t: 'text', v: '.' },
    ]);
    expect(parseInline('Press <kbd>Ctrl</kbd> {{badge Next release}}')).toEqual([
      { t: 'text', v: 'Press ' },
      { t: 'kbd', v: 'Ctrl' },
      { t: 'text', v: ' ' },
      { t: 'badge', v: 'Next release' },
    ]);
  });

  it('leaves what is inside code alone', () => {
    expect(parseInline('`a * b * c` and `[x](y)`')).toEqual([
      { t: 'code', v: 'a * b * c' },
      { t: 'text', v: ' and ' },
      { t: 'code', v: '[x](y)' },
    ]);
  });

  it('takes a character after a backslash as written', () => {
    expect(inlineText(parseInline('2 \\* 3 is not \\`code\\`'))).toBe('2 * 3 is not `code`');
  });

  it('turns text into plain text, without badges', () => {
    expect(inlineText(parseInline('The `ref` is **the** API {{badge Next release}}'))).toBe('The ref is the API ');
  });
});

describe('ids of headings', () => {
  it('are made from the text', () => {
    expect(slugify('Light, dark and auto')).toBe('light-dark-and-auto');
    expect(slugify('1. Install')).toBe('1-install');
    expect(slugify('Master/detail')).toBe('master-detail');
  });

  it('can be given, and stay apart when the text repeats', () => {
    const blocks = parseBlocks('## Give it a height {#height}\n\n## Keyboard\n\n### Keyboard\n');
    expect(blocks.map((block) => block.t === 'heading' && [block.level, block.id, block.text])).toEqual([
      [2, 'height', 'Give it a height'],
      [2, 'keyboard', 'Keyboard'],
      [3, 'keyboard-2', 'Keyboard'],
    ]);
  });
});

describe('blocks', () => {
  it('reads a paragraph that runs over several lines as one', () => {
    expect(parseBlocks('One line\nand the next.\n\nAnother.')).toEqual([
      { t: 'p', c: [{ t: 'text', v: 'One line and the next.' }] },
      { t: 'p', c: [{ t: 'text', v: 'Another.' }] },
    ]);
  });

  it('reads lists, with items that run on', () => {
    const [bullets, steps] = parseBlocks('- First\n  goes on\n- Second\n\n1. One\n2. Two\n');
    expect(bullets).toMatchObject({ t: 'list', ordered: false });
    expect(bullets!.t === 'list' && bullets.items.map(inlineText)).toEqual(['First goes on', 'Second']);
    expect(steps).toMatchObject({ t: 'list', ordered: true });
    expect(steps!.t === 'list' && steps.items.map(inlineText)).toEqual(['One', 'Two']);
  });

  it('keeps code as written, with its language and title', () => {
    const source = '```tsx title="app/page.tsx"\nconst a = `x`;\n\n  // **not bold**\n```\n';
    expect(parseBlocks(source)).toEqual([
      { t: 'code', lang: 'tsx', title: 'app/page.tsx', code: 'const a = `x`;\n\n  // **not bold**' },
    ]);
    expect(parseBlocks('```\nplain\n```')).toEqual([{ t: 'code', lang: 'text', title: null, code: 'plain' }]);
  });

  it('reads a table, keeping a bar that is escaped or inside code', () => {
    const [table] = parseBlocks('| Keys | Means |\n| --- | --- |\n| `a | b` | either \\| both |\n');
    expect(table!.t).toBe('table');
    if (table!.t !== 'table') return;
    expect(table.head.map(inlineText)).toEqual(['Keys', 'Means']);
    expect(table.rows.map((row) => row.map(inlineText))).toEqual([['a | b', 'either | both']]);
  });

  it('reads notes of each kind, with blocks inside', () => {
    const blocks = parseBlocks('> [!WARNING]\n> Careful with `this`.\n>\n> - one\n\n> [!TIP]\n> Short.\n');
    expect(blocks).toMatchObject([
      { t: 'note', kind: 'warning', c: [{ t: 'p' }, { t: 'list' }] },
      { t: 'note', kind: 'tip', c: [{ t: 'p' }] },
    ]);
  });

  it('reads a line in double braces as a part to fill in, with its words and settings', () => {
    expect(parseBlocks('{{example quick-start show=code-first}}\n\n{{api GridApi only="rows,export" level=2}}')).toEqual([
      { t: 'directive', name: 'example', args: ['quick-start'], opts: { show: 'code-first' } },
      { t: 'directive', name: 'api', args: ['GridApi'], opts: { only: 'rows,export', level: '2' } },
    ]);
  });

  it('reads a badge on a line of its own as text', () => {
    expect(parseBlocks('{{badge Next release}}')).toEqual([{ t: 'p', c: [{ t: 'badge', v: 'Next release' }] }]);
  });

  it('does not read what is inside a code block as anything else', () => {
    const [code, ...rest] = parseBlocks('```md\n## Not a heading\n{{example x}}\n> [!NOTE]\n```');
    expect(code).toMatchObject({ t: 'code', code: '## Not a heading\n{{example x}}\n> [!NOTE]' });
    expect(rest).toEqual([]);
  });
});

describe('a page', () => {
  it('starts with its title and description', () => {
    const doc = parseDoc('---\ntitle: Columns\ndescription: What each column shows: its value.\n---\n\nText.\n');
    expect(doc.meta).toEqual({ title: 'Columns', description: 'What each column shows: its value.' });
    expect(doc.blocks).toEqual([{ t: 'p', c: [{ t: 'text', v: 'Text.' }] }]);
  });

  it('can be read as plain text, for the search', () => {
    const blocks = parseBlocks('Intro with `code`.\n\n- a\n- b\n\n| H |\n| --- |\n| cell |\n\n> [!NOTE]\n> Noted.\n');
    expect(blocksText(blocks)).toBe('Intro with code. a b H cell Noted.');
  });
});
