window.__noDeploy = true;   // (battles against bots open on placing the company: these scripts skip it)
// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// The shots for the trailer and the short. Each is staged in the game and
// filmed with the rig, in either shape:
//
//   const { film } = await import("./tools/film.js");
//   await film.take("harbour", "wide");     // 1920 x 1080, for the trailer
//   await film.take("harbour", "tall");     // 1080 x 1920, for the short
//
// Frames go to the capture server as <shape>/<shot>/0000.jpg and onwards.
// Not part of the game.

import { G, Actor, setAtmo, blendAtmo, input } from "../js/engine.js";
import { THREE, MAT } from "../js/core.js";
import { startChapter, writeSave, loadSave, LOOKS } from "../js/story.js";
import { CABIN, CLEARING, FIRE, HUNT, STACK } from "../js/woods.js";
import { Hunt } from "../js/hunt.js";
import { BUILDINGS } from "../js/town.js";
import { makeLantern, ensureModel } from "../js/models.js";
import { rig } from "./rig.js";

const wait = ms => new Promise(r => setTimeout(r, ms));
const V = (x, y, z) => [x, y, z];
// a point in the cabin's own frame (x across, z out of the door), at height y above the cabin floor
const cab = (lx, y, lz) => { const c = Math.cos(CABIN.ry), s = Math.sin(CABIN.ry); return [CABIN.x + lx * c + lz * s, (G.world.cabinY || G.world.cy) + y, CABIN.z - lx * s + lz * c]; };
const gy = (x, z) => G.world.heightAt(x, z);
const L = rig.lerp.bind(rig), E = t => rig.ease(t);

// bring a chapter up, let its first seconds play out unseen, then set the light
async function chapter(n, opts = {}, save = null, settle = 2.5) {
  G.demoGate = null;
  if (save) writeSave(save);
  G.mode = "play";
  startChapter(n, opts);
  await wait(1800);
  rig.run(settle);
}

// the town, laid out as a finished settlement in the style of an age
const TOWN_PLAN = ["cabin", "cabin", "bakery", "market", "cabin", "townhall", "church", "cabin", "sawmill", "well", "cabin", "brickworks", "cabin"];
async function preloadTown(tier) {
  const keys = ["cabin", "well", "woodshed", `town/lamp_${tier >= 4 ? 4 : 1}`];
  for (const t of ["house", "bakery", "market", "townhall", "church", "sawmill", "brickworks"]) keys.push(t === "house" ? (tier > 1 ? `town/house_${tier}` : "cabin") : `town/${t}_${tier}`);
  if (tier >= 3) keys.push(`town/fountain_${tier}`);
  await Promise.all(keys.map(k => ensureModel(k)));
}
function showcaseTown(tier) {
  const t = G.town; if (!t) return;
  for (const b of t.S.buildings.filter(b => b.type !== "field")) { const g = t.vis.get(b); if (g) { G.world.root.remove(g); if (g.userData.col) g.userData.col.disabled = true; } }
  t.S.buildings = t.S.buildings.filter(b => b.type === "field");
  // (a town as towns grew: a crooked high street through the market square, two lanes off it, the houses shoulder to
  //  shoulder along them with their doors on the street; the church, the hall and the market about the square)
  const ways = [[[-1, 0.15], [0.10, 0.0]], [[1, -0.1], [-0.14, 0.0]], [[0.25, 1], [0.0, 0.2]], [[-0.2, -1], [0.0, -0.16]]].map(([d, bend]) => { const l = Math.hypot(...d); return u => [FIRE.x + d[0] / l * u + bend[1] * u * u / 14 - d[1] / l * bend[0] * u * u / 8, FIRE.z + d[1] / l * u + d[0] / l * bend[0] * u * u / 8]; });
  const rnd = k => { const q = Math.sin(k * 127.1 + 11.7) * 43758.5453; return q - Math.floor(q); };
  const spotFor = (type, k) => { const D = BUILDINGS[type].d || 4, W = BUILDINGS[type].w || 4, civic = /townhall|church|market|well/.test(type);
    for (let u = civic ? 8 : 9; u < 36; u += 0.5) for (let n = 0; n < ways.length * 2; n++) { const w = ways[(n + k) % ways.length], sd = n < ways.length ? 1 : -1, [x0, z0] = w(u), [x1, z1] = w(u + 0.6), l = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / l * sd, nz = (x1 - x0) / l * sd, off = 2.5 + D / 2 + rnd(k) * 0.5;
      const x = x0 + nx * off, z = z0 + nz * off, ry = Math.atan2(-nx, -nz) + (rnd(k + 40) - 0.5) * 0.12; if (t.fits(type, x, z, ry)) return { x, z, ry }; }
    return null; };
  let i = 0;
  for (const type of TOWN_PLAN) {
    const spot = spotFor(type, i); i++;
    if (!spot) continue;
    const def = BUILDINGS[type];
    const b = { type, x: spot.x, z: spot.z, ry: spot.ry, logs: def.cost, got: { ...(def.mats || {}) }, done: true, tier: Math.min(tier, type === "well" && tier === 2 ? 2 : tier) };
    t.S.buildings.push(b); t.show(b);
  }
  t.streetLvl = null; t.updateStreets();
}

