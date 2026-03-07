# Print Page Images

A Chrome extension that captures the current page as sequential screenshots and opens a print-friendly extension page where each screenshot becomes a printable image page.

## What it does

- Captures the full height of the active tab by scrolling and taking screenshots.
- Hides most fixed and sticky elements during capture to reduce repeated headers.
- Opens a dedicated print view and streams each captured image into it.
- Lets you print the result with the browser's normal print flow.

## Load it in Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select `print-page-images-extension`.

## Use it

1. Open the page you want to print.
2. Click the extension action.
3. Pick a capture delay if the page is heavy or lazy-loads while scrolling.
4. Click **Capture Current Page**.
5. Wait for the print view tab to finish receiving images.
6. Click **Print** in the print view.

## Notes

- This works best on normal `http` and `https` pages.
- Very long pages can produce a lot of image data and may be slow.
- Some sites with aggressive lazy-loading, video overlays, or anti-capture behavior may still need a slower delay.
