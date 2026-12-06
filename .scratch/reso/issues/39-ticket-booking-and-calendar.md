# 39 — The ticket: going, booking with a time, and adding it to your calendar

**What to build:** The bone ticket for a drawn month (this month, or next month after its Draw).

- Meta line: date, booked time, price, "in N days" within a fortnight. "Tonight" on the day, with
  a "Tonight" tag. "Just drawn" tag on the Close Day. "your pick" or "Lottie's pick".
- Going / Not said / Can't come as lists of full names, "+1" after anyone bringing one.
  Buttons I'm in / Can't make it; once in: "Bring a +1 · Change".
- Not booked: "Not booked yet · I'll book it" opens inline: eight times 6:00–9:30pm (4×2 grid),
  table size stepper defaulting to the headcount, Booked / Cancel. Calls
  markBooked(secret, outingId, { time: "19:30", size }) (already accepts both).
- After Booked, a sheet "Booked. Tell everyone?": Apple Calendar (downloads an .ics from a new
  route), Google Calendar (calendar.google.com render link), Send on WhatsApp (wa.me link), Copy
  message. The ticket keeps a link "Add to calendar or send to the group" to reopen it.
- .ics route: GET /g/[secret]/calendar/[outingId].ics, text/calendar, one VEVENT in Europe/London,
  3 hours long, location = place + area. Only for a Member with a valid identity cookie.

**Status:** done (2026-12-06)

**Known gap:** "Can't make it" from someone with no nights marked shows until reload, then they
return to "Not said". Going is stored as being free on the chosen night, so a lasting "can't"
needs its own stored answer (a schema change). Left for a follow-up.
