/**
 * Options and methods that are on the main branch but not in the latest release on npm. The
 * reference marks them, so nobody looks for them in a version that does not have them.
 *
 * Empty this list when a release is made (see "Releasing" in CONTRIBUTING.md).
 */
export const UNRELEASED: string[] = [
  'fillHandle',
  'contextMenu',
  'pinnedTopRows',
  'pinnedBottomRows',
  'totalRow',
  'fillRangeTo',
  'fillSelection',
  'fillDown',
  'getPinnedRows',
];
