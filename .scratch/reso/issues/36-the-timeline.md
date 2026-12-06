# 36 — One timeline, today in the middle

**What's wrong:** Dinner, Dates, Places and Past split one monthly rhythm across four tabs, so the
same month shows up in several places and nobody knows where to look.

**What to build:** Option B from round three, as prototyped at
https://claude.ai/artifact/QrpyocQVXTcEVWHzdQ2mPC (the source of truth for look and behaviour).
The home screen is one scroll of month cards in calendar order: past at the top, an amber
"Today · Tue 3 Nov" line, then this month's ticket, next month (open for nights), then every
future month for a year. The page opens scrolled so the today line sits about a quarter of the
way down. A "↑ Today" / "↓ Today" chip appears in the top bar when the line is off screen.

Each month has a header: month name, price (£/££/£££ or "Dinner party") and, for the open month
only, "Closes Sun 22 Nov" on the right. No "Opens" dates anywhere.

**Blocked by:** 37, 38, 39, 40, 41 are its cards; build them alongside.

**Status:** done (2026-12-06)

- [ ] The Dinner, Dates, Places, Past, Free and Settings routes redirect to the timeline; the tab bar is gone
- [ ] Card order is calendar order with exactly one today line; the page opens on it
- [ ] Unrated past dinners the viewer went to sit just above the today line as rate cards
- [ ] Full names everywhere, never initials; the viewer's own name is never highlighted
- [ ] No emoji; text under cards is cut to what's needed
