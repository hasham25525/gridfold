---
title: Types
description: The TypeScript types that the grid exports: rows, columns, the props of your own components, filter models, events and more.
---

Every type on this page is exported from `@gridfold/react`:

```tsx
import type { CellRendererProps, ColDef, GridApi, RowNode } from '@gridfold/react';
```

Most take the type of your rows as their first parameter, such as `ColDef<Person>`, and some take the
type of a cell's value as their second, such as `CellRendererProps<Person, number>`.

The three largest have pages of their own: [`DataGridProps`](/docs/grid-options/),
[`ColDef`](/docs/column-options/) and [`GridApi`](/docs/grid-api/).

## Rows {#rows}

{{aliases RowId RowKind}}

{{types RowNode RowTransaction RowSelectionOptions RowClassParams}}

## Columns {#columns}

{{aliases PinnedSide CellDataType SortDirection BuiltInFilter BuiltInEditor AggFuncName}}

{{types Column ColumnState ColGroupDef}}

## Props of your components {#components}

What the grid passes to a cell renderer, a cell editor and a detail row.

{{types CellRendererProps CellEditorProps DetailRendererProps}}

## Parameters of callbacks {#params}

What the grid passes to the functions in a column definition.

{{aliases Comparator AggFunc}}

{{types BaseParams CellParams ValueGetterParams ValueFormatterParams ValueParserParams ValueSetterParams AggFuncParams}}

## Sorting and filtering {#sorting-and-filtering}

{{types SortItem FilterParams CustomFilter}}

### Filter models {#filter-models}

What a filter is set to. The [guide](/docs/sorting-and-filtering/#filter-models) shows each in use.

{{aliases FilterModel ColumnFilterModel JoinOperator TextFilterType NumberFilterType DateFilterType}}

{{types TextFilterModel TextCondition NumberFilterModel NumberCondition DateFilterModel DateCondition SetFilterModel CustomFilterModel SetFilterValue}}

## Cells and ranges {#cells}

{{aliases ChangeSource FillDirection NavigationKey}}

{{types CellPosition CellRange RangeSummary EditingCell NavigateOptions}}

## Events {#events}

What each event prop receives. Every one also holds `api` and `context`.

{{types GridReadyEvent CellValueChangedEvent CellEditRequestEvent CellEditingEvent CellClickedEvent RowClickedEvent CellFocusedEvent SelectionChangedEvent RangeSelectionChangedEvent SortChangedEvent FilterChangedEvent ColumnEvent ColumnResizedEvent PaginationChangedEvent RowGroupOpenedEvent}}

## Export and appearance {#other}

{{aliases GridTheme GridDensity}}

{{types CsvExportParams}}

`LocaleText` holds every piece of text the grid shows. Its keys are listed under
[Text and translation](/docs/theming/#locale-keys).
