---
title: Theming and text
description: Switch between light and dark, change the density, set your own colours with CSS custom properties, and replace or translate every piece of text.
---

{{example theming}}

## Light, dark and auto {#theme}

```tsx
<DataGrid columnDefs={columns} rowData={people} theme="dark" />
```

| `theme` | The grid is |
| --- | --- |
| `'light'` (the default) | Light |
| `'dark'` | Dark |
| `'auto'` | Whatever the visitor's system is set to. It is done in CSS, so the right theme shows before any script runs |

If your site has its own switch between light and dark, pass its value. If your site simply follows
the system, `'auto'` is all you need.

## Density {#density}

```tsx
<DataGrid columnDefs={columns} rowData={people} density="compact" />
```

`'compact'`, `'standard'` and `'comfortable'` set the height of the rows and the header together. The
[numbers are on the Rows page](/docs/rows/#height). For other sizes, set `rowHeight` and `headerHeight`.

## Your own colours {#colours}

Everything that can be themed is a CSS custom property that starts with `--gf-`. Give the grid a class,
and set the ones you want to change:

```tsx
<DataGrid className="brand-grid" columnDefs={columns} rowData={people} />
```

```css
.brand-grid {
  --gf-accent: #0f766e;
  --gf-radius: 0;
  --gf-font-size: 14px;
}
```

A plain class is enough. The grid declares its values in a way that any rule of yours wins, whichever
stylesheet loads first.

Menus and filter panels are drawn outside the grid, so that nothing can clip them. They get the same
class and theme as their grid, so the rule above reaches them too.

### A colour for each theme {#per-theme}

The grid marks itself with `data-gf-theme`. Use it to give a colour a light and a dark value:

```css
.brand-grid {
  --gf-accent: #0f766e;
}

.brand-grid[data-gf-theme='dark'] {
  --gf-accent: #5eead4;
}

/* With theme="auto", the dark values go in a media query. */
@media (prefers-color-scheme: dark) {
  .brand-grid[data-gf-theme='auto'] {
    --gf-accent: #5eead4;
  }
}
```

> [!TIP]
> Check your colours against each other. Text on `--gf-selected-bg` and `--gf-accent-soft` must stay
> easy to read in both themes: aim for a contrast of 4.5 to 1 or more.

### One grid, or all of them

Set the properties on a class to change one grid. To change every grid in your app, set them on both
of the grid's own classes:

```css
.gf-grid,
.gf-popover-root {
  --gf-font-family: 'Inter', sans-serif;
}
```

## Properties {#properties}

Every property, with its value in the light theme. The dark theme sets its own colours for the same
names.

{{tokens}}

## Classes

Every part of the grid has a class that starts with `gf-`, such as `gf-row`, `gf-cell` and
`gf-header-cell`. They are stable enough to style against, but the custom properties above are the
safer way: they keep working when the markup changes.

For your own cells and rows, use [`cellClass`](/docs/columns/#renderers) and
[`getRowClass`](/docs/rows/#styling).

## Text and translation {#text}

Every piece of text the grid shows can be replaced through `localeText`. Give only the ones you want to
change.

{{example locale}}

Some text has a slot in braces, such as `{column}` or `{count}`. Keep the slot in your text, and the
grid fills it in.

The names of the keys, and the English text, are exported for you:

```tsx
import { defaultLocaleText, type LocaleText } from '@gridfold/react';

const french: Partial<LocaleText> = {
  noRows: 'Aucune ligne',
  loading: 'Chargement…',
};

<DataGrid columnDefs={columns} rowData={people} localeText={french} />;
```

### Every key {#locale-keys}

{{locale}}
