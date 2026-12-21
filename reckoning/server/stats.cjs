// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// HOW MANY PLAY: an anonymous count, for the studio's own eyes. When the desktop game starts it says hello with a random
// number it made for itself the first time it ran (nothing else about the computer or the person), its version, its
// platform and whether it's the full game or the demo. Kept here: that number only as a salted hash, and tallies by day.
// No address, no name, nothing that could find anyone.
//
//   GET /hello?i=<8–32 hex>&v=<version>&p=<mac|win|web>&f=<1|0>   204
//   GET /visit?s=<site|forester|smoke|1683>&p=<path>&r=<referrer host>&i=<8–32 hex>[&e=buy|demo-mac|demo-win|play]   204   — a view of the website or a
//       browser game, from a random number the page keeps in its own storage: kept the same way, hashed, tallied by day
//   GET /town?i=<8–32 hex>&d=<key:number,key:number,…>            204   — 1683's running totals from one copy (see town below)
//   GET /play?g=<reckoning|forester|smoke|1683>&i=<8–32 hex>             204   — a beat a minute from a game while it is being
//       played (a game open, its window in front): the same random number, hashed; kept as minutes a day for each game
//   GET /stats?t=<the shop's sales token>                         { installs, today, week, launches, byVersion, …, web, play }

const fs = require("fs"), path = require("path"), crypto = require("crypto");
const ipOf = require("./ipof.cjs");

const KEEP_DAYS = 90;