export const SHOTS = {
  harbour: {
    secs: 6.5,
    async stage() { await chapter(1); setAtmo("evening"); },
    cam: (t, c) => rig.look(c, L(V(-18, 3.5, -78), V(-8, 3.0, -71), E(t)), L(V(8, 5, -36), V(11, 4.6, -36), E(t)), 45),
  },
  lane: {
    secs: 5,
    // down the lane at dusk, toward the house by the harbour
    async stage() { await chapter(1); setAtmo("dusk"); MAT.lit.emissiveIntensity = 1.2; },
    cam: (t, c) => rig.look(c, L(V(28, 1.7, -1.0), V(20, 1.65, -1.1), E(t)), V(9, 2.6, -2.4), 50),
  },
  torches: {
    secs: 5.5,
    // from the dark hall, through the open front door, the watch waiting in the lane
    async stage() { await chapter(2, {}, null, 1.5); setAtmo("night"); G.world.setDoor(true, true); MAT.lit.emissiveIntensity = 0.8; },
    cam: (t, c) => rig.look(c, L(V(15.4, 1.5, -8.8), V(14.9, 1.35, -7.2), E(t)), L(V(12.6, 1.7, 1.5), V(12.3, 1.8, 1.5), E(t)), 32 + 8 * E(t)),
  },
  square: {
    secs: 5.5,
    async stage() { await chapter(3); setAtmo("dawn"); },
    cam: (t, c) => rig.look(c, L(V(9, 1.8, 36), V(7, 4.8, 33.5), E(t)), L(V(0, 2.6, 44), V(0, 2.2, 44), t), 50),
  },
  gate: {
    secs: 5,
    // (the postern's marker off: it shows through the walls in play, as a guide, and on film it's a pale card in the wall)
    async stage() { await chapter(4); setAtmo("mist"); if (G.world && G.world.posternGlow) G.world.posternGlow.visible = false; },
    cam: (t, c) => { if (G.world && G.world.posternGlow) G.world.posternGlow.visible = false; rig.look(c, L(V(-37.6, 1.4, 42), V(-37.2, 1.35, 47.5), E(t)), V(-35, 3.0, 67), 50); },
  },
  road: {
    secs: 6.5,
    // walking the road north-east, the forks and the woods closing in ahead
    async stage() { await chapter(5); setAtmo("afternoon"); G.player.place(24, -38, 0); },
    cam(t, c) {
      const x = L([0, 26], [2.2, 4], E(t)), from = [x[0], gy(x[0], x[1]) + 1.75, x[1]];
      const a = L([9, -16], [18, -34], E(t));
      rig.look(c, from, [a[0], gy(a[0], a[1]) + 2.4, a[1]], 50);
    },
  },
  clearing: {
    secs: 5.5,
    async stage() { await chapter(6, {}, { clearing: {} }); setAtmo("evening"); },
    cam: (t, c) => rig.look(c, L(cab(-5, 1.3, 13), cab(-2.5, 1.35, 8.5), E(t)), cab(0, 1.7, 0), 50),
  },
  felling: {
    secs: 5,
    hands: true,
    // first person, as you play it: one last swing, and a spruce at the edge of the clearing comes down
    async stage() {
      await chapter(6, {}, { clearing: { axe: true, first: true } });
      setAtmo("afternoon");
      const w = G.world, pl = G.player;
      const tr = w.fellable.filter(f => f.state === "up").sort((a, b) => Math.hypot(a.x - CLEARING.x, a.z - CLEARING.z) - Math.hypot(b.x - CLEARING.x, b.z - CLEARING.z))[0];
      const dx = CLEARING.x - tr.x, dz = CLEARING.z - tr.z, l = Math.hypot(dx, dz);
      // a spruce's skirts reach nearly four metres, so stand clear of them, facing the trunk
      pl.place(tr.x + dx / l * 7.5, tr.z + dz / l * 7.5, Math.atan2(dx, dz));
      pl.giveAxe(true);
      this.tree = tr; this.dir = [dx / l, dz / l];
    },
    tick(t, i) {
      const pl = G.player, tr = this.tree;
      pl.yaw = Math.atan2(pl.pos.x - tr.x, pl.pos.z - tr.z);
      // eyes on the crown, then following it down as it goes
      pl.pitch = i < 30 ? 0.2 : 0.2 - Math.min(1, (i - 30) / 60) * 0.3;
      // the last swing lands, and the tree goes over away from you, as the game's own fell() has it
      if (i === 8) pl.swing(() => {
        const dx = -this.dir[0], dz = -this.dir[1];
        tr.state = "falling"; tr.fall = 0; tr.col.disabled = true;
        tr.dir = { x: dx, z: dz }; tr.axis = new THREE.Vector3(dz, 0, -dx);
      });
    },
  },
  deer: {
    secs: 8,
    async stage() {
      await chapter(6, {}, { clearing: { axe: true } });
      setAtmo("evening");
      const w = G.world; w.huntOpen = true;
      G.player.place(CLEARING.x, CLEARING.z, 0);
      this.hunt = new Hunt(w, { x: HUNT.x, z: HUNT.z, r: 6 });
      this.hunt.spawn("deer", 3); this.hunt.spawn("hare", 2);
      rig.run(2);
      // a place to watch from with nothing in the way: round the glade until the line to its middle is clear
      const col = w.col, at = (x, z) => new THREE.Vector3(x, gy(x, z) + 0.9, z);
      this.eye = null;
      for (let a = this.a0 ?? Math.PI; a < (this.a0 ?? Math.PI) + Math.PI * 2 && !this.eye; a += 0.2) {
        const x = HUNT.x + Math.cos(a) * 11, z = HUNT.z + Math.sin(a) * 11;
        if (!col.solidAt(x, gy(x, z) + 1, z, 0.8) && col.lineOfSight(at(x, z), at(HUNT.x, HUNT.z))) this.eye = [x, z];
      }
      this.eye = this.eye || [HUNT.x - 11, HUNT.z];
    },
    cam(t, c) {
      const [x, z] = this.eye, alive = this.hunt.animals.filter(a => a.alive);
      const cx = alive.reduce((s, a) => s + a.pos.x, 0) / (alive.length || 1), cz = alive.reduce((s, a) => s + a.pos.z, 0) / (alive.length || 1);
      const k = 0.15 + 0.1 * t;
      rig.look(c, [x + (cx - x) * k, gy(x, z) + 0.75, z + (cz - z) * k], [cx, gy(cx, cz) + 0.7, cz], 38);
    },
  },
  hare: {
    secs: 4,
    async stage() {
      await chapter(6, {}, { clearing: { axe: true } });
      setAtmo("evening");
      const w = G.world; w.huntOpen = true;
      G.player.place(CLEARING.x, CLEARING.z, 0);
      this.hunt = new Hunt(w, { x: HUNT.x, z: HUNT.z, r: 6 });
      this.hunt.spawn("hare", 1);
      const h = this.hunt.animals[0]; this.h = h;
      h.state = "walk"; h.t = 99; h.yaw = 0; h.target = { x: h.pos.x, z: h.pos.z + 40 };
    },
    tick(t) { const h = this.h; h.t = 99; if (t > 0.45 && h.state !== "flee") h.startle({ x: h.pos.x, z: h.pos.z - 3 }); },
    cam(t, c) { const h = this.h; rig.look(c, [h.pos.x + 2.6, gy(h.pos.x, h.pos.z) + 0.5, h.pos.z - 0.6], [h.pos.x, h.pos.y + 0.2, h.pos.z], 40); },
  },
  bow: {
    secs: 4.5,
    hands: true,
    async stage() {
      await chapter(6, {}, { clearing: { axe: true } });
      setAtmo("evening");
      const w = G.world, pl = G.player; w.huntOpen = true;
      this.hunt = new Hunt(w, { x: HUNT.x, z: HUNT.z, r: 4 });
      this.hunt.spawn("deer", 1);
      const d = this.hunt.animals[0]; d.state = "graze"; d.t = 99;
      const at = (x, z) => new THREE.Vector3(x, gy(x, z) + 1.0, z);
      let spot = null;
      for (let a = Math.PI; a < Math.PI * 3 && !spot; a += 0.15) {
        const x = d.pos.x + Math.cos(a) * 10, z = d.pos.z + Math.sin(a) * 10;
        if (!w.col.solidAt(x, gy(x, z) + 1, z, 1.2) && w.col.lineOfSight(at(x, z), at(d.pos.x, d.pos.z))) spot = [x, z];
      }
      spot = spot || [d.pos.x - 10, d.pos.z];
      pl.place(spot[0], spot[1], 0); pl.crouched = true; pl.hasBow = true; pl.arrows = 12; pl.showBow(true);
      this.deer = d;
    },
    cam: null,
    tick(t, i) {
      const pl = G.player, d = this.deer, eye = pl.eyePos();
      const dist = Math.hypot(d.pos.x - pl.pos.x, d.pos.z - pl.pos.z);
      pl.crouched = true; d.t = 99; if (d.alive && d.state !== "flee") d.state = "graze";
      pl.yaw = Math.atan2(-(d.pos.x - pl.pos.x), -(d.pos.z - pl.pos.z)); pl.pitch = Math.atan2(d.pos.y + 0.8 + 0.2 - eye.y, dist);
      // draw from half a second in, and let go a second and a half later
      input.mouseDown = i >= 18 && i < 62;
    },
  },
  lantern: {
    secs: 5.5,
    async stage() {
      await chapter(8, {}, null, 1);
      blendAtmo("dusk", "night", 0.35);
      const w = G.world;
      w.lightFire(false);
      for (const a of w.actors.slice()) a.remove();
      const k = new Actor({ model: "townsman", name: "Kessler", coat: 0x4a4a52, legs: 0x2a2a2e, hat: "hat", hatColor: 0x1e1a18, seed: 88 }, 30, -326, 0);
      const lan = makeLantern(false); k.hold(lan); k.person.setPose("lantern"); k.heavy = true;
      const Lt = w.lightPool[1]; Lt.intensity = 4; Lt.distance = 11; Lt.color.set(0xffc27a); Lt.position.set(0, -0.1, 0); lan.add(Lt);
      k.place(22, -336); k.walk([[30, -337], [40, -338]], 1.2);
      G.player.place(34, -318, 0);
      this.k = k;
    },
    cam(t, c) { const k = this.k; rig.look(c, L(V(27, 1.2 + gy(27, -323), -323), V(28, 1.1 + gy(28, -325), -325), t), [k.pos.x, k.pos.y + 1.4, k.pos.z], 24); },
  },
  hearth: {
    secs: 5,
    async stage() { await chapter(9, { night: true }, { winter: { stack: 6, wood: 12, moss: [0, 1, 2, 3, 4, 5], chinked: true } }, 5); },
    cam: (t, c) => rig.look(c, L(cab(1.3, 1.25, 1.2), cab(0.8, 1.15, 0.6), E(t)), cab(-1.0, 0.55, -2.2), 55),
  },
  snowcabin: {
    secs: 4.5,
    async stage() { await chapter(9, { night: true }, { winter: { stack: 6, wood: 12, moss: [0, 1, 2, 3, 4, 5], chinked: true } }, 5); },
    tick: () => G.player.place(CLEARING.x, CLEARING.z + 12, 0),   // (out of doors, whatever the chapter does: with you inside, the window's dark)
    cam: (t, c) => rig.look(c, L(cab(8.6, 1.9, 8.4), cab(7.6, 1.8, 7.4), E(t)), cab(0.3, 2.0, 0), 50),
  },
  town1: {
    secs: 5,
    async stage() { await chapter(14, {}, TOWNSAVE(), 2); await preloadTown(1); showcaseTown(1); setAtmo("morning"); rig.run(2); },
    cam: (t, c) => { const a = 2.2 + t * 0.35; rig.look(c, [FIRE.x + Math.cos(a) * 34, gy(FIRE.x, FIRE.z) + 15, FIRE.z + Math.sin(a) * 34], [FIRE.x, gy(FIRE.x, FIRE.z) + 2, FIRE.z], 50); },
  },
  town2: {
    secs: 5,
    async stage() { await chapter(14, {}, TOWNSAVE(), 2); await preloadTown(2); showcaseTown(2); setAtmo("afternoon"); rig.run(2); },
    cam: (t, c) => { const a = 2.55 + t * 0.35; rig.look(c, [FIRE.x + Math.cos(a) * 42, gy(FIRE.x, FIRE.z) + 27, FIRE.z + Math.sin(a) * 36], [FIRE.x, gy(FIRE.x, FIRE.z) + 2, FIRE.z], 50); },
  },
  town3: {
    secs: 5,
    async stage() { await chapter(14, {}, TOWNSAVE(), 2); await preloadTown(3); showcaseTown(3); setAtmo("evening"); rig.run(2); },
    cam: (t, c) => { const a = 2.9 + t * 0.35; rig.look(c, [FIRE.x + Math.cos(a) * 44, gy(FIRE.x, FIRE.z) + 30, FIRE.z + Math.sin(a) * 38], [FIRE.x, gy(FIRE.x, FIRE.z) + 1, FIRE.z], 50); },
  },
  city: {
    secs: 7,
    async stage() { await chapter(14, {}, TOWNSAVE(), 2); await preloadTown(4); showcaseTown(4); blendAtmo("dusk", "night", 0.5); rig.run(2); },
    cam: (t, c) => { const a = 2.9 + t * 0.5, r = 46 - t * 4, h = 30 + t * 5; rig.look(c, [FIRE.x + Math.cos(a) * r, gy(FIRE.x, FIRE.z) + h, FIRE.z + Math.sin(a) * r], [FIRE.x, gy(FIRE.x, FIRE.z) + 5, FIRE.z], 55); },
  },
  raid: {
    secs: 4.5,
    // night, and the raiders coming down the road with their torches, toward the houses and the fire
    async stage() {
      await chapter(14, {}, TOWNSAVE(), 2); await preloadTown(2); showcaseTown(2);
      const t = G.town; t.t = t.dayLen * (Math.floor(t.t / t.dayLen) + 0.83); rig.run(1.5);
      t.S.raid = { next: 0, count: 1 }; if (t.raids) t.raids.start();
      this.band = t.raids ? t.raids.band.length : 0; this.cx = this.cz = null;
      rig.run(1.2);
    },
    // (behind the band, low, following them down into the settlement toward the fire)
    cam(t, c) {
      const band = (G.town.raids ? G.town.raids.band : []).filter(r => r.alive);
      let x = 0, z = 0; for (const r of band) { x += r.pos.x; z += r.pos.z; }
      if (band.length) { x /= band.length; z /= band.length; } else { x = FIRE.x; z = FIRE.z + 20; }
      this.cx = this.cx == null ? x : this.cx + (x - this.cx) * 0.08; this.cz = this.cz == null ? z : this.cz + (z - this.cz) * 0.08;
      const dx = FIRE.x - this.cx, dz = FIRE.z - this.cz, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
      const fx = this.cx - ux * 5.5 + uz * 1.6, fz = this.cz - uz * 5.5 - ux * 1.6;
      rig.look(c, [fx, gy(fx, fz) + 3.4, fz], [this.cx + ux * 9, gy(this.cx, this.cz) + 1.3, this.cz + uz * 9], 55);
    },
  },
  raise: {
    secs: 6,
    // a cabin going up: the stakes and the line, the logs piling, then the walls and the roof — the camera circling
    async stage() {
      await chapter(14, {}, TOWNSAVE(), 2); setAtmo("morning");
      const t = G.town;
      let spot = null;
      for (let r = 12; r < 30 && !spot; r += 0.8) for (let a = 0.3; a < 6.3 && !spot; a += 0.2) { const x = FIRE.x + Math.cos(a) * r, z = FIRE.z + Math.sin(a) * r, ry = Math.atan2(FIRE.x - x, FIRE.z - z); if (t.fits("cabin", x, z, ry)) spot = { x, z, ry }; }
      const b = { type: "cabin", x: spot.x, z: spot.z, ry: spot.ry, logs: 0, dug: 0, done: false, door: true };
      t.S.buildings.push(b); t.show(b); this.b = b;
      rig.run(1);
    },
    tick(t, i) {
      const b = this.b, T = G.town, cost = BUILDINGS.cabin.cost;
      if (i % 4 === 0 && b.logs < cost && i < 110) { b.logs = Math.min(cost, b.logs + 1); T.show(b); }
      if (i === 120 && !b.done) { b.done = true; T.show(b); }
      noSign(b);
    },
    cam(t, c) { const b = this.b, a = b.ry + 0.6 + t * 1.3, r = 11 - t * 2; rig.look(c, [b.x + Math.sin(a) * r, gy(b.x, b.z) + 3.2 + t * 1.5, b.z + Math.cos(a) * r], [b.x, gy(b.x, b.z) + 1.6, b.z], 55); },
  },
  ride: {
    secs: 6,
    // at a gallop down the road through the forest, the camera riding alongside
    async stage() {
      await chapter(14, {}, TOWNSAVE(), 2); setAtmo("afternoon");
      const w = G.world, pl = G.player, R = w.road;
      const i0 = Math.floor(R.length * 0.55);
      pl.place(R[i0].x, R[i0].z, 0); pl.mount(); this.i = i0;
      // a rider in the saddle (you, as others see you)
      const { makePerson } = await import("../js/models.js");
      const rider = this.rider = makePerson({ ...LOOKS[G.who === "sister" ? "sister" : "brother"], seed: 7 });
      rider.sitting = 1; rider.root.position.set(0, 1.02, 0.05); pl.horse.root.add(rider.root);
      rig.run(0.5);
    },
    cam(t, c) {
      const pl = G.player, fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw), sx = Math.cos(pl.yaw), sz = -Math.sin(pl.yaw);
      if (this.rider) this.rider.update(1 / 30, 0);
      const side = 2.2 - t * 3.2, x = pl.pos.x - fx * 5.2 + sx * side, z = pl.pos.z - fz * 5.2 + sz * side;
      rig.look(c, [x, gy(x, z) + 2.6, z], [pl.pos.x + fx * 5, pl.pos.y + 1.6, pl.pos.z + fz * 5], 55);
    },
    tick(t, i) {
      const pl = G.player, R = G.world.road;
      // (along the road, toward the clearing, looking a little ahead)
      let best = 0, bd = 1e9; for (let k = 0; k < R.length; k++) { const d = Math.hypot(R[k].x - pl.pos.x, R[k].z - pl.pos.z); if (d < bd) { bd = d; best = k; } }
      const q = R[Math.min(R.length - 1, best + 14)];
      pl.yaw = Math.atan2(-(q.x - pl.pos.x), -(q.z - pl.pos.z)); pl.pitch = -0.08;
      input.keys.add("KeyW"); input.keys.add("ShiftLeft");
    },
    done() { input.keys.delete("KeyW"); input.keys.delete("ShiftLeft"); G.player.dismount(); },
  },
  cavefight: {
    secs: 6,
    // deep in the caves: a raiders' fire in a far hall, and them rising to come for you
    async stage() {
      await chapter(14, {}, TOWNSAVE(), 2);
      const c = G.world.cave, orig = Math.random; Math.random = () => 0.2;
      c.enter(); await wait(1500); Math.random = orig;
      const b = c.band[0], h = c.halls.find(h => Math.hypot(h.x - b.a.pos.x, h.z - b.a.pos.z) < h.r + 3);
      this.h = h; this.c = c;
      G.hurt = () => {};
      // stand at the hall's edge, facing its fire
      const a = Math.atan2(c.halls[0].z - h.z, c.halls[0].x - h.x);
      this.from = [h.x + Math.cos(a) * (h.r - 2.5), h.z + Math.sin(a) * (h.r - 2.5)];
      G.player.place(this.from[0], this.from[1], 0);
      rig.run(0.3);
    },
    cam(t, c) {
      // (backing away down the tunnel as they come for you — they stay just ahead of the lens)
      const h = this.h, [fx, fz] = this.from, dx = fx - h.x, dz = fz - h.z, l = Math.hypot(dx, dz) || 1;
      let k = t < 0.3 ? 0 : E((t - 0.3) / 0.7) * 6;
      // (never back into the rock)
      while (k > 0 && this.c.sd(fx + dx / l * k, fz + dz / l * k) < 1.8) k -= 0.2;
      const x = fx + dx / l * k, z = fz + dz / l * k;
      G.player.place(x + dx / l * 3, z + dz / l * 3, 0);
      rig.look(c, [x, gy(x, z) + 1.9, z], [h.x, gy(h.x, h.z) + 1.0, h.z], 60);
    },
    done() { this.c.leave(); },
  },
  rising: {
    secs: 6,
    // the settlement risen: red rags against the rest, fighting in the square at dusk
    async stage() {
      await chapter(14, {}, TOWNSAVE(), 2); setAtmo("evening");
      const R = await import("../js/rebellion.js"), t = G.town;
      G.player.place(FIRE.x + 40, FIRE.z + 40, 0); G.hurt = () => {};
      const om = t.mood.bind(t); let n = 0; t.mood = () => ({ value: [20, 60][n++ % 2], why: [] });
      R.startRevolt(t); t.mood = om;
      for (const a of t.actors) if (a.settler && !a.settler.child) a.place(FIRE.x + (Math.random() - 0.5) * 8, FIRE.z + (Math.random() - 0.5) * 8);
      // (the fighting goes on in its own time: let it get going before the camera turns over)
      for (let i = 0; i < 40; i++) { rig.run(0.1); await wait(100); }
    },
    cam(t, c) {
      // (from the side of the fire away from the cabin, where nothing stands in the way)
      const a0 = Math.atan2(FIRE.z - CABIN.z, FIRE.x - CABIN.x), a = a0 - 0.5 + t * 1.0;
      rig.look(c, [FIRE.x + Math.cos(a) * 6, gy(FIRE.x, FIRE.z) + 2.0, FIRE.z + Math.sin(a) * 6], [FIRE.x, gy(FIRE.x, FIRE.z) + 1.1, FIRE.z], 58);
    },
  },
  snowtown: {
    secs: 6,
    // the settlement under snow, smoke going up, the light going
    async stage() {
      await chapter(14, {}, TOWNSAVE(), 2); await preloadTown(2); showcaseTown(2);
      // (the middle of a winter's day: the season lays the snow itself)
      const t = G.town; t.day = 6; t.t = t.dayLen * 6.3; rig.run(2); setAtmo("snowday");
    },
    tick() { G.world.setSnow(1, 0.7); },
    cam: (t, c) => { const a = 4.1 + t * 0.45; rig.look(c, [FIRE.x + Math.cos(a) * 40, gy(FIRE.x, FIRE.z) + 12 + t * 3, FIRE.z + Math.sin(a) * 40], [FIRE.x, gy(FIRE.x, FIRE.z) + 2, FIRE.z], 48); },
  },
  newroad: {
    secs: 6.5,
    // the new road cut through the forest, and the clearing at the end of it
    async stage() {
      await chapter(14, {}, TOWNSAVE(), 2); setAtmo("morning");
      const t = G.town; G.ask = () => Promise.resolve("Neuhof"); t.S.playSecs = 2500; t.S.colonyAsked = false; t._colT = 0; G.lockMove = false; G.cine = null;
      t.update(0.1); await wait(300);
      const btn = document.querySelector("#tradeList .plan"); if (btn) btn.click();
      await wait(2500);
      this.col = t.S.colonies[0];
      rig.run(1);
    },
    cam(t, c) {
      const R = this.col.road, k = Math.min(R.length - 2, Math.floor(E(t) * (R.length - 2))), f = E(t) * (R.length - 2) - k;
      const x = R[k][0] + (R[k + 1][0] - R[k][0]) * f, z = R[k][1] + (R[k + 1][1] - R[k][1]) * f;
      rig.look(c, [x, gy(x, z) + 4.5, z], [this.col.x, gy(this.col.x, this.col.z) + 1, this.col.z], 55);
    },
  },
  cave: {
    secs: 5,
    // down in the caves: along a tunnel by lantern light, toward a torch in the next hall
    async stage() {
      await chapter(14, {}, TOWNSAVE(), 2); setAtmo("afternoon");
      const c = G.world.cave; c.enter(); await wait(1500);
      this.a = c.halls[0]; this.b = c.halls[1];
      rig.run(0.5);
    },
    cam(t, c) {
      const a = this.a, b = this.b, k = 0.15 + E(t) * 0.5;
      const x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
      const y = G.world.heightAt(x, z) + 1.7 + Math.sin(t * 9) * 0.03;
      rig.look(c, [x, y, z], [b.x, G.world.heightAt(b.x, b.z) + 3.4, b.z], 62);
    },
    done() { G.world.cave && G.world.cave.leave(); },
  },
  shops: {
    secs: 5.5,
    // the settlers' own shops in a row, each with its colours and its banner, in the evening light
    async stage() {
      await chapter(14, {}, TOWNSAVE(), 2); setAtmo("evening");
      const econ = await import("../js/economy.js"), t = G.town;
      const kinds = ["bread", "meats", "lumber", "iron", "stone"], owners = ["Marta", "Tomas", "Grete", "Jan", "Liesel"];
      this.row = [];
      // (a line of open ground for them, on the far side of the fire from the cabin)
      let z0 = CLEARING.z + 8;
      for (let dz = 0; dz < 16; dz += 0.5) { const z = CLEARING.z + 8 + dz; if ([0, 1, 2, 3, 4].every(i => t.fits("shop", CLEARING.x - 13 + i * 6.2, z, Math.PI))) { z0 = z; break; } }
      kinds.forEach((k, i) => {
        const x = CLEARING.x - 13 + i * 6.2, z = z0;
        const c = { owner: owners[i], kind: k, x, z, ry: Math.PI, built: true, stock: 5, logs: 10 };
        c.brand = econ.makeBrand(k, c.owner, 4000 + i * 1777); c.name = c.brand.name;
        t.S.companies.push(c); t.showShop(c); this.row.push(c);
      });
      rig.run(1);
    },
    cam(t, c) {
      const a = this.row[0], b = this.row[this.row.length - 1], k = E(t);
      const x = a.x - 3 + (b.x - a.x + 6) * k, z = a.z - 8.5;
      rig.look(c, [x, gy(x, z) + 2.1, z], [x + 2.5, gy(x, a.z) + 2.2, a.z], 55);
    },
  },
  mine: {
    secs: 6,
    hands: true,
    // your own pick at a copper rock out in the woods, the ore breaking loose
    async stage() {
      await chapter(14, {}, TOWNSAVE(), 2); setAtmo("afternoon");
      const k = G.world.rocks.find(r => r.kind === "copper");
      G.player.place(k.x + 2.5, k.z + 0.6, 0); G.player.yaw = Math.atan2(-(k.x - G.player.pos.x), -(k.z - G.player.pos.z)); G.player.pitch = -0.2;
      rig.run(1);
      G.body.tools.pick = 4; G.player.wield("pick");
    },
    tick(t, i) { input.click = i % 24 === 2; },
    // (the hands are fixed to the view, so for a tall frame this is filmed wide and large, and cut down)
    done() { input.click = false; },
  },
};
// ---- the story's people, as the chapters dress them ----
const settlerLookFor = p => p.sex === "f" ? { model: "townswoman", name: p.name, skirt: true, apron: 0xe6dcc8, hat: "bonnet", seed: p.seed, coat: 0x5a3b32, skirtColor: 0x3e4a5c, scale: p.child ? 0.72 : 1 }
  : { model: "townsman", name: p.name, hat: "cap", seed: p.seed, coat: 0x4d5a3c, legs: 0x3a3028, scale: p.child ? 0.72 : 1 };
