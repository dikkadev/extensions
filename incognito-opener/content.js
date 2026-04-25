document.addEventListener("click", e => {
  const a = e.target.closest("a[href]");
  if (!a) return;

  // Only intercept external links (different hostname)
  const url = new URL(a.href, location.href);
  console.log(url.hostname)
  if (url.hostname === location.hostname) return;

  e.preventDefault();
  chrome.runtime.sendMessage({ url: a.href });
});
