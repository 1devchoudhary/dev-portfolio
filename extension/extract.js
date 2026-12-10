// Runs inside the current tab ONLY when you click the extension, and ONLY on sites that
// are not in blocked.js. It must be self-contained: Chrome serialises this function and
// runs it in the page, so it cannot use anything defined outside it.
// eslint-disable-next-line no-unused-vars
function extractJob() {
  const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();
  // DOMParser never runs scripts or loads images, unlike innerHTML on a live element
  const htmlToText = (html) => {
    const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
    return (doc.body && doc.body.textContent) || "";
  };
  const first = (v) => (Array.isArray(v) ? v[0] : v);

  // 1. schema.org JobPosting (used by most careers sites and ATS pages)
  const postings = [];
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(visit);
    const type = node["@type"];
    if (type === "JobPosting" || (Array.isArray(type) && type.includes("JobPosting"))) postings.push(node);
    if (node["@graph"]) visit(node["@graph"]);
  };
  for (const el of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      visit(JSON.parse(el.textContent || ""));
    } catch {
      /* ignore broken JSON-LD */
    }
  }

  const selected = clean(window.getSelection ? window.getSelection().toString() : "");

  if (postings.length) {
    const p = postings[0];
    const org = first(p.hiringOrganization);
    const locs = Array.isArray(p.jobLocation) ? p.jobLocation : p.jobLocation ? [p.jobLocation] : [];
    const places = locs
      .map((l) => (l && l.address) || {})
      .map((a) => [a.addressLocality, a.addressRegion].filter(Boolean).join(", "))
      .filter(Boolean);
    if (String(p.jobLocationType || "").toUpperCase().includes("TELECOMMUTE")) places.push("Remote");
    const exp = p.experienceRequirements;
    let experience = "";
    if (typeof exp === "string") experience = exp;
    else if (exp && exp.monthsOfExperience) experience = `${Math.round(Number(exp.monthsOfExperience) / 12)}+ years`;
    return {
      method: "JobPosting data",
      title: clean(p.title),
      company: clean(typeof org === "string" ? org : org && org.name),
      location: clean([...new Set(places)].join(" / ")),
      experience: clean(experience).slice(0, 60),
      description: (selected || clean(htmlToText(p.description))).slice(0, 15000),
    };
  }

  // 2. Fallback: page headings and visible text
  const meta = (name) => {
    const el = document.querySelector(`meta[property="${name}"], meta[name="${name}"]`);
    return clean(el && el.getAttribute("content"));
  };
  const h1 = document.querySelector("h1");
  const main = document.querySelector("main, article, [role=main]") || document.body;
  return {
    method: selected ? "your selected text" : "page text",
    title: clean((h1 && h1.textContent) || meta("og:title") || document.title).slice(0, 200),
    company: meta("og:site_name").slice(0, 120),
    location: "",
    experience: "",
    description: (selected || clean(main ? main.innerText : "")).slice(0, 15000),
  };
}
