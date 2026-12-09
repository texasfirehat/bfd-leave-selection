/* Where the site keeps its data.
   Demo mode (config.js backend: "local") saves everything in this browser's localStorage,
   so nothing is shared between people or devices. The Google Sheet backend will implement
   the same functions so the rest of the site does not change. */
(function () {
  "use strict";
  const R = window.BFDRules;
  const KEY = "bfd-leave-demo-v1";
  const blank = () => ({
    settings: { year: (window.BFD_CONFIG && window.BFD_CONFIG.defaultYear) || 2027, locked: false, published: false, lastRun: "" },
    members: {}, submissions: {}, results: null,
  });
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || blank(); } catch { return blank(); } };
  const save = (db) => localStorage.setItem(KEY, JSON.stringify(db));
  const wait = (v) => Promise.resolve(v);

  const LocalStore = {
    mode: "local",
    async info() { const db = load(); return { ...db.settings, rosterCount: Object.keys(db.members).length }; },
    async lookup(badge) {
      const m = load().members[badge];
      return wait(m ? `${m.first} ${m.last}`.trim() : null);
    },
    async loadMember(badge) {
      const db = load(), m = db.members[badge];
      if (!m) return null;
      return { member: m, year: db.settings.year, locked: db.settings.locked, submission: db.submissions[badge] || null };
    },
    async submit(badge, sv, pto) {
      const db = load(), m = db.members[badge];
      if (!m) return { ok: false, errors: ["Unknown badge number."] };
      if (db.settings.locked) return { ok: false, errors: ["Selections are closed."] };
      const errors = R.checkSubmission(m, sv, pto, db.settings.year);
      if (errors.length) return { ok: false, errors };
      const submittedAt = new Date().toISOString();
      db.submissions[badge] = { sv: sv.map((b) => [...b].sort()), pto: [...pto].sort((a, b) => a.date.localeCompare(b.date)), submittedAt };
      save(db);
      return { ok: true, submittedAt };
    },
    async results(badge) {
      const db = load(), m = db.members[badge];
      if (!db.settings.published || !db.results) return { published: false };
      if (!m) return null;
      const r = db.results;
      const review = r.svReview.find((x) => x.badge === badge);
      return {
        published: true, member: m, submitted: !!db.submissions[badge],
        awards: r.awards.filter((a) => a.badge === badge).sort((a, b) => a.date.localeCompare(b.date)),
        denied: r.ptoDenied.filter((a) => a.badge === badge),
        svReview: review ? review.reason : null,
      };
    },

    // ---- admin ----
    async adminState() { return load(); },
    async setRoster(members) {
      const db = load();
      db.members = Object.fromEntries(members.map((m) => [m.badge, m]));
      save(db);
    },
    async setSetting(k, v) { const db = load(); db.settings[k] = v; save(db); },
    async addSubmissions(map) {
      const db = load();
      Object.assign(db.submissions, map);
      save(db);
    },
    async saveResults(res) {
      const db = load();
      db.results = res; db.settings.locked = true; db.settings.lastRun = new Date().toISOString();
      save(db);
    },
    async clearSelections() {
      const db = load();
      db.submissions = {}; db.results = null; db.settings.published = false; db.settings.lastRun = "";
      save(db);
    },
    async resetAll() { localStorage.removeItem(KEY); },
  };

  window.BFDStore = LocalStore;
})();
