# 38 — "3 in the draw" and adding a place from anywhere

**What to build:** Replaces the Places tab.

- Under the open month: a line "**3** in the draw · Add a place" (count of Picks in that month's
  tier). Amber border when it is 0. In a Dinner party month the line reads "Dinner party · no draw this month"
  instead (hosting is sorted in the group chat; there is no host field).
- Tapping it opens a bottom sheet: the three tier counts with the month's highlighted, "Yours"
  (the viewer's own Picks, each with Remove), then the quick add.
- Quick add: one field ("Name, or paste a Google Maps link") and three amber buttons £ / ££ / £££.
  Tapping a price adds the Pick; there is no separate save. A pasted Maps link is parsed with
  lib/maps (keep the raw link on the Pick, as today). Toast: "Brat is in the £££ draw".
- A floating "+ Add a place" button, bottom right, opens the same quick add in a sheet. It
  shrinks to a round "+" while the timeline scrolls and grows back about 0.7s after scrolling stops.

**Status:** done (2026-12-06)
