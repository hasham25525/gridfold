import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx, useGrid, useIsomorphicLayoutEffect } from './context';

interface PopoverProps {
  /** The element the popover hangs from. */
  anchor: HTMLElement;
  /** Opens the popover at this place in the window. It then closes on a scroll, which would move it off its cell. */
  point?: { x: number; y: number };
  onClose: () => void;
  label: string;
  role?: 'dialog' | 'menu';
  className?: string;
  children: ReactNode;
}

interface Placement {
  left: number;
  top: number;
  maxHeight: number;
}

const GAP = 4;
const MARGIN = 8;

/** Copies the custom properties of an inline style, so a popover outside the grid keeps its theme. */
function customProperties(style: CSSProperties | undefined): CSSProperties | undefined {
  if (!style) return undefined;
  const out: Record<string, unknown> = {};
  let any = false;
  for (const key of Object.keys(style)) {
    if (key.startsWith('--')) {
      out[key] = (style as Record<string, unknown>)[key];
      any = true;
    }
  }
  return any ? (out as CSSProperties) : undefined;
}

/**
 * A floating panel anchored to an element. It is portalled to the body so that no scrolling or
 * clipping ancestor of the grid can cut it off, and closes on Escape or a press outside it.
 */
export function Popover({ anchor, point, onClose, label, role = 'dialog', className, children }: PopoverProps) {
  const grid = useGrid();
  const ref = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  // The panel is drawn at the end of the body, outside whatever gave the grid its font, so it
  // takes the grid's font by name.
  const [fontFamily] = useState(() => {
    const root = grid.rootRef.current;
    return root && typeof getComputedStyle === 'function' ? getComputedStyle(root).fontFamily : undefined;
  });

  const place = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    if (!anchor.isConnected) {
      onClose();
      return;
    }
    const a = point
      ? { left: point.x, top: point.y, bottom: point.y }
      : anchor.getBoundingClientRect();
    const width = el.offsetWidth;
    const height = el.scrollHeight;
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = document.documentElement.clientHeight;

    const left = Math.max(MARGIN, Math.min(a.left, viewportWidth - width - MARGIN));
    const below = viewportHeight - a.bottom - GAP - MARGIN;
    const above = a.top - GAP - MARGIN;
    // Open downwards unless the panel only fits above.
    const next: Placement =
      height <= below || below >= above
        ? { left, top: a.bottom + GAP, maxHeight: Math.max(120, below) }
        : { left, top: a.top - GAP - Math.min(height, above), maxHeight: Math.max(120, above) };

    setPlacement((current) =>
      current && current.left === next.left && current.top === next.top && current.maxHeight === next.maxHeight
        ? current
        : next
    );
  }, [anchor, point, onClose]);

  // Content can change size while open, so the position is checked after every render.
  useIsomorphicLayoutEffect(() => {
    place();
  });

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (ref.current?.contains(target) || (!point && anchor.contains(target))) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
      // A header cell is not focusable itself; its label is.
      const target = anchor.matches("button, input, [tabindex]")
        ? anchor
        : (anchor.querySelector<HTMLElement>("button, input, [tabindex]") ?? anchor);
      target.focus({ preventScroll: true });
    };
    const onScroll = (event: Event) => {
      if (!point) place();
      else if (!ref.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [anchor, point, onClose, place]);

  // Focus moves in once the panel has a position: until then it is hidden, and a hidden
  // element cannot take focus.
  const placed = placement !== null;
  useEffect(() => {
    if (!placed) return;
    // A panel can name where focus belongs. Without that it goes to the first control.
    const first =
      ref.current?.querySelector<HTMLElement>('[data-autofocus]') ??
      ref.current?.querySelector<HTMLElement>(
        'input:not([type="checkbox"]), select, [role="menuitem"], [role="menuitemradio"], button'
      );
    (first ?? ref.current)?.focus({ preventScroll: true });
  }, [placed]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={cx('gf-popover-root', `gf-density-${grid.density}`, grid.className)}
      data-gf-theme={grid.theme}
      style={fontFamily ? { ...customProperties(grid.style), fontFamily } : customProperties(grid.style)}
    >
      <div
        ref={ref}
        className={cx('gf-popover', className)}
        role={role}
        aria-label={label}
        tabIndex={-1}
        style={{
          left: placement?.left ?? 0,
          top: placement?.top ?? 0,
          maxHeight: placement?.maxHeight,
          visibility: placement ? 'visible' : 'hidden',
        }}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}