const AMTMANN = { model: "magistrate", name: "The Amtmann", coat: 0x2a2630, legs: 0x1e1c22, hair: 0x6a5a4a, hat: "hat", collar: 0xf0ebe0, beard: 0x5a4a3a, seed: 33 };
const KESSLER = { model: "townsman", name: "Kessler", coat: 0x4a4a52, legs: 0x2a2a2e, hat: "hat", hatColor: 0x1e1a18, seed: 88 };
const GUARD = s => ({ model: "watchman", name: "Watchman", coat: 0x7a2a26, legs: 0x2a2a30, vest: 0xc8b890, hat: "helmet", sash: 0xe0d8c0, seed: s });
// a build site's card, left off the film
const noSign = b => { const g = G.town && G.town.vis.get(b); if (g) for (const ch of g.children) if (ch.position.y > 3) ch.visible = false; };

Object.assign(SHOTS, {
  // spring: two strangers on the road, a woman and a boy, coming up toward the smoke of the fire
  stranger: {
    secs: 6,
    async stage() {
      await chapter(14, {}, { ...TOWNSAVE(), town: { ...TOWNSAVE().town, people: [] } }, 2); setAtmo("morning");
      const R = G.world.road, r0 = R[R.length - 22];
      this.m = new Actor(settlerLookFor({ name: "Marta", sex: "f", seed: 301 }), r0.x, r0.z, 0);
      this.p = new Actor(settlerLookFor({ name: "Pieter", sex: "m", seed: 302, child: true }), r0.x + 0.8, r0.z + 0.6, 0);
      this.m.walkTo(FIRE.x - 2.5, FIRE.z - 3.2, 1.1); this.p.walkTo(FIRE.x - 1.6, FIRE.z - 3.6, 1.1);
      this.r0 = r0; rig.run(0.5);
    },
    cam(t, c) {
      const m = this.m.pos, k = E(t), dx = FIRE.x - this.r0.x, dz = FIRE.z - this.r0.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
      // (ahead of them on the road, low, drawing back as they come on)
      const d = 7 - k * 1.5, x = m.x + ux * d - uz * 2.2, z = m.z + uz * d + ux * 2.2;
      rig.look(c, [x, gy(x, z) + 1.5, z], [m.x, gy(m.x, m.z) + 1.25, m.z], 45);
    },
  },
  // the first frost: the whole settlement at the fire, and the Amtmann coming up the road with Kessler and a watchman
  amtmann: {
    secs: 6.5,
    async stage() {
      await chapter(14, {}, TOWNSAVE(), 2); setAtmo("dusk");
      const t = G.town, R = G.world.road;
      // (the road where it comes out of the trees, some twenty paces from the fire)
      let r0 = R[R.length - 1], best = 1e9; for (const q of R) { const e = Math.abs(Math.hypot(q.x - FIRE.x, q.z - FIRE.z) - 20); if (e < best) { best = e; r0 = q; } }
      const dx = r0.x - FIRE.x, dz = r0.z - FIRE.z, l = Math.hypot(dx, dz); this.u = [dx / l, dz / l];
      // (everyone in a crescent on the road side of the fire, facing up the road)
      const folk = t.actors.filter(a => a.settler && !a.settler.child);
      for (const a of t.actors) if (a.settler && a.settler.child) { a.path = []; a.place(FIRE.x - this.u[0] * 1.5 + Math.random(), FIRE.z - this.u[1] * 1.5 + Math.random(), Math.atan2(this.u[0], this.u[1])); }
      folk.forEach((a, i) => { const s = (i - (folk.length - 1) / 2) * 1.2, x = FIRE.x + this.u[0] * 2.4 - this.u[1] * s, z = FIRE.z + this.u[1] * 2.4 + this.u[0] * s; a.path = []; a.place(x, z, Math.atan2(this.u[0], this.u[1])); a.settler.job = "idle"; });
      t.work = () => Promise.resolve();
      this.amt = new Actor(AMTMANN, r0.x, r0.z, 0); this.kes = new Actor(KESSLER, r0.x + 1, r0.z + 0.6, 0); this.wm = new Actor(GUARD(95), r0.x - 1, r0.z + 0.4, 0);
      const stop = (k, s) => [FIRE.x + this.u[0] * k - this.u[1] * s, FIRE.z + this.u[1] * k + this.u[0] * s];
      this.amt.walkTo(...stop(6, 0), 1.0); this.kes.walkTo(...stop(6.4, 1.3), 1.0); this.wm.walkTo(...stop(6.6, -1.3), 1.0);
      rig.run(0.5);
    },
    cam(t, c) {
      // (behind the settlers at the fire, low, looking up the road at the three of them coming)
      const u = this.u, k = E(t), back = 4.5 - k * 1.5, x = FIRE.x - u[0] * back - u[1] * 1.2, z = FIRE.z - u[1] * back + u[0] * 1.2;
      const a = this.amt.pos;
      rig.look(c, [x, gy(x, z) + 2.3, z], [a.x, gy(a.x, a.z) + 1.0, a.z], 30);
    },
  },
});
// ---- the battles: the Danes before Hamburg (Part Three), staged as the chapter stages it, and filmed as it's fought ----
const sideMen = al => G.arena ? G.arena.units.filter(u => u.alive && u.al === al && u.a) : [];
const mid = us => { if (!us.length) return null; let x = 0, z = 0; for (const u of us) { x += u.a.pos.x; z += u.a.pos.z; } return { x: x / us.length, z: z / us.length }; };
async function hamburgBattle(secs = 0) {
  G.demoGate = null; window.__noIntro = true; window.__manual = true;
  const { battleById } = await import("../js/history.js");
  const H = battleById("hamburg");
  const b = { ...H, campaign: true, fort: null,
    map: { ...H.map, things: [["town", -1, 3, 1, 1686, 0], ...H.map.things.filter(t => t[0] === "tents")] },
    sides: [{ ...H.sides[0], name: "The city's militia, and Neuhof's company", cos: [{ uni: "hamburg", muster: { musketeer: 12, pike: 4 }, guns: 0, call: { musketeer: "Militiaman" } }, ...H.sides[0].cos] }, H.sides[1]],
    after: H.after, onEnd: () => {} };
  G.storyBattle(b, 16);
  for (let i = 0; i < 60 && !(G.arena && G.arena.live); i++) await wait(100);
  await wait(800);
  rig.run(secs);
}
// the two sides' lines: where each stands, and which way is toward the other
function lines() {
  const A = mid(sideMen(0)), B = mid(sideMen(1)); if (!A || !B) return null;
  const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz) || 1;
  return { A, B, f: [dx / d, dz / d], r: [-dz / d, dx / d], d };
}
Object.assign(SHOTS, {
  // over the city's wall, behind the militia, the Danish columns coming on across the field
  walls: {
    secs: 6,
    async stage() { await hamburgBattle(6); this.L = lines(); },
    cam(t, c) {
      const L = this.L, k = E(t), A = L.A, back = 10 - k * 3;
      const x = A.x - L.f[0] * back - L.r[0] * 5, z = A.z - L.f[1] * back - L.r[1] * 5;
      rig.look(c, [x, gy(x, z) + 7 - k * 0.8, z], [A.x + L.f[0] * 30, gy(A.x + L.f[0] * 30, A.z + L.f[1] * 30) + 1.5, A.z + L.f[1] * 30], 48);
    },
  },
  // the Danes' own line, low and side-on, as it marches up on the city
  danes: {
    secs: 5,
    async stage() { await hamburgBattle(7); },
    cam(t, c) {
      const L = lines(); if (!L) return; const B = L.B, k = E(t);
      this.s ||= { x: B.x, z: B.z }; this.s.x += (B.x - this.s.x) * 0.05; this.s.z += (B.z - this.s.z) * 0.05; const S = this.s;
      const x = S.x - L.r[0] * (17 - k * 2) + L.f[0] * 4, z = S.z - L.r[1] * (17 - k * 2) + L.f[1] * 4;
      rig.look(c, [x, gy(x, z) + 2.6, z], [S.x - L.f[0] * 5, gy(S.x, S.z) + 1.6, S.z - L.f[1] * 5], 42);
    },
    done() { this.s = null; },
  },
  // the wall from the field, as the Danes see it: the militia's volley along the top, the smoke rolling out
  volley: {
    secs: 5.5,
    async stage() { await hamburgBattle(14); this.L = lines(); },
    cam(t, c) {
      const L = this.L, A = L.A, k = E(t), out = 22 - k * 4, x = A.x + L.f[0] * out + L.r[0] * (8 - k * 6), z = A.z + L.f[1] * out + L.r[1] * (8 - k * 6);
      rig.look(c, [x, gy(x, z) + 1.7, z], [A.x, gy(A.x, A.z) + 4, A.z], 42);
    },
  },
  // high over the field: the Danish assault on the works, the smoke over all of it
  press: {
    secs: 6,
    async stage() { await hamburgBattle(24); },
    cam(t, c) {
      const L = lines(); if (!L) return; const k = E(t);
      this.s ||= { x: L.A.x, z: L.A.z }; const S = this.s;
      const x = S.x + L.f[0] * 20 + L.r[0] * (-14 + k * 10), z = S.z + L.f[1] * 20 + L.r[1] * (-14 + k * 10);
      rig.look(c, [x, gy(x, z) + 12 - k * 2, z], [S.x + L.f[0] * 6, gy(S.x, S.z) + 1, S.z + L.f[1] * 6], 50);
    },
    done() { this.s = null; },
  },
});

