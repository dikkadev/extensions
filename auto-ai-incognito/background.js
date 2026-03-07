// Site configurations matching content.js
const SITE_CONFIG = {
  chatgpt: {
    urlPattern: 'https://chatgpt.com/',
    selectors: [
      '#conversation-header-actions > div > span > button',
      'button[aria-label="Turn on temporary chat"]',
      'button[aria-label="Turn off temporary chat"]',
    ],
  },
  claude: {
    urlPattern: 'https://claude.ai/',
    selectors: [
      '#main-content > div > div > div > button',
      'button[aria-label*="incognito" i]',
    ],
  },
};

function getSiteConfig(url) {
  if (!url) return null;
  for (const [siteId, config] of Object.entries(SITE_CONFIG)) {
    if (url.startsWith(config.urlPattern)) {
      return { siteId, config };
    }
  }
  return null;
}

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-incognito') return;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  const site = getSiteConfig(tab.url);
  if (!site) return;

  const { selectors } = site.config;

  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: (selectorList) => {
      function findButton() {
        for (const selector of selectorList) {
          try {
            const btn = document.querySelector(selector);
            if (btn) return btn;
          } catch (e) {
            // Invalid selector, skip
          }
        }
        return null;
      }

      const btn = findButton();

      if (!btn) {
        console.warn('[auto-ai-incognito] Incognito button not found');
        console.warn('[auto-ai-incognito] Tried selectors:', selectorList);
        return;
      }

      btn.click();
    },
    args: [selectors],
  });
});
