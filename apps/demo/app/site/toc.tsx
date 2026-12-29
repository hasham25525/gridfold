'use client';

import { useEffect, useRef, useState } from 'react';

export interface TocEntry {
  id: string;
  text: string;
  level: 2 | 3;
}

/**
 * The list of sections beside a page, with the one being read marked.
 *
 * Where the browser can track which link's target is in view (`scroll-target-group`), the
 * stylesheet marks it and this only tells assistive technology. Elsewhere it watches the sections
 * itself and marks the link with a class the same rule styles.
 */
export function Toc({ items }: { items: TocEntry[] }) {
  const list = useRef<HTMLElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const [watched, setWatched] = useState(false);

  useEffect(() => {
    const nav = list.current;
    if (!nav) return;

    if (CSS.supports('scroll-target-group: auto')) {
      const sync = () => {
        const current = nav.querySelector<HTMLAnchorElement>('a:target-current');
        setActive(current ? decodeURIComponent(current.hash.slice(1)) : null);
      };
      // The browser settles which link is current while it draws a frame. A read made in the
      // `scrollend` event, or at the start of the frame after it, still gets the link from before
      // the scroll, so this waits for the frame after that one.
      let frame = 0;
      const afterScroll = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(sync);
        });
      };
      sync();
      document.addEventListener('scrollend', afterScroll);
      return () => {
        cancelAnimationFrame(frame);
        document.removeEventListener('scrollend', afterScroll);
      };
    }

    setWatched(true);
    const order = items.map((item) => item.id);
    const inView = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) inView.add(entry.target.id);
          else inView.delete(entry.target.id);
        }
        // A section and a part of it can both cross the middle of the window: the part wins.
        const current = order.filter((id) => inView.has(id)).pop();
        if (current) setActive(current);
      },
      { rootMargin: '-50% 0px -50% 0px', threshold: 0 }
    );
    for (const id of order) {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, [items]);

  if (items.length === 0) return null;
  return (
    <nav ref={list} className="toc" aria-labelledby="toc-title">
      <h2 id="toc-title" className="toc-title">
        On this page
      </h2>
      <ul>
        {items.map((item) => (
          <li key={item.id} className={item.level === 3 ? 'toc-sub' : undefined}>
            <a
              href={`#${item.id}`}
              className={watched && active === item.id ? 'target-current' : undefined}
              aria-current={active === item.id ? 'true' : undefined}
            >
              {item.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
