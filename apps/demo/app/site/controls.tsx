'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { CheckIcon, CopyIcon, MoonIcon, ResetIcon, SunIcon } from './icons';
import { toggleScheme } from './scheme';

/* ------------------------------------------------------------------ */
/* Links that know where the reader is                                 */
/* ------------------------------------------------------------------ */

const trim = (path: string) => (path.length > 1 ? path.replace(/\/$/, '') : path);

/**
 * A link in the site's navigation. It marks itself as the current page, or with `section` as the
 * part of the site the current page is in.
 */
export function NavLink({
  href,
  section,
  className,
  children,
}: {
  href: string;
  /** Paths under this one count as inside the link's section. */
  section?: string;
  className?: string;
  children: ReactNode;
}) {
  const pathname = trim(usePathname() ?? '/');
  const here = pathname === trim(href);
  const inside = !here && section !== undefined && (pathname === trim(section) || pathname.startsWith(`${trim(section)}/`));
  return (
    <Link href={href} className={className} aria-current={here ? 'page' : inside ? 'true' : undefined}>
      {children}
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Light and dark                                                      */
/* ------------------------------------------------------------------ */

/**
 * Both labels are in the page, and the stylesheet shows the one that applies. So the button is
 * right before any script runs, and stays right when the system setting changes.
 */
export function ThemeToggle() {
  return (
    <button type="button" className="icon-button theme-toggle" onClick={toggleScheme}>
      <span className="to-dark">
        <MoonIcon />
        <span className="visually-hidden">Switch to dark theme</span>
      </span>
      <span className="to-light">
        <SunIcon />
        <span className="visually-hidden">Switch to light theme</span>
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Copying code                                                        */
/* ------------------------------------------------------------------ */

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // No clipboard access, as on a page served without https: copy through a selection instead.
    const box = document.createElement('textarea');
    box.value = text;
    box.setAttribute('readonly', '');
    box.style.position = 'fixed';
    box.style.opacity = '0';
    document.body.appendChild(box);
    box.select();
    let done = false;
    try {
      done = document.execCommand('copy');
    } catch {
      done = false;
    }
    box.remove();
    return done;
  }
}

/**
 * Copies the code of the block it sits in. It reads the text from the page, so a page does not have to
 * carry every piece of code a second time for this button alone.
 */
export function CopyButton({ label = 'Copy' }: { label?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const copy = async (event: ReactMouseEvent<HTMLButtonElement>) => {
    const code = event.currentTarget.closest('figure')?.querySelector('pre')?.textContent ?? '';
    const done = code !== '' && (await copyText(code));
    setState(done ? 'copied' : 'failed');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 2000);
  };

  return (
    <button type="button" className="copy-button" onClick={copy}>
      {state === 'copied' ? <CheckIcon /> : <CopyIcon />}
      <span aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Could not copy' : label}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* The install command, for whichever package manager the reader uses  */
/* ------------------------------------------------------------------ */

const MANAGERS = [
  { name: 'npm', command: 'npm install @gridfold/react' },
  { name: 'pnpm', command: 'pnpm add @gridfold/react' },
  { name: 'yarn', command: 'yarn add @gridfold/react' },
  { name: 'bun', command: 'bun add @gridfold/react' },
] as const;

export function Install() {
  const [manager, setManager] = useState<(typeof MANAGERS)[number]['name']>('npm');
  const command = MANAGERS.find((choice) => choice.name === manager)!.command;
  return (
    <figure className="code install">
      <figcaption className="code-bar">
        <fieldset className="segmented segmented-inline">
          <legend className="visually-hidden">Package manager</legend>
          <div className="segmented-track">
            {MANAGERS.map((choice) => (
              <label key={choice.name} className="segment">
                <input
                  type="radio"
                  name="package-manager"
                  value={choice.name}
                  checked={manager === choice.name}
                  onChange={() => setManager(choice.name)}
                />
                <span>{choice.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <CopyButton />
      </figcaption>
      <pre tabIndex={0}>
        <code>{command}</code>
      </pre>
    </figure>
  );
}

/* ------------------------------------------------------------------ */
/* The frame around a live example                                     */
/* ------------------------------------------------------------------ */

export function ExampleFrame({
  title,
  lines,
  codeFirst,
  code,
  children,
}: {
  title: string;
  /** Lines of code, shown on the switch that opens it. */
  lines: number;
  /** Show the code above the result, open, for a page that is about the code. */
  codeFirst: boolean;
  code: ReactNode;
  children: ReactNode;
}) {
  // A new key throws the example away and starts it again, with its first rows and settings.
  const [run, setRun] = useState(0);
  return (
    <div className="example">
      {codeFirst ? code : null}
      <div className="example-stage" role="group" aria-label={`Live example: ${title}`}>
        <div className="example-bar">
          <span className="example-label">{codeFirst ? 'Result' : 'Live example'}</span>
          <span className="example-title">{title}</span>
          <button type="button" className="copy-button" onClick={() => setRun((n) => n + 1)}>
            <ResetIcon />
            <span>Reset</span>
          </button>
        </div>
        <div className="example-body" key={run}>
          {children}
        </div>
      </div>
      {codeFirst ? null : (
        <details className="example-code">
          <summary>
            Code for this example <span className="example-lines">{lines} lines</span>
          </summary>
          {code}
        </details>
      )}
    </div>
  );
}
