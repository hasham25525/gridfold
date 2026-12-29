import { expect, test, type Page } from '@playwright/test';

/** Everything a page logs as an error, and every file it asks for that is not there. */
function watchForErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

const scheme = (page: Page) => page.locator('meta[name="color-scheme"]').first();
const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Documentation' });

test('every page of the documentation opens, with its own title and no errors', async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Getting started');

  const pages = await sidebar(page)
    .getByRole('link')
    .evaluateAll((links) => links.map((link) => ({ href: link.getAttribute('href')!, name: link.textContent! })));
  expect(pages.length).toBeGreaterThanOrEqual(16);

  for (const { href, name } of pages) {
    await page.goto(href);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
    await expect(page).toHaveTitle(`${name} · GridFold`);
    // The page you are on is marked in the list of pages.
    await expect(sidebar(page).getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'page');
    // Nothing is wider than the window.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('moving between pages does not load the site again', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => ((window as unknown as { stayed: boolean }).stayed = true));
  await sidebar(page).getByRole('link', { name: 'Columns' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Columns');
  await expect(page).toHaveURL(/\/docs\/columns\/$/);
  expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);

  await page.getByRole('link', { name: /^Next/ }).last().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rows and data');
});

test('the first example is a working grid', async ({ page }) => {
  await page.goto('/');
  const example = page.getByRole('group', { name: 'Live example: Filters, editing and a status bar' });
  const grid = example.getByRole('grid');
  const firstName = () => grid.locator('[data-row-index="0"] [data-col-id="name"]');
  await expect(firstName()).toHaveText('Ada Okafor');

  await grid.getByRole('button', { name: 'Salary', exact: true }).click();
  await expect(grid.getByRole('columnheader').filter({ hasText: 'Salary' })).toHaveAttribute('aria-sort', 'ascending');
  await expect(firstName()).not.toHaveText('Ada Okafor');

  // Reset starts the example again.
  await example.getByRole('button', { name: 'Reset' }).click();
  await expect(firstName()).toHaveText('Ada Okafor');
  await expect(grid.getByRole('columnheader').filter({ hasText: 'Salary' })).toHaveAttribute('aria-sort', 'none');
});

test('an example shows the code it runs', async ({ page }) => {
  await page.goto('/');
  const code = page.locator('details.example-code').first();
  await expect(code.locator('pre').first()).toBeHidden();
  await code.locator('> summary').click();
  await expect(code.locator('pre').first()).toContainText("import { DataGrid, type ColDef } from '@gridfold/react';");
  // What is only there for this site is not shown.
  await expect(code.locator('pre').first()).not.toContainText('useDocsTheme');
});

test('the install command can be switched and copied', async ({ page }) => {
  // The clipboard is replaced by a note of what was written to it, so this runs in every browser.
  await page.addInitScript(() => {
    const written: string[] = [];
    (window as unknown as { written: string[] }).written = written;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void written.push(text) },
    });
  });
  await page.goto('/');
  const install = page.locator('figure.install');
  await expect(install.locator('pre')).toHaveText('npm install @gridfold/react');

  await install.getByRole('radio', { name: 'pnpm' }).check({ force: true });
  await expect(install.locator('pre')).toHaveText('pnpm add @gridfold/react');

  await install.getByRole('button', { name: 'Copy' }).click();
  await expect(install.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { written: string[] }).written)).toEqual(['pnpm add @gridfold/react']);
});

test('search finds an option and goes to it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Search' }).click();
  const box = page.getByRole('combobox', { name: 'Search the documentation' });
  await expect(box).toBeFocused();

  await box.fill('pinnedTopRows');
  const results = page.getByRole('listbox').getByRole('option');
  await expect(results.first()).toContainText('pinnedTopRows');
  await expect(results.first()).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(/\/docs\/grid-options\/#pinnedTopRows$/);
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.locator('#pinnedTopRows')).toBeInViewport();
});

