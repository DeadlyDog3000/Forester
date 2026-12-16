// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================
// THE TRIBES OF THE WOODS, AND THEIR MEN FOR HIRE. Out at the far edge of the forest round the settlement, a ride
// away, the Wendish folk of the old country keep their camps as they did before the Saxons came — the Drawehn heath
// folk, the Wagrians, the people of the Jeetzel — each under a lord of its own, who sits under his awning by the fire
// with his banner and his men about him. Ride out to him, speak with him, and if he is offering (it changes every few
// days: his young men are needed at home, or they aren't) he will let you hire some of them. Hired men come back with
// you and fight as your soldiers — on the watch, at your side (F to talk: follow me), against raiders and war parties —
// and draw a day's wage from the treasury every morning. Two mornings unpaid and they go home. An ambassador, chosen
// at the town hall, gets you a better price: the better their diplomacy, the more the lord will come down.
import { THREE, Builder, MAT, mat, rng, TAU, makeFlame } from "./core.js";
import { G, Actor } from "./engine.js";
import { UI } from "./ui.js";
import { makeArm, MODELS } from "./models.js";
import { CLEARING, POND } from "./woods.js";
import { ambDiscount, dipScore } from "./people.js";
import { portrait } from "./portraits.js";

// ---- the tribes ----
export const TRIBES = [
  { id: "drawehn", name: "the Drawehn tribe", short: "Drawehn", lord: "Lord Pribislaw", coat: 0x2e4a6a, trim: 0xe4dcc4, legs: 0x2a2a26, beard: 0x8a7a68, hair: 0x9a8c78,
    arm: "spear", kind: "spearmen", one: "spearman", price: 12, wage: 2, fight: [18, 34], shoot: [4, 10],
    blurb: "Heath folk out of the Drawehn, who still keep their own tongue, and their own lord, as they did before the Saxons came. Steady men with the long spear.",
    men: ["Radim", "Bogusz", "Stanko", "Lutek", "Tesko", "Woislaw", "Jarek", "Dobeš", "Mirko", "Budiwoj"] },
  { id: "wagria", name: "the Wagrian tribe", short: "Wagrian", lord: "Lord Niklot", coat: 0x6a2a20, trim: 0xd8b04a, legs: 0x3a2a20, beard: 0x5a3a26, hair: 0x4a3020,
    arm: "battleaxe", kind: "axemen", one: "axeman", price: 17, wage: 3, fight: [28, 46], shoot: [2, 6],
    blurb: "The Wagrians of the lake country behind Lübeck: forest men, broad in the shoulder, who go into a fight with the bearded axe their fathers carried.",
    men: ["Ratibor", "Kruto", "Wartislaw", "Bratko", "Sobek", "Dragan", "Witko", "Pribko", "Zelko", "Goslaw"] },
  { id: "jeetzel", name: "the Jeetzel tribe", short: "Jeetzel", lord: "Lord Jaromar", coat: 0x3e5230, trim: 0xb8a070, legs: 0x2e2a22, beard: 0x3a2a1e, hair: 0x2a2018,
    arm: "musket", kind: "musketeers", one: "musketeer", price: 24, wage: 4, fight: [12, 24], shoot: [30, 50],
    blurb: "Marsh folk from the Jeetzel's reed country, who came back from the long wars with the Swedes' muskets and kept them. Dear, and worth it at range.",
    men: ["Mstislaw", "Domasch", "Nedel", "Chotek", "Pribin", "Zemko", "Ludek", "Wenzko", "Borko", "Jaksa"] },
];
export const TRIBE = Object.fromEntries(TRIBES.map(t => [t.id, t]));
// a hired man's look: his tribe's coat, its colours in his sash, a morion or a hat, as the watch's but his own
export function mercLook(p) {
  const T = TRIBE[p.merc && p.merc.tribe] || TRIBES[0], r = p.seed || 1;
  return { model: "watchman", name: p.name, seed: r, coat: T.coat, legs: T.legs, vest: T.trim, sash: T.trim, beard: (r % 3) ? T.beard : undefined };
}
const lordLook = T => ({ model: "townsman", name: T.lord, coat: T.coat, legs: T.legs, vest: T.trim, hat: "hat", hatColor: 0x1e1a16, beard: T.beard, hair: T.hair, seed: 4000 + T.id.length * 31 });
const manLook = (T, i) => ({ model: MODELS.watchman ? "watchman" : "townsman", name: T.short, coat: T.coat, legs: T.legs, vest: T.trim, sash: T.trim, seed: 4100 + i * 17 + T.id.length });

