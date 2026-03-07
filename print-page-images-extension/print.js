import * as pdfjsLib from "./vendor/pdf.min.mjs";

pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL("vendor/pdf.worker.min.mjs");

const pageTitle = document.getElementById("pageTitle");
const pageMeta = document.getElementById("pageMeta");
const progress = document.getElementById("progress");
const pages = document.getElementById("pages");
const actualSizeButton = document.getElementById("actualSizeButton");
const gridButton = document.getElementById("gridButton");
const themeToggle = document.getElementById("themeToggle");
const selectAllButton = document.getElementById("selectAllButton");
const clearSelectionButton = document.getElementById("clearSelectionButton");
const selectionSummary = document.getElementById("selectionSummary");
const downloadSelectedButton = document.getElementById("downloadSelectedButton");
const downloadZipButton = document.getElementById("downloadZipButton");

const token = location.hash.slice(1);
const port = chrome.runtime.connect({ name: "print-view" });
const renderedPages = [];
let currentTitle = "print-layout";

initialize();

actualSizeButton.addEventListener("click", () => setLayout("actual"));
gridButton.addEventListener("click", () => setLayout("grid"));
themeToggle.addEventListener("click", toggleTheme);
selectAllButton.addEventListener("click", () => setAllSelected(true));
clearSelectionButton.addEventListener("click", () => setAllSelected(false));
downloadSelectedButton.addEventListener("click", downloadSelectedIndividually);
downloadZipButton.addEventListener("click", downloadSelectedAsZip);

port.onMessage.addListener((message) => {
  if (message?.type === "pdf") {
    currentTitle = message.meta?.title || "print-layout";
    pageTitle.textContent = currentTitle;
    pageMeta.textContent = buildMetaLine(message.meta || {});
    progress.textContent = "Rendering printed pages to images...";
    renderPdfPages(message.pdfData).catch((error) => {
      progress.textContent = error.message || "Could not render print-layout images.";
    });
    return;
  }

  if (message?.type === "complete" && !pages.children.length) {
    progress.textContent = "Finishing image rendering...";
  }
});

port.postMessage({ type: "ready", token });

async function initialize() {
  const { uiTheme = "dark", previewLayout = "grid" } = await chrome.storage.local.get([
    "uiTheme",
    "previewLayout"
  ]);

  applyTheme(uiTheme);
  setLayout(previewLayout, false);
  updateToolbarState();
}

async function renderPdfPages(base64Data) {
  clearExistingPages();

  const binary = atob(base64Data);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    progress.textContent = `Rendering image ${pageNumber} of ${pdf.numPages}...`;
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { alpha: false });

    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);

    await page.render({ canvasContext: context, viewport }).promise;

    const pageData = await canvasToPageData(canvas, pageNumber);
    renderedPages.push(pageData);
    appendImagePage(pageData);
  }

  setAllSelected(true);
  progress.textContent = `Rendered ${pdf.numPages} print-layout image${pdf.numPages === 1 ? "" : "s"}.`;
}

function appendImagePage(pageData) {
  const figure = document.createElement("figure");
  figure.className = "sheet";
  figure.dataset.id = pageData.id;

  const header = document.createElement("div");
  header.className = "sheet-header";

  const meta = document.createElement("div");
  meta.className = "sheet-meta";

  const selectButton = document.createElement("button");
  selectButton.type = "button";
  selectButton.className = "page-button";
  selectButton.addEventListener("click", () => togglePageSelection(pageData.id));

  const label = document.createElement("div");

  const title = document.createElement("div");
  title.className = "sheet-label";
  title.textContent = `Page ${pageData.pageNumber}`;

  const subtle = document.createElement("div");
  subtle.className = "sheet-subtle";
  subtle.textContent = `${Math.round(pageData.width)} x ${Math.round(pageData.height)} px`;

  label.append(title, subtle);
  meta.append(selectButton, label);

  const quickDownload = document.createElement("button");
  quickDownload.type = "button";
  quickDownload.className = "quick-download";
  quickDownload.textContent = "Download PNG";
  quickDownload.addEventListener("click", () => downloadBlob(pageData.blob, pageData.filename));

  header.append(meta, quickDownload);

  const image = document.createElement("img");
  image.src = pageData.url;
  image.alt = `Printed page ${pageData.pageNumber}`;
  image.addEventListener("click", () => togglePageSelection(pageData.id));

  figure.append(header, image);
  pages.appendChild(figure);
  syncPageSelectionUi(pageData.id);
}

