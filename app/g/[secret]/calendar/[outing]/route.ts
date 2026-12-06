import { eq } from "drizzle-orm";

import { factsFor } from "@/lib/cycle/messages";
import { calendarFile, calendarFileName } from "@/lib/cycle/reminders-calendar";
import { getDb } from "@/lib/db";
import { outings, picks } from "@/lib/db/schema";
import { checkGroupSecret } from "@/lib/identity/group-link";
import { currentMember } from "@/lib/identity/guard";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function nothingHere(): Response {
  return new Response("Nothing here.", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/**
 * The settled dinner as an .ics file, for "Apple Calendar" on the ticket.
 *
 * /g/<secret>/calendar/<outing id>, with or without ".ics" on the end. Only for
 * a Device that has claimed a Member's name and came in on the live Group Link;
 * everything else, including a month that has not been drawn, is a plain 404 so
 * the response says nothing about which part was wrong.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ secret: string; outing: string }> },
) {
  const { secret, outing: raw } = await params;
  const outingId = raw.replace(/\.ics$/i, "");
  if (!UUID.test(outingId)) return nothingHere();

  const [link, member] = await Promise.all([checkGroupSecret(secret), currentMember()]);
  if (link !== "ok" || !member) return nothingHere();

  const [outing] = await getDb().select().from(outings).where(eq(outings.id, outingId)).limit(1);
  if (!outing || outing.status === "open" || !outing.chosenDate) return nothingHere();

  const [drawn] = outing.drawnPickId
    ? await getDb()
        .select({ name: picks.name, address: picks.address })
        .from(picks)
        .where(eq(picks.id, outing.drawnPickId))
        .limit(1)
    : [];

  const party = outing.kind === "party";
  if (!party && !drawn) return nothingHere();

  const facts = await factsFor(outing);
  const place = party ? "Dinner party" : drawn!.name;
  const location = party ? null : [drawn!.name, drawn!.address].filter(Boolean).join(", ");

  const body = calendarFile({
    outingId: outing.id,
    month: outing.month,
    chosenDate: outing.chosenDate,
    time: outing.bookedTime,
    summary: place,
    location,
    description: facts.announcement,
  });

  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${calendarFileName(outing.month)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
