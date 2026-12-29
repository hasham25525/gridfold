'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { SearchIcon } from './icons';
import { BASE_PATH } from './nav';

interface Entry {
  t: string;
  p: string;
  h: string;
  x: string;
  k: 'page' | 'section' | 'api';
}

interface Indexed extends Entry {
  title: string;
  where: string;
  text: string;
}

const KIND_SCORE = { page: 20, section: 5, api: 0 } as const;
const MOST = 12;

/** Every word must be found. A word in the title counts for more than one in the text. */
export function rank(entries: Indexed[], query: string): Indexed[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const scored: { entry: Indexed; score: number }[] = [];
  for (const entry of entries) {
    let score: number = KIND_SCORE[entry.k];
    for (const word of words) {
      if (entry.title === word) score += 100;
      else if (entry.title.startsWith(word)) score += 60;
      else if (entry.title.includes(word)) score += 40;
      else if (entry.where.includes(word)) score += 12;
      else if (entry.text.includes(word)) score += 8;
      else {
        score = -1;
        break;
      }
    }
    if (score >= 0) scored.push({ entry, score });
  }
  scored.sort((a, b) => b.score - a.score || a.entry.t.length - b.entry.t.length);
  return scored.slice(0, MOST).map((item) => item.entry);
}

/** The part of the text around the first word found, with every found word marked. */
function Snippet({ text, query }: { text: string; query: string }) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const lower = text.toLowerCase();
  const first = Math.min(...words.map((word) => lower.indexOf(word)).filter((at) => at >= 0), text.length);
  const from = first > 60 ? text.lastIndexOf(' ', first - 40) + 1 : 0;
  const shown = `${from > 0 ? '…' : ''}${text.slice(from, from + 150)}${from + 150 < text.length ? '…' : ''}`;
  const shownLower = shown.toLowerCase();
  const parts: ReactNode[] = [];
  let at = 0;
  while (at < shown.length) {
    let next = -1;
    let length = 0;
    for (const word of words) {
      const found = shownLower.indexOf(word, at);
      if (found >= 0 && (next < 0 || found < next)) {
        next = found;
        length = word.length;
      }
    }
    if (next < 0) break;
    parts.push(shown.slice(at, next), <mark key={next}>{shown.slice(next, next + length)}</mark>);
    at = next + length;
  }
  parts.push(shown.slice(at));
  return <span className="search-snippet">{parts}</span>;
}

const closedBy: Record<string, string> = { closedby: 'any' };

export function Search() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const loading = useRef(false);
  const [entries, setEntries] = useState<Indexed[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const open = useCallback(() => {
    const panel = dialog.current;
    if (!panel || panel.open) return;
    panel.showModal();
    if (loading.current) return;
    // The index is one small file, fetched the first time the search is opened.
    loading.current = true;
    fetch(`${BASE_PATH}/search.json`)
      .then((response) => (response.ok ? (response.json() as Promise<Entry[]>) : Promise.reject(new Error('not found'))))
      .then((list) =>
        setEntries(
          list.map((entry) => ({ ...entry, title: entry.t.toLowerCase(), where: entry.p.toLowerCase(), text: entry.x.toLowerCase() }))
        )
      )
      .catch(() => {
        loading.current = false;
        setFailed(true);
      });
  }, []);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const modifier = event.ctrlKey || event.metaKey;
      if (modifier && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        open();
        return;
      }
      if (event.key !== '/' || modifier || event.altKey) return;
      // A slash typed into a box, or into a grid, belongs to it.
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), .gf-grid, .gf-popover-root, dialog')) return;
      event.preventDefault();
      open();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  // Browsers without `closedby` do not close a dialog on a click outside it, so do that here.
  useEffect(() => {
    const panel = dialog.current;
    if (!panel || 'closedBy' in HTMLDialogElement.prototype) return;
    // The pointer's position is tested, not the event's target: the dialog is also the target
    // of a click on its own padding.
    const outside = (event: PointerEvent) => {
      const box = panel.getBoundingClientRect();
      return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
    };
    let pressedOutside = false;
    const onDown = (event: PointerEvent) => {
      pressedOutside = outside(event);
    };
    // Both the press and the release must be outside, so dragging a selection out does not close it.
    const onUp = (event: PointerEvent) => {
      if (pressedOutside && outside(event)) panel.close();
    };
    panel.addEventListener('pointerdown', onDown);
    panel.addEventListener('pointerup', onUp);
    return () => {
      panel.removeEventListener('pointerdown', onDown);
      panel.removeEventListener('pointerup', onUp);
    };
  }, []);

  const results = useMemo(() => (entries ? rank(entries, query) : []), [entries, query]);
  const current = Math.min(active, Math.max(results.length - 1, 0));

  useEffect(() => {
    document.getElementById(`search-result-${current}`)?.scrollIntoView({ block: 'nearest' });
  }, [current, results]);

  const go = (entry: Entry) => {
    dialog.current?.close();
    router.push(entry.h);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (results.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((current + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((current - 1 + results.length) % results.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      go(results[current]!);
    }
  };

  const typed = query.trim() !== '';
  const status = failed
    ? 'The search could not be loaded. Check your connection and open it again.'
    : !typed
      ? 'Type to search the guides, the options and the API.'
      : !entries
        ? 'Loading…'
        : results.length === 0
          ? `Nothing found for “${query.trim()}”.`
          : `${results.length} ${results.length === 1 ? 'result' : 'results'}. Arrow keys move, Enter opens.`;

  return (
    <>
      <button type="button" className="search-button" onClick={open} aria-label="Search" aria-keyshortcuts="/ Control+K">
        <SearchIcon />
        <span className="search-button-text">Search</span>
        <kbd aria-hidden="true">/</kbd>
      </button>
      <dialog
        ref={dialog}
        className="search"
        aria-label="Search the documentation"
        {...closedBy}
        onClose={() => {
          setQuery('');
          setActive(0);
          setFailed(false);
        }}
      >
        <div className="search-field">
          <SearchIcon />
          <input
            ref={(field) => field?.setAttribute('autofocus', '')}
            type="text"
            role="combobox"
            aria-label="Search the documentation"
            aria-expanded={results.length > 0}
            aria-controls="search-results"
            aria-activedescendant={results.length > 0 ? `search-result-${current}` : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder="Search the documentation"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          <form method="dialog">
            <button className="search-close">
              Close <kbd aria-hidden="true">Esc</kbd>
            </button>
          </form>
        </div>
        <ul id="search-results" className="search-results" role="listbox" aria-label="Results">
          {results.map((entry, index) => (
            <li
              key={entry.h}
              id={`search-result-${index}`}
              role="option"
              aria-selected={index === current}
              className={`search-result search-result-${entry.k}`}
              onPointerMove={() => setActive(index)}
              onClick={() => go(entry)}
            >
              <span className="search-result-title">
                {entry.k === 'api' ? <code>{entry.t}</code> : entry.t}
                <span className="search-result-where">{entry.p}</span>
              </span>
              {entry.x ? <Snippet text={entry.x} query={query} /> : null}
            </li>
          ))}
        </ul>
        <p className="search-status" role="status">
          {status}
        </p>
      </dialog>
    </>
  );
}
