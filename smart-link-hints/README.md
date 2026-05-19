# Smart Link Hints

A Manifest V3 Chrome extension for keyboard-driven link and control hinting.

## MVP behavior

- `Alt+F` enters hint mode for activating targets in the current tab.
- `Alt+Shift+F` enters hint mode for opening link targets in a new window.
- New-window activation asks Chrome to match the source tab's incognito state; normal tabs remain normal, incognito tabs open incognito windows.
- `Esc` exits, `Backspace` edits the current label/filter input, and `Enter` activates the best visible match.
- Hints are drawn in an isolated Shadow DOM overlay with stable labels.
- Targets are scored so central, semantic controls tend to get shorter labels.
- Type labels for exact activation or any target text to fuzzy-filter without relabeling.
- Inputs, textareas, and selects are focused instead of clicked.

## Install locally

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select this `smart-link-hints` directory.

## Scope and known limitations

This is the greenfield MVP from `new_extension.txt`, not a Vimium replacement yet.

- Cross-frame coordination is not implemented.
- Closed Shadow DOM remains inaccessible.
- New-window mode only works for elements with an anchor URL; custom controls fall back to normal activation.
- Incognito behavior requires enabling this unpacked extension in incognito at `chrome://extensions`.
- Some highly custom web apps may need future site-specific include/exclude selectors.
