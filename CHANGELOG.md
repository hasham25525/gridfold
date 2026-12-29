# Changelog

What changed in each version of `@gridfold/core` and `@gridfold/react`. Both packages always carry the
same version. Before 1.0, a minor version (0.x) may change the API.

## Unreleased

- Documentation: the website is now a documentation site, with a guide for each feature, live examples
  that show the code they run, a reference of every option, method and type, and search. The demo moved
  to `/demo/`.
- Every member of the exported types has a one-line description, which editors show on hover.
- A fill handle: with `fillHandle`, drag the corner of the selected cells to copy their values over the
  cells above, below or beside them. Ctrl+D fills down from the keyboard, Escape gives up a drag, and one
  undo takes the whole fill back. In code: `fillRangeTo` and `fillDown`.
- Fixed: dragging down a pinned column also selected the column next to it.
- Fixed: dragging a selection past the bottom or right edge stopped growing over a scrollbar.
- Fixed: scrolling while dragging was slow on slow computers and too fast on fast screens.
- Fixed: grey and accent-coloured text was hard to read on selected cells in the dark theme.
- `totalRow` adds a row of totals that stays in place at the bottom.
- `pinnedTopRows` and `pinnedBottomRows` keep rows in place while the others scroll.
- `contextMenu` opens a menu on a right-click on a cell: cut, copy, paste and CSV export.
- The fill handle carries on numbers and dates in even steps; hold Ctrl to copy them. In code:
  `fillRangeTo(row, column, { series: true })`.
- Ctrl+R fills to the right, and Shift with Ctrl+D or Ctrl+R fills up or to the left. In code: `fillSelection`.
- The value-list filter shows every value, however many, and ticking one no longer reads all the rows again.
  The text `moreValues` is gone from `localeText`.
- A column can be set to an exact width from its menu, so it no longer needs a mouse.
- Groups are ordered by the `comparator` of the column they are grouped by.
- The number filter box reads ranges with thousands separators, such as `1,000..2,000`.
- `setSelectedIds` keeps one row when `rowSelection` is `'single'`.
- `applyColumnState` leaves a property alone when it is `undefined`, and respects the default minimum width.

## 0.1.0 (2026-12-29)

The first version.

- Row and column virtualization, per-row heights and pagination.
- Columns: resize, drag to reorder, pin left or right, hide and show, a column chooser, autosize, flex
  widths, multi-level header groups, column types and column spanning.
- Sorting on one or several columns, with custom comparators.
- Text, number, date and value-list filters, filter boxes under the headers, quick search, external and
  custom filters.
- Row grouping on any number of columns, a group bar, and totals (`sum`, `avg`, `min`, `max`, `count`,
  `first`, `last`, or a function).
- Master/detail rows drawn by your own component.
- Cell editing with text, number, date, select, checkbox and multi-line editors, custom editors, undo and
  redo, and a read-only mode for controlled data.
- Row selection, spreadsheet-style cell ranges, copy and paste, and a status bar.
- Keyboard use throughout, including column menus, filters, moving a column and opening a detail row.
- CSV export.
- Light, dark and system themes, three densities, and CSS custom properties for every colour and size.
- Replaceable text through `localeText`.
- Server rendering, for the Next.js App Router.
