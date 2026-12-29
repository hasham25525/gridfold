/** The pages of the documentation, in reading order. Each one is a Markdown file in `content/`. */
export interface NavGroup {
  title: string;
  pages: { slug: string; label: string }[];
}

export const NAV: NavGroup[] = [
  {
    title: 'Start',
    pages: [
      { slug: 'getting-started', label: 'Getting started' },
      { slug: 'nextjs', label: 'Next.js' },
      { slug: 'from-ag-grid', label: 'Coming from AG Grid' },
    ],
  },
  {
    title: 'Guides',
    pages: [
      { slug: 'columns', label: 'Columns' },
      { slug: 'rows', label: 'Rows and data' },
      { slug: 'sorting-and-filtering', label: 'Sorting and filtering' },
      { slug: 'grouping', label: 'Grouping and totals' },
      { slug: 'editing', label: 'Editing' },
      { slug: 'selection', label: 'Selection and clipboard' },
      { slug: 'master-detail', label: 'Master/detail' },
      { slug: 'theming', label: 'Theming and text' },
      { slug: 'keyboard', label: 'Keyboard and accessibility' },
    ],
  },
  {
    title: 'Reference',
    pages: [
      { slug: 'grid-options', label: 'Grid options' },
      { slug: 'column-options', label: 'Column options' },
      { slug: 'grid-api', label: 'Grid API' },
      { slug: 'types', label: 'Types' },
    ],
  },
];

/** The page the site opens on. It lives at `/`; every other page at `/docs/<slug>/`. */
export const HOME_SLUG = 'getting-started';

export const SLUGS: string[] = NAV.flatMap((group) => group.pages.map((page) => page.slug));

export function hrefFor(slug: string): string {
  return slug === HOME_SLUG ? '/' : `/docs/${slug}/`;
}

export function groupOf(slug: string): NavGroup | undefined {
  return NAV.find((group) => group.pages.some((page) => page.slug === slug));
}

/** The pages before and after one, across groups. */
export function neighbours(slug: string): { previous: string | null; next: string | null } {
  const at = SLUGS.indexOf(slug);
  return { previous: SLUGS[at - 1] ?? null, next: SLUGS[at + 1] ?? null };
}

export const REPO_URL = 'https://github.com/hammad2914/gridfold';
export const NPM_URL = 'https://www.npmjs.com/package/@gridfold/react';
/** Set by next.config.mjs: the path the site is served under, and the version of the packages. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
export const GRID_VERSION = process.env.NEXT_PUBLIC_GRID_VERSION ?? '';
