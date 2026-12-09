(() => {
  "use strict";
  const R = window.BFDRules, Store = window.BFDStore, CFG = window.BFD_CONFIG;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ORD = ["1st", "2nd", "3rd"];
  const { fmt, fmtShort, battOn, shiftIdx, nextShift, prevShift, addDays, isDay1, mod } = R;
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const main = $("#main");
  let renderToken = 0;

  const alertBox = (kind, html) => `<div class="alert alert-${kind}">${html}</div>`;
  const yearOf = (iso) => Number(iso.slice(0, 4));

  // ======================================================================
  // Shared pieces
  // ======================================================================
  function badgeCard() {
    return `<div id="badge-step" class="card">
      <label for="badge" class="label">Badge number</label>
      <input id="badge" class="input input-badge" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="0000">
      <div id="badge-suggest" class="suggest" aria-live="polite"></div>
    </div><div id="flow"></div>`;
  }
  function bindBadge(onConfirm) {
    const input = $("#badge"), out = $("#badge-suggest");
    input.focus();
    input.addEventListener("input", async () => {
      input.value = input.value.replace(/\D/g, "").slice(0, 4);
      out.innerHTML = "";
      if (input.value.length < 4) return;
      const b = input.value;
      const name = await Store.lookup(b);
      if (input.value !== b) return;
      if (!name) { out.innerHTML = `<div class="msg error">No member found with badge ${b}. Check the number and try again.</div>`; return; }
      out.innerHTML = `<div class="muted">Is this you? Click your name to continue.</div>
        <button class="name-btn" type="button">${esc(name)}</button>`;
      $("button", out).onclick = () => { $("#badge-step").hidden = true; onConfirm(b); };
    });
  }
  function profileCard(m) {
    return `<section class="card"><div class="profile">
      <div class="profile-name">${esc(m.first)} ${esc(m.last)}</div>
      <div><span>Battalion</span><b>${esc(m.battalion)}-Battalion</b></div>
      <div><span>Badge number</span><b>${esc(m.badge)}</b></div>
      <div><span>Rank</span><b>${esc(m.rank)}</b></div>
      <div><span>Date of hire</span><b>${fmtShort(m.hire_date)}</b></div>
      <div><span>Date of rank</span><b>${fmtShort(m.rank_date)}</b></div>
      <div><span>&nbsp;</span><a href="#/" data-restart>Not you? Start over</a></div>
    </div></section>`;
  }
  document.addEventListener("click", (e) => { if (e.target.matches("[data-restart]")) { e.preventDefault(); route(true); } });

  // ---- Month calendar ----
  function calendarHtml(S, selected, others, legendOther) {
    const [y, mo] = S.calMonth.split("-").map(Number);
    const first = `${S.calMonth}-01`;
    const startDow = new Date(R.dayNum(first) * 864e5).getUTCDay();
    const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const name = new Date(Date.UTC(y, mo - 1, 1)).toLocaleString("en-US", { month: "long", timeZone: "UTC" });
    let cells = DOW.map((d) => `<div class="cal-dow">${d.slice(0, 2)}</div>`).join("") + "<div></div>".repeat(startDow);
    for (let d = 1; d <= days; d++) {
      const iso = `${S.calMonth}-${String(d).padStart(2, "0")}`;
      const b = battOn(iso);
      const cls = ["cal-day", b === S.m.battalion ? "mine" : "", selected.includes(iso) ? "sel" : others.includes(iso) ? "other" : ""].join(" ");
      cells += `<button type="button" class="${cls}" data-day="${iso}" title="${fmt(iso)} · ${b}-Battalion">${d}<small>${b}</small></button>`;
    }
    return `<div class="cal">
      <div class="cal-head"><button type="button" data-cal="-1" ${mo === 1 ? "disabled" : ""} aria-label="Previous month">‹</button>
        <button type="button" class="cal-month" data-wheel aria-haspopup="listbox" aria-expanded="false" title="Choose a month">${name} ${y} <span class="caret">▾</span></button>
        <button type="button" data-cal="1" ${mo === 12 ? "disabled" : ""} aria-label="Next month">›</button></div>
      ${monthWheel(y, mo, selected)}
      <div class="cal-grid">${cells}</div>
      <div class="cal-legend"><span><i style="background:#fff;border:1px solid var(--brand-blue)"></i>Your shift (${S.m.battalion})</span>
        <span><i style="background:var(--brand-red)"></i>Selected</span>
        ${legendOther ? `<span><i style="background:#fdf3cf;border:1px solid var(--brand-yellow)"></i>${legendOther}</span>` : ""}</div>
    </div>`;
  }
  // ---- Month picker: a scroll wheel that opens when the month name is clicked ----
  const WHEEL_ROW = 40;
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function monthWheel(y, mo, selected) {
    const items = MONTHS.map((name, i) => {
      const key = `${y}-${String(i + 1).padStart(2, "0")}`;
      const n = selected.filter((d) => d.startsWith(key)).length;
      return `<div class="wheel-item${i + 1 === mo ? " on" : ""}" role="option" aria-selected="${i + 1 === mo}" data-month="${key}">${name}${n ? ` <span class="wheel-count">${n}</span>` : ""}</div>`;
    }).join("");
    return `<div class="wheel-pop" hidden><div class="wheel-band"></div>
      <div class="wheel" role="listbox" tabindex="0" aria-label="Month">
        <div class="wheel-pad"></div>${items}<div class="wheel-pad"></div></div>
      <div class="wheel-hint">Scroll, then click a month</div></div>`;
  }
  function bindWheel(S, root) {
    const btn = $("[data-wheel]", root), pop = $(".wheel-pop", root);
    if (!btn || !pop) return;
    const wheel = $(".wheel", pop), items = $$(".wheel-item", pop);
    const centered = () => Math.max(0, Math.min(items.length - 1, Math.round(wheel.scrollTop / WHEEL_ROW)));
    const highlight = () => { const c = centered(); items.forEach((el, i) => el.classList.toggle("on", i === c)); };
    const close = () => { pop.hidden = true; btn.setAttribute("aria-expanded", "false"); document.removeEventListener("mousedown", outside); };
    const outside = (e) => { if (!pop.contains(e.target) && e.target !== btn && !btn.contains(e.target)) close(); };
    const choose = (key) => { close(); if (key !== S.calMonth) { S.calMonth = key; render(S); } };
    btn.onclick = () => {
      if (!pop.hidden) return close();
      pop.hidden = false; btn.setAttribute("aria-expanded", "true");
      const cur = items.findIndex((el) => el.dataset.month === S.calMonth);
      wheel.scrollTop = Math.max(cur, 0) * WHEEL_ROW;
      highlight(); wheel.focus({ preventScroll: true });
      setTimeout(() => document.addEventListener("mousedown", outside), 0);
    };
    wheel.addEventListener("scroll", highlight, { passive: true });
    items.forEach((el, i) => el.onclick = () => {
      // Clicking a month off-center rolls it to the middle first, then picks it.
      if (i !== centered()) { wheel.scrollTo({ top: i * WHEEL_ROW, behavior: "smooth" }); setTimeout(() => choose(el.dataset.month), 220); }
      else choose(el.dataset.month);
    });
    wheel.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        wheel.scrollTo({ top: (centered() + (e.key === "ArrowDown" ? 1 : -1)) * WHEEL_ROW, behavior: "smooth" });
      } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(items[centered()].dataset.month); }
      else if (e.key === "Escape") { close(); btn.focus(); }
    });
  }
  function bindCalendar(S, root, onDay) {
    bindWheel(S, root);
    $$("[data-cal]", root).forEach((btn) => btn.onclick = () => {
      const [y, m] = S.calMonth.split("-").map(Number);
      S.calMonth = `${y}-${String(m + Number(btn.dataset.cal)).padStart(2, "0")}`;
      render(S);
    });
    $$("[data-day]", root).forEach((btn) => btn.onclick = () => onDay(btn.dataset.day));
  }

  // ======================================================================
  // Selection flow
  // ======================================================================
  const STEPS = 5;
  const progress = (step) => `<div class="progress">${Array.from({ length: STEPS }, (_, i) =>
    `<span class="${i < step ? "done" : i === step ? "now" : ""}"></span>`).join("")}</div>`;
  function msgHtml(S) {
    const m = S.msg; S.msg = null;
    return m ? `<div class="msg ${m.kind}" role="${m.kind === "error" ? "alert" : "status"}">${esc(m.text)}</div>` : `<div class="msg"></div>`;
  }
  function fail(S, text) { S.msg = { kind: "error", text }; render(S); }
  // A consecutive block lo..hi can still become valid if it fits in the 4 shifts starting at the day 1 at or before lo.
  const completable = (lo, hi) => hi - (lo - mod(lo, 2)) <= 3;
  const tourStart = (iso) => (isDay1(iso) ? iso : addDays(iso, -1));
  function exampleTour(S) {
    let d = `${S.year}-01-01`;
    while (!(battOn(d) === S.m.battalion && isDay1(d))) d = addDays(d, 1);
    return [d, nextShift(d), nextShift(nextShift(d)), nextShift(nextShift(nextShift(d)))];
  }

  function svStep(S, i) {
    const cur = S.sv[i], others = S.sv.filter((_, j) => j !== i).flat();
    const status = ["No shifts selected yet.",
      "1 shift selected. Add at least one more consecutive shift.",
      "2 shifts selected. You can continue, or add 2 more for a 4-shift vacation.",
      "3 shifts selected. SV must be 2 or 4 shifts: add one more or remove one.",
      "4 shifts selected."][cur.length];
    const sugg = [];
    if (cur.length && cur.length < 4) {
      const lo = shiftIdx(cur[0]), hi = shiftIdx(cur[cur.length - 1]);
      const before = prevShift(cur[0]), after = nextShift(cur[cur.length - 1]);
      if (yearOf(before) === S.year && completable(lo - 1, hi)) sugg.push(before);
      if (yearOf(after) === S.year && completable(lo, hi + 1)) sugg.push(after);
    }
    return `<section class="card" id="step">${progress(i)}
      <div class="step-head"><span class="step-tag">Step ${i + 1} of ${STEPS}</span><h2>Seniority vacation · ${ORD[i]} choice</h2></div>
      <p>Choose <b>2 or 4 consecutive ${S.m.battalion}-Battalion shifts</b> in ${S.year}. Because shifts are 48 hours on and 96 off,
        SV must <b>start on day 1 of a tour</b>: 2 shifts are days 1 and 2, and 4 shifts are days 1, 2, 7 and 8 — for example ${exampleTour(S).map(fmt).join(", ")}.</p>
      <div class="row"><input type="date" id="date" class="input" min="${S.year}-01-01" max="${S.year}-12-31">
        <button type="button" id="add" class="btn btn-primary">Add date</button></div>
      ${msgHtml(S)}
      <div class="chips">
        ${cur.map((d, k) => `<span class="chip">${fmt(d)}${k === 0 || k === cur.length - 1 ? `<button type="button" data-rm="${d}" aria-label="Remove ${fmt(d)}">×</button>` : ""}</span>`).join("")}
        ${sugg.map((d) => `<button type="button" class="chip-add" data-add="${d}">+ ${fmt(d)}</button>`).join("")}
      </div>
      <div class="muted">${status}</div>
      ${calendarHtml(S, cur, others, others.length ? "In another SV choice" : "")}
      <div class="actions"><button type="button" class="btn" id="back" ${i === 0 ? "hidden" : ""}>‹ Back</button>
        <button type="button" class="btn btn-red btn-lg" id="next" ${cur.length === 2 || cur.length === 4 ? "" : "disabled"}>Save ${ORD[i]} choice ›</button></div>
    </section>`;
  }
  function addSv(S, i, iso) {
    const cur = S.sv[i];
    const err = R.checkDay(iso, S.m.battalion, S.year);
    if (err) return fail(S, err);
    if (cur.includes(iso)) return fail(S, `${fmt(iso)} is already in this choice.`);
    if (cur.length >= 4) return fail(S, "Seniority vacation is at most 4 shifts.");
    if (cur.length) {
      const idx = shiftIdx(iso), lo = shiftIdx(cur[0]), hi = shiftIdx(cur[cur.length - 1]);
      if (idx !== lo - 1 && idx !== hi + 1) {
        const opts = [prevShift(cur[0]), nextShift(cur[cur.length - 1])].filter((d) => yearOf(d) === S.year);
        return fail(S, `${fmt(iso)} is not consecutive with your other dates. SV shifts must be back to back` +
          (opts.length ? `: the next date in this vacation would be ${opts.map(fmt).join(" or ")}.` : "."));
      }
      if (!completable(Math.min(idx, lo), Math.max(idx, hi))) {
        return fail(S, `Seniority vacation must start on day 1 of a tour and be 2 or 4 shifts, so ${fmt(iso)} can't be added. ` +
          `This vacation starts ${fmt(tourStart(idx < lo ? iso : cur[0]))}.`);
      }
    }
    cur.push(iso); cur.sort();
    S.calMonth = iso.slice(0, 7);
    S.msg = { kind: "ok", text: `Added ${fmt(iso)}.` };
    render(S);
  }
  function bindSv(S, i, root) {
    const go = () => addSv(S, i, $("#date", root).value);
    $("#add", root).onclick = go;
    $("#date", root).addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    $$("[data-add]", root).forEach((b) => b.onclick = () => addSv(S, i, b.dataset.add));
    $$("[data-rm]", root).forEach((b) => b.onclick = () => { S.sv[i] = S.sv[i].filter((d) => d !== b.dataset.rm); render(S); });
    bindCalendar(S, root, (iso) => {
      const cur = S.sv[i];
      if (cur.includes(iso) && (iso === cur[0] || iso === cur[cur.length - 1])) { S.sv[i] = cur.filter((d) => d !== iso); render(S); }
      else addSv(S, i, iso);
    });
    $("#back", root).onclick = () => goStep(S, i - 1);
    $("#next", root).onclick = () => {
      const cur = S.sv[i];
      if (!isDay1(cur[0])) {
        return fail(S, `Seniority vacation must start on day 1 of a tour. ${fmt(cur[0])} is day 2; add ${fmt(prevShift(cur[0]))}` +
          (cur.length === 2 ? ` and ${fmt(nextShift(cur[1]))} to make it 4 shifts, or start over on a day 1.` : " instead."));
      }
      const dup = S.sv.findIndex((c, j) => j !== i && c.join() === cur.join());
      if (dup >= 0) return fail(S, `This is the same as your ${ORD[dup]} choice. Each choice must be different.`);
      goStep(S, S.returnToReview ? 4 : i + 1);
    };
  }

  function ptoStep(S) {
    const pending = S.pending;
    return `<section class="card" id="step">${progress(3)}
      <div class="step-head"><span class="step-tag">Step 4 of ${STEPS}</span><h2>Single PTO days</h2></div>
      <p>Add any single ${S.m.battalion}-Battalion shifts you want off in ${S.year}. Enter a date; once it is accepted, choose
        <b>V</b> or <b>H</b>. Single PTO is awarded after all seniority vacation, in rank order. This step is optional.</p>
      <div class="row"><input type="date" id="date" class="input" min="${S.year}-01-01" max="${S.year}-12-31" value="${pending || ""}">
        <button type="button" id="check" class="btn btn-primary">Check date</button></div>
      ${msgHtml(S)}
      ${pending ? `<div class="vh"><b>${fmt(pending)} works for ${S.m.battalion}-Battalion. Choose leave type:</b>
          <button type="button" class="btn btn-primary" data-code="V">V</button>
          <button type="button" class="btn btn-primary" data-code="H">H</button>
          <button type="button" class="btn-link" id="cancel">Cancel</button></div>` : ""}
      <h3>Your PTO days (${S.pto.length})</h3>
      <div class="chips">${S.pto.length ? S.pto.map((p) =>
        `<span class="chip">${fmt(p.date)} <span class="chip-code">${p.code}</span><button type="button" data-rm="${p.date}" aria-label="Remove ${fmt(p.date)}">×</button></span>`).join("")
        : `<span class="muted">None added.</span>`}</div>
      ${calendarHtml(S, S.pto.map((p) => p.date).concat(pending ? [pending] : []), S.sv.flat(), "In an SV choice")}
      <div class="actions"><button type="button" class="btn" id="back">‹ Back</button>
        <button type="button" class="btn btn-red btn-lg" id="next">Review and submit ›</button></div>
    </section>`;
  }
  function checkPto(S, iso) {
    S.pending = null;
    const err = R.checkDay(iso, S.m.battalion, S.year);
    if (err) return fail(S, err);
    if (S.pto.some((p) => p.date === iso)) return fail(S, `${fmt(iso)} is already on your PTO list.`);
    S.pending = iso;
    S.calMonth = iso.slice(0, 7);
    if (S.sv.flat().includes(iso)) S.msg = { kind: "ok", text: `Note: ${fmt(iso)} is also in one of your SV choices. If that SV choice is awarded, this PTO day will be denied.` };
    render(S);
  }
  function bindPto(S, root) {
    const go = () => checkPto(S, $("#date", root).value);
    $("#check", root).onclick = go;
    $("#date", root).addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    $$("[data-code]", root).forEach((b) => b.onclick = () => {
      S.pto.push({ date: S.pending, code: b.dataset.code });
      S.pto.sort((a, c) => a.date.localeCompare(c.date));
      S.msg = { kind: "ok", text: `Added ${fmt(S.pending)} as ${b.dataset.code}.` };
      S.pending = null; render(S);
    });
    const c = $("#cancel", root); if (c) c.onclick = () => { S.pending = null; render(S); };
    $$("[data-rm]", root).forEach((b) => b.onclick = () => { S.pto = S.pto.filter((p) => p.date !== b.dataset.rm); render(S); });
    bindCalendar(S, root, (iso) => checkPto(S, iso));
    $("#back", root).onclick = () => goStep(S, 2);
    $("#next", root).onclick = () => goStep(S, 4);
  }

  function summaryHtml(S, editable) {
    const edit = (n) => (editable ? `<button type="button" class="btn-link" data-edit="${n}">Edit</button>` : "");
    return `<h3>Seniority vacation</h3><ul class="list">
      ${S.sv.map((c, i) => `<li><span><span class="rank">${ORD[i]}</span>${c.map(fmt).join(" · ")} <span class="muted">(${c.length} shifts)</span></span>${edit(i)}</li>`).join("")}</ul>
      <h3>Single PTO days ${edit(3)}</h3>
      ${S.pto.length ? `<ul class="list">${S.pto.map((p) => `<li><span>${fmt(p.date)}</span><span class="pill pill-code">${p.code}</span></li>`).join("")}</ul>` : `<p class="muted">None.</p>`}`;
  }
  function reviewStep(S) {
    return `<section class="card" id="step">${progress(4)}
      <div class="step-head"><span class="step-tag">Step 5 of ${STEPS}</span><h2>Review and submit</h2></div>
      ${S.banner ? alertBox("ok", esc(S.banner)) : ""}
      ${summaryHtml(S, true)}
      ${S.errors ? `<ul class="errors">${S.errors.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}
      <div class="actions"><button type="button" class="btn" id="back">‹ Back</button>
        <button type="button" class="btn btn-red btn-lg" id="submit">Submit my selections</button></div>
    </section>`;
  }
  function bindReview(S, root) {
    $$("[data-edit]", root).forEach((b) => b.onclick = () => { S.returnToReview = Number(b.dataset.edit) < 3; goStep(S, Number(b.dataset.edit)); });
    $("#back", root).onclick = () => goStep(S, 3);
    $("#submit", root).onclick = async (e) => {
      e.target.disabled = true;
      const r = await Store.submit(S.m.badge, S.sv, S.pto);
      if (r.ok) { S.errors = null; S.submittedAt = r.submittedAt; goStep(S, 5); }
      else { S.errors = r.errors; render(S); }
    };
  }
  const when = (iso) => { const t = new Date(iso); return `${t.toLocaleDateString()} at ${t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`; };
  function doneStep(S) {
    return `<section class="card" id="step">${alertBox("ok", `Your selections were submitted ${when(S.submittedAt)}.`)}
      ${summaryHtml(S, false)}
      <p class="muted">You can come back and change your selections until selections close. Results will be posted on the <a href="#/results">My results</a> page.</p>
      <div class="actions"><button type="button" class="btn" id="again">Change my selections</button></div></section>`;
  }
  function lockedView(S) {
    return `<section class="card"><h2>Selections are closed</h2>
      ${S.submittedAt ? `<p class="muted">You submitted on ${new Date(S.submittedAt).toLocaleDateString()}.</p>${summaryHtml(S, false)}`
        : "<p>No selections were submitted for this badge.</p>"}
      <p><a href="#/results">See my results</a></p></section>`;
  }
  function goStep(S, n) {
    const last = (a) => (a.length ? a[a.length - 1].slice(0, 7) : S.calMonth);
    if (n <= 2) S.calMonth = last(S.sv[n]);
    if (n === 3) S.calMonth = last(S.pto.map((p) => p.date));
    if (n === 4) S.returnToReview = false;
    S.step = n; S.pending = null; S.msg = null; if (n !== 4) S.errors = null;
    render(S);
    const st = $("#step"); if (st) st.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function render(S) {
    const flow = $("#flow"); if (!flow) return;
    const step = S.locked ? lockedView(S) : S.step <= 2 ? svStep(S, S.step) : S.step === 3 ? ptoStep(S) : S.step === 4 ? reviewStep(S) : doneStep(S);
    flow.innerHTML = profileCard(S.m) + step;
    const root = $("#step"); if (!root) return;
    if (S.step <= 2) bindSv(S, S.step, root);
    else if (S.step === 3) bindPto(S, root);
    else if (S.step === 4) bindReview(S, root);
    else $("#again", root).onclick = () => { S.banner = null; goStep(S, 4); };
  }
  async function startSelection(badge) {
    const d = await Store.loadMember(badge);
    if (!d) { $("#flow").innerHTML = alertBox("error", `Could not load badge ${esc(badge)}.`); return; }
    const S = { m: d.member, year: d.year, locked: d.locked, sv: [[], [], []], pto: [], step: 0, calMonth: `${d.year}-01` };
    if (d.submission) {
      Object.assign(S, { sv: d.submission.sv, pto: d.submission.pto, submittedAt: d.submission.submittedAt, step: 4 });
      S.banner = `You already submitted on ${new Date(S.submittedAt).toLocaleDateString()}. Your selections are loaded below — change anything with Edit, then submit again. Nothing changes until you click Submit.`;
    }
    render(S);
  }

  async function pageSelect() {
    const info = await Store.info();
    main.innerHTML = `<section class="hero"><h1>Annual Leave Selection</h1>
      <p>Enter your badge number to choose your seniority vacation and single PTO days for ${info.year}.</p>
      ${info.locked ? alertBox("error", "Selections are closed. You can still view what you submitted, and your results once they are posted.") : ""}
      ${!info.rosterCount ? alertBox("error", `No roster has been loaded yet. ${Store.mode === "local" ? 'For the demo, go to <a href="#/admin">Admin</a> and click <b>Load sample roster</b>.' : ""}`) : ""}
      </section>${badgeCard()}`;
    bindBadge(startSelection);
  }

  // ======================================================================
  // Results
  // ======================================================================
  async function showResults(badge) {
    const r = await Store.results(badge), flow = $("#flow");
    if (!r || !r.published) { flow.innerHTML = alertBox("error", "Results are not available."); return; }
    const sv = r.awards.filter((a) => a.source === "SV"), pto = r.awards.filter((a) => a.source === "PTO");
    const svHtml = !r.submitted ? "<p>No selections were submitted for this badge.</p>"
      : sv.length ? `${alertBox("ok", `Awarded your ${ORD[sv[0].choice - 1]} choice.`)}
          <ul class="list">${sv.map((a) => `<li><span>${fmt(a.date)}</span><span class="pill pill-code">SV</span></li>`).join("")}</ul>`
      : alertBox("error", "None of your three choices could be awarded. Your request has been referred to the Chief for review.");
    flow.innerHTML = profileCard(r.member) + `
      <section class="card"><h2>Seniority vacation</h2>${svHtml}</section>
      <section class="card"><h2>Single PTO days</h2>
        ${pto.length ? `<ul class="list">${pto.map((a) => `<li><span>${fmt(a.date)}</span><span><span class="pill pill-ok">Awarded</span> <span class="pill pill-code">${a.code}</span></span></li>`).join("")}</ul>`
          : `<p class="muted">No single PTO days awarded.</p>`}
        ${r.denied.length ? `<h3>Not awarded</h3><ul class="list">${r.denied.map((d) =>
          `<li><span>${fmt(d.date)} <span class="pill">${d.code}</span></span><span class="pill pill-err">${esc(d.reason)}</span></li>`).join("")}</ul>` : ""}
      </section>`;
  }
  async function pageResults() {
    const info = await Store.info();
    main.innerHTML = `<section class="hero"><h1>Leave Awards · ${info.year}</h1>
      <p>${info.published ? "Enter your badge number to see the days you were awarded." : "Results have not been posted yet. Check back after the selection closes and leave has been assigned."}</p></section>
      ${info.published ? badgeCard() : ""}`;
    if (info.published) bindBadge(showResults);
  }

  // ======================================================================
  // Admin
  // ======================================================================
  let excelPromise;
  const loadExcel = () => excelPromise || (excelPromise = new Promise((ok, bad) => {
    const s = document.createElement("script");
    s.src = "vendor/exceljs.min.js"; s.onload = () => ok(window.ExcelJS); s.onerror = () => bad(new Error("Could not load the Excel library."));
    document.head.appendChild(s);
  }));
  async function download(wb, name) {
    const buf = await wb.xlsx.writeBuffer();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  let flash = null;
  const setFlash = (kind, text) => { flash = { kind, text }; };

  function adminLogin() {
    main.innerHTML = `<section class="hero"><h1>Administrator sign in</h1>
      ${Store.mode === "local" ? `<p>Demo passcode: <b>${esc(CFG.adminPasscode)}</b></p>` : ""}</section>
      <form class="card narrow" id="login"><label class="label" for="pw">Passcode</label>
      <input class="input" type="password" id="pw" autocomplete="off"><div class="row"><button class="btn btn-primary">Sign in</button></div>
      <div class="msg error" id="pw-msg"></div></form>`;
    $("#pw").focus();
    $("#login").onsubmit = (e) => {
      e.preventDefault();
      if ($("#pw").value === CFG.adminPasscode) { sessionStorage.setItem("bfd-admin", "1"); route(); }
      else $("#pw-msg").textContent = "Incorrect passcode.";
    };
  }

  async function pageAdmin() {
    if (!sessionStorage.getItem("bfd-admin")) return adminLogin();
    const db = await Store.adminState(), st = db.settings;
    const members = Object.values(db.members).sort(R.bySeniority);
    const submitted = members.filter((m) => db.submissions[m.badge]).length;
    const res = db.results;
    const f = flash; flash = null;
    const demo = Store.mode === "local";
    main.innerHTML = `
      ${f ? alertBox(f.kind, esc(f.text)) : ""}
      <section class="hero hero-row"><h1>Administration</h1><button class="btn btn-ghost" id="signout">Sign out</button></section>
      <div class="stats">
        <div class="stat"><span class="stat-num">${members.length}</span><span class="stat-label">Members on roster</span></div>
        <div class="stat"><span class="stat-num">${submitted}</span><span class="stat-label">Submitted</span></div>
        <div class="stat"><span class="stat-num">${members.length - submitted}</span><span class="stat-label">Not yet submitted</span></div>
        <div class="stat"><span class="stat-num ${st.locked ? "warn" : "ok"}">${st.locked ? "Closed" : "Open"}</span><span class="stat-label">Selections</span></div>
      </div>
      ${demo ? `<section class="card demo-card"><h2>Demo tools</h2>
        <p class="muted">For trying the site out. None of this exists in the real version.</p>
        <div class="row">
          <button class="btn btn-primary" id="sample">Load sample roster (45 made-up members)</button>
          <button class="btn" id="fill" ${members.length ? "" : "disabled"}>Fill in random selections for everyone who hasn't submitted</button>
          <button class="btn btn-danger" id="reset">Reset demo</button>
        </div>
        <p class="muted small">Try badge <b>3471</b> (John Johnson, B-Battalion captain) once the sample roster is loaded.</p></section>` : ""}
      <div class="grid2">
        <section class="card"><h2>1 · Roster</h2>
          <p class="muted">Excel (.xlsx) with columns for Name, Battalion, Badge, Rank, Hire Date and Rank Date. Name may be one column (“Last, First” or “First Last”) or separate First and Last columns. Uploading replaces the roster; submissions stay attached to badge numbers.</p>
          <div class="row"><input type="file" id="roster-file" accept=".xlsx" class="input"><button class="btn btn-primary" id="upload">Upload roster</button></div>
          <p><button class="btn-link" id="template">Download a blank roster template</button></p></section>
        <section class="card"><h2>2 · Selection period</h2>
          <div class="row"><label class="label-inline" for="year">Selection year</label>
            <input class="input input-sm" id="year" type="number" value="${st.year}"><button class="btn" id="save-year">Save</button></div>
          <div class="row"><span>${st.locked ? "Members cannot change selections." : "Members can submit and change selections."}</span>
            <button class="btn" id="lock">${st.locked ? "Reopen selections" : "Close selections"}</button></div></section>
        <section class="card"><h2>3 · Sort and assign</h2>
          <p class="muted">Seniority vacation is awarded by hire date (1st, then 2nd, then 3rd choice). Single PTO is then awarded to captains by rank date, engineers by rank date, then firefighters by hire date. At most ${R.MAX_PER_DAY} members may be on leave each day. Running this closes selections; it can be run again and replaces earlier results.</p>
          <button class="btn btn-red btn-lg" id="run" ${members.length ? "" : "disabled"}>Sort and assign</button>
          ${st.lastRun && res ? `<p class="ran">Last run ${new Date(st.lastRun).toLocaleString()}: <b>${res.awards.length}</b> leave days awarded · <b>${res.svReview.length}</b> SV for chief review · <b>${res.ptoDenied.length}</b> PTO denied</p>` : ""}</section>
        <section class="card"><h2>4 · Results</h2>
          ${res ? `<p><button class="btn btn-primary" id="calendar">Download leave calendar (Excel)</button></p>
            <p class="muted">Sheets: Leave Calendar (dates in column A, five leave columns), Chief Review – SV, PTO Denied, Awards by Member, No Submission.</p>
            <div class="row"><span class="${st.published ? "ok" : ""}">${st.published ? "Members can see their results." : "Results are hidden from members."}</span>
              <button class="btn ${st.published ? "" : "btn-primary"}" id="publish">${st.published ? "Hide results" : "Post results to members"}</button></div>`
            : `<p class="muted">Available after sort and assign has run.</p>`}</section>
      </div>
      <section class="card"><h2>Roster and submissions <span class="muted small">(in seniority order)</span></h2>
        ${members.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Name</th><th>Badge</th><th>Batt.</th><th>Rank</th><th>PTO group</th><th>Hire date</th><th>Rank date</th><th>Submitted</th><th>PTO days</th></tr></thead><tbody>
          ${members.map((m, i) => { const s = db.submissions[m.badge]; return `<tr><td>${i + 1}</td><td>${esc(m.last)}, ${esc(m.first)}</td><td>${m.badge}</td><td>${m.battalion}</td><td>${esc(m.rank)}</td>
            <td>${R.RANK_GROUP_NAMES[R.rankGroup(m.rank)]}</td><td>${fmtShort(m.hire_date)}</td><td>${fmtShort(m.rank_date)}</td>
            <td>${s ? `<span class="pill pill-ok">${new Date(s.submittedAt).toLocaleDateString()}</span>` : '<span class="pill">—</span>'}</td><td>${s ? s.pto.length : ""}</td></tr>`; }).join("")}
          </tbody></table></div>` : `<p class="muted">No roster loaded yet.</p>`}</section>
      <section class="card danger"><h2>Start over</h2>
        <div class="row"><span>Delete every member's selections and all results. Type <b>CLEAR</b> to confirm.</span>
          <input class="input input-sm" id="confirm-clear" autocomplete="off"><button class="btn btn-danger" id="clear">Delete selections</button></div></section>`;

    const again = () => { pageAdmin(); window.scrollTo(0, 0); };
    $("#signout").onclick = () => { sessionStorage.removeItem("bfd-admin"); location.hash = "#/"; };
    if (demo) {
      $("#sample").onclick = async () => { await Store.setRoster(R.sampleRoster()); setFlash("ok", "Sample roster loaded: 45 made-up members, 15 per battalion."); again(); };
      $("#fill").onclick = async () => {
        const r = R.rng(Date.now() % 100000), map = {};
        members.filter((m) => !db.submissions[m.badge]).forEach((m) => {
          map[m.badge] = { ...R.randomSubmission(m, st.year, r), submittedAt: new Date().toISOString() };
        });
        await Store.addSubmissions(map);
        setFlash("ok", `Random selections added for ${Object.keys(map).length} members. They crowd the first weeks of the year so the 5-per-day limit kicks in.`);
        again();
      };
      $("#reset").onclick = async () => { if (confirm("Erase the roster, all selections and results in this demo?")) { await Store.resetAll(); setFlash("ok", "Demo reset."); again(); } };
    }
    $("#upload").onclick = async () => {
      const file = $("#roster-file").files[0];
      if (!file) { setFlash("error", "Choose an Excel file to upload."); return again(); }
      try {
        const ExcelJS = await loadExcel();
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(await file.arrayBuffer());
        const ws = wb.worksheets[0], rows = [];
        ws.eachRow({ includeEmpty: true }, (row, n) => { rows[n - 1] = row.values.slice(1); });
        const list = R.parseRoster(Array.from(rows, (r) => r || []));
        await Store.setRoster(list);
        const others = list.filter((m) => R.rankGroup(m.rank) === 3).length;
        setFlash("ok", `Roster loaded: ${list.length} members.` + (others ? ` ${others} have a rank that is not Captain, Engineer or Firefighter; their single PTO is processed after firefighters, by hire date.` : ""));
      } catch (e) { setFlash("error", `Roster not loaded: ${e.message || "the file could not be read as an Excel workbook (.xlsx)."}`); }
      again();
    };
    $("#template").onclick = async () => download(R.rosterTemplate(await loadExcel()), "BFD_Roster_Template.xlsx");
    $("#save-year").onclick = async () => {
      const y = Number($("#year").value);
      if (!(y >= 2000 && y <= 2100)) { setFlash("error", "Enter a valid year."); return again(); }
      await Store.setSetting("year", y); setFlash("ok", `Selection year set to ${y}.`); again();
    };
    $("#lock").onclick = async () => { await Store.setSetting("locked", !st.locked); setFlash("ok", st.locked ? "Selections reopened." : "Selections closed."); again(); };
    $("#run").onclick = async () => {
      if (!confirm("Run sort and assign now? Selections will be closed.")) return;
      const subs = Object.fromEntries(Object.entries(db.submissions).filter(([b]) => db.members[b]));
      const r = R.assign(db.members, subs, st.year);
      await Store.saveResults(r);
      setFlash("ok", `Sort and assign complete: ${r.awards.length} leave days awarded, ${r.svReview.length} members need chief review, ${r.ptoDenied.length} PTO days denied. Selections are now closed.`);
      again();
    };
    if (res) {
      $("#calendar").onclick = async () => {
        const wb = R.buildCalendar(await loadExcel(), db.members, res, st.year, new Set(Object.keys(db.submissions)));
        download(wb, `BFD_Leave_Calendar_${st.year}.xlsx`);
      };
      $("#publish").onclick = async () => { await Store.setSetting("published", !st.published); setFlash("ok", st.published ? "Results hidden from members." : "Results are visible to members."); again(); };
    }
    $("#clear").onclick = async () => {
      if ($("#confirm-clear").value !== "CLEAR") { setFlash("error", "Type CLEAR to confirm deleting all selections."); return again(); }
      await Store.clearSelections(); setFlash("ok", "All selections and results deleted."); again();
    };
  }

  // ======================================================================
  // Routing
  // ======================================================================
  async function route() {
    const token = ++renderToken;
    const page = (location.hash.replace(/^#\/?/, "").split("/")[0]) || "select";
    $$("nav a").forEach((a) => a.classList.toggle("active", a.dataset.route === page));
    const info = await Store.info();
    if (token !== renderToken) return;
    $("#brand-year").textContent = info.year;
    if (page === "results") await pageResults();
    else if (page === "admin") await pageAdmin();
    else await pageSelect();
  }
  $("#demo-bar").hidden = Store.mode !== "local";
  window.addEventListener("hashchange", () => route());
  route();
})();
