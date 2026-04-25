// Site configurations with selectors and settings keys
const SITE_CONFIG = {
  chatgpt: {
    hostPattern: /chatgpt\.com$/,
    settingsKey: 'autoEnableChatGPT',
    name: 'ChatGPT',
    selectors: [
      '#conversation-header-actions > div > span > button',
      'button[aria-label="Turn on temporary chat"]',
      'button[aria-label="Turn off temporary chat"]', // Already enabled
    ],
  },
  claude: {
    hostPattern: /claude\.ai$/,
    settingsKey: 'autoEnableClaude',
    name: 'Claude',
    selectors: [
      '#main-content > div > div > div > button',
      'button[aria-label*="incognito" i]',
    ],
  },
};

const DEFAULTS = {
  autoEnableChatGPT: false,
  autoEnableClaude: false,
};

function log(...args) {
  console.log('[auto-ai-incognito]', ...args);
}

function getCurrentSite() {
  const hostname = window.location.hostname;
  for (const [siteId, config] of Object.entries(SITE_CONFIG)) {
    if (config.hostPattern.test(hostname)) {
      return { siteId, config };
    }
  }
  return null;
}

function findIncognitoButton(selectors) {
  for (const selector of selectors) {
    try {
      const btn = document.querySelector(selector);
      if (btn) return btn;
    } catch (e) {
      // Invalid selector (e.g., :has() not supported), skip
    }
  }
  return null;
}

function clickIncognitoOnce(selectors) {
  const btn = findIncognitoButton(selectors);
  if (!btn) return false;

  // Don't click if already in incognito mode (check aria-pressed or similar)
  const ariaLabel = btn.getAttribute('aria-label') || '';
  if (ariaLabel.toLowerCase().includes('turn off') || ariaLabel.toLowerCase().includes('disable')) {
    log('already in incognito mode, skipping click');
    return true; // Return true to stop trying
  }

  btn.click();
  return true;
}

async function maybeAutoEnableIncognito() {
  const site = getCurrentSite();
  if (!site) {
    log('unknown site, skipping');
    return;
  }

  const { siteId, config } = site;
  const settings = await chrome.storage.sync.get(DEFAULTS);
  const isEnabled = settings[config.settingsKey];

  if (!isEnabled) {
    log(`auto-enable disabled for ${config.name}`);
    return;
  }

  log(`auto-enable: enabled for ${config.name}`);

  // If the button exists already, click immediately.
  if (clickIncognitoOnce(config.selectors)) {
    log('auto-enable: clicked (immediate)');
    return;
  }

  // Wait until the page is ready enough.
  const ready = new Promise((resolve) => {
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      resolve();
      return;
    }
    window.addEventListener('DOMContentLoaded', () => resolve(), { once: true });
  });

  await ready;

  // Try again after initial render.
  if (clickIncognitoOnce(config.selectors)) {
    log('auto-enable: clicked (after DOMContentLoaded)');
    return;
  }

  log('auto-enable: observing for button');

  // Register observer only when needed; disconnect immediately after click.
  const observer = new MutationObserver(() => {
    if (clickIncognitoOnce(config.selectors)) {
      log('auto-enable: clicked (observer)');
      observer.disconnect();
    }
  });

  const root = document.documentElement || document;

  observer.observe(root, {
    childList: true,
    subtree: true,
  });

  // Safety: don't keep observing forever.
  window.setTimeout(() => {
    observer.disconnect();
    log('auto-enable: stopped observing (timeout)');
  }, 30000);
}

maybeAutoEnableIncognito().catch((err) => {
  console.warn('[auto-ai-incognito] auto-enable failed', err);
});
