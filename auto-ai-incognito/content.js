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
let lastModelShortcutAt = 0;

const CHATGPT_MODEL_SHORTCUTS = {
  1: 'Instant',
  2: 'Thinking',
  3: 'Pro',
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

function sleep(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function waitFor(getValue, timeoutMs = 1000, intervalMs = 50) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() <= deadline) {
    const value = getValue();
    if (value) return value;
    await sleep(intervalMs);
  }

  return null;
}

function getElementText(el) {
  return (el?.textContent || '').replace(/\s+/g, ' ').trim();
}

function findChatGPTModelButton() {
  const site = getCurrentSite();
  if (site?.siteId !== 'chatgpt') return null;

  const buttons = document.querySelectorAll('button[aria-haspopup="menu"]');
  for (const button of buttons) {
    if (!isClickableElement(button)) continue;

    const label = getElementText(button.querySelector('span')) || getElementText(button);
    if (Object.values(CHATGPT_MODEL_SHORTCUTS).includes(label)) return button;
  }

  return null;
}

function clickElement(el) {
  if (!el) return;

  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
    el.dispatchEvent(
      new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        view: window,
      }),
    );
  }
}

function findOpenMenuForTrigger(trigger) {
  if (!trigger) return null;

  const labelledBy = trigger.id ? `[role="menu"][aria-labelledby="${CSS.escape(trigger.id)}"]` : null;
  const controlledBy = trigger.getAttribute('aria-controls')
    ? `#${CSS.escape(trigger.getAttribute('aria-controls'))}`
    : null;
  const selectors = [
    controlledBy,
    labelledBy,
    '[role="menu"][data-radix-menu-content][data-state="open"]',
    '[role="menu"]',
  ].filter(Boolean);

  for (const selector of selectors) {
    const menus = document.querySelectorAll(selector);
    for (const menu of menus) {
      if (!isClickableElement(menu)) continue;
      if (findChatGPTModelMenuItem(menu, 'Instant')) return menu;
    }
  }

  return null;
}

function findChatGPTModelMenuItem(menu, modelName) {
  if (!menu) return null;

  const items = menu.querySelectorAll('[role="menuitemradio"]');
  for (const item of items) {
    if (!isClickableElement(item)) continue;

    const label = getElementText(item.querySelector('span')) || getElementText(item);
    if (label === modelName || label.startsWith(`${modelName} •`)) return item;
  }

  return null;
}

async function selectChatGPTModelFromShortcut(modelName) {
  const now = Date.now();
  if (now - lastModelShortcutAt < 250) {
    return { ok: true, siteId: 'chatgpt', deduped: true };
  }
  lastModelShortcutAt = now;

  const trigger = await waitFor(() => findChatGPTModelButton(), 2500);
  if (!trigger) return { ok: false, reason: 'model-button-not-found' };

  const currentLabel = getElementText(trigger.querySelector('span')) || getElementText(trigger);
  if (currentLabel === modelName) return { ok: true, siteId: 'chatgpt', unchanged: true };

  clickElement(trigger);

  const menu = await waitFor(() => findOpenMenuForTrigger(trigger), 2500);
  if (!menu) return { ok: false, reason: 'model-menu-not-found' };

  const item = findChatGPTModelMenuItem(menu, modelName);
  if (!item) return { ok: false, reason: 'model-menu-item-not-found' };

  clickElement(item);
  return { ok: true, siteId: 'chatgpt', modelName };
}

function getChatGPTModelShortcutTarget(event) {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;

  const digit = event.key?.match(/^[123]$/)?.[0] || event.code?.match(/^(?:Digit|Numpad)([123])$/)?.[1];
  return digit ? CHATGPT_MODEL_SHORTCUTS[digit] : null;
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

    const modelName = getChatGPTModelShortcutTarget(event);
    if (modelName && getCurrentSite()?.siteId === 'chatgpt') {
      event.preventDefault();
      event.stopImmediatePropagation();

      selectChatGPTModelFromShortcut(modelName)
        .then((result) => {
          if (!result.ok) console.warn('[auto-ai-incognito] model shortcut failed', result.reason);
        })
        .catch((err) => {
          console.warn('[auto-ai-incognito] model shortcut failed', err);
        });
      return;
    }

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
