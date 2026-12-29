'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CloseIcon, MenuIcon } from './icons';

/**
 * The site's menu on a narrow screen: a panel that slides in from the edge, over the page.
 *
 * The panel sits in a sideways scroller with two resting places, open and closed, so the browser
 * itself follows a finger that swipes it away. Whether it is open is read from where the panel is,
 * so a swipe, the close button, Escape and a tap outside all end the same way.
 */
export function Drawer({ children }: { children: ReactNode }) {
  const drawer = useRef<HTMLDialogElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);

  /** Slides the panel out. The dialog closes once the panel has left the screen. */
  const close = useCallback(() => {
    const track = scroller.current;
    if (track) track.scrollTo({ left: track.offsetWidth, behavior: 'auto' });
  }, []);

  const open = useCallback(async () => {
    const panel = drawer.current;
    const track = scroller.current;
    if (!panel || !track || panel.open) return;
    panel.showModal();
    if (!CSS.supports('scroll-initial-target', 'nearest')) {
      // Start from the closed place, so the scroll below slides the panel in. Two frames let the
      // jump take hold before the next scroll starts.
      track.scrollTo({ left: track.offsetWidth, behavior: 'instant' });
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }
    // 'auto' follows the stylesheet, which scrolls smoothly unless the reader asked for less motion.
    track.scrollTo({ left: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const panel = drawer.current;
    const track = scroller.current;
    const page = sheet.current;
    if (!panel || !track || !page) return;

    // Any sliver of the panel on screen counts as not yet closed.
    const sliver = 1 / window.innerWidth;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        if (entry.intersectionRatio < sliver) {
          if (panel.open) panel.close();
          setExpanded(false);
        }
        if (entry.intersectionRatio === 1) setExpanded(true);
      },
      { root: panel, threshold: [sliver, 1] }
    );
    observer.observe(page);

    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      // The dialog fills the window, so a tap on the dimmed part lands on it, not on a backdrop.
      if (!target || !page.contains(target)) close();
      // A link was followed: the page is changing, so there is nothing to slide away from.
      else if (target.closest('a')) panel.close();
    };
    // Escape closes a dialog at once. Slide the panel out instead.
    const onCancel = (event: Event) => {
      if (event.cancelable) {
        event.preventDefault();
        close();
      }
    };
    const onClose = () => setExpanded(false);
    panel.addEventListener('click', onClick);
    panel.addEventListener('cancel', onCancel);
    panel.addEventListener('close', onClose);

    // Where the dimming cannot follow the scroll in CSS, set it from the scroll position.
    const fade = () => panel.style.setProperty('--drawer-backdrop', String(1 - track.scrollLeft / page.offsetWidth));
    const scripted = !CSS.supports('animation-timeline: scroll()');
    if (scripted) track.addEventListener('scroll', fade);

    return () => {
      observer.disconnect();
      panel.removeEventListener('click', onClick);
      panel.removeEventListener('cancel', onCancel);
      panel.removeEventListener('close', onClose);
      if (scripted) track.removeEventListener('scroll', fade);
    };
  }, [close]);

  return (
    <>
      <button
        type="button"
        className="icon-button menu-button"
        aria-label="Menu"
        aria-expanded={expanded}
        aria-controls="site-drawer"
        onClick={open}
      >
        <MenuIcon />
      </button>
      <dialog ref={drawer} id="site-drawer" className="drawer" aria-label="Menu">
        <div ref={scroller} className="drawer-scroller">
          <nav ref={sheet} className="drawer-sheet" aria-label="Site">
            <div className="drawer-head">
              <span className="wordmark">GridFold</span>
              <button
                ref={(button) => button?.setAttribute('autofocus', '')}
                type="button"
                className="icon-button"
                aria-label="Close menu"
                onClick={close}
              >
                <CloseIcon />
              </button>
            </div>
            {children}
          </nav>
        </div>
      </dialog>
    </>
  );
}
