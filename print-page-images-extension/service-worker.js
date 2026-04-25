const printJobs = new Map();

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "print-view") {
    return;
  }

  port.onMessage.addListener((message) => {
    if (message?.type !== "ready" || !message.token) {
      return;
    }

    const pending = printJobs.get(message.token);
    if (!pending) {
      port.disconnect();
      return;
    }

    pending.port = port;
    pending.resolve(port);
  });

  port.onDisconnect.addListener(() => {
    for (const [token, pending] of printJobs.entries()) {
      if (pending.port === port) {
        printJobs.delete(token);
      }
    }
  });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "start-print-job") {
    return;
  }

  runPrintJob(message.settings).catch((error) => {
    broadcastProgress(error.message || "Capture failed.", true);
  });

  sendResponse({ ok: true });
});

async function runPrintJob(settings = {}) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.windowId) {
    throw new Error("No active tab found.");
  }

  if (!/^(https?:|file:)/i.test(tab.url || "")) {
    throw new Error("Open an http, https, or file page before capturing.");
  }

  const token = crypto.randomUUID();
  const printPort = await openPrintView(token);
  const meta = {
    title: tab.title || "Print Layout",
    url: tab.url,
    capturedAt: new Date().toISOString(),
    paperPreset: settings.paperPreset || "letter",
    orientation: settings.orientation || "auto"
  };

  try {
    broadcastProgress("Generating print layout...");
    const pdfData = await generatePrintPdf(tab.id, settings);
    printPort.postMessage({ type: "pdf", pdfData, meta });
    printPort.postMessage({ type: "complete" });
    broadcastProgress("Print layout ready.", true);
  } finally {
    // No-op. The debugger command only emulates print output for PDF generation.
  }
}

async function generatePrintPdf(tabId, settings = {}) {
  const debuggee = { tabId };
  const paper = getPaperSettings(settings);
  const orientation = settings.orientation || "auto";
  const useCssPageSize = orientation === "auto";
  const width = orientation === "landscape" ? paper.height : paper.width;
  const height = orientation === "landscape" ? paper.width : paper.height;

  try {
    await chrome.debugger.attach(debuggee, "1.3");
    await chrome.debugger.sendCommand(debuggee, "Emulation.setEmulatedMedia", {
      media: "print"
    });
    const result = await chrome.debugger.sendCommand(debuggee, "Page.printToPDF", {
      printBackground: settings.printBackground !== false,
      preferCSSPageSize: useCssPageSize,
      landscape: orientation === "landscape",
      marginTop: 0.4,
      marginBottom: 0.4,
      marginLeft: 0.4,
      marginRight: 0.4,
      paperWidth: width,
      paperHeight: height
    });

    return result.data;
  } finally {
    try {
      await chrome.debugger.sendCommand(debuggee, "Emulation.setEmulatedMedia", {
        media: "screen"
      });
    } catch {
      // Ignore cleanup failures.
    }

    try {
      await chrome.debugger.detach(debuggee);
    } catch {
      // Ignore detach failures.
    }
  }
}

function getPaperSettings(settings = {}) {
  if (settings.paperPreset === "custom") {
    const inMillimeters = settings.paperUnit !== "in";
    return {
      width: clampPaperSize(toInches(settings.paperWidth, inMillimeters), 8.27),
      height: clampPaperSize(toInches(settings.paperHeight, inMillimeters), 11.69)
    };
  }

  if (settings.paperPreset === "a4") {
    return { width: 8.27, height: 11.69 };
  }

  return { width: 8.5, height: 11 };
}

function clampPaperSize(value, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(60, Math.max(1, parsed));
}

function toInches(value, inMillimeters) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return Number.NaN;
  }

  return inMillimeters ? parsed / 25.4 : parsed;
}

function openPrintView(token) {
  return new Promise(async (resolve, reject) => {
    const timeoutId = setTimeout(() => {
      printJobs.delete(token);
      reject(new Error("Print view did not connect in time."));
    }, 15000);

    printJobs.set(token, {
      resolve: (port) => {
        clearTimeout(timeoutId);
        resolve(port);
      },
      port: null
    });

    try {
      await chrome.tabs.create({
        url: `${chrome.runtime.getURL("print.html")}#${token}`,
        active: true
      });
    } catch (error) {
      clearTimeout(timeoutId);
      printJobs.delete(token);
      reject(error);
    }
  });
}

function broadcastProgress(message, done = false) {
  chrome.runtime.sendMessage({
    type: "capture-progress",
    message,
    done
  }).catch(() => {});
}
