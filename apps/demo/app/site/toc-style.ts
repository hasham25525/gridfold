/**
 * The look of the link whose section is in view, for browsers that track it themselves
 * (`scroll-target-group` and `:target-current`). It is kept out of globals.css because the build's
 * CSS reader does not know the selector yet and drops the rule with a warning. Browsers that do not
 * know it skip this rule and use the `.target-current` class that toc.tsx sets, which has the same
 * look in globals.css. Keep the two the same.
 */
export const TOC_STYLE = [
  '.toc a:target-current{border-inline-start-color:var(--marker-ink);color:var(--ink);font-weight:600}',
  '@media (forced-colors:active){.toc a:target-current{border-inline-start-color:Highlight;text-decoration:underline}}',
].join('');
