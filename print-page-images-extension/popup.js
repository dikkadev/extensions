const startButton = document.getElementById("startButton");
const paperPresetSelect = document.getElementById("paperPreset");
const orientationSelect = document.getElementById("orientation");
const printBackgroundCheckbox = document.getElementById("printBackground");
const customPaperFields = document.getElementById("customPaperFields");
const paperUnitSelect = document.getElementById("paperUnit");
const paperWidthLabel = document.getElementById("paperWidthLabel");
const paperHeightLabel = document.getElementById("paperHeightLabel");
const paperWidthInput = document.getElementById("paperWidth");
const paperHeightInput = document.getElementById("paperHeight");
const themeToggle = document.getElementById("themeToggle");
const statusNode = document.getElementById("status");

initialize();

function setStatus(message) {
  statusNode.textContent = message;
}

async function initialize() {
  const { uiTheme = "dark", jobSettings = {} } = await chrome.storage.local.get([
    "uiTheme",
    "jobSettings"
  ]);

  applyTheme(uiTheme);
  themeToggle.textContent = uiTheme === "dark" ? "Light" : "Dark";
  paperPresetSelect.value = jobSettings.paperPreset || "a4";
  orientationSelect.value = jobSettings.orientation || "auto";
  printBackgroundCheckbox.checked = jobSettings.printBackground !== false;
  paperUnitSelect.value = jobSettings.paperUnit || "mm";
  paperWidthInput.value = jobSettings.paperWidth || "210";
  paperHeightInput.value = jobSettings.paperHeight || "297";
  syncUnitFields();
  syncCustomPaperFields();
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
}

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type !== "capture-progress") {
    return;
  }

  setStatus(message.message);

  if (message.done) {
    startButton.disabled = false;
  }
});

themeToggle.addEventListener("click", async () => {
  const nextTheme = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  applyTheme(nextTheme);
  themeToggle.textContent = nextTheme === "dark" ? "Light" : "Dark";
  await chrome.storage.local.set({ uiTheme: nextTheme });
});

paperPresetSelect.addEventListener("change", () => {
  if (paperPresetSelect.value === "a4") {
    setPaperFieldsForPreset("a4");
  }

  if (paperPresetSelect.value === "letter") {
    setPaperFieldsForPreset("letter");
  }

  if (paperPresetSelect.value === "custom" && !paperWidthInput.value && !paperHeightInput.value) {
    setPaperFieldsForPreset("a4");
  }

  syncCustomPaperFields();
});

paperUnitSelect.addEventListener("change", () => {
  convertCustomPaperUnits();
  syncUnitFields();
});

startButton.addEventListener("click", async () => {
  startButton.disabled = true;
  setStatus("Generating print-layout images...");

  const settings = {
    paperPreset: paperPresetSelect.value,
    orientation: orientationSelect.value,
    printBackground: printBackgroundCheckbox.checked,
    paperUnit: paperUnitSelect.value,
    paperWidth: Number(paperWidthInput.value),
    paperHeight: Number(paperHeightInput.value)
  };

  try {
    await chrome.storage.local.set({ jobSettings: settings });

    const response = await chrome.runtime.sendMessage({
      type: "start-print-job",
      settings
    });

    if (!response?.ok) {
      throw new Error(response?.error || "Capture failed.");
    }

    setStatus("Image view opened.");
    startButton.disabled = false;
  } catch (error) {
    setStatus(error.message || "Capture failed.");
    startButton.disabled = false;
  }
});

function syncCustomPaperFields() {
  customPaperFields.hidden = paperPresetSelect.value !== "custom";
}

function syncUnitFields() {
  const unit = paperUnitSelect.value;
  const isMm = unit === "mm";

  paperWidthLabel.textContent = `Width (${unit})`;
  paperHeightLabel.textContent = `Height (${unit})`;
  paperWidthInput.step = isMm ? "1" : "0.01";
  paperHeightInput.step = isMm ? "1" : "0.01";
  paperWidthInput.max = isMm ? "2000" : "80";
  paperHeightInput.max = isMm ? "2000" : "80";
}

function convertCustomPaperUnits() {
  const nextUnit = paperUnitSelect.value;
  const width = Number(paperWidthInput.value);
  const height = Number(paperHeightInput.value);
  const currentlyMm = paperWidthLabel.textContent.includes("mm");

  if (!Number.isFinite(width) || !Number.isFinite(height)) {
    setPaperFieldsForPreset("a4");
    return;
  }

  if (nextUnit === "mm" && !currentlyMm) {
    paperWidthInput.value = roundValue(width * 25.4, 0);
    paperHeightInput.value = roundValue(height * 25.4, 0);
    return;
  }

  if (nextUnit === "in" && currentlyMm) {
    paperWidthInput.value = roundValue(width / 25.4, 2);
    paperHeightInput.value = roundValue(height / 25.4, 2);
  }
}

function setPaperFieldsForPreset(preset) {
  const unit = paperUnitSelect.value;
  const sizes = preset === "letter"
    ? { mm: [216, 279], in: [8.5, 11] }
    : { mm: [210, 297], in: [8.27, 11.69] };

  const [width, height] = sizes[unit];
  paperWidthInput.value = String(width);
  paperHeightInput.value = String(height);
}

function roundValue(value, decimals) {
  const factor = 10 ** decimals;
  return String(Math.round(value * factor) / factor);
}