test('search opens from the keyboard, moves with the arrows and closes with Escape', async ({ page }) => {
  await page.goto('/docs/keyboard/');
  await page.locator('h1').click();
  await page.keyboard.press('/');
  const box = page.getByRole('combobox', { name: 'Search the documentation' });
  await expect(box).toBeFocused();

  await box.fill('filter');
  const results = page.getByRole('listbox').getByRole('option');
  await expect(results.nth(1)).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(results.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(results.first()).toHaveAttribute('aria-selected', 'false');

  await box.fill('qqqqzzzz');
  await expect(page.getByRole('status').filter({ hasText: 'Nothing found' })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('typing a slash in a grid does not open the search', async ({ page }) => {
  await page.goto('/');
  const grid = page.getByRole('group', { name: /^Live example: Filters/ }).getByRole('grid');
  await grid.locator('[data-row-index="0"] [data-col-id="name"]').click();
  await page.keyboard.press('/');
  await expect(page.getByRole('combobox', { name: 'Search the documentation' })).toBeHidden();
});

test('the switch between light and dark is kept, and goes back to following the system', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const light = await background();
  await expect(scheme(page)).toHaveAttribute('content', 'light dark');

  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await expect(scheme(page)).toHaveAttribute('content', 'dark');
  expect(await background()).not.toBe(light);
  // The grids on the page follow.
  await expect(page.locator('.gf-grid').first()).toHaveAttribute('data-gf-theme', 'dark');

  // Still dark on the next page and after loading again, before any script of the page has run.
  await page.goto('/docs/columns/');
  await expect(scheme(page)).toHaveAttribute('content', 'dark');
  expect(await background()).not.toBe(light);

  // Back to what the system has: nothing is kept, so the site follows the system from here on.
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect(scheme(page)).toHaveAttribute('content', 'light dark');
  expect(await page.evaluate(() => localStorage.getItem('color-scheme'))).toBeNull();
  expect(await background()).toBe(light);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await background()).not.toBe(light);
});

test('a link to an option lands on it', async ({ page }) => {
  await page.goto('/docs/grid-options/#pagination');
  const option = page.locator('#pagination');
  await expect(option).toBeInViewport();
  await expect(option).toContainText('Splits the rows into pages.');
  // The sticky header does not cover it.
  const top = await option.evaluate((element) => element.getBoundingClientRect().top);
  const header = await page.locator('.site-header').evaluate((element) => element.getBoundingClientRect().bottom);
  expect(top).toBeGreaterThanOrEqual(header);
});

test('the list of sections follows the page', async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 800 });
  await page.goto('/docs/rows/');
  const toc = page.getByRole('navigation', { name: 'On this page' });
  await toc.getByRole('link', { name: 'Pagination' }).click();
  await expect(page).toHaveURL(/#pagination$/);
  await expect(page.locator('#pagination')).toBeInViewport();
  await expect(toc.getByRole('link', { name: 'Pagination' })).toHaveAttribute('aria-current', 'true');
  await expect(toc.locator('[aria-current="true"]')).toHaveCount(1);
});

test('the first Tab offers to skip to the content', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Safari moves Tab between links only when its own setting says so');
  await page.goto('/docs/editing/');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to the content' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#content$/);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('the pages are in a menu that opens and closes', async ({ page }) => {
    await page.goto('/');
    await expect(sidebar(page)).toBeHidden();
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    await expect(menu).toHaveAttribute('aria-expanded', 'false');

    await menu.click();
    const drawer = page.getByRole('dialog', { name: 'Menu' });
    await expect(drawer).toBeVisible();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expect(drawer.getByRole('link', { name: 'Getting started' })).toHaveAttribute('aria-current', 'page');

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');

    // Choosing a page goes there and closes the menu.
    await menu.click();
    await drawer.getByRole('link', { name: 'Editing' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editing');
    await expect(drawer).toBeHidden();
  });

  test('nothing is wider than the screen, and tables scroll inside themselves', async ({ page }) => {
    for (const path of ['/', '/docs/keyboard/', '/docs/grid-api/', '/docs/theming/']) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), path).toBe(true);
    }
  });
});

test('the demo has moved to its own page and still works', async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Site' }).getByRole('link', { name: 'Demo' }).click();
  await expect(page).toHaveURL(/\/demo\/$/);
  await expect(page.getByRole('grid', { name: 'People' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Site' }).getByRole('link', { name: 'Demo' })).toHaveAttribute('aria-current', 'page');
  expect(errors).toEqual([]);
});

test('the files for programs that read the documentation are there', async ({ request }) => {
  const index = await request.get('/llms.txt');
  expect(index.ok()).toBe(true);
  expect(await index.text()).toContain('# GridFold');

  const full = await request.get('/llms-full.txt');
  expect(await full.text()).toContain('npm install @gridfold/react');

  const search = await request.get('/search.json');
  expect((await search.json()).length).toBeGreaterThan(300);
});

test('a page that is not there says so, with a way back', async ({ page }) => {
  const response = await page.goto('/docs/no-such-page/');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: /documentation/i }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Getting started');
});
