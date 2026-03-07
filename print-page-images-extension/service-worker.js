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
    paperPreset: settings.paperPreset || "letter"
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
  const paper = getPaperSettings(settings.paperPreset);

  try {
    await chrome.debugger.attach(debuggee, "1.3");
    await chrome.debugger.sendCommand(debuggee, "Emulation.setEmulatedMedia", {
      media: "print"
    });
    const result = await chrome.debugger.sendCommand(debuggee, "Page.printToPDF", {
      printBackground: settings.printBackground !== false,
      preferCSSPageSize: true,
      marginTop: 0.4,
      marginBottom: 0.4,
      marginLeft: 0.4,
      marginRight: 0.4,
      paperWidth: paper.width,
      paperHeight: paper.height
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

function getPaperSettings(paperPreset) {
  if (paperPreset === "a4") {
    return { width: 8.27, height: 11.69 };
  }

  return { width: 8.5, height: 11 };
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