function canvasToPageData(canvas, pageNumber) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Failed to convert a printed page into an image."));
        return;
      }

      resolve({
        id: crypto.randomUUID(),
        pageNumber,
        blob,
        url: URL.createObjectURL(blob),
        filename: `${slugify(currentTitle)}-page-${String(pageNumber).padStart(2, "0")}.png`,
        selected: false,
        width: canvas.width,
        height: canvas.height
      });
    }, "image/png");
  });
}

function clearExistingPages() {
  for (const page of renderedPages) {
    URL.revokeObjectURL(page.url);
  }

  renderedPages.length = 0;
  pages.replaceChildren();
  updateToolbarState();
}

function togglePageSelection(id) {
  const page = renderedPages.find((entry) => entry.id === id);
  if (!page) {
    return;
  }

  page.selected = !page.selected;
  syncPageSelectionUi(id);
  updateToolbarState();
}

function setAllSelected(selected) {
  for (const page of renderedPages) {
    page.selected = selected;
    syncPageSelectionUi(page.id);
  }

  updateToolbarState();
}

function syncPageSelectionUi(id) {
  const page = renderedPages.find((entry) => entry.id === id);
  const sheet = pages.querySelector(`[data-id="${id}"]`);
  if (!page || !sheet) {
    return;
  }

  const button = sheet.querySelector(".page-button");
  button.textContent = page.selected ? "Selected" : "Select";
  button.classList.toggle("selected", page.selected);
  sheet.classList.toggle("selected", page.selected);
}

function updateToolbarState() {
  const selectedCount = renderedPages.filter((page) => page.selected).length;
  const hasPages = renderedPages.length > 0;

  selectionSummary.textContent = `${selectedCount} selected`;
  selectAllButton.disabled = !hasPages || selectedCount === renderedPages.length;
  clearSelectionButton.disabled = !hasPages || selectedCount === 0;
  downloadSelectedButton.disabled = selectedCount === 0;
  downloadZipButton.disabled = selectedCount === 0;
}

async function downloadSelectedIndividually() {
  for (const page of renderedPages.filter((entry) => entry.selected)) {
    downloadBlob(page.blob, page.filename);
    await delay(80);
  }
}

async function downloadSelectedAsZip() {
  const selectedPages = renderedPages.filter((entry) => entry.selected);
  if (!selectedPages.length) {
    return;
  }

  progress.textContent = `Building ZIP for ${selectedPages.length} image${selectedPages.length === 1 ? "" : "s"}...`;
  const zip = new window.JSZip();

  for (const page of selectedPages) {
    zip.file(page.filename, page.blob);
  }

  const blob = await zip.generateAsync({ type: "blob" });
  downloadBlob(blob, `${slugify(currentTitle)}-images.zip`);
  progress.textContent = `Downloaded ZIP with ${selectedPages.length} image${selectedPages.length === 1 ? "" : "s"}.`;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function setLayout(layout, persist = true) {
  pages.dataset.layout = layout;
  actualSizeButton.setAttribute("aria-pressed", String(layout === "actual"));
  gridButton.setAttribute("aria-pressed", String(layout === "grid"));

  if (persist) {
    chrome.storage.local.set({ previewLayout: layout });
  }
}

async function toggleTheme() {
  const nextTheme = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  applyTheme(nextTheme);
  await chrome.storage.local.set({ uiTheme: nextTheme });
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeToggle.textContent = theme === "dark" ? "Light mode" : "Dark mode";
}

function buildMetaLine(meta) {
  const parts = [
    meta.url || "",
    new Date(meta.capturedAt || Date.now()).toLocaleString(),
    String(meta.paperPreset || "letter").toUpperCase()
  ];

  if (meta.orientation && meta.orientation !== "auto") {
    parts.push(meta.orientation);
  }

  return parts.filter(Boolean).join(" - ");
}

function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "print-layout";
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
