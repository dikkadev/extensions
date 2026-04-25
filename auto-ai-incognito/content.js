// Site configurations with selectors and settings keys
const SITE_CONFIG = {
  chatgpt: {
    hostPattern: /chatgpt\.com$/,
    settingsKey: 'autoEnableChatGPT',
    name: 'ChatGPT',
    selectors: [
      '#conversation-header-actions > div > span > button',
      'button[aria-label*="temporary chat" i]',
      '[role="button"][aria-label*="temporary chat" i]',
      'button[aria-label="Turn on temporary chat"]',
      'button[aria-label="Turn off temporary chat"]', // Already enabled
    ],
    textNeedles: ['temporary chat'],
  },
  claude: {
    hostPattern: /claude\.ai$/,
    settingsKey: 'autoEnableClaude',
    name: 'Claude',
    selectors: [
      '#main-content > div > div > div > button',
      'button[aria-label*="incognito" i]',
      'button[title*="incognito" i]',
      '[role="button"][aria-label*="incognito" i]',
      '[role="button"][title*="incognito" i]',
      'button[aria-label*="private" i]',
      'button[title*="private" i]',
    ],
    textNeedles: ['incognito', 'private'],
  },
};

const DEFAULTS = {
  autoEnableChatGPT: false,
  autoEnableClaude: false,
};

let lastShortcutToggleAt = 0;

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

function isClickableElement(el) {
  if (!el) return false;
  const rect = el.getBoundingClientRect();
  const style = window.getComputedStyle(el);
  return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
}

function findByText(textNeedles) {
  const candidates = document.querySelectorAll('button, [role="button"]');
  for (const candidate of candidates) {
    if (!isClickableElement(candidate)) continue;

    const haystack = [
      candidate.getAttribute('aria-label'),
      candidate.getAttribute('title'),
      candidate.textContent,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    if (textNeedles.some((needle) => haystack.includes(needle))) {
      return candidate;
    }
  }
  return null;
}

function findIncognitoButton(config) {
  const { selectors, textNeedles } = config;

  for (const selector of selectors) {
    try {
      const btn = document.querySelector(selector);
      if (isClickableElement(btn)) return btn;
    } catch (e) {
      // Invalid selector (e.g., :has() not supported), skip
    }
  }

  return findByText(textNeedles);
}

function clickIncognitoOnce(config, options = {}) {
  const btn = findIncognitoButton(config);
  if (!btn) return false;

  // Don't click if already in incognito mode (check aria-pressed or similar)
  const ariaLabel = btn.getAttribute('aria-label') || '';
  if (!options.force && (ariaLabel.toLowerCase().includes('turn off') || ariaLabel.toLowerCase().includes('disable'))) {
    log('already in incognito mode, skipping click');
    return true; // Return true to stop trying
  }

  btn.click();
  return true;
}

function toggleIncognitoFromShortcut() {
  const site = getCurrentSite();
  if (!site) return { ok: false, reason: 'unsupported-site' };

  const now = Date.now();
  if (now - lastShortcutToggleAt < 700) {
    return { ok: true, siteId: site.siteId, deduped: true };
  }

  lastShortcutToggleAt = now;

  if (!clickIncognitoOnce(site.config, { force: true })) {
    return { ok: false, reason: 'button-not-found' };
  }

  return { ok: true, siteId: site.siteId };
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
  if (clickIncognitoOnce(config)) {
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
  if (clickIncognitoOnce(config)) {
    log('auto-enable: clicked (after DOMContentLoaded)');
    return;
  }

  log('auto-enable: observing for button');

  // Register observer only when needed; disconnect immediately after click.
  const observer = new MutationObserver(() => {
    if (clickIncognitoOnce(config)) {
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

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'AUTO_AI_INCOGNITO_TOGGLE') return false;

  sendResponse(toggleIncognitoFromShortcut());
  return false;
});

window.addEventListener(
  'keydown',
  (event) => {
    if (event.defaultPrevented || event.repeat) return;
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key.toLowerCase() !== 't') return;

    const result = toggleIncognitoFromShortcut();
    if (!result.ok) return;

    event.preventDefault();
    event.stopImmediatePropagation();
  },
  true,
);

if (globalThis.__autoAiIncognitoSkipAutoEnableOnce) {
  delete globalThis.__autoAiIncognitoSkipAutoEnableOnce;
} else {
  maybeAutoEnableIncognito().catch((err) => {
    console.warn('[auto-ai-incognito] auto-enable failed', err);
  });
}
