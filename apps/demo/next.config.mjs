import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The repository root. Naming it keeps Next from guessing when a parent folder has a lockfile of its own.
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// The site shows which version of the packages it documents.
const { version } = JSON.parse(readFileSync(path.join(root, 'packages', 'react', 'package.json'), 'utf8'));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Plain files in `out/`, so any static host can serve the site.
  output: 'export',
  // Each page is a folder with an index.html, which every static host finds at `/docs/columns/`.
  trailingSlash: true,
  // Set by .github/workflows/pages.yml, because GitHub Pages serves the site under the repository's name.
  basePath: process.env.DEMO_BASE_PATH || undefined,
  // The same path, and the version, for code that builds its own links and labels.
  env: {
    NEXT_PUBLIC_BASE_PATH: process.env.DEMO_BASE_PATH ?? '',
    NEXT_PUBLIC_GRID_VERSION: version,
  },
  outputFileTracingRoot: root,
  turbopack: { root },
};

export default nextConfig;
