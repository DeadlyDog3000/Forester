// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// Hunting: red deer and hares in the woods, and arrows that fly as arrows do —
// they drop, they stick where they land, and you go and pull them out again.
//
// An animal grazes, lifts its head, walks a little way and grazes again. It
// hears you before it sees you: a runner a long way off, a walker at a stone's
// throw, a crouching hunter only close to. Startled, it bolts away from you and
// does not stop for a while. One good arrow brings a hare down; a deer wants a
// well-drawn one, or two.

import { THREE, clamp } from "./core.js";
// (a man or a beast you hit, marked with where and when: if he falls a moment after, it was you — see fight.js killMark)
const youHit = (a, p) => { a.youHitAt = G.time; a.youHitPos = p.clone(); };
let STREAK = null, STREAK_GEO = null;
import { G } from "./engine.js";
import { modelCopy, makeBeast } from "./models.js";
import { SPECIES } from "./mp/fauna.js";
import { UI } from "./ui.js";
import { AUDIO } from "./audio.js";
import { FOLEY } from "./foley.js";
import { CLEARING, POND, pondR } from "./woods.js";

/* global SFX */

const KINDS = {
  // (red deer: a stag near two metres long with his antlers, or a hind; the models are real animals, sculpted and furred)
  deer: { name: "red deer", r: 0.42, h: 1.0, len: 0.75, leg: 1.0, walk: 0.9, run: 8.5, hp: 2, meat: 3, hearRun: 30, hearWalk: 15, hearCreep: 5.5, stride: 1.6, meatKind: "venison" },
  hare: { name: "hare", r: 0.16, h: 0.2, len: 0.22, walk: 0.6, run: 7.5, hp: 1, meat: 1, hearRun: 22, hearWalk: 10, hearCreep: 3.5, stride: 0.7, meatKind: "hare" },
  // a boar: heavy, slow to frighten, hard to bring down — and, wounded, it comes for you
  boar: { name: "wild boar", r: 0.42, h: 0.55, len: 0.5, leg: 0.38, walk: 0.7, run: 6.8, hp: 4, meat: 3, hearRun: 22, hearWalk: 10, hearCreep: 3.5, stride: 1.2, meatKind: "boar" },
};
// (and the beasts of the wider world: Frontier's maps, the Earth)
for (const [k, v] of Object.entries(SPECIES)) if (!KINDS[k]) KINDS[k] = { ...v, meatKind: "meat" };
const GRAVITY = 9.8;
// (the range your own bow and crossbow are sighted for: where the shot crosses the line you aimed along)
const ZERO_AT = 20;
// how fast an arrow leaves: a hunting bow at full draw about 55 m/s, half drawn much less; a spanned crossbow's bolt
// about 65 — for anyone's shot, and for anyone aiming one (they allow for its drop by it)
export const arrowSpeed = (power, bolt) => bolt ? 65 : 14 + 41 * Math.min(1, power);

// feeding: how far the neck goes down (and the body leans onto the forelegs) to bring the mouth to the grass, and to a
// bush's leaves — measured on the models, so the muzzle meets the ground rather than stopping short in the air
// (a boar roots at the foot of a bush, and a hare nibbles its lowest shoots: neither reaches the leaves)
const FEED = { deer: { grass: 2.0, lean: 0.08, bush: 0.6 }, boar: { grass: 0.9, lean: 0.08, bush: 0.9 }, hare: { grass: 1.85, lean: 0.08, bush: 1.85 } };
// the footfalls of each gait: when in the stride each foot (fore left, fore right, hind left, hind right) comes down, and
// how much of the stride it stays down
const GAIT = {
  walk: { off: [0.25, 0.75, 0, 0.5], duty: 0.68 },
  trot: { off: [0, 0.5, 0.5, 0], duty: 0.45 },
  gallop: { off: [0.55, 0.65, 0, 0.12], duty: 0.3 },
};
// a real animal's own movements, by what it is doing: its clips in the model, a deer's or a hare's
const CLIPS = {
  idle: ["Idle.000", "Sitting.000", "Idle"], look: ["LookAround.000", "LookAround.001", "Guarding", "Look"], eat: ["Eat.001", "Sitting.001", "Eat"],
  walk: ["Walk", "Running"], run: ["Run", "Running"], die: ["Die.000", "Die.001", "Dying.000", "Die"],
};
// (the pace each clip was made for, at full size, in metres a second: played faster or slower to match the ground covered)
const PACE = { deer: { walk: 0.9, run: 7.5 }, hare: { walk: 3.7, run: 3.7 }, bear: { walk: 1.1, run: 3.4 }, boar: { walk: 1.0, run: 1.0 }, wolf: { walk: 0.5, run: 3 }, fox: { walk: 0.3, run: 1.8 },
  elephant: { walk: 0.9, run: 3.5 }, giraffe: { walk: 1.5, run: 4 }, camel: { walk: 1.0, run: 4 }, polarbear: { walk: 5, run: 5 } };
