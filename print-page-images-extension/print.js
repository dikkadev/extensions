import * as pdfjsLib from "./vendor/pdf.min.mjs";

pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL("vendor/pdf.worker.min.mjs");

const pageTitle = document.getElementById("pageTitle");
const pageMeta = document.getElementById("pageMeta");
const progress = document.getElementById("progress");
const pages = document.getElementById("pages");
const printButton = document.getElementById("printButton");

const token = location.hash.slice(1);
const port = chrome.runtime.connect({ name: "print-view" });

printButton.addEventListener("click", () => {
  window.print();
});

port.onMessage.addListener((message) => {
  if (message?.type === "pdf") {
    pageTitle.textContent = message.meta?.title || "Captured page";
    pageMeta.textContent = `${message.meta?.url || ""} - ${new Date(message.meta?.capturedAt || Date.now()).toLocaleString()} - ${String(message.meta?.paperPreset || "letter").toUpperCase()}`;
    progress.textContent = "Rendering printed pages to images...";
    renderPdfPages(message.pdfData).catch((error) => {
      progress.textContent = error.message || "Could not render print-layout images.";
    });
    return;
  }

  if (message?.type === "complete") {
    if (!pages.children.length) {
      progress.textContent = "Finishing image rendering...";
    }
  }
});

port.postMessage({ type: "ready", token });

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

    const imageUrl = await canvasToBlobUrl(canvas);
    appendImagePage(pageNumber, imageUrl);
  }

  progress.textContent = `Rendered ${pdf.numPages} print-layout image${pdf.numPages === 1 ? "" : "s"}.`;
  printButton.disabled = false;
}

function appendImagePage(pageNumber, imageUrl) {
  const figure = document.createElement("figure");
  figure.className = "sheet";

  const caption = document.createElement("figcaption");
  caption.textContent = `Page ${pageNumber}`;

  const image = document.createElement("img");
  image.src = imageUrl;
  image.alt = `Printed page ${pageNumber}`;

  figure.append(caption, image);
  pages.appendChild(figure);
}

function canvasToBlobUrl(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Failed to convert a printed page into an image."));
        return;
      }

      resolve(URL.createObjectURL(blob));
    }, "image/png");
  });
}

function clearExistingPages() {
  while (pages.firstChild) {
    const image = pages.firstChild.querySelector?.("img");
    if (image?.src?.startsWith("blob:")) {
      URL.revokeObjectURL(image.src);
    }

    pages.removeChild(pages.firstChild);
  }
}
