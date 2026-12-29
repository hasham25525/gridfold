# Contributing to GridFold

Thank you for helping. This page says how to take part, how the code is put together, and what a change
needs before it can be merged.

Everyone taking part is expected to follow the [code of conduct](CODE_OF_CONDUCT.md).

## Ways to help

- **Report a bug.** Open an issue with the bug form. Say what you did, what you expected and what
  happened, with the smallest column definitions and rows that show it. A change to `apps/demo` that
  reproduces the problem is ideal.
- **Suggest a feature.** Open an issue with the feature form before writing code, so the shape of it can
  be agreed first. The README lists what is planned under "Not built yet"; those are good places to start.
- **Send a fix or a feature.** See "Sending a change" below.
- **Improve the words.** The README, the [documentation](#the-documentation), the comments on public
  options and the demo's text are all fair game. Every page of the documentation ends with a link that
  opens it for editing on GitHub.

To report a security problem, do not open a public issue; see [SECURITY.md](SECURITY.md).

## Good first changes

New here? Any of these is useful, and none needs you to know the whole code base. Open an issue to say
you are taking one, so two people do not do the same work.

- **Try the [live demo](https://hammad2914.github.io/gridfold/demo/) and report what feels wrong.** No code
  needed. The browser tests cover the basics in Chromium, Firefox and WebKit, but nobody has yet used it
  by hand on a phone, in Safari or with a screen reader, so those are especially welcome.
- **More browser tests.** `e2e/grid.spec.ts` covers the basics. Pasting, dragging a header to move or
  resize it, value-list filters and the other editors have none yet.

Bigger pieces are in the README under [Not built yet](README.md#not-built-yet).

## Getting started

Fork the repository on GitHub, then:

```sh
git clone https://github.com/YOUR-USERNAME/gridfold.git
cd gridfold
npm install
npm start
```

`npm start` builds the packages and opens the demo on http://localhost:3210.

Node 20 or later. The repository is an npm workspace: `packages/core`, `packages/react` and `apps/demo`.
`npm run check` builds, typechecks and tests in one go; it is what the CI runs.

The demo uses the built packages. While working on one, run its watcher in a second terminal, for
example `npm run dev -w @gridfold/react`, and the demo picks up each rebuild.

## Sending a change

1. In your fork, make a branch from `main`.
2. Make the change, with what the next section asks for.
3. Run `npm run check`.
4. Open a pull request. Say what it changes and why, and link the issue it answers. Small pull requests
   that do one thing are reviewed soonest.

By sending a pull request you agree that your contribution is licensed under the project's
[MIT licence](LICENSE).

## What a change needs

1. **Tests.** Engine behaviour gets a test in `packages/core/test`. What the component draws first gets
   a test in `packages/react/test`, which renders to a string as a server would. What happens on a
   click, a drag or a key press gets a test in `e2e`; see "Browser tests" below.
2. **Types.** `npm run typecheck` passes. Public options and API methods carry a one-line comment saying
   what they do, because those comments are the reference documentation.
3. **A look in the browser.** Run the demo and try the change with the mouse and with the keyboard, in
   the light and dark themes.
4. **The words.** When the change adds or alters something a user of the grid would see: the README, the
   page of the [documentation](#the-documentation) it belongs on, and a line in
   [CHANGELOG.md](CHANGELOG.md) under "Unreleased". A new option or method that is not yet on npm also
   goes in `apps/demo/app/site/unreleased.ts`, which marks it "Next release" in the documentation.

## The documentation

The website in `apps/demo` is the documentation, with the demo at `/demo/`. `npm start` opens it.

- **Guides** are Markdown files in `apps/demo/content`, one for each page. To add a page, add a file and
  list it in `apps/demo/app/site/nav.ts`.
- **The reference pages are not written by hand.** They are made from the one-line comments in
  `packages/core/src/types.ts` and `packages/react/src/types.ts`, and the plain `/* group */` comments
  there are their headings. To change what the reference says, change the comment.
- **Live examples** are real components in `apps/demo/app/examples`. A page shows one with
  `{{example name}}`, and prints the same file as its code, so the code a reader copies is the code that
  runs. Lines marked `// docs-only` are for the site and are left out of what is shown.
- A page can also use `{{install}}`, `{{api GridApi}}`, `{{types RowNode}}`, `{{tokens}}`, `{{locale}}`
  and `{{pages columns rows}}`; `apps/demo/app/site/docs.ts` says what each does.

`npm test` reads every page and fails when a link or an anchor leads nowhere, when a guide calls a method
or passes a prop that does not exist, or when a public option has no comment. Write as the pages do:
short sentences, plain words, and code that runs as shown.

## Browser tests

The tests in `e2e` use the built site in Chromium, Firefox and WebKit, the engine of Safari. They run on
every pull request, so running them yourself is optional:

```sh
npx playwright install      # once, to download the test browsers
npm run demo:build          # after every change to the code
npm run test:browser        # add -- --project=chromium for one browser, or -- --ui to watch
```

Find things the way a person or a screen reader would, by role and name. `e2e/demo-page.ts` has the
common ones. `e2e/grid.spec.ts` tests the grid through the demo, and `e2e/docs.spec.ts` tests the
documentation: its pages, search, menu and theme switch.

## How the code is laid out

**`@gridfold/core` holds every decision; `@gridfold/react` only draws.** If a feature can be described
without the words "element", "pixel" or "click", it belongs in the core, where it can be tested without a
browser.

- `GridStore` (`packages/core/src/store.ts`) owns the state and implements `GridApi`. State is replaced,
  never mutated: each change goes through `commit()`, which bumps a version and tells subscribers.
- Rows flow through a pipeline of memoised steps: rows → filtered → sorted → grouped → flattened → paged
  → laid out. A step runs again only when its inputs changed, so keep each step's inputs narrow.
- The React package subscribes with `useSyncExternalStore`. `Body` draws only the rows and columns in
  view. `Row` and `Cell` are memoised and take plain props; they must not read context, or every cell
  would redraw on every change.
- What the store needs from the screen (scroll a row into view, measure a column) goes through the small
  `ViewBridge` interface.

## Conventions

- TypeScript, strict. No runtime dependencies in either package.
- Class names start with `gf-`; custom properties with `--gf-`. Colours and sizes go through a custom
  property, never a literal in a rule.
- Every string the user can read comes from `localeText` (`packages/core/src/locale.ts`).
- Everything that can be done with the mouse can be done with the keyboard, and keeps a visible focus
  mark.
- The component must render on the server. Do not touch `window` or `document` while rendering; use an
  effect.
- Examples, tests and the demo use plain, made-up data that anyone can read: people, cities, fruit. No
  real company names and no trade jargon.

## Original work only

GridFold is MIT licensed, and everything in it must be yours to contribute under that licence. Do not
copy code from other grid libraries, whatever their licence, and in particular not from commercial or
"enterprise" editions. Describing a behaviour and writing it afresh is fine; pasting an implementation is
not.

## Releasing (maintainers)

Both packages always carry the same version.

1. `npm run version:set -- 0.2.0` writes the version into both packages, the demo and the root.
2. Move the "Unreleased" entries of `CHANGELOG.md` under a heading for the new version, and empty the
   list in `apps/demo/app/site/unreleased.ts`, so the documentation stops marking them "Next release".
3. `npm install` (to refresh the lock file), then `npm run check` and `npm run pack:check`, which lists
   exactly what each package would publish.
4. Commit, tag `v0.2.0`, push, and publish a GitHub release for the tag. The `Release` workflow then
   builds, tests and publishes both packages to npm.

The workflow has no npm token. npm trusts it by name instead, which an owner of the npm packages sets up
once for each package:

```sh
npm trust github @gridfold/core --repo hammad2914/gridfold --file release.yml --allow-publish
npm trust github @gridfold/react --repo hammad2914/gridfold --file release.yml --allow-publish
```

Do this just before a release: npm drops a new setup that has not published anything within two days.
After that first release it stays. Renaming the repository or `release.yml` means setting it up again.

To publish by hand instead: `npm publish -w @gridfold/core -w @gridfold/react`.
