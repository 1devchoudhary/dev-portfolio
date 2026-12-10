import { bearerAuthorized } from "@/lib/bearer";
import { collectJobs } from "@/lib/jobs/collect";

// Gmail + several job boards in one run; keep well inside serverless limits
export const maxDuration = 60;

/**
 * Called by Vercel Cron (daily, sends the CRON_SECRET header automatically) and by an
 * external pinger such as cron-job.org every 15 minutes with the header
 * "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(request: Request) {
  if (!bearerAuthorized(request, "CRON_SECRET", 16)) return Response.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const result = await collectJobs();
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[jobs] cron run failed:", err);
    return Response.json({ error: "Run failed" }, { status: 500 });
  }
}
