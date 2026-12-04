import { handleSchedule } from "@vercel/schedules";
import { sendAlertDigests } from "@/lib/alerts/send-digests";

export const maxDuration = 300;

/**
 * Weekly reminder emails. Invoked by the `alert-digest` schedule in
 * vercel.json; the `schedule/v1beta` trigger makes this function private
 * to Vercel's scheduler, so there is no secret to check here.
 */
export const POST = handleSchedule(async (metadata) => {
  const result = await sendAlertDigests();
  console.log(`alert-digest ${metadata.executionId}:`, result);
  // A thrown error shows the run as failed in the schedule's history.
  if (result.failed > 0) {
    throw new Error(`${result.failed} of ${result.users} digests failed`);
  }
});
