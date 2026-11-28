/**
 * SHARKS FC — MAIN PAGE LOGIC
 * Populates optional announcement, next fixture, live countdown, and quick links.
 */
(function () {
  const cfg = window.SHARKS_CONFIG || {};

  // ---------------------------------------------------------
  // 1. OPTIONAL ANNOUNCEMENT BANNER
  // ---------------------------------------------------------
  function initAnnouncement() {
    const ann = cfg.announcement;
    const banner = document.getElementById("announcementBanner");
    if (!banner || !ann || !ann.enabled || !ann.message || !ann.message.trim()) {
      return;
    }

    const badgeEl = document.getElementById("announcementBadge");
    const titleEl = document.getElementById("announcementTitle");
    const msgEl = document.getElementById("announcementMessage");
    const linkEl = document.getElementById("announcementLink");
    const dismissBtn = document.getElementById("announcementDismiss");

    if (badgeEl) {
      badgeEl.textContent = ann.badge || "ANNOUNCEMENT";
      badgeEl.hidden = !ann.badge;
    }
    if (titleEl) {
      titleEl.textContent = ann.title || "";
      titleEl.hidden = !ann.title;
    }
    if (msgEl) {
      msgEl.textContent = ann.message;
    }
    if (linkEl && ann.linkText && ann.linkUrl) {
      linkEl.textContent = ann.linkText;
      linkEl.href = ann.linkUrl;
      linkEl.hidden = false;
    }

    banner.hidden = false;

    if (dismissBtn) {
      dismissBtn.addEventListener("click", () => {
        banner.hidden = true;
      });
    }
  }

  // ---------------------------------------------------------
  // 2. NEXT FIXTURE DETAILS + LIVE COUNTDOWN
  // ---------------------------------------------------------
  function initFixture() {
    const fx = cfg.nextFixture;
    if (!fx) return;

    const recordEl = document.getElementById("teamRecordBadge");
    if (recordEl) {
      if (cfg.teamRecord && cfg.teamRecord.trim()) {
        recordEl.textContent = cfg.teamRecord.trim();
        recordEl.hidden = false;
      } else {
        recordEl.hidden = true;
      }
    }

    const leagueEl = document.getElementById("leagueLabel");
    const oppEl = document.getElementById("opponentName");
    const kickoffTimeEl = document.getElementById("fixtureKickoffTime");
    const dateEl = document.getElementById("fixtureDateText");
    const venueEl = document.getElementById("fixtureVenueName");
    const mapsEl = document.getElementById("fixtureMapsLink");
    const notesEl = document.getElementById("fixtureNotes");
    const prevEl = document.getElementById("fixturePrevMeeting");
    const previewEl = document.getElementById("fixtureMatchPreview");

    const kickoff = new Date(fx.dateTime);

    if (leagueEl) leagueEl.textContent = fx.leagueLabel || "Ottawa Footy Sevens";
    if (oppEl) oppEl.textContent = fx.opponent || "TBD";

    if (!isNaN(kickoff.getTime())) {
      const dateStr = kickoff.toLocaleDateString("en-CA", {
        weekday: "long",
        month: "short",
        day: "numeric",
        year: "numeric"
      });
      const timeStr = kickoff
        .toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true
        });
      if (kickoffTimeEl) kickoffTimeEl.textContent = timeStr;
      if (dateEl) dateEl.textContent = dateStr;
    }

    if (venueEl) venueEl.textContent = fx.venueName || "TBD";
    if (mapsEl) {
      if (fx.mapsUrl) {
        mapsEl.href = fx.mapsUrl;
        mapsEl.hidden = false;
      } else {
        mapsEl.hidden = true;
      }
    }
    if (notesEl) {
      notesEl.textContent = fx.notes || "";
      notesEl.hidden = !fx.notes;
    }
    if (prevEl) {
      prevEl.textContent = fx.previousMeeting || "";
      prevEl.hidden = !fx.previousMeeting;
    }
    if (previewEl) {
      previewEl.textContent = fx.matchPreview || "";
      previewEl.hidden = !fx.matchPreview || !fx.matchPreview.trim();
    }

    // Countdown updater
    const statusEl = document.getElementById("countdownStatus");
    const dEl = document.getElementById("cdDays");
    const hEl = document.getElementById("cdHours");
    const mEl = document.getElementById("cdMins");
    const sEl = document.getElementById("cdSecs");

    function pad(n) {
      return String(Math.max(0, Math.floor(n))).padStart(2, "0");
    }

    function updateCountdown() {
      if (isNaN(kickoff.getTime())) return;
      const now = Date.now();
      const diffMs = kickoff.getTime() - now;

      if (diffMs > 0) {
        const totalSec = Math.floor(diffMs / 1000);
        const days = Math.floor(totalSec / 86400);
        const hours = Math.floor((totalSec % 86400) / 3600);
        const mins = Math.floor((totalSec % 3600) / 60);
        const secs = totalSec % 60;

        if (dEl) dEl.textContent = pad(days);
        if (hEl) hEl.textContent = pad(hours);
        if (mEl) mEl.textContent = pad(mins);
        if (sEl) sEl.textContent = pad(secs);

        if (statusEl) {
          if (diffMs <= 2 * 60 * 60 * 1000) {
            statusEl.textContent = "🔥 Matchday — Kickoff Soon!";
            statusEl.classList.add("matchday");
          } else {
            statusEl.textContent = "Countdown to Kickoff";
            statusEl.classList.remove("matchday");
          }
        }
      } else {
        if (dEl) dEl.textContent = "00";
        if (hEl) hEl.textContent = "00";
        if (mEl) mEl.textContent = "00";
        if (sEl) sEl.textContent = "00";

        // Within 75 minutes after kickoff = live match
        if (statusEl) {
          if (Math.abs(diffMs) <= 75 * 60 * 1000) {
            statusEl.textContent = "⚽ Match In Progress — Go Sharks!";
            statusEl.classList.add("matchday");
          } else {
            statusEl.textContent = "Full Time — Update config.js for Next Match";
            statusEl.classList.remove("matchday");
          }
        }
      }
    }

    updateCountdown();
    setInterval(updateCountdown, 1000);
  }

  // ---------------------------------------------------------
  // 3. QUICK LINKS
  // ---------------------------------------------------------
  function initQuickLinks() {
    const wrap = document.getElementById("quickLinks");
    if (!wrap || !Array.isArray(cfg.quickLinks)) return;

    wrap.innerHTML = "";
    cfg.quickLinks.forEach((item) => {
      const a = document.createElement("a");
      a.className = "quick-link-pill";
      a.href = item.url;
      a.target = "_top";
      a.rel = "noopener noreferrer";
      a.textContent = item.label;
      wrap.appendChild(a);
    });
  }

  function init() {
    initAnnouncement();
    initFixture();
    initQuickLinks();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
