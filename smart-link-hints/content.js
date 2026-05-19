(() => {
  "use strict";

  const DEFAULT_SETTINGS = {
    alphabet: "asdfjklghqwertyuiopzxcvbnm",
    requireEnter: false,
    hintKey: "f",
    includeAllPage: false
  };

  const TARGET_SELECTOR = [
    "a[href]",
    "button",
    "input:not([type=hidden])",
    "textarea",
    "select",
    "summary",
    "[role=button]",
    "[role=link]",
    "[role=menuitem]",
    "[role=tab]",
    "[tabindex]:not([tabindex='-1'])",
    "[onclick]"
  ].join(",");

  let settings = { ...DEFAULT_SETTINGS };
  let mode = null;

  chrome.storage.sync.get(DEFAULT_SETTINGS, (stored) => {
    settings = normalizeSettings(stored);
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "sync") return;
    settings = normalizeSettings(Object.fromEntries(
      Object.entries(changes).map(([key, change]) => [key, change.newValue])
    ));
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "enter-hint-mode") enterHintMode(message.action || "current");
  });

  document.addEventListener("keydown", handleKeyDown, true);

  function normalizeSettings(next) {
    const merged = { ...DEFAULT_SETTINGS, ...settings, ...next };
    const alphabet = String(merged.alphabet || DEFAULT_SETTINGS.alphabet)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

    return {
      alphabet: [...new Set(alphabet)].join("") || DEFAULT_SETTINGS.alphabet,
      requireEnter: Boolean(merged.requireEnter),
      hintKey: String(merged.hintKey || DEFAULT_SETTINGS.hintKey).slice(0, 1).toLowerCase() || "f",
      includeAllPage: Boolean(merged.includeAllPage)
    };
  }

  function handleKeyDown(event) {
    if (event.defaultPrevented || event.metaKey) return;

    if (!mode) {
      if (shouldIgnoreTrigger(event)) return;

      const key = event.key.toLowerCase();
      if (key === settings.hintKey && event.altKey) {
        event.preventDefault();
        event.stopPropagation();
        enterHintMode(event.shiftKey ? "new-window" : "current");
      }
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    updateHintMode(event);
  }

  function shouldIgnoreTrigger(event) {
    if (event.ctrlKey || event.metaKey) return true;
    const target = event.target;
    if (!(target instanceof Element)) return false;
    if (target.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']")) return true;
    return false;
  }

  function enterHintMode(action) {
    exitHintMode();

    const targets = collectTargets();
    if (!targets.length) return;

    const labels = generateLabels(targets.length, settings.alphabet);
    const hints = targets.map((target, index) => ({
      ...target,
      label: labels[index],
      labelText: labels[index],
      text: targetText(target.element),
      matched: true
    }));

    mode = {
      action,
      query: "",
      hints,
      overlay: createOverlay()
    };

    renderHints();
  }

  function updateHintMode(event) {
    if (!mode) return;

    if (event.key === "Escape") {
      exitHintMode();
      return;
    }

    if (event.key === "Backspace") {
      mode.query = mode.query.slice(0, -1);
      renderHints();
      return;
    }

    if (event.key === "Enter") {
      activateBestMatch(activationOverride(event));
      return;
    }

    if (event.key.length !== 1 || event.altKey || event.metaKey) return;

    mode.query += event.key.toLowerCase();
    const exact = visibleHints().find((hint) => hint.label === mode.query);
    if (exact && !settings.requireEnter) {
      activateHint(exact, activationOverride(event));
      return;
    }
    renderHints();
  }

  function collectTargets() {
    const seen = new Set();
    const targets = [];
    const roots = [document, ...openShadowRoots(document.documentElement)];

    for (const root of roots) {
      for (const element of root.querySelectorAll(TARGET_SELECTOR)) {
        if (seen.has(element) || !isVisibleTarget(element)) continue;
        seen.add(element);
        targets.push({ element, rect: bestRect(element), score: scoreTarget(element) });
      }
    }

    return targets
      .sort((a, b) => b.score - a.score)
      .slice(0, 675);
  }

  function openShadowRoots(root) {
    const roots = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    while (walker.nextNode()) {
      const element = walker.currentNode;
      if (element.shadowRoot) {
        roots.push(element.shadowRoot);
        roots.push(...openShadowRoots(element.shadowRoot));
      }
    }
    return roots;
  }

  function isVisibleTarget(element) {
    const style = getComputedStyle(element);
    if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) === 0) return false;
    if (element.disabled || element.getAttribute("aria-disabled") === "true") return false;
    return Boolean(bestRect(element));
  }

  function bestRect(element) {
    const rects = [...element.getClientRects()]
      .filter((rect) => rect.width > 1 && rect.height > 1)
      .filter((rect) => settings.includeAllPage || intersectsViewport(rect));

    if (!rects.length) return null;
    return rects.sort((a, b) => b.width * b.height - a.width * a.height)[0];
  }

  function intersectsViewport(rect) {
    return rect.bottom >= 0 && rect.right >= 0 && rect.top <= innerHeight && rect.left <= innerWidth;
  }

  function scoreTarget(element) {
    const rect = bestRect(element);
    if (!rect) return 0;

    const viewportDiagonal = Math.hypot(innerWidth, innerHeight) || 1;
    const targetCenterX = rect.left + rect.width / 2;
    const targetCenterY = rect.top + rect.height / 2;
    const centerDistance = Math.hypot(targetCenterX - innerWidth / 2, targetCenterY - innerHeight / 2);
    const verticalCenterDistance = Math.abs(targetCenterY - innerHeight / 2);
    const area = Math.min(rect.width * rect.height, 120000) / 120000;
    const centerBonus = 1 - Math.min(centerDistance / viewportDiagonal, 1);
    const verticalCenterBonus = 1 - Math.min(verticalCenterDistance / (innerHeight / 2 || 1), 1);
    const tag = element.tagName.toLowerCase();
    const role = element.getAttribute("role") || "";

    let semantic = 0;
    if (tag === "a" || role === "link") semantic += 1.2;
    if (tag === "button" || role === "button") semantic += 1.1;
    if (["input", "textarea", "select"].includes(tag)) semantic += 0.8;
    if (element.matches("[aria-label], [title]")) semantic += 0.2;

    return (
      semantic +
      area * 0.7 +
      centerBonus * 1.1 +
      verticalCenterBonus * 0.8 +
      contextScore(element)
    );
  }

  function contextScore(element) {
    let score = 0;
    if (element.closest("main, [role='main'], article, [data-testid*='content' i], [class*='content' i], [id*='content' i]")) score += 1.0;
    if (element.closest("form, [role='search'], [class*='search' i], [id*='search' i]")) score += 0.55;
    if (element.closest("nav, header, [role='navigation']")) score += 0.2;
    if (element.closest("footer, aside, [role='complementary'], [class*='sidebar' i], [id*='sidebar' i]")) score -= 0.65;
    if (element.closest("[class*='ad-' i], [class*='ads' i], [id*='ad-' i], [id*='ads' i], [aria-label*='advert' i]")) score -= 1.0;
    return score;
  }

  function generateLabels(count, alphabet) {
    const labels = [];
    let length = 1;
    while (labels.length < count) {
      appendLabels("", length, alphabet, labels, count);
      length += 1;
    }
    return labels;
  }

  function appendLabels(prefix, remaining, alphabet, labels, count) {
    if (labels.length >= count) return;
    if (remaining === 0) {
      labels.push(prefix);
      return;
    }
    for (const char of alphabet) appendLabels(prefix + char, remaining - 1, alphabet, labels, count);
  }

  function createOverlay() {
    const host = document.createElement("smart-link-hints-overlay");
    host.style.all = "initial";
    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `
      :host { all: initial; }
      .root {
        position: fixed;
        inset: 0;
        z-index: 2147483647;
        pointer-events: none;
        contain: layout style paint;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      }
      .hint {
        position: fixed;
        transform: translate(-2px, -100%);
        padding: 1px 5px 2px;
        border: 1px solid #1f2937;
        border-radius: 4px;
        background: #fde047;
        color: #111827;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
        font-size: 12px;
        font-weight: 800;
        line-height: 1.2;
        letter-spacing: 0.04em;
      }
      .hint.dim { opacity: 0.18; }
      .hint.best { background: #22d3ee; outline: 2px solid rgba(34, 211, 238, 0.45); }
      .typed { color: #7c2d12; }
      .status {
        position: fixed;
        left: 12px;
        bottom: 12px;
        padding: 6px 8px;
        border-radius: 8px;
        background: rgba(17, 24, 39, 0.92);
        color: white;
        font: 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      }
    `;
    const root = document.createElement("div");
    root.className = "root";
    shadow.append(style, root);
    document.documentElement.append(host);
    return { host, root };
  }

  function renderHints() {
    if (!mode) return;

    const visible = visibleHints();
    const best = visible[0];
    const fragment = document.createDocumentFragment();

    for (const hint of mode.hints) {
      const marker = document.createElement("span");
      marker.className = "hint";
      if (!hint.matched) marker.classList.add("dim");
      if (settings.requireEnter && hint === best) marker.classList.add("best");
      marker.style.left = `${Math.max(0, Math.min(hint.rect.left, innerWidth - 24))}px`;
      marker.style.top = `${Math.max(14, Math.min(hint.rect.top, innerHeight - 2))}px`;
      marker.innerHTML = formatLabel(hint.label, mode.query);
      fragment.append(marker);
    }

    const status = document.createElement("div");
    status.className = "status";
    const modeName = mode.action === "new-window" ? "Alt+Shift+F new window" : "Alt+F current tab";
    status.textContent = `${modeName}: ${visible.length} targets` +
      (mode.query ? ` · query ${mode.query}` : "") +
      " · Esc exits";
    fragment.append(status);

    mode.overlay.root.replaceChildren(fragment);
  }

  function visibleHints() {
    if (!mode) return [];
    const query = mode.query;

    for (const hint of mode.hints) {
      hint.matched = !query || hint.label.startsWith(query) || fuzzyMatch(hint.text, query);
    }

    return mode.hints.filter((hint) => hint.matched);
  }

  function formatLabel(label, query) {
    if (!query || !label.startsWith(query)) return escapeHtml(label);
    const head = label.slice(0, query.length);
    const tail = label.slice(query.length);
    return `<span class="typed">${escapeHtml(head)}</span>${escapeHtml(tail)}`;
  }

  function fuzzyMatch(text, query) {
    let cursor = 0;
    const haystack = text.toLowerCase();
    for (const char of query.toLowerCase()) {
      cursor = haystack.indexOf(char, cursor);
      if (cursor === -1) return false;
      cursor += 1;
    }
    return true;
  }

  function activationOverride(event) {
    if (event.ctrlKey) return "new-background-tab";
    if (event.shiftKey) return "new-tab";
    return null;
  }

  function activateBestMatch(actionOverride = null) {
    const [best] = visibleHints();
    if (best) activateHint(best, actionOverride);
  }

  function activateHint(hint, actionOverride = null) {
    const action = mode?.action === "current" && actionOverride ? actionOverride : mode?.action || "current";
    exitHintMode();

    if (action !== "current") {
      const url = hrefFor(hint.element);
      if (url) {
        chrome.runtime.sendMessage({ type: action, url });
        return;
      }
    }

    activateElement(hint.element);
  }

  function activateElement(element) {
    const tag = element.tagName.toLowerCase();
    if (["input", "textarea", "select"].includes(tag) || element.isContentEditable) {
      element.focus({ preventScroll: true });
      return;
    }
    element.scrollIntoView({ block: "nearest", inline: "nearest" });
    element.click();
  }

  function hrefFor(element) {
    const link = element.closest("a[href]");
    if (!link) return "";
    try {
      return new URL(link.getAttribute("href"), location.href).href;
    } catch {
      return "";
    }
  }

  function targetText(element) {
    return [
      element.innerText,
      element.getAttribute("aria-label"),
      element.getAttribute("title"),
      element.getAttribute("placeholder"),
      element.getAttribute("href")
    ].filter(Boolean).join(" ").trim();
  }

  function exitHintMode() {
    if (!mode) return;
    mode.overlay.host.remove();
    mode = null;
  }

  function escapeHtml(value) {
    return value.replace(/[&<>'"]/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "'": "&#39;",
      "\"": "&quot;"
    }[char]));
  }
})();
