"use client";

import { useCallback, useState, useTransition } from "react";

import { formatPriceTier, TIER_ROTATION } from "@/lib/cycle/tier";
import type { PriceTier } from "@/lib/db/schema";

import yours from "../../places/places.module.css";
import { Sheet } from "../../timeline/sheet";
import styles from "./all-places.module.css";
import { adminEditPick, adminRemovePick } from "./place-actions";

export type AdminPlace = {
  id: string;
  name: string;
  tier: PriceTier;
  area: string | null;
  who: string;
  /** Already drawn once: it stays, and can't be changed. */
  been: boolean;
};

const TIMES = ["", "", "twice", "three times"];

/**
 * The three tiers as tiles with their counts, the month about to draw marked,
 * and the chosen tier's places below. Names stay hidden behind "Show the
 * places" so the Admin can see who added what without seeing what's in it.
 */
export function AllPlaces({
  secret,
  places,
  next,
}: {
  secret: string;
  places: AdminPlace[];
  /** The open month's tier, the draw that comes next. Null in a dinner party month. */
  next: { tier: PriceTier; month: string } | null;
}) {
  const [tier, setTier] = useState<PriceTier>(next?.tier ?? "low");
  const [shown, setShown] = useState(false);
  const [editing, setEditing] = useState<AdminPlace | null>(null);
  const close = useCallback(() => setEditing(null), []);

  const been = places.filter((place) => place.been).length;
  const inTier = places.filter((place) => place.tier === tier);
  const people = new Set(inTier.map((place) => place.who)).size;
  const copies = new Map<string, number>();
  for (const place of inTier) {
    const key = place.name.trim().toLowerCase();
    copies.set(key, (copies.get(key) ?? 0) + 1);
  }
  const times = (place: AdminPlace) => copies.get(place.name.trim().toLowerCase()) ?? 1;

  return (
    <>
      <p className={yours.sub}>
        {places.length} in the draw · {been} been
      </p>

      <div className={styles.tiers} role="group" aria-label="Price">
        {TIER_ROTATION.map((each) => (
          <button
            key={each}
            type="button"
            className={each === tier ? `${styles.tier} ${styles.tierOn}` : styles.tier}
            aria-pressed={each === tier}
            onClick={() => setTier(each)}
          >
            <b>{places.filter((place) => place.tier === each).length}</b>
            {formatPriceTier(each)}
            {next?.tier === each ? ` · ${next.month}` : null}
          </button>
        ))}
      </div>

      {inTier.length === 0 ? (
        <p className={yours.none}>Nothing at {formatPriceTier(tier)} yet</p>
      ) : shown ? (
        <ul className={`${yours.list} ${styles.list}`}>
          {inTier.map((place) => (
            <li key={place.id} className={place.been ? `${yours.row} ${yours.been}` : yours.row}>
              <div className={yours.name}>
                <b>
                  {place.name}
                  {times(place) > 1 ? (
                    <span className={styles.twice}> · {TIMES[times(place)] ?? `${times(place)} times`}</span>
                  ) : null}
                </b>
                <small>
                  {[place.area, place.who, place.been ? "been" : null].filter(Boolean).join(" · ")}
                </small>
              </div>
              {place.been ? null : (
                <button
                  type="button"
                  className={yours.edit}
                  aria-label={`Edit ${place.name}`}
                  aria-haspopup="dialog"
                  onClick={() => setEditing(place)}
                >
                  Edit
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p className={styles.count}>
            {inTier.length} {inTier.length === 1 ? "place" : "places"} from {people}{" "}
            {people === 1 ? "person" : "people"}
          </p>
          <ul className={`${yours.list} ${styles.list}`}>
            {inTier.map((place) => (
              <li key={place.id} className={yours.row}>
                <div className={yours.name}>
                  <span className={styles.hidden} aria-hidden="true" />
                  <small>{place.who}</small>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {inTier.length > 0 ? (
        <button type="button" className={styles.show} onClick={() => setShown((now) => !now)}>
          {shown ? "Hide them again" : "Show the places"}
        </button>
      ) : null}

      <Sheet open={editing !== null} onClose={close} title={editing?.name}>
        {editing ? (
          <EditPlace key={editing.id} secret={secret} place={editing} onDone={close} />
        ) : null}
      </Sheet>
    </>
  );
}

function EditPlace({
  secret,
  place,
  onDone,
}: {
  secret: string;
  place: AdminPlace;
  onDone: () => void;
}) {
  const [name, setName] = useState(place.name);
  const [tier, setTier] = useState(place.tier);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) onDone();
        else setError(result.error);
      } catch {
        setError("Couldn’t do that. Try again.");
      }
    });
  }

  return (
    <form
      className={yours.form}
      onSubmit={(event) => {
        event.preventDefault();
        run(() => adminEditPick(secret, place.id, { name, tier }));
      }}
    >
      <p className={styles.added}>Added by {place.who}</p>
      <input
        className={yours.field}
        value={name}
        onChange={(event) => setName(event.target.value)}
        aria-label="Name"
        placeholder="Name"
        autoComplete="off"
        autoCapitalize="words"
        maxLength={200}
      />
      <div className={yours.seg} role="radiogroup" aria-label="Price">
        {TIER_ROTATION.map((each) => (
          <button
            key={each}
            type="button"
            role="radio"
            aria-checked={each === tier}
            className={each === tier ? `${yours.segButton} ${yours.segOn}` : yours.segButton}
            onClick={() => setTier(each)}
          >
            {formatPriceTier(each)}
          </button>
        ))}
      </div>
      <div className={yours.two}>
        <button type="submit" className={yours.save} disabled={pending}>
          Save
        </button>
        <button
          type="button"
          className={yours.remove}
          disabled={pending}
          onClick={() => {
            if (!asking) setAsking(true);
            else run(() => adminRemovePick(secret, place.id));
          }}
        >
          {asking ? "Yes, take it out" : "Take it out"}
        </button>
      </div>
      {error ? (
        <p className={yours.error} role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