// beasts with no model of their own, drawn as their nearest kin that has one, in their own coat and size: the reindeer
// and the moose as the red stag (greyer, and bigger), the antelope as the hind (sandier, and slighter)
const KIN = { reindeer: ["deer", 0x9a9a92, 1.0], moose: ["deer", 0x5a4232, 1.4], antelope: ["doe", 0xd8a868, 0.82] };
// each beast's voice, when it's within earshot now and then (every: seconds, about; reach: how far it carries; the same
// kind no oftener than gap seconds, so a herd isn't a din), and the alarm some give when they take fright
const VOICES = {
  elephant: { kind: "elephant", every: 70, reach: 260, gap: 25, vol: 1, alarm: true },
  lion: { kind: "lion", every: 80, reach: 420, gap: 40, vol: 1 }, tiger: { kind: "tiger", every: 80, reach: 300, gap: 40, vol: 1 },
  jaguar: { kind: "tiger", every: 90, reach: 220, gap: 45, vol: 0.7, rate: 1.15 },
  bear: { kind: "bear", every: 55, reach: 110, gap: 20, vol: 0.9 }, polarbear: { kind: "bear", every: 55, reach: 110, gap: 20, vol: 0.9 },
  wolf: { kind: "wolfHowl", every: 60, reach: 300, gap: 25, vol: 0.9 },
  monkey: { kind: "monkey", every: 30, reach: 120, gap: 12, vol: 0.8, alarm: true },
  camel: { kind: "camel", every: 60, reach: 80, gap: 25, vol: 0.8 },
  bison: { kind: "bison", every: 50, reach: 160, gap: 18, vol: 0.9 }, muskox: { kind: "bison", every: 60, reach: 120, gap: 22, vol: 0.7 },
  moose: { kind: "moose", every: 70, reach: 140, gap: 30, vol: 0.9 }, reindeer: { kind: "reindeer", every: 45, reach: 60, gap: 15, vol: 0.7 },
  zebra: { kind: "zebra", every: 45, reach: 160, gap: 15, vol: 0.9, alarm: true },
  goat: { kind: "goat", every: 50, reach: 100, gap: 18, vol: 0.8 }, fox: { kind: "fox", every: 70, reach: 130, gap: 30, vol: 0.8 },
  penguin: { kind: "penguin", every: 25, reach: 100, gap: 10, vol: 0.8 },
  horse: { kind: "neigh", every: 60, reach: 150, gap: 25, vol: 0.8, alarm: true },
};
// (the great beasts cry out when they're struck)
const HURT = new Set(["elephant", "lion", "tiger", "jaguar", "bear", "polarbear", "wolf", "bison", "moose", "horse"]);
const VOICED = {};
function beastVoice(a, alarm = false, hurt = false) {
  const V = VOICES[a.kind], pl = G.player, F = window.__foley; if (!V || !pl || !F || !F.beast || (alarm && !V.alarm && !hurt)) return;
  const d = Math.hypot(pl.pos.x - a.pos.x, pl.pos.z - a.pos.z), now = G.time || 0; if (d > V.reach) return;
  // (the clock starts again in a new world: a wait left over from the last one is let go)
  if ((VOICED[a.kind] || 0) - now > V.gap * 2) VOICED[a.kind] = 0;
  if (!hurt && now < (VOICED[a.kind] || 0)) return;
  // (the idle calls are the country's background: off with the ambient sounds; alarms and cries of pain stay)
  if (!alarm && (window.FSET || {}).ambient === false) return; VOICED[a.kind] = now + V.gap * (alarm ? 0.4 : 1);
  F.beast(V.kind, a.pos, V.vol * (alarm ? 1.1 : 1), V.reach);
}
class Animal {
  constructor(hunt, kind, x, z, opts = {}) {
    this.hunt = hunt; this.kind = kind; this.K = KINDS[kind];
    // (a deer is a stag or a hind — a hind always, with her fawn at heel)
    const kin = !modelCopy(kind) && KIN[kind] && modelCopy(KIN[kind][0]) ? KIN[kind] : null;
    const key = kin ? kin[0] : kind === "deer" && (opts.hind ?? Math.random() < 0.55) && modelCopy("doe") ? "doe" : kind;
    const m = modelCopy(key), beast = m ? null : makeBeast(kind, this.K);
    if (kin && m) {
      const tint = new THREE.Color(kin[1]).convertLinearToSRGB(), base = new THREE.Color(0x8a5a3a).convertLinearToSRGB();
      const t = new THREE.Color(Math.min(1.6, tint.r / base.r), Math.min(1.6, tint.g / base.g), Math.min(1.6, tint.b / base.b)).convertSRGBToLinear();
      m.scene.traverse(o => { if (o.isMesh && !/eye/i.test(o.material.name || "")) { o.material = o.material.clone(); o.material.color.multiply(t); } });
      m.scene.scale.multiplyScalar(kin[2]); this.paceKey = kin[0] === "doe" ? "deer" : kin[0];
    }
    this.hind = key === "doe";
    this.root = new THREE.Group(); this.root.rotation.order = "YXZ";
    if (m) this.root.add(m.scene); else if (beast) this.root.add(beast);
    else if (!beast) { const b = new THREE.Mesh(new THREE.BoxGeometry(this.K.r * 1.2, this.K.r * 1.4, this.K.len * 2.4), new THREE.MeshStandardMaterial({ color: 0x8a5a3a })); b.position.y = this.K.h; this.root.add(b); }
    const find = n => this.root.getObjectByName(n);
    this.legs = ["legFL", "legFR", "legHL", "legHR"].map(find);
    // (below the knee or hock, where the model has one: folded as the leg swings through)
    this.lows = ["legFL", "legFR", "legHL", "legHR"].map(n => find(n + "Low"));
    this.neck = find("neck");
    this.neck0 = this.neck ? this.neck.rotation.x : 0;
    // a real animal: it moves as the animal it was made from moved, its own clips crossfaded by what it's doing
    if (m && m.animations.length && !this.legs.some(Boolean)) {
      this.mix = new THREE.AnimationMixer(m.scene); this.acts = {};
      for (const [k, names] of Object.entries(CLIPS)) {
        const c = names.map(n => m.animations.find(a => a.name === n)).find(Boolean);
        if (c) this.acts[k] = this.mix.clipAction(c);
      }
      // (what a model hasn't got, it borrows: a run from its walk, a look and a graze from its standing; and standing,
      //  from its walk held still at the step's start, if that's all it has)
      this.acts.run ??= this.acts.walk; this.acts.walk ??= this.acts.run; this.acts.look ??= this.acts.idle; this.acts.eat ??= this.acts.idle;
      if (!this.acts.idle && this.acts.walk) { const c = this.acts.walk.getClip(); this.acts.idle = this.mix.clipAction(THREE.AnimationUtils.subclip(c, "still", 0, 1, 30)); }
      this.acts.look ??= this.acts.idle; this.acts.eat ??= this.acts.idle;
      if (this.acts.die) { this.acts.die.setLoop(THREE.LoopOnce); this.acts.die.clampWhenFinished = true; }
      this.play("idle", 0); this.mix.update(Math.random() * 5);
    }
    this.pos = new THREE.Vector3(x, 0, z);
    this.yaw = Math.random() * Math.PI * 2;
    this.state = "graze"; this.t = 1 + Math.random() * 4;
    this.speed = 0; this.phase = Math.random() * 6; this.head = 1; this.hp = this.K.hp;
    this.target = null; this.fear = 0; this.fall = 0;
    hunt.w.root.add(this.root);
    this.sync();
  }
  get alive() { return this.state !== "dead"; }
  play(name, fade = 0.35) {
    const a = this.acts[name] || this.acts.idle; if (!a || a === this.cur) return a;
    // (only ever the one going and the one coming: a third still fading would leave the weights short of one, and the
    //  rest of the pose taken from the bare skeleton — legs splayed, the neck bolt upright)
    for (const o of Object.values(this.acts)) if (o !== a && o !== this.cur) o.stop();
    if (this.cur) { this.cur.stopFading(); this.cur.setEffectiveWeight(1); }
    a.reset().setEffectiveWeight(1).play();
    if (this.cur && fade > 0) a.crossFadeFrom(this.cur, fade, false); else if (this.cur) this.cur.stop();
    this.cur = a; return a;
  }
  // (which clip, and how fast: at a walk or a run, as fast as its feet must go to cover the ground it covers)
  drive(dt) {
    const K = this.K, P = PACE[this.paceKey || this.kind] || PACE.deer, sc = (this.root.scale.x || 1) * (this.mix && this.mix.getRoot().scale.x || 1);
    let a;
    if (this.state === "graze") a = this.play(this.looking ? "look" : "eat");
    else if (this.speed > K.walk * 1.8) { a = this.play("run"); a.timeScale = clamp(this.speed / (P.run * sc), 0.6, 2.6); }
    else if (this.speed > 0.08) { a = this.play("walk"); a.timeScale = clamp(this.speed / (P.walk * sc), 0.4, 1.6); }
    else a = this.play("idle");
    if (a && this.state === "graze") a.timeScale = 1;
    // (out of sight, its legs moved a few times a second, not every frame: see inView in engine.js)
    this._mAcc = (this._mAcc || 0) + dt; this._mN = (this._mN || 0) + 1;
    const fr = G.cullFr; let seen = true;
    if (fr && !G.noCull) { const s = Animal._s || (Animal._s = new THREE.Sphere()); s.center.copy(this.root.position); s.center.y += 0.6; s.radius = (this.K.r || 0.5) * 3 + 0.6; seen = fr.intersectsSphere(s); }
    if (seen || this._mN % 6 === 0) { this.mix.update(this._mAcc); this._mAcc = 0; }
  }
  // (where its body is drawn: a hare in mid-bound is a third of a metre off the ground, and an arrow aimed at it there
  //  passed under a body still counted as sitting)
  centre() { return new THREE.Vector3(this.pos.x, (this.root ? this.root.position.y : this.pos.y) + this.K.h, this.pos.z); }
  sync() {
    const w = this.hunt.w;
    this.pos.y = w.heightAt(this.pos.x, this.pos.z);
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
  }
  // an arrow in it: power is how far the bow was drawn
  // (from: where the arrow came from, when it's a settler's, not yours — no practice for you, and nobody charged)
  // (melee: a blade, not an arrow — no practice at the bow for it)
  hit(power, head, from, melee = false) {
    if (!this.alive) return;
    // (in someone else's colony this beast is theirs, shown here: the arrow's told to their game, which brings it down)
    if (this.puppet) { G.practise && G.practise("archery", 3); G.mp && G.mp.huntHit && G.mp.huntHit(this, power); return; }
    this.hp -= power > 0.7 ? 2 : 1;
    // (a boar squeals when it's struck; the great beasts cry out)
    if (this.kind === "boar") FOLEY.beast("boarHurt", this.pos, 0.9);
    else if (HURT.has(this.kind)) beastVoice(this, true, true);
    // (wounded, it bleeds as it runs: a trail of drops to follow)
    this.bleed = 40; this.bleedAt = null;
    if (!from && !melee) G.practise && G.practise("archery", 3);
    if (this.hp <= 0) { this.byNpc = !!from; this.state = "dead"; this.slide = Math.min(6, this.speed || 0); this.fall = 0; this.speed = 0; this.hunt.onDown(this); if (this.kind === "boar") G.achEvent && G.achEvent("boar"); FOLEY.fall("animalFall", this.pos, 0.7); return; }
    // a wounded boar turns on whoever did it, if they are near enough to reach
    const pl = G.player;
    if (!from && this.kind === "boar" && pl && Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z) < 14) {
      this.state = "charge"; this.t = 5; this.gore = 0; this.fear = 1;
      FOLEY.beast("boar", this.pos, 0.9);
      return;
    }
    this.startle(from || G.player.pos, 1.5);
  }
  startle(from, k = 1) {
    if (!this.alive) return;
    // away from what frightened it, and a little to one side
    const dx = this.pos.x - from.x, dz = this.pos.z - from.z, l = Math.hypot(dx, dz) || 1;
    const a = Math.atan2(dx / l, dz / l) + (Math.random() - 0.5) * 0.8;
    this.target = { x: this.pos.x + Math.sin(a) * 40, z: this.pos.z + Math.cos(a) * 40 };
    // (a deer that's first to take fright barks its alarm — once, and not every one of the herd that runs with it)
    if (k >= 1 && this.state !== "flee" && this.kind === "deer" && G.time > (this.hunt.barkAt || 0)) { this.hunt.barkAt = G.time + 6; FOLEY.beast("deerBark", this.pos, 0.8); }
    else if (k >= 1 && this.state !== "flee") beastVoice(this, true);
    this.state = "flee"; this.t = 5 + Math.random() * 3 * k; this.fear = 1;
    // the others see it go
    for (const o of this.hunt.animals) if (o !== this && o.alive && o.state !== "flee" && o.state !== "charge" && Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z) < 14) o.startle(from, 0.8);
  }
  update(dt) {
    const K = this.K, pl = G.player, home = this.ownHome || this.hunt.home;
    if (this.state === "dead") {
      // it carries on a stride or two with what speed it had, stumbles, goes down on its side, and the legs kick
      this.slide ??= 0;
      if (this.mix) {
        // (a real one goes down as it does in its own clip)
        this.slide = Math.max(0, this.slide - dt * 9);
        if (this.slide > 0.05) { this.pos.x += Math.sin(this.yaw) * this.slide * dt; this.pos.z += Math.cos(this.yaw) * this.slide * dt; this.pos.y = this.hunt.w.heightAt(this.pos.x, this.pos.z); this.root.position.copy(this.pos); }
        if (this.acts.die) { this.play("die", 0.15); this.mix.update(dt); return; }
        // (no fall of its own in the model: still, and over onto its side)
        if (this.cur) this.cur.timeScale = 0;
        this.fall = Math.min(1, this.fall + dt * 1.8); const e = this.fall * this.fall * (3 - 2 * this.fall);
        this.root.rotation.z = e * Math.PI / 2; this.root.position.y = this.pos.y + e * K.r * 0.55;
        this.mix.update(dt);
        return;
      }
      this.slide = Math.max(0, this.slide - dt * 9);
      if (this.slide > 0.05) { this.pos.x += Math.sin(this.yaw) * this.slide * dt; this.pos.z += Math.cos(this.yaw) * this.slide * dt; this.pos.y = this.hunt.w.heightAt(this.pos.x, this.pos.z); this.root.position.x = this.pos.x; this.root.position.z = this.pos.z; }
      this.fall = Math.min(1, this.fall + dt * (this.slide > 0.5 ? 1.2 : 2.2));
      const e = this.fall * this.fall * (3 - 2 * this.fall);
      this.root.rotation.z = e * Math.PI / 2; this.root.rotation.x += ((this.slide > 0.5 ? 0.25 : 0) - this.root.rotation.x) * Math.min(1, dt * 6);
      this.root.position.y = this.pos.y + e * K.r * 0.55;
      this.kick = (this.kick || 0) + dt;
      const k = Math.max(0, 1 - this.kick / 2.2);
      this.legs.forEach((l, i) => { if (l) l.rotation.x = Math.sin(this.kick * 16 + i * 1.7) * 0.5 * k * k; });
      if (this.neck) this.neck.rotation.x += (this.neck0 - 0.3 - this.neck.rotation.x) * Math.min(1, dt * 3);
      return;
    }
    // (its voice, now and then, if you're near enough to hear it)
    if (VOICES[this.kind] && (this.voiceT = (this.voiceT ?? VOICES[this.kind].every * (0.2 + Math.random())) - dt) <= 0) { this.voiceT = VOICES[this.kind].every * (0.6 + Math.random() * 0.8); beastVoice(this); }
    if (this.puppet) return this.puppetUpdate(dt);
    // what it hears of you
    const d = Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
    const loud = pl.speed > 4 ? K.hearRun : pl.speed > 0.4 ? (pl.crouched ? K.hearCreep : K.hearWalk) : 2.2;
    if (d < loud && this.state !== "flee" && this.state !== "charge") this.startle(pl.pos);
    // (and of the others in a co-op colony, walking the woods as you do)
    else if (G.mp && G.mp.host && G.mp.remotes && this.state !== "flee" && this.state !== "charge") for (const r of G.mp.remotes.values()) {
      const q = r.actor && r.actor.pos; if (!q) continue;
      const loudR = r.spd > 4 ? K.hearRun : r.spd > 0.4 ? K.hearWalk * 0.7 : 2.2;
      if (Math.hypot(q.x - this.pos.x, q.z - this.pos.z) < loudR) { this.startle(q); break; }
    }
    // people: whatever the herd, it keeps off the settlements' ground — and one living out in the woods keeps well clear of it
    if (this.state !== "flee" && this.state !== "charge" && (this.koT = (this.koT || 0) - dt) <= 0) {
      this.koT = 0.6;
      const away = this.hunt.keepOut(this.pos.x, this.pos.z, this.ownHome ? 18 : 2);
      if (away) { this.state = "walk"; this.target = away; this.t = 14; this.looking = 0; }
    }
    this.t -= dt;
    // a fawn keeps to its mother: at her heels when she moves, grazing by her when she grazes, away with her when she bolts
    if (this.mother) {
      const M = this.mother;
      if (!M.alive || !this.hunt.animals.includes(M)) this.mother = null;
      else if (M.state === "flee") {
        // (bolting with her: making for a spot just behind her, so it stays at her flank the whole way)
        if (this.state !== "flee") { this.state = "flee"; this.fear = 1; }
        this.target = { x: M.pos.x + Math.sin(M.yaw) * 3 + Math.sin(M.yaw + 1.6) * 0.8, z: M.pos.z + Math.cos(M.yaw) * 3 + Math.cos(M.yaw + 1.6) * 0.8 };
        this.t = Math.max(this.t, 0.5);
      }
      else if (M.state !== "flee") {
        const md = Math.hypot(M.pos.x - this.pos.x, M.pos.z - this.pos.z);
        if (md > 2.6 && this.state !== "walk") { this.state = "walk"; this.target = { x: M.pos.x + Math.sin(M.yaw + 2.4) * 1.2, z: M.pos.z + Math.cos(M.yaw + 2.4) * 1.2 }; this.t = 6; this.feedAt = null; this.browse = null; }
        else if (this.state === "walk" && this.target) { this.target.x = M.pos.x + Math.sin(M.yaw + 2.4) * 1.2; this.target.z = M.pos.z + Math.cos(M.yaw + 2.4) * 1.2; }
        if (this.state === "graze" && this.t <= 0) this.t = 1 + Math.random() * 2;   // (it doesn't wander off on its own)
      }
    }
    if (this.bleed > 0 && this.alive) {
      this.bleed -= dt;
      const b = this.bleedAt || (this.bleedAt = { x: this.pos.x, z: this.pos.z });
      if (Math.hypot(this.pos.x - b.x, this.pos.z - b.z) > 1.1 + Math.random()) { this.hunt.drip(this.pos.x, this.pos.z, Math.max(0.3, this.bleed / 40)); b.x = this.pos.x; b.z = this.pos.z; }
    }
    let want = 0;
    if (this.state === "graze") {
      // head down to the grass — and now and then up, ears forward, looking about
      this.lookT = (this.lookT ?? 2 + Math.random() * 5) - dt;
      if (this.lookT < 0) { this.looking = this.looking ? 0 : 1.2 + Math.random() * 1.5; this.lookT = this.looking || 3 + Math.random() * 6; this.lookYaw = (Math.random() - 0.5) * 1.1; }
      this.head += ((this.looking ? 1 : 0) - this.head) * Math.min(1, dt * (this.looking ? 4 : 2));
      if (this.browse) { const want = Math.atan2(this.browse.x - this.pos.x, this.browse.z - this.pos.z); this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * Math.min(1, dt * 3); }
      if (this.t <= 0) {
        // a few steps to fresh grass, never far from home
        const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 8;
        let tx = this.pos.x + Math.sin(a) * r, tz = this.pos.z + Math.cos(a) * r;
        if (Math.hypot(tx - home.x, tz - home.z) > home.r) { tx = home.x + (Math.random() - 0.5) * home.r; tz = home.z + (Math.random() - 0.5) * home.r; }
        // (never a step toward where people live)
        if (this.hunt.keepOut(tx, tz, this.ownHome ? 18 : 2)) { tx = this.pos.x - Math.sin(a) * r; tz = this.pos.z - Math.cos(a) * r; }
        this.target = { x: tx, z: tz }; this.state = "walk"; this.t = 12; this.feedAt = null; this.browse = null;
        // or down to the pond to drink, if it's near and nobody is by it
        const w0 = this.hunt.w, P = POND;
        if (this.kind !== "hare" && w0.pond && Math.random() < 0.14 && Math.hypot(this.pos.x - P.x, this.pos.z - P.z) < 65 && Math.hypot(pl.pos.x - P.x, pl.pos.z - P.z) > 22) {
          const a = Math.atan2(this.pos.z - P.z, this.pos.x - P.x), r = pondR(a), dx = Math.cos(a), dz = Math.sin(a);
          const muzzle = { x: P.x + dx * r * 0.9, z: P.z + dz * r * 0.9, drink: true };
          this.target = { x: muzzle.x + dx * (K.len + 0.35), z: muzzle.z + dz * (K.len + 0.35) }; this.feedAt = muzzle; this.t = 70;
        } else
        // or, now and then, over to a bush to browse it — a bramble in fruit first
        if (Math.random() < 0.45) {
          const w = this.hunt.w, near = q => !q.gone && Math.hypot(q.x - this.pos.x, q.z - this.pos.z) < 14 && Math.hypot(q.x - home.x, q.z - home.z) < home.r + 6 && !this.hunt.keepOut(q.x, q.z, this.ownHome ? 18 : 2);
          const ripe = (w.bushes || []).filter(b => near(b) && b.fruit && b.fruit.visible);
          const pick = ripe[0] || (w.shrubs || []).filter(q => q.kind === "bush" && near(q)).sort(() => Math.random() - 0.5)[0];
          if (pick) {
            const dx = this.pos.x - pick.x, dz = this.pos.z - pick.z, l = Math.hypot(dx, dz) || 1, stand = K.len + 0.45;
            this.target = { x: pick.x + dx / l * stand, z: pick.z + dz / l * stand }; this.feedAt = pick;
          }
        }
      }
    } else if (this.state === "walk") {
      this.head += (1 - this.head) * Math.min(1, dt * 3);
      want = K.walk;
      if (!this.target || this.t <= 0 || Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z) < 0.6) {
        this.state = "graze"; this.t = 3 + Math.random() * 7;
        this.browse = this.feedAt && Math.hypot(this.feedAt.x - this.pos.x, this.feedAt.z - this.pos.z) < K.len + 1.2 ? this.feedAt : null;
        if (this.browse) {
          this.t = 6 + Math.random() * 8;
          // (a bramble in fruit, out of your sight: they have the blackberries before you do)
          const b = this.browse;
          if (b.fruit && b.fruit.visible && this.kind !== "hare" && Math.hypot(pl.pos.x - b.x, pl.pos.z - b.z) > 16) { b.ripeAt = G.time + 300 + Math.random() * 120; b.fruit.visible = false; }
        }
      }
    } else if (this.state === "charge") {
      // head down, straight at you; a blow from the tusks, and it breaks away
      this.head = 1; want = K.run * 0.95; this.target = { x: pl.pos.x, z: pl.pos.z };
      this.gore -= dt;
      if (d < 1.3 && this.gore <= 0 && !G.downed) {
        G.hurt && G.hurt(pl.guard ? 5 : 15, "boar"); this.gore = 1.8;
        FOLEY.beast("boar", this.pos, 0.8);
        if (Math.random() < 0.65) { this.startle(pl.pos, 1); }
      }
      if (this.t <= 0 || d > 30) this.startle(pl.pos, 1);
    } else if (this.state === "flee") {
      this.head = 1;
      want = K.run * (this.t > 1.5 ? 1 : 0.5);
      if (this.t <= 0) { this.state = "walk"; this.t = 6; this.target = { x: home.x + (Math.random() - 0.5) * home.r, z: home.z + (Math.random() - 0.5) * home.r }; }
    }
    this.animate(dt, want);
  }
  // shown here as another game has it (co-op): eased to where it is there, and its legs and head moved as it moves
  puppetUpdate(dt) {
    const n = this.net; if (!n) return;
    if (Math.hypot(n.x - this.pos.x, n.z - this.pos.z) > 10) { this.pos.x = n.x; this.pos.z = n.z; }
    const k = Math.min(1, dt * 8);
    this.pos.x += (n.x - this.pos.x) * k; this.pos.z += (n.z - this.pos.z) * k;
    this.yaw += Math.atan2(Math.sin(n.yaw - this.yaw), Math.cos(n.yaw - this.yaw)) * Math.min(1, dt * 8);
    this.state = n.st; this.head += (n.head - this.head) * Math.min(1, dt * 4); this.target = null;
    this.animate(dt, n.spd);
  }
  animate(dt, want) {
    const K = this.K, home = this.ownHome || this.hunt.home;
    this.speed += (want - this.speed) * Math.min(1, dt * (this.state === "flee" || this.state === "charge" ? 4 : 2));
    // a hare goes in hops: it covers its ground in the air and sits a moment between them (less, the faster it goes)
    const hare = (this.kind === "hare" || !!K.hops) && !this.mix, runK = clamp((this.speed - K.walk) / (K.run - K.walk), 0, 1);
    let hop = -1, hopK = 1;
    if (hare) {
      const duty = 0.32 + 0.55 * runK, u = (this.phase / (Math.PI * 2)) % 1;
      if (u < duty) { hop = u / duty; hopK = 1 / duty; } else hopK = 0;
    }
    if (this.target && this.speed > 0.05) {
      const dx = this.target.x - this.pos.x, dz = this.target.z - this.pos.z;
      const turn = Math.atan2(dx, dz) - this.yaw;
      this.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * (this.state === "flee" || this.state === "charge" ? 5 : 2));
      this.pos.x += Math.sin(this.yaw) * this.speed * hopK * dt; this.pos.z += Math.cos(this.yaw) * this.speed * hopK * dt;
      // round the trunks, not through them
      const before = this.pos.clone();
      this.hunt.w.col.resolve(this.pos, K.r * 0.8, this.pos.y + 0.2, K.h);
      if (before.distanceTo(this.pos) > 0.001 && this.state !== "flee") this.yaw += dt * 2;
      // a fleeing animal that has run out of woods turns back into them
      if (Math.hypot(this.pos.x - home.x, this.pos.z - home.z) > home.r + 25) this.target = { x: home.x, z: home.z };
    }
    if (this.mix) {
      this.drive(dt);
      this.root.position.set(this.pos.x, this.pos.y, this.pos.z); this.root.rotation.y = this.yaw; this.root.rotation.x = 0;
      this.pos.y = this.hunt.w.heightAt(this.pos.x, this.pos.z);
      return;
    }
    // the legs, as a four-legged animal moves them. A walk is four beats, each foot down in turn (hind, fore on the same
    // side, the other hind, the other fore) with three on the ground most of the time; a trot the diagonal pairs together;
    // a gallop the hinds and then the fores, each pair a beat apart, a long stride, and a moment in the air. A foot on the
    // ground sweeps back under the body as fast as the body goes over it, so it doesn't slide; off the ground the leg
    // folds at the knee and swings forward to reach for the next step.
    const run = clamp((this.speed - K.walk) / (K.run - K.walk), 0, 1), amp = clamp(this.speed / K.walk, 0, 1) * (0.45 + run * 0.35);
    const g = run < 0.2 ? GAIT.walk : run < 0.55 ? GAIT.trot : GAIT.gallop;
    // (a hare lopes: a lazy hop of a couple of feet about once a second and a sit between; at full tilt, long bounds
    // two or three times a second — never the frantic patter of short ones)
    const stride = hare ? 0.75 + runK * 2.4 : K.stride * (1 + run * 1.8);
    this.phase += dt * this.speed / stride * Math.PI * 2;
    const off = run > 0.5 ? [0, 0, Math.PI, Math.PI] : [0, Math.PI, Math.PI, 0];
    if (hare) {
      // the hinds push off together and the fronts reach out ahead; on the ground they gather in under it
      const air = hop >= 0 ? Math.sin(hop * Math.PI) : 0, kick = hop >= 0 ? Math.sin(hop * Math.PI * 2) : 0;
      this.legs.forEach((l, i) => { if (l) l.rotation.x = i < 2 ? -air * 0.9 : kick * 0.8 + air * 0.3; });
    } else if (K.leg) {
      const still = clamp(this.speed / (K.walk * 0.6), 0, 1), A = Math.min(0.75, g.duty * stride / (2 * K.leg)) * still;
      this.legs.forEach((l, i) => {
        if (!l) return;
        const u = ((this.phase / (Math.PI * 2) + g.off[i]) % 1 + 1) % 1, front = i < 2;
        let a, fold = 0;
        // (+ is the foot back: down at the front of its reach, swept back under, lifted, and swung forward again)
        if (u < g.duty) a = -A + 2 * A * (u / g.duty);
        else { const q = (u - g.duty) / (1 - g.duty), e = q * q * (3 - 2 * q); a = A - 2 * A * e; fold = Math.sin(q * Math.PI) * (front ? 1.25 : 0.85) * (0.5 + 0.5 * still) * (A > 0.02 ? 1 : 0); }
        l.rotation.x = a - (this.lean || 0);
        if (this.lows[i]) this.lows[i].rotation.x += ((front ? fold : -fold * 0.6) - this.lows[i].rotation.x) * Math.min(1, dt * 30);
      });
    } else this.legs.forEach((l, i) => { if (l) l.rotation.x = Math.sin(this.phase + off[i]) * amp; });
    // the head nods with each step at a walk; while it looks about, it turns
    const nod = Math.sin(this.phase * 2) * 0.07 * clamp(this.speed / K.walk, 0, 1) * (1 - run * 0.6);
    if (this.neck) {
      const F = FEED[this.kind] || { grass: 0.8, bush: 0.8 }, down = this.browse && !this.browse.drink ? F.bush : F.grass;
      // (head down, the mouth working: a nibble, a pull, a moment's chewing)
      const nib = Math.sin(G.time * 7 + this.phase) * 0.035 + Math.max(0, Math.sin(G.time * 1.3 + this.phase)) * 0.06;
      this.neck.rotation.x = this.neck0 + (1 - this.head) * (down + nib) + nod;
      this.neck.rotation.y += (((this.state === "graze" && this.looking) ? this.lookYaw || 0 : 0) - this.neck.rotation.y) * Math.min(1, dt * 3);
    }
    // a hare bounds; a deer lifts at the gallop
    if (hare) {
      const air = hop >= 0 ? Math.sin(hop * Math.PI) : 0;
      this.root.position.y = this.pos.y + air * (0.1 + runK * 0.26);
      // nose up as it leaves the ground, down as it lands
      this.root.rotation.x += ((hop >= 0 ? -Math.cos(hop * Math.PI) * (0.25 + runK * 0.15) : 0) - this.root.rotation.x) * Math.min(1, dt * 18);
    } else {
      // a gallop rocks the body, nose down and up, as the fore and hind legs take it in turn; feeding, it leans onto the forelegs
      this.root.position.y = this.pos.y + Math.abs(Math.sin(this.phase)) * run * 0.08;
      this.lean = (this.state === "graze" ? (1 - this.head) : 0) * ((FEED[this.kind] || {}).lean || 0);
      this.root.rotation.x += (Math.sin(this.phase + 0.6) * 0.09 * run + this.lean - this.root.rotation.x) * Math.min(1, dt * 12);
      // (the walk nods the head with each step)
      if (this.neck && this.speed > 0.1 && run < 0.5) this.neck.rotation.x += Math.sin(this.phase * 2) * 0.05 * Math.min(1, this.speed / K.walk);
    }
    this.root.position.x = this.pos.x; this.root.position.z = this.pos.z;
    this.root.rotation.y = this.yaw;
    this.pos.y = this.hunt.w.heightAt(this.pos.x, this.pos.z);
  }
}

