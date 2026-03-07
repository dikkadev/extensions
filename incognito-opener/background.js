chrome.runtime.onMessage.addListener((message, sender) => {
  if (!message.url) return;

  // 1. Get all open windows
  chrome.windows.getAll({ populate: false }, windows => {
    // 2. Look for any incognito window
    const incWin = windows.find(w => w.incognito && w.type === "normal");

    if (incWin) {
      // 3a. If we found one, open a tab in it
      chrome.tabs.create({ windowId: incWin.id, url: message.url });
    } else {
      // 3b. Otherwise spin up a brand-new incognito window
      chrome.windows.create({ url: message.url, incognito: true });
    }
  });
});