module.exports = function makeStats({ dataDir, tokenOk, log = () => {} }) {
  const file = dataDir ? path.join(dataDir, "stats.json") : null;
  let S = { salt: "", seen: {}, days: {}, web: {}, play: {} };
  try { if (file && fs.existsSync(file)) S = { salt: "", seen: {}, days: {}, web: {}, play: {}, ...JSON.parse(fs.readFileSync(file, "utf8")) }; } catch (e) { log("stats: unreadable, set aside:", e.message); try { fs.renameSync(file, file + ".corrupt-" + Date.now()); } catch (e2) {} }
  if (!S.salt) S.salt = crypto.randomBytes(24).toString("hex");
  let dirty = true;
  const save = () => {
    if (!file || !dirty) return; dirty = false;
    try { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(file + ".tmp", JSON.stringify(S)); fs.renameSync(file + ".tmp", file); } catch (e) { log("stats: couldn't save:", e.message); }
  };
  setInterval(save, 30000).unref();

  const day = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
  const trim = () => { const cut = day(Date.now() - KEEP_DAYS * 86400000); for (const d of Object.keys(S.days)) if (d < cut) delete S.days[d]; for (const W of Object.values(S.web)) for (const d of Object.keys(W)) if (d < cut) delete W[d]; for (const P of Object.values(S.play || {})) for (const d of Object.keys(P.days || {})) if (d < cut) delete P.days[d]; };

  // (a few hellos an hour from one place at most: the address is used for that and forgotten, never written down)
  const asks = new Map();
  const tooMany = (req, kind = "h", max = 20) => { const ip = kind + (ipOf(req)), t = Date.now(), l = (asks.get(ip) || []).filter(x => t - x < 3600000); l.push(t); asks.set(ip, l); if (asks.size > 5000) asks.clear(); return l.length > max; };

  const clean = (s, n) => String(s || "").replace(/[^A-Za-z0-9._-]/g, "").slice(0, n);

  function hello(u, req, res) {
    const i = String(u.searchParams.get("i") || "");
    if (!/^[0-9a-f]{8,32}$/i.test(i) || tooMany(req)) { res.statusCode = 204; return res.end(); }
    const h = crypto.createHash("sha256").update(i.toLowerCase() + S.salt).digest("hex").slice(0, 24);
    const v = clean(u.searchParams.get("v"), 16) || "?", p = ["mac", "win", "web"].includes(u.searchParams.get("p")) ? u.searchParams.get("p") : "other", f = u.searchParams.get("f") === "1";
    const d = day();
    const D = S.days[d] || (S.days[d] = { ids: {}, launches: 0 });
    D.ids[h] = (D.ids[h] || 0) + 1; D.launches++;
    const r = S.seen[h] || (S.seen[h] = { first: d });
    r.last = d; r.v = v; r.p = p; r.f = f ? 1 : 0; r.n = (r.n || 0) + 1;
    trim(); dirty = true;
    res.statusCode = 204; res.end();
  }

  // a view of the website or one of the browser games
  const SITES = ["site", "forester", "smoke", "1683"];
  function visit(u, req, res) {
    res.statusCode = 204;
    const sid = u.searchParams.get("s"), i = String(u.searchParams.get("i") || "");
    if (!SITES.includes(sid) || !/^[0-9a-f]{8,32}$/i.test(i) || tooMany(req, "v", 150)) return res.end();
    const h = crypto.createHash("sha256").update("web:" + i.toLowerCase() + S.salt).digest("hex").slice(0, 24);
    const path = String(u.searchParams.get("p") || "/").replace(/[^A-Za-z0-9/._#-]/g, "").slice(0, 40) || "/";
    const ref = String(u.searchParams.get("r") || "").toLowerCase().replace(/[^a-z0-9.-]/g, "").slice(0, 40) || "direct";
    const W = S.web[sid] || (S.web[sid] = {}), d = day(), D = W[d] || (W[d] = { views: 0, ids: {}, paths: {}, refs: {} });
    // (a click, not a view — the Buy button, a demo download, Play — counted on its own, for the way from a look to a sale)
    const ev = u.searchParams.get("e");
    if (ev != null) { if (/^(buy|demo-mac|demo-win|play)$/.test(ev)) { D.ev = D.ev || {}; D.ev[ev] = (D.ev[ev] || 0) + 1; trim(); dirty = true; } return res.end(); }
    D.views++; D.ids[h] = 1;
    if (D.paths[path] != null || Object.keys(D.paths).length < 200) D.paths[path] = (D.paths[path] || 0) + 1;
    if (D.refs[ref] != null || Object.keys(D.refs).length < 200) D.refs[ref] = (D.refs[ref] || 0) + 1;
    trim(); dirty = true;
    res.end();
  }
  // ---- time played: one beat a minute from a game being played; a beat sooner than 50 seconds after the last from the
  //  same player and game is not counted again (in memory only), so a minute is a minute however the game is opened ----
  const PLAYED = ["reckoning", "forester", "smoke", "1683"];
  const lastBeat = new Map();
  function play(u, req, res) {
    res.statusCode = 204;
    const g = u.searchParams.get("g"), i = String(u.searchParams.get("i") || "");
    if (!PLAYED.includes(g) || !/^[0-9a-f]{8,32}$/i.test(i) || tooMany(req, "p", 240)) return res.end();
    const h = crypto.createHash("sha256").update("play:" + i.toLowerCase() + S.salt).digest("hex").slice(0, 24);
    // (the studio's own copies — on S.own, put there by hand on the server — are never counted: the maker playing
    //  their own game isn't a player)
    if ((S.own || []).includes(h)) return res.end();
    const t = Date.now(), k = g + h;
    if (t - (lastBeat.get(k) || 0) < 50000) return res.end();
    lastBeat.set(k, t); if (lastBeat.size > 20000) lastBeat.clear();
    S.play = S.play || {};
    const P = S.play[g] || (S.play[g] = { total: 0, since: day(), days: {} }), d = day(), D = P.days[d] || (P.days[d] = { m: 0, ids: {} });
    P.total++; D.m++; D.ids[h] = 1;
    trim(); dirty = true;
    res.end();
  }
  // ---- how 1683 is played: now and then a copy of the game sends its own running totals: game years played, the most
  //  people a town of its has had, and how many times each thing has been done (a house built, a street laid, the map
  //  opened). Totals only ever grow, so the larger number is kept. Filed under the same hashed number as its minutes
  //  played; nothing about the town, its name or the person. A copy not heard from in 90 days is forgotten. ----
  function town(u, req, res) {
    res.statusCode = 204;
    const i = String(u.searchParams.get("i") || ""), raw = String(u.searchParams.get("d") || "");
    if (!/^[0-9a-f]{8,32}$/i.test(i) || raw.length > 1500 || tooMany(req, "t", 60)) return res.end();
    const h = crypto.createHash("sha256").update("play:" + i.toLowerCase() + S.salt).digest("hex").slice(0, 24);
    if ((S.own || []).includes(h)) return res.end();
    const T = S.town || (S.town = {}); if (!T[h] && Object.keys(T).length >= 20000) return res.end();
    const r = T[h] || (T[h] = { f: day(), d: {} }); r.l = day(); let n = Object.keys(r.d).length;
    for (const kv of raw.split(",")) { const m = /^([a-z0-9_]{1,16}):(\d{1,9})$/.exec(kv); if (!m) continue; if (r.d[m[1]] == null && n++ >= 80) continue; r.d[m[1]] = Math.max(r.d[m[1]] || 0, +m[2]); }
    dirty = true; res.end();
  }
  function townStats() {
    const cut = day(Date.now() - KEEP_DAYS * 86400000), T = S.town || {}; for (const h of Object.keys(T)) if ((T[h].l || T[h].f) < cut) { delete T[h]; dirty = true; }
    const rows = Object.entries(T).map(([h, r]) => ({ id: h.slice(0, 6), first: r.f, last: r.l, ...r.d })), keys = {};
    for (const r of Object.values(T)) for (const [k, v] of Object.entries(r.d)) { const K = keys[k] || (keys[k] = { sum: 0, max: 0, by: 0, all: [] }); K.sum += v; K.max = Math.max(K.max, v); if (v > 0) K.by++; K.all.push(v); }
    for (const K of Object.values(keys)) { K.all.sort((a, b) => a - b); K.mid = K.all[Math.floor(K.all.length / 2)] || 0; delete K.all; }
    rows.sort((a, b) => (b.last || "").localeCompare(a.last || "") || (b.min || 0) - (a.min || 0));
    return { copies: rows.length, keys, rows: rows.slice(0, 300) };
  }
  function playStats() {
    const out = {}, today = day(), weekCut = day(Date.now() - 6 * 86400000);
    for (const g of PLAYED) {
      const P = (S.play || {})[g] || { total: 0, days: {} }, wk = new Set(); let week = 0;
      for (const [d, D] of Object.entries(P.days)) if (d >= weekCut) { week += D.m; for (const h of Object.keys(D.ids)) wk.add(h); }
      const days = [];
      for (let k = 29; k >= 0; k--) { const d = day(Date.now() - k * 86400000), D = P.days[d]; days.push({ d, minutes: D ? D.m : 0, players: D ? Object.keys(D.ids).length : 0 }); }
      out[g] = { total: P.total, since: P.since || null, today: P.days[today] ? P.days[today].m : 0, week, players7: wk.size, days };
    }
    return out;
  }
  function webStats() {
    const out = {}, today = day(), weekCut = day(Date.now() - 6 * 86400000);
    for (const sid of SITES) {
      const W = S.web[sid] || {}, wk = new Set(); let views7 = 0; const paths = {}, refs = {}, events7 = {};
      for (const [d, D] of Object.entries(W)) if (d >= weekCut) { views7 += D.views; for (const [k, n] of Object.entries(D.ev || {})) events7[k] = (events7[k] || 0) + n; for (const h of Object.keys(D.ids)) wk.add(h); for (const [k, n] of Object.entries(D.paths)) paths[k] = (paths[k] || 0) + n; for (const [k, n] of Object.entries(D.refs)) refs[k] = (refs[k] || 0) + n; }
      const days = [];
      for (let k = KEEP_DAYS - 1; k >= 0; k--) { const d = day(Date.now() - k * 86400000), D = W[d]; days.push({ d, views: D ? D.views : 0, people: D ? Object.keys(D.ids).length : 0, ev: (D && D.ev) || {} }); }
      out[sid] = { today: W[today] ? Object.keys(W[today].ids).length : 0, week: wk.size, views7, events7, days, paths, refs };
    }
    return out;
  }

  function stats(u, res) {
    if (!tokenOk(u.searchParams.get("t"))) { res.statusCode = 403; return res.end(JSON.stringify({ error: "no" })); }
    const today = day(), weekCut = day(Date.now() - 6 * 86400000);
    const week = new Set(); let launches = 0;
    for (const [d, D] of Object.entries(S.days)) if (d >= weekCut) for (const h of Object.keys(D.ids)) week.add(h);
    const byVersion = {}, byPlatform = {}; let full = 0, demo = 0;
    for (const r of Object.values(S.seen)) { byVersion[r.v] = (byVersion[r.v] || 0) + 1; byPlatform[r.p] = (byPlatform[r.p] || 0) + 1; if (r.f) full++; else demo++; launches += r.n || 0; }
    const days = [];
    for (let k = KEEP_DAYS - 1; k >= 0; k--) { const d = day(Date.now() - k * 86400000), D = S.days[d]; days.push({ d, players: D ? Object.keys(D.ids).length : 0, launches: D ? D.launches : 0 }); }
    res.end(JSON.stringify({ installs: Object.keys(S.seen).length, today: S.days[today] ? Object.keys(S.days[today].ids).length : 0, week: week.size, launches, byVersion, byPlatform, full, demo, days, web: webStats(), play: playStats(), town: townStats() }));
  }

  return { hello, visit, play, town, stats, save };
};
