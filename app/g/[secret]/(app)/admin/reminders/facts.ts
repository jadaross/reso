import { previewFacts } from "@/lib/cycle/messages";
import { reminderFor, type MessageFacts, type MessageKind } from "@/lib/cycle/reminders";

/** Used only when the Group has no Outing at all yet, so a preview still reads sensibly. */
const SAMPLE: MessageFacts = {
  month: "2027-01-01",
  place: "Kiln",
  party: false,
  answered: 4,
  total: 6,
  announcement: "January: Kiln — Saturday 16 January. 6 of us. Still needs booking.",
  inTier: 3,
  tierLabel: "expensive",
  tier: "high",
  chosenDate: "2027-01-16",
  pickedBy: "Jack",
  booked: false,
  time: "19:30",
  bookedFor: 6,
  heads: 7,
  voted: 2,
  stars: 4.4,
  name: "Sophie",
};

export type FactsByGroup = Awaited<ReturnType<typeof previewFacts>>;

export function loadPreviewFacts(): Promise<FactsByGroup> {
  return previewFacts();
}

/**
 * The month a kind's preview describes: the open month for the ones before the
 * draw, the settled dinner for the draw and the dinner, the last dinner after.
 * A tapped kind's {name} is whoever would have tapped, so it is filled with a
 * stand-in.
 */
export function factsForKind(kind: MessageKind, by: FactsByGroup): MessageFacts {
  const { group, tapped } = reminderFor(kind);
  const order =
    group === "Before the draw"
      ? [by.before, by.settled, by.after]
      : group === "After"
        ? [by.after, by.settled, by.before]
        : [by.settled, by.before, by.after];
  const facts = order.find((each): each is MessageFacts => Boolean(each)) ?? SAMPLE;
  if (!tapped) return facts;
  return {
    ...facts,
    name: kind === "booked" ? (facts.pickedBy ?? SAMPLE.name) : SAMPLE.name,
    heads: kind === "headcount" ? (facts.bookedFor ?? facts.heads ?? 6) + 1 : facts.heads,
  };
}
