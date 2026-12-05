// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// THE SIEGE OF VIENNA, 1683 — the whole of it, in three acts on the Burg front (history.js has its fields and armies):
//   I   The Walls (July): the Turks' storming parties come over the ditch with their ladders; you hold the walls,
//       the city behind you under their bombardment.
//   II  The Breach (4 September): their great mine goes up under the Burg bastion and tears its face open; the
//       Janissaries come up the rubble, and a second wave after the first — the fight goes back into the streets, to
//       the barricades across the square.
//   III The Relief (12 September): the last assault on the walls — and then, from beyond the Turkish camp, Sobieski's
//       winged hussars, in the greatest charge there ever was. The Turks break; the garrison cheers; the music comes;
//       and you go out through your own gate to drive them off.
// Each act opens on its own film, and a card of what happened between carries you to the next. The battle engine
// (pvp.js) asks this for its opening (intro), tells it every frame (tick), lets it hold the end of a battle (holdEnd)
// and hands it the result (after).

import { THREE } from "./core.js";
import { G } from "./engine.js";
import { UI } from "./ui.js";
import { AUDIO } from "./audio.js";
import { FILM, Smooth, ease, groundY } from "./replay.js";
import { slowMo } from "./fight.js";
import { powderSmoke } from "./powder.js";
import { battleById } from "./history.js";

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// (where things stand in the town's own frame: uu in from the field, v along the front)
const STEFFL = { uu: 129, v: 15, h: 112 };

// ---- a card between the acts: black, the date, what happened, and on ----
function card(date, text, then) {
  let el = document.getElementById("wienCard");
  if (!el) {
    el = document.createElement("div"); el.id = "wienCard";
    el.style.cssText = "position:fixed;inset:0;z-index:9000;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:0;transition:opacity 1.2s ease;pointer-events:none;font-family:'IM Fell English',Georgia,serif;color:#e8dcc0;text-align:center;padding:0 12vw";
    document.body.appendChild(el);
  }
  el.innerHTML = `<div style="font-size:15px;letter-spacing:.32em;text-transform:uppercase;opacity:.7;margin-bottom:22px">The Siege of Vienna</div><div style="font-size:44px;margin-bottom:26px">${date}</div><div style="font-size:21px;line-height:1.6;max-width:760px;opacity:.92">${text}</div>`;
  void el.offsetWidth; el.style.opacity = 1;
  setTimeout(then, 9500);
}
export function cardOff() { const el = document.getElementById("wienCard"); if (!el) return; el.style.opacity = 0; setTimeout(() => el.remove(), 1400); }