SHOTS.deer2 = { ...SHOTS.deer, a0: 0 }; SHOTS.deer3 = { ...SHOTS.deer, a0: Math.PI / 2 }; SHOTS.deer4 = { ...SHOTS.deer, a0: Math.PI * 1.5 };

// ---- a battle of the campaign: Austria's army falling on Pressburg, Thököly's rebels holding its walls ----
async function campaignBattle(secs = 0, crown = "austria", town = "Pressburg") {
  G.demoGate = null; window.__noIntro = true; window.__manual = true;
  const m = await import("../js/campaign.js");
  m.openCampaign(true); await wait(1500);
  const K = window.__cmp; K.begin(crown); await wait(600);
  for (const b of document.querySelectorAll("button")) if (/Take up the crown/.test(b.textContent)) b.click();
  let row = null; for (const id of ["hungary", "ottoman", "crimea"]) { row = K.citiesOfNow(K.grid(), id).find(c => c[0] === town); if (row) break; }
  const o = K.march(row); K.fight({ ...o, ct: row });
  await wait(600);
  const go = document.querySelector("[data-mgo]"); if (go) go.click();
  for (let i = 0; i < 80 && !(G.arena && G.arena.live); i++) await wait(100);
  await wait(800);
  rig.run(secs);
}
Object.assign(SHOTS, {
  // high behind the Emperor's regiments as they go forward, the town's walls ahead
  cfield: {
    secs: 6,
    async stage() { await campaignBattle(5); this.L = lines(); },
    cam(t, c) {
      const L = lines() || this.L, A = L.A, k = E(t);
      this.s ||= { x: A.x, z: A.z }; this.s.x += (A.x - this.s.x) * 0.03; this.s.z += (A.z - this.s.z) * 0.03; const S = this.s;
      const x = S.x - L.f[0] * (16 - k * 4) + L.r[0] * 6, z = S.z - L.f[1] * (16 - k * 4) + L.r[1] * 6;
      rig.look(c, [x, gy(x, z) + 9 - k * 2, z], [S.x + L.f[0] * 22, gy(S.x, S.z) + 2, S.z + L.f[1] * 22], 50);
    },
    done() { this.s = null; },
  },
  // the line going forward, low and side-on, the colours over it
  cline: {
    secs: 5,
    async stage() { await campaignBattle(9); },
    cam(t, c) {
      const L = lines(); if (!L) return; const A = L.A, k = E(t);
      this.s ||= { x: A.x, z: A.z }; this.s.x += (A.x - this.s.x) * 0.05; this.s.z += (A.z - this.s.z) * 0.05; const S = this.s;
      const x = S.x - L.r[0] * (10 - k * 2) - L.f[0] * 2, z = S.z - L.r[1] * (10 - k * 2) - L.f[1] * 2;
      rig.look(c, [x, gy(x, z) + 1.6, z], [S.x + L.f[0] * 4, gy(S.x, S.z) + 1.4, S.z + L.f[1] * 4], 46);
    },
    done() { this.s = null; },
  },
  // over it all where they meet: the smoke, the town, the press at the walls
  cclash: {
    secs: 6,
    async stage() { await campaignBattle(22); },
    cam(t, c) {
      const L = lines(); if (!L) return; const k = E(t), m = { x: (L.A.x + L.B.x) / 2, z: (L.A.z + L.B.z) / 2 };
      this.s ||= m; this.s.x += (m.x - this.s.x) * 0.03; this.s.z += (m.z - this.s.z) * 0.03; const S = this.s;
      const a = -0.9 + k * 0.7, x = S.x - Math.cos(a) * L.f[0] * 20 + Math.sin(a) * L.r[0] * 20, z = S.z - Math.cos(a) * L.f[1] * 20 + Math.sin(a) * L.r[1] * 20;
      rig.look(c, [x, gy(x, z) + 11, z], [S.x, gy(S.x, S.z) + 1, S.z], 50);
    },
    done() { this.s = null; },
  },
});

