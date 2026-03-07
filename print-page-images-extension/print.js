const pageTitle = document.getElementById("pageTitle");
const pageMeta = document.getElementById("pageMeta");
const progress = document.getElementById("progress");
const pdfFrame = document.getElementById("pdfFrame");
const downloadLink = document.getElementById("downloadLink");

const token = location.hash.slice(1);
const port = chrome.runtime.connect({ name: "print-view" });

port.onMessage.addListener((message) => {
  if (message?.type === "pdf") {
    pageTitle.textContent = message.meta?.title || "Captured page";
    pageMeta.textContent = `${message.meta?.url || ""} - ${new Date(message.meta?.capturedAt || Date.now()).toLocaleString()} - ${String(message.meta?.paperPreset || "letter").toUpperCase()}`;
    progress.textContent = "Print layout ready.";

    const pdfUrl = toPdfObjectUrl(message.pdfData);
    pdfFrame.src = pdfUrl;
    downloadLink.href = pdfUrl;
    downloadLink.setAttribute("aria-disabled", "false");
    downloadLink.download = `${slugify(message.meta?.title || "print-layout")}.pdf`;
    return;
  }

  if (message?.type === "complete") {
    progress.textContent = "Review or download the generated print-layout PDF.";
  }
});

port.postMessage({ type: "ready", token });

function toPdfObjectUrl(base64Data) {
  const binary = atob(base64Data);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
}

function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "print-layout";
}
