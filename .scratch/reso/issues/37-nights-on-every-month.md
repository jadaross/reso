# 37 — Tap your nights on any future month

**What to build:** Every month from next month to a year ahead shows its calendar inline on the
timeline. Tap a day to mark it free, tap again to clear; each tap saves at once. The open month
writes Availability; later months write Advance Availability (lib/cycle/advance.ts), which
already moves into the month's Availability when its Outing opens.

- Dots under each date, one per person free that night (max six). No numbers, no dashed borders.
- The viewer's nights are filled bone with ink text. The best night so far has an amber ring.
- Under the grid: the best night (or the hovered/last tapped one) and who is free, in full names.
- Open month only: "Not in yet: Jack, Scotty and Sophie" (or "Everyone's in").
- The open month's card has an amber border and the heading "Which nights are you free?" until
  the viewer has tapped a night.
- No Every Fri / Sat / Sun buttons. Days already past are dimmed and inert.
- The month after next carries the Month Vote inline: £, ££, £££, Party, and "2 of 6 voted".

**Status:** done (2026-12-06)
