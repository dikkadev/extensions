# Print Page Images

A Chrome extension that uses Chrome's print engine to generate the page's real print layout and then converts each printed page into an image.

## What it does

- Uses the browser's actual print rendering instead of viewport screenshots.
- Applies print media rules, pagination, and page sizing like Print / Save as PDF.
- Converts each printed page into a PNG image and shows the results in an extension preview tab.
- Lets you switch between actual-size and grid views, select images, and download selected pages individually or as a ZIP.

## Load it in Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select `print-page-images-extension`.

## Use it

1. Open the page you want to print.
2. Click the extension action.
3. Pick a paper size, orientation mode, and whether to include backgrounds. Use `Custom` if you want to set width and height manually, in `mm` or `in`.
4. Click **Generate Images**.
5. Wait for the preview tab to render the generated page images.
6. Toggle between actual-size and grid view, select the pages you want, and download them individually or as a ZIP.

## Notes

- This works on `http`, `https`, and `file` pages.
- For local files, Chrome also requires enabling **Allow access to file URLs** on the extension details page.
- Internally it still uses Chrome's print pipeline first, then rasterizes the printed pages into images.
- `Orientation: Auto` respects the site's print CSS. Explicit portrait or landscape overrides it.
- `A4` is the default paper preset, and the preview defaults to grid view.
