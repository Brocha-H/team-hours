/* ========================================================================
   Team Hours — app logic
   Backend: Supabase (auth + Postgres). Config comes from config.js.
   ======================================================================== */

(function () {
  "use strict";

  // ---- Boot / config check -------------------------------------------------
  const cfg = window.APP_CONFIG || {};
  const configured =
    cfg.SUPABASE_URL &&
    cfg.SUPABASE_ANON_KEY &&
    !cfg.SUPABASE_URL.includes("YOUR_") &&
    !cfg.SUPABASE_ANON_KEY.includes("YOUR_");

  if (!configured) {
    document.getElementById("config-warning").classList.remove("hidden");
    return; // Stop: nothing works without Supabase.
  }

  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

  // ---- Element helpers -----------------------------------------------------
  const $ = (id) => document.getElementById(id);
  const authScreen = $("auth-screen");
  const mainScreen = $("main-screen");

  // App state
  let me = null;            // current auth user
  let myName = "";          // display name
  let entries = [];         // all visible entries
  let profiles = {};        // user_id -> name
  let running = null;       // the current open (clocked-in) entry, if any
  let tick = null;          // interval for the live timer
  let range = "week";
  let whoFilter = "all";

  // ===========================================================================
  // AUTH
  // ===========================================================================
  let authMode = "signin";

  document.querySelectorAll("[data-authtab]").forEach((t) =>
    t.addEventListener("click", () => {
      authMode = t.dataset.authtab;
      document.querySelectorAll("[data-authtab]").forEach((x) =>
        x.classList.toggle("active", x === t)
      );
      $("name-field").classList.toggle("hidden", authMode !== "signup");
      $("auth-submit").textContent = authMode === "signup" ? "Create account" : "Sign in";
      $("auth-password").autocomplete = authMode === "signup" ? "new-password" : "current-password";
      setAuthMsg("");
    })
  );

  $("auth-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("auth-email").value.trim();
    const password = $("auth-password").value;
    const name = $("auth-name").value.trim();
    $("auth-submit").disabled = true;
    setAuthMsg("");

    try {
      if (authMode === "signup") {
        if (!name) { setAuthMsg("Please enter your name.", "err"); return; }
        const { data, error } = await sb.auth.signUp({
          email, password,
          options: { data: { full_name: name } },
        });
        if (error) throw error;
        if (!data.session) {
          setAuthMsg("Account created. Check your email to confirm, then sign in.", "ok");
          return;
        }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      setAuthMsg(err.message || "Something went wrong.", "err");
    } finally {
      $("auth-submit").disabled = false;
    }
  });

  $("signout-btn").addEventListener("click", () => sb.auth.signOut());

  function setAuthMsg(text, kind) {
    const el = $("auth-msg");
    el.textContent = text;
    el.className = "msg" + (kind ? " " + kind : "");
  }

  // React to login / logout
  sb.auth.onAuthStateChange((_event, session) => {
    if (session && session.user) {
      me = session.user;
      onSignedIn();
    } else {
      me = null;
      if (tick) clearInterval(tick);
      authScreen.classList.remove("hidden");
      mainScreen.classList.add("hidden");
    }
  });

  async function onSignedIn() {
    myName = (me.user_metadata && me.user_metadata.full_name) || me.email;
    $("who").textContent = myName;
    authScreen.classList.add("hidden");
    mainScreen.classList.remove("hidden");
    await ensureProfile();
    await loadEntries();
    subscribeRealtime();
  }

  // Make sure a profile row exists (so names show for everyone).
  async function ensureProfile() {
    await sb.from("profiles").upsert(
      { id: me.id, full_name: myName },
      { onConflict: "id" }
    );
  }

  // ===========================================================================
  // DATA
  // ===========================================================================
  async function loadEntries() {
    const [{ data: ents, error: e1 }, { data: profs }] = await Promise.all([
      sb.from("time_entries").select("*").order("started_at", { ascending: false }),
      sb.from("profiles").select("id, full_name"),
    ]);
    if (e1) { console.error(e1); return; }
    profiles = {};
    (profs || []).forEach((p) => (profiles[p.id] = p.full_name));
    entries = ents || [];
    running = entries.find((x) => x.user_id === me.id && !x.ended_at) || null;
    render();
  }

  function subscribeRealtime() {
    sb.channel("entries")
      .on("postgres_changes", { event: "*", schema: "public", table: "time_entries" },
        () => loadEntries())
      .subscribe();
  }

  // ===========================================================================
  // LIVE TIMER
  // ===========================================================================
  $("clock-btn").addEventListener("click", async () => {
    if (running) {
      // Clock out
      const { error } = await sb.from("time_entries")
        .update({ ended_at: new Date().toISOString() })
        .eq("id", running.id);
      if (error) return alert(error.message);
    } else {
      // Clock in
      const { error } = await sb.from("time_entries").insert({
        user_id: me.id,
        started_at: new Date().toISOString(),
        ended_at: null,
        project: $("timer-project").value.trim() || null,
        note: $("timer-note").value.trim() || null,
      });
      if (error) return alert(error.message);
      $("timer-project").value = "";
      $("timer-note").value = "";
    }
    await loadEntries();
  });

  function renderTimer() {
    const btn = $("clock-btn");
    const disp = $("timer-display");
    const since = $("timer-since");
    if (tick) clearInterval(tick);

    if (running) {
      btn.textContent = "Clock out";
      btn.classList.add("clocked");
      const start = new Date(running.started_at);
      const update = () => {
        const secs = Math.floor((Date.now() - start.getTime()) / 1000);
        disp.textContent = fmtClock(secs);
      };
      update();
      tick = setInterval(update, 1000);
      since.textContent =
        "Started " + start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) +
        (running.project ? " · " + running.project : "");
    } else {
      btn.textContent = "Clock in";
      btn.classList.remove("clocked");
      disp.textContent = "00:00:00";
      since.textContent = "";
    }
  }

  // ===========================================================================
  // MANUAL ENTRY
  // ===========================================================================
  (function initManualDefaults() {
    $("m-date").value = new Date().toISOString().slice(0, 10);
  })();

  $("manual-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const date = $("m-date").value;
    const start = $("m-start").value;
    const end = $("m-end").value;
    const hours = parseFloat($("m-hours").value);
    const msg = $("manual-msg");
    msg.className = "msg";

    if (!date) { msg.textContent = "Pick a date."; msg.classList.add("err"); return; }

    let started_at, ended_at;
    if (start && end) {
      started_at = new Date(`${date}T${start}`);
      ended_at = new Date(`${date}T${end}`);
      if (ended_at <= started_at) ended_at.setDate(ended_at.getDate() + 1); // overnight
    } else if (!isNaN(hours) && hours > 0) {
      // Record as a block starting at 09:00 local on that date.
      started_at = new Date(`${date}T09:00`);
      ended_at = new Date(started_at.getTime() + hours * 3600 * 1000);
    } else {
      msg.textContent = "Enter start + end times, or a total hours value.";
      msg.classList.add("err");
      return;
    }

    const { error } = await sb.from("time_entries").insert({
      user_id: me.id,
      started_at: started_at.toISOString(),
      ended_at: ended_at.toISOString(),
      project: $("m-project").value.trim() || null,
      note: $("m-note").value.trim() || null,
    });
    if (error) { msg.textContent = error.message; msg.classList.add("err"); return; }

    e.target.reset();
    $("m-date").value = new Date().toISOString().slice(0, 10);
    msg.textContent = "Added ✓";
    msg.classList.add("ok");
    await loadEntries();
  });

  // ===========================================================================
  // DELETE
  // ===========================================================================
  async function deleteEntry(id) {
    if (!confirm("Delete this entry?")) return;
    const { error } = await sb.from("time_entries").delete().eq("id", id);
    if (error) return alert(error.message);
    await loadEntries();
  }

  // ===========================================================================
  // FILTERS
  // ===========================================================================
  document.querySelectorAll("#range-seg .seg-btn").forEach((b) =>
    b.addEventListener("click", () => {
      range = b.dataset.range;
      setActive("#range-seg", b);
      render();
    })
  );
  document.querySelectorAll("#who-seg .seg-btn").forEach((b) =>
    b.addEventListener("click", () => {
      whoFilter = b.dataset.who;
      setActive("#who-seg", b);
      render();
    })
  );
  function setActive(sel, btn) {
    document.querySelectorAll(sel + " .seg-btn").forEach((x) =>
      x.classList.toggle("active", x === btn)
    );
  }

  function rangeStart() {
    const now = new Date();
    if (range === "week") {
      const d = new Date(now);
      const day = (d.getDay() + 6) % 7; // Monday = 0
      d.setDate(d.getDate() - day);
      d.setHours(0, 0, 0, 0);
      return d;
    }
    if (range === "month") return new Date(now.getFullYear(), now.getMonth(), 1);
    return new Date(0);
  }

  function visibleEntries() {
    const start = rangeStart();
    return entries.filter((e) => {
      if (whoFilter === "me" && e.user_id !== me.id) return false;
      return new Date(e.started_at) >= start;
    });
  }

  // ===========================================================================
  // RENDER
  // ===========================================================================
  function render() {
    renderTimer();
    const list = visibleEntries();
    renderSummary(list);
    renderTable(list);
  }

  function entryHours(e) {
    if (!e.ended_at) return (Date.now() - new Date(e.started_at).getTime()) / 3600000;
    return (new Date(e.ended_at) - new Date(e.started_at)) / 3600000;
  }

  function renderSummary(list) {
    const byPerson = {};
    let total = 0;
    list.forEach((e) => {
      const h = entryHours(e);
      total += h;
      byPerson[e.user_id] = (byPerson[e.user_id] || 0) + h;
    });
    const row = $("summary");
    row.innerHTML = "";

    const totalCard = document.createElement("div");
    totalCard.className = "stat total";
    totalCard.innerHTML = `<div class="stat-name">Total${whoFilter === "me" ? " (you)" : " (team)"}</div>
      <div class="stat-hours">${fmtHours(total)}</div>`;
    row.appendChild(totalCard);

    Object.keys(byPerson)
      .sort((a, b) => byPerson[b] - byPerson[a])
      .forEach((uid) => {
        const c = document.createElement("div");
        c.className = "stat";
        c.innerHTML = `<div class="stat-name">${esc(nameFor(uid))}</div>
          <div class="stat-hours">${fmtHours(byPerson[uid])}</div>`;
        row.appendChild(c);
      });
  }

  function renderTable(list) {
    const body = $("entries-body");
    body.innerHTML = "";
    $("entries-empty").classList.toggle("hidden", list.length > 0);

    list.forEach((e) => {
      const tr = document.createElement("tr");
      const s = new Date(e.started_at);
      const en = e.ended_at ? new Date(e.ended_at) : null;
      const mine = e.user_id === me.id;
      tr.innerHTML = `
        <td>${esc(nameFor(e.user_id))}${mine ? "" : ""}</td>
        <td>${s.toLocaleDateString([], { month: "short", day: "numeric" })}</td>
        <td>${s.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</td>
        <td>${en ? en.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                  : '<span class="running-badge">running…</span>'}</td>
        <td class="num">${en ? fmtHours(entryHours(e)) : "—"}</td>
        <td>${e.project ? `<span class="pill">${esc(e.project)}</span>` : ""}</td>
        <td>${esc(e.note || "")}</td>
        <td class="row-actions">${mine ? `<button title="Delete" data-del="${e.id}">✕</button>` : ""}</td>`;
      body.appendChild(tr);
    });

    body.querySelectorAll("[data-del]").forEach((b) =>
      b.addEventListener("click", () => deleteEntry(b.dataset.del))
    );
  }

  // ===========================================================================
  // EXPORT
  // ===========================================================================
  $("export-btn").addEventListener("click", () => {
    const list = visibleEntries();
    const rows = [["Name", "Date", "Start", "End", "Hours", "Project", "Note"]];
    list.forEach((e) => {
      const s = new Date(e.started_at);
      const en = e.ended_at ? new Date(e.ended_at) : null;
      rows.push([
        nameFor(e.user_id),
        s.toLocaleDateString(),
        s.toLocaleTimeString(),
        en ? en.toLocaleTimeString() : "",
        en ? entryHours(e).toFixed(2) : "",
        e.project || "",
        e.note || "",
      ]);
    });
    const csv = rows
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `team-hours-${range}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  // ===========================================================================
  // UTIL
  // ===========================================================================
  function nameFor(uid) {
    if (uid === me.id) return myName + " (you)";
    return profiles[uid] || "Teammate";
  }
  function fmtClock(secs) {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
  }
  function fmtHours(h) {
    return h.toFixed(2).replace(/\.00$/, "") + "h";
  }
  function esc(str) {
    return String(str).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
    );
  }
})();
