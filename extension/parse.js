// Reads job details out of text YOU copied: a LinkedIn post, a WhatsApp forward, a job
// description. It never touches any web page; it only sees the text you paste.
// Every guess is best-effort, so the popup lets you correct it before saving.

const CITY_GROUPS = [
  ["Pune"],
  ["Indore"],
  ["Bengaluru", "Bangalore", "Banglore", "Bengalore"],
  ["Hyderabad"],
  ["Mumbai", "Navi Mumbai", "Thane"],
  ["Gurugram", "Gurgaon"],
  ["Noida"],
  ["Delhi", "New Delhi", "NCR"],
  ["Chennai"],
  ["Ahmedabad"],
  ["Kolkata"],
  ["Jaipur"],
  ["Chandigarh", "Mohali"],
  ["Kochi", "Cochin"],
  ["Nagpur"],
  ["Bhopal"],
  ["Coimbatore"],
  ["Thiruvananthapuram", "Trivandrum"],
  ["Vadodara"],
  ["Surat"],
  ["Lucknow"],
  ["Bhubaneswar"],
  ["Remote", "WFH", "Work from home"],
];

// Words that look like a company name in "X is hiring" or "Join X" but aren't one
const NOT_COMPANY = /^(we|our|us|the|this|my|team|immediate|urgent|urgently|hiring|now|join|freshers?|candidates?|anyone|everyone)$/i;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordRe = (w) => new RegExp(`(^|[^a-z0-9])${escapeRe(w)}(?=[^a-z0-9]|$)`, "i");

// eslint-disable-next-line no-unused-vars
function parseJobText(raw) {
  const text = String(raw || "")
    .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, " ")
    .replace(/\r/g, "");
  const lines = text
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean);
  const flat = lines.join("\n");
  const tidy = (s) =>
    String(s || "")
      .replace(/^[\s:–—\-|•*#]+|[\s:–—\-|•*#.,!]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const out = {};

  /* ---------- experience ---------- */
  let m = flat.match(/(\d{1,2})(?:\.\d)?\s*(?:-|–|—|to)\s*(\d{1,2})(?:\.\d)?\s*\+?\s*(?:yrs?|years?)/i);
  if (m) out.experience = `${m[1]}-${m[2]} years`;
  else if ((m = flat.match(/(\d{1,2})\s*\+\s*(?:yrs?|years?)/i))) out.experience = `${m[1]}+ years`;
  else if ((m = flat.match(/\b(?:experience|exp)\b\s*[:\-–]?\s*(\d{1,2})\s*(?:yrs?|years?)/i))) out.experience = `${m[1]}+ years`;
  else if ((m = flat.match(/(\d{1,2})\s*(?:yrs?|years?)\s+(?:of\s+)?(?:experience|exp)\b/i))) out.experience = `${m[1]}+ years`;
  else if (/\bfreshers?\b/i.test(flat)) out.experience = "Fresher";

  /* ---------- city ---------- */
  const found = [];
  for (const group of CITY_GROUPS) {
    let best = -1;
    for (const name of group) {
      const hit = flat.match(wordRe(name));
      if (hit && (best === -1 || hit.index < best)) best = hit.index;
    }
    if (best !== -1) found.push([best, group[0]]);
  }
  if (found.length) {
    out.location = found
      .sort((a, b) => a[0] - b[0])
      .slice(0, 3)
      .map((f) => f[1])
      .join(" / ");
  }

  /* ---------- title ---------- */
  const ROLE = "(?:developer|engineer|programmer|architect|intern|sde(?:[\\s-]?(?:i{1,3}|\\d))?)";
  const titlePatterns = [
    // "Role: Node.js Developer", "Position - Backend Engineer" (a dash needs spaces, so "role-based" doesn't match)
    /\b(?:job\s*title|job\s*role|role|position|designation|opening|profile)(?:\s*:|\s+[-–]\s+)\s*([^\n|•]{3,80})/i,
    // "We're hiring: Node.js Developer", "#hiring MERN Stack Developers"
    new RegExp(`\\bhiring\\b(?:\\s+(?:for|a|an|now|alert|immediately|urgently))*[\\s:\\-–!]*(?:\\d+\\s*)?([^\\n|•(]{3,70}?${ROLE}s?)\\b`, "i"),
    // "Join Acme as a Full Stack Developer"
    new RegExp(`\\bas\\s+an?\\s+([^\\n|•(]{3,70}?${ROLE}s?)\\b`, "i"),
    // "Looking for a Backend Developer"
    new RegExp(`\\b(?:looking for|seeking|need)\\s+(?:an?\\s+)?(?:\\d+\\s*)?([^\\n|•(]{3,70}?${ROLE}s?)\\b`, "i"),
  ];
  for (const re of titlePatterns) {
    const t = flat.match(re);
    if (t) {
      out.title = tidy(t[1]);
      break;
    }
  }
  if (!out.title) {
    // Last resort: up to four words before the first role word in the text
    const t = flat.match(new RegExp(`((?:[\\w.+#/-]+[ \\t]+){0,4}${ROLE}s?)\\b`, "i"));
    if (t) out.title = tidy(t[1]);
  }
  if (out.title) {
    out.title = out.title
      .replace(/^(?:(?:an?|for|the|as|join|urgent|opening|need|hiring)\s+)+/i, "")
      .split(/\s+(?:at|in|@)\s+|\s+[-–|]\s+/)[0]
      .slice(0, 120);
    if (!/[a-z]/i.test(out.title)) delete out.title;
  }

  /* ---------- company ---------- */
  const NAME = "([A-Z][\\w&.'’-]*(?:[ \\t]+[A-Z][\\w&.'’-]*){0,3})";
  const companyPatterns = [
    /\b(?:company(?:\s*name)?|organi[sz]ation|client|employer)(?:\s*:|\s+[-–]\s+)\s*([^\n|•,(]{2,60})/i,
    new RegExp(`\\b${NAME}\\s+(?:is|are)\\s+(?:actively\\s+|urgently\\s+|now\\s+)?hiring\\b`),
    new RegExp(`\\b(?:HR|Human Resources|Talent Acquisition|Recruiter|Recruitment)\\b[^\\n]{0,40}?\\s(?:at|@)\\s+${NAME}`),
    new RegExp(`\\b[Jj]oin\\s+${NAME}`),
  ];
  for (const re of companyPatterns) {
    const c = flat.match(re);
    const name = c && tidy(c[1]);
    if (name && !NOT_COMPANY.test(name) && !CITY_GROUPS.flat().some((city) => city.toLowerCase() === name.toLowerCase())) {
      out.company = name.slice(0, 120);
      break;
    }
  }

  return out;
}