// what the lord asks for each man today: his price, less what your ambassador talks him down
export function priceOf(T, town) { return Math.max(4, Math.round(T.price * (1 - ambDiscount(town && town.ambassador)))); }

const NEAR = 75, FAR = 110;
export class Tribes {
  constructor(w, town) {
    this.w = w; this.town = town; this.camps = [];
    w.tribes = this;
    this.place();
    this.day = -1;
  }
  get S() { return this.town.S; }
  state(T) { return ((this.S.tribes ??= {})[T.id] ??= { offer: true, men: 3, until: 0, hired: 0, seen: false }); }
  // the lord's mind, changed every few days: offering or not, and how many of his young men he can spare
  roll() {
    const day = this.town.day || 0;
    for (const T of TRIBES) {
      const st = this.state(T);
      if (day < st.until) continue;
      const r = Math.random();
      st.offer = r < 0.7; st.men = st.offer ? 2 + Math.floor(Math.random() * 5) : 0;
      st.until = day + 3 + Math.floor(Math.random() * 4);
    }
    this.town.persist();
  }
  // where each camp is: out at the edge of the woods round the clearing, a ride from it, flat, off the tracks; the
  // same places every time
  spot(T, k, taken) {
    const w = this.w, r = rng(9001 + k * 977);
    for (let n = 0; n < 200; n++) {
      const a = (k / TRIBES.length) * TAU + 0.9 + (r() - 0.5) * 1.6, d = 96 + r() * 18;
      const x = CLEARING.x + Math.cos(a) * d, z = CLEARING.z + Math.sin(a) * d;
      if (this.town.onGround && this.town.onGround(x, z, -20)) continue;
      if (w.anyRoadDist && w.anyRoadDist(x, z).d < 14) continue;
      if (taken.some(o => Math.hypot(o.x - x, o.z - z) < 55)) continue;
      if ((this.S.colonies || []).some(c => Math.hypot(c.x - x, c.z - z) < c.r + 25)) continue;
      if (w.cave && w.cave.mouthAt && Math.hypot(w.cave.mouthAt.x - x, w.cave.mouthAt.z - z) < 25) continue;
      if (w.burner && Math.hypot(w.burner.camp.x - x, w.burner.camp.z - z) < 30) continue;
      if (Math.hypot(POND.x - x, POND.z - z) < POND.r * 1.3 + 16) continue;
      { const bq = w.brookAt && w.brookAt(x, z); if (bq && bq.d < 12) continue; }
      const hs = [0, 1, 2, 3, 4, 5].map(i => w.heightAt(x + Math.cos(i * 1.05) * 7, z + Math.sin(i * 1.05) * 7));
      if (Math.max(...hs) - Math.min(...hs) > 2.6 - n * 0.008) continue;
      return { x, z, ry: Math.atan2(CLEARING.x - x, CLEARING.z - z) };
    }
    return null;
  }
  place() {
    const taken = [];
    TRIBES.forEach((T, k) => { const at = this.spot(T, k, taken); if (!at) return; taken.push(at); this.camps.push(this.build(T, at)); });
  }
  build(T, { x, z, ry }) {
    const w = this.w, y = w.heightAt(x, z);
    w.clearScenery && w.clearScenery(x, z, 10);
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
    const bb = new Builder();
    const wood = 0x5a4230, dark = 0x3a2c20;
    // the fire: a ring of stones, logs across it
    for (let i = 0; i < 11; i++) { const a = i / 11 * TAU; bb.box(0.28, 0.17, 0.22, Math.cos(a) * 0.72, 0.08, Math.sin(a) * 0.72, 0x6a6660, a, 0); }
    for (let i = 0; i < 4; i++) { const lg = new THREE.CylinderGeometry(0.07, 0.09, 1.0, 6); lg.rotateZ(Math.PI / 2); lg.rotateY(i * 0.8); bb.add(lg, 0x2a221c, 0, 0.1, 0); }
    // (an iron pot on a tripod over it)
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, lg = new THREE.CylinderGeometry(0.025, 0.03, 1.7, 5); lg.translate(0, 0.85, 0); lg.rotateZ(0.32); lg.rotateY(a); bb.add(lg, 0x3a2e24, Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55); }
    // the lord's awning: four posts and a cloth in the tribe's colour over a carved chair, a skin on the ground before it
    const ax = 0, az = -4.2;
    for (const [px, pz] of [[-1.5, -1.0], [1.5, -1.0], [-1.5, 1.1], [1.5, 1.1]]) bb.box(0.12, 2.5, 0.12, ax + px, 1.25, az + pz, wood);
    bb.box(3.2, 0.1, 0.1, ax, 2.5, az + 1.1, wood); bb.box(3.2, 0.1, 0.1, ax, 2.4, az - 1.0, wood);
    // (the chair: a high back, arms, a seat; the skin before it)
    bb.box(0.9, 0.1, 0.7, ax, 0.48, az - 0.35, 0x6a4a2e); bb.box(0.9, 1.1, 0.1, ax, 1.0, az - 0.72, 0x5a3e26);
    for (const s of [-1, 1]) { bb.box(0.08, 0.5, 0.08, ax + s * 0.4, 0.24, az - 0.05, 0x5a3e26); bb.box(0.08, 0.5, 0.08, ax + s * 0.4, 0.24, az - 0.65, 0x5a3e26); bb.box(0.1, 0.08, 0.66, ax + s * 0.44, 0.74, az - 0.35, 0x5a3e26); }
    bb.box(0.12, 0.16, 0.12, ax - 0.4, 1.6, az - 0.72, 0x6a4a2e); bb.box(0.12, 0.16, 0.12, ax + 0.4, 1.6, az - 0.72, 0x6a4a2e);
    // three tents of hides on poles, round the back of the fire
    for (const [tx, tz, tr] of [[-5.2, -1.4, 0.7], [5.0, -1.8, -0.7], [-3.4, 3.6, 2.4]]) {
      const tg = new THREE.Group(), tb = new Builder();
      tb.box(0.08, 2.3, 0.08, 0, 1.15, 1.3, wood); tb.box(0.08, 2.3, 0.08, 0, 1.15, -1.3, wood); tb.box(0.08, 0.08, 2.8, 0, 2.28, 0, wood);
      const m = tb.build(MAT.rough); m.castShadow = true; tg.add(m);
      for (const s of [-1, 1]) {
        const hide = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.05, 2.9), mat(s < 0 ? 0x6a5440 : 0x5e4a38, { surface: "none", roughness: 1 }));
        hide.position.set(s * 0.62, 1.25, 0); hide.rotation.z = -s * 0.95; hide.castShadow = true; hide.receiveShadow = true; tg.add(hide);
      }
      tg.position.set(tx, 0, tz); tg.rotation.y = tr; g.add(tg);
    }
    // log seats round the fire, a rack of spears, a stack of firewood
    for (const [sx, sz, sr] of [[0, 2.1, 0], [-2.0, 0.5, 1.3], [2.0, 0.7, -1.3]]) { const lg = new THREE.CylinderGeometry(0.2, 0.22, 1.5, 8); lg.rotateZ(Math.PI / 2); lg.rotateY(sr); bb.add(lg, 0x6a4a2e, sx, 0.2, sz); }
    bb.box(0.08, 0.08, 2.0, 3.6, 1.3, 2.2, wood); for (const s of [-1, 1]) bb.box(0.08, 1.4, 0.08, 3.6, 0.7, 2.2 + s * 0.95, wood);
    for (let i = 0; i < 5; i++) { const sp = new THREE.CylinderGeometry(0.02, 0.02, 2.5, 4); sp.rotateX(0.12); bb.add(sp, 0x6a5a44, 3.45 + (i % 2) * 0.1, 1.2, 1.5 + i * 0.32); }
    for (let i = 0; i < 9; i++) { const lg = new THREE.CylinderGeometry(0.09, 0.1, 0.9, 6); lg.rotateX(Math.PI / 2); bb.add(lg, 0x5a4028, -4.6 + (i % 3) * 0.19, 0.1 + Math.floor(i / 3) * 0.18, 1.4); }
    // the banner pole by the awning
    bb.box(0.1, 4.4, 0.1, 2.2, 2.2, az - 0.4, dark); bb.box(0.06, 0.06, 1.1, 2.2, 4.2, az + 0.15, dark);
    const vis = bb.build(MAT.rough); vis.castShadow = true; vis.receiveShadow = true; g.add(vis);
    // (the awning's cloth and the banner, in the tribe's colours: cloth, not wood)
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.04, 2.4), mat(T.coat, { surface: "none", roughness: 0.95 }));
    cloth.position.set(ax, 2.5, az + 0.05); cloth.rotation.x = -0.05; cloth.castShadow = true; g.add(cloth);
    const flag = new THREE.Group();
    const f1 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.9, 1.05), mat(T.coat, { surface: "none", roughness: 0.95 })); f1.position.set(0, -0.45, 0); flag.add(f1);
    const f2 = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.18, 1.06), mat(T.trim, { surface: "none", roughness: 0.95 })); f2.position.set(0, -0.45, 0); flag.add(f2);
    flag.position.set(2.2, 4.18, az + 0.15); g.add(flag);
    // the fire's flame
    const flame = makeFlame(1.15, null); flame.position.set(0, 0.1, 0); g.add(flame); w.flames && w.flames.push(flame);
    w.root.add(g);
    const wp = (lx, lz) => ({ x: x + lx * Math.cos(ry) + lz * Math.sin(ry), z: z - lx * Math.sin(ry) + lz * Math.cos(ry) });
    const cols = [[-5.2, -1.4, 1.5], [5.0, -1.8, 1.5], [-3.4, 3.6, 1.5], [ax, az - 0.3, 0.7]].map(([a, b, r]) => { const p = wp(a, b); return w.col.addCircle(p.x, p.z, r, y + 2); });
    const camp = { T, x, z, ry, y, g, flame, flag, cols, wp, men: [], lord: null, chair: wp(ax, az - 0.3), st: this.state(T) };
    // the lord, spoken to where he sits
    const lp = wp(ax, az + 0.6);
    camp.it = w.addInteract({ x: lp.x, z: lp.z, y: y + 1.2, reach: 2.8,
      label: () => `Speak with ${T.lord}, of ${T.name}`,
      can: () => !!camp.lord,
      use: () => G.showLord && G.showLord(camp) });
    return camp;
  }
  // the lord and his men, about when you're near
  people(c) {
    const T = c.T;
    const lord = new Actor(lordLook(T), c.chair.x, c.chair.z, 0);
    lord.faceTo(c.x, c.z); lord.person.sitting = 1; lord.person.setPose("sit");
    c.lord = lord;
    // (two at the fire, one stood by his lord with a spear, one by the rack)
    const spots = [[0, 2.1, 1], [-2.0, 0.5, 1], [1.3, -3.4, 0], [3.0, 1.6, 0]];
    spots.forEach(([lx, lz, sit], i) => {
      const p = c.wp(lx, lz), a = new Actor(manLook(T, i), p.x, p.z, 0);
      if (sit) { a.person.sitting = 1; a.person.setPose("sit"); a.faceTo(c.x, c.z); }
      else { a.hold(makeArm(i === 2 ? "spear" : T.arm === "musket" ? "spear" : T.arm)); a.faceTo(c.x + (p.x - c.x) * 3, c.z + (p.z - c.z) * 3); }
      c.men.push(a);
    });
  }
  clear(c) { if (c.lord) c.lord.remove(); c.lord = null; for (const a of c.men) a.remove(); c.men = []; }
  list() { return this.camps.map(c => ({ x: c.x, z: c.z, name: c.T.name, lord: c.T.lord, offer: c.st.offer && c.st.men > 0, colour: c.T.coat })); }
  update(dt) {
    if (this.day !== this.town.day) { this.day = this.town.day; this.roll(); }
    // (the town hall up for the first time: its council wants seating)
    if (!this.S.councilTold && this.town.hallTier > 0 && G.mode === "play") {
      this.S.councilTold = true; this.town.persist();
      UI.hint("The town hall seats a council. Open your government (G) and choose a governor and an ambassador from your people.", 8);
    }
    const p = G.player && G.player.pos; if (!p || (this.w.cave && this.w.cave.inside)) return;
    for (const c of this.camps) {
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      if (!c.lord && d < NEAR) this.people(c);
      else if (c.lord && d > FAR) this.clear(c);
      // (the banner stirs in the wind)
      c.flag.rotation.y = Math.sin(G.time * 1.3 + c.x) * 0.18;
      if (c.lord && !c.st.seen && d < 14) {
        c.st.seen = true; this.town.persist();
        UI.hint(`${c.T.lord}'s camp — ${c.T.name}. Speak with him (F) about hiring men.`, 6);
      }
    }
  }
  // ---- hiring: n of his men, at today's price, paid now; they come back with you ----
  hire(c, n) {
    const T = c.T, st = c.st, t = this.town, S = t.S;
    n = Math.min(n, st.men); if (n <= 0 || !st.offer) return "He has no men to spare today.";
    const each = priceOf(T, t), cost = each * n;
    if ((S.coin || 0) < cost) return `That's ${cost} DM, and the treasury holds ${Math.floor(S.coin || 0)}.`;
    S.coin -= cost; st.men -= n; st.hired = (st.hired || 0) + n;
    const used = new Set(S.people.map(p => p.name));
    const amb = t.ambassador; if (amb) { const a = t.actors.find(x => x.settler === amb); if (a) t.learn(a, "diplomacy", 2 * n); }
    for (let i = 0; i < n; i++) {
      const pool = T.men.filter(m => !used.has(m)), name = pool.length ? pool[Math.floor(Math.random() * pool.length)] : `${T.men[i % T.men.length]} the ${["Younger", "Elder", "Tall"][i % 3]}`;
      used.add(name);
      const r = Math.random, lo = (a, b) => a + Math.floor(r() * (b - a + 1));
      const p = { name, sex: "m", seed: Math.floor(r() * 1e6), job: "watch", follow: true, family: T.short,
        sk: { fighting: lo(...T.fight), marksmanship: lo(...T.shoot), diplomacy: 1 }, dip: 1, temper: ["stout", "even", "hot", "hardy", "industrious"][lo(0, 4)],
        merc: { tribe: T.id, tribeName: T.name, wage: T.wage, arm: T.arm, since: t.day, owed: 0 } };
      const at = c.wp(-1 + i * 0.9, 3.2);
      t.addPerson(p, at.x, at.z);
    }
    const F = window.__foley; F && F.cmp && F.cmp("purse", 0.55);
    G.report && G.report(`${n === 1 ? `A ${T.one}` : `${n} ${T.kind}`} of ${T.name} hired from ${T.lord}, for ${cost} DM.`, "trade");
    t.persist();
    return null;
  }
}

