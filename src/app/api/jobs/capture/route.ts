import { bearerAuthorized } from "@/lib/bearer";
import { isDbConfigured } from "@/lib/db";
import { captureJob, captureRateLimited, linkedinLinkProblem } from "@/lib/jobs/capture";
import { getJobSettings } from "@/lib/jobs/store";
import { jobCaptureSchema } from "@/lib/schema";

/**
 * Receives one job from the private "Job Saver" browser extension and stores it in the
 * /admin/jobs inbox. Auth: "Authorization: Bearer <EXTENSION_TOKEN>".
 *
 * An extension with host permission for this site is not subject to CORS, so CORS headers
 * are only added when EXTENSION_ORIGIN (chrome-extension://<id>) is set and matches.
 */
function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin");
  const allowed = process.env.EXTENSION_ORIGIN;
  if (!origin || !allowed || origin !== allowed) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

function reply(request: Request, body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...corsHeaders(request) } });
}

export function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export async function POST(request: Request) {
  if (!bearerAuthorized(request, "EXTENSION_TOKEN", 32)) return reply(request, { error: "Unauthorized" }, 401);
  if (!isDbConfigured()) return reply(request, { error: "Database is not configured" }, 503);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return reply(request, { error: "Body must be JSON" }, 400);
  }
  const parsed = jobCaptureSchema.safeParse(body);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`);
    return reply(request, { error: "Invalid job", issues }, 400);
  }
  const linkProblem = linkedinLinkProblem(parsed.data.url);
  if (linkProblem) return reply(request, { error: linkProblem }, 400);

  try {
    if (await captureRateLimited()) return reply(request, { error: "Too many saves, try again in a few minutes" }, 429);
    const settings = await getJobSettings();
    return reply(request, await captureJob(parsed.data, settings));
  } catch (err) {
    console.error("[jobs] capture failed:", err);
    return reply(request, { error: "Save failed" }, 500);
  }
}
