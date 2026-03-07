const startButton = document.getElementById("startButton");
const delaySelect = document.getElementById("delayMs");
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
  setStatus("Opening print view...");

  try {
    const response = await chrome.runtime.sendMessage({
      type: "start-print-job",
      settings: {
        delayMs: Number(delaySelect.value)
      }
    });

    if (!response?.ok) {
      throw new Error(response?.error || "Capture failed.");
    }

    setStatus("Print view opened. Use the print button there when capture finishes.");
    startButton.disabled = false;
  } catch (error) {
    setStatus(error.message || "Capture failed.");
    startButton.disabled = false;
  }
});
