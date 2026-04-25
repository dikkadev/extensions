const SUPPORTED_URLS = ['https://chatgpt.com/', 'https://claude.ai/'];

function getSiteConfig(url) {
  if (!url) return null;

  return SUPPORTED_URLS.some((supportedUrl) => url.startsWith(supportedUrl));
}

function sendToggleMessage(tabId) {
  return chrome.tabs.sendMessage(tabId, { type: 'AUTO_AI_INCOGNITO_TOGGLE' });
}

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-incognito') return;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  if (tab.url && !getSiteConfig(tab.url)) return;

  try {
    await sendToggleMessage(tab.id);
  } catch (err) {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        globalThis.__autoAiIncognitoSkipAutoEnableOnce = true;
      },
    });
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js'],
    });
    await sendToggleMessage(tab.id);
  }
});