// in someone else's colony: where one of their raiders stands, for your arrows to strike (he is drawn as their people are)
class ManMark {
  constructor(hunt, id, x, z) {
    this.hunt = hunt; this.man = true; this.puppet = true; this.netId = id; this.kind = "man";
    this.K = { r: 0.36, h: 1.05, len: 0.18, name: "raider", upright: true };
    this.pos = new THREE.Vector3(x, hunt.w.heightAt(x, z), z); this.yaw = 0; this.state = "come";
    this.root = new THREE.Group(); this.root.position.copy(this.pos); hunt.w.root.add(this.root);
  }
  get alive() { return this.state !== "down" && this.state !== "gone" && this.state !== "dead"; }
  centre() { return new THREE.Vector3(this.pos.x, this.pos.y + 1.05, this.pos.z); }
  startle() {}
  hit(power, head = false) { G.practise && G.practise("archery", 2); G.mp && G.mp.huntHit && G.mp.huntHit(this, power, head); }
  update(dt) {
    const n = this.net; if (!n) return;
    const k = Math.min(1, dt * 9);
    if (Math.hypot(n.x - this.pos.x, n.z - this.pos.z) > 8) { this.pos.x = n.x; this.pos.z = n.z; }
    this.pos.x += (n.x - this.pos.x) * k; this.pos.z += (n.z - this.pos.z) * k; this.yaw = n.yaw;
    this.pos.y = this.hunt.w.heightAt(this.pos.x, this.pos.z);
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw;
  }
}

