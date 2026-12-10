/* global chrome, isBlockedHost, extractJob */
const $ = (id) => document.getElementById(id);
const DEFAULTS = { siteUrl: "https://devendra-choudhary.vercel.app", token: "" };

let settings = DEFAULTS;
let messages = null;

function showNotice(text) {
  $("notice").textContent = text;
  $("notice").hidden = false;
}

function setFields(data) {
  for (const key of ["title", "company", "location", "experience", "url", "description"]) {
    if (data[key]) $(key).value = data[key];
  }
}

/**
 * Splits a tab title such as "Node.js Developer | Acme | LinkedIn" or
 * "Node.js Developer at Acme" into a title and company. Chrome provides the tab title;
 * nothing is read from the page.
 */
function guessFromTabTitle(tabTitle) {
  const platform = /linkedin|naukri|indeed|foundit|instahyre|wellfound|cutshort|internshala|glassdoor|shine|apna|hirist|iimjobs|timesjobs|jobs?$/i;
  const parts = String(tabTitle || "")
    .replace(/^\(\d+\)\s*/, "")
    .split(/\s+[|–—-]\s+/)
    .map((p) => p.trim())
    .filter((p) => p && !platform.test(p));
  let title = parts[0] || "";
  let company = parts[1] || "";
  const at = title.match(/^(.*?)\s+at\s+(.+)$/i);
  if (at && !company) [, title, company] = at;
  return { title, company };
}

async function init() {
  settings = await chrome.storage.local.get(DEFAULTS);
  if (!settings.token) showNotice("Add your site URL and token in Settings before saving.");

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !/^https?:/i.test(tab.url || "")) {
    showNotice("Open a job page first, then click the extension.");
    $("saveBtn").disabled = true;
    return;
  }

  const host = new URL(tab.url).hostname;
  if (isBlockedHost(host)) {
    // Account safety: nothing is injected into or read from this page
    showNotice(
      "To keep your account safe, this extension does not read pages on job platforms like this one. " +
        "Only the link and tab title were used. Fill in the rest yourself, and paste the description if you copied it."
    );
    setFields({ url: tab.url, ...guessFromTabTitle(tab.title) });
    return;
  }

  setFields({ url: tab.url, title: tab.title });
  try {
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractJob });
    if (result) {
      setFields(result);
      $("copied").textContent = "";
      if (result.method) showNotice(`Filled from ${result.method}. Check the fields before saving.`);
    }
  } catch {
    showNotice("Couldn't read this page. Fill in the fields yourself.");
  }
}

function scoreClass(score) {
  if (score >= 60) return "score high";
  if (score >= 30) return "score mid";
  return "score low";
}

function render(data) {
  messages = data.messages;
  $("score").textContent = String(data.score);
  $("score").className = scoreClass(data.score);
  $("savedTitle").textContent = data.company ? `${data.title} · ${data.company}` : data.title;
  $("savedState").textContent =
    data.result === "merged" ? "Already in your inbox, updated and marked Saved." : "Added to your inbox as Saved.";

  $("warn").hidden = !data.autoHidden;
  if (data.autoHidden) $("warn").textContent = "Your rules would normally hide this one (for example a Senior or Intern title). Check the years before applying.";

  $("resume").textContent = data.resume.file;
  $("resumeWhy").textContent = data.resume.reason;

  const list = $("reasons");
  list.replaceChildren(
    ...(data.reasons.length ? data.reasons : ["No keyword matched. Paste the description and save again."]).map((r) => {
      const li = document.createElement("li");
      li.textContent = r;
      return li;
    })
  );

  $("hrBlock").hidden = !data.hrEmails.length;
  $("hrEmails").textContent = data.hrEmails.join(", ");

  $("jobForm").hidden = true;
  $("result").hidden = false;
}

async function save(event) {
  event.preventDefault();
  if (!settings.token) {
    chrome.runtime.openOptionsPage();
    return;
  }
  const body = {};
  for (const key of ["title", "company", "location", "experience", "url", "description"]) {
    const value = $(key).value.trim();
    if (value) body[key] = value;
  }

  $("saveBtn").disabled = true;
  $("saveBtn").textContent = "Saving…";
  try {
    const res = await fetch(`${settings.siteUrl.replace(/\/$/, "")}/api/jobs/capture`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${settings.token}` },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) throw new Error("The token was refused. Check it in Settings.");
    if (!res.ok) throw new Error([data.error, ...(data.issues || [])].filter(Boolean).join(" · ") || `Error ${res.status}`);
    render(data);
  } catch (err) {
    const msg = err instanceof TypeError ? "Couldn't reach your site. Check the site URL in Settings." : err.message;
    showNotice(msg);
    $("saveBtn").disabled = false;
    $("saveBtn").textContent = "Save to inbox";
  }
}

document.addEventListener("click", async (e) => {
  const key = e.target && e.target.dataset && e.target.dataset.copy;
  if (!key || !messages) return;
  await navigator.clipboard.writeText(messages[key]);
  $("copied").textContent = "Copied. Replace “there” with the person's first name before sending.";
});

$("jobForm").addEventListener("submit", save);
$("openOptions").addEventListener("click", (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});
$("openInbox").addEventListener("click", () => {
  chrome.tabs.create({ url: `${settings.siteUrl.replace(/\/$/, "")}/admin/jobs` });
});

init();
