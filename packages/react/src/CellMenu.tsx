import { formatText, type GridStore } from '@gridfold/core';
import { useState } from 'react';
import { readClipboard, writeClipboard } from './clipboard';
import { MenuItem, onMenuKeyDown } from './ColumnMenu';
import { CopyIcon, CutIcon, DownloadIcon, PasteIcon } from './icons';

/** `Ctrl+C`, or `⌘C` on a Mac. */
function shortcut(letter: string): string {
  return /Mac|iPhone|iPad/.test(navigator.platform) ? `⌘${letter}` : `Ctrl+${letter}`;
}

function Keys({ letter }: { letter: string }) {
  return (
    <span className="gf-menu-keys" aria-hidden="true">
      {shortcut(letter)}
    </span>
  );
}

/** The contents of the menu a right-click on a cell opens. It acts on the selected cells. */
export function CellMenu({ store, editable, onClose }: { store: GridStore; editable: boolean; onClose: () => void }) {
  const text = store.getLocaleText();
  const [blocked, setBlocked] = useState(false);
  const run = (action: () => void) => () => {
    action();
    onClose();
  };
  const paste = async () => {
    let pasted: string;
    try {
      pasted = await readClipboard();
    } catch {
      setBlocked(true);
      return;
    }
    if (pasted !== '') store.pasteText(pasted);
    onClose();
  };

  return (
    <div className="gf-menu" role="menu" aria-label={text.cellMenu} onKeyDown={onMenuKeyDown}>
      {editable && (
        <MenuItem
          icon={<CutIcon />}
          label={text.cut}
          trailing={<Keys letter="X" />}
          onSelect={run(() => {
            writeClipboard(store.getRangesAsText());
            store.clearRangeCells();
          })}
        />
      )}
      <MenuItem
        icon={<CopyIcon />}
        label={text.copy}
        trailing={<Keys letter="C" />}
        onSelect={run(() => writeClipboard(store.getRangesAsText()))}
      />
      {editable && (
        <MenuItem icon={<PasteIcon />} label={text.paste} trailing={<Keys letter="V" />} onSelect={() => void paste()} />
      )}
      {blocked && (
        <p className="gf-empty-note gf-menu-note" role="alert">
          {formatText(text.pasteBlocked, { keys: shortcut('V') })}
        </p>
      )}
      <div className="gf-menu-separator" role="separator" />
      <MenuItem icon={<DownloadIcon />} label={text.exportCsv} onSelect={run(() => store.exportDataAsCsv())} />
      {store.getSelectedIdSet().size > 0 && (
        <MenuItem
          icon={<DownloadIcon />}
          label={text.exportSelectedCsv}
          onSelect={run(() => store.exportDataAsCsv({ onlySelected: true }))}
        />
      )}
    </div>
  );
}
