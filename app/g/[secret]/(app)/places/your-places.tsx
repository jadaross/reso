"use client";

import { useCallback, useState, useTransition } from "react";

import { shortDate } from "@/lib/cycle/announcement";
import { formatPriceTier, TIER_ROTATION } from "@/lib/cycle/tier";
import type { PriceTier } from "@/lib/db/schema";

import { Sheet } from "../timeline/sheet";
import { editPick, removePick } from "./pick-actions";
import styles from "./places.module.css";

export type YourPlace = {
  id: string;
  name: string;
  tier: PriceTier;
  area: string | null;
  link: string;
  /** Set once it has come out of a draw: the night, and the group's stars. */
  been: { day: string | null; average: number | null } | null;
};

type Filter = "all" | PriceTier | "been";

/**
 * The list and its chips: All, £, ££, £££ and Been. A price chip shows the
 * places still in that draw; Been shows the ones already drawn, which can't be
 * changed or removed. Edit opens a sheet with name, link, price and Remove.
 */
export function YourPlaces({ secret, places }: { secret: string; places: YourPlace[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<YourPlace | null>(null);
  const close = useCallback(() => setEditing(null), []);

  const shown = places.filter((place) =>
    filter === "all" ? true : filter === "been" ? place.been : !place.been && place.tier === filter,
  );

  const chips: { key: Filter; label: string }[] = [
    { key: "all", label: `All ${places.length}` },
    ...TIER_ROTATION.map((tier) => ({ key: tier, label: formatPriceTier(tier) })),
    { key: "been", label: "Been" },
  ];

  return (
    <>
      <div className={styles.chips} role="group" aria-label="Show">
        {chips.map((chip) => (
          <button
            key={chip.key}
            type="button"
            className={chip.key === filter ? `${styles.chip} ${styles.chipOn}` : styles.chip}
            aria-pressed={chip.key === filter}
            onClick={() => setFilter(chip.key)}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {shown.length > 0 ? (
        <ul className={styles.list}>
          {shown.map((place) =>
            place.been ? (
              <li key={place.id} className={`${styles.row} ${styles.been}`}>
                <div className={styles.name}>
                  <b>{place.name}</b>
                  <small>
                    {place.been.day ? `${shortDate(place.been.day)} · ` : null}
                    {formatPriceTier(place.tier)}
                  </small>
                </div>
                {place.been.average !== null ? (
                  <span className={styles.stars}>★ {place.been.average.toFixed(1)}</span>
                ) : null}
              </li>
            ) : (
              <li key={place.id} className={styles.row}>
                <div className={styles.name}>
                  <b>{place.name}</b>
                  {place.area ? <small>{place.area}</small> : null}
                </div>
                <span className={styles.tier}>{formatPriceTier(place.tier)}</span>
                <button
                  type="button"
                  className={styles.edit}
                  aria-label={`Edit ${place.name}`}
                  aria-haspopup="dialog"
                  onClick={() => setEditing(place)}
                >
                  Edit
                </button>
              </li>
            ),
          )}
        </ul>
      ) : (
        <p className={styles.none}>Nothing here yet</p>
      )}

      <Sheet open={editing !== null} onClose={close} title={editing?.name}>
        {editing ? <EditPlace key={editing.id} secret={secret} place={editing} onDone={close} /> : null}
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
  place: YourPlace;
  onDone: () => void;
}) {
  const [name, setName] = useState(place.name);
  const [link, setLink] = useState(place.link);
  const [tier, setTier] = useState(place.tier);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await editPick(secret, place.id, { name, link, tier });
        if (result.ok) onDone();
        else setError(result.error);
      } catch {
        setError("Couldn’t save it. Try again.");
      }
    });
  }

  function remove() {
    if (!asking) {
      setAsking(true);
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const result = await removePick(secret, [place.id]);
        if (result.ok) onDone();
        else setError(result.error);
      } catch {
        setError("Couldn’t remove it. Try again.");
      }
    });
  }

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <input
        className={styles.field}
        value={name}
        onChange={(event) => setName(event.target.value)}
        aria-label="Name"
        placeholder="Name"
        autoComplete="off"
        autoCapitalize="words"
        maxLength={200}
      />
      <input
        className={styles.field}
        value={link}
        onChange={(event) => setLink(event.target.value)}
        aria-label="Google Maps link"
        placeholder="Google Maps link"
        autoComplete="off"
        inputMode="url"
        maxLength={2000}
      />
      <div className={styles.seg} role="radiogroup" aria-label="Price">
        {TIER_ROTATION.map((each) => (
          <button
            key={each}
            type="button"
            role="radio"
            aria-checked={each === tier}
            className={each === tier ? `${styles.segButton} ${styles.segOn}` : styles.segButton}
            onClick={() => setTier(each)}
          >
            {formatPriceTier(each)}
          </button>
        ))}
      </div>
      <div className={styles.two}>
        <button type="submit" className={styles.save} disabled={pending}>
          Save
        </button>
        <button type="button" className={styles.remove} disabled={pending} onClick={remove}>
          {asking ? "Yes, remove it" : "Remove"}
        </button>
      </div>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
