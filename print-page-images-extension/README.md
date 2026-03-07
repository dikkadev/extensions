# Print Page Images

A Chrome extension that uses Chrome's own print engine to generate the page's real print layout and opens that result as a PDF preview.

## What it does

- Uses the browser's actual print rendering instead of viewport screenshots.
- Applies print media rules, pagination, and page sizing like Print / Save as PDF.
- Opens the generated result in an extension preview tab.
- Lets you download the PDF directly.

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
5. Wait for the preview tab to open the generated PDF.
6. Print from the PDF viewer or download it.

## Notes

- This works on `http`, `https`, and `file` pages.
- For local files, Chrome also requires enabling **Allow access to file URLs** on the extension details page.
- Some sites may still differ slightly from system print dialogs because Chrome extension access is using the browser's DevTools print pipeline.
