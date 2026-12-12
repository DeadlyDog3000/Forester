// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// The studio's admin page, from anywhere: signed in on the website as one of the site's moderators (reviews.cjs's
// ADMIN_USERS), the admin page asks here instead of the panel on the studio's own computer.
//
//   POST /admin/snapshot   (X-Studio-Token)   the panel on the studio's computer sends what only it can work out —
//                                             downloads with their history, GitHub traffic, the Workshop, its charts —
//                                             every few minutes; kept in <data>/admin-snapshot.json
//   GET  /admin/data       (signed in, admin) that snapshot, with the server's own numbers fresh over it: who's online,
//                                             the shop, sales, players, error reports, the mailing list (counts only),
//                                             the keys given away
//   POST /admin/press      (signed in, admin) ?who= makes a key for a creator, ?revoke= takes one back
//   POST /admin/alpha      (signed in, admin; or X-Studio-Token, from the studio's panel) ?make=<note>&game= makes an alpha
//                                             tester's code, ?revoke= takes one back
//                                             (alpha.cjs; the codes and the builds are in /admin/data as `alpha`)
//
// Nothing here is open to anyone else: a session that isn't a moderator's gets 403, as does no session.

const fs = require("fs"), path = require("path");

module.exports = function makeAdmin({ dataDir, reviews, shop, mailList, counts, crashes, status, alpha, log = () => {} }) {
  const file = dataDir ? path.join(dataDir, "admin-snapshot.json") : null;
  let snap = null;
  try { if (file && fs.existsSync(file)) snap = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { log("admin: couldn't read the snapshot:", e.message); }

  const send = (res, code, o) => { res.statusCode = code; res.end(JSON.stringify(o)); };
  const readBody = (req, max) => new Promise((ok, no) => {
    let n = 0; const chunks = [];
    req.on("data", c => { n += c.length; if (n > max) { no(new Error("too big")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { ok(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch (e) { no(new Error("bad json")); } });
    req.on("error", no);
  });
  // (one of the server's own pages asked from inside, with the studio's key, its answer caught instead of sent)
  const ask = (fn, pathname, q = {}) => new Promise(ok => {
    const u = new URL("http://x" + pathname); u.searchParams.set("t", shop.studioToken());
    for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
    const req = { method: "GET", headers: {}, socket: { remoteAddress: "127.0.0.1" }, on() {} };
    const res = { statusCode: 200, writableEnded: false, setHeader() {}, getHeader() {}, end(s) { this.writableEnded = true; let j; try { j = JSON.parse(String(s || "{}")); } catch (e) { j = { error: "bad answer" }; } ok(this.statusCode >= 400 && !j.error ? { error: "the server said " + this.statusCode } : j); } };
    try { const p = fn(u, req, res); if (p && p.catch) p.catch(e => ok({ error: e.message })); } catch (e) { ok({ error: e.message }); }
  });

  async function live() {
    const [shopNow, sales, players, crash, all, press] = await Promise.all([
      ask(shop.handle, "/shop/status"), ask(shop.handle, "/shop/sales"), ask((u, q, r) => counts.stats(u, r), "/stats"),
      ask(crashes.handle, "/crash"), ask(mailList.handle, "/list/all"), ask(shop.handle, "/shop/press"),
    ]);
    // (the list: how many, never who)
    const list = all.error ? all : (() => { const by = {}, people = all.people || []; for (const p of people) for (const g of (p.games && p.games.length ? p.games : ["site"])) by[g] = (by[g] || 0) + 1; return { count: people.length, pending: all.pending | 0, by, week: people.filter(p => p.at > Date.now() - 7 * 86400000).length }; })();
    return { online: status(), shop: shopNow, sales, players, crashes: crash, list, press, alpha: alpha ? { codes: alpha.list(), builds: alpha.builds() } : null };
  }

  async function handle(u, req, res) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Studio-Token");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Cache-Control", "no-store");
    if (req.method === "OPTIONS") { res.statusCode = 204; return res.end(); }
    const route = u.pathname.slice("/admin/".length);

    if (route === "snapshot" && req.method === "POST") {
      if (!shop.tokenOk(req.headers["x-studio-token"])) return send(res, 403, { error: "no" });
      let b; try { b = await readBody(req, 8 * 1024 * 1024); } catch (e) { return send(res, 400, { error: e.message }); }
      if (!b || typeof b !== "object") return send(res, 400, { error: "bad snapshot" });
      snap = { ...b, sentAt: Date.now() };
      if (file) { try { fs.writeFileSync(file + ".tmp", JSON.stringify(snap)); fs.renameSync(file + ".tmp", file); } catch (e) { log("admin: couldn't save the snapshot:", e.message); } }
      return send(res, 200, { ok: true });
    }

    // (alpha codes, from the panel on the studio's own computer: its studio key is enough, no sign-in)
    if (route === "alpha" && req.method === "POST" && alpha && shop.tokenOk(req.headers["x-studio-token"])) { const r = alpha.admin(u, { name: "studio" }); return send(res, r.error ? 400 : 200, r); }
    const who = reviews.adminUser(req);
    if (!who) return send(res, 403, { error: "Sign in as the studio's account to see this." });

    if (route === "data" && req.method === "GET") {
      const fresh = await live();
      return send(res, 200, { ...(snap || {}), ...fresh, at: Date.now(), snapAt: snap ? snap.sentAt : null, viaServer: true, admin: who.name });
    }
    if (route === "press" && req.method === "POST") {
      const w = String(u.searchParams.get("who") || "").slice(0, 80), off = String(u.searchParams.get("revoke") || "").slice(0, 40);
      if (!w && !off) return send(res, 400, { error: "Who is the key for?" });
      const r = await ask(shop.handle, "/shop/press", w ? { who: w } : { revoke: off });
      log(`admin: ${who.name} ${w ? "made a key" : "took back a key"}`);
      return send(res, r.error ? 400 : 200, r);
    }
    if (route === "alpha" && req.method === "POST" && alpha) { const r = alpha.admin(u, who); return send(res, r.error ? 400 : 200, r); }
    return send(res, 404, { error: "not here" });
  }
  return { handle };
};
