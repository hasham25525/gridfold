import { expect, type Locator, type Page } from '@playwright/test';

/** The demo page, named the way a person would describe it. */
export class DemoPage {
  readonly grid: Locator;
  readonly status: Locator;

  constructor(readonly page: Page) {
    this.grid = page.getByRole('grid', { name: 'People' });
    this.status = page.getByRole('status').first();
  }

  /** Opens the demo. 1,000 rows keep the tests quick; pass 100_000 for the full set. */
  async open(rows: 1_000 | 100_000 = 1_000): Promise<void> {
    await this.page.goto('/demo/');
    await this.page.getByRole('combobox', { name: 'Rows', exact: true }).selectOption(String(rows));
    await expect(this.status).toContainText(rows.toLocaleString('en-US'));
  }

  /** A row by its place in the grid, counted from 0. */
  row(index: number): Locator {
    return this.grid.locator(`[data-row-index="${index}"]`).first();
  }

  cell(row: number, colId: string): Locator {
    return this.row(row).locator(`[data-col-id="${colId}"]`).first();
  }

  header(name: string): Locator {
    return this.grid.getByRole('columnheader').filter({ has: this.page.getByText(name, { exact: true }) });
  }

  /** The part of a header that sorts it and takes the keyboard focus. */
  headerLabel(name: string): Locator {
    return this.header(name).getByRole('button', { name, exact: true });
  }

  /** Presses the mouse on one thing and moves it to a cell. The button stays down. */
  async drag(from: Locator, to: Locator): Promise<void> {
    const a = (await from.boundingBox())!;
    const b = (await to.boundingBox())!;
    await this.page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await this.page.mouse.down();
    await this.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  }

  /** The square in the corner of the selected cells. */
  get fillHandle(): Locator {
    return this.grid.locator('.gf-fill-handle');
  }

  /** Opens a column's menu from the keyboard. */
  async openMenu(name: string): Promise<Locator> {
    await this.headerLabel(name).focus();
    await this.page.keyboard.press('Alt+ArrowDown');
    const menu = this.page.getByRole('menu', { name });
    await expect(menu).toBeVisible();
    return menu;
  }

  /** What a column shows in the rows drawn now, from top to bottom. */
  async shown(colId: string): Promise<string[]> {
    return this.grid.locator('[data-row-index]').evaluateAll(
      (rows, id) =>
        rows
          .sort((a, b) => Number(a.getAttribute('data-row-index')) - Number(b.getAttribute('data-row-index')))
          .map((row) => row.querySelector(`[data-col-id="${id}"]`)?.textContent ?? ''),
      colId,
    );
  }

  async shownNumbers(colId: string): Promise<number[]> {
    return (await this.shown(colId)).map(toNumber);
  }
}

/** `102,000` as 102000. */
export function toNumber(text: string): number {
  return Number(text.replaceAll(',', ''));
}
