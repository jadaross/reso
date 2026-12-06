import { asc, isNull } from "drizzle-orm";

import { monthName, shortDate } from "@/lib/cycle/announcement";
import { closeDayFor, todayInLondon, type MonthString } from "@/lib/cycle/dates";
import type { PastYear, TimelineOuting } from "@/lib/cycle/timeline";
import { loadTimeline, type TimelineData } from "@/lib/cycle/timeline-load";
import { formatPriceTier } from "@/lib/cycle/tier";
import { getDb } from "@/lib/db";
import { members } from "@/lib/db/schema";
import { currentMember } from "@/lib/identity/guard";

import { claimNameForm } from "./actions";
import styles from "./page.module.css";
import { AddPlaceButton } from "./timeline/add-place";
import { DrawLine } from "./timeline/draw-line";
import { MonthNights } from "./timeline/month-nights";
import { NotifyCard } from "./timeline/notify-card";
import { PastCard } from "./timeline/past-card";
import { PastYearFold } from "./timeline/past-year";
import { TicketCard } from "./timeline/ticket-card";
import t from "./timeline/timeline.module.css";
import { TodayLine } from "./timeline/timeline-today";

/**
 * The timeline: one scroll of months in calendar order, today in the middle.
 *
 * Past dinners above the line (earlier years folded, a band with the top three
 * at the start of each finished year), any dinner you went to and have not rated
 * just above it, then the amber line, then this month's ticket, next month open
 * for nights, and every month after for a year.
 */
export default async function Timeline({
  params,
}: {
  params: Promise<{ secret: string }>;
}) {
  const { secret } = await params;
  const member = await currentMember();
  if (!member) return <PickYourName secret={secret} />;

  const today = todayInLondon();
  const data = await loadTimeline({ memberId: member.id, today });
  const { timeline } = data;
  const thisYear = Number(today.slice(0, 4));

  return (
    <div className={t.list}>
      {timeline.earlier.map((year) => (
        <PastYearFold key={year.year} year={year.year} count={year.count}>
          <PastYearBody year={year} data={data} secret={secret} current={false} />
        </PastYearFold>
      ))}

      {timeline.shown.map((year) => (
        <PastYearBody
          key={year.year}
          year={year}
          data={data}
          secret={secret}
          current={year.year === thisYear}
        />
      ))}

      {timeline.rate.map((outing) => (
        <PastMonth key={outing.id} outing={outing} data={data} secret={secret} rate />
      ))}

      <TodayLine label={shortDate(today)} />
      <NotifyCard />

      {timeline.ahead.map((entry) => {
        if (entry.type === "year") {
          return (
            <div key={`y${entry.year}`} className={t.yearLabel}>
              {entry.year}
            </div>
          );
        }
        if (entry.type === "ticket") {
          const ticket = data.tickets.get(entry.outing.id);
          return (
            <section key={entry.outing.id} className={t.month}>
              <MonthHead month={entry.outing.month} data={data} outing={entry.outing} />
              {ticket ? (
                ticket.chosenDate && (ticket.kind === "party" || ticket.place) ? (
                  <TicketCard
                    data={ticket}
                    today={today}
                    secret={secret}
                    viewerName={member.name}
                  />
                ) : (
                  <div className={t.empty}>
                    {ticket.chosenDate ? (
                      <>
                        <strong>{shortDate(ticket.chosenDate)} works for most of you.</strong>
                        Nothing was in the {formatPriceTier(ticket.tier)} draw.
                      </>
                    ) : (
                      <strong>Nobody put any nights in.</strong>
                    )}
                  </div>
                )
              ) : null}
            </section>
          );
        }
        return (
          <section key={entry.month} className={t.month}>
            <MonthHead
              month={entry.month}
              data={data}
              outing={entry.outing}
              right={entry.open ? `Closes ${shortDate(closeDayFor(entry.month))}` : undefined}
            />
            <MonthNights
              secret={secret}
              month={entry.month}
              memberId={member.id}
              today={today}
              open={entry.open}
              vote={entry.vote}
            />
            {entry.open ? (
              <DrawLine secret={secret} month={entry.month} memberId={member.id} />
            ) : null}
          </section>
        );
      })}

      <AddPlaceButton secret={secret} />
    </div>
  );
}

function MonthHead({
  month,
  data,
  outing,
  right,
}: {
  month: MonthString;
  data: TimelineData;
  outing: TimelineOuting | null;
  right?: string;
}) {
  const facts = outing ? data.tiers.get(outing.id) : undefined;
  const price = facts
    ? facts.kind === "party"
      ? "Dinner party"
      : formatPriceTier(facts.tier)
    : null;
  return (
    <h2 className={t.head}>
      <span className={t.headName}>{monthName(month)}</span>
      {price ? <span className={t.headTier}>{price}</span> : null}
      {right ? <span className={t.headRight}>{right}</span> : null}
    </h2>
  );
}

function PastYearBody({
  year,
  data,
  secret,
  current,
}: {
  year: PastYear;
  data: TimelineData;
  secret: string;
  current: boolean;
}) {
  const podium = data.podiums.get(year.year) ?? [];
  const dinners = year.count === 1 ? "1 dinner" : `${year.count} dinners`;
  // The year's wrap-up only once the year is over. While it is still going the
  // band would sit straight above the same few dinners it summarises.
  if (current) {
    return (
      <>
        {year.outings.map((outing) => (
          <PastMonth key={outing.id} outing={outing} data={data} secret={secret} rate={false} />
        ))}
      </>
    );
  }
  return (
    <>
      <div className={t.band}>
        <div className={t.bandYear}>{year.year}</div>
        <div className={t.quiet}>{dinners}</div>
        {podium.length ? (
          <ol className={t.podium}>
            {podium.map((place, index) => (
              <li key={place.outingId}>
                <b>{index + 1}</b>
                <span>{place.place}</span>
                <small>★ {place.average.toFixed(1)}</small>
              </li>
            ))}
          </ol>
        ) : null}
      </div>
      {year.outings.map((outing) => (
        <PastMonth key={outing.id} outing={outing} data={data} secret={secret} rate={false} />
      ))}
    </>
  );
}

function PastMonth({
  outing,
  data,
  secret,
  rate,
}: {
  outing: TimelineOuting;
  data: TimelineData;
  secret: string;
  rate: boolean;
}) {
  const past = data.past.get(outing.id);
  if (!past) return null;
  return (
    <section className={t.month}>
      <MonthHead month={outing.month} data={data} outing={outing} />
      <PastCard data={past} secret={secret} rate={rate && !past.mine} />
    </section>
  );
}

async function PickYourName({ secret }: { secret: string }) {
  const roster = await getDb()
    .select({ id: members.id, name: members.name })
    .from(members)
    .where(isNull(members.archivedAt))
    .orderBy(asc(members.name));

  return (
    <>
      <h1 className={styles.title}>Who are you?</h1>
      {roster.length === 0 ? (
        <p className={styles.empty}>
          Nobody has been added to the group yet. Whoever set Reso up needs to add
          the names first.
        </p>
      ) : (
        <div className={styles.stubs}>
          {roster.map((person) => (
            <form action={claimNameForm} key={person.id}>
              <input type="hidden" name="secret" value={secret} />
              <input type="hidden" name="memberId" value={person.id} />
              <button type="submit" className={styles.stub}>
                {person.name}
              </button>
            </form>
          ))}
        </div>
      )}
      <p className={styles.note}>
        This phone will remember you. If you add Reso to your Home Screen later,
        tap your name once more inside it.
      </p>
    </>
  );
}