// ---- the campaign trailer's battle, filmed as a film is: the low evening sun, a long lens at a man's height, the volley
//  in slow motion ----
const evening = async secs => {
  G.demoGate = null; window.__noIntro = true; window.__manual = true; window.__battleHour = "evening";
  const PV = await import("../js/pvp.js"), A0 = PV.army();
  window.__duel({ bot: true, army: { ...A0, battle: true, purse: 4000, muster: { musketeer: 40, pike: 10, grenadier: 6, cavalry: 6 }, guns: 2, ground: "open" } });
  for (let i = 0; i < 120 && !(G.arena && G.arena.live); i++) await wait(100);
  await wait(600);
  rig.run(secs);
};
Object.assign(SHOTS, {
  // behind the front rank as it goes forward, at a man's shoulder, the walls ahead through the haze
  cadvance: {
    secs: 6, speed: 0.7, smooth: 0.1,
    async stage() { await evening(4); },
    cam(t, c) {
      const L = lines(); if (!L) return; const A = L.A, k = E(t);
      this.s ||= { x: A.x, z: A.z }; this.s.x += (A.x - this.s.x) * 0.06; this.s.z += (A.z - this.s.z) * 0.06; const S = this.s;
      const x = S.x - L.f[0] * (7 - k * 1.5) + L.r[0] * 2.2, z = S.z - L.f[1] * (7 - k * 1.5) + L.r[1] * 2.2;
      rig.look(c, [x, gy(x, z) + 1.55, z], [S.x + L.f[0] * 40, gy(S.x + L.f[0] * 40, S.z + L.f[1] * 40) + 2.2, S.z + L.f[1] * 40], 30);
    },
    done() { this.s = null; },
  },
  // along the front of the line as it fires: low, side-on, the smoke rolling out over the field, slowed
  cvolley: {
    secs: 6, speed: 0.45, smooth: 0.08,
    async stage() { await evening(10); },
    cam(t, c) {
      const L = lines(); if (!L) return; const A = L.A, k = E(t);
      this.s ||= { x: A.x, z: A.z }; const S = this.s;
      const ax = S.x + L.f[0] * 3.5, az = S.z + L.f[1] * 3.5, along = -9 + k * 5;
      const x = ax + L.r[0] * along, z = az + L.r[1] * along;
      rig.look(c, [x, gy(x, z) + 1.35, z], [S.x + L.r[0] * 6 + L.f[0] * 1.5, gy(S.x, S.z) + 1.5, S.z + L.r[1] * 6 + L.f[1] * 1.5], 34);
    },
    done() { this.s = null; },
  },
  // the other side's line, from in front of it and off its end: low, the muskets levelled at you, slowed
  ccharge: {
    secs: 5, speed: 0.5, smooth: 0.1,
    async stage() { await evening(12); },
    cam(t, c) {
      const L = lines(); if (!L) return; const B = L.B, k = E(t);
      this.s ||= { x: B.x, z: B.z }; const S = this.s;
      const bx = S.x - L.f[0] * 5, bz = S.z - L.f[1] * 5, along = 8 - k * 4;
      const x = bx - L.r[0] * along, z = bz - L.r[1] * along;
      rig.look(c, [x, gy(x, z) + 1.1, z], [S.x - L.r[0] * 2 - L.f[0] * 1, gy(S.x, S.z) + 1.6, S.z - L.r[1] * 2 - L.f[1] * 1], 34);
    },
    done() { this.s = null; },
  },
});

