const DEFAULT_SETTINGS = {
  alphabet: "asdfjklghqwertyuiopzxcvbnm",
  requireEnter: false,
  hintKey: "f",
  includeAllPage: false
};

chrome.runtime.onInstalled.addListener(async () => {
  const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  await chrome.storage.sync.set(stored);
});

chrome.commands.onCommand.addListener(async (command) => {
  const actionByCommand = {
    "enter-hint-mode": "current",
    "enter-hint-mode-new-window": "new-window"
  };
  const action = actionByCommand[command];
  if (!action) return;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  chrome.tabs.sendMessage(tab.id, { type: "enter-hint-mode", action }).catch(() => {});
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (typeof message?.url !== "string") return false;

  if (message.type === "new-window") {
    chrome.windows.create({
      url: message.url,
      incognito: Boolean(sender.tab?.incognito)
    }).then(
      () => sendResponse({ ok: true }),
      (error) => sendResponse({ ok: false, error: error.message })
    );
    return true;
  }

  if (message.type === "new-tab" || message.type === "new-background-tab") {
    chrome.tabs.create({
      url: message.url,
      active: message.type === "new-tab",
      windowId: sender.tab?.windowId,
      openerTabId: sender.tab?.id
    }).then(
      () => sendResponse({ ok: true }),
      (error) => sendResponse({ ok: false, error: error.message })
    );
    return true;
  }

  return false;
});
