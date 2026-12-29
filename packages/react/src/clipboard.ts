export function writeClipboard(text: string): void {
  const legacy = () => {
    const area = document.createElement('textarea');
    const active = document.activeElement as HTMLElement | null;
    area.value = text;
    area.setAttribute('aria-hidden', 'true');
    area.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand('copy');
    } catch {
      // Nothing more can be done without clipboard access.
    }
    area.remove();
    active?.focus({ preventScroll: true });
  };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).catch(legacy);
  else legacy();
}

/** Reads the clipboard. Rejects when the browser, or the person it asks, does not allow it. */
export async function readClipboard(): Promise<string> {
  if (!navigator.clipboard?.readText) throw new Error('The clipboard cannot be read here.');
  return navigator.clipboard.readText();
}
