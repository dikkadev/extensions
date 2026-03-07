// Text to look for. 
// Based on user description: "Change to English"
const TARGET_TEXT = "Change to English";
const GIVE_UP_TIMEOUT = 5000; // 5 seconds

function findAndClick() {
    // Get all anchor tags. This is reasonably fast.
    // We look for the specific text.
    const links = document.getElementsByTagName('a');
    
    for (let i = 0; i < links.length; i++) {
        const link = links[i];
        // Check if the text content matches exactly or closely
        // The link usually contains exactly "Change to English"
        if (link.textContent && link.textContent.trim() === TARGET_TEXT) {
            
            // Double check it's likely the right element (e.g. has an href that changes language)
            // Usually has 'hl=en' or similar, but text is the strongest signal here.
            
            console.log("[Auto English] Found link, clicking:", link);
            link.click();
            return true;
        }
    }
    return false;
}

let hasStarted = false;

// Start observing
function init() {
    if (hasStarted) return;
    hasStarted = true;

    // Try to find it immediately
    if (findAndClick()) return;

    let timeoutId;

    // Callback for the observer
    const observerCallback = (mutationsList, observer) => {
        // Only check if nodes were added
        let nodesAdded = false;
        for (const mutation of mutationsList) {
            if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
                nodesAdded = true;
                break;
            }
        }

        if (nodesAdded) {
            const clicked = findAndClick();
            if (clicked) {
                // Once clicked, the page will likely reload or update significantly.
                // We can stop observing to save resources for this page view.
                observer.disconnect();
                if (timeoutId) clearTimeout(timeoutId);
                console.log("[Auto English] Clicked and disconnected observer.");
            }
        }
    };

    // Set up observer
    const observer = new MutationObserver(observerCallback);
    
    // Observe the entire body for changes
    // We use document.documentElement to be safe if body isn't ready at document_start
    const targetNode = document.body || document.documentElement;
    
    observer.observe(targetNode, {
        childList: true,
        subtree: true
    });
    
    console.log("[Auto English] Observer started");

    // Stop observing after timeout
    timeoutId = setTimeout(() => {
        observer.disconnect();
        console.log("[Auto English] Timeout reached - element not found, stopping observer.");
    }, GIVE_UP_TIMEOUT);
}

// Handle document loading states since we run at document_start
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
    // Also try immediately just in case
    init();
} else {
    init();
}