export class Hunt {
  // home: {x, z, r} — where the herd lives. onDown(animal) when one falls; onDress(animal, meat) when you take the meat.
  constructor(w, home, { onDown, onDress } = {}) {
    this.w = w; this.home = home; this.animals = []; this.arrows = [];
    this._onDown = onDown; this._onDress = onDress;
    G.hunt = this;
    this._tick = dt => this.update(dt);
    G.onFrame.push(this._tick);
  }
  // somewhere in the herd's ground that isn't inside a tree
  spot() {
    const h = this.home;
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * h.r;
      const x = h.x + Math.sin(a) * r, z = h.z + Math.cos(a) * r;
      // (never where you would see it appear: well away from you, when there is room)
      const p = G.player && G.player.pos;
      if (p && i < 30 && Math.hypot(p.x - x, p.z - z) < 28) continue;
      if (!this.w.col.solidAt(x, this.w.heightAt(x, z) + 0.5, z, 0.6)) return [x, z];
    }
    return [h.x, h.z];
  }
  // where people live: the settlement's ground, and every settlement out in the forest, with `pad` metres round it.
  // Inside it, a point to make for, out the far side — or null
  keepOut(x, z, pad = 2) {
    const t = G.town; if (!t || !t.onGround) return null;
    const out = (cx, cz, r) => { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz) || 1; return { x: cx + dx / d * (r + pad + 14), z: cz + dz / d * (r + pad + 14) }; };
    for (const c of t.S.colonies || []) if (Math.hypot(x - c.x, z - c.z) < c.r + pad) return out(c.x, c.z, c.r);
    if (t.onGround(x, z, -pad * 2)) {
      // (from the old clearing's middle, out past the edge of everything claimed in that direction)
      const C = CLEARING;
      const dx = x - C.x, dz = z - C.z, d = Math.hypot(dx, dz) || 1;
      for (let r = d + 6; r < d + 160; r += 6) { const px = C.x + dx / d * r, pz = C.z + dz / d * r; if (!t.onGround(px, pz, -pad * 2)) return { x: px + dx / d * 10, z: pz + dz / d * 10 }; }
      return out(C.x, C.z, t.clearR || 30);
    }
    return null;
  }
  // The woods, all round you: a few beasts of their own, each with its patch of forest, never near where people live.
  // They come and go as you do — spread out at a distance, gone once you're far from them — so the forest is never empty
  // and never crowded.
  roam(want = { deer: 3, hare: 3, boar: 1 }) {
    const w = this.w;
    let t = 0;
    const wild = () => this.animals.filter(a => a.ownHome);
    const tick = dt => {
      if ((t -= dt) > 0) return; t = 3;
      const p = G.player && G.player.pos; if (!p || G.cine || (w.cave && w.cave.inside)) return;
      // the far ones go, once out of sight and mind
      for (const a of wild()) if (Math.hypot(a.pos.x - p.x, a.pos.z - p.z) > 190 && a.alive) { w.root.remove(a.root); this.animals.splice(this.animals.indexOf(a), 1); }
      for (const [k, n] of Object.entries(want)) {
        if (wild().filter(a => a.kind === k && a.alive).length >= n) continue;
        // somewhere out of sight in the trees: well away from you, from people, and from the deer ride
        for (let i = 0; i < 25; i++) {
          const ang = Math.random() * Math.PI * 2, r = 70 + Math.random() * 80, x = p.x + Math.sin(ang) * r, z = p.z + Math.cos(ang) * r;
          if (this.keepOut(x, z, 30) || Math.hypot(x - this.home.x, z - this.home.z) < this.home.r + 15) continue;
          const b = w.bounds; if (b && (x < b.x0 + 8 || x > b.x1 - 8 || z < b.z0 + 8 || z > b.z1 - 8)) continue;
          if (w.col.solidAt(x, w.heightAt(x, z) + 0.5, z, 0.6)) continue;
          const a = new Animal(this, k, x, z); a.ownHome = { x, z, r: k === "hare" ? 18 : 32 }; this.animals.push(a);
          break;
        }
        break;     // (one a beat)
      }
    };
    G.onFrame.push(tick);
    this._roam = tick;
  }
  spawn(kind, n = 1) {
    for (let i = 0; i < n; i++) {
      // (in spring and early summer, a doe now and then has her fawn with her: smaller, spotted, and never far from her)
      const T = G.town, young = T && (T.season === "spring" || (T.season === "summer" && T.day % 8 === 2));
      const calf = kind === "deer" && young && Math.random() < 0.5;
      const [x, z] = this.spot(), a = new Animal(this, kind, x, z, calf ? { hind: true } : {}); this.animals.push(a);
      if (calf) {
        const f = new Animal(this, "deer", x + 1, z + 1, { hind: true });
        f.K = { ...KINDS.deer, name: "red deer calf", h: KINDS.deer.h * 0.58, len: KINDS.deer.len * 0.58, leg: KINDS.deer.leg * 0.58, r: KINDS.deer.r * 0.6, meat: 1, stride: KINDS.deer.stride * 0.6, hp: 1, run: KINDS.deer.run * 1.05 };
        f.root.scale.setScalar(0.58); f.mother = a; f.fawn = true; f.hp = 1;
        // (dappled: pale spots on the back)
        const spots = new THREE.Group(), sm = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.9 });
        for (let k = 0; k < 10; k++) { const sp = new THREE.Mesh(new THREE.SphereGeometry(0.035, 5, 4), sm); sp.scale.set(1, 0.4, 1); sp.position.set((k % 2 ? 1 : -1) * (0.06 + (k % 3) * 0.025), KINDS.deer.h + 0.06, -0.25 + k * 0.055); spots.add(sp); }
        if (!f.mix) f.root.add(spots);
        this.animals.push(f);
      }
    }
  }
  // a drop of blood on the ground (bigger the fresher the wound); they darken and go in a few minutes
  drip(x, z, k = 1) {
    if (!this.bloodM) {
      const g = new THREE.CircleGeometry(0.1, 7); g.rotateX(-Math.PI / 2);
      this.bloodM = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x6a0e0a, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -4 }), 160);
      this.bloodM.count = 0; this.bloodM.frustumCulled = false; this.w.root.add(this.bloodM); this.bloodN = 0; this.bloodT = new Float32Array(160);
    }
    // (with the gore setting off the trail is still there to follow, but as scuffed, kicked-up earth rather than blood)
    this.bloodM.material.color.setHex(G.settings && G.settings.gore === false ? 0x3e3426 : 0x6a0e0a);
    const i = this.bloodN; this.bloodN = (i + 1) % 160;
    const d = new THREE.Object3D(), s = (0.5 + Math.random() * 0.8) * (0.6 + k * 0.6);
    d.position.set(x + (Math.random() - 0.5) * 0.3, this.w.heightAt(x, z) + 0.02, z + (Math.random() - 0.5) * 0.3); d.rotation.y = Math.random() * 6.28; d.scale.set(s, 1, s * (0.6 + Math.random() * 0.6)); d.updateMatrix();
    this.bloodM.setMatrixAt(i, d.matrix); this.bloodM.count = Math.max(this.bloodM.count, i + 1); this.bloodM.instanceMatrix.needsUpdate = true;
  }
  // a settler's kill: dressed by them where it lies, not left for you
  takeBy(a) {
    if (a._dressIt) this.w.removeInteract(a._dressIt);
    this.w.root.remove(a.root);
    const i = this.animals.indexOf(a); if (i >= 0) this.animals.splice(i, 1);
    for (const ar of this.arrows.filter(r => r.in === a)) this.arrows.splice(this.arrows.indexOf(ar), 1);
  }
  onDown(a) {
    if (a.byNpc) return;
    // a fallen beast can be dressed where it lies
    const it = a._dressIt = this.w.addInteract({ get x() { return a.pos.x; }, get z() { return a.pos.z; }, get y() { return a.pos.y + 0.4; }, reach: 2.2, hold: 2.2,
      label: `Dress the ${a.K.name}`,
      onHoldTick: (dt, t) => { if (Math.floor(t * 2) !== Math.floor((t - dt) * 2)) AUDIO.knife && AUDIO.knife(); },
      use: () => {
        this.w.removeInteract(it);
        this.w.root.remove(a.root);
        this.animals.splice(this.animals.indexOf(a), 1);
        // the arrows that went into it are spent: snapped off, the heads lost in the meat
        const spent = this.arrows.filter(r => r.in === a);
        for (const ar of spent) this.arrows.splice(this.arrows.indexOf(ar), 1);
        if (spent.length) UI.hint && UI.hint(`The arrow${spent.length > 1 ? "s" : ""} that struck it ${spent.length > 1 ? "are" : "is"} broken — no good again.`, 3);
        this._onDress && this._onDress(a, a.K.meat);
      } });
    this._onDown && this._onDown(a);
  }
  // (atYou: an arrow loosed at you — by an archer in the arena — that strikes you if it finds you: atYou(power, head))
  loose(from, dir, power, bolt = false, npc = null, atYou = null, speedAt = null) {
    const m = modelCopy("arrow");
    const mesh = m ? m.scene : new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.74).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb89a6a }));
    // (a crossbow's bolt: half the length of an arrow, and stouter)
    if (bolt) mesh.scale.set(1.5, 1.5, 0.5);
    this.w.root.add(mesh);
    // (how fast it leaves: a hunting bow at full draw about 55 m/s, half drawn much less; a spanned crossbow's bolt about 65)
    const speed = speedAt || arrowSpeed(power, bolt);
    // (yours goes where you aimed it at twenty paces: an archer allows for the drop, and so does a crossbow's sight — it
    //  rises a little over the line and comes down onto it there; nearer it's a hand high, further it falls short.
    //  Sent straight down the crosshair, everything at a hunting range landed a foot or two low)
    const d = dir.clone();
    // (and with an animal in line, it's the range to that animal you allow for, as an archer judges it by eye: zeroed
    //  at twenty paces whatever the distance, a near hare had the arrow a hand or more over its back — a foot and more
    //  from a bow half drawn)
    if (!npc && !atYou) {
      let near = Infinity; const u = dir.clone().normalize(), v = new THREE.Vector3();
      for (const a of this.animals) {
        if (!a.alive) continue;
        const t = v.copy(a.centre()).sub(from).dot(u);
        if (t > 2 && t < 90 && t < near && v.addScaledVector(u, -t).length() < Math.max(0.5, t * 0.04)) near = t;
      }
      const zero = near < Infinity ? near : ZERO_AT, lift = GRAVITY * zero / (2 * speed * speed); d.y += lift * Math.hypot(d.x, d.z); d.normalize();
    }
    const ar = { mesh, pos: from.clone(), from: from.clone(), vel: d.multiplyScalar(speed), power, t: 0, stuck: false, npc, atYou, bolt };
    this.arrows.push(ar);
    this.orient(ar);
    // (yours: told to whoever else should see it fly)
    if (!npc && !atYou && G.onLoose) G.onLoose(from, d.clone().normalize(), power, bolt);
  }
  // a musket ball: no arrow to see, it's there at once — along the line from the muzzle until it meets something: a man
  // (anywhere on him, the head counting double), a beast, a tree or a wall, or the ground. Everything for sixty metres
  // round hears it and takes fright. Returns what it struck.
  shoot(from, dir, power = 2.6, range = 90) {
    const w = this.w, p = from.clone(), step = 0.15;
    let struck = null;
    for (let d = 0; d < range && !struck; d += step) {
      p.addScaledVector(dir, step);
      for (const a of this.animals) {
        if (!a.alive) continue;
        if (a.K.upright) {
          const q = a.pos;
          if (p.y >= q.y + 0.1 && p.y <= q.y + 1.85 && Math.hypot(p.x - q.x, p.z - q.z) < a.K.r) { a.hit(power, p.y > q.y + 1.48); struck = a; break; }
          continue;
        }
        const c = a.centre(), fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
        const along = clamp((p.x - c.x) * fx + (p.z - c.z) * fz, -a.K.len, a.K.len);
        if (Math.hypot(p.x - (c.x + fx * along), p.y - c.y, p.z - (c.z + fz * along)) < a.K.r) { a.hit(power); struck = a; break; }
      }
      if (struck) break;
      if (p.y <= w.heightAt(p.x, p.z) || w.col.solidAt(p.x, p.y, p.z, 0)) { struck = "ground"; break; }
    }
    for (const a of this.animals) if (a.alive && a !== struck && a.startle && Math.hypot(a.pos.x - from.x, a.pos.z - from.z) < 60) a.startle(from, 1.4);
    return { struck, at: p };
  }
  // ---- a ball from a gun: there almost at once, but not quite — a faint grey streak, slowing and falling as it goes
  // (a round ball sheds its speed fast), and whatever it meets first it strikes: a man (the head counting more), a
  // beast, a tree or a wall or the ground. atYou: a ball fired at you, that strikes you if it finds you; npc: who fired
  // it (it doesn't hit him); ghost: only to be seen (someone else's game says what it hit)
  fireBall(from, dir, { speed = 420, power = 2.6, range = 160, npc = null, atYou = null, ghost = false } = {}) {
    STREAK ??= new THREE.MeshBasicMaterial({ color: 0xe4ded0, transparent: true, opacity: 0.6, depthWrite: false });
    const mesh = new THREE.Mesh(STREAK_GEO ??= new THREE.CylinderGeometry(0.011, 0.004, 1, 5).rotateX(Math.PI / 2).translate(0, 0, -0.5), STREAK);
    mesh.frustumCulled = false; this.w.root.add(mesh);
    // (everything for sixty metres round hears it and takes fright)
    if (!ghost) for (const a of this.animals) if (a.alive && a !== npc && a.startle && Math.hypot(a.pos.x - from.x, a.pos.z - from.z) < 60) a.startle(from, 1.4);
    (this.balls ??= []).push({ pos: from.clone(), from: from.clone(), vel: dir.clone().normalize().multiplyScalar(speed), power, range, t: 0, npc, atYou, ghost, mesh, whizzed: false });
  }
  updateBalls(dt) {
    if (!this.balls || !this.balls.length) return;
    const w = this.w, pl = G.player, F = window.__foley;
    for (const b of this.balls) {
      if (b.done) continue;
      // (stepped a hand's breadth at a time, so it can't hop over a stake or a plank between one look and the next)
      const sp = b.vel.length(), n = Math.max(1, Math.ceil(sp * dt / 0.2)), h = dt / n;
      for (let k = 0; k < n && !b.done; k++) {
        b.vel.multiplyScalar(Math.exp(-h / 0.75)); b.vel.y -= GRAVITY * h;
        b.pos.addScaledVector(b.vel, h); b.t += h;
        // (past your ear: the flutter of it, if it wasn't yours)
        if (pl && b.npc !== null && !b.whizzed) { const dx = b.pos.x - pl.pos.x, dz = b.pos.z - pl.pos.z, dy = b.pos.y - pl.pos.y - 1.5; if (dx * dx + dy * dy + dz * dz < 4) { b.whizzed = true; F && F.whiz && F.whiz(0.5); } }
        if (b.ghost) { /* (only seen) */ }
        else {
          if (b.atYou && pl && !G.downed) {
            const p = pl.pos, top = p.y + (pl.crouched ? 1.3 : 1.78);
            if (b.pos.y >= p.y + 0.1 && b.pos.y <= top && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < 0.3) { b.done = true; b.atYou(b.power, b.pos.y > top - 0.28); break; }
          }
          for (const a of this.animals) {
            if (!a.alive || a === b.npc || (this.friend && this.friend(b.npc, a))) continue;
            if (a.K.upright) {
              const q = a.pos;
              if (b.pos.y >= q.y + 0.1 && b.pos.y <= q.y + 1.85 && Math.hypot(b.pos.x - q.x, b.pos.z - q.z) < a.K.r) { b.done = true; if (!b.npc && !b.atYou) youHit(a, b.pos); a.hit(b.power * ((b.npc && b.npc.boostK) || 1), b.pos.y > q.y + 1.48); break; }
              continue;
            }
            const c = a.centre(), fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
            const along = clamp((b.pos.x - c.x) * fx + (b.pos.z - c.z) * fz, -a.K.len, a.K.len);
            if (Math.hypot(b.pos.x - (c.x + fx * along), b.pos.y - c.y, b.pos.z - (c.z + fz * along)) < a.K.r) { b.done = true; if (!b.npc && !b.atYou) youHit(a, b.pos); a.hit(b.power * ((b.npc && b.npc.boostK) || 1)); break; }
          }
          if (b.done) break;
        }
        const gy = w.heightAt(b.pos.x, b.pos.z);
        if (b.pos.y <= gy + 0.02 || w.col.solidAt(b.pos.x, b.pos.y, b.pos.z, 0)) {
          b.done = true;
          // (into the earth or the wood: a spurt of dirt or splinters, and the thud of it, near enough to hear)
          if (pl && Math.hypot(b.pos.x - pl.pos.x, b.pos.z - pl.pos.z) < 40) F && F.thunk && F.thunk(b.pos, 0.5);
          if (G.burst) G.burst(b.pos.clone().setY(Math.max(b.pos.y, gy + 0.05)), new THREE.Vector3(0, 1, 0));
          break;
        }
        if (b.t * sp > b.range * 1.5 || b.t > 2) { b.done = true; break; }
      }
      // the streak: behind the ball, as long as it goes in a sixtieth of a second — a blur, as the eye sees it
      const L = Math.min(7, b.vel.length() / 60, b.pos.distanceTo(b.from));
      b.mesh.position.copy(b.pos); b.mesh.lookAt(b.pos.clone().add(b.vel)); b.mesh.scale.set(1, 1, L);
      b.mesh.visible = !b.done && b.t > 0.012;
    }
    if (this.balls.some(b => b.done)) this.balls = this.balls.filter(b => { if (b.done) this.w.root.remove(b.mesh); return !b.done; });
  }
  orient(ar) { ar.mesh.position.copy(ar.pos); ar.mesh.lookAt(ar.pos.clone().add(ar.vel)); }
  // an arrow has come to rest; it can be pulled out and used again
  stick(ar, into = null) {
    ar.stuck = true; ar.in = into;
    if (into) {
      // a man with a skeleton: the arrow driven on along its flight into the limb or the body it meets — the nearest of
      // his bones to its line — and carried by that bone, so it stays in him as he moves, falls and lies (not hanging in
      // the air at the edge of the space he's tested in, fixed to where he stood)
      const P = (into.a && into.a.person) || into.person, B = P && P.bones;
      if (B) {
        P.root.updateMatrixWorld(true);
        const dir = ar.vel.clone().normalize(), segs = [];
        for (const b of new Set(Object.values(B))) if (b.parent && b.parent.isBone && b.scale.x > 0.01) segs.push([b.parent.getWorldPosition(new THREE.Vector3()), b.getWorldPosition(new THREE.Vector3()), b.parent]);
        let best = null, bd = Infinity;
        const q = new THREE.Vector3(), seg = new THREE.Line3(), cp = new THREE.Vector3();
        for (let s = -0.3; s <= 0.9; s += 0.02) {
          q.copy(ar.pos).addScaledVector(dir, s);
          for (const [a0, a1, bone] of segs) { seg.set(a0, a1); seg.closestPointToPoint(q, true, cp); const d = cp.distanceTo(q); if (d < bd) { bd = d; best = { s, bone, at: cp.clone() }; } }
        }
        if (best) {
          // (in by a few fingers past the line of the bone's nearest pass: the shaft standing out of the cloth)
          // (its point at the bone, come in along its flight: the shaft standing out of him the way it came)
          // (the shaft's middle is where it's held: the iron 0.43 ahead of it, a bolt's half that)
          ar.pos.copy(best.at).addScaledVector(dir, 0.04 - (ar.bolt ? 0.215 : 0.43)); this.orient(ar); ar.mesh.updateMatrixWorld(true);
          best.bone.attach(ar.mesh); ar.inBone = best.bone;
          return;
        }
      }
      // carried along with the animal
      into.root.attach(ar.mesh);
      return;
    }
    // a miss that thuds into the ground or a trunk near them: they bolt — away from where it came from, not from
    // where it landed (the nearer it falls, the surer they are)
    for (const a of this.animals) {
      if (!a.alive || a.state === "charge") continue;
      const d = Math.hypot(a.pos.x - ar.pos.x, a.pos.z - ar.pos.z);
      if (d < 14 && (d < 7 || Math.random() < 0.7)) a.startle(ar.from, d < 7 ? 1.3 : 1);
    }
    // (a settler's miss: they gather it up themselves, in a while)
    if (ar.npc) { setTimeout(() => { if (this.arrows.includes(ar)) { this.w.root.remove(ar.mesh); this.arrows.splice(this.arrows.indexOf(ar), 1); } }, 25000); return; }
    ar.it = this.w.addInteract({ x: ar.pos.x, y: ar.pos.y, z: ar.pos.z, reach: 2.0, local: true, label: "Pull the arrow out",
      use: () => { this.w.removeInteract(ar.it); this.w.root.remove(ar.mesh); this.arrows.splice(this.arrows.indexOf(ar), 1); G.player.arrows = (G.player.arrows || 0) + 1; SFX.pickup && SFX.pickup(); } });
  }
  update(dt) {
    const w = this.w;
    for (const ar of this.arrows) {
      if (ar.stuck) continue;
      // small steps, five centimetres at most whatever its speed, so a fast arrow can't pass through a hare between two
      // of them (four a frame let a full draw's arrow jump a quarter of a metre at a time — wider than a hare is thick)
      const step = Math.min(dt, 0.05), steps = Math.min(48, Math.max(4, Math.ceil(ar.vel.length() * step / 0.05))), h = step / steps;
      for (let s = 0; s < steps && !ar.stuck; s++) {
        ar.vel.y -= GRAVITY * h;
        ar.pos.addScaledVector(ar.vel, h);
        ar.t += h;
        // (at you: your whole height, the head counting more; it goes in, and is gone from sight)
        if (ar.atYou && G.player && !G.downed) {
          const p = G.player.pos, top = p.y + (G.player.crouched ? 1.3 : 1.78);
          if (ar.pos.y >= p.y + 0.1 && ar.pos.y <= top && Math.hypot(ar.pos.x - p.x, ar.pos.z - p.z) < 0.34) {
            ar.stuck = true; ar.mesh.visible = false; ar.gone = true; ar.atYou(ar.power, ar.pos.y > top - 0.3); break;
          }
        }
        for (const a of this.animals) {
          if (!a.alive || a === ar.npc || (this.friend && this.friend(ar.npc, a))) continue;
          // a man stands upright: his whole height, feet to head, and a shot to the head counts double
          if (a.K.upright) {
            const p = a.pos, y0 = p.y + 0.2, y1 = p.y + 1.78, yy = clamp(ar.pos.y, y0, y1);
            if (ar.pos.y >= y0 - 0.1 && ar.pos.y <= y1 + 0.1 && Math.hypot(ar.pos.x - p.x, ar.pos.z - p.z) < a.K.r) { if (!ar.npc && !ar.atYou) youHit(a, ar.pos); this.stick(ar, a); a.hit(ar.power * ((ar.npc && ar.npc.boostK) || 1), yy > p.y + 1.48); break; }
            continue;
          }
          // the body is a short capsule along the animal's length
          const c = a.centre(), fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
          const along = clamp((ar.pos.x - c.x) * fx + (ar.pos.z - c.z) * fz, -a.K.len, a.K.len);
          const px = c.x + fx * along, pz = c.z + fz * along;
          // (and the arrowhead's own breadth: it strikes a body it grazes)
          if (Math.hypot(ar.pos.x - px, ar.pos.y - c.y, ar.pos.z - pz) < a.K.r + 0.03) { if (!ar.npc && !ar.atYou) youHit(a, ar.pos); this.stick(ar, a); a.hit(ar.power * ((ar.npc && ar.npc.boostK) || 1), false, ar.npc ? ar.from : undefined); break; }
        }
        if (ar.stuck) break;
        const gy = w.heightAt(ar.pos.x, ar.pos.z);
        if (ar.pos.y <= gy + 0.02) { ar.pos.y = gy + 0.05; this.stick(ar); break; }
        if (w.col.solidAt(ar.pos.x, ar.pos.y, ar.pos.z, 0)) { this.stick(ar); break; }
        if (ar.t > 6) { this.stick(ar); break; }
      }
      if (ar.gone) continue;
      if (!ar.stuck || !ar.in) this.orient(ar);
      // (just off the string an arrow flexes and wobbles — the archer's paradox — and straightens as it flies)
      if (!ar.stuck && ar.t < 0.4) { const k = 1 - ar.t / 0.4; ar.mesh.rotateY(Math.sin(ar.t * 62) * 0.07 * k); ar.mesh.rotateX(Math.cos(ar.t * 55) * 0.04 * k); }
    }
    this.updateBalls(dt);
    if (this.arrows.some(ar => ar.gone)) this.arrows = this.arrows.filter(ar => { if (ar.gone) this.w.root.remove(ar.mesh); return !ar.gone; });
    for (const a of this.animals) a.update(dt);
  }
  // co-op: the beasts as the colony's own game has them, [id, kind, x, z, yaw, speed, state, head, fawn] — new ones
  // made, gone ones taken away, the dead ones left lying with a way to dress them (done there, by that game)
  puppets(list) {
    const seen = new Set(), by = this.byNet ??= new Map();
    for (const [id, kind, x, z, yaw, spd, st, head, fawn] of list) {
      seen.add(id);
      let a = by.get(id);
      if (!a && kind === "man") {
        // (a man — a raider, a bandit: drawn here as the host's people are; this is only where an arrow finds him)
        a = new ManMark(this, id, x, z); by.set(id, a); this.animals.push(a);
      }
      if (!a) {
        if (!KINDS[kind]) continue;
        a = new Animal(this, kind, x, z); a.puppet = true; a.netId = id; a.yaw = yaw; a.hp = 99;
        if (fawn) { a.K = { ...KINDS.deer, name: "red deer calf", h: KINDS.deer.h * 0.58, len: KINDS.deer.len * 0.58, leg: KINDS.deer.leg * 0.58, r: KINDS.deer.r * 0.6, stride: KINDS.deer.stride * 0.6 }; a.root.scale.setScalar(0.58); }
        by.set(id, a); this.animals.push(a);
      }
      a.net = { x, z, yaw, spd, st, head };
      if (a.man) { a.state = st; continue; }
      if (st === "dead" && a.state !== "dead") {
        a.state = "dead"; a.slide = Math.min(6, a.speed || 0); a.fall = 0; a.speed = 0;
        a.dressIt = this.w.addInteract({ get x() { return a.pos.x; }, get z() { return a.pos.z; }, get y() { return a.pos.y + 0.4; }, reach: 2.2 + a.K.r, hold: 2.2, label: `Dress the ${a.K.name}`, use: () => { if (G.mp && G.mp.dressBeast) G.mp.dressBeast(a); } });
      }
    }
    for (const [id, a] of by) if (!seen.has(id)) {
      by.delete(id); this.w.root.remove(a.root); const i = this.animals.indexOf(a); if (i >= 0) this.animals.splice(i, 1);
      if (a.dressIt) this.w.removeInteract(a.dressIt);
      for (const ar of this.arrows.filter(r => r.in === a)) { if (ar.mesh.parent) ar.mesh.parent.remove(ar.mesh); this.arrows.splice(this.arrows.indexOf(ar), 1); }
    }
  }
  stop() {
    const i = G.onFrame.indexOf(this._tick); if (i >= 0) G.onFrame.splice(i, 1);
    if (this._roam) { const j = G.onFrame.indexOf(this._roam); if (j >= 0) G.onFrame.splice(j, 1); }
    for (const a of this.animals) this.w.root.remove(a.root);
    for (const ar of this.arrows) { if (ar.it) this.w.removeInteract(ar.it); if (ar.mesh.parent) ar.mesh.parent.remove(ar.mesh); }
    this.animals = []; this.arrows = [];
    if (G.hunt === this) G.hunt = null;
  }
}
