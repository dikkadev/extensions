const DEFAULT_SETTINGS = {
  alphabet: "asdfjklghqwertyuiopzxcvbnm",
  requireEnter: false,
  hintKey: "f",
  includeAllPage: false
};

const form = document.querySelector("#options");
const alphabet = document.querySelector("#alphabet");
const hintKey = document.querySelector("#hintKey");
const requireEnter = document.querySelector("#requireEnter");
const includeAllPage = document.querySelector("#includeAllPage");
const status = document.querySelector("#status");

chrome.storage.sync.get(DEFAULT_SETTINGS, (settings) => {
  alphabet.value = settings.alphabet;
  hintKey.value = settings.hintKey;
  requireEnter.checked = Boolean(settings.requireEnter);
  includeAllPage.checked = Boolean(settings.includeAllPage);
});

form.addEventListener("submit", (event) => {
  event.preventDefault();

  chrome.storage.sync.set({
    alphabet: cleanAlphabet(alphabet.value),
    hintKey: cleanHintKey(hintKey.value),
    requireEnter: requireEnter.checked,
    includeAllPage: includeAllPage.checked
  }, () => {
    status.textContent = "Saved";
    setTimeout(() => { status.textContent = ""; }, 1600);
  });
});

function cleanAlphabet(value) {
  const unique = [...new Set(String(value).toLowerCase().replace(/[^a-z0-9]/g, ""))].join("");
  return unique || DEFAULT_SETTINGS.alphabet;
}

function cleanHintKey(value) {
  return String(value || DEFAULT_SETTINGS.hintKey).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 1) || DEFAULT_SETTINGS.hintKey;
}
