import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SCHEME_SCRIPT } from './site/scheme-script';
import { SiteHeader } from './site/shell';
import { TOC_STYLE } from './site/toc-style';

import '@fontsource/fira-sans/400.css';
import '@fontsource/fira-sans/500.css';
import '@fontsource/fira-sans/600.css';
import '@fontsource/fira-sans-condensed/600.css';
import '@gridfold/react/styles.css';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'GridFold: a data grid for React and Next.js', template: '%s · GridFold' },
  description:
    'An open-source data grid for React and Next.js. MIT licensed, written in TypeScript, with no runtime dependencies besides React.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Adds the tag that says which colour scheme to draw, before anything is drawn. */}
        <script dangerouslySetInnerHTML={{ __html: SCHEME_SCRIPT }} />
        <noscript>
          <meta name="color-scheme" content="light dark" />
        </noscript>
        <style dangerouslySetInnerHTML={{ __html: TOC_STYLE }} />
      </head>
      <body>
        <a className="skip-link" href="#content">
          Skip to the content
        </a>
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
