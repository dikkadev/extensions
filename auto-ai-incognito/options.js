const DEFAULTS = {
  autoEnableChatGPT: false,
  autoEnableClaude: false,
};

const SETTINGS_KEYS = ['autoEnableChatGPT', 'autoEnableClaude'];

function setStatus(text) {
  const el = document.getElementById('status');
  if (!el) return;
  el.textContent = text;
}

async function load() {
  const settings = await chrome.storage.sync.get(DEFAULTS);

  for (const key of SETTINGS_KEYS) {
    const checkbox = document.getElementById(key);
    if (checkbox) {
      checkbox.checked = Boolean(settings[key]);
    }
  }
}

async function save(key) {
  const checkbox = document.getElementById(key);
  if (!checkbox) return;

  const value = Boolean(checkbox.checked);
  await chrome.storage.sync.set({ [key]: value });

  const siteName = key === 'autoEnableChatGPT' ? 'ChatGPT' : 'Claude';
  setStatus(`${siteName}: ${value ? 'Enabled' : 'Disabled'}`);

  window.setTimeout(() => setStatus(''), 1200);
}

document.addEventListener('DOMContentLoaded', async () => {
  await load();

  for (const key of SETTINGS_KEYS) {
    const checkbox = document.getElementById(key);
    if (checkbox) {
      checkbox.addEventListener('change', () => save(key));
    }
  }
});
