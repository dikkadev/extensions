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

  if (!/^https?:/i.test(tab.url || "")) {
    throw new Error("Open a regular web page before capturing.");
  }

  const delayMs = Math.max(100, Number(settings.delayMs) || 350);
  const token = crypto.randomUUID();
  let printPort;

  try {
    broadcastProgress("Opening print view...");
    printPort = await openPrintView(token);
    await ensureContentScript(tab.id);

    const prepareResponse = await chrome.tabs.sendMessage(tab.id, { type: "capture:prepare" });
    const metrics = prepareResponse?.metrics;
    if (!metrics) {
      throw new Error("Could not prepare the page for capture.");
    }

    const positions = buildScrollPositions(metrics.totalHeight, metrics.viewportHeight);
    printPort.postMessage({
      type: "init",
      total: positions.length,
      meta: {
        title: metrics.title,
        url: metrics.url,
        capturedAt: new Date().toISOString()
      }
    });

    for (let index = 0; index < positions.length; index += 1) {
      const y = positions[index];
      await chrome.tabs.sendMessage(tab.id, { type: "capture:scroll", y });
      await sleep(delayMs);

      const imageDataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" });
      printPort.postMessage({
        type: "page",
        index,
        total: positions.length,
        imageDataUrl
      });

      broadcastProgress(`Captured page ${index + 1} of ${positions.length}...`);
    }

    printPort.postMessage({ type: "complete" });
    broadcastProgress("Capture complete.", true);
  } finally {
    if (tab.id) {
      try {
        await chrome.tabs.sendMessage(tab.id, { type: "capture:restore" });
      } catch {
        // Ignore restore failures when the page changes during capture.
      }
    }
  }
}

async function ensureContentScript(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { type: "capture:prepare" });
    await chrome.tabs.sendMessage(tabId, { type: "capture:restore" });
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content-script.js"]
    });
  }
}

function buildScrollPositions(totalHeight, viewportHeight) {
  const positions = [];
  const maxStart = Math.max(0, totalHeight - viewportHeight);

  for (let y = 0; y <= maxStart; y += viewportHeight) {
    positions.push(y);
  }

  if (positions.length === 0 || positions[positions.length - 1] !== maxStart) {
    positions.push(maxStart);
  }

  return [...new Set(positions)];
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