export function siegeScript(A, b, { next, done }) {
  const W = A.siege && A.siege.wall; if (!W) return null;
  const P = (uu, v, h = 0) => { const x = W.ox + W.ux * uu, z = W.gateZ + v; return { x, y: groundY(x, z) + h, z }; };
  const V3 = p => new THREE.Vector3(p.x, p.y, p.z);
  const S = { act: b.act, t: 0, live: 0 };
  const cos = A.hist.cos, coOf = f => cos.findIndex(f), turks = cos.map((c, i) => i).filter(i => cos[i].al === 1);
  const turkUnits = () => turks.flatMap(i => A.alliesOf(i)), cen = l => l.length ? { x: l.reduce((a, u) => a + u.pos.x, 0) / l.length, z: l.reduce((a, u) => a + u.pos.z, 0) / l.length } : null;
  const startN = {}; for (const i of turks) startN[i] = A.alliesOf(i).length;

  // ---- a film: shots one after another, each from/to worked out as it plays (u 0..1), a caption on each; any key
  //  skips it. intro: true hands over to the countdown at its end, as the battle's own opening does ----
  function film(shots, { intro = false, onDone = null, freeze = true } = {}) {
    const pl = G.player, sm = new Smooth(), t0 = performance.now(), D = shots.reduce((t, s) => t + s.len, 0);
    let cur = -1, ended = false, lastT = t0;
    const wasFrozen = pl.frozen; if (freeze) pl.frozen = true;
    if (intro) { G.forceThird = true; G.warmFP = 2; }
    UI.show("hud", false); FILM.bars(true); FILM.note(""); document.body.classList.add("cine");
    const end = (skipped) => {
      if (ended) return; ended = true;
      removeEventListener("keydown", skip, true); removeEventListener("mousedown", skip, true);
      if (G.deathCam === cam) G.deathCam = null; G.forceThird = false; G.wasDeathCam = true;
      if (freeze) pl.frozen = wasFrozen;
      FILM.off(); document.body.classList.remove("cine"); if (G.arena === A && !A.over) UI.show("hud", true);
      for (const s of shots) if (s.fired === false && s.at) { s.fired = true; try { s.at(); } catch (e) { console.error(e); } }
      if (skipped && intro) { UI.fadeNow(1); UI.fade(0, 0.5); A.countdown && A.countdown(); }
      onDone && onDone(skipped);
    };
    const skip = e => { if (G.arena !== A || ended) return; if (e.type === "keydown" && (e.repeat || /^(F\d+|Meta|Alt|Control|Shift)/.test(e.key))) return; e.stopImmediatePropagation(); e.preventDefault(); end(true); };
    setTimeout(() => { if (!ended) { addEventListener("keydown", skip, true); addEventListener("mousedown", skip, true); } }, 600);
    for (const s of shots) s.fired = false;
    const cam = c => {
      if (G.arena !== A) { end(false); return; }
      const now = performance.now(), T = (now - t0) / 1000, dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
      if (T >= D) { end(false); return; }
      let i = 0, a = 0; while (i < shots.length - 1 && T >= a + shots[i].len) { a += shots[i].len; i++; }
      const s = shots[i], u = clamp((T - a) / s.len, 0, 1);
      if (i !== cur) { cur = i; sm.cut(); sm.fixed = s.fixed ?? null; if (i) FILM.dip(s.dip ?? 320); FILM.cap(...(s.cap || [null])); if (!s.fired) { s.fired = true; s.at && s.at(); } }
      const fr = s.from(u), to = s.to(u);
      sm.go(c, fr, to, s.fov || 46, s.k || 5, dt);
      // (the haze held back for the film's wide views, as the field from above has it: Vienna seen across, not through a fog)
      const f = G.scene.fog, d = Math.hypot(to.x - fr.x, to.y - fr.y, to.z - fr.z); if (f && f.far != null && !s.eyes) { f.near = Math.max(f.near, Math.min(160, d * 0.8)); f.far = Math.max(f.far, Math.min(560, d * 2.6 + 220)); }
    };
    G.deathCam = cam;
    // (ended on time even if something else took the camera from it — or the bars, the frozen player and the held end
    //  would stay for ever)
    S.filmEnd = { at: t0 + D * 1000 + 1500, end: () => end(false) };
    if (intro) A.introEnd = () => end(false);
    return D;
  }
  // (the last shot of an opening: down out of the air behind you, into your own eyes)
  const intoEyes = len => ({ len, eyes: true, fixed: 0, k: 30, from: u => { const pl = G.player, e = pl.eyePos(), k = ease(u); if (u > 0.85) G.forceThird = false; return { x: e.x + Math.sin(pl.yaw) * 7 * (1 - k), y: e.y + 5 * (1 - k), z: e.z + Math.cos(pl.yaw) * 7 * (1 - k) }; },
    to: u => { const pl = G.player, e = pl.eyePos(), cy = Math.cos(pl.pitch); return { x: e.x - Math.sin(pl.yaw) * cy * 10, y: e.y + Math.sin(pl.pitch) * 10, z: e.z - Math.cos(pl.yaw) * cy * 10 }; }, fov: (G.settings && G.settings.fov) || 70 });

  // ---- the Turks' guns on the city: a ball or a bomb into the streets every few seconds, the dust of it ----
  const bombard = () => {
    const p = P(14 + Math.random() * 80, -60 + Math.random() * 120), from = P(-140, -80 + Math.random() * 160, 2);
    AUDIO.cannon(0.6, from);
    setTimeout(() => { if (G.arena !== A) return; const at = new THREE.Vector3(p.x, p.y + 0.5, p.z); powderSmoke(A.w.root, at, new THREE.Vector3(0, 1, 0), { scale: 2.6, life: 9, n: 10, speed: 6, tint: 0x8a7a64 }); AUDIO.big("mineblast", p, 0.25); }, 900 + Math.random() * 500);
  };

  // ---- the mine under the Burg bastion: the face of it lifted and thrown into the ditch, a column of earth and smoke ----
  const mine = () => {
    const i = A.field.breaks.findIndex(q => q.bastion === -40 && q.face === 2); const bk = A.field.breaks[i];
    const at = bk ? { x: bk.x, z: bk.z } : P(-15, -34);
    AUDIO.big("mineblast", at, 1.4);
    const ob = A.field.onBreach, oc = A.field.onCollapse; A.field.onBreach = null; A.field.onCollapse = null;
    if (i >= 0) try { A.field.forceDown(i); } catch (e) { console.error(e); }
    A.field.onBreach = ob; A.field.onCollapse = oc;
    const y0 = groundY(at.x, at.z);
    for (let k = 0; k < 6; k++) setTimeout(() => { if (G.arena !== A) return; const p = new THREE.Vector3(at.x + (Math.random() - 0.5) * 8, y0 + 1 + k * 1.5, at.z + (Math.random() - 0.5) * 8);
      powderSmoke(A.w.root, p, new THREE.Vector3((Math.random() - 0.5) * 0.4, 1, (Math.random() - 0.5) * 0.4).normalize(), { scale: 6 + k, life: 26, n: 26, speed: 22 - k * 2, tint: k < 3 ? 0x4e463c : 0x6e6454 }); }, k * 140);
    // (the earth thrown up: clods and stones in the air, coming down all round)
    const g = new THREE.Group(), mt = new THREE.MeshStandardMaterial({ color: 0x5a4c3a, roughness: 1 }), geo = new THREE.DodecahedronGeometry(0.35, 0), bits = [];
    for (let k = 0; k < 70; k++) { const m = new THREE.Mesh(geo, mt); m.position.set(at.x, y0 + 2, at.z); m.scale.setScalar(0.4 + Math.random() * 1.6); m.castShadow = true; g.add(m);
      const a = Math.random() * 6.28, sp = 4 + Math.random() * 12; bits.push({ m, v: new THREE.Vector3(Math.cos(a) * sp, 14 + Math.random() * 20, Math.sin(a) * sp), r: new THREE.Vector3(Math.random(), Math.random(), Math.random()) }); }
    A.w.root.add(g); G.hitShake = Math.max(G.hitShake || 0, 1.2); G.shakeA = 1; slowMo(2.2, 0.3, true);
    const fly = { t: 0 }; S.bits = { g, bits, fly };
    // (the men near it thrown down)
    for (const u of A.units) if (u.alive && Math.hypot(u.pos.x - at.x, u.pos.z - at.z) < 9) u.damage(400, false, false, { x: at.x, z: at.z });
  };
  const bitsTick = dt => {
    const B = S.bits; if (!B) return; B.fly.t += dt;
    for (const q of B.bits) { if (q.done) continue; q.v.y -= 9.8 * dt; q.m.position.addScaledVector(q.v, dt); q.m.rotation.x += q.r.x * dt * 6; q.m.rotation.y += q.r.y * dt * 6; const gy = groundY(q.m.position.x, q.m.position.z); if (q.m.position.y < gy + 0.1 && q.v.y < 0) { q.m.position.y = gy + 0.1; q.done = true; } }
    if (B.fly.t > 40) { A.w.root.remove(B.g); S.bits = null; }
  };

  // ---- the hussars ----
  const hus = coOf(c => c.hussars);
  const hussarMen = () => hus >= 0 ? A.alliesOf(hus).filter(u => !u.crewOf) : [];
  if (hus >= 0) {
    A.cos[hus].scripted = true;
    // (drawn up as they came down off the hills: one long rank, knee to knee with room for the horses, facing the walls)
    const l = hussarMen(), at0 = cos[hus].at, c = at0 ? P(at0.uu, at0.v) : cen(l), g = P(0, 0), dx = g.x - c.x, dz = g.z - c.z, d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d, yaw = Math.atan2(-fx, -fz);
    l.forEach((u, i) => { const a = (i - (l.length - 1) / 2) * 2.9; u.home = { x: c.x - fz * a, z: c.z + fx * a, yaw }; try { u.a.place(u.home.x, u.home.z, yaw); } catch (e) {} u.a.root.visible = false; u.hidden = true; });
    // (and held there, out of sight beyond the camp, till their moment: not drifting down toward the walls)
    if (A.orders[hus]) Object.assign(A.orders[hus], { spread: 2.9, ranks: 1, mode: "hold", at: { x: c.x, z: c.z }, facing: yaw, charge: false, fire: false });
  }
  // (the third act: the Burg bastion's face still lies in the ditch where the mine threw it — the breach the Turks
  //  have been storming for a week, open from the start)
  const brk = b.map && b.map.breach;
  if (brk != null && S.act === 3) for (const q of A.field.breaks) if (q.bastion === brk && q.face === 2 && !q.down) {
    q.hp = 0; q.half = q.down = true; q.col.disabled = true; q.grp.visible = false; q.rub.visible = true; for (const m of q.merl) m.visible = false; q.merl = [];
    A.preDown && A.preDown.add(q);
  }
  const charge = () => {
    S.charging = G.time;
    for (const u of hussarMen()) { u.a.root.visible = true; u.hidden = false; }
    const O = A.orders[hus]; O.mode = "advance"; O.form = "line"; O.charge = true; O.fire = true; O.cover = false;
    const c = cen(turkUnits()) || P(-40, 0); O.at = { x: c.x, z: c.z };
    AUDIO.big("charge", cen(hussarMen()), 1.2); setTimeout(() => G.arena === A && AUDIO.big("charge", cen(hussarMen()), 1.2), 8000);
    for (let k = 0; k < 4; k++) setTimeout(() => { const l = hussarMen(); if (G.arena === A && l.length) AUDIO.voice && AUDIO.voice("war", { at: l[Math.floor(Math.random() * l.length)].pos, vol: 1 }); }, 600 + k * 1300);
  };
  // (the Turks break: most of them running for their camp, the rest left to fight it out)
  const breakTurks = () => {
    if (S.broke) return; S.broke = G.time;
    const l = turkUnits(); l.forEach((u, k) => { if (Math.random() < 0.72) (S.toRout ||= []).push({ u, at: G.time + Math.random() * 6 }); });
  };
  const cheer = (n = 4) => {
    const mine = A.alliesOf(0).concat(A.alliesOf(1)).filter(u => u.alive); const at = mine.length ? mine : [{ pos: G.player.pos }];
    for (let k = 0; k < n; k++) setTimeout(() => G.arena === A && AUDIO.big("cheer", at[Math.floor(Math.random() * at.length)].pos, 1.1), k * 1700 + Math.random() * 500);
  };

  // ---- the openings ----
  S.intro = () => {
    cardOff();
    if (S.act === 1) {
      AUDIO.score(0, { track: "lully_turcs", vol: 0.85, fade: 1.5 });
      return film([
        { len: 5.5, cap: ["Vienna", "14 July 1683 · Kara Mustafa's army, a hundred thousand strong, surrounds the Emperor's city", "The Siege of Vienna · Act I · The Walls", true],
          from: u => P(-210 + 70 * u, -70 + 25 * u, 62 - 12 * u), to: u => P(20, 0, 18), fov: 48, k: 3 },
        { len: 4.5, cap: ["The approaches", "Their trenches zigzag up the glacis to the point of the Burg bastion", ""],
          from: u => P(-64 + 26 * u, -50 + 4 * u, 2.4), to: u => P(-12, -40, 5), fov: 44 },
        { len: 5, cap: ["Count Starhemberg", "holds the walls with eleven thousand soldiers and the burghers of Vienna", ""],
          from: u => P(-30 + 8 * u, 10, 4 + 7 * u), to: u => P(STEFFL.uu, STEFFL.v, 40 + 40 * u), fov: 42, k: 3 },
        intoEyes(2.6),
      ], { intro: true, onDone: () => AUDIO.scoreOff(4) });
    }
    if (S.act === 2) {
      return film([
        { len: 4.2, cap: ["4 September 1683", "For weeks the Turks have tunnelled under the Burg bastion", "The Siege of Vienna · Act II · The Breach", true],
          from: u => P(-36 + 4 * u, -20, 1.4), to: u => P(-15, -34, 4), fov: 44, k: 3 },
        { len: 4.6, dip: 0, cap: null, at: () => mine(), from: u => P(-58 - 6 * u, -14, 6 + 3 * u), to: u => P(-15, -34, 6 + 10 * u), fov: 50, k: 2 },
        { len: 4.2, cap: ["The breach", "The Janissaries will come up the rubble at dusk. Hold it — and the streets behind it", ""],
          from: u => P(14, -26, 3.2), to: u => P(-6, -38, 1.6), fov: 44 },
        intoEyes(2.5),
      ], { intro: true });
    }
    if (S.act === 3) {
      AUDIO.scoreLoad("ode_to_joy");
      AUDIO.score(8, { vol: 0.7, fade: 2 });
      return film([
        { len: 5.5, cap: ["12 September 1683", "From the tower of St. Stephen's, Starhemberg watches the relief come down the Kahlenberg", "The Siege of Vienna · Act III · The Relief", true],
          from: u => P(STEFFL.uu - 2, STEFFL.v, STEFFL.h - 14 + 4 * u), to: u => P(-320, -80 + 30 * u, 40), fov: 40, k: 3 },
        { len: 4.6, cap: ["The last assault", "Kara Mustafa throws everything at the walls before the relief can reach him", ""],
          from: u => P(-28, 34 - 10 * u, 7), to: u => P(-58, 0, 1.5), fov: 44 },
        intoEyes(2.5),
      ], { intro: true, onDone: () => AUDIO.scoreOff(4) });
    }
    return 0;
  };

  // ---- the charge, as a film: the hussars coming on, beside them at the gallop, the Turks' line as it reaches them, and
  //  the walls cheering as the music comes ----
  const reliefFilm = () => {
    S.relieved = G.time; charge();
    const hc = () => cen(hussarMen()) || P(-160, -150), tc = () => cen(turkUnits()) || P(-40, 0);
    const dirH = () => { const a = hc(), b = tc(), d = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: (b.x - a.x) / d, z: (b.z - a.z) / d }; };
    const Y = (p, h) => ({ x: p.x, y: groundY(p.x, p.z) + h, z: p.z });
    film([
      { len: 4.8, cap: ["The winged hussars", "King Jan III Sobieski leads the Polish horse down onto the Turkish camp", "Five o'clock · the greatest cavalry charge in history", true],
        from: u => { const c = hc(), f = dirH(); return Y({ x: c.x - f.x * 13 + f.z * 6, z: c.z - f.z * 13 - f.x * 6 }, 4.2 - 1.6 * u); }, to: u => { const c = hc(), f = dirH(); return Y({ x: c.x + f.x * 26, z: c.z + f.z * 26 }, 1.2); }, fov: 50, k: 4 },
      { len: 4.6, cap: null, from: u => { const c = hc(), f = dirH(); return Y({ x: c.x - f.z * 13 - f.x * 3, z: c.z + f.x * 13 - f.z * 3 }, 2.2); }, to: u => { const c = hc(), f = dirH(); return Y({ x: c.x + f.x * 6, z: c.z + f.z * 6 }, 2.4); }, fov: 40, k: 4,
        at: () => { AUDIO.score(0, { track: "ode_to_joy", vol: 0.12, fade: 1.5 }).then(h => { if (h && G.arena === A) AUDIO.scoreSwell(1.0, 50); }); } },
      { len: 4.0, cap: null, from: u => { const c = tc(), f = dirH(); return Y({ x: c.x - f.x * 10 + f.z * 4, z: c.z - f.z * 10 - f.x * 4 }, 1.3); }, to: u => Y(hc(), 2.2), fov: 44, k: 5,
        at: () => setTimeout(() => { if (G.arena !== A) return; breakTurks(); slowMo(1.6, 0.35, true); }, 1400) },
      { len: 4.4, cap: ["The siege is lifted!", "", "", true], from: u => P(-16, -10, 2 + u), to: u => P(10, -14, 5), fov: 46, k: 3, at: () => cheer(5) },
    ], { onDone: () => {
      S.chase = G.time;
      UI.hint && UI.hint("The Turks are running — out through the gate and after them! Charge!", 7);
      A.banner && A.banner("The siege is lifted!", "Drive them off");
      // (the gate thrown open for the sortie, the burghers out after them, your company sent in)
      const gi = A.field.breaks.findIndex(q => q.gate); if (gi >= 0 && !A.field.breaks[gi].down) { const ob = A.field.onBreach, oc = A.field.onCollapse; A.field.onBreach = null; A.field.onCollapse = null; try { A.field.forceDown(gi); A.preDown && A.preDown.add(A.field.breaks[gi]); } catch (e) {} A.field.onBreach = ob; A.field.onCollapse = oc; }
      const bg = coOf((c, i) => c.al === 0 && i > 0 && !c.hussars); if (bg > 0) A.cos[bg].scripted = true, S.sally = bg;
      try { A.giveNow && A.giveNow("charge"); } catch (e) {}
      cheer(3);
    } });
  };

  // ---- every frame ----
  S.tick = dt => {
    S.t += dt; if (A.live) S.live += dt;
    bitsTick(dt);
    if (S.filmEnd && performance.now() > S.filmEnd.at) { const f = S.filmEnd; S.filmEnd = null; f.end(); }
    if (S.toRout) for (const q of S.toRout) if (!q.done && G.time >= q.at) { q.done = true; if (q.u.alive && !q.u.routing && q.u.rout) q.u.rout(); }
    // (the hussars kept where they're drawn up, out of sight, till they're sent: nothing of the field's draws them on)
    if (!S.charging) for (const u of hussarMen()) if (u.home && u.alive) { u.a.place(u.home.x, u.home.z, u.home.yaw); u.T = null; }
    if (!A.live || A.over) return;
    // (the bombardment, all through the first act, and less in the others)
    if ((S.bombT = (S.bombT ?? 3) - dt) <= 0) { S.bombT = S.act === 1 ? 5 + Math.random() * 6 : 11 + Math.random() * 10; if (!S.relieved) bombard(); }
    // (the second wave of the breach, sent in once the first is spent)
    if (S.act === 2 && !S.wave) { const first = turks.filter(i => !cos[i].wave), left = first.reduce((t, i) => t + A.alliesOf(i).length, 0), was = first.reduce((t, i) => t + startN[i], 0);
      if (left < was * 0.45 || S.live > 110) { S.wave = true; for (const i of turks) if (cos[i].wave) { A.kOf(i).holdFor = 0; } UI.hint && UI.hint("More of them — a second wave is coming up the breach!", 4); } }
    // (the relief: once the last assault is well in, or worn down)
    if (S.act === 3 && !S.relieved) { const left = turkUnits().length, was = turks.reduce((t, i) => t + startN[i], 0); if (S.live > 75 || left < was * 0.55) reliefFilm(); }
    if (S.charging) {
      // (the hussars on at whatever of the Turks still stands)
      if ((S.husT = (S.husT || 0) - dt) <= 0) { S.husT = 1; const O = A.orders[hus], l = turkUnits().filter(u => !u.routing); const c = cen(l.length ? l : turkUnits()); if (c) O.at = { x: c.x, z: c.z }; }
      if (!S.broke && hussarMen().some(h => turkUnits().some(t => Math.hypot(h.pos.x - t.pos.x, h.pos.z - t.pos.z) < 14))) breakTurks();
    }
    if (S.sally != null) { const O = A.orders[S.sally], c = cen(turkUnits()); if (c) { O.mode = "advance"; O.at = { x: c.x, z: c.z }; O.charge = true; O.fire = true; } }
  };
  // (the third act isn't over till the hussars have come, and you've had the Turks on the run a while)
  S.holdEnd = () => {
    if (S.act !== 3) return false;
    const ours = A.alliesOf(0).length + (A.you.alive ? 1 : 0); if (!ours) return false;
    if (!S.relieved || !S.chase) return true;
    // (the chase: half a minute at least of running them off, the music going, unless there's none of them left to run)
    return G.time - S.chase < 35 && turkUnits().some(u => u.alive && !u.fled);
  };
  // ---- an act over: won, on to the next (by way of its card); the last, the city from the air and the music ----
  S.after = won => {
    if (!won) return false;
    const nb = battleById(S.act === 1 ? "wien2" : "wien3");
    if (S.act === 1) { A.over = true; setTimeout(() => { A.stop(); }, 1300); card("August – September 1683", "The walls held, so the Turks went under them. All August the two sides fought in the dark beneath the Burg bastion, mine against countermine. Dysentery filled the hospitals; by the end of the month Starhemberg had barely four thousand men fit to fight.", () => next(nb)); return true; }
    if (S.act === 2) { A.over = true; setTimeout(() => { A.stop(); }, 1300); card("11 September 1683", "Night after night rockets went up from the tower of St. Stephen's, begging the relief to hurry. On the eleventh, an answer: rockets over the Kahlenberg. The Holy League had come — and with it, the King of Poland.", () => next(nb)); return true; }
    // (the end: up from the breach over the roofs to the Steffl, the Ode to Joy going on)
    if (S.finale) return true; S.finale = true; done && done();
    AUDIO.scoreSwell(3.2, 6); AUDIO.hush && AUDIO.hush(0.35);   // (the Ode at full blast over the city, the field gone quiet under it, as the siege ends)
    film([
      { len: 7, cap: ["Vienna is saved", "12 September 1683 · the Turks are gone from before the city, and will never come back", "", true], from: u => P(-20 + 30 * u, -30 + 10 * u, 4 + 26 * u), to: u => P(STEFFL.uu, STEFFL.v, 30 + 50 * u), fov: 46, k: 2 },
      { len: 7, cap: ["The Siege of Vienna", "Fifty-nine days. The Ottoman Empire would never again stand so deep in Europe.", "", true], from: u => P(STEFFL.uu - 60 + 20 * u, STEFFL.v - 50, 60 + 10 * u), to: u => P(STEFFL.uu, STEFFL.v, 70), fov: 42, k: 2 },
    ], { onDone: () => { AUDIO.hush && AUDIO.hush(1); if (G.arena === A && !A.over) A.finish(true); } });
    return true;
  };
  return S;
}
