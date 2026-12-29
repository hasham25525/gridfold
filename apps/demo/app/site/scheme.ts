'use client';

import type { GridTheme } from '@gridfold/react';
import { useSyncExternalStore } from 'react';
import { SCHEME_KEY } from './scheme-script';

/**
 * The reader's choice between light and dark. The site follows the system until they pin one.
 *
 * The record is the `<meta name="color-scheme">` tag: `light dark` means "follow the system", and
 * `light` or `dark` is a pinned scheme. The stylesheet reads that tag, and a script in `<head>`
 * fills it in from storage before the first paint, so the page never flashes the wrong scheme.
 */
export type Scheme = 'light' | 'dark';

const listeners = new Set<() => void>();

const asScheme = (value: string | null | undefined): Scheme | null =>
  value === 'light' || value === 'dark' ? value : null;

function tag(): HTMLMetaElement | null {
  return document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
}

/** The pinned scheme, or null while the site follows the system. */
export function pinnedScheme(): Scheme | null {
  return asScheme(tag()?.content);
}

function apply(scheme: Scheme | null): void {
  const meta = tag();
  if (meta) meta.content = scheme ?? 'light dark';
  for (const listener of listeners) listener();
}

/** Pins a scheme, or with null goes back to following the system. */
export function setScheme(scheme: Scheme | null): void {
  try {
    if (scheme) localStorage.setItem(SCHEME_KEY, scheme);
    else localStorage.removeItem(SCHEME_KEY);
  } catch {
    // Storage can be blocked. The choice still holds for this visit.
  }
  apply(scheme);
}

/** Another tab changed the choice: follow it. */
function onStorage(event: StorageEvent): void {
  if (event.key === SCHEME_KEY || event.key === null) apply(asScheme(event.key === null ? null : event.newValue));
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener('storage', onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

const onServer = (): Scheme | null => null;

export function usePinnedScheme(): Scheme | null {
  return useSyncExternalStore(subscribe, pinnedScheme, onServer);
}

/** The `theme` for a grid on this site: the pinned scheme, or 'auto' to follow the system as the site does. */
export function useDocsTheme(): GridTheme {
  return usePinnedScheme() ?? 'auto';
}

/**
 * Flips what the reader sees. The opposite of the system setting is stored; going back to what
 * the system says clears the choice, so the site follows the system again from then on.
 */
export function toggleScheme(): void {
  const system: Scheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const shown = pinnedScheme() ?? system;
  const target: Scheme = shown === 'dark' ? 'light' : 'dark';
  setScheme(target === system ? null : target);
}