// ---- the lord's screen: who he is, what he says, what he offers ----
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
let cur = null, want = 1, sayIdx = 0, flash = "";
function says(c, t) {
  const T = c.T, st = c.st, amb = t.ambassador;
  if (!st.offer || st.men <= 0) {
    const back = Math.max(1, st.until - t.day);
    return st.offer ? `I have sent you every man I could spare. Come back in ${back} day${back > 1 ? "s" : ""}; there may be more then.`
      : [`My young men are needed at home — the hay is down and the nets are out. Come back in ${back} day${back > 1 ? "s" : ""}.`,
        `Not now. We have our own quarrel with the Amtmann's foresters, and I'll keep my men by me. Ask again in ${back} day${back > 1 ? "s" : ""}.`][sayIdx % 2];
  }
  const base = amb ? `${amb.name} wrote to me of you. ${dipScore(amb) >= 50 ? "A sensible hand — I'll not haggle with a friend's friend." : "We'll see how good your word is."}` : "We don't often see riders from the settlements out this far.";
  return `${base} I have ${st.men} ${st.men === 1 ? T.one : T.kind} who'd take your coin. ${T.price} a head is my price${amb ? `, but for your ambassador, ${priceOf(T, t)}` : ""} — and ${T.wage} a day after, every morning, or they come home.`;
}
export function lordScreen(c) {
  cur = c; want = Math.max(1, Math.min(want, c.st.men || 1)); sayIdx++; flash = "";
  render(true);
}
export function lordTick() { render(false); }
let lastHtml = "";
function render(full) {
  const c = cur, t = G.town, el = document.getElementById("lordBody"); if (!c || !t || !el) return;
  const T = c.T, st = c.st, S = t.S, amb = t.ambassador, each = priceOf(T, t), off = ambDiscount(amb);
  const n = Math.max(1, Math.min(want, st.men || 1)), cost = each * n, can = st.offer && st.men > 0;
  const mine = S.people.filter(p => p.merc && p.merc.tribe === T.id);
  const html = `<div class="lord-top">
      <div class="lord-port port" id="lordPort"></div>
      <div class="lord-id"><div class="lord-name">${esc(T.lord)}</div><div class="lord-tribe">of ${esc(T.name)}</div>
        <div class="lord-blurb">${esc(T.blurb)}</div></div>
      <div class="lord-banner" style="--c1:#${T.coat.toString(16).padStart(6, "0")};--c2:#${T.trim.toString(16).padStart(6, "0")}"></div>
    </div>
    <div class="lord-say">“${esc(says(c, t))}”</div>
    <div class="mc-sec">Men for hire</div>
    <div class="lord-offer${can ? "" : " off"}">
      <div class="lo-kind"><b>${esc(T.kind[0].toUpperCase() + T.kind.slice(1))}</b><span>${can ? `${st.men} ready to go` : "none to spare today"}</span></div>
      <div class="lo-cell"><div class="k">Price a head</div><div class="v">${off ? `<s>${T.price}</s> ` : ""}${each} DM</div><div class="n">${amb ? `${esc(amb.name)}, your ambassador: ${Math.round(off * 100)}% off` : "no ambassador — choose one at the town hall"}</div></div>
      <div class="lo-cell"><div class="k">Wage</div><div class="v">${T.wage} DM</div><div class="n">a day each, from the treasury</div></div>
      <div class="lo-cell"><div class="k">They fight with</div><div class="v">${T.arm === "battleaxe" ? "Axes" : T.arm === "musket" ? "Muskets" : "Spears"}</div><div class="n">their own, brought with them</div></div>
    </div>
    ${can ? `<div class="lord-hire">
      <div class="stepper"><button data-n="-1" ${n <= 1 ? "disabled" : ""}>−</button><span>${n}</span><button data-n="1" ${n >= st.men ? "disabled" : ""}>+</button></div>
      <button class="btn primary" id="lordHire" ${(S.coin || 0) < cost ? "disabled" : ""}>Hire ${n} ${n === 1 ? T.one : T.kind} — ${cost} DM</button>
      <span class="lord-purse">The treasury: ${Math.floor(S.coin || 0)} DM${S.people.some(p => p.merc) ? ` · wages now ${S.people.filter(p => p.merc).reduce((a, p) => a + p.merc.wage, 0)} DM a day` : ""}</span>
    </div>` : ""}
    ${flash ? `<div class="lord-flash">${esc(flash)}</div>` : ""}
    ${mine.length ? `<div class="mc-sec">His men in your service</div><div class="gov-chips">${mine.map(p => `<span class="gov-chip">${esc(p.name)} <span class="t">${p.follow ? "with you" : "on the watch"}${p.merc.owed ? " · unpaid" : ""}</span></span>`).join("")}</div>` : ""}
    <div class="lord-acts"><button class="btn" id="lordBye">Take your leave</button></div>`;
  if (!full && html === lastHtml) return;
  lastHtml = html; el.innerHTML = html;
  document.getElementById("lordTitle").textContent = `The camp of ${T.name}`;
  const pe = document.getElementById("lordPort");
  portrait(lordLook(T), "lord:" + T.id).then(u => { if (u && pe) { pe.style.backgroundImage = `url(${u})`; pe.classList.add("drawn"); } });
  for (const b of el.querySelectorAll(".stepper button")) b.onclick = () => { want = Math.max(1, Math.min(st.men, n + +b.dataset.n)); window.__uisfx && window.__uisfx.click && window.__uisfx.click(); render(true); };
  const h = document.getElementById("lordHire");
  if (h) h.onclick = () => {
    const err = G.tribes.hire(c, n);
    if (err) { flash = err; render(true); return; }
    UI.bark(T.lord, n === 1 ? "He's yours. Feed him, and pay him." : "They're yours. Feed them, and pay them.", 3.5);
    G.showLord(null);
    UI.hint(`${n === 1 ? `Your ${T.one} follows` : `Your ${T.kind} follow`} you. Talk to ${n === 1 ? "him" : "one"} (F) to send ${n === 1 ? "him" : "them"} to the watch, or pay ${n === 1 ? "him" : "them"} off.`, 7);
  };
  document.getElementById("lordBye").onclick = () => G.showLord(null);
}
