# Print Page Images

A Chrome extension that uses Chrome's own print engine to generate the page's real print layout and then converts each printed page into an image.

## What it does

- Uses the browser's actual print rendering instead of viewport screenshots.
- Applies print media rules, pagination, and page sizing like Print / Save as PDF.
- Converts each printed page into a PNG image and shows the results in an extension preview tab.
- Lets you print those generated images if needed.

## Load it in Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select `print-page-images-extension`.

## Use it

1. Open the page you want to print.
2. Click the extension action.
3. Pick a paper size and whether to include backgrounds.
4. Click **Open Print Layout**.
5. Wait for the preview tab to render the generated page images.
6. Print those images if you want a paper copy.

## Notes

- This works on `http`, `https`, and `file` pages.
- For local files, Chrome also requires enabling **Allow access to file URLs** on the extension details page.
- Internally it still uses Chrome's print pipeline first, then rasterizes the printed pages into images.
