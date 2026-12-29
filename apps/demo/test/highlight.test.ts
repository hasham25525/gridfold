import { describe, expect, it } from 'vitest';
import { highlight } from '../app/site/highlight';

const kinds = (code: string, lang: string) =>
  highlight(code, lang)
    .filter((token) => token.kind)
    .map((token) => `${token.kind}:${token.text}`);

describe('colouring code', () => {
  it('never changes the code', () => {
    const samples: [string, string][] = [
      ['tsx', "'use client';\nconst columns: ColDef<Person>[] = [{ field: 'name', flex: 1 }]; // one\n<DataGrid rowData={rows} />"],
      ['css', ".brand-grid[data-gf-theme='dark'] {\n  --gf-accent: #5eead4; /* teal */\n}\n@media (min-width: 40rem) { a { color: red } }"],
      ['sh', 'npm install @gridfold/react # the grid'],
      ['json', '{ "name": "demo", "private": true, "port": 3210 }'],
      ['html', '<div class="grid" hidden>text &amp; more</div><!-- note -->'],
      ['text', 'anything at all <b> `x` '],
      ['unknown-language', 'const still = "shown";'],
    ];
    for (const [lang, code] of samples) {
      expect(highlight(code, lang).map((token) => token.text).join(''), lang).toBe(code);
    }
  });

  it('marks comments, text, numbers, keywords and types in TypeScript', () => {
    expect(kinds("const total: number = rows.length + 12; // count\nreturn 'done';", 'ts')).toEqual(
      expect.arrayContaining(['keyword:const', 'number:12', 'comment:// count', 'keyword:return', "string:'done'"])
    );
    expect(kinds('const grid = useRef<GridApi<Person>>(null); grid.current?.selectAll();', 'tsx')).toEqual(
      expect.arrayContaining(['type:GridApi', 'type:Person', 'keyword:null', 'fn:selectAll'])
    );
  });

  it('does not take a word inside text or a comment for a keyword', () => {
    const marked = kinds("const a = 'return const'; /* if else */", 'ts');
    expect(marked.filter((item) => item.startsWith('keyword:'))).toEqual(['keyword:const']);
  });

  it('marks components, tags and the properties given to them in JSX', () => {
    expect(kinds('<div className="box"><DataGrid columnDefs={columns} /></div>', 'tsx')).toEqual(
      expect.arrayContaining(['tag:div', 'prop:className', 'string:"box"', 'type:DataGrid', 'prop:columnDefs'])
    );
  });

  it('does not take an assignment for a property', () => {
    expect(kinds('const options = { rows };\noptions.rows = [];', 'ts').filter((item) => item.startsWith('prop:'))).toEqual([]);
  });

  it('marks properties, numbers and comments in CSS', () => {
    expect(kinds('.a { --gf-radius: 0; color: #fff; /* note */ }', 'css')).toEqual(
      expect.arrayContaining(['prop:--gf-radius', 'prop:color', 'comment:/* note */'])
    );
  });
});
