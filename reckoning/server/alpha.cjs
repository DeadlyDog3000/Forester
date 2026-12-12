// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// Alpha access codes: the studio makes them on its admin page (admin.cjs: POST /admin/alpha) and hands them to its
// testers; with one, a game page on the website downloads that game's alpha build, which lives only here.
//
//   (the studio's: POST /admin/alpha, see admin.cjs — the list, ?make=<note> a new code, ?revoke= one taken back)
//   POST /alpha/check     {code}           is it a code? → { ok, game, name, version, size, builds: { os: size } }
//   GET  /alpha/download  ?code=&os=       the build itself for that system (streamed from <data>/alpha/<game>/),
//                                          counted against the code; no os: the game's first (the Apple silicon Mac's)
//   GET  /alpha/app.json                   the installed Peacekeeper app's update note (signed: version, zip SHA-256);
//   GET  /alpha/app-<os>.json              the same for the other systems' apps
//
// What's kept (<data>/alpha.json): each code, the note the studio gave it, when it was made, how many times it was used
// and when last. Nothing about who used it. A caller's address is held only in memory, for the limit on wrong guesses.

const fs = require("fs"), path = require("path"), crypto = require("crypto"), ipOf = require("./ipof.cjs");

// (the games with an alpha build: the folder under <data>/alpha/ and the file the tester gets)
// (each system's build its own file; the first is the one a download without ?os= gets)
const GAMES = { peacekeeper: { name: "Peacekeeper", type: "application/zip", files: { mac: "Peacekeeper-mac.zip", "mac-x64": "Peacekeeper-mac-x64.zip", "win-x64": "Peacekeeper-win-x64.zip", "linux-x64": "Peacekeeper-linux-x64.zip" } } };
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

