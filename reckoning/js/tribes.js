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
import { AUDIO } from "./audio.js";
import { makeArm, MODELS } from "./models.js";
import { CLEARING, POND } from "./woods.js";
import { ambDiscount, dipScore } from "./people.js";
import { portrait } from "./portraits.js";

// ---- the tribes (who they are lives in the shared rules, so a Frontier server knows them too) ----
import { TRIBES, MERC, DAY_MS } from "./mp/rules.js";
export { TRIBES };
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

// ---- a camp: the fire, the lord's awning and chair, the tents, the banner; the same in the story's woods and on a
// Frontier map ----
export function buildCamp(w, T, { x, z, ry }) {
  const y = w.heightAt(x, z);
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
  const camp = { T, x, z, ry, y, g, flame, flag, cols, wp, men: [], lord: null, chair: wp(ax, az - 0.3) };
  // the lord, spoken to where he sits
  const lp = wp(ax, az + 0.6);
  camp.it = w.addInteract({ x: lp.x, z: lp.z, y: y + 1.2, reach: 2.8,
    label: () => `Speak with ${T.lord}, of ${T.name}`,
    can: () => !!camp.lord && !camp.gone,
    use: () => G.showLord && G.showLord(camp) });
  return camp;
}

// the lord and his men, about when you're near
export function campPeople(c) {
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
export function campClear(c) { if (c.lord) c.lord.remove(); c.lord = null; for (const a of c.men) a.remove(); c.men = []; }

const NEAR = 75, FAR = 110;
// (the camp's talk and its fire, heard from forty yards in: k from the nearest camp's distance, d, or 0 for none)
let campK = -1;
export function campSound(d) {
  const k = d === 0 ? 0 : Math.max(0, Math.min(1, 1 - (d - 4) / 40));
  if (Math.abs(k - campK) > 0.03 || (k === 0 && campK !== 0)) { campK = k; AUDIO.camp && AUDIO.camp(k); }
}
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
  build(T, at) { const c = buildCamp(this.w, T, at); c.st = this.state(T); return c; }
  people(c) { campPeople(c); }
  clear(c) { campClear(c); }
  list() { return this.camps.map(c => ({ x: c.x, z: c.z, name: c.T.name, lord: c.T.lord, offer: c.st.offer && c.st.men > 0, colour: c.T.coat })); }
  update(dt) {
    if (this.day !== this.town.day) { this.day = this.town.day; this.roll(); }
    // (the town hall up for the first time: its council wants seating)
    if (!this.S.councilTold && this.town.hallTier > 0 && G.mode === "play") {
      this.S.councilTold = true; this.town.persist();
      UI.hint("The town hall seats a council. Open your government (G) and choose a governor and an ambassador from your people.", 8);
    }
    const p = G.player && G.player.pos; if (!p || (this.w.cave && this.w.cave.inside)) return campSound(0);
    let near = Infinity;
    for (const c of this.camps) {
      const d = Math.hypot(p.x - c.x, p.z - c.z); near = Math.min(near, d);
      if (!c.lord && d < NEAR) this.people(c);
      else if (c.lord && d > FAR) this.clear(c);
      // (the banner stirs in the wind)
      c.flag.rotation.y = Math.sin(G.time * 1.3 + c.x) * 0.18;
      if (c.lord && !c.st.seen && d < 14) {
        c.st.seen = true; this.town.persist();
        UI.hint(`${c.T.lord}'s camp — ${c.T.name}. Speak with him (F) about hiring men.`, 6);
      }
    }
    campSound(near);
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

// ---- the lord's screen: who he is, what he says, what he offers. What a man costs and what you pay it from is the
// camp's deal: the story's treasury in DM, or (Frontier) the homestead's store in stone ----
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
let cur = null, want = 1, sayIdx = 0, flash = "";
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
function away(c, back) {
  const st = c.st, T = c.T;
  return st.offer ? `I have sent you every man I could spare. Come back in ${plural(back, "day", "days")}; there may be more then.`
    : [`My young men are needed at home — the hay is down and the nets are out. Come back in ${plural(back, "day", "days")}.`,
      `Not now. We have our own quarrels to see to, and I'll keep my men by me. Ask again in ${plural(back, "day", "days")}.`][sayIdx % 2] + (T ? "" : "");
}
// (the story's free play: DM from the treasury, an ambassador's discount)
function storyDeal(c) {
  const t = G.town, T = c.T, st = c.st, S = t.S, amb = t.ambassador, each = priceOf(T, t), off = ambDiscount(amb);
  const say = !st.offer || st.men <= 0 ? away(c, Math.max(1, st.until - t.day))
    : `${amb ? `${amb.name} wrote to me of you. ${dipScore(amb) >= 50 ? "A sensible hand — I'll not haggle with a friend's friend." : "We'll see how good your word is."}` : "We don't often see riders from the settlements out this far."} I have ${st.men} ${st.men === 1 ? T.one : T.kind} who'd take your coin. ${T.price} a head is my price${amb ? `, but for your ambassador, ${each}` : ""} — and ${T.wage} a day after, every morning, or they come home.`;
  const mercs = S.people.filter(p => p.merc);
  return { say, can: st.offer && st.men > 0, men: st.men, each, base: off ? T.price : 0, unit: "DM", have: S.coin || 0,
    offNote: amb ? `${esc(amb.name)}, your ambassador: ${Math.round(off * 100)}% off` : "no ambassador — choose one at the town hall",
    wageV: `${T.wage} DM`, wageN: "a day each, from the treasury",
    purse: `The treasury: ${Math.floor(S.coin || 0)} DM${mercs.length ? ` · wages now ${mercs.reduce((a, p) => a + p.merc.wage, 0)} DM a day` : ""}`,
    mine: mercs.filter(p => p.merc.tribe === T.id).map(p => ({ name: p.name, tag: `${p.follow ? "with you" : "on the watch"}${p.merc.owed ? " · unpaid" : ""}` })),
    hire: n => G.tribes.hire(c, n),
    done: n => {
      UI.bark(T.lord, n === 1 ? "He's yours. Feed him, and pay him." : "They're yours. Feed them, and pay them.", 3.5);
      G.showLord(null);
      UI.hint(`${n === 1 ? `Your ${T.one} follows` : `Your ${T.kind} follow`} you. Talk to ${n === 1 ? "him" : "one"} (F) to send ${n === 1 ? "him" : "them"} to the watch, or pay ${n === 1 ? "him" : "them"} off.`, 7);
    } };
}
export function lordScreen(c) {
  cur = c; want = Math.max(1, Math.min(want, (c && c.st && c.st.men) || 1)); sayIdx++; flash = "";
  render(true);
}
export function lordTick() { render(false); }
// (a word from whoever settles the deal: the server's no, in Frontier; or the screen closed once the men are on their way)
export function lordFlash(text) { if (!cur) return; flash = text; render(true); }
export function lordHired(id, n) { if (!cur || cur.id !== id) return; const D = (cur.deal || storyDeal)(cur); D.done && D.done(n); }
let lastHtml = "";
function render(full) {
  const c = cur, el = document.getElementById("lordBody"); if (!c || !el) return;
  if (!c.deal && !G.town) return;
  const T = c.T, D = (c.deal || storyDeal)(c);
  const n = Math.max(1, Math.min(want, D.men || 1)), cost = D.each * n, can = D.can;
  const html = `<div class="lord-top">
      <div class="lord-port port" id="lordPort"></div>
      <div class="lord-id"><div class="lord-name">${esc(T.lord)}</div><div class="lord-tribe">of ${esc(T.name)}</div>
        <div class="lord-blurb">${esc(T.blurb)}</div></div>
      <div class="lord-banner" style="--c1:#${T.coat.toString(16).padStart(6, "0")};--c2:#${T.trim.toString(16).padStart(6, "0")}"></div>
    </div>
    <div class="lord-say">“${esc(D.say)}”</div>
    <div class="mc-sec">Men for hire</div>
    <div class="lord-offer${can ? "" : " off"}">
      <div class="lo-kind"><b>${esc(T.kind[0].toUpperCase() + T.kind.slice(1))}</b><span>${can ? `${D.men} ready to go` : "none to spare today"}</span></div>
      <div class="lo-cell"><div class="k">Price a head</div><div class="v">${D.base ? `<s>${D.base}</s> ` : ""}${D.each} ${D.unit}</div><div class="n">${D.offNote}</div></div>
      <div class="lo-cell"><div class="k">Wage</div><div class="v">${esc(D.wageV)}</div><div class="n">${esc(D.wageN)}</div></div>
      <div class="lo-cell"><div class="k">They fight with</div><div class="v">${T.arm === "battleaxe" ? "Axes" : T.arm === "musket" ? "Muskets" : "Spears"}</div><div class="n">their own, brought with them</div></div>
    </div>
    ${can ? `<div class="lord-hire">
      <div class="stepper"><button data-n="-1" ${n <= 1 ? "disabled" : ""}>−</button><span>${n}</span><button data-n="1" ${n >= D.men ? "disabled" : ""}>+</button></div>
      <button class="btn primary" id="lordHire" ${D.have < cost || D.waiting ? "disabled" : ""}>Hire ${n} ${n === 1 ? T.one : T.kind} — ${cost} ${D.unit}</button>
      <span class="lord-purse">${esc(D.purse)}</span>
    </div>` : ""}
    ${flash ? `<div class="lord-flash">${esc(flash)}</div>` : ""}
    ${D.mine.length ? `<div class="mc-sec">His men in your service</div><div class="gov-chips">${D.mine.map((p, i) => `<span class="gov-chip">${esc(p.name)} <span class="t">${esc(p.tag)}</span>${p.off ? ` <button class="chip-x" data-off="${i}" title="Pay him off: he goes home">Pay off</button>` : ""}</span>`).join("")}</div>` : ""}
    <div class="lord-acts"><button class="btn" id="lordBye">Take your leave</button></div>`;
  if (!full && html === lastHtml) return;
  lastHtml = html; el.innerHTML = html;
  document.getElementById("lordTitle").textContent = `The camp of ${T.name}`;
  const pe = document.getElementById("lordPort");
  portrait(lordLook(T), "lord:" + T.id).then(u => { if (u && pe) { pe.style.backgroundImage = `url(${u})`; pe.classList.add("drawn"); } });
  for (const b of el.querySelectorAll(".stepper button")) b.onclick = () => { want = Math.max(1, Math.min(D.men, n + +b.dataset.n)); window.__uisfx && window.__uisfx.click && window.__uisfx.click(); render(true); };
  for (const b of el.querySelectorAll("[data-off]")) b.onclick = () => { const m = D.mine[+b.dataset.off]; if (m && m.off) { m.off(); window.__foley && window.__foley.cmp && window.__foley.cmp("purse", 0.4); setTimeout(() => render(true), 400); } };
  const h = document.getElementById("lordHire");
  if (h) h.onclick = () => {
    const err = D.hire(n);
    if (err === "pending") { flash = ""; render(true); return; }
    if (err) { flash = err; render(true); return; }
    D.done(n);
  };
  document.getElementById("lordBye").onclick = () => G.showLord(null);
}

// ---- Frontier: the camps the server tells of, made as you come near them, and their lords' deals ----
export class TribesMP {
  constructor(game) { this.game = game; this.w = game.w; this.camps = new Map(); }
  set(list) { for (const d of list || []) this.one(d); }
  one(d) {
    const T = TRIBE[d.tribe]; if (!T) return;
    let c = this.camps.get(d.id);
    if (!c) { c = { id: d.id, T, x: d.x, z: d.z, ry: d.ry, built: false, st: {} }; this.camps.set(d.id, c); }
    c.st = { offer: !!d.offer, men: d.men | 0, backAt: performance.now() + (d.back || 0) };
    if (cur === c) render(true);
  }
  // (what you pay in Frontier: stone from the store to hire, and his keep after — more rations than a settler eats)
  deal(c) {
    const g = this.game, T = c.T, st = c.st, each = MERC.hire[T.id] || 10, eats = MERC.eats[T.id] || 2;
    const back = Math.max(1, Math.ceil((st.backAt - performance.now()) / DAY_MS));
    const mine = [...g.settlers.values()].filter(v => v.merc && v.owned());
    const say = !st.offer || st.men <= 0 ? away(c, back)
      : `${mine.length ? "You keep your word to my men, I hear. Good." : "We don't often see anyone from the homesteads out this far."} I have ${st.men} ${st.men === 1 ? T.one : T.kind} who'll serve you. ${each} stone a head, for the hall I'm raising — and they eat at your fire after, ${eats} men's share each, or they come home.`;
    return { say, can: st.offer && st.men > 0, men: st.men, each, base: 0, unit: "stone", have: g.stock.stone | 0, waiting: !!c.waiting,
      offNote: "from your homestead's store", wageV: `${eats} rations`, wageN: "his keep: what one settler eats, times that",
      purse: `Your store: ${g.stock.stone | 0} stone · ${g.stock.food | 0} food${mine.length ? ` · ${mine.length} hired, eating as ${mine.reduce((a, v) => a + (MERC.eats[v.merc.tribe] || 2), 0)}` : ""}`,
      mine: mine.filter(v => v.merc.tribe === T.id).map(v => ({ name: v.name, tag: v.follow ? "with you" : "at the homestead", off: () => g.net.send({ t: "mercoff", id: v.id }) })),
      hire: n => { if (Math.hypot(G.player.pos.x - c.x, G.player.pos.z - c.z) > 13) return "Come closer to talk terms."; c.waiting = true; setTimeout(() => { c.waiting = false; if (cur === c) render(true); }, 2500); g.net.send({ t: "hire", camp: c.id, n }); return "pending"; },
      done: n => {
        c.waiting = false;
        UI.bark(T.lord, n === 1 ? "He's yours. Feed him well." : "They're yours. Feed them well.", 3.5);
        G.showLord(null);
        UI.hint(`${n === 1 ? `Your ${T.one} follows` : `Your ${T.kind} follow`} you. Talk to ${n === 1 ? "him" : "one"} (F) to send ${n === 1 ? "him" : "them"} home to your homestead, or pay ${n === 1 ? "him" : "them"} off.`, 7);
      } };
  }
  update(dt) {
    const p = G.player && G.player.pos; if (!p || (this.w.cave && this.w.cave.inside)) return campSound(0);
    let near = Infinity;
    for (const c of this.camps.values()) {
      const d = Math.hypot(p.x - c.x, p.z - c.z); if (c.built) near = Math.min(near, d);
      if (!c.built && d < 320) {
        /* (the camp as made is the camp from now on: its lord's F hands it to the screen) */
        const b = buildCamp(this.w, c.T, { x: c.x, z: c.z, ry: c.ry });
        Object.assign(b, { id: c.id, st: c.st, built: true, seen: c.seen, deal: cc => this.deal(cc) });
        this.camps.set(c.id, b); continue;
      }
      if (!c.built) continue;
      if (!c.lord && d < NEAR) campPeople(c);
      else if (c.lord && d > FAR) campClear(c);
      c.flag.rotation.y = Math.sin(G.time * 1.3 + c.x) * 0.18;
      if (c.lord && !c.seen && d < 14) { c.seen = true; UI.hint(`${c.T.lord}'s camp — ${c.T.name}. Speak with him (F) about hiring men.`, 6); }
    }
    campSound(near);
  }
  list() { return [...this.camps.values()].map(c => ({ x: c.x, z: c.z, name: c.T.name, lord: c.T.lord, offer: c.st.offer && c.st.men > 0, colour: c.T.coat })); }
}
