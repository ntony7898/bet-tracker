/* Layout C of Tony's health app: bottom tabs Home / Food / Workout / History, with Day / Week / Month / Year views.
   Reads the same data/health.json. Day values are shown exactly as recorded; the only computed numbers are
   week/month/year aggregates (averages, totals, counts), which are derived from the recorded values. */
(function () {
  "use strict";
  let DATA = null;
  const state = { tab: "home", view: { food: "day", workout: "day", history: "day" }, filter: { food: null, workout: null, history: null } };
  let sheet = null; // { kind, date, opener }

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const MONL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function parseDate(iso) { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); }
  function isoOf(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function addDays(iso, n) { const d = parseDate(iso); d.setDate(d.getDate() + n); return isoOf(d); }
  function fmtFull(iso) { const d = parseDate(iso); return DOW[d.getDay()] + ", " + MON[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear(); }
  function fmtMD(iso) { const d = parseDate(iso); return MON[d.getMonth()] + " " + d.getDate(); }
  function fmtShort(iso) { const d = parseDate(iso); return DOW[d.getDay()] + ", " + MON[d.getMonth()] + " " + d.getDate(); }
  function num(n) { return Number(n).toLocaleString("en-US", { maximumFractionDigits: 1 }); }
  function avgNum(n) { return Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 }); }
  function isNum(v) { return typeof v === "number" && isFinite(v); }
  function daysAsc() { return DATA.days.slice().sort((a, b) => a.date.localeCompare(b.date)); }
  function daysDesc() { return daysAsc().reverse(); }
  function byDate(iso) { return DATA.days.find((d) => d.date === iso); }
  function isFlagged(t) { return !!(t && t.status && t.status !== "complete"); }
  const MISS = '<span class="missing">missing</span>';

  /* ---------- grouping: weeks run Monday to Sunday ---------- */
  function weekStart(iso) { const d = parseDate(iso); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoOf(d); }
  function groupKey(iso, view) {
    if (view === "week") return weekStart(iso);
    if (view === "month") return iso.slice(0, 7);
    if (view === "year") return iso.slice(0, 4);
    return iso;
  }
  function groupLabel(key, view) {
    if (view === "week") {
      const end = addDays(key, 6);
      const a = parseDate(key), b = parseDate(end);
      const left = "Mon, " + fmtMD(key) + (a.getFullYear() !== b.getFullYear() ? ", " + a.getFullYear() : "");
      return "Week: " + left + " – Sun, " + fmtMD(end) + ", " + b.getFullYear();
    }
    if (view === "month") { const [y, m] = key.split("-").map(Number); return MONL[m - 1] + " " + y; }
    return key;
  }
  function groupShort(key, view) {
    if (view === "week") return fmtMD(key) + "–" + fmtMD(addDays(key, 6));
    if (view === "month") { const [y, m] = key.split("-").map(Number); return MON[m - 1] + " " + y; }
    return key;
  }
  function groups(view) {
    const map = new Map();
    daysAsc().forEach((d) => { const k = groupKey(d.date, view); if (!map.has(k)) map.set(k, []); map.get(k).push(d); });
    return Array.from(map.entries()).map(([key, list]) => ({ key, list, view })).reverse(); // newest first
  }
  function agg(list) {
    const p = DATA.profile;
    const withK = list.filter((d) => d.totals && isNum(d.totals.kcal));
    const complete = list.filter((d) => d.totals && !isFlagged(d.totals));
    const flagged = list.filter((d) => isFlagged(d.totals));
    const avg = (key, pool) => {
      const xs = pool.filter((d) => d.totals && isNum(d.totals[key]));
      if (!xs.length) return { value: null, n: 0 };
      return { value: xs.reduce((a, d) => a + d.totals[key], 0) / xs.length, n: xs.length, approx: xs.some((d) => d.totals.approx) };
    };
    const completeK = complete.filter((d) => isNum(d.totals.kcal));
    const w = list.map((d) => d.workout);
    const wts = list.filter((d) => d.weight && isNum(d.weight.lb));
    return {
      recorded: list.length,
      complete: complete.length,
      flagged: flagged.length,
      partial: list.filter((d) => d.totals && d.totals.status === "partial").length,
      incomplete: list.filter((d) => d.totals && d.totals.status === "incomplete").length,
      kcal: avg("kcal", complete),
      protein: avg("protein_g", complete),
      carbs: avg("carbs_g", complete),
      fat: avg("fat_g", complete),
      sodium: avg("sodium_mg", complete),
      potassium: avg("potassium_mg", complete),
      kcalAll: avg("kcal", list),
      under: completeK.filter((d) => d.totals.kcal <= goalFor(d.date)).length,
      completeK: completeK.length,
      done: w.filter((x) => x && x.status === "done").length,
      skipped: w.filter((x) => x && x.status === "skipped").length,
      rest: w.filter((x) => x && x.status === "rest").length,
      note: w.filter((x) => x && x.status === "note").length,
      none: w.filter((x) => !x).length,
      weighins: wts,
    };
  }

  /* ---------- small pieces ---------- */
  function flagHtml(t) { return isFlagged(t) ? '<span class="flag">' + esc(t.status) + "</span>" : ""; }
  function val(v, unit, approx) { return isNum(v) ? (approx ? "~" : "") + num(v) + (unit ? " " + unit : "") : "missing"; }
  // Calorie goal for a given day: profile.calorie_goal_history ([{from, kcal}]) if present, else profile.calorie_goal_kcal.
  function goalFor(date) {
    const p = DATA.profile;
    let g = p.calorie_goal_kcal;
    const h = p.calorie_goal_history;
    if (date && Array.isArray(h)) {
      let best = null;
      h.forEach((e) => { if (e && e.from && e.from <= date && isNum(e.kcal) && (best === null || e.from >= best.from)) best = e; });
      if (best) g = best.kcal;
    }
    return g;
  }
  function goalText(t, date) {
    if (!isNum(t.kcal)) return "";
    const goal = goalFor(date);
    const diff = t.kcal - goal;
    if (diff === 0) return "at " + num(goal) + " goal";
    return num(Math.abs(diff)) + (diff > 0 ? " over" : " under") + " " + num(goal) + " goal";
  }
  function goalCls(t, date) { return !isNum(t.kcal) || isFlagged(t) ? "" : t.kcal > goalFor(date) ? " over" : " under"; }

  function macroLine(t) {
    const a = t.approx ? "~" : "";
    const m = (label, v, unit) => '<span><b>' + label + '</b> ' + (isNum(v) ? a + num(v) + " " + unit : '<i class="miss">missing</i>') + "</span>";
    return '<div class="dmacros">' +
      m("Protein", t.protein_g, "g") + m("Carbs", t.carbs_g, "g") + m("Fat", t.fat_g, "g") +
      '<span><b>Sodium</b> ' + (isNum(t.sodium_mg) ? (t.sodium_note ? esc(t.sodium_note) + " " : a + " ") + num(t.sodium_mg) + " mg" : '<i class="miss">Sodium missing</i>') + "</span></div>";
  }

  function workoutSummaryText(d) {
    const w = d.workout;
    if (!w) return { title: "No workout recorded", cls: "none", status: null };
    return { title: w.title || w.status, cls: "", status: w.status };
  }
  function statusPill(w) {
    if (!w) return '<span class="spill">not recorded</span>';
    return '<span class="spill ' + esc(w.status) + '">' + esc(w.status === "note" ? "note" : w.status) + "</span>";
  }

  /* ---------- rows ---------- */
  function foodRow(d) {
    const t = d.totals || {};
    return '<button class="drow foodrow' + (isFlagged(t) ? " flagged" : "") + '" data-date="' + d.date + '" data-open="food">' +
      '<div class="dtop"><span class="ddate">' + fmtFull(d.date) + "</span>" + flagHtml(t) + '<span class="dchev" aria-hidden="true">›</span></div>' +
      '<div class="dmain"><span class="dkcal">' + (isNum(t.kcal) ? (t.approx ? "~" : "") + num(t.kcal) + "<small> kcal</small>" : MISS) + '</span>' +
      (isNum(t.kcal) ? '<span class="dgoal' + goalCls(t, d.date) + '">' + goalText(t, d.date) + "" + "</span>" : "") + "</div>" +
      macroLine(t) + "</button>";
  }

  function workoutRow(d) {
    const w = d.workout;
    const s = workoutSummaryText(d);
    const items = w && w.items ? w.items.filter((it) => !/sauna/i.test(it.name)).length : 0;
    const saunaN = w && w.items ? w.items.length - items : 0;
    let sub = "";
    if (w && w.status === "done") {
      sub = (items ? items + " exercise" + (items === 1 ? "" : "s") : "no exercises listed") + (saunaN ? " + sauna" : "") + (w.duration ? " · " + esc(w.duration) : "");
      if (w.burn) sub += " · Burn ~" + num(w.burn.low) + "–" + num(w.burn.high) + " kcal";
    }
    return '<button class="drow wkrow" data-date="' + d.date + '" data-open="workout">' +
      '<div class="dtop"><span class="ddate">' + fmtFull(d.date) + "</span>" + statusPill(w) + '<span class="dchev" aria-hidden="true">›</span></div>' +
      '<div class="wtitle ' + s.cls + '">' + esc(s.title) + "</div>" + (sub ? '<div class="dsub">' + sub + "</div>" : "") + "</button>";
  }

  function historyCard(d) {
    const t = d.totals || {};
    const a = t.approx ? "~" : "";
    const meals = (d.meals || []).map((m) => '<div class="hm"><div class="hm-h"><span class="hm-s">' + esc(m.slot || "Meal") + (m.time ? ' <span class="hm-t">' + esc(m.time) + "</span>" : "") + '</span><span class="hm-k">' + (isNum(m.kcal) ? (m.approx ? "~" : "") + num(m.kcal) + " kcal" : "") + "</span></div>" +
      '<div class="hm-n">' + esc(m.name) + "</div></div>").join("");
    const nv = (label, v, unit, pre) => '<span class="nv"><b>' + label + "</b> " + (isNum(v) ? (pre ? esc(pre) + " " : a + " ") + num(v) + " " + unit : '<i class="miss">missing</i>') + "</span>";
    const nut = '<div class="nvals">' +
      nv("Protein", t.protein_g, "g") + nv("Carbs", t.carbs_g, "g") + nv("Fat", t.fat_g, "g") +
      nv("Sodium", t.sodium_mg, "mg", t.sodium_note) + nv("Potassium", t.potassium_mg, "mg", t.potassium_note) +
      nv("Fiber", t.fiber_g, "g", t.fiber_note || (t.fiber_approx ? "~" : "")) + nv("Sugar", t.sugar_g, "g", t.sugar_note || (t.sugar_approx ? "~" : "")) + "</div>";
    const w = d.workout;
    let wk = '<span class="dim">No workout recorded</span>';
    if (w) wk = esc(w.title || w.status) + (w.status !== "done" ? ' <span class="spill ' + esc(w.status) + '">' + esc(w.status) + "</span>" : "") + (w.duration ? '<div class="hsub">' + esc(w.duration) + "</div>" : "");
    const wt = d.weight && isNum(d.weight.lb) ? (d.weight.approx ? "~" : "") + num(d.weight.lb) + " lb" : '<span class="dim">No weigh-in recorded</span>';
    const sup = (d.supplements || []).length ? d.supplements.map((x) => '<div class="hs">' + esc(x.name) + ' <span class="hsub-i">(' + esc(x.status) + ")</span></div>").join("") : '<span class="dim">None logged</span>';
    const notes = [t.note].concat(d.notes || []).filter(Boolean);
    return '<button class="drow hcard' + (isFlagged(t) ? " flagged" : "") + '" data-date="' + d.date + '" data-open="history">' +
      '<div class="dtop"><span class="ddate">' + fmtFull(d.date) + "</span>" + flagHtml(t) + '<span class="dchev" aria-hidden="true">›</span></div>' +
      '<dl class="hgrid">' +
      "<dt>Calories</dt><dd>" + (isNum(t.kcal) ? '<span class="hkcal">' + a + num(t.kcal) + ' kcal</span> <span class="dgoal' + goalCls(t, d.date) + '">' + goalText(t, d.date) + "</span>" : "missing") + "</dd>" +
      "<dt>Food</dt><dd>" + (meals ? '<div class="hmeals">' + meals + "</div>" : '<span class="dim">No food recorded</span>') + "</dd>" +
      "<dt>Nutrition</dt><dd>" + nut + "</dd>" +
      "<dt>Workout</dt><dd>" + wk + "</dd>" +
      "<dt>Weight</dt><dd>" + wt + "</dd>" +
      "<dt>Supplements</dt><dd>" + sup + "</dd>" +
      (notes.length ? "<dt>Notes</dt><dd class=\"hnotes\">" + notes.map(esc).join("<br>") + "</dd>" : "") +
      "</dl></button>";
  }

  /* ---------- group cards ---------- */
  function gs(v, label, cls, key) {
    return '<div class="gs' + (cls ? " " + cls : "") + '"' + (key ? ' data-agg="' + key + '"' : "") + '><div class="gv">' + v + '</div><div class="gk">' + label + "</div></div>";
  }
  function avgHtml(a, unit) {
    return a.value === null ? MISS : (a.approx ? "~" : "") + avgNum(a.value) + "<small> " + unit + "</small>";
  }
  function coverText(a) { return "avg of " + a.n + " complete day" + (a.n === 1 ? "" : "s"); }
  function flaggedText(g) {
    const parts = [];
    if (g.partial) parts.push(g.partial + " partial");
    if (g.incomplete) parts.push(g.incomplete + " incomplete");
    return parts.join(", ");
  }

  function foodGroup(gr, tab) {
    const g = agg(gr.list);
    let h = '<div class="gcard" data-group="' + gr.key + '" data-view="' + gr.view + '"><div class="ghead"><span class="glabel">' + esc(groupLabel(gr.key, gr.view)) + '</span><span class="gcount">' + g.recorded + " day" + (g.recorded === 1 ? "" : "s") + " recorded</span></div>";
    h += '<div class="gstats"><div class="gs big" data-agg="kcal"><div class="gv">' + avgHtml(g.kcal, "kcal") + '</div><div class="gk">Avg calories per day · ' + coverText(g.kcal) + "</div></div>" +
      gs(g.completeK ? g.under + " / " + g.completeK : "—", "Complete days at or under " + (DATA.profile.calorie_goal_history ? "that day's goal" : num(DATA.profile.calorie_goal_kcal)), "", "under") + "</div>";
    h += '<div class="gstats three">' +
      gs(avgHtml(g.protein, "g"), "Avg protein · " + g.protein.n + " complete day" + (g.protein.n === 1 ? "" : "s"), "", "protein") +
      gs(avgHtml(g.carbs, "g"), "Avg carbs · " + g.carbs.n + " complete day" + (g.carbs.n === 1 ? "" : "s"), "", "carbs") +
      gs(avgHtml(g.fat, "g"), "Avg fat · " + g.fat.n + " complete day" + (g.fat.n === 1 ? "" : "s"), "", "fat") + "</div>";
    if (tab === "history") {
      h += '<div class="gline" data-agg="sodium">Avg sodium: ' + (g.sodium.value === null ? "missing" : (g.sodium.approx ? "~" : "") + avgNum(g.sodium.value) + " mg") + " (recorded on " + g.sodium.n + " of " + g.complete + " complete days) · avg potassium: " + (g.potassium.value === null ? "missing" : (g.potassium.approx ? "~" : "") + avgNum(g.potassium.value) + " mg") + " (recorded on " + g.potassium.n + " of " + g.complete + ")</div>";
    }
    h += '<div class="gnote" data-agg="coverage">Averages use complete days only' + (g.flagged ? ": " + flaggedText(g) + " day" + (g.flagged === 1 ? "" : "s") + " left out" : "") + "." +
      (g.flagged && g.kcalAll.value !== null ? ' Including those, the avg of all ' + g.kcalAll.n + ' logged days is ' + (g.kcalAll.approx ? "~" : "") + avgNum(g.kcalAll.value) + " kcal, which is low because partial logs miss meals." : "") +
      " ~ marks approximate numbers.</div>";
    if (tab === "history") h += historyGroupExtras(gr, g);
    h += '<button class="gopen" data-drill="' + gr.key + '">Show the ' + g.recorded + " day" + (g.recorded === 1 ? "" : "s") + " ›</button></div>";
    return h;
  }
  function historyGroupExtras(gr, g) {
    const p = DATA.profile;
    let h = '<div class="gline" data-agg="workouts">Workouts done: <b>' + g.done + "</b> · skipped " + g.skipped + " · rest " + g.rest + " · note " + g.note + " · no workout recorded " + g.none + "</div>";
    if (g.weighins.length) {
      const last = g.weighins[g.weighins.length - 1];
      h += '<div class="gline" data-agg="weight">Weigh-ins: ' + g.weighins.map((d) => (d.weight.approx ? "~" : "") + num(d.weight.lb) + " lb (" + fmtShort(d.date) + ")").join(", ") +
        " · latest " + (last.weight.approx ? "~" : "") + num(p.start_weight.lb - last.weight.lb) + " lb lost since " + fmtMD(p.start_weight.date) + ", " + (last.weight.approx ? "~" : "") + num(last.weight.lb - p.weight_goal_lb) + " lb to " + num(p.weight_goal_lb) + " lb goal</div>";
    } else h += '<div class="gline" data-agg="weight">Weigh-ins: none recorded</div>';
    return h;
  }
  function workoutGroup(gr) {
    const g = agg(gr.list);
    let h = '<div class="gcard" data-group="' + gr.key + '" data-view="' + gr.view + '"><div class="ghead"><span class="glabel">' + esc(groupLabel(gr.key, gr.view)) + '</span><span class="gcount">' + g.recorded + " day" + (g.recorded === 1 ? "" : "s") + " recorded</span></div>";
    h += '<div class="gstats"><div class="gs big" data-agg="done"><div class="gv">' + g.done + '</div><div class="gk">Workout' + (g.done === 1 ? "" : "s") + " done</div></div>" +
      gs(String(g.none), "Days with no workout recorded", "", "none") + "</div>";
    h += '<div class="gstats three">' + gs(String(g.skipped), "Skipped", "", "skipped") + gs(String(g.rest), "Rest / not done", "", "rest") + gs(String(g.note), "Note only", "", "note") + "</div>";
    h += '<ul class="wlist">' + gr.list.slice().reverse().map((d) => {
      const w = d.workout;
      return '<li data-date="' + d.date + '"><span>' + fmtFull(d.date) + " · " + (w ? esc(w.title || w.status) + (w.status !== "done" ? ' <span class="spill ' + esc(w.status) + '">' + esc(w.status) + "</span>" : "") : '<span class="wtitle none" style="font-size:12.5px">No workout recorded</span>') + "</span></li>";
    }).join("") + "</ul>";
    h += '<div class="gnote">Only workouts logged as done are counted. Weeks run Monday to Sunday.</div>';
    h += '<button class="gopen" data-drill="' + gr.key + '">Show the ' + g.recorded + " day" + (g.recorded === 1 ? "" : "s") + " ›</button></div>";
    return h;
  }

  /* ---------- controls ---------- */
  function controls(tab) {
    const view = state.view[tab];
    const f = state.filter[tab];
    let h = '<div class="controls"><div class="seg" role="tablist" aria-label="Day, week, month or year">' +
      ["day", "week", "month", "year"].map((v) => '<button role="tab" data-view="' + v + '" class="' + (v === view ? "on" : "") + '" aria-selected="' + (v === view) + '">' + v[0].toUpperCase() + v.slice(1) + "</button>").join("") + "</div>";
    const wkRange = (k) => { const e = addDays(k, 6); const A = parseDate(k), B = parseDate(e); return MON[A.getMonth()] + " " + A.getDate() + "–" + (A.getMonth() !== B.getMonth() ? MON[B.getMonth()] + " " : "") + B.getDate(); };
    h += '<div class="jumpbox">' + (f ? '<div class="jback"><button class="jchip back" data-unfilter="1">‹ All ' + view + 's</button></div>' : '');
    h += '<div class="jgrid jgrid-' + view + '">';
    if (view === "day") {
      const src = f ? groups(f.view).find((g) => g.key === f.key).list : daysAsc();
      groups("week").filter((wk) => !f || wk.list.some((d) => src.includes(d))).forEach((wk) => { h += '<button class="jchip" data-jumpweek="' + wk.key + '">' + wkRange(wk.key) + "</button>"; });
    } else if (view === "week") {
      groups("week").forEach((g) => { h += '<button class="jchip" data-jumpgroup="' + g.key + '">' + wkRange(g.key) + "</button>"; });
    } else {
      groups(view).forEach((g) => { h += '<button class="jchip" data-jumpgroup="' + g.key + '">' + esc(groupShort(g.key, view)) + "</button>"; });
    }
    h += '<button class="jchip jend" data-jump="top">Latest</button><button class="jchip jend" data-jump="bottom">Oldest</button></div>';
    if (view === "day" || view === "week") h += '<div class="jmonths">' + groups("month").map((m) => '<button class="jchip jmonth" data-jumpmonth="' + m.key + '">' + esc(groupShort(m.key, "month")) + "</button>").join("") + "</div>";
    h += "</div></div>";
    return h;
  }

  function listFor(tab) {
    const view = state.view[tab];
    const f = state.filter[tab];
    const row = tab === "food" ? foodRow : tab === "workout" ? workoutRow : historyCard;
    if (f) {
      const gr = groups(f.view).find((g) => g.key === f.key);
      const list = gr.list.slice().reverse();
      return '<div class="listmeta" data-filter="' + f.key + '">' + esc(groupLabel(f.key, f.view)) + " · " + list.length + " day" + (list.length === 1 ? "" : "s") + " · newest first</div>" +
        list.map(row).join("");
    }
    if (view === "day") {
      const list = daysDesc();
      let h = '<div class="listmeta">' + list.length + " days · newest first</div>";
      let lastWeek = null;
      list.forEach((d) => {
        const wk = weekStart(d.date);
        if (wk !== lastWeek) { h += '<div class="listmeta weeksep" id="' + tab + "-wk-" + wk + '" style="margin-top:12px;color:var(--navy)">' + esc(groupLabel(wk, "week")) + "</div>"; lastWeek = wk; }
        h += row(d);
      });
      return h;
    }
    const gs2 = groups(view);
    return '<div class="listmeta">' + gs2.length + " " + view + (gs2.length === 1 ? "" : "s") + " · newest first</div>" +
      gs2.map((g) => '<div id="' + tab + "-g-" + g.key + '">' + (tab === "workout" ? workoutGroup(g) : foodGroup(g, tab)) + "</div>").join("");
  }

  /* ---------- tabs ---------- */
  function renderHome() {
    const list = daysAsc();
    const day = list[list.length - 1];
    const p = DATA.profile;
    const t = day.totals || {};
    const goal = goalFor(day.date);
    const all = agg(list);
    const wts = list.filter((d) => d.weight && isNum(d.weight.lb));
    const lastW = wts[wts.length - 1];
    const diff = isNum(t.kcal) ? t.kcal - goal : null;
    const scaleMax = Math.max(goal * 1.6, isNum(t.kcal) ? t.kcal * 1.05 : 0);
    const pct = isNum(t.kcal) ? Math.min(100, (t.kcal / scaleMax) * 100) : 0;
    const w = day.workout;

    let h = '<div class="chead"><h2>Summary</h2></div>';
    h += '<div class="hero" data-date="' + day.date + '"><div class="hdate"><span>Latest day · ' + fmtFull(day.date) + "</span>" + flagHtml(t) + "</div>" +
      '<div class="hk" data-home="kcal">' + (isNum(t.kcal) ? (t.approx ? "~" : "") + num(t.kcal) : "missing") + '<small> kcal</small></div>' +
      '<div class="hgoal">' + (diff === null ? "Calorie goal about " + num(goal) : num(Math.abs(diff)) + (diff > 0 ? " over" : " under") + " the " + num(goal) + " kcal goal") + (isFlagged(t) ? " · " + esc(t.status) + " log" : "") + "</div>" +
      '<div class="hbar"><i class="' + (diff > 0 ? "over" : "") + '" style="width:' + pct.toFixed(1) + '%"></i><span class="goalmark" style="left:' + ((goal / scaleMax) * 100).toFixed(1) + '%"></span></div>' +
      '<div class="hscale"><span>0</span><span>goal ' + num(goal) + "</span></div>" +
      (t.note ? '<div class="hnote">' + esc(t.note) + "</div>" : "") + "</div>";
    h += '<div class="macros3">' +
      gs(isNum(t.protein_g) ? (t.approx ? "~" : "") + num(t.protein_g) + "<small> g</small>" : MISS, "Protein", "", "h-protein").replace('class="gs"', 'class="gs stat"') +
      gs(isNum(t.carbs_g) ? (t.approx ? "~" : "") + num(t.carbs_g) + "<small> g</small>" : MISS, "Carbs", "", "h-carbs") +
      gs(isNum(t.fat_g) ? (t.approx ? "~" : "") + num(t.fat_g) + "<small> g</small>" : MISS, "Fat", "", "h-fat") + "</div>";
    const s = workoutSummaryText(day);
    h += '<div class="quick">' +
      '<button class="qbtn" data-open="workout" data-date="' + day.date + '"><div class="qk">Workout · ' + fmtShort(day.date) + '</div><div class="qv">' + esc(s.title) + '</div><div class="ql">See workout ›</div></button>' +
      '<button class="qbtn" data-open="food" data-date="' + day.date + '"><div class="qk">Food · ' + fmtShort(day.date) + '</div><div class="qv">' + (day.meals || []).length + ' food items logged</div><div class="ql">See meals ›</div></button></div>';
    if (w && w.status === "done" && w.burn) h += '<div class="small-note">Workout burn: about ' + num(w.burn.low) + "–" + num(w.burn.high) + " kcal · " + esc(w.burn.label) + ". Not subtracted from food.</div>";

    h += '<div class="sechead"><h2>Weight</h2><span class="seccount">' + wts.length + " weigh-ins</span></div><div class=\"block\">";
    if (lastW) {
      h += '<div class="wbig" data-home="weight">' + (lastW.weight.approx ? "~" : "") + num(lastW.weight.lb) + ' <small>lb</small></div><div class="small-note">Last weigh-in: ' + fmtFull(lastW.date) + (lastW.weight.note ? " · " + esc(lastW.weight.note) : "") + "</div>" +
        '<div class="wrow"><div><b data-home="lost">' + (lastW.weight.approx || p.start_weight.approx ? "~" : "") + num(p.start_weight.lb - lastW.weight.lb) + ' lb</b><span>lost since ' + fmtFull(p.start_weight.date) + " (" + num(p.start_weight.lb) + ' lb)</span></div>' +
        '<div><b data-home="togoal">' + (lastW.weight.approx ? "~" : "") + num(lastW.weight.lb - p.weight_goal_lb) + ' lb</b><span>to goal of ' + num(p.weight_goal_lb) + " lb</span></div></div>";
    } else h += '<div class="missing">No weigh-in recorded.</div>';
    h += "</div>";

    h += '<div class="sechead"><h2>So far</h2><span class="seccount">' + fmtMD(list[0].date) + " – " + fmtMD(day.date) + ", " + day.date.slice(0, 4) + '</span></div><div class="tline">' +
      '<div data-home="days"><b>' + all.recorded + '</b><span>days recorded' + (all.flagged ? " · " + flaggedText(all) + " (" + all.flagged + ")" : "") + "</span></div>" +
      '<div data-home="avgkcal"><b>' + (all.kcal.value === null ? "missing" : (all.kcal.approx ? "~" : "") + avgNum(all.kcal.value)) + '</b><span>avg kcal per day · avg of ' + all.kcal.n + " complete days" + (all.flagged ? "; partial/incomplete left out" : "") + "</span></div>" +
      '<div data-home="avgprotein"><b>' + (all.protein.value === null ? "missing" : (all.protein.approx ? "~" : "") + avgNum(all.protein.value) + " g") + '</b><span>avg protein per day · avg of ' + all.protein.n + " complete days</span></div>" +
      '<div data-home="under"><b>' + all.under + " / " + all.completeK + '</b><span>complete days at or under ' + (p.calorie_goal_history ? "that day's goal" : num(goal) + " kcal") + "</span></div>" +
      '<div data-home="workouts"><b>' + all.done + "</b><span>workouts logged as done</span></div></div>";
    if (p.shoulder_note && day.date >= "2026-12-22") h += '<div class="small-note shoulder">' + esc(p.shoulder_note) + "</div>";
    h += '<div class="sechead"><h2>Go to</h2></div><div class="links3"><button data-goto="food">Food ›</button><button data-goto="workout">Workout ›</button><button data-goto="history">History ›</button></div>';
    $("#tab-home").innerHTML = h;
  }

  function renderList(tab) {
    const titles = { food: "Food", workout: "Workout", history: "History" };
    $("#tab-" + tab).innerHTML = '<div class="chead"><h2>' + titles[tab] + "</h2></div>" + controls(tab) + listFor(tab);
    bindList(tab);
  }

  function renderTab(tab) {
    if (tab === "home") renderHome(); else renderList(tab);
    bindCommon($("#tab-" + tab));
    if (window.MuscleGuide) window.MuscleGuide.onRender(tab);
  }

  function showTab(tab, keepScroll) {
    state.tab = tab;
    ["home", "food", "workout", "history"].forEach((t) => { $("#tab-" + t).hidden = t !== tab; });
    $$(".bottomnav button").forEach((b) => { if (b.dataset.tab === tab) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    renderTab(tab);
    if (!keepScroll) window.scrollTo(0, 0);
    writeHash();
  }

  function writeHash() {
    let h = state.tab;
    if (state.tab !== "home") {
      h += "/" + state.view[state.tab];
      const f = state.filter[state.tab];
      if (f) h += "/" + f.view + ":" + f.key;
    }
    if (sheet) h += "/open-" + sheet.kind + ":" + sheet.date;
    try { history.replaceState(null, "", "#" + h); } catch (e) { /* preview frames can block URL changes */ }
  }

  function scrollToId(id) {
    const el = document.getElementById(id);
    if (!el) return;
    const ctl = $(".controls", $("#tab-" + state.tab));
    const off = ctl ? ctl.offsetHeight + 6 : 0;
    window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - off));
  }

  function bindCommon(root) {
    $$("[data-open]", root).forEach((b) => { b.addEventListener("click", () => openSheet(b.dataset.open, b.dataset.date, b)); });
    $$("[data-goto]", root).forEach((b) => { b.onclick = () => showTab(b.dataset.goto); });
  }

  function bindList(tab) {
    const root = $("#tab-" + tab);
    $$(".seg button", root).forEach((b) => {
      b.onclick = () => { state.view[tab] = b.dataset.view; state.filter[tab] = null; renderTab(tab); window.scrollTo(0, 0); writeHash(); };
    });
    $$("[data-drill]", root).forEach((b) => {
      b.onclick = () => { state.filter[tab] = { view: state.view[tab], key: b.dataset.drill }; state.view[tab] = "day"; renderTab(tab); window.scrollTo(0, 0); writeHash(); };
    });
    $$("[data-unfilter]", root).forEach((b) => {
      b.onclick = () => { state.view[tab] = state.filter[tab].view; state.filter[tab] = null; renderTab(tab); window.scrollTo(0, 0); writeHash(); };
    });
    $$("[data-jumpweek]", root).forEach((b) => { b.onclick = () => scrollToId(tab + "-wk-" + b.dataset.jumpweek); });
    $$("[data-jumpgroup]", root).forEach((b) => { b.onclick = () => scrollToId(tab + "-g-" + b.dataset.jumpgroup); });
    $$("[data-jumpmonth]", root).forEach((b) => {
      b.onclick = () => {
        if (state.view[tab] === "month" && !state.filter[tab]) return scrollToId(tab + "-g-" + b.dataset.jumpmonth);
        const first = daysAsc().find((d) => d.date.slice(0, 7) === b.dataset.jumpmonth);
        if (state.view[tab] !== "day" || state.filter[tab]) { state.view[tab] = "day"; state.filter[tab] = null; renderTab(tab); }
        const el = first && $('.drow[data-date="' + first.date + '"]', root);
        if (el) { const ctl = $(".controls", root); window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - (ctl ? ctl.offsetHeight + 30 : 0))); }
      };
    });
    $$("[data-jump]", root).forEach((b) => {
      b.onclick = () => { if (b.dataset.jump === "top") window.scrollTo(0, 0); else window.scrollTo(0, document.documentElement.scrollHeight); };
    });
  }

  /* ---------- slide-out sheet ---------- */
  function factRow(label, v, unit, prefix) {
    const has = isNum(v);
    return '<div class="fr"><span class="fl">' + label + '</span><span class="fv' + (has ? "" : " miss") + '">' +
      (has ? (prefix ? esc(prefix) + " " : "") + num(v) + " " + unit : "missing") + "</span></div>";
  }
  function mealItem(m, date, i) {
    const kcal = isNum(m.kcal) ? (m.approx ? "~" : "") + num(m.kcal) + "<small> kcal</small>" : MISS;
    const time = m.time ? esc(m.time) : '<span class="notime">no time</span>';
    const facts = [
      factRow("Calories", m.kcal, "kcal", m.approx && isNum(m.kcal) ? "about" : ""),
      factRow("Protein", m.protein_g, "g", m.approx ? "~" : ""),
      factRow("Carbs", m.carbs_g, "g", m.approx ? "~" : ""),
      factRow("Fat", m.fat_g, "g", m.approx ? "~" : ""),
      factRow("Sodium", m.sodium_mg, "mg", m.sodium_note || (m.approx ? "~" : "")),
      factRow("Fiber", m.fiber_g, "g", (m.fiber_approx != null ? m.fiber_approx : m.approx) ? "~" : ""),
      factRow("Sugar", m.sugar_g, "g", (m.sugar_approx != null ? m.sugar_approx : m.approx) ? "~" : ""),
      factRow("Potassium", m.potassium_mg, "mg", m.potassium_note || (m.approx ? "~" : "")),
    ].join("");
    return '<li class="tl"><div class="tltime">' + time + '</div><div class="tldot" aria-hidden="true"></div>' +
      '<details class="mealx" data-id="' + date + "#" + i + '"><summary><span class="mslot">' + esc(m.slot || "Meal") + '</span><span class="mkcal">' + kcal + '</span><span class="mname">' + esc(m.name) + '</span><span class="chev" aria-hidden="true"></span></summary>' +
      '<div class="nf"><div class="nfhead">Nutrition facts</div>' + facts + (m.note ? '<div class="mnote">' + esc(m.note) + "</div>" : "") + "</div></details></li>";
  }
  function foodDetail(d) {
    const t = d.totals || {};
    let h = '<div class="block"><div class="blocktitle">Meals <span class="hint">tap a meal for its nutrition facts</span></div>' +
      '<ol class="timeline">' + ((d.meals || []).length ? d.meals.map((m, i) => mealItem(m, d.date, i)).join("") : '<li class="missing">No food recorded.</li>') + "</ol>" +
      '<div class="daytotals"><div class="nfhead">Day totals' + flagHtml(t) + "</div>" +
      factRow("Calories", t.kcal, "kcal", t.approx && isNum(t.kcal) ? "about" : "") +
      factRow("Protein", t.protein_g, "g", t.approx ? "~" : "") +
      factRow("Carbs", t.carbs_g, "g", t.approx ? "~" : "") +
      factRow("Fat", t.fat_g, "g", t.approx ? "~" : "") +
      factRow("Sodium", t.sodium_mg, "mg", t.sodium_note || (t.approx ? "~" : "")) +
      factRow("Potassium", t.potassium_mg, "mg", t.potassium_note || (t.approx ? "~" : "")) +
      factRow("Fiber", t.fiber_g, "g", t.fiber_note || (t.fiber_approx ? "~" : "")) + factRow("Sugar", t.sugar_g, "g", t.sugar_note || (t.sugar_approx ? "~" : "")) +
      (isNum(t.kcal) ? '<div class="mnote">' + goalText(t, d.date) + " of about " + num(goalFor(d.date)) + " kcal.</div>" : "") +
      '<div class="mnote">~ marks the bots\' approximate / high-end numbers. "missing" means it wasn\'t recorded.</div></div>' +
      (t.note ? '<div class="note-box">' + esc(t.note) + "</div>" : "") + "</div>";
    h += (d.notes || []).map((n) => '<div class="note-box">' + esc(n) + "</div>").join("");
    h += '<div class="small-note">Source: ' + esc((d.sources || []).join(" + ")) + "</div>";
    return h;
  }
  function workoutDetail(d) {
    const w = d.workout;
    const p = DATA.profile;
    let h = '<div class="block"><div class="blocktitle">Workout' + (w && w.title ? ' <span class="bt2">· ' + esc(w.title) + "</span>" : "") + '<span class="spillwrap">' + (w ? statusPill(w) : statusPill(null)) + "</span></div>";
    if (!w) h += '<div class="missing">No workout recorded for ' + fmtFull(d.date) + ".</div>";
    else {
      if (w.duration) h += '<div class="dur">Duration: ' + esc(w.duration) + "</div>";
      else if (w.status === "done") h += '<div class="dur">Duration: missing</div>';
      const items = w.items || [];
      const sauna = items.filter((it) => /sauna/i.test(it.name));
      const ex = items.filter((it) => !/sauna/i.test(it.name));
      if (ex.length) h += '<ul class="wk">' + ex.map((it) => '<li><span class="wn">' + esc(it.name) + "</span>" + (it.detail ? '<span class="wd">' + esc(it.detail) + "</span>" : "") + "</li>").join("") + "</ul>";
      else if (w.status === "done") h += '<div class="missing">No exercises listed.</div>';
      if (sauna.length) h += '<div class="gline">Sauna: ' + sauna.map((s) => esc(s.detail || "recorded")).join(", ") + "</div>";
      else if (w.status === "done") h += '<div class="gline">Sauna: not recorded</div>';
      if (w.burn) {
        const b = w.burn;
        h += '<div class="small-note">Burn: about ' + num(b.low) + "–" + num(b.high) + " kcal" + (isNum(b.mid) ? " (about " + num(b.mid) + ")" : "") + " · " + esc(b.label || "estimate") + ". Estimate only, not subtracted from food.</div>";
      }
      (w.notes || []).forEach((n) => { h += '<div class="small-note">' + esc(n) + "</div>"; });
    }
    if (p.shoulder_note && d.date >= "2026-12-22") h += '<div class="small-note shoulder">' + esc(p.shoulder_note) + "</div>";
    h += "</div>";
    return h;
  }
  function weightDetail(d) {
    const list = daysAsc();
    const p = DATA.profile;
    const upTo = list.filter((x) => x.weight && isNum(x.weight.lb) && x.date <= d.date);
    const last = upTo[upTo.length - 1];
    let h = '<div class="block"><div class="blocktitle">Weight</div>';
    if (d.weight && isNum(d.weight.lb)) {
      h += '<div class="wbig">' + (d.weight.approx ? "~" : "") + num(d.weight.lb) + " <small>lb</small></div>";
      if (d.weight.note) h += '<div class="small-note">' + esc(d.weight.note) + "</div>";
    } else {
      h += '<div class="missing">No weigh-in recorded this day.</div>';
      if (last) h += '<div class="small-note">Last recorded: ' + (last.weight.approx ? "about " : "") + num(last.weight.lb) + " lb on " + fmtFull(last.date) + ".</div>";
    }
    if (last) h += '<div class="wrow"><div><b>' + (last.weight.approx || p.start_weight.approx ? "~" : "") + num(p.start_weight.lb - last.weight.lb) + ' lb</b><span>lost since ' + fmtMD(p.start_weight.date) + " (" + num(p.start_weight.lb) + ' lb)</span></div>' +
      '<div><b>' + (last.weight.approx ? "~" : "") + num(last.weight.lb - p.weight_goal_lb) + ' lb</b><span>to goal of ' + num(p.weight_goal_lb) + " lb</span></div></div>";
    return h + "</div>";
  }
  function suppsDetail(d) {
    const s = d.supplements || [];
    return '<div class="block"><div class="blocktitle">Supplements</div>' + (s.length ? '<ul class="sup">' + s.map((x) => '<li><span class="sn">' + esc(x.name) + (x.detail ? '<span class="sd2">' + esc(x.detail) + "</span>" : "") + (x.note ? '<span class="sd2">' + esc(x.note) + "</span>" : "") + '</span><span class="pill ' + (x.status === "taken" ? "taken" : "") + '">' + esc(x.status) + "</span></li>").join("") + "</ul>" : '<div class="missing">None logged for this day.</div>') + "</div>";
  }

  function sheetContent(kind, d) {
    if (kind === "food") return foodDetail(d) + '<div class="xlinks"><button data-switch="workout">Workout this day ›</button><button data-switch="history">Full day ›</button></div>';
    if (kind === "workout") return workoutDetail(d) + '<div class="xlinks"><button data-switch="food">Food this day ›</button><button data-switch="history">Full day ›</button></div>';
    return foodDetail(d) + workoutDetail(d) + weightDetail(d) + suppsDetail(d);
  }

  function renderSheet() {
    const d = byDate(sheet.date);
    const list = daysAsc();
    const i = list.findIndex((x) => x.date === sheet.date);
    $("#sheetkind").textContent = { food: "Food · day details", workout: "Workout · day details", history: "History · full day" }[sheet.kind];
    $("#sheetdate").textContent = fmtFull(d.date);
    $("#sheetbody").innerHTML = '<div data-sheet-date="' + d.date + '" data-sheet-kind="' + sheet.kind + '">' + sheetContent(sheet.kind, d) + "</div>";
    $("#sheetbody").scrollTop = 0;
    $("#sheetprev").disabled = i <= 0;
    $("#sheetnext").disabled = i >= list.length - 1;
    $("#sheetpos").textContent = (list.length - i) + " of " + list.length + " (newest first)";
    $$("[data-switch]", $("#sheetbody")).forEach((b) => { b.onclick = () => { sheet.kind = b.dataset.switch; renderSheet(); writeHash(); }; });
  }

  function openSheet(kind, date, opener) {
    if (!byDate(date)) return;
    const wasOpen = !!sheet;
    sheet = { kind, date, opener: opener || (sheet && sheet.opener) || null };
    renderSheet();
    const sc = $("#scrim"), sh = $("#sheet");
    sc.hidden = false; sh.hidden = false;
    document.body.classList.add("sheetopen");
    requestAnimationFrame(() => { sc.classList.add("show"); sh.classList.add("show"); });
    if (!wasOpen) $("#sheetclose").focus({ preventScroll: true });
    writeHash();
  }
  function closeSheet() {
    if (!sheet) return;
    const sc = $("#scrim"), sh = $("#sheet");
    const opener = sheet.opener;
    sheet = null;
    sc.classList.remove("show"); sh.classList.remove("show");
    document.body.classList.remove("sheetopen");
    setTimeout(() => { if (!sheet) { sc.hidden = true; sh.hidden = true; } }, 270);
    if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    writeHash();
  }
  /* ---------- swipe down to close the slide-out ---------- */
  (function enableSwipeDown() {
    const sh = $("#sheet"), body = $("#sheetbody"), top = $(".sheettop");
    if (!sh || !top) return;
    let startY = 0, startX = 0, dy = 0, active = false, decided = false, fromBody = false, startT = 0;
    function begin(y, x, isBody) {
      if (!sheet) return;
      startY = y; startX = x; dy = 0; active = true; decided = !isBody; fromBody = isBody; startT = performance.now();
    }
    // returns true when the drag owns this move and the page should not scroll
    function move(y, x) {
      if (!active) return false;
      const my = y - startY, mx = x - startX;
      if (!decided) {
        if (Math.abs(my) < 8 && Math.abs(mx) < 8) return false;
        if (my > 0 && Math.abs(my) > Math.abs(mx) && body.scrollTop <= 0) decided = true;
        else { active = false; return false; }
      }
      dy = Math.max(0, my);
      sh.style.transition = "none";
      sh.style.transform = "translate(-50%, " + dy + "px)";
      return true;
    }
    function end() {
      if (!active) return;
      active = false;
      const moved = decided ? dy : 0;
      const dt = performance.now() - startT;
      const fast = moved > 40 && dt < 350 && moved / dt > 0.45;
      sh.style.transition = "";
      sh.style.transform = "";
      if (moved > 80 || fast) closeSheet();
    }
    // Touch (phones): touch events keep coming even while the details can scroll
    top.addEventListener("touchstart", (e) => { if (e.target.closest("button")) return; const t = e.touches[0]; begin(t.clientY, t.clientX, false); }, { passive: true });
    body.addEventListener("touchstart", (e) => { const t = e.touches[0]; begin(t.clientY, t.clientX, true); }, { passive: true });
    function tmove(e) { const t = e.touches[0]; if (move(t.clientY, t.clientX) && e.cancelable) e.preventDefault(); }
    top.addEventListener("touchmove", tmove, { passive: false });
    body.addEventListener("touchmove", tmove, { passive: false });
    function cancel() {
      // iPhone can cancel a touch when it takes over scrolling; still close if the panel was pulled far enough
      if (!active) return;
      const moved = decided ? dy : 0;
      active = false;
      sh.style.transition = "";
      sh.style.transform = "";
      if (moved > 80) closeSheet();
    }
    top.addEventListener("touchend", end); top.addEventListener("touchcancel", cancel);
    body.addEventListener("touchend", end); body.addEventListener("touchcancel", cancel);
    // Mouse (computer)
    let pid = null;
    top.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" || e.button !== 0 || e.target.closest("button")) return; pid = e.pointerId; begin(e.clientY, e.clientX, false); });
    body.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" || e.button !== 0) return; pid = e.pointerId; begin(e.clientY, e.clientX, true); });
    window.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && e.pointerId === pid) move(e.clientY, e.clientX); });
    window.addEventListener("pointerup", (e) => { if (e.pointerType === "mouse" && e.pointerId === pid) { pid = null; end(); } });
  })();

  function stepSheet(dir) {
    if (!sheet) return;
    const list = daysAsc();
    const i = list.findIndex((x) => x.date === sheet.date) + dir;
    if (i < 0 || i >= list.length) return;
    sheet.date = list[i].date;
    renderSheet();
    writeHash();
  }

  /* ---------- start ---------- */
  async function load() {
    if (window.__HEALTH_DATA__) return window.__HEALTH_DATA__;
    const r = await fetch("data/health.json", { cache: "no-store" });
    return r.json();
  }

  load().then((data) => {
    DATA = data;
    const list = daysAsc();
    $("#csub").textContent = "Tony · " + fmtMD(list[0].date) + " – " + fmtMD(list[list.length - 1].date) + ", " + list[0].date.slice(0, 4);
    $("#cfoot").textContent = "Private · not published";
    $$(".bottomnav button").forEach((b) => { b.onclick = () => { if (sheet) closeSheet(); showTab(b.dataset.tab); }; });
    $("#sheetclose").onclick = closeSheet;
    $("#scrim").onclick = closeSheet;
    $("#sheetprev").onclick = () => stepSheet(-1);
    $("#sheetnext").onclick = () => stepSheet(1);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && sheet) closeSheet(); });

    // hash: #food/week , #history/day/week:2026-12-07 , #food/day/open-food:2026-12-23
    const parts = location.hash.replace(/^#/, "").split("/").filter(Boolean);
    let tab = ["home", "food", "workout", "history"].includes(parts[0]) ? parts[0] : "home";
    let open = null;
    parts.slice(1).forEach((p) => {
      if (["day", "week", "month", "year"].includes(p)) state.view[tab] = p;
      const m = p.match(/^(week|month|year):(.+)$/);
      if (m) state.filter[tab] = { view: m[1], key: m[2] };
      const o = p.match(/^open-(food|workout|history):(\d{4}-\d{2}-\d{2})$/);
      if (o) open = { kind: o[1], date: o[2] };
    });
    ["home", "food", "workout", "history"].forEach((t) => renderTab(t));
    showTab(tab);
    if (open && byDate(open.date)) openSheet(open.kind, open.date, $('.drow[data-date="' + open.date + '"]', $("#tab-" + tab)));
    window.__healthCReady = true;
  }).catch((e) => {
    $("#cmain").innerHTML = '<div class="note-box">Could not load data/health.json: ' + esc(e.message) + "</div>";
    console.error(e);
  });
})();
