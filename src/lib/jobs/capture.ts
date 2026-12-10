import "server-only";
import { getDb } from "@/lib/db";
import type { JobCapture, JobSettings } from "@/lib/schema";
import { getJob, saveJobDetails, setJobStatus, upsertJobWithId } from "./store";
import { fillTemplate } from "./templates";

/* ---------- URL clean-up ---------- */

const TRACKING_PARAM = /^(utm_|ref$|refid$|trk|tracking|src$|gclid$|fbclid$|lipi$|from$|origin$|position$|pagenum$|eBP$|recommendedFlavor$)/i;

/**
 * The same job opened from different searches gets different URLs. Strip tracking
 * parameters so it is saved once. LinkedIn links are reduced to /jobs/view/<id>/.
 */
export function normalizeJobUrl(raw: string): string {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return raw;
  }
  const host = u.hostname.replace(/^www\./, "").toLowerCase();
  if (host === "linkedin.com" || host.endsWith(".linkedin.com")) {
    const id = u.searchParams.get("currentJobId") ?? u.pathname.match(/\/jobs\/view\/(?:[^/]*?-)?(\d{6,})/)?.[1];
    if (id && /^\d+$/.test(id)) return `https://www.linkedin.com/jobs/view/${id}/`;
  }
  u.hash = "";
  for (const key of [...u.searchParams.keys()]) {
    if (TRACKING_PARAM.test(key)) u.searchParams.delete(key);
  }
  return u.toString();
}

/**
 * A LinkedIn search or feed link is the same for every job on that page, so saving two
 * posts with it would merge them into one. Only job and post links identify one opening.
 */
export function linkedinLinkProblem(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  if (host === "lnkd.in" || host.endsWith(".lnkd.in")) return null;
  if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) return null;
  if (u.searchParams.get("currentJobId")) return null;
  if (/^\/(jobs\/view|posts|feed\/update)\//.test(u.pathname)) return null;
  return "This LinkedIn link is a search or feed page, not one job. Open the job, or use the post's ⋯ menu → Copy link to post.";
}

const PLATFORMS: [RegExp, string][] = [
  [/(^|\.)linkedin\.com$/, "LinkedIn"],
  [/(^|\.)naukri\.com$/, "Naukri"],
  [/(^|\.)indeed\./, "Indeed"],
  [/(^|\.)foundit\./, "foundit"],
  [/(^|\.)instahyre\.com$/, "Instahyre"],
  [/(^|\.)wellfound\.com$/, "Wellfound"],
  [/(^|\.)cutshort\.io$/, "Cutshort"],
  [/(^|\.)internshala\.com$/, "Internshala"],
];

/** Where he applied, for the {platform} placeholder in templates. */
export function platformFor(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    return PLATFORMS.find(([re]) => re.test(host))?.[1] ?? "your careers page";
  } catch {
    return "your careers page";
  }
}

/* ---------- which resume to attach ---------- */

const MERN_WORDS = /\b(mern|full[\s-]?stack|react(?:\.?js)?|next\.?js|front[\s-]?end)\b/i;
const BACKEND_WORDS = /\b(back[\s-]?end|node(?:\.?js)?|express(?:\.?js)?|rest api|apis?|microservices?)\b/i;
const count = (text: string, re: RegExp) => text.match(new RegExp(re.source, "gi"))?.length ?? 0;

export type ResumePick = { file: string; reason: string };

/**
 * Picks one of the four resume PDFs: MERN or Backend by what the job stresses,
 * Indore or Pune by where it is (Pune is the default target).
 */
export function pickResume(job: { title: string; description?: string; location?: string }): ResumePick {
  const title = job.title;
  const body = job.description ?? "";
  let kind: "MERN" | "Backend";
  let why: string;
  if (MERN_WORDS.test(title)) {
    kind = "MERN";
    why = "the title says MERN / full stack / React";
  } else if (BACKEND_WORDS.test(title)) {
    kind = "Backend";
    why = "the title says backend / Node.js / API";
  } else {
    const mern = count(body, MERN_WORDS);
    const backend = count(body, BACKEND_WORDS);
    kind = backend > mern ? "Backend" : "MERN";
    why = `the description mentions ${kind === "MERN" ? "front-end / full stack" : "backend"} work more (${mern} vs ${backend})`;
  }

  const where = `${job.location ?? ""} ${job.location ? "" : body.slice(0, 2000)}`;
  const city = /\bindore\b/i.test(where) ? "Indore" : "Pune";
  return {
    file: `Devendra_Choudhary_${kind}_${city}.pdf`,
    reason: `${kind} because ${why}; ${city} ${city === "Indore" ? "because the job is in Indore" : "as the default target city"}.`,
  };
}

/* ---------- rate limit ---------- */

const WINDOW_SECONDS = 10 * 60;
const MAX_SAVES = 60;
let hitsIndex: Promise<string> | undefined;

/** At most 60 saves per 10 minutes, so a leaked token can't flood the inbox. */
export async function captureRateLimited(): Promise<boolean> {
  const col = (await getDb()).collection<{ createdAt: Date }>("capture_hits");
  hitsIndex ??= col.createIndex({ createdAt: 1 }, { expireAfterSeconds: WINDOW_SECONDS });
  await hitsIndex;
  const since = new Date(Date.now() - WINDOW_SECONDS * 1000);
  if ((await col.countDocuments({ createdAt: { $gt: since } })) >= MAX_SAVES) return true;
  await col.insertOne({ createdAt: new Date() });
  return false;
}

/* ---------- save ---------- */

export type CaptureResult = {
  id: string;
  result: "added" | "merged" | "skipped";
  title: string;
  company: string;
  score: number;
  reasons: string[];
  autoHidden: boolean;
  hrEmails: string[];
  resume: ResumePick;
  messages: { linkedinNote: string; email: string; followUp: string };
};

/**
 * Saves a job sent from the browser extension into the inbox as "Saved" (unless it is
 * already marked applied), re-scores it when a description came with it, and returns
 * what the popup shows: score, reasons, which resume to attach and filled messages.
 */
export async function captureJob(input: JobCapture, settings: JobSettings): Promise<CaptureResult> {
  const url = normalizeJobUrl(input.url);
  const description = input.description ?? "";
  const { result, id } = await upsertJobWithId(
    {
      source: "extension",
      title: input.title,
      url,
      company: input.company,
      location: input.location,
      experience: input.experience,
      description,
      snippet: description.slice(0, 300),
    },
    settings
  );

  let job = await getJob(id);
  if (!job) throw new Error("Job not found after saving");

  // A merge keeps the old fields; a longer description from the page improves the score
  if (result === "merged" && description.length > job.description.length) {
    job = (await saveJobDetails(id, description, job.notes, settings)) ?? job;
  }
  if (job.status !== "applied" && job.status !== "saved") {
    await setJobStatus(id, "saved");
  }

  const t = settings.templates;
  const fillFor = { title: job.title, company: job.company, platform: platformFor(url) };
  return {
    id,
    result,
    title: job.title,
    company: job.company,
    score: job.score,
    reasons: job.reasons,
    autoHidden: job.autoHidden,
    hrEmails: job.hrEmails,
    resume: pickResume({ title: job.title, description: job.description, location: job.location }),
    messages: {
      linkedinNote: fillTemplate(t.linkedinNote, fillFor, ""),
      email: `Subject: ${fillTemplate(t.emailSubject, fillFor, "")}\n\n${fillTemplate(t.emailBody, fillFor, "")}`,
      followUp: fillTemplate(t.followUp, fillFor, ""),
    },
  };
}
