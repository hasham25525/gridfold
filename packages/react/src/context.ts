import type { GridStore } from '@gridfold/core';
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useSyncExternalStore,
  type ComponentType,
  type CSSProperties,
  type RefObject,
} from 'react';
import type { DetailRendererProps, GridDensity, GridTheme } from './types';

export interface PopoverRequest {
  /** A column's menu or filter, or the menu of a cell. */
  kind: 'menu' | 'filter' | 'cell';
  colId: string;
  anchor: HTMLElement;
  /** Where in the window the popover opens, when that is not under its anchor. */
  point?: { x: number; y: number };
}

export interface GridContextValue {
  store: GridStore<any>;
  rootRef: RefObject<HTMLDivElement | null>;
  popover: PopoverRequest | null;
  /** Opens a popover, or closes it when the same one is already open. */
  togglePopover: (request: PopoverRequest) => void;
  closePopover: () => void;
  /** Asks for DOM focus to move to the focused cell once it is drawn. */
  requestCellFocus: () => void;
  detailRenderer: ComponentType<DetailRendererProps<any>> | undefined;
  theme: GridTheme;
  density: GridDensity;
  className: string | undefined;
  style: CSSProperties | undefined;
}

export const GridContext = createContext<GridContextValue | null>(null);

export function useGrid(): GridContextValue {
  const value = useContext(GridContext);
  if (!value) throw new Error('GridFold: this component must be rendered inside <DataGrid>.');
  return value;
}

/** Re-renders the component whenever the store changes. */
export function useStoreVersion(store: GridStore<any>): number {
  return useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion);
}

export const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function cx(...parts: (string | false | null | undefined)[]): string {
  let out = '';
  for (const part of parts) if (part) out += out ? ` ${part}` : part;
  return out;
}

const numberFormat = typeof Intl !== 'undefined' ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }) : null;

/** Counts and totals, grouped in thousands. The locale is fixed so server and browser agree. */
export function formatCount(value: number): string {
  return numberFormat ? numberFormat.format(value) : String(value);
}
