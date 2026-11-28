/**
 * SHARKS FC — PAGE CONFIGURATION
 * Edit this file to update the Next Fixture or toggle an Announcement.
 * No HTML or CSS edits needed!
 */
window.SHARKS_CONFIG = {
  // -------------------------------------------------------
  // OPTIONAL ANNOUNCEMENT BANNER
  // Set `enabled: true` and add a `message` whenever you want
  // to show a notice at the top of the page.
  // Leave `enabled: false` to keep it completely hidden.
  // -------------------------------------------------------
  announcement: {
    enabled: false,
    badge: "CAPTAIN'S NOTE",
    title: "",
    message: "",
    // Optional button inside the announcement (leave blank to omit)
    linkText: "",
    linkUrl: ""
  },

  // -------------------------------------------------------
  // TEAM RECORD (W-D-L)
  // Updated automatically every Monday morning
  // -------------------------------------------------------
  teamRecord: "0-0-0",

  // -------------------------------------------------------
  // NEXT FIXTURE & COUNTDOWN
  // Use ISO-8601 format with Ottawa timezone offset:
  //   EST (winter): -05:00  |  EDT (summer): -04:00
  // -------------------------------------------------------
  nextFixture: {
    opponent: "Average Joes",
    dateTime: "2026-11-29T19:00:00-05:00",
    leagueLabel: "Sunday Winter Mens @ uOttawa • Division 5",
    venueName: "RA Centre Turf (Field 1)",
    venueAddress: "2451 Riverside Dr, Ottawa, ON",
    mapsUrl: "https://www.google.com/maps/search/?api=1&query=RA+Centre+2451+Riverside+Dr+Ottawa+ON",
    notes: "Arrive 15 min early • Indoor dome turf",
    previousMeeting: "Last meeting: Sharks FC 6–3 Average Joes",
    // Optional 1-2 sentence motivational match preview (updated every Monday)
    matchPreview: "Season opener in Division 5 with both sides starting level at 0-0-0 (0 GF, 0 GA). Sharks FC took the last meeting 6–3 in November — bring that same energy under the RA Centre dome and start Winter 2026 with three points!"
  },

  // -------------------------------------------------------
  // QUICK LINKS (opens in the parent Footy Sevens window)
  // -------------------------------------------------------
  quickLinks: [
    {
      label: "Availability",
      url: "https://www.ottawafootysevens.com/team_availability.seam?teamId=30189"
    },
    {
      label: "Schedule",
      url: "https://www.ottawafootysevens.com/team_fixtures.seam?teamId=30189"
    },
    {
      label: "Division 5 Table",
      url: "https://www.ottawafootysevens.com/team_leagueTable.seam?teamId=30189"
    }
  ]
};
