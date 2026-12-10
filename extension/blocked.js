// Job platforms whose terms ban extensions that read or copy their pages
// (LinkedIn User Agreement §8.2, Naukri terms). On these sites the popup injects
// nothing: it uses only the tab URL and title that Chrome itself provides.
const BLOCKED_DOMAINS = [
  "linkedin.com",
  "naukri.com",
  "naukrigulf.com",
  "indeed.com",
  "indeed.co.in",
  "foundit.in",
  "foundit.com",
  "monsterindia.com",
  "instahyre.com",
  "wellfound.com",
  "angel.co",
  "cutshort.io",
  "internshala.com",
  "shine.com",
  "apna.co",
  "hirist.tech",
  "iimjobs.com",
  "timesjobs.com",
  "workindia.in",
];

// eslint-disable-next-line no-unused-vars
function isBlockedHost(hostname) {
  const host = hostname.toLowerCase();
  if (/(^|\.)glassdoor\./.test(host)) return true;
  return BLOCKED_DOMAINS.some((d) => host === d || host.endsWith("." + d));
}
