/**
 * Colours code for the documentation. It is a small tokenizer, not a parser: it knows comments,
 * strings, numbers, keywords, tags and names, which is enough to make a snippet easy to scan.
 */

export type TokenKind = 'comment' | 'string' | 'number' | 'keyword' | 'tag' | 'type' | 'fn' | 'prop' | 'punct';

export interface Token {
  text: string;
  kind: TokenKind | null;
}

type Rule = [RegExp, TokenKind | null | ((match: string) => TokenKind | null)];

const KEYWORDS = new Set(
  (
    'import from export default const let var function return if else for while of in new typeof type interface ' +
    'extends implements as async await true false null undefined class this throw try catch switch case break ' +
    'continue readonly void'
  ).split(' ')
);

const SCRIPT: Rule[] = [
  [/\/\/[^\n]*|\/\*[\s\S]*?\*\//y, 'comment'],
  [/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/y, 'string'],
  [/\b\d[\d_]*(?:\.\d+)?\b/y, 'number'],
  [/<\/?(?=[a-z][\w-]*[\s>/])/y, 'punct'],
  [/(?<=<\/?)[a-z][\w-]*/y, 'tag'],
  // `name={` and `name="`, with no space, are only written for a property of a JSX tag.
  [/[A-Za-z_$][\w$-]*(?==[{"'])/y, 'prop'],
  [/[A-Za-z_$][\w$]*(?=\s*\()/y, (word) => (KEYWORDS.has(word) ? 'keyword' : /^[A-Z]/.test(word) ? 'type' : 'fn')],
  [/[A-Za-z_$][\w$]*/y, (word) => (KEYWORDS.has(word) ? 'keyword' : /^[A-Z]/.test(word) ? 'type' : null)],
  [/[{}()[\];,.<>=+\-*/!?:&|]+/y, 'punct'],
];

const STYLE: Rule[] = [
  [/\/\*[\s\S]*?\*\//y, 'comment'],
  [/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/y, 'string'],
  [/@[\w-]+/y, 'keyword'],
  [/--[\w-]+/y, 'prop'],
  [/#[0-9a-fA-F]{3,8}\b|-?\b\d+(?:\.\d+)?(?:px|rem|em|%|s|ms|vh|vw|dvh|fr)?\b/y, 'number'],
  [/[\w-]+(?=\s*:)/y, 'prop'],
  [/[\w-]+(?=\()/y, 'fn'],
  [/[{}();:,]+/y, 'punct'],
];

const SHELL: Rule[] = [
  [/#[^\n]*/y, 'comment'],
  [/'[^'\n]*'|"[^"\n]*"/y, 'string'],
  [/(?<=^|\n)\s*[\w.-]+/y, 'fn'],
  [/\s-{1,2}[\w-]+/y, 'prop'],
];

const DATA: Rule[] = [
  [/"(?:\\.|[^"\\\n])*"(?=\s*:)/y, 'prop'],
  [/"(?:\\.|[^"\\\n])*"/y, 'string'],
  [/-?\b\d+(?:\.\d+)?\b/y, 'number'],
  [/\b(?:true|false|null)\b/y, 'keyword'],
  [/[{}[\]:,]+/y, 'punct'],
];

const MARKUP: Rule[] = [
  [/<!--[\s\S]*?-->/y, 'comment'],
  [/"[^"\n]*"|'[^'\n]*'/y, 'string'],
  [/<\/?/y, 'punct'],
  [/(?<=<\/?)[a-zA-Z][\w-]*/y, 'tag'],
  [/[\w-]+(?==)/y, 'prop'],
  [/\/?>/y, 'punct'],
];

const LANGUAGES: Record<string, Rule[]> = {
  ts: SCRIPT,
  tsx: SCRIPT,
  js: SCRIPT,
  jsx: SCRIPT,
  css: STYLE,
  sh: SHELL,
  bash: SHELL,
  json: DATA,
  html: MARKUP,
};

export function highlight(code: string, lang: string): Token[] {
  const rules = LANGUAGES[lang];
  if (!rules) return [{ text: code, kind: null }];
  const tokens: Token[] = [];
  const push = (text: string, kind: TokenKind | null) => {
    const last = tokens[tokens.length - 1];
    if (last && last.kind === kind) last.text += text;
    else tokens.push({ text, kind });
  };
  let at = 0;
  scan: while (at < code.length) {
    for (const [pattern, kind] of rules) {
      pattern.lastIndex = at;
      const match = pattern.exec(code);
      if (match && match[0].length > 0) {
        push(match[0], typeof kind === 'function' ? kind(match[0]) : kind);
        at += match[0].length;
        continue scan;
      }
    }
    push(code[at]!, null);
    at++;
  }
  return tokens;
}
