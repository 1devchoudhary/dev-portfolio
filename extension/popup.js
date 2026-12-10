/* global chrome, isBlockedHost, extractJob, parseJobText */
const $ = (id) => document.getElementById(id);
const DEFAULTS = { siteUrl: "https://devendra-choudhary.vercel.app", token: "" };
const FIELDS = ["title", "company", "location", "experience", "url", "description"];

let settings = DEFAULTS;
let messages = null;
// Values the extension guessed (from the tab title). Pasted text may replace these,
// but never anything you typed yourself.
const guessed = {};

function showNotice(text) {
  $("notice").textContent = text;
  $("notice").hidden = false;
}

function setFields(data, { asGuess = false } = {}) {
  for (const key of FIELDS) {
    if (!data[key]) continue;
    $(key).value = data[key];
    if (asGuess) guessed[key] = data[key];
  }
}

/** Fills empty or guessed fields from text you pasted; leaves fields you typed alone. */
function fillFromText(text) {
  const parsed = parseJobText(text);
  const filled = [];
  for (const key of ["title", "company", "location", "experience"]) {
    const current = $(key).value.trim();
    if (parsed[key] && (!current || current === guessed[key])) {
      $(key).value = parsed[key];
      guessed[key] = parsed[key];
      filled.push(key);
    }
  }
  return filled;
}

/**
 * A LinkedIn search or feed link is the same for every job on that page; saving two
 * posts with it would merge them. Same rule as the server.
 */
function linkProblem(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return "";
  }
  const host = u.hostname.toLowerCase();
  if (host === "lnkd.in" || host.endsWith(".lnkd.in")) return "";
  if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) return "";
  if (u.searchParams.get("currentJobId")) return "";
  if (/^\/(jobs\/view|posts|feed\/update)\//.test(u.pathname)) return "";
  return "This link is a LinkedIn search or feed page, not one job. For a post: ⋯ menu → Copy link to post, then paste it here. For a job: click the job first.";
}

function checkLink() {
  const problem = linkProblem($("url").value.trim());
  $("linkHint").textContent = problem;
  $("linkHint").hidden = !problem;
  return problem;
}

/**
 * Splits a tab title such as "Node.js Developer | Acme | LinkedIn" or
 * "Node.js Developer at Acme" into a title and company. Chrome provides the tab title;
 * nothing is read from the page.
 */
function guessFromTabTitle(tabTitle) {
  const platform = /linkedin|naukri|indeed|foundit|instahyre|wellfound|cutshort|internshala|glassdoor|shine|apna|hirist|iimjobs|timesjobs|^search$|^feed$|^jobs?$|^home$|^posts?$/i;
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
    showNotice("Open a job page first, then click the extension. You can also copy a job post and use the Paste button.");
    return;
  }

  const host = new URL(tab.url).hostname;
  if (isBlockedHost(host)) {
    // Account safety: nothing is injected into or read from this page
    showNotice(
      "To keep your account safe, this extension does not read pages on job platforms like this one. " +
        "Only the link and tab title were used. Copy the post or job text and click Paste, or type the details."
    );
    setFields({ url: tab.url, ...guessFromTabTitle(tab.title) }, { asGuess: true });
    checkLink();
    return;
  }

  setFields({ url: tab.url, title: tab.title }, { asGuess: true });
  try {
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractJob });
    if (result) {
      setFields(result);
      if (result.method) showNotice(`Filled from ${result.method}. Check the fields before saving.`);
      // The page's job data often has no city or years; look for them in the description
      if (result.description) fillFromText(result.description);
    }
  } catch {
    showNotice("Couldn't read this page. Copy the job text and click Paste, or type the details.");
  }
}

async function pasteCopied() {
  let text = "";
  try {
    text = await navigator.clipboard.readText();
  } catch {
    showNotice("Couldn't read the clipboard. Click in the Description box and press Ctrl+V instead.");
    $("description").focus();
    return;
  }
  if (!text.trim()) {
    showNotice("Nothing copied yet. Select the post or job text, press Ctrl+C, then click Paste again.");
    return;
  }
  $("description").value = text.trim().slice(0, 15000);
  const filled = fillFromText(text);
  showNotice(
    filled.length
      ? `Filled ${filled.join(", ")} from your copied text. Check them before saving.`
      : "Description pasted. Type the title and other details yourself."
  );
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

  $("notice").hidden = true;
  $("jobForm").hidden = true;
  $("result").hidden = false;
}

async function save(event) {
  event.preventDefault();
  if (!settings.token) {
    chrome.runtime.openOptionsPage();
    return;
  }
  if (checkLink()) {
    $("url").focus();
    return;
  }
  const body = {};
  for (const key of FIELDS) {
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
$("pasteBtn").addEventListener("click", pasteCopied);
$("url").addEventListener("input", checkLink);
// Pasting straight into the Description box works the same as the Paste button
$("description").addEventListener("paste", () => {
  setTimeout(() => {
    const filled = fillFromText($("description").value);
    if (filled.length) showNotice(`Filled ${filled.join(", ")} from your pasted text. Check them before saving.`);
  }, 0);
});
$("openOptions").addEventListener("click", (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});
$("openInbox").addEventListener("click", () => {
  chrome.tabs.create({ url: `${settings.siteUrl.replace(/\/$/, "")}/admin/jobs` });
});

init();
