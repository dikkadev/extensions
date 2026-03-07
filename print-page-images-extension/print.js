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
  if (message?.type === "init") {
    pageTitle.textContent = message.meta?.title || "Captured page";
    pageMeta.textContent = `${message.meta?.url || ""} - ${new Date(message.meta?.capturedAt || Date.now()).toLocaleString()}`;
    progress.textContent = `Starting capture of ${message.total} page image${message.total === 1 ? "" : "s"}...`;
    return;
  }

  if (message?.type === "page") {
    const sheet = document.createElement("section");
    sheet.className = "sheet";

    const image = document.createElement("img");
    image.src = message.imageDataUrl;
    image.alt = `Captured page ${message.index + 1}`;

    sheet.appendChild(image);
    pages.appendChild(sheet);
    progress.textContent = `Received page ${message.index + 1} of ${message.total}.`;
    return;
  }

  if (message?.type === "complete") {
    progress.textContent = "Capture complete. Review the pages and print when ready.";
    printButton.disabled = false;
  }
});

port.postMessage({ type: "ready", token });