// a settlement to stage the town shots in: people, a field, and the clock at a quiet hour
function TOWNSAVE() {
  const people = ["Marta", "Tomas", "Grete", "Jan", "Liesel", "Hinrich", "Anna", "Claus"].map((name, i) => ({ name, sex: i % 2 ? "m" : "f", seed: 500 + i * 7, job: ["hauler", "woodcutter", "farmer", "baker"][i % 4] }));
  return { unlocked: 14, finishedTutorial: true, town: { store: 40, rye: 80, bread: 20, coin: 50, name: "Forester's Clearing", people, felled: [], logs: [], days: 2.3, buildings: [{ type: "field", x: 22.5, z: -311, ry: 0.35, dug: 3, sown: true, growth: 3, done: true }] } };
}

export const film = {
  // stage a shot and keep its first, middle and last frames, to judge the framing
  async scout(name, shape = "wide") {
    const S = SHOTS[name];
    const [w, h] = shape === "tall" ? [1080, 1920] : shape === "big" ? [2880, 1620] : [1920, 1080];   // ("big": filmed wide and large, to be cut down to a tall frame)
    rig.setup(w, h);
    await S.stage.call(S);
    rig.hands(!!S.hands); rig.setup(w, h);
    const n = Math.round(S.secs * rig.fps);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      G.camOverride = c => { if (S.tick) S.tick.call(S, t, i); if (S.cam) S.cam.call(S, t, c); if (shape === "tall") { c.fov = Math.min(80, (S.cam ? c.fov : 50) * 1.55); c.updateProjectionMatrix(); } if (!S.hands) for (const ch of c.children) if (!ch.isLight) ch.visible = false; };
      const keep = i === 0 || i === Math.floor(n / 2) || i === n - 1;
      (await import("../js/engine.js")).frame(1 / rig.fps, !keep);
      if (keep) await fetch(`/__frame?name=scout/${shape}_${name}_${i === 0 ? 0 : i === n - 1 ? 2 : 1}.jpg`, { method: "POST", body: window.__renderer.domElement.toDataURL("image/jpeg", 0.8) });
    }
    G.camOverride = null; rig.hands(true);
    if (S.done) S.done.call(S);
  },
  async take(name, shape = "wide", { from = 0 } = {}) {
    const S = SHOTS[name];
    const [w, h] = shape === "tall" ? [1080, 1920] : shape === "big" ? [2880, 1620] : [1920, 1080];   // ("big": filmed wide and large, to be cut down to a tall frame)
    rig.setup(w, h);
    await S.stage.call(S);
    rig.hands(!!S.hands);
    rig.setup(w, h);
    // a tall frame sees less across, so it looks wider
    const tall = shape === "tall";
    const camFn = S.cam ? (t, c) => { S.cam.call(S, t, c); if (tall) { c.fov = Math.min(80, c.fov * 1.55); c.updateProjectionMatrix(); } } : null;
    let i = 0;
    // (the camera eased toward where the shot puts it each frame, never jumped there: a shot that follows something —
    //  a walker, a herd, a line of men whose middle shifts as they fall — would otherwise carry every wobble of it)
    const sm = S.smooth ?? 0.18, P = new THREE.Vector3(), Q = new THREE.Quaternion(); let first = true;
    const n = await rig.shot(`${shape}/${name}`, S.secs, (t, c) => {
      if (S.tick) S.tick.call(S, t, i);
      i++;
      if (camFn) {
        camFn(t, c);
        if (sm < 1) { if (first) { P.copy(c.position); Q.copy(c.quaternion); first = false; } else { P.lerp(c.position, sm); Q.slerp(c.quaternion, sm); c.position.copy(P); c.quaternion.copy(Q); } }
      }
      else if (tall) { c.fov = 78; c.updateProjectionMatrix(); }
    }, { from, speed: S.speed || 1 });
    rig.hands(true);
    if (S.done) S.done.call(S);
    return n;
  },
};
window.film = film; window.__SHOTS = SHOTS; window.__lines = lines;