module.exports = function makeAlpha({ dataDir, log = () => {} }) {
  const file = dataDir ? path.join(dataDir, "alpha.json") : null, dir = dataDir ? path.join(dataDir, "alpha") : null;
  let D = { codes: {} };
  try { if (file && fs.existsSync(file)) D = JSON.parse(fs.readFileSync(file, "utf8")); if (!D.codes) D.codes = {}; } catch (e) { log("alpha: couldn't read the codes:", e.message); }
  const save = () => { if (!file) return; try { fs.writeFileSync(file + ".tmp", JSON.stringify(D, null, 1)); fs.renameSync(file + ".tmp", file); } catch (e) { log("alpha: couldn't save:", e.message); } };
  const send = (res, code, o) => { res.statusCode = code; res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(o)); };
  const norm = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const make = () => { let c; do { c = Array.from(crypto.randomBytes(10), b => ALPHABET[b % 32]).join(""); } while (D.codes[c]); return c; };
  const pretty = c => c.match(/.{1,5}/g).join("-");
  // (a build's details, if it's there: its version from the note beside it, its size)
  const build = (g, os) => { const G = GAMES[g]; if (!G || !dir) return null; const name = G.files[os || Object.keys(G.files)[0]]; if (!name) return null; const f = path.join(dir, g, name);
    try { const st = fs.statSync(f); let version = ""; try { version = fs.readFileSync(path.join(dir, g, "version.txt"), "utf8").trim().slice(0, 20); } catch (e) {} return { f, name, size: st.size, version }; } catch (e) { return null; } };
  // (which systems' builds are up, and each one's size)
  const builtFor = g => Object.fromEntries(Object.keys(GAMES[g].files).map(os => [os, build(g, os)]).filter(([, B]) => B).map(([os, B]) => [os, B.size]));

  // wrong guesses: ten an address in ten minutes, then it waits
  const misses = new Map();
  const tooMany = ip => { const now = Date.now(), m = (misses.get(ip) || []).filter(t => now - t < 600e3); misses.set(ip, m); return m.length >= 10; };
  const miss = ip => { misses.get(ip).push(Date.now()); };
  setInterval(() => { const now = Date.now(); for (const [ip, m] of misses) if (!m.some(t => now - t < 600e3)) misses.delete(ip); }, 600e3).unref();
  const lookup = (req, raw) => { const ip = ipOf(req); if (tooMany(ip)) return { err: [429, "Too many tries. Wait a few minutes."] };
    const c = D.codes[norm(raw)]; if (!c || c.off) { miss(ip); return { err: [404, "That code isn't right."] }; } return { c }; };

  // the public side: the website's game page
  async function handle(u, req, res) {
    res.setHeader("Access-Control-Allow-Origin", "*"); res.setHeader("Access-Control-Allow-Headers", "Content-Type"); res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Cache-Control", "no-store");
    if (req.method === "OPTIONS") { res.statusCode = 204; return res.end(); }
    const route = u.pathname.slice("/alpha/".length);
    if (route === "check" && req.method === "POST") {
      let b = {}; try { b = await new Promise((ok, no) => { let s = ""; req.on("data", d => { s += d; if (s.length > 2000) { no(new Error("too big")); req.destroy(); } }); req.on("end", () => { try { ok(JSON.parse(s || "{}")); } catch (e) { no(e); } }); req.on("error", no); }); } catch (e) { return send(res, 400, { error: "bad request" }); }
      const { c, err } = lookup(req, b.code); if (err) return send(res, err[0], { error: err[1] });
      const B = build(c.game);
      return send(res, 200, { ok: true, game: c.game, name: GAMES[c.game].name, version: B ? B.version : "", size: B ? B.size : 0, ready: !!B, builds: builtFor(c.game) });
    }
    // (the installed app asking whether there's a newer app: the signed note of its version and its zip's SHA-256 —
    //  nothing of the build itself; the zip still comes only through /alpha/download with a code)
    const note = /^app(-(mac-x64|win-x64|linux-x64))?\.json$/.exec(route);
    if (note && req.method === "GET") {
      const f = dir && path.join(dir, "peacekeeper", note[0]);
      try { const j = fs.readFileSync(f, "utf8"); res.statusCode = 200; res.setHeader("Content-Type", "application/json"); return res.end(j); } catch (e) { return send(res, 404, { error: "no app note" }); }
    }
    if (route === "download" && req.method === "GET") {
      const { c, err } = lookup(req, u.searchParams.get("code")); if (err) return send(res, err[0], { error: err[1] });
      const os = u.searchParams.get("os"); if (os && !GAMES[c.game].files[os]) return send(res, 400, { error: "There's no build for that system." });
      const B = build(c.game, os); if (!B) return send(res, 503, { error: "The build isn't up yet. Try again soon." });
      c.uses = (c.uses || 0) + 1; c.last = Date.now(); save();
      res.statusCode = 200; res.setHeader("Content-Type", GAMES[c.game].type); res.setHeader("Content-Length", B.size);
      res.setHeader("Content-Disposition", `attachment; filename="${B.name}"`);
      const s = fs.createReadStream(B.f); s.on("error", () => res.destroy()); return s.pipe(res);
    }
    return send(res, 404, { error: "not here" });
  }

  // the studio's side (admin.cjs, signed in): the list, a new code, one taken back
  const list = () => Object.entries(D.codes).map(([code, c]) => ({ code: pretty(code), game: c.game, note: c.note || "", made: c.made, uses: c.uses || 0, last: c.last || null, off: !!c.off }))
    .sort((a, b) => b.made - a.made);
  const builds = () => Object.fromEntries(Object.keys(GAMES).map(g => { const B = build(g); return [g, B ? { version: B.version, size: B.size } : null]; }));
  function admin(u, who) {
    const make1 = u.searchParams.get("make"), off = norm(u.searchParams.get("revoke")), on = norm(u.searchParams.get("restore"));
    if (make1 !== null) { const game = GAMES[u.searchParams.get("game")] ? u.searchParams.get("game") : "peacekeeper", code = make();
      D.codes[code] = { game, note: String(make1).slice(0, 80), made: Date.now(), by: who.name, uses: 0 }; save(); log(`alpha: ${who.name} made a ${game} code`); return { ok: true, code: pretty(code), list: list() }; }
    if (off && D.codes[off]) { D.codes[off].off = true; save(); log(`alpha: ${who.name} took back a code`); return { ok: true, list: list() }; }
    if (on && D.codes[on]) { delete D.codes[on].off; save(); return { ok: true, list: list() }; }
    return { ok: true, list: list(), builds: builds() };
  }
  return { handle, admin, list, builds };
};
