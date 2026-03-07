const captureState = {
  prepared: false,
  rootStyle: "",
  bodyStyle: "",
  hiddenNodes: []
};

function getPageMetrics() {
  const doc = document.documentElement;
  const body = document.body || doc;

  return {
    title: document.title,
    url: location.href,
    totalWidth: Math.max(doc.scrollWidth, body.scrollWidth, doc.clientWidth),
    totalHeight: Math.max(doc.scrollHeight, body.scrollHeight, doc.clientHeight),
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    devicePixelRatio: window.devicePixelRatio || 1
  };
}

function preparePage() {
  if (captureState.prepared) {
    return getPageMetrics();
  }

  const doc = document.documentElement;
  const body = document.body;

  captureState.rootStyle = doc.getAttribute("style") || "";
  captureState.bodyStyle = body ? body.getAttribute("style") || "" : "";

  doc.style.scrollBehavior = "auto";
  if (body) {
    body.style.scrollBehavior = "auto";
  }

  const hiddenNodes = [];
  const allElements = document.querySelectorAll("body *");
  for (const element of allElements) {
    const computed = window.getComputedStyle(element);
    if ((computed.position === "fixed" || computed.position === "sticky") && computed.display !== "none") {
      hiddenNodes.push({
        element,
        style: element.getAttribute("style") || ""
      });
      element.style.visibility = "hidden";
    }
  }

  captureState.hiddenNodes = hiddenNodes;
  captureState.prepared = true;
  window.scrollTo(0, 0);

  return getPageMetrics();
}

function restorePage() {
  if (!captureState.prepared) {
    return;
  }

  document.documentElement.setAttribute("style", captureState.rootStyle);
  if (document.body) {
    document.body.setAttribute("style", captureState.bodyStyle);
  }

  for (const entry of captureState.hiddenNodes) {
    entry.element.setAttribute("style", entry.style);
  }

  captureState.hiddenNodes = [];
  captureState.prepared = false;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "capture:prepare") {
    sendResponse({ ok: true, metrics: preparePage() });
    return;
  }

  if (message?.type === "capture:scroll") {
    window.scrollTo(0, message.y);
    sendResponse({ ok: true });
    return;
  }

  if (message?.type === "capture:restore") {
    restorePage();
    sendResponse({ ok: true });
  }
});
