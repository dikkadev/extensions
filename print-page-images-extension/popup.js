const startButton = document.getElementById("startButton");
const paperPresetSelect = document.getElementById("paperPreset");
const printBackgroundCheckbox = document.getElementById("printBackground");
const statusNode = document.getElementById("status");

function setStatus(message) {
  statusNode.textContent = message;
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

startButton.addEventListener("click", async () => {
  startButton.disabled = true;
  setStatus("Generating print-layout images...");

  try {
    const response = await chrome.runtime.sendMessage({
      type: "start-print-job",
      settings: {
        paperPreset: paperPresetSelect.value,
        printBackground: printBackgroundCheckbox.checked
      }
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
