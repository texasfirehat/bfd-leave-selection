(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ORD = ["1st", "2nd", "3rd"];

  // ---- Rotation (mirror of logic.py): B on 12/9/2026 and 12/10/2026, then C, C, A, A ----
  const ANCHOR = Date.UTC(2026, 11, 9) / 864e5;
  const CYCLE = ["B", "B", "C", "C", "A", "A"];
  const mod = (a, b) => ((a % b) + b) % b;
  const dayNum = (iso) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const isoOf = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  const addDays = (iso, k) => isoOf(dayNum(iso) + k);
  const battOn = (iso) => CYCLE[mod(dayNum(iso) - ANCHOR, 6)];
  const shiftIdx = (iso) => { const o = dayNum(iso) - ANCHOR; return Math.floor(o / 6) * 2 + (mod(o, 6) % 2); };
  const nextShift = (iso) => addDays(iso, mod(dayNum(iso) - ANCHOR, 6) % 2 === 0 ? 1 : 5);
  const prevShift = (iso) => addDays(iso, mod(dayNum(iso) - ANCHOR, 6) % 2 === 1 ? -1 : -5);
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const fmt = (iso) => { const d = new Date(dayNum(iso) * 864e5); return `${DOW[d.getUTCDay()]} ${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`; };
  const fmtShort = (iso) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;

  function nearestShifts(iso, b) {
    let p = iso, n = iso;
    while (battOn(p) !== b) p = addDays(p, -1);
    while (battOn(n) !== b) n = addDays(n, 1);
    return [p, n];
  }
  function checkDay(iso, b, year) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return "Enter a date.";
    if (Number(iso.slice(0, 4)) !== year) return `${fmt(iso)} is outside the ${year} selection year.`;
    const on = battOn(iso);
    if (on !== b) {
      const [p, n] = nearestShifts(iso, b);
      return `${fmt(iso)} is ${on === "A" ? "an" : "a"} ${on}-Battalion day, not ${b}-Battalion. Your nearest shifts are ${fmt(p)} and ${fmt(n)}.`;
    }
    return null;
  }

  const getJSON = (url, opts) => fetch(url, opts).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));

  // ---- Badge entry with name suggestion (shared by both pages) ----
  function badgeLookup(onConfirm) {
    const input = $("#badge"), out = $("#badge-suggest");
    if (!input) return;
    input.addEventListener("input", async () => {
      input.value = input.value.replace(/\D/g, "").slice(0, 4);
      out.innerHTML = "";
      if (input.value.length < 4) return;
      const b = input.value;
      const { body } = await getJSON(`/api/lookup?badge=${b}`);
      if (input.value !== b) return;
      if (!body.found) { out.innerHTML = `<div class="msg error">No member found with badge ${b}. Check the number and try again.</div>`; return; }
      out.innerHTML = `<div class="muted">Is this you? Click your name to continue.</div>
        <button class="name-btn" type="button">${esc(body.name)}</button>`;
      $("button", out).onclick = () => { $("#badge-step").hidden = true; onConfirm(b); };
      $("button", out).focus();
    });
  }

  function profileCard(m) {
    return `<section class="card">
      <div class="profile">
        <div class="profile-name">${esc(m.first)} ${esc(m.last)}</div>
        <div><span>Battalion</span><b>${esc(m.battalion)}-Battalion</b></div>
        <div><span>Badge number</span><b>${esc(m.badge)}</b></div>
        <div><span>Rank</span><b>${esc(m.rank)}</b></div>
        <div><span>Date of hire</span><b>${fmtShort(m.hire_date)}</b></div>
        <div><span>Date of rank</span><b>${fmtShort(m.rank_date)}</b></div>
        <div><span>&nbsp;</span><a href="${location.pathname}">Not you? Start over</a></div>
      </div></section>`;
  }

  // ---- Month calendar ----
  function calendarHtml(S, selected, others, legendOther) {
    const [y, mo] = S.calMonth.split("-").map(Number);
    const first = `${S.calMonth}-01`;
    const startDow = new Date(dayNum(first) * 864e5).getUTCDay();
    const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const name = new Date(Date.UTC(y, mo - 1, 1)).toLocaleString("en-US", { month: "long", timeZone: "UTC" });
    let cells = DOW.map((d) => `<div class="cal-dow">${d[0]}${d[1]}</div>`).join("");
    cells += "<div></div>".repeat(startDow);
    for (let d = 1; d <= days; d++) {
      const iso = `${S.calMonth}-${String(d).padStart(2, "0")}`;
      const b = battOn(iso), mine = b === S.m.battalion;
      const cls = ["cal-day", mine ? "mine" : "", selected.includes(iso) ? "sel" : (others.includes(iso) ? "other" : "")].join(" ");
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
      let [y, m] = S.calMonth.split("-").map(Number);
      m += Number(btn.dataset.cal);
      S.calMonth = `${y}-${String(m).padStart(2, "0")}`;
      render(S);
    });
    $$("[data-day]", root).forEach((btn) => btn.onclick = () => onDay(btn.dataset.day));
  }

  // ======================================================================
  // Selection page
  // ======================================================================
  const STEPS = 5; // SV1, SV2, SV3, PTO, Review

  function progress(step) {
    return `<div class="progress">${Array.from({ length: STEPS }, (_, i) =>
      `<span class="${i < step ? "done" : i === step ? "now" : ""}"></span>`).join("")}</div>`;
  }
  function msgHtml(S) {
    const m = S.msg; S.msg = null;
    return m ? `<div class="msg ${m.kind}" role="${m.kind === "error" ? "alert" : "status"}">${esc(m.text)}</div>` : `<div class="msg"></div>`;
  }
  function firstTourExample(S) {
    let d = `${S.year}-01-01`;
    while (!(battOn(d) === S.m.battalion && mod(dayNum(d) - ANCHOR, 6) % 2 === 0)) d = addDays(d, 1);
    const a = [d, nextShift(d)]; a.push(nextShift(a[1])); a.push(nextShift(a[2]));
    return a;
  }

  function svStep(S, i) {
    const cur = S.sv[i];
    const others = S.sv.filter((_, j) => j !== i).flat();
    let status = "";
    if (cur.length === 0) status = "No shifts selected yet.";
    else if (cur.length === 1) status = "1 shift selected. Add at least one more consecutive shift.";
    else if (cur.length === 2) status = "2 shifts selected. You can continue, or add 2 more for a 4-shift vacation.";
    else if (cur.length === 3) status = "3 shifts selected. SV must be 2 or 4 shifts: add one more or remove one.";
    else status = "4 shifts selected.";
    const sugg = [];
    if (cur.length && cur.length < 4) {
      const before = prevShift(cur[0]), after = nextShift(cur[cur.length - 1]);
      const lo = shiftIdx(cur[0]), hi = shiftIdx(cur[cur.length - 1]);
      if (Number(before.slice(0, 4)) === S.year && completable(lo - 1, hi)) sugg.push(before);
      if (Number(after.slice(0, 4)) === S.year && completable(lo, hi + 1)) sugg.push(after);
    }
    const ex = firstTourExample(S);
    return `<section class="card" id="step">
      ${progress(i)}
      <div class="step-head"><span class="step-tag">Step ${i + 1} of ${STEPS}</span>
        <h2>Seniority vacation · ${ORD[i]} choice</h2></div>
      <p>Choose <b>2 or 4 consecutive ${S.m.battalion}-Battalion shifts</b> in ${S.year}. Because shifts are 48 hours on and 96 off,
        SV must <b>start on day 1 of a tour</b>: 2 shifts are days 1 and 2, and
        4 shifts are days 1, 2, 7 and 8 — for example ${ex.map(fmt).join(", ")}.</p>
      <div class="row">
        <input type="date" id="date" class="input" min="${S.year}-01-01" max="${S.year}-12-31">
        <button type="button" id="add" class="btn btn-primary">Add date</button>
      </div>
      ${msgHtml(S)}
      <div class="chips">
        ${cur.map((d, k) => `<span class="chip">${fmt(d)}${(k === 0 || k === cur.length - 1) ? `<button type="button" data-rm="${d}" aria-label="Remove ${fmt(d)}">×</button>` : ""}</span>`).join("")}
        ${sugg.map((d) => `<button type="button" class="chip-add" data-add="${d}">+ ${fmt(d)}</button>`).join("")}
      </div>
      <div class="muted">${status}</div>
      ${calendarHtml(S, cur, others, others.length ? "In another SV choice" : "")}
      <div class="actions">
        <button type="button" class="btn" id="back" ${i === 0 ? "hidden" : ""}>‹ Back</button>
        <button type="button" class="btn btn-red btn-lg" id="next" ${cur.length === 2 || cur.length === 4 ? "" : "disabled"}>Save ${ORD[i]} choice ›</button>
      </div>
    </section>`;
  }

  function addSv(S, i, iso) {
    const cur = S.sv[i];
    const err = checkDay(iso, S.m.battalion, S.year);
    if (err) return fail(S, err);
    if (cur.includes(iso)) return fail(S, `${fmt(iso)} is already in this choice.`);
    if (cur.length >= 4) return fail(S, "Seniority vacation is at most 4 shifts.");
    if (cur.length) {
      const idx = shiftIdx(iso), lo = shiftIdx(cur[0]), hi = shiftIdx(cur[cur.length - 1]);
      if (idx !== lo - 1 && idx !== hi + 1) {
        const opts = [prevShift(cur[0]), nextShift(cur[cur.length - 1])].filter((d) => Number(d.slice(0, 4)) === S.year);
        return fail(S, `${fmt(iso)} is not consecutive with your other dates. SV shifts must be back to back` +
          (opts.length ? `: the next date in this vacation would be ${opts.map(fmt).join(" or ")}.` : "."));
      }
      const nlo = Math.min(idx, lo), nhi = Math.max(idx, hi);
      if (!completable(nlo, nhi)) {
        const first = idx < lo ? iso : cur[0];
        return fail(S, `Seniority vacation must start on day 1 of a tour and be 2 or 4 shifts, so ${fmt(iso)} can't be added. ` +
          `This vacation starts ${fmt(tourStart(first))}.`);
      }
    }
    cur.push(iso); cur.sort();
    S.calMonth = iso.slice(0, 7);
    S.msg = { kind: "ok", text: `Added ${fmt(iso)}.` };
    render(S);
  }
  // A consecutive block lo..hi (shift indexes) can still become a valid SV if it fits
  // inside the 4 shifts that start on the day 1 at or before lo.
  const completable = (lo, hi) => hi - (lo - mod(lo, 2)) <= 3;
  const tourStart = (iso) => mod(dayNum(iso) - ANCHOR, 6) % 2 === 1 ? addDays(iso, -1) : iso;
  function fail(S, text) { S.msg = { kind: "error", text }; render(S); }

  function bindSv(S, i, root) {
    const go = () => addSv(S, i, $("#date", root).value);
    $("#add", root).onclick = go;
    $("#date", root).addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    $$("[data-add]", root).forEach((b) => b.onclick = () => addSv(S, i, b.dataset.add));
    $$("[data-rm]", root).forEach((b) => b.onclick = () => {
      S.sv[i] = S.sv[i].filter((d) => d !== b.dataset.rm); render(S);
    });
    bindCalendar(S, root, (iso) => {
      const cur = S.sv[i];
      if (cur.includes(iso) && (iso === cur[0] || iso === cur[cur.length - 1])) { S.sv[i] = cur.filter((d) => d !== iso); render(S); }
      else addSv(S, i, iso);
    });
    $("#back", root).onclick = () => goStep(S, i - 1);
    $("#next", root).onclick = () => {
      const cur = S.sv[i];
      if (mod(shiftIdx(cur[0]), 2) === 1) {
        return fail(S, `Seniority vacation must start on day 1 of a tour. ${fmt(cur[0])} is day 2; add ${fmt(prevShift(cur[0]))}` +
          (cur.length === 2 ? ` and ${fmt(nextShift(cur[1]))} to make it 4 shifts, or start over on a day 1.` : ` instead.`));
      }
      const key = cur.join();
      const dup = S.sv.findIndex((c, j) => j !== i && c.join() === key);
      if (dup >= 0) return fail(S, `This is the same as your ${ORD[dup]} choice. Each choice must be different.`);
      goStep(S, S.returnToReview ? 4 : i + 1);
    };
  }

  function ptoStep(S) {
    const svDays = S.sv.flat();
    const pending = S.pending;
    return `<section class="card" id="step">
      ${progress(3)}
      <div class="step-head"><span class="step-tag">Step 4 of ${STEPS}</span><h2>Single PTO days</h2></div>
      <p>Add any single ${S.m.battalion}-Battalion shifts you want off in ${S.year}. Enter a date; once it is accepted, choose
        <b>V</b> or <b>H</b>. Single PTO is awarded after all seniority vacation, in rank order. This step is optional.</p>
      <div class="row">
        <input type="date" id="date" class="input" min="${S.year}-01-01" max="${S.year}-12-31" value="${pending || ""}">
        <button type="button" id="check" class="btn btn-primary">Check date</button>
      </div>
      ${msgHtml(S)}
      ${pending ? `<div class="vh" id="vh"><b>${fmt(pending)} works for ${S.m.battalion}-Battalion. Choose leave type:</b>
          <button type="button" class="btn btn-primary" data-code="V">V</button>
          <button type="button" class="btn btn-primary" data-code="H">H</button>
          <button type="button" class="btn-link" id="cancel">Cancel</button></div>` : ""}
      <h3>Your PTO days (${S.pto.length})</h3>
      <div class="chips">${S.pto.length ? S.pto.map((p) =>
        `<span class="chip">${fmt(p.date)} <span class="chip-code">${p.code}</span><button type="button" data-rm="${p.date}" aria-label="Remove ${fmt(p.date)}">×</button></span>`).join("")
        : `<span class="muted">None added.</span>`}</div>
      ${calendarHtml(S, S.pto.map((p) => p.date).concat(pending ? [pending] : []), svDays, "In an SV choice")}
      <div class="actions">
        <button type="button" class="btn" id="back">‹ Back</button>
        <button type="button" class="btn btn-red btn-lg" id="next">Review and submit ›</button>
      </div>
    </section>`;
  }
  function checkPto(S, iso) {
    S.pending = null;
    const err = checkDay(iso, S.m.battalion, S.year);
    if (err) return fail(S, err);
    if (S.pto.some((p) => p.date === iso)) return fail(S, `${fmt(iso)} is already on your PTO list.`);
    S.pending = iso;
    S.calMonth = iso.slice(0, 7);
    if (S.sv.flat().includes(iso)) S.msg = { kind: "ok", text: `Note: ${fmt(iso)} is also in one of your SV choices. If that SV choice is awarded, this PTO day will not be needed and will be denied.` };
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
    const edit = (n) => editable ? `<button type="button" class="btn-link" data-edit="${n}">Edit</button>` : "";
    return `<h3>Seniority vacation</h3><ul class="list">
      ${S.sv.map((c, i) => `<li><span><span class="rank">${ORD[i]}</span>${c.map(fmt).join(" · ")} <span class="muted">(${c.length} shifts)</span></span>${edit(i)}</li>`).join("")}
      </ul>
      <h3>Single PTO days ${edit(3)}</h3>
      ${S.pto.length ? `<ul class="list">${S.pto.map((p) => `<li><span>${fmt(p.date)}</span><span class="pill pill-code">${p.code}</span></li>`).join("")}</ul>` : `<p class="muted">None.</p>`}`;
  }

  function reviewStep(S) {
    return `<section class="card" id="step">
      ${progress(4)}
      <div class="step-head"><span class="step-tag">Step 5 of ${STEPS}</span><h2>Review and submit</h2></div>
      ${S.banner ? `<div class="alert alert-ok">${esc(S.banner)}</div>` : ""}
      ${summaryHtml(S, true)}
      ${S.errors ? `<ul class="errors">${S.errors.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}
      <div class="actions">
        <button type="button" class="btn" id="back">‹ Back</button>
        <button type="button" class="btn btn-red btn-lg" id="submit">Submit my selections</button>
      </div>
    </section>`;
  }
  function bindReview(S, root) {
    $$("[data-edit]", root).forEach((b) => b.onclick = () => { S.returnToReview = Number(b.dataset.edit) < 3; goStep(S, Number(b.dataset.edit)); });
    $("#back", root).onclick = () => goStep(S, 3);
    $("#submit", root).onclick = async (e) => {
      e.target.disabled = true;
      const { status, body } = await getJSON("/api/submit", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ badge: S.m.badge, sv: S.sv, pto: S.pto }),
      });
      if (status === 200 && body.ok) { S.errors = null; S.submittedAt = body.submitted_at; goStep(S, 5); }
      else { S.errors = body.errors || ["Something went wrong. Please try again."]; render(S); }
    };
  }

  function doneStep(S) {
    const t = new Date(S.submittedAt);
    return `<section class="card" id="step">
      <div class="alert alert-ok">Your selections were submitted ${t.toLocaleDateString()} at ${t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.</div>
      ${summaryHtml(S, false)}
      <p class="muted">You can come back and change your selections until selections close. Results will be posted on the <a href="/results">My results</a> page.</p>
      <div class="actions"><button type="button" class="btn" id="again">Change my selections</button></div>
    </section>`;
  }

  function lockedView(S) {
    return `<section class="card"><h2>Selections are closed</h2>
      ${S.submittedAt ? `<p class="muted">You submitted on ${new Date(S.submittedAt).toLocaleDateString()}.</p>${summaryHtml(S, false)}`
        : `<p>No selections were submitted for this badge.</p>`}
      <p><a href="/results">See my results</a></p></section>`;
  }

  function goStep(S, n) {
    if (n <= 2) S.calMonth = calMonthFor(S, S.sv[n]);
    if (n === 3) S.calMonth = calMonthFor(S, S.pto.map((p) => p.date));
    if (n === 4) S.returnToReview = false;
    S.step = n; S.pending = null; S.msg = null; if (n !== 4) S.errors = null;
    render(S);
    $("#step")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function calMonthFor(S, dates) {
    return dates.length ? dates[dates.length - 1].slice(0, 7) : (S.calMonth || `${S.year}-01`);
  }

  function render(S) {
    const flow = $("#flow");
    const parts = [profileCard(S.m)];
    if (S.locked) parts.push(lockedView(S));
    else if (S.step <= 2) parts.push(svStep(S, S.step));
    else if (S.step === 3) parts.push(ptoStep(S));
    else if (S.step === 4) parts.push(reviewStep(S));
    else parts.push(doneStep(S));
    flow.innerHTML = parts.join("");
    const root = $("#step");
    if (!root) return;
    if (S.step <= 2) bindSv(S, S.step, root);
    else if (S.step === 3) bindPto(S, root);
    else if (S.step === 4) bindReview(S, root);
    else $("#again", root).onclick = () => { S.banner = null; goStep(S, 4); };
  }

  async function startSelection(badge) {
    const { status, body } = await getJSON(`/api/member/${badge}`);
    if (status !== 200) { $("#flow").innerHTML = `<div class="alert alert-error">Could not load badge ${esc(badge)}.</div>`; return; }
    const S = { m: body.member, year: body.year, locked: body.locked, sv: [[], [], []], pto: [], step: 0, calMonth: `${body.year}-01` };
    if (body.submission) {
      S.sv = body.submission.sv; S.pto = body.submission.pto; S.submittedAt = body.submission.submitted_at;
      S.step = 4;
      S.banner = `You already submitted on ${new Date(S.submittedAt).toLocaleDateString()}. Your selections are loaded below — change anything with Edit, then submit again. Nothing changes until you click Submit.`;
    }
    render(S);
  }

  // ======================================================================
  // Results page
  // ======================================================================
  async function showResults(badge) {
    const { status, body } = await getJSON(`/api/results/${badge}`);
    const flow = $("#flow");
    if (status !== 200 || !body.published) { flow.innerHTML = `<div class="alert alert-error">Results are not available.</div>`; return; }
    const sv = body.awards.filter((a) => a.source === "SV");
    const pto = body.awards.filter((a) => a.source === "PTO");
    let svHtml;
    if (!body.submitted) svHtml = `<p>No selections were submitted for this badge.</p>`;
    else if (sv.length) svHtml = `<div class="alert alert-ok">Awarded your ${ORD[sv[0].choice - 1]} choice.</div>
        <ul class="list">${sv.map((a) => `<li><span>${fmt(a.date)}</span><span class="pill pill-code">SV</span></li>`).join("")}</ul>`;
    else svHtml = `<div class="alert alert-error">None of your three choices could be awarded. Your request has been referred to the Chief for review.</div>`;
    flow.innerHTML = profileCard(body.member) + `
      <section class="card"><h2>Seniority vacation</h2>${svHtml}</section>
      <section class="card"><h2>Single PTO days</h2>
        ${pto.length ? `<ul class="list">${pto.map((a) => `<li><span>${fmt(a.date)}</span><span><span class="pill pill-ok">Awarded</span> <span class="pill pill-code">${a.code}</span></span></li>`).join("")}</ul>`
          : `<p class="muted">No single PTO days awarded.</p>`}
        ${body.denied.length ? `<h3>Not awarded</h3><ul class="list">${body.denied.map((d) =>
          `<li><span>${fmt(d.date)} <span class="pill">${d.code}</span></span><span class="pill pill-err">${esc(d.reason)}</span></li>`).join("")}</ul>` : ""}
      </section>`;
  }

  const page = document.body.dataset.page;
  if (page === "select") badgeLookup(startSelection);
  if (page === "results") badgeLookup(showResults);
})();
