/* global chrome */
const $ = (id) => document.getElementById(id);
const DEFAULTS = { siteUrl: "https://devendra-choudhary.vercel.app", token: "" };

async function load() {
  const s = await chrome.storage.local.get(DEFAULTS);
  $("siteUrl").value = s.siteUrl;
  $("token").value = s.token;
  $("origin").textContent = `chrome-extension://${chrome.runtime.id}`;
}

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const siteUrl = $("siteUrl").value.trim().replace(/\/$/, "");
  const token = $("token").value.trim();
  if (!/^https?:\/\//.test(siteUrl)) {
    $("status").textContent = "The site URL must start with https://";
    return;
  }
  // The manifest only grants access to the live site and localhost:3000
  const granted = await chrome.permissions.contains({ origins: [`${siteUrl}/*`] });
  await chrome.storage.local.set({ siteUrl, token });
  $("status").textContent = granted
    ? "Saved."
    : "Saved, but this site URL isn't in manifest.json host_permissions, so saving jobs will fail. Add it there and reload the extension.";
});

load();
