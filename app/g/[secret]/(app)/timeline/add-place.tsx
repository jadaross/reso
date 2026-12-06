"use client";

/**
 * PLACEHOLDER — owned by the "month cards" build (ticket 38). Rendered once by
 * the timeline page. Contract: signature must not change.
 *
 * The floating "+ Add a place" button, bottom right, that shrinks to a round "+"
 * while the window scrolls, and the quick-add sheet it opens.
 */
export function AddPlaceButton(props: { secret: string }) {
  return <div data-placeholder="add-place" data-secret={props.secret} />;
}
