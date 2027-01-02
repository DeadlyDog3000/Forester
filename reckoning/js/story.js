// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// The main storyline, told the way the first Forester told its opening —
// Hamburg, 1683; the papers and the torches; the square at dawn; the marsh
// gate; the long road; the clearing — only this time you are there for it.
//
// Every chapter is an async script. `wait`, `until` and `say` run on game
// time, so pausing pauses the story, and starting a chapter over bumps a
// generation counter that makes every script from the old run fall silent.

import { lookOpts } from "./mp/look.js";
import { FOLEY } from "./foley.js";
import { Caves } from "./cave.js";
import { sicken, weighted, CARRIED, diseaseName, newcomerMayCarry } from "./disease.js";
import { BUILD_GATES } from "./gov.js";
import { dishOffers, isRawMeat } from "./cook.js";
import { restoreBody, bodyToSave, skillK, axeBonus, TOOL_RECIPES, ITEM, TIER_NAME, SELL_PRICE } from "./body.js";
import { THREE, rockGeo, clamp, mat, Builder, MAT, TAU } from "./core.js";
import { addBillet, BILLET_MAT } from "./firewood.js";
import { G, Actor, setWorld, setAtmo, blendAtmo, input } from "./engine.js";
import { UI } from "./ui.js";
import { AUDIO } from "./audio.js";
import { Hamburg, SPOTS, ROUTES, HOME } from "./hamburg.js";
import { Camps, Bandit, swingAt } from "./camps.js";
import { Tribes, campSound } from "./tribes.js";
import { Woods, CLEARING, CABIN, STACK, BLOCK, FIRE, FORKS, HUNT } from "./woods.js";
import { Hunt } from "./hunt.js";
import { Raids } from "./raid.js";
import { Artillery } from "./cannon.js";
import { Tannery } from "./tannery.js";
import { JOB_SKILL, SKILL_NAME } from "./people.js";
import { FAITHS, faithOf } from "./faith.js";
import { makeTorch, makeLantern, makeScroll, makeHalberd, makeLogs, makeStump, makeHorse, P as PROPS } from "./models.js";
import { Town, BUILDINGS, JOBS, lieOn, YEAR, RATION, RYE_HARVEST } from "./town.js";
import { battleById } from "./history.js";
// (a door takes two logs off the stack: with fewer there, the objective says to bring them first — "hew a door" alone
//  left you at the sawhorse with nothing to hew)
// (the nearest spruce still standing, for a marker when logs are wanted)
const nearTree = (w, pl) => { let best = null, bd = Infinity; for (const t of w.fellable || []) if (t.state === "up" && !t.claimed) { const d = Math.hypot(t.x - pl.pos.x, t.z - pl.pos.z); if (d < bd) { bd = d; best = t; } } return best ? [best.x, best.z, w.heightAt(best.x, best.z) + 2.2] : null; };
const doorObj = (S, who) => { const k = 2 - (S.store || 0) - ((G.player && G.player.carryN) || 0); return k > 0 ? `Stack ${k} more log${k > 1 ? "s" : ""} for a door, then hew it at the sawhorse for ${who}` : `Hew a door at the sawhorse for ${who}`; };

/* global SFX */

// ---------------------------------------------------------------------------
//  who is who
// ---------------------------------------------------------------------------
export const LOOKS = {
  brother: { model: "brother", name: "Brother", coat: 0x4d5a3c, legs: 0x3a3028, hair: 0x5a3d25, skin: 0xe8c4a0, hat: "cap", hatColor: 0x5a4a38, vest: 0x8a7a5a, scale: 0.95, seed: 11 },
  sister: { model: "sister", name: "Sister", coat: 0x6a3b32, skirt: true, skirtColor: 0x4a3a50, apron: 0xe6dcc8, hair: 0x5a3d25, skin: 0xe8c4a0, longHair: true, scale: 0.93, seed: 12 },
};
// (as made: what a look from the builder is laid over, and put back to for a game without one)
const BASE_LOOKS = JSON.parse(JSON.stringify(LOOKS));
// the Brother or Sister as you made them; their sibling shares their skin, hair and eyes — they're family
export function applyStoryLook(look, who) {
  for (const k of ["brother", "sister"]) { for (const key of Object.keys(LOOKS[k])) delete LOOKS[k][key]; Object.assign(LOOKS[k], JSON.parse(JSON.stringify(BASE_LOOKS[k]))); }
  if (!look || !LOOKS[who]) return;
  const o = lookOpts({ ...look, body: who }, LOOKS[who].name), L = LOOKS[who], other = LOOKS[who === "brother" ? "sister" : "brother"];
  for (const k of ["coat", "legs", "skirtColor", "vest", "apron", "hatColor", "hatStyle", "skinColor", "hairColor", "eyeColor", "linenColor", "stockingsColor", "build", "headScale"]) if (o[k] != null) L[k] = o[k];
  if (o.scale) L.scale = o.scale;
  if (o.hide) L.hide = o.hide;
  if (o.skinColor != null) { L.skin = o.skinColor; other.skinColor = o.skinColor; other.skin = o.skinColor; }
  if (o.hairColor != null) { L.hair = o.hairColor; other.hairColor = o.hairColor; other.hair = o.hairColor; }
  if (o.eyeColor != null) other.eyeColor = o.eyeColor;
}
// a starting point for the builder: the Brother or Sister as they're made
export function storyLookOf(who) {
  const b = BASE_LOOKS[who];
  return { body: who, skin: b.skin, hair: b.hair, coat: b.coat, legs: who === "sister" ? b.skirtColor : b.legs, vest: b.vest, apron: b.apron, hat: who === "brother" ? "hat" : "none", hatColor: b.hatColor, height: b.scale, build: 1, head: 1, seed: b.seed };
}
const FATHER = { model: "father", name: "Father", coat: 0x2e2a34, vest: 0x7a3a2a, legs: 0x2a2626, hair: 0x5a4a3c, beard: 0x5e5248, skin: 0xd9ab84, collar: 0xf0ebe0, seed: 21 };
const MAGISTRATE = { model: "magistrate", name: "The magistrate", coat: 0x18181c, legs: 0x18181c, hair: 0xd8d4cc, longHair: true, hat: "hat", collar: 0xffffff, chain: true, beard: 0xb8b4ac, seed: 31 };
const GUARD = s => ({ model: "watchman", name: "Watchman", coat: 0x7a2a26, legs: 0x2a2a30, vest: 0xc8b890, hat: "helmet", sash: 0xe0d8c0, seed: s });
const JAKOB = { model: "jakob", name: "Jakob", coat: 0x5a4a3a, legs: 0x3a3028, hair: 0x9a9a9a, hat: "cap", hatColor: 0x3a3a40, beard: 0xa8a8a8, seed: 41 };
const ALBERS = { model: "albers", name: "Frau Albers", coat: 0x5a4a3a, skirt: true, skirtColor: 0x3e4a5c, apron: 0xf0ebe0, hat: "bonnet", hair: 0x8a6a3c, seed: 51 };

export const P = {
  get you() { return G.who === "brother" ? "Brother" : "Sister"; },
  get sib() { return G.who === "brother" ? "Sister" : "Brother"; },
  get sibLower() { return G.who === "brother" ? "sister" : "brother"; },
  get child() { return G.who === "brother" ? "boy" : "girl"; },
  get sibThey() { return G.who === "brother" ? "she" : "he"; },
  get sibThem() { return G.who === "brother" ? "her" : "him"; },
  get sibTheir() { return G.who === "brother" ? "her" : "his"; },
};
const YOU = () => `${P.you} (you)`;

// Every capture says something different — nobody wants to read the same
// line twice while they try the same lane a third time.
const CAUGHT = [
  "A hand on your collar. The watch has you.",
  "“Got one!” The lantern swings up into your face.",
  "Too slow. The halberd shaft comes down across your path.",
  "They know your face now. Every one of them.",
  "Caught — and somewhere, your {sib} is still waiting at the gate.",
  "The watchman's grip is iron. Father's name is spat in your ear.",
  "A whistle, boots on stone, and nowhere left to run.",
  "“The merchant's brat!” Half the lane turns to look.",
  "They drag you back toward the square. Not like this.",
  "You were seen. In this city, being seen is enough.",
];
const TIPS_CHASE = ["Hold Shift and make for the narrow alley west of the square — and don't stop until you're out the far end.", "The watchman in the street lunges for where you're going: swing wide round him, along the far side.", "Save your breath for the alley: let go of Shift for a moment when nobody is close.", "A fourth comes down the north street — don't dawdle in the square."];
const TIPS_STEALTH = ["Crouch with C, and wait for the lantern to swing away.", "Keep a crate between you and the watch. Nobody sees through wood.", "Lean round a corner with Q and E before you step out.", "Watch the eye at the top of the screen — when it opens, get out of sight.", "The watch at the gate looks west and east in turn. Move when he looks away.", "Walking is quiet. Running is heard."];
const QUOTES = [
  ["The city is good to those it loves.", "Father"],
  ["A good name is rather to be chosen than great riches.", "Proverbs 22:1"],
  ["It is not for me to show you anything, merchant. It is for me to read.", "The magistrate"],
  ["The wicked flee when no man pursueth: but the righteous are bold as a lion.", "Proverbs 28:1"],
  ["Stadtluft macht frei. — City air makes you free.", "a Hanseatic saying"],
  ["Take your {sib} and go, and do not come looking for me.", "Father"],
  ["Keep low. Keep out of the lantern light.", "{Sib}"],
  ["Whoso diggeth a pit shall fall therein.", "Proverbs 26:27"],
  ["We go. We see. And then we decide.", "{Sib}"],
  ["Hamburg stands open to all who trade honestly.", "words over the Börse door"],
];
// Every capture: a red screen, CAUGHT, a line of what happened, and slowly, a quote.
async function caughtScreen(tips) {
  let n = 0; try { n = +localStorage.getItem("reckoning.caught") || 0; localStorage.setItem("reckoning.caught", n + 1); } catch (e) { n = (G._caught = (G._caught || 0) + 1); }
  const fill = t => t.replace("{sib}", P.sibLower).replace("{Sib}", P.sib);
  const [q, by] = QUOTES[n % QUOTES.length];
  const g = GEN;
  await UI.caught("Caught", fill(CAUGHT[n % CAUGHT.length]), `“${fill(q)}”`, "— " + fill(by), tips[n % tips.length]);
  if (g !== GEN) throw ABORT;
}

// ---------------------------------------------------------------------------
//  script plumbing
// ---------------------------------------------------------------------------
let GEN = 0;
const ABORT = new Error("abort");
// (a chapter left half-way leaves its waits to fail with ABORT; that is how it stops, not an error worth reporting)
addEventListener("unhandledrejection", e => { if (e.reason === ABORT) e.preventDefault(); });
function onFrame(f) { G.onFrame.push(f); return () => { const i = G.onFrame.indexOf(f); if (i >= 0) G.onFrame.splice(i, 1); }; }
function wait(s) {
  const g = GEN;
  return new Promise((res, rej) => {
    let t = 0;
    const off = onFrame(dt => { if (g !== GEN) { off(); rej(ABORT); return; } t += dt; if (t >= s) { off(); res(); } });
  });
}
function until(cond) {
  const g = GEN;
  return new Promise((res, rej) => {
    const off = onFrame(() => { if (g !== GEN) { off(); rej(ABORT); return; } if (cond()) { off(); res(); } });
  });
}
// Your brother or sister teaches you the controls, in their own words, the first time each is needed;
// the keys themselves show underneath. Once learned, never again on this save.
const tipSeen = key => ((loadSave() || {}).tips || []).includes(key);
function tutor(key, line, keys, secs = 8) {
  const s = loadSave() || {}, seen = s.tips || [];
  if (seen.includes(key)) return;
  writeSave({ tips: [...seen, key] });
  if (line) bark(P.sib, line, Math.max(3.2, line.length * 0.06));
  if (keys) UI.keys(keys, secs);
}
// someone walked somewhere for a scene, and the scene waits for them — but never for ever: if they haven't got there in
// a few seconds (a doorway blocked, someone in the way), they stop where they are, or are set down where they were going,
// and the scene goes on
async function arrive(a, pts, speed, secs = 6, place = false) {
  const g = GEN;
  await Promise.race([a.walk(pts, speed), wait(secs)]);
  if (g !== GEN) throw ABORT;
  if (a.path.length) { const last = pts[pts.length - 1]; a.path = []; if (place) a.place(last[0], last[1]); }
}
async function say(name, text) {
  const g = GEN;
  await UI.say(name, text);
  if (g !== GEN) throw ABORT;
}
// said while you keep walking
function bark(name, text, secs) { return UI.bark(name, text, secs); }
async function fade(to, s = 1) { const g = GEN; await UI.fade(to, s); if (g !== GEN) throw ABORT; }
async function narrate(t, s) { const g = GEN; await UI.narrate(t, s); if (g !== GEN) throw ABORT; }
async function card(k, t, s) { const g = GEN; await UI.card(k, t, s); if (g !== GEN) throw ABORT; }
function look(target, speed = 2.5) { G.cine = target ? { look: target.isVector3 ? target : target.headPos(), speed } : null; }
// (turned to someone to talk: if you'd walked right up to them — their face the whole screen — a step back first, to
//  a talking distance, where there's room behind you)
function lookAt(actor, speed) {
  const pl = G.player, w = G.world;
  if (pl && actor.pos && !pl.seated && !pl.horse && G.mode === "play") {
    const dx = pl.pos.x - actor.pos.x, dz = pl.pos.z - actor.pos.z, d = Math.hypot(dx, dz);
    if (d > 0.01 && d < 1.2) {
      const x = actor.pos.x + dx / d * 1.45, z = actor.pos.z + dz / d * 1.45, y = w && w.heightAt ? w.heightAt(x, z) : pl.pos.y;
      if (!(w && w.col && w.col.solidAt(x, y + 1, z, 0.25)) && Math.abs(y - pl.pos.y) < 0.5) { const p = pl.pitch; pl.place(x, z, Math.atan2(dx, dz)); pl.pitch = p; }
    }
  }
  G.cine = { speed: speed ?? 2.5, get look() { return actor.headPos(); } };
}
function mark(m) { G.marker = m ? (m.person ? { actor: m } : Array.isArray(m) ? { x: m[0], z: m[1], y: m[2] ?? 1.6 } : m) : null; }
function spawn(opts, x, z, yaw = 0) { const a = new Actor(opts, x, z, yaw); if (opts === LOOKS.brother || opts === LOOKS.sister) a.isSibling = true; return a; }

// ---------------------------------------------------------------------------
//  your brother or sister, with a word now and then
// ---------------------------------------------------------------------------
// When you have been at one task a good while, they say how it's done (the
// first matching line for the first unfinished part of the objective). When
// something is wrong that you may not have noticed — hurt, out of arrows, a
// raid and your hands empty — they say so. In the settlement they pass on what
// it needs, every few minutes. Only when they are near enough to say it.
const SIB_HINTS = [
  [/Speak to Father/, "Father's in the counting room, at the back. He hates being kept waiting."],
  [/ledger to Jakob/, "The warehouse is down on the harbour — follow the marker. Jakob's always in the doorway."],
  [/Go home for supper|Sit down to supper/, "Supper's on the table. The bench by the window."],
  [/Go down to the hall/, "Down the stairs. Quietly."],
  [/Go to the square/, "Follow the crowd. The square's up the street."],
  [/alley|Run —|don't stop/, "Shift to run! Up the alley — don't look back!"],
  [/marsh gate/, "Crouch with C and stay out of the lantern light. Wait for him to look away, then go."],
  [/Follow the road/, "Keep to the road. At the forks, go the way the marker points."],
  [/towards the light|clearing|Look at the ruin/, "In there. That's where we'll be."],
  [/old axe/, "The axe is on the chopping block. F to take it."],
  [/Stack the logs/, "Take them to the stack by the cabin. F by the stack."],
  [/Take the logs/, "Pick up the logs where the tree fell. F."],
  [/Fell spruces|Fell .*logs/, "Left-click to swing. Stand close to a spruce, facing it — three or four strokes and it's down."],
  [/Hew a door/, "The sawhorse, by the block. Hold F."],
  [/Rebuild the cabin/, "We have the logs. Hold F at the cabin."],
  [/Sit by the fire/, "Come and sit. F by the fire."],
  [/Take six logs/, "Six from the stack. F by it."],
  [/charcoal burner/, "Down the track with the smoke. You'll smell it before you see it."],
  [/Dig|Sow/, "The spade — hold F where the marker is, strip by strip."],
  [/Hunt for meat|Hunt in the deer ride/, "Crouch with C and walk — don't run, they hear it. Hold right-click to draw, let go to loose."],
  [/seed back|meat back|Take the meat/, "Bring it home — the marker shows the way."],
  [/in the chest/, "The chest's in the cabin. F to open it, and put it in."],
  [/Go to bed/, "The pallet in the cabin. F."],
  [/Put the fire out/, "Quick — the fire. Hold F on it."],
  [/Hide in the trees|hidden until/, "Get into the trees and crouch — C. Don't move till the lantern's gone."],
  [/Keep the fire alive/, "Feed it! Logs from the stack onto the fire, before it goes down."],
  [/Split firewood/, "Split them at the block. Hold F."],
  [/wooden pickaxe/, "The chopping block — F. Two logs off the stack make a wooden pick."],
  [/grey rocks/, "Take the pick out with its number, and swing at a grey rock. The map shows where they are."],
  [/moss|Chink/, "The moss grows on the rocks, in the shade. Six handfuls, then press it into the walls."],
  [/Plan a cabin|Plan /, "Press B for the plans, pick a cabin and put it where the ground's clear."],
  [/Raise .*cabin/, "The haulers carry logs to the site — nobody else does. Help them, and hold F at the site when it's ready."],
  [/Reap the rye/, "Reap the rye in the field — hold F on it."],
  [/Build a well|Build a woodshed|second field/, "B for the plans. It all needs logs — keep felling."],
  [/new work/, "Walk up to someone and press F — you can give them work."],
  [/Furnish/, "Go inside the cabin and press B there."],
  [/Bring everyone to the fire/, "Go to each of them — F — and ask them to come."],
];
function sibHints() {
  let key = "", since = 0, lastSaid = -40, saidFor = "", advT = 0, lastAdv = "";
  const once = new Set();
  const sibNear = () => {
    const a = G.world && G.world.actors && G.world.actors.find(x => x.isSibling && x.root.parent && x.root.visible !== false);
    return a && Math.hypot(a.pos.x - G.player.pos.x, a.pos.z - G.player.pos.z) < 40 ? a : null;
  };
  const say1 = (line, secs = 4) => { bark(P.sib, line, secs); lastSaid = G.time; };
  return dt => {
    if (G.mode !== "play" || !G.player) return;
    since += dt; advT += dt;
    const o = document.getElementById("objective"), text = o && !o.classList.contains("hidden") ? (document.getElementById("objText").textContent || "") : "";
    const k = text.replace(/[\d:%]+/g, "#");
    if (k !== key) { key = k; since = 0; }
    if (G.cine || UI.dialogOpen || G.lockMove || G.time - lastSaid < 25) return;
    const bark0 = document.getElementById("bark");
    if (bark0 && !bark0.classList.contains("hidden") && +bark0.style.opacity > 0.1) return;
    if (!sibNear()) return;
    const pl = G.player, raid = G.town && G.town.raids && G.town.raids.active;
    // what's wrong right now
    if (raid && !pl.axe && !pl.bow && !once.has("arm" + G.town.S.raid.count)) { once.add("arm" + G.town.S.raid.count); return say1("Get your axe out — press 1! They're at the stores!", 3); }
    if (raid && G.health < 0.5 && !once.has("guard" + G.town.S.raid.count)) { once.add("guard" + G.town.S.raid.count); return say1("Hold right-click to raise your guard! Catch his swing just as it comes!", 3.5); }
    if (!raid && G.health !== undefined && G.health < 0.35 && !once.has("hurt")) { once.add("hurt"); return say1("You're hurt. Keep out of trouble a while — it'll mend.", 3.5); }
    if (G.town && (G.pack || []).some(i => isRawMeat(i.icon)) && !once.has("cook")) { once.add("cook"); return say1("Don't eat that raw — cook it over the fire first. Hold F at the fire. Raw meat brings the plague.", 5); }
    if (G.body && G.body.hunger < 0.22 && !raid && (!once.has("hungry") || G.time - (once.hungryAt || 0) > 240)) {
      once.add("hungry"); once.hungryAt = G.time;
      const food = (G.pack || []).find(i => i.icon === "cookedmeat" || i.icon === "dish" || i.icon === "blackberries") || (G.town && G.town.S.bread > 0 ? { icon: "bread" } : null);
      return say1(food ? `You look half-starved. Eat something — press the number of the ${food.icon === "cookedmeat" ? "roast meat" : food.icon === "dish" ? food.base.toLowerCase() : food.icon === "bread" ? "bread" : "berries"}.` : "When did you last eat? We need bread — or meat, if you can bring some down.", 4);
    }
    if (pl.hasBow && pl.bow && (pl.arrows || 0) === 0 && !once.has("arrows")) { once.add("arrows"); return say1("You're out of arrows. Pull them out where they landed — F — or buy more when a trader comes.", 4.5); }
    if (G.town && G.body && !raid && !G.body.tools.pick && G.chapter >= 12 && G.chapter <= 14 && !once.has("pick")) { once.add("pick"); return say1("You could make yourself a pickaxe at the chopping block — two logs. There's stone in the grey rocks round the clearing.", 5); }
    // the settlement's needs, every few minutes, when they've changed
    if (G.chapter === 14 && G.town && advT > 180) {
      const adv = G.town.advice();
      advT = 0;
      if (adv && adv !== lastAdv) { lastAdv = adv; return say1(adv.replace(/ \(.*?\)/g, "") + ".", 5); }
    }
    // stuck on the same task a good while: how it's done
    if (text && since > 75 && saidFor !== key + Math.floor(since / 150)) {
      const part = text.split(" · ").find(Boolean) || text;
      const hit = SIB_HINTS.find(([re]) => re.test(part));
      if (hit) { saidFor = key + Math.floor(since / 150); return say1(hit[1], Math.max(3.2, hit[1].length * 0.06)); }
    }
  };
}

// ---------------------------------------------------------------------------
//  saving
// ---------------------------------------------------------------------------
// Six games side by side, as in the first Forester. The first slot is where a single save always
// lived, so a game from before there were slots is simply slot 1. Which slot is being played is remembered.
export const SLOTS = 6;
const slotKey = n => n === 1 ? "reckoning.save.v1" : `reckoning.save.v1.s${n}`;
let slot = 1;
try { slot = Math.min(SLOTS, Math.max(1, +localStorage.getItem("reckoning.slot") || 1)); } catch (e) {}
export const getSlot = () => slot;
export function setSlot(n) { slot = n; try { localStorage.setItem("reckoning.slot", String(n)); } catch (e) {} }
// Saves: read once and kept in memory (the game writes often, and reading the whole of it back each time
// was slow); every minute or so the last good copy is put by beside it, and if a save can't be read, that
// copy is used instead of losing the game.
const _slotCache = new Map();
let _prevAt = 0;
// (everyone else gets a copy of their own to change as they like; only writeSave merges into the kept one)
export function readSlot(n) { const s = readSlotKept(n); return s ? structuredClone(s) : null; }
function readSlotKept(n) {
  // (kept only while what is stored is still the very text it was read from: changed elsewhere, it is read afresh)
  let raw = null; try { raw = localStorage.getItem(slotKey(n)); } catch (e) {}
  const c = _slotCache.get(n);
  if (c && c.raw === raw) return c.s;
  let s = null;
  try { s = JSON.parse(raw) || null; }
  catch (e) {
    try { s = JSON.parse(localStorage.getItem(slotKey(n) + ".prev")) || null; if (s) console.warn("Reckoning: save", n, "could not be read; its last good copy was used"); } catch (e2) { s = null; }
  }
  _slotCache.set(n, { raw, s });
  return s;
}
export function writeSlot(n, s) {
  try {
    const text = JSON.stringify(s, (k, v) => k[0] === "_" ? undefined : v);
    if (Date.now() - _prevAt > 60000) { const old = localStorage.getItem(slotKey(n)); if (old) localStorage.setItem(slotKey(n) + ".prev", old); _prevAt = Date.now(); }
    localStorage.setItem(slotKey(n), text);
    _slotCache.set(n, { raw: text, s: JSON.parse(text) });
    return true;
  } catch (e) { return false; }
}
export function clearSlot(n) { _slotCache.delete(n); try { localStorage.removeItem(slotKey(n)); localStorage.removeItem(slotKey(n) + ".prev"); } catch (e) {} }
export function loadSave() { return readSlot(slot); }
// the body is written to the save now and then, when it has changed
// (in multiplayer, only a game kept in a save of its own — your colony, your nation — keeps what you carry)
setInterval(() => { if (G.body && G.body.dirty && G.mode === "play" && !G.arena && (!G.mp || G.mp.ownSave)) { G.body.dirty = false; writeSave({ body: bodyToSave(G.body) }); } }, 4000);
// the bushes you've cut down, kept with the save, so they stay down
G.loadCut = () => (loadSave() || {}).cutBushes || [];
G.saveCut = list => { if (!G.arena && (!G.mp || G.mp.ownSave)) writeSave({ cutBushes: list }); };
// (everything you have on you written down now, before something drastic: the graphics lost and the page started again)
G.flushSave = () => { try { if ((G.mp && !G.mp.ownSave) || G.arena) return; if (G.body && G.mode === "play") writeSave({ body: bodyToSave(G.body) }); if (G.town && G.town.persist) G.town.persist(); } catch (e) {} };
export function writeSave(patch) {
  // (a duel is no part of any save: nothing from it is written into yours)
  if (G.arena) return readSlotKept(slot) || {};
  const s = { ...(readSlotKept(slot) || {}), ...patch, at: Date.now() };
  // (anything named with a leading underscore is the game's own bookkeeping, not worth keeping)
  writeSlot(slot, s);
  // (a quiet mark in the corner that the game is kept: at most once a minute, so it never flickers)
  if (typeof document !== "undefined" && Date.now() - (writeSave._shown || 0) > 60000) {
    writeSave._shown = Date.now();
    const m = document.getElementById("saveMark");
    if (m) { m.classList.remove("on"); void m.offsetWidth; m.classList.add("on"); }
  }
  return s;
}
export function clearSave() { clearSlot(slot); }

// ---------------------------------------------------------------------------
//  chapters
// ---------------------------------------------------------------------------
export const CHAPTERS = [
  { n: 1, title: "The House by the Harbour", kicker: "Hamburg, 1683", world: "hamburg", run: ch1 },
  { n: 2, title: "Papers and Torches", kicker: "That night", world: "hamburg", run: ch2 },
  { n: 3, title: "The Square at Dawn", kicker: "The next morning", world: "hamburg", run: ch3 },
  { n: 4, title: "The Marsh Gate", kicker: "Minutes later", world: "hamburg", run: ch4 },
  { n: 5, title: "Far, Far Away", kicker: "The road north-east", world: "woods", run: ch5 },
  { n: 6, title: "The Clearing", kicker: "The old woods", world: "woods", run: ch6 },
  { n: 7, title: "Seed Before Frost", kicker: "Part Two: Roots", world: "woods", run: ch7 },
  { n: 8, title: "Martinmas", kicker: "Six weeks later", world: "woods", run: ch8 },
  { n: 9, title: "The First Winter", kicker: "Nine days after", world: "woods", run: ch9 },
  { n: 10, title: "The Stranger", kicker: "Spring", world: "woods", run: ch10 },
  { n: 11, title: "Forester", kicker: "High summer", world: "woods", run: ch11 },
  { n: 12, title: "Harvest Home", kicker: "Autumn", world: "woods", run: chHarvest },
  { n: 13, title: "The Reckoning", kicker: "The first frost", world: "woods", run: chReckoning },
  { n: 15, title: "The Danes before Hamburg", kicker: "Part Three: The Wars", world: "woods", run: chDanes },
  { n: 16, title: "The Emperor's Commission", kicker: "Late summer, 1686", world: "woods", run: chCommission },
  { n: 14, title: "Free Play", kicker: "The settlement is yours", world: "woods", run: chFree },
];
// (the story's order: Part Three's chapters came after Free Play was numbered, and are told before it — so a
//  chapter is found by its number, and "further on" is by this order, not by the number)
export const STORY_ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16, 14];
export const storyRank = n => Math.max(0, STORY_ORDER.indexOf(n | 0));
export const chapterOf = n => CHAPTERS.find(c => c.n === (n | 0)) || CHAPTERS[0];
export const chapterNumeral = n => ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI"][storyRank(n)];
const further = (a, b) => (storyRank(a) >= storyRank(b) ? a : b);

// what is in your pockets in each chapter — the inventory (T) lists it
const PACK = {
  1: [{ icon: "key", name: "The house key", note: "Iron, warm from your pocket. The house by the harbour." }],
  2: [{ icon: "key", name: "The house key", note: "Iron, warm from your pocket. The house by the harbour." }],
  3: [{ icon: "key", name: "The house key", note: "You kept it. You do not know why." }],
  4: [{ icon: "key", name: "The house key", note: "To a door that is not yours any more." }],
  5: [{ icon: "key", name: "The house key", note: "To a door that is not yours any more." }, { icon: "blackberries", n: 12, name: "Blackberries", note: "A handful, squashed. Three days of them." }],
  6: [{ icon: "key", name: "The house key", note: "To a door that is not yours any more." }, { icon: "blackberries", n: 12, name: "Blackberries", note: "A handful, squashed. Three days of them." }],
  7: [{ icon: "key", name: "The house key", note: "To a door that is not yours any more. You keep it anyway." }],
  8: [{ icon: "key", name: "The house key", note: "To a door that is not yours any more. You keep it anyway." }, { icon: "spade", name: "Henning's spade", note: "The handle split and bound with twine." }],
  9: [{ icon: "key", name: "The house key", note: "To a door that is not yours any more. You keep it anyway." }, { icon: "spade", name: "Henning's spade", note: "The handle split and bound with twine." }],
  10: [{ icon: "key", name: "The house key", note: "To a door that is not yours any more. You keep it anyway." }, { icon: "spade", name: "Henning's spade", note: "The handle split and bound with twine, twice now." }],
  11: [{ icon: "key", name: "The house key", note: "To a door that is not yours any more. You keep it anyway." }, { icon: "spade", name: "Henning's spade", note: "The handle split and bound with twine, twice now." }],
  12: [{ icon: "key", name: "The house key", note: "To a door that is not yours any more. You keep it anyway." }, { icon: "spade", name: "Henning's spade", note: "The handle split and bound with twine, twice now." }],
};

const DEMO_CHAPTERS = 6;
export async function startChapter(n, opts = {}) {
  // (the demo's story is Part One, the first six chapters: past it, the page that offers the rest — the save moved on
  //  to where it stopped, so bought, it carries straight on)
  if (n > DEMO_CHAPTERS && G.demoGate && !G.demoGate(n)) { try { const s = loadSave(); if (s && (s.chapter || 1) < n) writeSave({ chapter: n }); } catch (e) {} return; }
  GEN++;
  G.onFrame.length = 0;
  // your body comes with you from the save; time passes between chapters, and you have eaten in it
  G.body = restoreBody((loadSave() || {}).body); G.body.hunger = Math.max(G.body.hunger, 0.6);
  G.chest = ((loadSave() || {}).chest || []).slice(0, 9);
  UI.closeDialog(); UI.clearBark(); UI.objective(null); UI.prompt(null); UI.carry(null); UI.eye(0); UI.hold(0);
  G.endFreecam && G.endFreecam();
  G.heldFood = null;
  G.cine = null; G.lockMove = false; G.marker = null; G.onSwing = null; G.forceThird = false; G.stamina = 1; G.sprintSpeed = undefined; G.staminaMul = undefined; G.tension = 0; G.health = 1; G.downed = false; G.hitShake = 0; G.panting = 0; G.onDowned = null; G.showHealth = false; G.cloud = 0; G.mist = 0; G.flash = 0; UI.stance && UI.stance(null);   // running always costs breath
  if (G.town) { G.town.stop(); G.town = null; }
  G.bugs.setKind(null);
  AUDIO.murmur(false); AUDIO.water(false); AUDIO.wind(false); AUDIO.rain(0); campSound(0);
  SFX.fireLoop(false); SFX.insectLoop(false);
  const ch = chapterOf(n);
  UI.fadeNow(1);
  // a fresh map for every chapter: whatever the last one moved stays where it was put
  const w = ch.world === "hamburg" ? new Hamburg() : new Woods();
  setWorld(w);
  const pl = G.player;
  pl.giveAxe(false); pl.blade = "axe"; pl.showBow(false); pl.crouched = false;
  // Henning's bow, once he has given it, and the deer ride it opens
  { const sv = loadSave() || {}; pl.hasBow = !!sv.bow; pl.arrows = 12; w.huntOpen = !!sv.bow; }
  pl.seated = false; pl.frozen = false; pl.carryN = 0;
  const save = loadSave() || {};
  writeSave({ who: G.who, chapter: n, unlocked: further(save.unlocked || 1, n) });
  G.chapter = n;
  // the map is Jakob's gift, at the end of the first errand; from then on you always have it
  G.hasMap = n > 1 || !!(loadSave() || {}).map;
  G.pack = (PACK[Math.min(n, 12)] || []).map(i => ({ ...i })); G.camp = null;
  G.onFrame.push(sibHints());
  try { await ch.run(w, opts); }
  catch (e) { if (e !== ABORT) console.error(e); }
}
export function currentGen() { return GEN; }
// Everything a chapter leaves lying about, cleared, for a game that isn't a chapter (multiplayer): any chapter still
// running is stopped, and your body starts fresh
export function resetForMode() {
  GEN++;
  G.onFrame.length = 0;
  G.body = restoreBody(null); G.body.hunger = 1;
  G.chest = [];
  UI.closeDialog(); UI.clearBark(); UI.objective(null); UI.prompt(null); UI.carry(null); UI.eye(0); UI.hold(0);
  G.endFreecam && G.endFreecam();
  G.heldFood = null;
  G.cine = null; G.lockMove = false; G.marker = null; G.onSwing = null; G.forceThird = false; G.stamina = 1; G.sprintSpeed = undefined; G.staminaMul = undefined; G.tension = 0; G.health = 1; G.downed = false; G.hitShake = 0; G.panting = 0; G.onDowned = null; G.showHealth = true; G.cloud = 0; G.mist = 0; G.flash = 0; UI.stance && UI.stance(null);
  if (G.town) { G.town.stop(); G.town = null; }
  G.bugs.setKind(null);
  AUDIO.murmur(false); AUDIO.water(false); AUDIO.wind(false); AUDIO.rain(0); campSound(0);
  SFX.fireLoop(false); SFX.insectLoop(false);
  G.chapter = 0; G.pack = []; G.camp = null;
  UI.fadeNow(1);
}

// A townsperson who walks a loop until the chapter ends.
function wanderer(route, seed, speed = 1.2) {
  const o = seed % 3 === 0
    ? { model: "townswoman", skirt: true, apron: seed % 2 ? 0xf0ebe0 : undefined, hat: seed % 2 ? "bonnet" : null, seed }
    : { model: "townsman", hat: ["tricorn", "cap", null, "hat"][seed % 4], seed };
  const a = spawn(o, route[0][0], route[0][1]);
  const k = (seed * 0.37) % 1;
  // start somewhere along the loop, not all at the first corner
  const [p0, p1] = [route[0], route[1]];
  a.place(p0[0] + (p1[0] - p0[0]) * k, p0[1] + (p1[1] - p0[1]) * k);
  const g = GEN;
  (async () => { let i = 1; while (g === GEN && a.root.parent) { await a.walk([route[i % route.length]], speed); i++; } })();
  return a;
}

// ===========================================================================
//  I. THE HOUSE BY THE HARBOUR
// ===========================================================================
// A CUTPURSE on the lane to the harbour: he comes past close, has Father's ledger out of your hands, and runs for the
// quay. Run him down (Shift) and you have it back off him; fall too far behind and he throws it down to run the
// lighter, and you pick it up off the cobbles. Either way the errand goes on.
async function cutpurse(w, onSnatch) {
  const pl = G.player;
  // (he comes round the corner off the quay, out of sight until then, and up the lane towards you at an idle stroll,
  //  like anyone going about his business; only as he passes close does he take it)
  const t = spawn(CUTPURSE, 7, -41.4, -Math.PI / 2);
  t.walk([[0.9, -40.6], [0.9, -34]], 1.35);
  let S = 0, near = false;
  const stroll = onFrame(dt => {
    S += dt;
    if (!t.path.length || (S % 0.5) < dt) { if (S > 2.5) t.walk([[pl.pos.x + 0.7, pl.pos.z - 0.4]], 1.45); }
    if (Math.hypot(pl.pos.x - t.pos.x, pl.pos.z - t.pos.z) < 1.5) near = true;
  });
  await until(() => near || S > 45);
  stroll();
  // (never met — you went down another way: he goes on, and the ledger with you)
  if (!near) { t.walk([[0.9, -41], [-30, -41.4]], 1.4); setTimeout(() => t.remove(), 25000); return false; }
  onSnatch && onSnatch();
  t.faceTo(pl.pos.x, pl.pos.z);
  FOLEY.strike("ledgerUp", null, 0.32); UI.carry(null); AUDIO.whoosh && AUDIO.whoosh(0.3, false);
  bark("A cutpurse", "Obliged to you!", 1.6);
  // (down to the quay, along it west, and up the far street towards the walls)
  const route = [[0.6, -32], [0.4, -41.5], [-18, -41.6], [-34.6, -41.4], [-35, -24], [-35, -6], [-35, 12], [-35, 28]];
  let speed = 4.5; const run = t.walk(route, speed);
  await wait(0.5);
  bark(YOU(), "Hey — that's Father's ledger! Stop! Thief!", 2.4);
  UI.objective("After him! Get Father's ledger back (Shift to run)");
  mark(t);
  let caught = false, dropped = false, behind = 0, T = 0, gone = false;
  run.then(() => { gone = true; });
  const tick = onFrame(dt => {
    T += dt;
    // (he tires, as you do)
    if (T > 9 && speed > 3.7) { speed = 3.7; t.walkSpeed = speed; }
    const d = Math.hypot(pl.pos.x - t.pos.x, pl.pos.z - t.pos.z);
    if (d < 1.7 && T > 1) caught = true;
    behind = d > 34 ? behind + dt : 0;
    if (behind > 4 || gone) dropped = true;
  });
  await until(() => caught || dropped);
  tick();
  if (caught) {
    // (a hand on his collar, and he twists out of his coat's grip and drops it rather than be held)
    G.lockMove = true; t.place(t.pos.x, t.pos.z); lookAt(t, 1.6); t.faceTo(pl.pos.x, pl.pos.z);
    t.person.flinch && t.person.flinch(); AUDIO.voice && AUDIO.voice("grunt", { at: t.pos });
    await wait(0.4);
    FOLEY.strike("ledgerUp", null, 0.32); UI.carry("Father's ledger");
    bark("A cutpurse", "All right! All right — take it, it's only paper!", 2.2);
    await wait(0.6);
    G.lockMove = false; look(null);
    const away = t.walk([[t.pos.x - 6, t.pos.z - 2], [t.pos.x - 30, t.pos.z - 2]], 4.6); void away;
    setTimeout(() => t.remove(), 9000);
    bark(YOU(), "...Only paper. Two hundred and twelve sacks of it.", 2.8);
  } else {
    // (he's away: but the ledger's in the road where he threw it down, to run the faster)
    const at = { x: t.pos.x, z: t.pos.z };
    t.walk([[at.x - 25, at.z], [at.x - 60, at.z]], 5.2); setTimeout(() => t.remove(), 12000);
    bark(YOU(), "He threw it down! ...Too heavy to run with, Father's ledger.", 2.8);
    const book = makeScroll(); book.position.set(at.x, G.world.heightAt ? G.world.heightAt(at.x, at.z) + 0.05 : 0.05, at.z); book.rotation.set(Math.PI / 2, 0, 0.6); w.root.add(book);
    UI.objective("Pick up Father's ledger");
    mark({ x: at.x, z: at.z, y: 0.4, keep: true });
    let got = false;
    const it = w.addInteract({ x: at.x, y: 0.5, z: at.z, reach: 2.2, label: "Pick up the ledger", use: () => { got = true; } });
    await until(() => got);
    w.removeInteract(it); w.root.remove(book); FOLEY.strike("ledgerUp", null, 0.32); UI.carry("Father's ledger");
  }
  return true;
}

async function ch1(w) {
  setAtmo("evening"); w.setChapter(1); G.bugs.setKind("moths");
  AUDIO.music("home"); AUDIO.water(true);
  const pl = G.player;
  pl.place(15.9, -10.8, Math.PI);   // the bedroom doorway, facing the hall
  const father = spawn(FATHER, 11, -14.35, 0); father.person.setPose("hold");
  const sib = spawn(LOOKS[G.who === "brother" ? "sister" : "brother"], 9.7, -6.9, -Math.PI / 2); sib.person.setPose("hold");
  const jakob = spawn(JAKOB, SPOTS.jakob[0], SPOTS.jakob[1], -Math.PI / 2);
  jakob.person.setPose("armsCrossed");
  const albers = spawn(ALBERS, 9.5, 1.3, Math.PI);
  albers.person.setPose("hold");
  ROUTES.forEach((r, i) => wanderer(r, 100 + i * 7, 1.1 + (i % 3) * 0.15));
  w.setDoor(false, true);

  UI.fadeNow(1);
  await wait(0.2);
  const title = card("Hamburg, 1683", "I. The House by the Harbour", 3.4);
  await wait(1.5);
  fade(0, 2.5);
  await title;
  UI.objective("Speak to Father in the counting room");
  mark(father);
  tutor("walk", `Father's asking for you. The counting room — go on, he's been pacing.`, [[["W", "A", "S", "D"], "walk"], ["Mouse", "look"], ["M", "lock the mouse"]]);
  onFrame((() => { let t = 0; return dt => { t += dt; if (t > 9 && t < 9.1) tutor("talk", "He won't bite. Walk up to him and say something.", [["F", "talk, take, open"]]); }; })());

  let talked = false;
  const fIt = w.addInteract({ x: father.pos.x, y: 1.5, z: father.pos.z + 0.4, reach: 2.6, label: "Talk to Father", use: () => { talked = true; } });
  sib.lookAtPlayer(true);
  await until(() => talked);
  w.removeInteract(fIt);
  G.lockMove = true; lookAt(father); father.facePlayer(); father.person.setPose("idle"); father.lookAtPlayer(true);
  mark(null); UI.objective(null);
  await say("Father", "There you are. Come, look at this — the Baltic grain came in whole. Every sack dry, every seal unbroken. Your grandfather would have wept.");
  await say("Father", `Take the ledger down to Jakob at the warehouse. He wants the tally signed before the Lübeck master sails on the tide.`);
  await say(YOU(), "Now? Supper's nearly on.");
  await say("Father", `Then walk quickly. Straight there, straight back. And don't let Jakob start on the weather, or you'll be home by Michaelmas.`);
  FOLEY.strike("ledgerUp", null, 0.32);
  UI.carry("Father's ledger");
  G.lockMove = false; look(null); father.stopFacing(); father.faceTo(11, -10); father.person.setPose("hold");
  UI.objective("Take the ledger to Jakob at the harbour warehouse");
  mark(jakob);
  // while you are still indoors the marker shows the way out
  const doorMark = onFrame(() => { if (w.inHome()) mark({ x: 13, z: -3.1, y: 1.6, hideWithin: 1 }); else if (!G.marker || (!G.marker.actor && !G.marker.keep)) mark(jakob); });
  tutor("door", "The front door sticks — F, and put your shoulder in it. Out in the street you can run. Not in here.", [["F", "open the door"], ["Shift", "run"], [["Q", "E"], "lean"]]);
  let outside = false;
  onFrame(() => { if (!outside && !w.inHome()) { outside = true; tutor("pack", "", [["T", "inventory — the ledger's in there"]], 7); } });

  w.addTrigger({ x0: 9, x1: 17, z0: -5.5, z1: -3.3, fn: () => bark(P.sib, `Don't let him keep you. And bring back the good news before Father eats it all.`) });
  w.addTrigger({ x: 10, z: 1, r: 4, fn: () => { albers.facePlayer(); albers.lookAtPlayer(true); bark("Frau Albers", `Evening! Tell your father to save me two of the good rye tomorrow — the dark one, mind, not the white.`); } });
  w.addTrigger({ x: 0, z: -30, r: 6, fn: () => bark("A dock hand", "Mind yourself — rope! ...Ah, it's the merchant's. Evening.") });

  let delivered = false, haveLedger = true, snatched = false;
  void doorMark;
  // (on the way down the lane to the quay, a cutpurse takes it off you: after him)
  w.addTrigger({ x: 0, z: -8, r: 6, fn: () => { if (snatched) return; snatched = true; cutpurse(w, () => { haveLedger = false; }).then(took => { if (!took) return; haveLedger = true; mark(jakob); UI.objective("Take the ledger to Jakob at the harbour warehouse"); }); } });
  const jIt = w.addInteract({ x: jakob.pos.x, y: 1.5, z: jakob.pos.z, reach: 2.6, label: "Give Jakob the ledger", can: () => haveLedger, use: () => { delivered = true; } });
  await until(() => delivered);
  doorMark();
  w.removeInteract(jIt);
  G.lockMove = true; lookAt(jakob); jakob.facePlayer(); jakob.lookAtPlayer(true); jakob.person.setPose("hold");
  mark(null); UI.objective(null);
  await say("Jakob", `Ah — the merchant's ${P.child}! Give it here, give it here. Hm. Hm. Two hundred and twelve, and not a sack short. He's a marvel, your father.`);
  UI.carry(null); FOLEY.strike("ledgerUp", null, 0.32);
  jakob.person.setPose("idle");
  await say("Jakob", "Tell him the Riga ship's been sighted off Cuxhaven. Tomorrow, if the wind holds. We'll need every back on this quay.");
  await say(YOU(), "He'll be pleased.");
  await say("Jakob", "He'll be insufferable. Oh — and this is for you. Your father had it copied from the one on the counting-house wall.");
  jakob.person.setPose("hold");
  await say("Jakob", "Every lane from the harbour to the Alster. A merchant's child ought to know the city — and it'll know you back, the more of it you walk.");
  jakob.person.setPose("idle"); FOLEY.strike("parchment", null, 0.4);
  G.hasMap = true; writeSave({ map: true });
  if (!G.pack.some(i => i.icon === "map")) G.pack.push({ icon: "map", name: "Jakob's map of the city", note: "Copied from the one on the counting-house wall. It fills in as you go." });
  await say("Jakob", "Go on, then — your supper's getting cold, and I can smell the rain coming.");
  G.lockMove = false; look(null); jakob.stopFacing(); jakob.person.setPose("armsCrossed");
  // (no lesson in it: a word on how to open it, and on with the errand)
  UI.keys([["J", "Jakob's map"]], 6);
  UI.objective("Go home for supper");
  mark([13, -2.2]);
  // the evening wears on as you walk back
  let t = 0;
  onFrame(dt => { t = Math.min(1, t + dt / 70); blendAtmo("evening", "dusk", t); });

  // home: the table
  let sat = false;
  const tIt = w.addInteract({ x: SPOTS.seatYou[0], y: 0.9, z: SPOTS.seatYou[1] - 0.4, reach: 2.4, label: "Sit down to supper", can: () => w.inHome(), use: () => { sat = true; } });
  await until(() => w.inHome());
  father.place(12.7, -7.25, 0); father.person.sitting = 1; father.person.setPose("sit");
  sib.place(SPOTS.seatSib[0], SPOTS.seatSib[1] + 0.05, Math.PI); sib.person.sitting = 1; sib.person.setPose("sit");
  mark([12.2, -5.8, 1.1]);
  UI.objective("Sit down to supper");
  await until(() => sat);
  w.removeInteract(tIt);
  mark(null); UI.objective(null);
  G.lockMove = true; pl.seated = true;
  await fade(1, 0.6);
  pl.place(SPOTS.seatYou[0], SPOTS.seatYou[1] - 0.05, 0); pl.pitch = -0.1;
  lookAt(father, 4);
  await fade(0, 0.8);
  await wait(0.6);
  await say(YOU(), "Jakob signed the tally. Not a sack short. And the Riga ship's been sighted — tomorrow, if the wind holds.");
  await say("Father", "Tomorrow! Then we'll be rich men by Friday, and poor again by Sunday, once the Council has had its tithe.");
  lookAt(sib, 3);
  await say(P.sib, "Frau Albers wants two of the dark rye. She says the white is for people with no teeth.");
  lookAt(father, 3);
  await say("Father", "Frau Albers has four teeth, and opinions on all of them.");
  await wait(1.2);
  await say("Father", "Your grandfather came into this city with a handcart. Now half the harbour eats our bread. The city is good to those it loves — remember that. It has loved this house a long time.");
  await say("Father", "Bed, both of you. The Riga ship comes in tomorrow, and I'll need every pair of hands I have.");
  await fade(1, 2.2);
  pl.seated = false; look(null);
  AUDIO.music(null);
  await narrate("That night, the knocking came.", 3.2);
  return startChapter(2);
}

// ===========================================================================
//  II. PAPERS AND TORCHES
// ===========================================================================
async function ch2(w) {
  setAtmo("night"); w.setChapter(2); G.bugs.setKind("moths");
  AUDIO.music("dread");
  const pl = G.player;
  pl.place(16.9, -10.9, Math.PI);
  const sib = spawn(LOOKS[G.who === "brother" ? "sister" : "brother"], 15.6, -9.4, Math.PI);
  const father = spawn(FATHER, 11, -13.2, 0);
  w.setDoor(false, true);
  // outside: the magistrate and four of the watch, two with torches
  const mag = spawn(MAGISTRATE, 13, 0.2, Math.PI);
  const guards = [spawn(GUARD(61), 11.8, 1.2, Math.PI), spawn(GUARD(62), 14.2, 1.2, Math.PI), spawn(GUARD(63), 10.6, 2.4, Math.PI), spawn(GUARD(64), 15.4, 2.4, Math.PI)];
  guards.forEach((g, i) => {
    if (i >= 2) { const t = g.hold(makeTorch(false)); g.person.setPose("torch"); const L = w.pool[3 + (i - 2)]; L.intensity = 7; L.distance = 16; L.color.set(0xff8a3a); t.userData.flameObj.add(L); t.userData.flameObj.userData.flame.light = L; t.userData.flameObj.userData.flame.base = 7; w.flames.push(t.userData.flameObj); }
    else g.hold(makeHalberd());
  });
  const scroll = mag.hold(makeScroll(true));

  const knockLoop = (() => { let t = 1.4; return onFrame(dt => { t -= dt; if (t <= 0) { t = 4.5; AUDIO.knock(3, 1); } }); })();
  await wait(0.3);
  const c = card("That night", "II. Papers and Torches", 3.2);
  await wait(1.2); fade(0, 2.2); await c;
  G.lockMove = true; lookAt(sib, 3); sib.facePlayer(); sib.lookAtPlayer(true);
  await say(P.sib, "Wake up. Wake up — there are men at the door. Lots of them. With torches.");
  await say(P.sib, "Father's gone down. Come on.");
  G.lockMove = false; look(null);
  // down into the hall and off to the side by the wall — out of your way, and not between you and the door
  sib.walk([[15.6, -8.7], [16.9, -7.4]], 1.6);
  father.walk([[11.1, -8.6], [11.0, -7.6], [10.9, -4.8], [12.4, -4.3], [13, -4.2]], 1.3);
  UI.objective("Go down to the hall");
  mark([13, -6, 1.4]);
  await until(() => pl.pos.z > -8.6);
  knockLoop();
  mark(null); UI.objective(null);
  G.lockMove = true;
  lookAt(father, 3);
  await Promise.race([until(() => !father.path.length), wait(10)]);
  if (father.path.length) { father.path = []; father.place(13, -4.2); }
  await wait(0.5);
  w.setDoor(true);
  await wait(0.8);
  lookAt(mag, 2.5);
  mag.walk([[13, -2.6], [13.3, -3.9]], 1.1);
  guards[0].walk([[12.6, -2.4], [12.3, -3.7]], 1.1);
  guards[1].walk([[13.4, -2.4], [14.3, -3.8]], 1.1);
  father.walk([[12.4, -4.9]], 1);
  await wait(2.6);
  father.faceTo(13.3, -3.9); mag.faceTo(12.4, -4.9);
  mag.person.setPose("writ");
  await say("The magistrate", "By order of the Honourable Council of the Free and Hanseatic City of Hamburg —");
  await say("The magistrate", "— the grain merchant of this house is taken into the custody of the city, accused of malicious affairs against its peace and its commerce.");
  await say("Father", "Malicious affairs. What affairs? Name one. Show me one false line in my books and I will walk to the cells myself.");
  await say(null, "The magistrate would not meet our eyes.");
  await say("The magistrate", "It is not for me to show you anything, merchant. It is for me to read.");
  mag.person.setPose("idle");
  await say("Watchman", "Come along, now. Don't make it hard in front of the children.");
  guards[0].walk([[11.9, -4.5]], 1); guards[1].walk([[13.3, -4.6]], 1);
  lookAt(father, 2.5);
  father.facePlayer(); father.lookAtPlayer(true);
  await say("Father", `Stay by the hearth, both of you. Do nothing foolish. I will be home by the Sabbath.`);
  // he crosses the room to you, round the table, before they can stop him
  const side = pl.pos.x < 12.7 ? 10.9 : 14.6;
  // (the last step is on his side of you, not round the far side)
  const near = Math.sign(side - pl.pos.x) || 1;
  const toYou = pl.pos.z > -5.6 ? [[pl.pos.x + 0.7, pl.pos.z]] : [[side, -4.9], [side, clamp(pl.pos.z, -8.6, -4.9)], [pl.pos.x + near * 0.75, pl.pos.z]];
  await arrive(father, toYou, 1.3, 7);
  father.facePlayer();
  await say(null, "He crossed the room and took us both by the shoulders, and put his mouth by my ear.");
  await say("Father", `If I am not — the marsh gate. The small door in the wall beside it. Take your ${P.sibLower} and go, and do not come looking for me.`);
  await say("Watchman", "That's enough. Hands.");
  father.person.setPose("bound");
  const out = [[13, -4.2], [13, -1.0], [13, 3.5], [0, 3.5], [-12, 1]];
  await arrive(father, [...toYou.slice(0, -1).reverse(), [12.4, -4.6]], 1.1, 7, true);
  mag.walk(out.slice(1), 1.1);
  father.walk(out, 1.1);
  guards[0].walk(out, 1.1); guards[1].walk(out, 1.1);
  guards[2].walk(out.slice(2), 1.1); guards[3].walk(out.slice(2), 1.1);
  lookAt(father, 1.8);
  await wait(4);
  w.setDoor(false);
  look(null);
  await wait(1.2);
  [father, mag, ...guards].forEach(a => a.remove());
  w.pool[3].intensity = 0; w.pool[4].intensity = 0;
  // to the clear end of the table, beside you, not through it
  sib.walk([[15.2, -6.4]], 1.2);
  await wait(1.4);
  lookAt(sib, 2.5); sib.facePlayer();
  await say(P.sib, "They'll come for us too. Won't they.");
  await say(YOU(), "He said the Sabbath.");
  await say(P.sib, "He said it for us.");
  await wait(0.8);
  await say(P.sib, "In the morning they'll take him to the square. Everyone will be there. We go. We see. And then we decide.");
  G.lockMove = false; look(null);
  // ---- the papers: one of the watch comes back to search the house for them, and you burn them first ----
  await searchedHouse(w, sib);
  await fade(1, 2.4);
  AUDIO.music(null);
  await narrate("No one in the house slept. At first light, the bell of St. Nikolai began to toll.", 4);
  return startChapter(3);
}

// PAPERS AND TORCHES: Father taken, one of the watch comes back with a lantern to search the house for his letters —
// the ones from Lübeck, in his desk, that the Council would read however it liked. Take them from the counting room
// and burn them in the hearth, and don't be seen doing it: crouch (C), keep the table and the doorways between you,
// and go when his lantern turns away. Seen, you try again from where you stood when he came in.
const HOUSE_TIPS = ["Crouch with C: his lamp reaches half as far for someone low.", "He goes right round the house. Go the other way round, behind him — through the bedroom and the back rooms.", "The crates and sacks in the storeroom hide someone crouched behind them.", "The doorways hide you. Lean round them with Q and E before you step through.", "Watch the eye at the top of the screen — when it opens, get down and out of his light.", "Walk. A run is heard in a quiet house."];
async function searchedHouse(w, sib) {
  const pl = G.player, desk = SPOTS.ledger, hearth = SPOTS.hearth;
  const start = { x: pl.pos.x, z: pl.pos.z, yaw: pl.yaw };
  AUDIO.knock(2, 1);
  await wait(0.8);
  w.setDoor(true);
  G.lockMove = true;
  const g0 = spawn(GUARD(66), 13, -1.0, Math.PI);
  lookAt(g0, 2);
  await wait(0.6);
  await say("Watchman", "Magistrate wants the merchant's letters. I'll find them myself — you two keep to that bench.");
  g0.remove();
  lookAt(sib, 2.5); sib.facePlayer();
  await say(P.sib, "(low) The letters from Lübeck. In Father's desk. If he reads them the way the Council will, they'll hang him with his own hand.");
  await say(P.sib, "Get them before he does. Burn them. Keep low — he can't see what the lamp doesn't reach.");
  G.lockMove = false; look(null);
  let tries = 0;
  for (;;) {
    tries++;
    // (his search goes right round the house: the hall, into the counting room, through to the storeroom and the
    //  kitchen at the back, out through the bedroom, and round again — so there's always a way round behind him)
    const g = new Watchman(w, 66, [[13, -4.6], [12.7, -7.0], [11.1, -8.6], [10.6, -11.6], [9.1, -14.4], [10.6, -16.4], [12.6, -19.6], [14.6, -18.6], [15.9, -16.6], [15.9, -14.2], [15.6, -10.2], [15.6, -8.4], [14.6, -5.6]],
      { wait: 1.6, speed: 0.75, range: 7, crouchDiv: 2.6, sweep: 0.9, light: w.pool[3], lines: ["Who's that?", "Hm? ...You, by the desk?", "What's that in your hand?"] });
    g.a.place(13, -1.2, Math.PI); g.a.walk([[13, -4.6]], 0.9);
    let have = false, burned = false;
    UI.objective(tries === 1 ? "Take Father's letters from his desk, unseen" : "Take Father's letters from his desk — keep out of his lamp");
    mark([desk[0], desk[1], 1.0]);
    const take = w.addInteract({ x: desk[0], y: 1.0, z: desk[1], reach: 1.8, label: "Take the letters", can: () => !have, use: () => { have = true; FOLEY.strike("parchment", null, 0.4); UI.carry("Father's letters"); UI.objective("Burn the letters in the hearth"); mark([hearth[0], hearth[1], 0.6]); } });
    const burn = w.addInteract({ x: hearth[0], y: 0.7, z: hearth[1], reach: 1.9, label: "Burn the letters", can: () => have && !burned, use: () => { burned = true; UI.carry(null); FOLEY.strike("burn", null, 0.7); } });
    let hb = 0;
    // (sat on the bench where he told you to keep, empty-handed, you're no matter to him)
    const watch = onFrame(dt => { if (!have && Math.hypot(pl.pos.x - start.x, pl.pos.z - start.z) < 1.6) g.sus = 0; UI.eye(Math.min(1, g.sus)); hb -= dt; if (g.sus > 0.25 && hb <= 0) { hb = 1.1 - g.sus * 0.6; AUDIO.heartbeat(0.2 + g.sus * 0.4); } });
    const res = await Promise.race([until(() => g.sus >= 1).then(() => "seen"), until(() => burned).then(() => "done")]);
    watch(); UI.eye(0); w.removeInteract(take); w.removeInteract(burn); mark(null);
    if (res === "done") {
      // (the fire takes them; he finds an empty desk, and goes)
      await wait(1.2);
      g.a.walk([[12.7, -7.0]], 0.9);
      bark("Watchman", "...Nothing. Ledgers, and grain, and more ledgers. A merchant with nothing to hide, or a clever one.", 3.5);
      await wait(3.6);
      g.a.walk([[13, -4.6], [13, -1.0], [13, 3.5]], 1.1);
      await wait(3);
      g.a.remove(); w.setDoor(false); w.pool[3].intensity = 0;
      UI.objective(null);
      lookAt(sib, 2); sib.facePlayer();
      await say(P.sib, "Gone? ...Good. Whatever was in them, it's ash now. Let them try to read ash.");
      look(null);
      return;
    }
    // seen: he takes them off you (or finds you at it), and you're put back on the bench — and try again
    G.lockMove = true; lookAt(g.a, 2.5); AUDIO.shout && AUDIO.shout();
    await wait(0.6);
    g.a.remove(); w.pool[3].intensity = 0; UI.carry(null);
    { const fill = t => t.replace("{sib}", P.sibLower).replace("{Sib}", P.sib), [q, by] = QUOTES[(tries - 1) % QUOTES.length], gg = GEN;
      await UI.caught("Seen", "The lamp swings round — onto you, and onto Father's letters in your hand.", `“${fill(q)}”`, "— " + fill(by), HOUSE_TIPS[(tries - 1) % HOUSE_TIPS.length]);
      if (gg !== GEN) throw ABORT; }
    pl.place(start.x, start.z, start.yaw); pl.crouched = false;
    G.lockMove = false; look(null);
    await fade(0, 1);          // (the caught screen leaves it dark)
  }
}

// ===========================================================================
//  III. THE SQUARE AT DAWN
// ===========================================================================
async function ch3(w, opts) {
  setAtmo("dawn"); w.setChapter(3); G.bugs.setKind("flies");
  AUDIO.music("grief");
  const pl = G.player;
  const sib = spawn(LOOKS[G.who === "brother" ? "sister" : "brother"], 12, -1.2, Math.PI / 2);
  // the crowd round the scaffold
  const crowd = [];
  const r = (i, k) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
  for (let i = 0; i < 34; i++) {
    const a = -Math.PI * 0.95 + r(i, 1) * Math.PI * 0.9, d = 5.2 + r(i, 2) * 7.5;
    const x = Math.cos(a) * d * 1.1, z = 45 + Math.sin(a) * d;
    if (z < 34.5 || Math.abs(x) > 14 || w.col.solidAt(x, 0.5, z, 0.4)) continue;   // not in the well, nor a stall
    const o = i % 3 === 0 ? { model: "townswoman", skirt: true, apron: 0xe8e0d0, hat: i % 2 ? "bonnet" : null, seed: 300 + i } : { model: "townsman", hat: ["tricorn", "cap", null, "hat"][i % 4], seed: 300 + i };
    const c = spawn(o, x, z); c.faceTo(0, 45); if (i % 5 === 0) c.person.setPose("armsCrossed");
    crowd.push(c);
  }
  // people still on their way
  for (const [x, z, s] of [[-4, -12, 401], [2, -3, 402], [-1, 12, 403], [1.5, 20, 404], [-20, 1, 405]]) {
    const c = spawn(s % 3 === 0 ? { model: "townswoman", seed: s, skirt: true, hat: s % 2 ? "bonnet" : null } : { model: "townsman", seed: s, hat: s % 2 ? "tricorn" : null }, x, z);
    c.walk([[0, x < -10 ? 0 : z], [x * 0.3, 33 + (s % 3)]], 1.25).then(() => c.faceTo(0, 45));
    crowd.push(c);
  }
  const albers = spawn(ALBERS, 6, 1.5, -Math.PI / 2);
  const onScaffold = [];
  let father, mag;
  if (!opts.chase) {
    father = spawn(FATHER, 1.2, 43.2, 0); father.yOff = 1.92; father.person.setPose("bound");
    mag = spawn(MAGISTRATE, -1.6, 44.6, 0); mag.yOff = 1.92; const sc = mag.hold(makeScroll(true));
    const hood = spawn({ model: "townsman", name: "", coat: 0x1a1414, legs: 0x1a1414, vest: 0x1a1414, hat: "cap", hatColor: 0x121010, seed: 71 }, 1.8, 46.5, 0); hood.yOff = 1.92;
    const g1 = spawn(GUARD(72), -2.4, 42.6, 0); g1.yOff = 1.92; g1.hold(makeHalberd());
    const g2 = spawn(GUARD(73), 2.6, 42.3, 0); g2.yOff = 1.92; g2.hold(makeHalberd());
    onScaffold.push(father, mag, hood, g1, g2);
    onScaffold.forEach(a => { a.faceTo(0, 30); a.yaw = a.targetYaw; a.sync(); });
  }
  const bell = onFrame((() => { let t = 0; return dt => { t -= dt; if (t <= 0) { t = 5.5; AUDIO.bell(0.9); } }; })());

  if (!opts.chase) {
    pl.place(13, -1.4, Math.PI / 2);
    await wait(0.3);
    const c = card("The next morning", "III. The Square at Dawn", 3.2);
    await wait(1.2); fade(0, 2.4); await c;
    sib.followPlayer(2.0);
    UI.objective("Go to the square");
    mark(SPOTS.crowdBack);
    w.addTrigger({ x: 6, z: 1.5, r: 4, fn: () => { albers.faceTo(12, 1.5); bark(null, "Frau Albers sees you. She looks down at her shoes, and turns her back."); } });
    w.addTrigger({ x: 0, z: 18, r: 5, fn: () => bark(P.sib, "Stay close to me. Whatever happens.") });
    w.addTrigger({ x0: -15, x1: 15, z0: 22, z1: 29, fn: () => AUDIO.murmur(true, 1) });
    await until(() => pl.pos.z > 30.5 && Math.abs(pl.pos.x) < 15);
    mark(null); UI.objective(null);
    G.lockMove = true;
    sib.stopFollow(); sib.walk([[pl.pos.x + 0.9, pl.pos.z + 0.3]], 1.4);
    look(new THREE.Vector3(0, 3.4, 44.5), 1.6);
    await wait(2.2);
    AUDIO.murmur(false);
    mag.person.setPose("writ");
    AUDIO.drumRoll(3.5, 0.45);
    await wait(3.6);
    await say("The magistrate", "— found guilty of malicious affairs against the city, and his name struck from its rolls, and from its books, and from the mouths of its people. Let it not be spoken again.");
    mag.person.setPose("idle");
    father.lookAtPlayer(true);
    await say(null, "Father looked out over the crowd. I think he was looking for us. I think he found us.");
    lookAt(sib, 3.2); sib.facePlayer(); sib.lookAtPlayer(true);
    await say(P.sib, "Don't look. Look at me. Look at me.");
    AUDIO.drumRoll(2.4, 0.6);
    await wait(1.6);
    await fade(1, 1.2);
    bell();
    await wait(0.4);
    AUDIO.bell(1.2, 0.94);
    await wait(2.5);
    await narrate("They took Father to the square at dawn. The crowd that had bought our bread watched in silence.", 5.5);
    onScaffold.forEach(a => a.remove());
    // the crowd breaks up
    crowd.forEach((c, i) => { if (i % 2) c.walk([[c.pos.x * 1.8 + (i % 3 - 1) * 5, 52 - (i % 5)]], 0.9); else c.person.setPose("grieve"); });
    look(new THREE.Vector3(0, 2, 44), 2);
    await fade(0, 1.6);
    AUDIO.murmur(true, 0.6);
    await wait(1.4);
    look(null);
    await fade(1, 1.4);
  }
  // ---- that night: the two of you, in the empty square, and the watch come back for you ----
  G.lockMove = true;
  crowd.forEach(c => c.remove());
  setAtmo("night"); w.streetsAtNight(); G.bugs.setKind("moths");
  AUDIO.murmur(false);
  pl.place(-2.5, 32.5, Math.PI * 0.62);
  sib.place(-1.4, 32.2, Math.PI);
  if (!opts.chase) {
    const c = card("That night", "", 2.6);
    await wait(1); fade(0, 1.8); await c;
    lookAt(sib, 3); sib.facePlayer();
    await say(P.sib, "The whole city's asleep. If we're going, it has to be now — before the bells.");
    look(null);
  } else fade(0, 1);
  // ---- the chase ----
  const cg1 = spawn(GUARD(81), -1.2, 39.4, Math.PI), cg2 = spawn(GUARD(82), 1.6, 39.8, Math.PI);
  cg1.hold(makeHalberd()); cg2.hold(makeLantern());
  // and one round the corner at the far end of the street, who will run to cut you off from the alley — a race
  const cg3 = spawn(GUARD(83), -35, 40.5, Math.PI / 2); cg3.hold(makeLantern());
  // and one who hears the bell up the north street, and comes down into the square after you
  const cg4 = spawn(GUARD(84), 0.5, 63, Math.PI); cg4.hold(makeLantern());
  look(cg1, 3);
  cg1.person.setPose("point");
  AUDIO.shout();
  await say("Watchman", "Those two — there! The merchant's brats! Take them!");
  cg1.person.setPose("idle");
  lookAt(sib, 5);
  await say(P.sib, "Run!");
  look(null);
  G.lockMove = false;
  AUDIO.music("flight"); AUDIO.murmur(false);
  AUDIO.shout();
  bell();
  UI.objective("Run — into the narrow alley west of the square, and all the way up it");
  mark(SPOTS.alley);
  const ranBefore = tipSeen("sprint");
  tutor("sprint", "Run! Shift — and mind your breath, it won't last. Round the watchman, not past him!", [["Shift", "run — watch your breath"]], 5);
  if (ranBefore) UI.hint("Hold Shift to run — but your breath won't last. Dodge the watchman in the street.", 4);
  sib.followPlayer(1.6);
  G.sprintSpeed = 6.2;
  G.stamina = 1;                 // running costs breath now
  G.staminaMul = 0.72;           // (fear keeps you going: breath lasts a little longer in the chase)
  G.tension = 1;                 // (and you can hear yourself breathing)
  // they come on, around what is in their way, faster the longer it goes
  const chasers = [cg1, cg2, cg3, cg4];
  G.chasers = chasers;           // (for the chase bot in tools/)
  // the mouth of the alley, and where it comes out at the far end
  const MOUTH = [-24.8, 43.2], END_Z = 52.5;
  const inAlley = () => pl.pos.x < -23 && pl.pos.x > -26.4 && pl.pos.z > 42.6;
  let caught = false, grace = 0.6, elapsed = 0, cutOff = false, north = false, entered = false;
  const chase = onFrame(dt => {
    grace -= dt; elapsed += dt;
    if (!entered && inAlley()) { entered = true; mark([-24.8, END_Z + 1]); UI.objective("Up the alley — don't stop"); }
    for (const g of chasers) {
      if (grace > 0) continue;
      const dx = pl.pos.x - g.pos.x, dz = pl.pos.z - g.pos.z, d = Math.hypot(dx, dz);
      let spd = Math.min(6.0, 5.1 + elapsed * 0.11);
      let tx = dx, tz = dz;
      if (g === cg3) {
        // he waits in the street until you come, then lunges for where you are going
        // he hears you coming, and runs for the alley to cut you off; you have to get there first
        if (!cutOff && pl.pos.x > -9) { g.targetYaw = Math.atan2(dx, dz); continue; }
        if (!cutOff) { cutOff = true; g.react = 0.25; AUDIO.shout(); bark("Watchman", "Stop! Stop there!", 1.6); }
        if ((g.react -= dt) > 0) continue;
        // (a race you can win running flat out: he gets near the mouth, not into it ahead of you every time)
        spd = 4.9;
      }
      if (g === cg4) {
        if (elapsed < 2.2) continue;
        if (!north) { north = true; AUDIO.shout(); bark("Watchman", "Down here! Cut them off!", 1.8); }
        spd = Math.min(5.9, 5.4 + elapsed * 0.05);
      }
      const l = Math.hypot(tx, tz) || 1;
      g.pos.x += tx / l * spd * dt; g.pos.z += tz / l * spd * dt;
      w.col.resolve(g.pos, 0.35, 0.3, 1.6);
      // (nobody plants himself in the mouth of the alley before you reach it: the way in is always open, if you go round them)
      if (!entered) {
        const mx = g.pos.x - MOUTH[0], mz = g.pos.z - MOUTH[1], md = Math.hypot(mx, mz);
        if (md < 3.2) { g.pos.x = MOUTH[0] + mx / (md || 1) * 3.2; g.pos.z = MOUTH[1] + mz / (md || 1) * 3.2; }
      }
      g.targetYaw = Math.atan2(dx, dz); g.forcedSpeed = spd;
      if (d < 1.3) caught = true;
    }
  });
  const ok = await Promise.race([
    until(() => entered && pl.pos.z > END_Z).then(() => true),
    until(() => caught).then(() => false),
  ]);
  chase();
  G.staminaMul = undefined; G.tension = 0;
  if (!ok) {
    G.lockMove = true;
    AUDIO.shout();
    await caughtScreen(TIPS_CHASE);
    return startChapter(3, { chase: true });
  }
  mark(null);
  G.sprintSpeed = undefined;
  await fade(1, 0.7);
  return startChapter(4, { fromChase: true });
}

// ===========================================================================
//  IV. THE MARSH GATE
// ===========================================================================
class Watchman {
  constructor(w, seed, route, opts = {}) {
    this.w = w;
    this.a = spawn(opts.look || GUARD(seed), route[0][0], route[0][1], opts.yaw ?? 0);
    this.a.heavy = opts.heavy ?? true;       // the watch walks in boots, and you hear it coming
    this.lines = opts.lines || ["Who's there?", "Hm? ...Show yourself.", "Is somebody there?"];
    this.who = opts.look ? opts.look.name : "Watchman";
    this.range = opts.range || 15;
    this.crouchDiv = opts.crouchDiv || 2.2;   // how much nearer you must be to be seen, crouched
    this.post = !!opts.post;        // (keeps his place: turns to look, but does not leave it)
    this.once = !!opts.once; this.onArrive = opts.onArrive; this.done = false;
    this.route = route; this.i = 0; this.waitT = opts.wait ?? 2; this.pause = 0;
    this.speed = opts.speed ?? 1.05;
    this.sweep = opts.sweep || 0; this.baseYaw = opts.yaw ?? 0; this.t = Math.random() * 10;
    this.sus = 0; this.said = false;
    this.glance = opts.glance || null;
    const lan = makeLantern(false);
    this.a.hold(lan); this.a.person.setPose("lantern");
    if (opts.light) { const L = opts.light; L.intensity = 4; L.distance = 11; L.color.set(0xffc27a); L.position.set(0, -0.1, 0); lan.add(L); }
    this.a.onUpdate = dt => this.think(dt);
    if (route.length === 1) { this.a.yaw = this.a.targetYaw = this.baseYaw; }
  }
  think(dt) {
    const a = this.a, pl = G.player;
    this.t += dt;
    // where they are going
    if (this.sus > 0.35) {
      // onto you: turn to you and come to where you were seen (and, losing you, go on and look there)
      a.targetYaw = Math.atan2(pl.pos.x - a.pos.x, pl.pos.z - a.pos.z);
      const at = this.seenAt;
      this.chaseT = (this.chaseT || 0) - dt;
      if (at && this.chaseT <= 0 && !this.post) {
        this.chaseT = 0.6;
        if (Math.hypot(at.x - a.pos.x, at.z - a.pos.z) > 1.5) a.walk([[at.x, at.z]], 1.25); else a.path = [];
        this.inv = { phase: "go", x: at.x, z: at.z };
      }
    } else if (this.inv) {
      // a noise: go and see, look about, and go back to the beat
      const v = this.inv;
      v.gone = (v.gone || 0) + dt;
      // (and if the way there is blocked, he looks from where he got to)
      if (v.phase === "go" && (!a.path.length || Math.hypot(a.pos.x - v.x, a.pos.z - v.z) < 1.2 || v.gone > 7)) { a.path = []; v.phase = "look"; v.t = 4; v.yaw = a.yaw; }
      else if (v.phase === "look") {
        v.t -= dt; a.targetYaw = v.yaw + Math.sin(this.t * 1.3) * 1.3;
        if (v.t <= 0) { v.phase = "back"; a.walk([this.route[this.i]], this.speed); if (Math.random() < 0.6) bark(this.who, ["Rats.", "...Nothing.", "Cats, most like.", "Hm."][Math.floor(Math.random() * 4)], 1.8); }
      } else if (v.phase === "back" && (!a.path.length || v.gone > 20)) { if (a.path.length) { a.path = []; a.place(this.route[this.i][0], this.route[this.i][1], a.yaw); } this.inv = null; this.pause = this.waitT; if (this.route.length === 1) a.targetYaw = this.baseYaw; }
    } else if (this.route.length > 1 && !this.done) {
      if (!a.path.length) {
        if (this.arrivedAt !== this.i) { this.arrivedAt = this.i; this.onArrive && this.onArrive(this.i); }
        if (this.once && this.i === this.route.length - 1) this.done = true;
        else if (this.pause > 0) { this.pause -= dt; if (this.sweep) a.targetYaw = this.baseYaw + Math.sin(this.t * 0.8) * this.sweep; }
        else { this.i = (this.i + 1) % this.route.length; a.walk([this.route[this.i]], this.speed); this.pause = this.waitT; }
      }
    } else if (this.glance && (this.t % (this.glance.every + this.glance.for)) > this.glance.every) {
      // turned away to look at something behind him (the gate): he sees nothing in front
      a.targetYaw = this.glance.yaw;
      if (!this.glanced) { this.glanced = true; if (Math.hypot(pl.pos.x - a.pos.x, pl.pos.z - a.pos.z) < 16) bark(this.who, ["...Is that bar holding?", "*yawns*", "Cold enough to freeze the Alster."][Math.floor(this.t) % 3], 1.8); }
    } else if (this.sweep) {
      this.glanced = false;
      a.targetYaw = this.baseYaw + Math.sin(this.t * 0.45) * this.sweep;
    }
    // nobody is spotted in the middle of a conversation
    if (G.lockMove) { this.sus = 0; return; }
    // what they see
    const head = new THREE.Vector3(a.pos.x, 1.65, a.pos.z);
    const ep = pl.eyePos(); const tgt = new THREE.Vector3(ep.x, ep.y - 0.15, ep.z);
    const dx = tgt.x - head.x, dz = tgt.z - head.z, d = Math.hypot(dx, dz);
    const range = pl.crouched ? this.range / this.crouchDiv : this.range;
    const ang = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - a.yaw), Math.cos(Math.atan2(dx, dz) - a.yaw)));
    let seen = d < range && ang < 1.0 && this.w.col.lineOfSight(head, tgt);
    // heard: a run gives you away whichever way they face, and so does walking right up behind them
    if (!seen && d < 6 && pl.speed > 4 && !pl.crouched) seen = true;
    if (!seen && d < 2.2 && pl.speed > 0.5 && !pl.crouched) seen = true;
    if (d < 1) seen = true;
    if (seen) {
      this.sus += dt * (0.3 + 0.9 * (1 - Math.min(1, d / range))) * (pl.crouched ? 0.5 : 1) * (G.sneakEase || 1);
      this.seenAt = { x: pl.pos.x, z: pl.pos.z };
      // a glimpse of something: not sure what, so go over and look
      if (this.sus > 0.15 && this.sus <= 0.35 && !this.inv && !this.post) {
        this.inv = { phase: "go", x: pl.pos.x, z: pl.pos.z };
        a.walk([[pl.pos.x, pl.pos.z]], 1.15);
        bark(this.who, ["Hm? What's that?", "Something moved.", "...Who's over there?"][Math.floor(Math.random() * 3)], 1.8);
      }
    }
    else this.sus = Math.max(0, this.sus - dt * 0.5);
    if (this.sus > 0.35 && !this.said) { this.said = true; bark(this.who, this.lines[Math.floor(Math.random() * this.lines.length)], 2.2); }
    if (this.sus < 0.1) this.said = false;
  }
  // a stone lands near enough to hear: he goes to look (unless he is already onto you)
  hear(x, z) {
    const a = this.a;
    if (this.sus > 0.35 || Math.hypot(a.pos.x - x, a.pos.z - z) > 14) return false;
    this.inv = { phase: "go", x, z };
    a.walk([[x, z]], 1.35);
    bark(this.who, ["What was that?", "Who's there? ...Hm.", "Something in the lane.", "Hello?"][Math.floor(Math.random() * 4)], 2);
    return true;
  }
}

// stones in the alley: pick one up (F), click to throw it; a watchman who hears it land goes to see
let alleyStones = [];
function stones(w, spots) {
  const pl = G.player;
  for (const st of alleyStones) { w.root.remove(st.m); if (st.it) w.removeInteract(st.it); }
  alleyStones = [];
  pl.stones = 0; UI.carry(null);
  const stoneMat = mat(0x77736a, { surface: "rock" });
  const show = () => UI.carry(pl.stones ? `${pl.stones} stone${pl.stones > 1 ? "s" : ""} — click to throw` : null);
  spots.forEach(([x, z], i) => {
    const m = new THREE.Mesh(rockGeo(0.09 + (i % 2) * 0.02), stoneMat);
    m.position.set(x, w.heightAt(x, z) + 0.07, z); m.rotation.set(i, i * 2, 0); m.castShadow = true;
    w.root.add(m);
    const st = { m };
    st.it = w.addInteract({ x, y: m.position.y + 0.2, z, reach: 2.0, label: "Pick up a stone", can: () => pl.stones < 3,
      use: () => { w.root.remove(m); w.removeInteract(st.it); st.it = null; pl.stones++; show(); FOLEY.strike("stoneUp", null, 0.32); tutor("stone", "A stone thrown makes a noise where it lands — and a watchman will go and look.", [["F", "pick up a stone"], ["Click", "throw it"]], 6); } });
    alleyStones.push(st);
  });
  const flying = [];
  return {
    // (called every frame by the chapter, with its watchmen)
    tick(dt, guards) {
      if (input.click && pl.stones > 0 && !G.lockMove && !UI.dialogOpen) {
        pl.stones--; show();
        const f = pl.forward(), up = Math.sin(pl.pitch) + 0.28, c = Math.cos(pl.pitch);
        const ep = pl.eyePos();
        const m = new THREE.Mesh(rockGeo(0.1), stoneMat); m.castShadow = true;
        w.root.add(m);
        flying.push({ m, p: new THREE.Vector3(ep.x + f.x * 0.4, ep.y - 0.15, ep.z + f.z * 0.4), v: new THREE.Vector3(f.x * c * 13, up * 13, f.z * c * 13) });
      }
      for (const st of flying.slice()) {
        st.v.y -= 9.8 * dt;
        const nx = st.p.x + st.v.x * dt, nz = st.p.z + st.v.z * dt, ny = st.p.y + st.v.y * dt;
        // (a wall stops it dead and drops it; the ground stops it where it falls)
        const wall = w.col.solidAt(nx, ny, nz, 0.08);
        if (wall) { st.v.x *= -0.2; st.v.z *= -0.2; } else { st.p.x = nx; st.p.z = nz; }
        st.p.y = ny;
        st.m.position.copy(st.p); st.m.rotation.x += dt * 9;
        const gy = w.heightAt(st.p.x, st.p.z) + 0.07;
        if (st.p.y <= gy) {
          st.p.y = gy; st.m.position.copy(st.p);
          flying.splice(flying.indexOf(st), 1);
          AUDIO.step("stone", 1.0, { heavy: true }); setTimeout(() => AUDIO.step("stone", 0.5), 110);
          // whoever is nearest and hears it goes to look; only one — the others hold their posts
          const g = guards.slice().sort((p, q) => Math.hypot(p.a.pos.x - st.p.x, p.a.pos.z - st.p.z) - Math.hypot(q.a.pos.x - st.p.x, q.a.pos.z - st.p.z)).find(g => !g.inv);
          if (g) g.hear(st.p.x, st.p.z);
          // and it can be picked up again
          const s2 = { m: st.m };
          s2.it = w.addInteract({ x: st.p.x, y: st.p.y + 0.2, z: st.p.z, reach: 2.0, label: "Pick up the stone", can: () => pl.stones < 3,
            use: () => { w.root.remove(st.m); w.removeInteract(s2.it); s2.it = null; pl.stones++; show(); FOLEY.strike("stoneUp", null, 0.32); } });
          alleyStones.push(s2);
        }
      }
    },
  };
}

async function ch4(w, opts) {
  setAtmo("nightmist"); w.setChapter(4); w.streetsAtNight(2.4);
  G.tension = 0.6;             // (creeping past the watch: you can hear your own breath)
  AUDIO.music("flight");
  const pl = G.player;
  pl.place(SPOTS.alley[0], SPOTS.alley[1] - 0.2, Math.PI);
  const sib = spawn(LOOKS[G.who === "brother" ? "sister" : "brother"], -24.6, 46.2, 0);
  const setup = () => {
    const guards = [
      // his beat runs from just past the cart (it stands at -35.6, 46) up to the gate, never through it
      new Watchman(w, 91, [[-34.4, 49], [-35.4, 59.6]], { wait: 5, speed: 0.85, light: w.pool[3] }),
      // the gate watchman: he sweeps the lane, but every so often turns to check the gate behind him — that is your moment
      new Watchman(w, 92, [[-36.5, 64.6]], { yaw: Math.PI - 0.35, sweep: 0.5, range: 6.5, crouchDiv: 2, post: true, glance: { every: 8, for: 7, yaw: 0.2 }, light: w.pool[4] }),
      // and further out, the streets that lead away from the gate are walked too
      new Watchman(w, 94, [[-35.2, 38], [-35.2, 24]], { wait: 4, speed: 0.9, light: w.pool[5] }),
      new Watchman(w, 95, [[-18, 40], [-12, 40]], { wait: 3, speed: 0.9, yaw: -Math.PI / 2 }),
    ];
    return guards;
  };
  let guards = setup();

  if (opts.fromChase || !opts.retry) {
    await wait(0.2);
    if (opts.fromChase) { fade(0, 1.2); await card("", "IV. The Marsh Gate", 2.4); }
    else { const c = card("Minutes later", "IV. The Marsh Gate", 3); await wait(1); fade(0, 2); await c; }
    G.lockMove = true; lookAt(sib, 3); sib.facePlayer(); sib.lookAtPlayer(true);
    await say(P.sib, "They ran straight past. They'll be back, and they'll be searching every lane for two of us.");
    await say(P.sib, "So they'll only find one. Remember what Father said — the small door, beside the marsh gate. Meet me there.");
    await say(P.sib, "Keep low. Keep out of the lantern light. Don't run unless you have to.");
    G.lockMove = false; look(null);
    sib.walk([[-24.8, 42], [-24, 39.5], [-10, 39]], 2.8).then(() => sib.remove());
    tutor("sneak", "", [["C", "crouch — harder to see"], [["Q", "E"], "lean round a corner"]], 9);
    UI.hint("A crouched figure is harder to see, and nobody sees through a crate. There are stones in the alley — throw one, and a watchman will go to see.", 8);
  } else {
    sib.remove();
    fade(0, 1);
  }
  UI.objective("Reach the small door beside the marsh gate, unseen");
  mark([SPOTS.postern[0], SPOTS.postern[1], 1.3]);
  // stones in the alley, to throw: the noise draws a watchman away
  // (ten of them, along the alley's length, and two where it opens out at the far end)
  const rocks = stones(w, [[-24.3, 44.6], [-25.2, 45.9], [-24.3, 47.2], [-25.2, 48.5], [-24.4, 49.8], [-25.3, 51.1], [-24.3, 52.4], [-25.1, 53.6], [-26.6, 55.0], [-28.2, 55.3]]);
  let hb = 0;
  const watch = onFrame(dt => {
    rocks.tick(dt, guards);
    const s = Math.max(...guards.map(g => g.sus));
    UI.eye(Math.min(1, s));
    hb -= dt;
    if (s > 0.25 && hb <= 0) { hb = 1.1 - s * 0.6; AUDIO.heartbeat(0.2 + s * 0.4); }
  });
  const res = await Promise.race([
    until(() => guards.some(g => g.sus >= 1)).then(() => "caught"),
    until(() => Math.hypot(pl.pos.x - SPOTS.postern[0], pl.pos.z - SPOTS.postern[1]) < 2.5).then(() => "made"),
  ]);
  watch(); UI.eye(0); UI.carry(null);
  if (res === "caught") {
    G.lockMove = true;
    const g = guards.find(g => g.sus >= 1);
    lookAt(g.a, 5); AUDIO.shout();
    await wait(0.6);
    G.sneakEase = Math.max(0.6, (G.sneakEase || 1) - 0.1);   // (caught again: the next try a little kinder)
    await caughtScreen(TIPS_STEALTH);
    return startChapter(4, { retry: true });
  }
  guards.forEach(g => g.a.remove()); G.sneakEase = undefined;
  w.posternGlow.visible = false;
  // the one who went over the yards is already there
  G.lockMove = true; mark(null); UI.objective(null);
  // (stood up, and a step back from the wall, so the two of you are face to face and not the camera in the stones)
  pl.crouched = false; pl.lean = 0;
  if (Math.hypot(pl.pos.x + 26.4, pl.pos.z - 67.2) < 1.5 || pl.pos.z > 67.2) pl.place(-24.4, 66.2);
  const s2 = spawn(LOOKS[G.who === "brother" ? "sister" : "brother"], -26.4, 67.2, -Math.PI / 2);
  s2.facePlayer(); s2.lookAtPlayer(true);
  lookAt(s2, 3);
  await say(P.sib, "You came. I was starting to think — no. Never mind what I was thinking. Help me with this bolt.");
  s2.faceTo(-27.5, 68.2); s2.person.setPose("reach");
  await wait(1.2);
  AUDIO.door();
  await wait(0.8);
  await fade(1, 1.4);
  AUDIO.music(null);
  await narrate(`We ran — my ${P.sibLower} and I — through the marsh gate before they could take us too.`, 4.5);
  return startChapter(5);
}

// ===========================================================================
//  V. FAR, FAR AWAY
// ===========================================================================
// THE ROAD NORTH-EAST: riders out of the city come up the road behind you — the watch, sent after the merchant's
// children. You hear them first. Off the road and into the trees, and down (C), before they come round the bend;
// on the road, or standing near it, they see you, and you try again from where you heard them.
const RIDER = s => ({ model: "watchman", name: "A rider", coat: 0x7a2a26, legs: 0x2a2a30, vest: 0xc8b890, hat: "helmet", sash: 0xe0d8c0, seed: s });
const ROAD_TIPS = ["Get well off the road — six paces at least — and crouch with C.", "Trees and bushes between you and the road hide you.", "Don't stand up until the hooves have gone by.", "Move as soon as you hear them: they come fast."];
async function ridersPass(w, sib, barkQ) {
  const pl = G.player, R = w.road;
  let tries = 0;
  for (;;) {
    tries++;
    const start = { x: pl.pos.x, z: pl.pos.z, yaw: pl.yaw };
    // (where you are on the road, and where they come from: well back down it, out of sight)
    const near = w.roadDist(pl.pos.x, pl.pos.z), i0 = near.i;
    let back = i0, d = 0; while (back > 0 && d < 60) { d += Math.hypot(R[back].x - R[back - 1].x, R[back].z - R[back - 1].z); back--; }
    let ahead = i0; d = 0; while (ahead < R.length - 1 && d < 110) { d += Math.hypot(R[ahead + 1].x - R[ahead].x, R[ahead + 1].z - R[ahead].z); ahead++; }
    const route = []; for (let k = back; k <= ahead; k += 4) route.push([R[k].x, R[k].z]);
    // hooves, far off
    for (const t of [0, 0.9, 1.7]) setTimeout(() => FOLEY.hoof && FOLEY.hoof({ x: R[back].x, y: 0, z: R[back].z }, 0.5, G.world && G.world.surfaceAt ? G.world.surfaceAt(R[back].x, R[back].z) : null), t * 1000);
    await barkQ(P.sib, tries === 1 ? "Horses. Behind us — on the road. Off it, into the trees — get down!" : "They're coming again — off the road, now! Down!");
    UI.objective("Riders on the road — get into the trees, well off it, and crouch (C)");
    sib.stopFollow();
    { const px = -(R[Math.min(R.length - 1, i0 + 1)].z - R[i0].z), pz = R[Math.min(R.length - 1, i0 + 1)].x - R[i0].x, l = Math.hypot(px, pz) || 1; sib.walkTo(R[i0].x + px / l * 9, R[i0].z + pz / l * 9, 3.2); }
    await wait(3.5);
    // two of the watch, at a canter, one behind the other
    const riders = [0, 1].map(k => { const a = spawn(RIDER(140 + k), route[0][0], route[0][1], 0); a.mountHorse(makeHorse([0x3a2a1a, 0x5a4030][k], 30 + k)); a.walk(route.slice(1), 4.2); return a; });
    riders[1].place(route[0][0], route[0][1]); riders[1].path = []; setTimeout(() => riders[1].walk(route.slice(1), 4.2), 900);
    let seen = false, passed = false, T = 0;
    const tick = onFrame(dt => {
      T += dt;
      for (const a of riders) {
        const dd = Math.hypot(a.pos.x - pl.pos.x, a.pos.z - pl.pos.z), off = w.anyRoadDist(pl.pos.x, pl.pos.z).d;
        if ((T * 10 | 0) % 3 === 0 && FOLEY.hoof) FOLEY.hoof({ x: a.pos.x, y: a.pos.y, z: a.pos.z }, 0.55, G.world && G.world.surfaceAt ? G.world.surfaceAt(a.pos.x, a.pos.z) : null);
        // (on the road, or near it and standing, as one comes by: seen)
        if (dd < 16 && (off < 3.5 || (off < 6.5 && !pl.crouched) || (!pl.crouched && dd < 8))) seen = true;
      }
      // (both gone by and well on)
      if (riders.every(a => !a.path.length || w.roadDist(a.pos.x, a.pos.z).i > i0 + 40)) passed = true;
    });
    await until(() => seen || passed);
    tick();
    if (passed && !seen) {
      bark("A rider", tries > 1 ? "...Nothing on this stretch either. On to Lübeck." : "...Nobody. They'll not have come this far on foot. On!", 3);
      await wait(2.5);
      riders.forEach(a => a.remove());
      UI.objective(`Follow the road north-east — your ${P.sibLower} knows the way at the forks`);
      sib.followPlayer(2.2);
      await barkQ(P.sib, "That was for us. They'll be on every road out of the city.");
      await barkQ(YOU(), "Then we keep to this one, and we keep listening.");
      return;
    }
    // seen: a shout, the horses wheeled round — and you try it again, from where you heard them
    G.lockMove = true; riders.forEach(a => { a.path = []; a.faceTo(pl.pos.x, pl.pos.z); });
    lookAt(riders[0], 2); AUDIO.shout && AUDIO.shout();
    bark("A rider", "There! In the trees — the merchant's brats!", 2.2);
    await wait(1.2);
    { const fill = t => t.replace("{sib}", P.sibLower).replace("{Sib}", P.sib), [q, by] = QUOTES[(tries - 1) % QUOTES.length], gg = GEN;
      await UI.caught("Seen", "A shout, and the horses wheeled round in the road.", `“${fill(q)}”`, "— " + fill(by), ROAD_TIPS[(tries - 1) % ROAD_TIPS.length]);
      if (gg !== GEN) throw ABORT; }
    riders.forEach(a => a.remove());
    pl.place(start.x, start.z, start.yaw); pl.crouched = false;
    sib.place(start.x + 1, start.z + 1.2); sib.followPlayer(2.2);
    G.lockMove = false; look(null);
    await fade(0, 1);          // (the caught screen leaves it dark)
    await wait(1.5);
  }
}

async function ch5(w) {
  setAtmo("afternoon"); G.bugs.setKind("flies");
  AUDIO.music("grief"); AUDIO.wind(true, 0.8);
  const pl = G.player;
  pl.place(0, 22, 0);
  const sib = spawn(LOOKS[G.who === "brother" ? "sister" : "brother"], 1.2, 24, Math.PI);
  sib.followPlayer(2.2);
  w.onTooFar = () => bark(P.sib, "Not that way — the woods are too thick. Keep to the road.", 3);
  await wait(0.2);
  const c = card("The road north-east", "V. Far, Far Away", 3.2);
  await wait(1.2); fade(0, 2.4); await c;
  UI.objective(`Follow the road north-east — your ${P.sibLower} knows the way at the forks`);
  // one voice at a time: lines wait for the last to finish
  let voiceLine = Promise.resolve();
  // (and a line that's no longer true by its turn — the fork it was about already behind you — is let go)
  const barkQ = (who, text, still) => (voiceLine = voiceLine.then(() => (!still || still()) ? bark(who, text) : null));
  // at every fork, which way — and a call back from the wrong one
  const FORK_LINES = [
    ["{Keep} here. The {track} road goes round to Altona — they'll have riders on it.", "Not that way! That's the Altona road. Every rider out of the city uses it."],
    ["Keep {keep}. The {track} one's just a cart track to someone's fields.", "That's a field track. Farmers ask questions. Come back."],
    ["{Keep} again. North-east, towards Lübeck. Keep the sun at our backs.", "Wrong way — that bends back south. Back towards the city."],
    ["Stay {keep}. There's a charcoal burner down that track — I can smell the smoke.", "There's a charcoal burner down there. A stranger is something he'd remember."],
    ["Keep {keep}. The {track} one runs down to the river — a toll ferry, and a toll-keeper.", "The ferry has a toll-keeper. Toll-keepers keep lists. Back."],
    ["{Keep}. The deer go this way, and the deer know where it's quiet.", "It only gets thicker that way. Come on — follow the deer."],
    ["{Keep}, I think. ...Yes. {Keep}.", "No — {keep}. I'm sure of it."],
  ];
  const told = new Set(), called = {}; let forkMark = false, roadDone = false;
  const fillFork = (text, f) => { const keep = f.side === 1 ? "left" : "right", track = f.side === 1 ? "right" : "left"; return text.replace(/\{Keep\}/g, keep[0].toUpperCase() + keep.slice(1)).replace(/\{keep\}/g, keep).replace(/\{track\}/g, track); };
  const forks = onFrame(() => {
    const on = w.anyRoadDist(pl.pos.x, pl.pos.z), t = w.progress();
    FORKS.forEach((f, n) => {
      if (!told.has(n) && !on.branch && t > f.t - 0.03 && t < f.t) {
        told.add(n); barkQ(P.sib, fillFork(FORK_LINES[n][0], f), () => w.progress() < f.t + 0.015);
        if (n === 0) tutor("map", "", [["J", "the map — every fork is on it"]], 7);
      }
      if (on.branch && on.branch.n === n && on.i > 4 && (!called[n] || G.time - called[n] > 9)) { called[n] = G.time; bark(P.sib, fillFork(FORK_LINES[n][1], f), 3.2); }
    });
    // the marker, only about the forks: on the road a little past one as you come up to it, and back to it from the
    // wrong track — the rest of the way, the road is the guide
    const R = w.road, at = k => R[Math.max(0, Math.min(R.length - 1, k))];
    let want = null;
    if (roadDone) return;
    if (on.branch && on.i > 2) { const p = at(Math.floor(FORKS[on.branch.n].t * (R.length - 1))); want = { x: p.x, z: p.z, y: 1.4, hideWithin: 3 }; }
    else { const f = FORKS.find(f => t > f.t - 0.035 && t < f.t + 0.012); if (f) { const p = at(Math.floor(f.t * (R.length - 1)) + 10); want = { x: p.x, z: p.z, y: 1.4, hideWithin: 3 }; } }
    if (want) { if (!G.marker || G.marker.x !== want.x) mark(want); forkMark = true; }
    else if (forkMark) { forkMark = false; mark(null); }
  });
  // bells behind you, fainter every time
  let bellT = 2;
  const birds = onFrame((() => { let t = 3; return dt => { t -= dt; if (t <= 0) { t = 2 + Math.random() * 4; if (Math.random() < 0.7) SFX.bird(); else if (Math.random() < 0.3) SFX.crow(); } }; })());
  const prog = onFrame(dt => {
    const t = w.progress();
    blendAtmo("afternoon", "dusk", clamp((t - 0.05) / 0.95, 0, 1));
    w.city.visible = t < 0.3;
    G.bugs.setKind(t > 0.75 ? "fireflies" : "flies");
    bellT -= dt;
    if (bellT <= 0 && t < 0.32) { bellT = 7; AUDIO.bell(clamp(0.8 - t * 2.6, 0, 0.8), 0.9); }
  });
  const lines = [
    [0.03, P.sib, "Keep walking. If we stop, I don't think I'll start again."],
    [0.1, P.sib, "He said the Sabbath. He said it like he believed it."],
    [0.13, YOU(), "He wanted us to believe it."],
    [0.2, P.sib, "Where does this road even go?"],
    [0.23, YOU(), "Away. That's enough for today."],
    [0.33, P.sib, "Listen."],
    [0.36, P.sib, "...I can't hear the bells anymore."],
  ];
  const later = [
    [0.58, P.sib, "Three days. My feet have stopped hurting. I think that's worse."],
    [0.66, YOU(), "Jakob would have said it was going to rain."],
    [0.68, P.sib, "Jakob would have been right. He always was, about the rain."],
    [0.78, P.sib, "Nobody comes this deep. No tracks but deer. No one to know us."],
    [0.86, P.sib, "Wait — through the trees. There's light."],
  ];
  // (a stretch's lines are said as you come to them, and the ones you've outrun are let go — the road waits for no one)
  let stretch = 0;
  const run = async list => { const s = ++stretch; for (const [at, who, text] of list) { await until(() => w.progress() > at || s !== stretch); if (s !== stretch) return; await barkQ(who, text); } };
  run(lines).then(() => { if (stretch === 1) AUDIO.music("woods"); });
  // ---- riders out of the city, up the road behind you: into the trees, and down ----
  await until(() => w.progress() > 0.25);
  await ridersPass(w, sib, barkQ);
  await until(() => w.progress() > 0.48);
  stretch++; AUDIO.music("woods");
  // three days pass
  G.lockMove = true;
  await fade(1, 1.8);
  await narrate("Far, far away, the old woods swallowed the road, and the city's bells faded behind us.", 4.5);
  await narrate("We walked for three days. We ate blackberries, and what the farms we passed would not miss.", 4.5);
  // on a little way, so the walk picks up somewhere new
  // (or wherever you'd got to, if that's further: never back the way you came)
  const k = Math.max(Math.floor(w.road.length * 0.52), Math.min(w.road.length - 4, Math.floor(w.progress() * (w.road.length - 1)))), p = w.road[k], q = w.road[k + 3];
  pl.place(p.x, p.z, Math.atan2(-(q.x - p.x), -(q.z - p.z)));
  sib.place(p.x + 1, p.z + 1.5); pl.trail = [{ x: p.x, z: p.z }];
  G.lockMove = false;
  await fade(0, 1.8);
  { const l2 = run(later); await until(() => w.progress() > 0.86); await Promise.race([l2, wait(8)]); stretch++; }
  roadDone = true;
  UI.objective("Leave the road and go towards the light");
  mark([CLEARING.x, CLEARING.z, 2]);
  await until(() => Math.hypot(pl.pos.x - CLEARING.x, pl.pos.z - CLEARING.z) < CLEARING.r - 4);
  forks();
  mark(null);
  G.lockMove = true;
  look(new THREE.Vector3(CABIN.x, w.cy + 1.2, CABIN.z), 1.4);
  birds();
  await wait(2.2);
  await say(P.sib, "There's — someone lived here.");
  G.lockMove = false; look(null);
  UI.objective("Look at the ruin");
  mark([CABIN.x + Math.sin(CABIN.ry) * 3.2, CABIN.z + Math.cos(CABIN.ry) * 3.2, 1.8]);   // (the doorway, where you look in from)
  let looked = false;
  const it = w.addInteract({ x: CABIN.x + Math.sin(CABIN.ry) * 3.2, y: 1.2, z: CABIN.z + Math.cos(CABIN.ry) * 3.2, reach: 3, label: "Look at the ruin", use: () => { looked = true; } });
  await until(() => looked);
  w.removeInteract(it); mark(null); UI.objective(null);
  G.lockMove = true;
  sib.stopFollow(); sib.walkTo(pl.pos.x + 1.2, pl.pos.z + 0.6, 1.3);
  look(new THREE.Vector3(CABIN.x, w.cy + 0.6, CABIN.z), 2);
  await say(YOU(), "Burned. A long time ago, by the look of it. Whoever raised it is gone.");
  lookAt(sib, 2.5); sib.facePlayer();
  await say(P.sib, "Burned, empty, forgotten.");
  await wait(0.8);
  await say(P.sib, "Like us.");
  await wait(0.6);
  await say(YOU(), "The chimney stands. There's timber all around. There's no one for three days in any direction.");
  await say(P.sib, "Then we stop here.");
  prog();
  await fade(1, 2.4);
  AUDIO.music(null); AUDIO.wind(false);
  await narrate("Father is gone. The name is gone. But hands remain, and timber, and morning.", 5);
  await narrate("We begin.", 2.5);
  return startChapter(6);
}

// ===========================================================================
//  VI. THE CLEARING
// ===========================================================================
const CARRY_MAX = 6, DOOR_COST = 5, CABIN_COST = 20, LOGS_PER_TREE = 2;
async function ch6(w) {
  setAtmo("morning"); G.bugs.setKind("flies");
  AUDIO.music("woods"); SFX.insectLoop(true);
  const pl = G.player;
  const saved = (loadSave() || {}).clearing || {};
  const S = { axe: !!saved.axe, store: saved.store || 0, carry: saved.carry || 0, door: !!saved.door, felled: saved.felled || [], first: !!saved.first, sibHelping: !!saved.sibHelping, logs: saved.logs || [] };
  const persist = () => writeSave({ clearing: { ...S } });
  G.camp = { get logs() { return S.store; }, get door() { return S.door; }, doorCost: DOOR_COST, cabinCost: CABIN_COST, carryMax: CARRY_MAX };
  // trees already down stay down (as stumps)
  for (const i of S.felled) { const t = w.fellable[i]; if (t) { t.state = "gone"; t.g.visible = false; t.col.disabled = true; stump(w, t); } }
  // (a tree that grows back is no longer felled)
  w.onRegrow = i => { S.felled = S.felled.filter(j => j !== i); persist(); };
  w.setStack(S.store);
  if (S.door) w.doorProp.visible = true;
  if (S.axe) { w.blockAxe.visible = false; pl.giveAxe(true); }
  pl.carryN = S.carry;
  pl.place(33, -306, Math.atan2(-(CABIN.x - 33), -(CABIN.z + 306)));
  const sib = spawn(LOOKS[G.who === "brother" ? "sister" : "brother"], 31.4, -308, Math.PI);
  sib.lookAtPlayer(true);
  const birds = onFrame((() => { let t = 2; return dt => { t -= dt; if (t <= 0) { t = 2 + Math.random() * 5; Math.random() < 0.85 ? SFX.bird() : SFX.crow(); } }; })());
  void birds;

  await wait(0.2);
  const c = card("The old woods", "VI. The Clearing", 3.2);
  await wait(1.2); fade(0, 2.4); await c;
  if (!S.axe) {
    G.lockMove = true; lookAt(sib, 3); sib.facePlayer();
    await say(P.sib, "There's an axe stuck in that old block. The haft's grey, but the head's still good.");
    await say(P.sib, "Twenty logs for walls, I'd say, and a door. We had a roof over us all our lives. We can make one.");
    G.lockMove = false; look(null);
  }

  // ---- things in the clearing you can use ----
  w.addInteract({ x: BLOCK.x, y: 0.9 + w.cy, z: BLOCK.z, reach: 2.2, label: "Take the old axe", can: () => !S.axe,
    use: () => { S.axe = true; w.blockAxe.visible = false; pl.giveAxe(true); FOLEY.strike("axeUp", null, 0.4); persist();
      const choppedBefore = tipSeen("axe");
      tutor("axe", "Get close, face the trunk, and swing — level, from the shoulder. Four good strokes and it's down.", [["Click", "swing the axe"]]);
      if (choppedBefore) UI.hint("Click to swing. Stand close to a trunk and face it.", 6); } });
  w.addInteract({ x: STACK.x, y: w.cy + 0.8, z: STACK.z, reach: 2.6, label: () => `Stack the logs (${pl.carryN})`, can: () => pl.carryN > 0,
    use: () => { S.store += pl.carryN; pl.carryN = 0; S.carry = 0; w.setStack(S.store); FOLEY.fall("logsDrop", null, 0.45); persist(); } });
  // (the logs in your arms first, then the stack's)
  w.addInteract({ x: BLOCK.x + 1.3, y: w.cy + 0.9, z: BLOCK.z, reach: 2.4, hold: 4, label: () => `Hew a door (${DOOR_COST} logs${pl.carryN > 0 ? ` — ${Math.min(DOOR_COST, pl.carryN)} of them the ones you're carrying` : " from the stack"})`,
    can: () => !S.door && S.store + (pl.carryN || 0) >= DOOR_COST,
    onHoldTick: (dt, t) => { if (Math.floor(t * 1.6) !== Math.floor((t - dt) * 1.6)) FOLEY.play("saw", { vol: 0.45, rate: [0.9, 1.1] }); },
    use: () => { const own = Math.min(DOOR_COST, pl.carryN || 0); pl.carryN -= own; S.carry = pl.carryN; S.door = true; S.store -= DOOR_COST - own; w.setStack(S.store); w.doorProp.visible = true; SFX.build(); persist(); bark(P.sib, "A door! Crooked as a dog's hind leg. It's perfect."); } });
  let rebuilt = false;
  w.addInteract({ x: CABIN.x + Math.sin(CABIN.ry) * 3.3, y: w.cy + 1.2, z: CABIN.z + Math.cos(CABIN.ry) * 3.3, reach: 3, hold: 5, label: `Rebuild the cabin (${CABIN_COST} logs and the door)`,
    can: () => S.door && S.store >= CABIN_COST && !rebuilt,
    onHoldTick: (dt, t) => { if (Math.floor(t * 3) !== Math.floor((t - dt) * 3)) SFX.hammer(); },
    // (the logs come off the stack into the walls)
    use: () => { rebuilt = true; S.store = Math.max(0, S.store - CABIN_COST); w.setStack(S.store); persist(); } });

  // ---- felling ----
  const bundles = [];
  G.onSwing = () => {
    w.adoptNear(pl);
    const f = pl.forward();
    let best = null, bd = 2.4;
    for (const t of w.fellable) {
      if (t.state !== "up" && t.state !== "shake") continue;
      if (t.claimed === "sib") continue;
      const dx = t.x - pl.pos.x, dz = t.z - pl.pos.z, d = Math.hypot(dx, dz);
      if (d < bd && (dx * f.x + dz * f.z) / d > 0.45) { bd = d; best = t; }
    }
    if (!best) return;
    SFX.chop(); G.impact && G.impact(); G.wear && G.wear("axe");
    G.woodChips && G.woodChips(best, 1);
    // the stronger you are, the more often one stroke does the work of two
    best.hp -= Math.random() < skillK(G.body, "strength") * 0.8 ? 2 : 1;
    G.practise("strength", 0.6);
    if (best.hp > 0) { best.state = "shake"; best.shake = 0.25; return; }
    G.woodChips && G.woodChips(best, 2.2);
    fell(best, best.x - pl.pos.x, best.z - pl.pos.z, "you");
  };
  function fell(t, dx, dz, by) {
    const l = Math.hypot(dx, dz) || 1;
    t.state = "falling"; t.fall = 0; t.col.disabled = true;
    t.dir = { x: dx / l, z: dz / l };
    t.axis = new THREE.Vector3(dz / l, 0, -dx / l);
    FOLEY.fellStart({ x: t.x, z: t.z });
    G.startleBirds && G.startleBirds(t.x, t.z);
    t.onDown = () => {
      { const r = (t.h || 9) * 0.5; FOLEY.crash(1, { x: t.x + t.dir.x * r, z: t.z + t.dir.z * r }); }
      const i = w.fellable.indexOf(t);
      if (!t.wild && !S.felled.includes(i)) S.felled.push(i);
      persist();
      if (by === "you") dropBundle(t.x + t.dir.x * 1.6, t.z + t.dir.z * 1.6, Math.atan2(t.dir.x, t.dir.z), LOGS_PER_TREE);
      // the trunk lies a while, then the logs are all there is of it
      setTimeout(() => { t.g.visible = false; stump(w, t); t.state = "gone"; }, 1500);
    };
  }
  // logs on the ground, where a tree came down; kept in the save so a reload cannot lose them
  const saveLogs = () => { S.logs = bundles.map(b => ({ x: b.x, z: b.z, a: b.a, n: b.n })); persist(); };
  function dropBundle(x, z, a, n) {
    // never beyond where you can walk: a tree on the edge that falls outward leaves its logs just inside
    const reach = CLEARING.r + 7.5, dc = Math.hypot(x - CLEARING.x, z - CLEARING.z);
    if (dc > reach) { x = CLEARING.x + (x - CLEARING.x) * reach / dc; z = CLEARING.z + (z - CLEARING.z) * reach / dc; }
    const y = w.heightAt(x, z), dx = Math.sin(a), dz = Math.cos(a);
    const g = new THREE.Group();
    const pile = makeLogs([0, 1, 2].map(i => ({ x: (i - 1) * 0.3, y: 0.15 + (i === 1 ? 0.24 : 0), z: 0, len: 1.8, r: 0.15, dir: "z" })), Math.floor(x * 13 + z));
    pile.rotation.y = a; g.add(pile);
    g.position.set(x, y, z);
    w.root.add(g);
    const b = { g, x, z, a, n };
    b.it = w.addInteract({ x, y: y + 0.4, z, reach: 2.4, label: () => `Take the logs (${b.n})`,
      use: () => {
        if (pl.carryN >= CARRY_MAX) { bark(P.sib, "You'll drop the lot. Six is all anyone can carry — stack them by the cabin, then come back.", 4); return; }
        const take = Math.min(b.n, CARRY_MAX - pl.carryN);
        pl.carryN += take; b.n -= take; S.carry = pl.carryN; FOLEY.fall("logsDrop", null, 0.3);
        tutor("stack", "Good. Now the stack, by the cabin — we'll need twenty for walls and five for a door.", [["F", "stack the logs by the cabin"], ["T", "see what you carry"]]);
        if (b.n <= 0) { w.removeInteract(b.it); w.root.remove(g); bundles.splice(bundles.indexOf(b), 1); }
        saveLogs();
      } });
    bundles.push(b);
    saveLogs();
  }
  // logs left lying from last time
  for (const l of S.logs.slice()) { S.logs = []; dropBundle(l.x, l.z, l.a || 0, l.n); }

  // ---- your sibling works the far side of the clearing ----
  const sibState = { mode: "idle", t: 0, tree: null };
  const sibTask = async () => {
    const g = GEN;
    // (and the moment the cabin's done she's done: no walking off to one more tree, or the stack, from beside the fire)
    const off = () => g !== GEN || rebuilt;
    while (g === GEN && !rebuilt) {
      if (!S.sibHelping) { await wait(1); continue; }
      // the far side from you, the nearest standing tree there
      const candidates = w.fellable.filter(t => t.state === "up" && !t.claimed);
      if (!candidates.length) { await wait(3); continue; }
      candidates.sort((a, b) => (Math.hypot(b.x - pl.pos.x, b.z - pl.pos.z) - Math.hypot(a.x - pl.pos.x, a.z - pl.pos.z)));
      const t = candidates[Math.floor(Math.random() * Math.min(4, candidates.length))];
      t.claimed = "sib"; sibState.tree = t;
      const dx = CLEARING.x - t.x, dz = CLEARING.z - t.z, l = Math.hypot(dx, dz);
      sib.stopFollow(); sib.lookAtPlayer(false);
      await sib.walkTo(t.x + dx / l * 1.1, t.z + dz / l * 1.1, 1.5);
      if (off()) return;
      sib.faceTo(t.x, t.z);
      sib.person.setPose("chop");
      const axe = sib.hold(makeSibAxe());
      for (let i = 0; i < 7 && !off(); i++) {
        await wait(0.8);   // (the blows are heard from the swing itself, where they are)
      }
      sib.person.held.remove(axe);
      if (off()) { t.claimed = null; return; }
      sib.person.setPose("idle");
      fell(t, -dx, -dz, "sib");
      await wait(2.6);
      if (off()) return;
      await sib.walkTo(STACK.x + 1.4, STACK.z + 0.6, 1.4);
      if (off()) return;
      S.store += LOGS_PER_TREE; w.setStack(S.store); FOLEY.fall("logsDrop", { x: STACK.x, z: STACK.z }, 0.45); persist();
      if (Math.random() < 0.45) bark(P.sib, [
        `That's ${S.store} on the stack.`, "Father used to say a merchant counts twice. Count that.", "Don't look at me like that. Swing the axe.",
        "Your turn to fetch water, when there's a bucket.", "I've got a splinter the size of a church spire.",
      ][Math.floor(Math.random() * 5)]);
      await wait(4 + Math.random() * 4);
    }
  };
  sibTask().catch(e => { if (e !== ABORT) console.error(e); });

  // ---- the objective reads itself off the clearing ----
  let lastObj = "";
  const standing = () => w.fellable.find(t => t.state === "up" && !t.claimed);
  const objectives = onFrame(() => {
    if (rebuilt) return;   // (done: not a frame more of "fell spruces", with the walls already going up)
    let o, m = null;
    if (!S.axe) { o = "Take the old axe from the chopping block"; m = [BLOCK.x, BLOCK.z, w.cy + 1.1]; }
    else if (pl.carryN >= CARRY_MAX || (pl.carryN > 0 && !bundles.length)) { o = `Stack the logs by the cabin (carrying ${pl.carryN})`; m = [STACK.x, STACK.z, w.cy + 1]; }
    else if (bundles.length) { o = "Take the logs"; const b = bundles[0]; m = [b.x, b.z, w.cy + 0.8]; }
    else if (!S.door && S.store < DOOR_COST) { o = `Fell spruces for a door — ${S.store} of ${DOOR_COST} logs stacked`; const t = standing(); m = null; void t; }
    else if (!S.door) { o = "Hew a door at the sawhorse"; m = [BLOCK.x + 1.3, BLOCK.z, w.cy + 1.1]; }
    else if (S.store < CABIN_COST) { o = `Fell spruces to rebuild the cabin — ${S.store} of ${CABIN_COST} logs stacked`; }
    else { o = "Rebuild the cabin"; m = [CABIN.x + Math.sin(CABIN.ry) * 3.3, CABIN.z + Math.cos(CABIN.ry) * 3.3, w.cy + 1.6]; }   // (at its doorway, where it's done: the middle of the ruin led you in among the fallen logs, with nothing to press)
    if (o !== lastObj) { if (lastObj.split("—")[0] !== o.split("—")[0]) UI.objective(o); else UI.objectiveCount(o); lastObj = o; }
    G.marker = m ? { x: m[0], z: m[1], y: m[2] } : null;
    UI.carry(pl.carryN > 0 ? `Carrying ${pl.carryN} log${pl.carryN > 1 ? "s" : ""}` : null);
    // once the first logs are stacked, the other one takes up an axe too
    if (!S.sibHelping && S.store > 0) {
      S.sibHelping = true; persist();
      bark(P.sib, "I found a second head in the ash and put a new haft to it. I'll take the trees on the far side. Race you.");
    }
    if (!S.first && S.axe) { S.first = true; persist(); }
  });
  if (!S.sibHelping) sib.followPlayer(3);

  await until(() => rebuilt);
  objectives(); G.marker = null; UI.objective(null); UI.carry(null);
  G.onSwing = null;
  G.lockMove = true;
  await fade(1, 1.6);
  for (const b of bundles) w.root.remove(b.g);
  pl.holsterAxe(true);
  await narrate("By the last of the light, the cabin stood again.", 3.6);
  w.showCabin();
  setAtmo("dusk");
  writeSave({ clearing: { ...S, done: true } });
  pl.place(CABIN.x + Math.sin(CABIN.ry) * 6, CABIN.z + Math.cos(CABIN.ry) * 6, CABIN.ry);
  pl.pitch = 0.05;
  sib.path = []; sib.stopFollow(); sib.person.setPose("idle");
  sib.place(FIRE.x + 1.9, FIRE.z + 0.4, -Math.PI / 2);
  w.lightFire(true); SFX.fireLoop(true); G.bugs.setKind("fireflies");
  AUDIO.music("hope");
  await fade(0, 2);
  await wait(1.5);
  G.lockMove = false;
  UI.objective(`Sit by the fire with your ${P.sibLower}`);
  mark([FIRE.x - 1.9, FIRE.z + 0.3, w.cy + 0.9]);
  let sitting = false;
  const sit = w.addInteract({ x: FIRE.x - 1.9, y: w.cy + 0.5, z: FIRE.z + 0.3, reach: 2.4, label: "Sit by the fire", use: () => { sitting = true; } });
  { let t = 0; onFrame(dt => { t = Math.min(1, t + dt / 25); blendAtmo("dusk", "firelight", t); }); }
  await until(() => sitting);
  w.removeInteract(sit); mark(null); UI.objective(null);
  G.lockMove = true; pl.seated = true;
  await fade(1, 0.8);
  setAtmo("firelight");
  sib.person.sitting = 1; sib.person.setPose("sit"); sib.faceTo(FIRE.x, FIRE.z);
  pl.place(FIRE.x - 1.9, FIRE.z + 0.3, Math.PI / 2 - 0.25);
  look(new THREE.Vector3(FIRE.x, w.cy + 0.8, FIRE.z), 3);
  await fade(0, 1.4);
  await wait(1.5);
  SFX.owl();
  await say(null, "The cabin stands again.");
  await wait(1);
  look(new THREE.Vector3(FIRE.x, w.cy + 0.8, FIRE.z), 1.5);
  await say(P.sib, "Tomorrow there's seed to find. Something to plant before the frost. Something to eat that isn't blackberries.");
  await say(YOU(), "Tomorrow.");
  await wait(1.5);
  await bedtime(w, sib, { line: "Come on. A roof tonight — our own." });
  SFX.fireLoop(false); SFX.insectLoop(false);
  writeSave({ unlocked: 7, finishedPartOne: true });
  await narrate("They cast us out to die. Instead, we built this.", 4.5);
  await card("End of Part One", "Ashes", 4);
  return startChapter(7);
}

// ===========================================================================
//  VII. SEED BEFORE FROST — Part Two: Roots
// ===========================================================================
const CUTPURSE = { model: "townsman", name: "A cutpurse", coat: 0x3a3428, legs: 0x2a261e, hat: "cap", hatColor: 0x2a241c, beard: 0x2e261c, seed: 61 };
const HENNING = { model: "townsman", name: "Henning", coat: 0x2e2a26, legs: 0x26221e, hair: 0x6a6660, hat: "hat", hatColor: 0x1e1a18, beard: 0x6a6660, seed: 77 };
const FIELD = { x: 22.5, z: -311, ry: 0.35 };        // three strips of it, beside the cabin
async function ch7(w) {
  setAtmo("morning"); G.bugs.setKind("flies");
  AUDIO.music("woods"); SFX.insectLoop(true);
  const pl = G.player;
  const saved = (loadSave() || {}).seed || {};
  const S = { stage: saved.stage || 0, dug: saved.dug || [], sown: saved.sown || [], hunted: !!saved.hunted };   // 0 fetch logs, 1 trade, 2 hunt and field, 3 done
  const persist = () => writeSave({ seed: { ...S } });
  w.showCabin(); w.setStack(8);
  if (w.blockAxe) w.blockAxe.visible = false;
  if (!G.player.axe) G.player.hasAxe = true;
  // the trees felled for the cabin are stumps still
  for (const i of ((loadSave() || {}).clearing || {}).felled || []) { const t = w.fellable[i]; if (t) { t.state = "gone"; t.g.visible = false; t.col.disabled = true; stump(w, t); } }
  const door = [CABIN.x + Math.sin(CABIN.ry) * 4.2, CABIN.z + Math.cos(CABIN.ry) * 4.2];
  pl.place(door[0], door[1], CABIN.ry + Math.PI);
  const sib = spawn(LOOKS[G.who === "brother" ? "sister" : "brother"], FIRE.x + 1.4, FIRE.z + 0.6, -Math.PI / 2);
  w.openTracks.add(3);
  const B = w.burner;
  const henning = spawn(HENNING, B.x, B.z, B.face); henning.faceTo(B.camp.x, B.camp.z);
  henning.person.setPose("armsCrossed");
  const birds = onFrame((() => { let t = 2; return dt => { t -= dt; if (t <= 0) { t = 2 + Math.random() * 5; Math.random() < 0.85 ? SFX.bird() : SFX.crow(); } }; })());
  void birds;
  const addPack = (icon, name, note, n) => { if (!G.pack.some(i => i.name === name)) G.pack.push({ icon, name, note, n }); };
  if (S.stage >= 2) { if (S.stage === 2 && !(G.chest || []).some(i => i && i.icon === "seeds")) addPack("seeds", "Rye seed", "A sack of it, heavy as a child. And a few turnips wrapped in a rag.", 1); addPack("spade", "Henning's spade", "The handle split and bound with twine. It will do."); }

  await wait(0.2);
  const c = card("Part Two: Roots", "VII. Seed Before Frost", 3.4);
  await wait(1.2); fade(0, 2.4); await c;

  if (S.stage === 0) {
    G.lockMove = true; lookAt(sib, 3); sib.facePlayer();
    await say(P.sib, "I walked back down the road at first light. That track we passed, the one with the smoke.");
    await say(YOU(), "The charcoal burner.");
    await say(P.sib, "He'll have seed, or know who does. And he'll want paying. We've nothing but what we can cut.");
    await say(P.sib, "So we take him wood. Six logs from the stack — good dry spruce. And if he asks, we're from Bergedorf. A fire took our uncle's farm.");
    await say(YOU(), "That's nearly true.");
    await say(P.sib, "Nearly true is the best kind of lie. I'll start on the ground by the cabin. Go on.");
    G.lockMove = false; look(null);
    S.stage = 0; persist();
  }

  // ---- the logs, from what is left of the stack ----
  if (S.stage === 0) {
    UI.objective("Take six logs from the stack");
    mark([STACK.x, STACK.z, w.cy + 1]);
    let took = false;
    const it = w.addInteract({ x: STACK.x, y: w.cy + 0.8, z: STACK.z, reach: 2.6, label: "Take six logs", use: () => { took = true; } });
    await until(() => took);
    w.removeInteract(it); FOLEY.fall("logsDrop", null, 0.4);
    pl.carryN = 6; w.setStack(2); UI.carry("Carrying 6 logs");
    S.stage = 1; persist();
  } else if (S.stage === 1) { pl.carryN = 6; w.setStack(2); UI.carry("Carrying 6 logs"); }

  // ---- down the road to the burner's track ----
  if (S.stage === 1) {
    sib.person.setPose("gather");
    UI.objective("Carry the logs to the charcoal burner, down the track with the smoke");
    mark({ x: B.x, z: B.z, y: 1.8 });
    tutor("map2", "", [["J", "the map — his track is on it"]], 6);
    let arrived = false;
    const it = w.addInteract({ x: B.x, y: 1.4 + w.heightAt(B.x, B.z), z: B.z, reach: 3.2, label: "Speak to the charcoal burner", use: () => { arrived = true; } });
    await until(() => arrived);
    w.removeInteract(it); mark(null); UI.objective(null);
    G.lockMove = true; lookAt(henning, 2.5); henning.facePlayer(); henning.lookAtPlayer(true); henning.person.setPose("idle");
    await say("Henning", "Far from anywhere, you are. Nobody comes down this track but the smoke.");
    await say(YOU(), "We're from Bergedorf. Our uncle's farm burned. We're living in the old cabin, at the end of the road.");
    await say("Henning", "The forester's cabin? That burned before I came here. Twenty years it's stood empty.");
    await say("Henning", "Bergedorf, is it.");
    await wait(1.2);
    await say("Henning", "Hm. You've a Hamburg way of talking. Harbour Hamburg.");
    await say(YOU(), "We've wood to trade. Six logs of spruce, dry.");
    await wait(1);
    await say("Henning", "...Rye seed. A sack of it, and a few turnips for the winter. And take the spade — the handle's split, but you can mend a handle.");
    SFX.pickup(); pl.carryN = 0; UI.carry(null);
    addPack("seeds", "Rye seed", "A sack of it, heavy as a child. And a few turnips wrapped in a rag.", 1);
    addPack("spade", "Henning's spade", "The handle split and bound with twine. It will do.");
    await say("Henning", "And listen. A man comes through at Martinmas, buying charcoal for the city. He asks questions, that one.");
    await say("Henning", "When you hear a cart on the road — you keep to the trees. Both of you.");
    await say(YOU(), "Why would you tell us that?");
    await say("Henning", "Because nobody asked me, once.");
    await wait(0.8);
    await say("Henning", "One more thing. That rye won't feed you before next summer, and turnips won't see you through a winter.");
    henning.person.setPose("hold");
    await say("Henning", "Here — my old bow, and a dozen arrows. My shoulder's gone; I can't draw it any more. There's roe in the beeches east of your clearing, and hares out on the ride.");
    await say("Henning", "Get meat in before you dig. Hungry hands dig crooked rows.");
    SFX.pickup(); henning.person.setPose("idle");
    pl.hasBow = true; pl.arrows = 12; w.huntOpen = true; writeSave({ bow: true });
    if (!tipSeen("bowlesson")) { writeSave({ tips: [...((loadSave() || {}).tips || []), "bowlesson"] }); pl.showBow(true); await G.lesson(); }
    G.lockMove = false; look(null); henning.stopFacing(); henning.person.setPose("armsCrossed");
    S.stage = 2; persist();
  }

  // ---- the road home, the bow new on your back: two men waiting on it ----
  if (S.stage === 2 && !S.ambushed && !S.hunted && !S.dug.length) {
    await roadAmbush(w, B);
    S.ambushed = true; persist();
  }

  // ---- the hunt: meat in before the digging ----
  if (S.stage === 2 && !S.hunted && !S.dug.length) {
    await huntForMeat(w, sib);
    S.hunted = true; persist();
  }

  // ---- the field: three strips, dug and sown ----
  if (S.stage === 2) {
    sib.person.setPose("idle");
    const c2 = Math.cos(FIELD.ry), s2 = Math.sin(FIELD.ry);
    const strips = [-2.2, 0, 2.2].map((o, i) => ({ i, x: FIELD.x + o * c2, z: FIELD.z - o * s2 }));
    const soil = [], rows = [];
    const addSoil = st => {
      const y = w.heightAt(st.x, st.z);
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 7), mat(0x3e2e22, { surface: "ground" }));
      m.position.set(st.x, y + 0.02, st.z); m.rotation.y = FIELD.ry; m.receiveShadow = true; w.root.add(m); soil.push(m);
      // furrows along it
      for (const f of [-0.5, 0, 0.5]) { const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 6.8), mat(0x2e2218)); r2.position.set(st.x + f * c2, y + 0.1, st.z - f * s2); r2.rotation.y = FIELD.ry; w.root.add(r2); soil.push(r2); }
    };
    const addRows = st => {
      const y = w.heightAt(st.x, st.z);
      for (const f of [-0.5, 0, 0.5]) for (let k = -3; k <= 3; k += 0.5) {
        const m = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 4), mat(0x6a8a3a, { surface: "needles" }));
        m.position.set(st.x + f * c2 + k * s2, y + 0.14, st.z - f * s2 + k * c2); w.root.add(m); rows.push(m);
      }
    };
    for (const st of strips) { if (S.dug.includes(st.i)) addSoil(st); if (S.sown.includes(st.i)) addRows(st); }
    const outline = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 7.4), new THREE.MeshBasicMaterial({ color: 0xc8962e, transparent: true, opacity: 0.12, depthWrite: false }));
    outline.rotation.set(-Math.PI / 2, 0, FIELD.ry); outline.position.set(FIELD.x, w.heightAt(FIELD.x, FIELD.z) + 0.05, FIELD.z); w.root.add(outline);
    if (!S.dug.length) {
      UI.objective("Go back to the clearing and dig a field beside the cabin");
      mark([FIELD.x, FIELD.z, w.cy + 0.6]);
      await until(() => Math.hypot(pl.pos.x - FIELD.x, pl.pos.z - FIELD.z) < 9);
      G.lockMove = true; lookAt(sib, 2.5); sib.facePlayer();
      await say(P.sib, "He gave us seed? For six logs? ...What did you tell him?");
      await say(YOU(), "Bergedorf. He didn't believe it. He gave us the seed anyway.");
      await say(P.sib, "Then we owe him more than wood. Here — I've marked it out. Three strips, the length of the cabin.");
      G.lockMove = false; look(null);
      tutor("dig", "Hold F and put your weight on the spade. Turn the earth over, all the way down the strip.", [["F", "hold to dig"]]);
    }
    mark(null);
    const its = [];
    for (const st of strips) {
      its.push(w.addInteract({ x: st.x, y: w.heightAt(st.x, st.z) + 0.3, z: st.z, reach: 2.6, hold: 3,
        seg: [st.x - s2 * 3.3, st.z - c2 * 3.3, st.x + s2 * 3.3, st.z + c2 * 3.3],
        label: () => S.dug.includes(st.i) ? "Sow the rye" : "Dig the strip",
        can: () => !S.sown.includes(st.i),
        onHoldTick: (dt, t) => { if (Math.floor(t * 2.4) !== Math.floor((t - dt) * 2.4)) S.dug.includes(st.i) ? FOLEY.strike("sow", null, 0.32) : SFX.dig(); },   // (a spade, or the seed cast — not a hammer, nor something picked up)
        use: () => {
          if (!S.dug.includes(st.i)) { S.dug.push(st.i); addSoil(st); SFX.dig(); }
          else { S.sown.push(st.i); addRows(st); FOLEY.strike("sow", null, 0.32); if (S.sown.length === 1) bark(P.sib, "Not too deep. A thumb's depth, and cover it over. Father sowed his window box like that every spring."); }
          persist();
        } }));
    }
    const lines = [[1, "Keep going. My back's already telling me what it thinks of farming."], [2, "One more. And then we'll have a field. A field!"]];
    const done = onFrame(() => {
      const n = S.dug.length;
      while (lines.length && n >= lines[0][0]) { const [, t] = lines.shift(); bark(P.sib, t); }
      const left = 3 - S.dug.length, unsown = 3 - S.sown.length;
      UI.objective(left > 0 ? `Dig the field — ${3 - left} of 3 strips turned` : unsown > 0 ? `Sow the rye — ${3 - unsown} of 3 strips sown` : null);
    });
    await until(() => S.sown.length >= 3);
    done(); its.forEach(i => w.removeInteract(i)); w.root.remove(outline);
    if (G.pack.some(i => i.icon === "seeds")) {
      bark(P.sib, "That's the field sown. Put what's left of the seed in the chest in the cabin — we'll want it in spring.", 5);
      await stowInChest(w, "seeds", "Put the rest of the seed in the chest in the cabin");
    }
    S.stage = 3; persist();
  }

  // ---- evening ----
  UI.objective(null); G.lockMove = true;
  await fade(1, 1.8);
  setAtmo("dusk");
  pl.place(FIRE.x - 1.9, FIRE.z + 0.3, Math.PI / 2 - 0.25);
  sib.path = []; sib.person.sitting = 1; sib.person.setPose("sit"); sib.place(FIRE.x + 1.9, FIRE.z + 0.4, -Math.PI / 2); sib.faceTo(FIRE.x, FIRE.z);
  pl.seated = true; w.lightFire(true); SFX.fireLoop(true); G.bugs.setKind("fireflies");
  look(new THREE.Vector3(FIRE.x, w.cy + 0.8, FIRE.z), 3);
  AUDIO.music("hope");
  await fade(0, 2);
  await wait(1.2);
  await say(P.sib, "He knew. About Hamburg. He knew and he gave us seed.");
  await say(YOU(), "He said nobody asked him, once. I don't know what he meant.");
  await say(P.sib, "I think he meant he was someone's, once. Like us.");
  await wait(1.2);
  await say(P.sib, "Martinmas. A man with a cart, asking questions. That's six weeks.");
  await say(YOU(), "Then in six weeks, we keep to the trees.");
  await wait(1.5);
  await bedtime(w, sib);
  SFX.fireLoop(false); SFX.insectLoop(false);
  writeSave({ unlocked: 8, finishedCh7: true });
  await narrate("The rye came up green in three weeks, in three crooked rows.", 4);
  await narrate("And on Martinmas, a cart came up the road.", 3.5);
  return startChapter(8);
}

// ---------------------------------------------------------------------------
//  hunting with Henning's bow, in the deer ride east of the clearing
// ---------------------------------------------------------------------------
// into the chest: into the cabin, open the chest, put the thing in it
async function stowInChest(w, icon, objective) {
  if (!G.pack.some(i => i.icon === icon)) return;
  const f = (w.furniture || []).find(x => x.type === "chest");
  UI.objective(objective);
  if (f) { const [x, z] = w.cabinToWorld(f.lx, f.lz); mark([x, z, w.cabinY + 0.9]); }
  tutor("chest", "F at the chest opens it. Click a thing to put it in, and click it again to take it out.", [["F", "open the chest"]], 6);
  await until(() => !G.pack.some(i => i.icon === icon));
  mark(null); UI.objective(null);
}
// ON THE ROAD HOME FROM THE BURNER'S, Henning's bow on your back: two men step out onto the road ahead, and they've
// seen you. You've a dozen arrows and the length of the road to use them; let them reach you and it's the axe.
// Put down, you come to in the ditch, robbed — and the story goes on.
async function roadAmbush(w, B) {
  const pl = G.player, road = w.road;
  // (the place: the road a little under halfway home from the burner's track, the men some forty paces on from where
  //  you first see them — far enough to shoot, near enough to hit)
  const nearest = (x, z) => { let bi = 0, bd = Infinity; road.forEach((p, i) => { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; bi = i; } }); return bi; };
  const iB = nearest(B.x, B.z), iC = nearest(CLEARING.x, CLEARING.z), step = Math.sign(iC - iB) || 1;
  const along = (i0, m) => { let i = i0, d = 0; while (d < m && i + step >= 0 && i + step < road.length && i !== iC) { d += Math.hypot(road[i + step].x - road[i].x, road[i + step].z - road[i].z); i += step; } return i; };
  const iSee = iB + Math.round((iC - iB) * 0.42), iMen = along(iSee, 38);           // (the road's points are evenly spaced)
  const at = road[iSee], men = road[iMen], next = road[Math.min(road.length - 1, Math.max(0, iMen + step))];
  // (already home — a game taken up again at the clearing — and the road's behind you: no one waits on it)
  const toHome = (x, z) => Math.hypot(x - CLEARING.x, z - CLEARING.z);
  if (toHome(pl.pos.x, pl.pos.z) < toHome(men.x, men.z)) return;
  UI.objective("Take the seed home to the clearing");
  mark([CLEARING.x, CLEARING.z, w.cy + 1]);
  // (or home by another way, through the trees: then they missed you)
  await until(() => (Math.hypot(pl.pos.x - men.x, pl.pos.z - men.z) < 46 && Math.hypot(pl.pos.x - B.x, pl.pos.z - B.z) > 30) || toHome(pl.pos.x, pl.pos.z) < CLEARING.r);
  mark(null);
  if (toHome(pl.pos.x, pl.pos.z) < CLEARING.r) return;
  // (they step out of the trees onto the road, one either side of it)
  const owner = { band: [], fire: null, holds: () => true, wakeText: "Two men on the road ahead — and they've seen you. Shoot!", onDown: () => {} };
  const hunt = new Hunt(w, { x: men.x, z: men.z, r: 1 });
  const ax = next.z - men.z, az = -(next.x - men.x), al = Math.hypot(ax, az) || 1;
  for (const i of [0, 1]) {
    const side = i ? 1.6 : -1.6, b = new Bandit(owner, men.x + ax / al * side, men.z + az / al * side, i);
    b.hp = 45;                                                      // (two arrows in the body, or one in the head)
    b.a.faceTo(pl.pos.x, pl.pos.z); owner.band.push(b);
  }
  const ticks = onFrame(dt => { for (const b of owner.band) b.tick(dt); });
  bark(YOU(), "...Two men on the road. Not travellers. They've seen me.", 3.2);
  await wait(1.2);
  owner.band[0].wake();
  if (pl.hasBow && !pl.bow) pl.showBow(true);
  UI.objective(`Two men on the road, coming for you — shoot them before they reach you (${pl.arrows || 0} arrow${(pl.arrows || 0) === 1 ? "" : "s"})`);
  const swingWas = G.onSwing, downedWas = G.onDowned;
  let beaten = false;
  G.onSwing = () => swingAt(owner.band, pl);
  G.onDowned = () => { beaten = true; };
  await until(() => beaten || owner.band.every(b => b.down));
  G.onSwing = swingWas; G.onDowned = downedWas;
  ticks(); UI.objective(null);
  if (beaten) {
    // (put down: they go through your pack, and leave you in the ditch)
    await fade(1, 1.2);
    for (const b of owner.band) b.remove(); owner.band = [];
    hunt.stop();
    G.downed = false; G.health = Math.max(G.health || 0, 0.35); G.stamina = 0.5;
    pl.place(at.x + 2.2, at.z + 1.2, pl.yaw);
    const turnips = G.pack.find(i => i.icon === "seeds"); if (turnips) turnips.note = "A sack of rye seed. The turnips are gone — taken on the road.";
    await fade(0, 1.6);
    await narrate("I came to in the ditch. They'd taken the turnips and left the seed. What would a thief do with seed?", 5);
  } else {
    await wait(1.4);
    await say(YOU(), "Two of them. On the road to our door.");
    // (your arrows gathered up again, from the road and from them, before you go on)
    const back = hunt.arrows.length;
    for (const b of owner.band) b.remove(); owner.band = [];
    hunt.stop();
    if (back) { pl.arrows = (pl.arrows || 0) + back; UI.hint(`You gather up your arrows — ${back} of them. ${pl.arrows} in the quiver.`, 3.5); }
  }
  UI.objective("Take the seed home to the clearing");
}

async function huntForMeat(w, sib) {
  const pl = G.player, NEED = 3;          // three beasts brought down and dressed, whatever each gives
  let meat = 0, kills = 0, first = true;
  const hunt = new Hunt(w, HUNT, {
    onDown: a => bark(YOU(), a.kind === "deer" ? "...Down. Go to it — hold F to dress it." : "Got it. Hold F to take it.", 3),
    onDress: (a, m) => {
      meat += m; kills++; FOLEY.packIn(0.4);
      if (kills < NEED) bark(YOU(), ["One.", "Two. One more."][kills - 1] || "", 2.2);
      const have = G.pack.find(i => i.icon === "meat");
      if (have) have.n = (have.n || 1) + m; else G.pack.push({ icon: "meat", name: "Meat", note: "Venison and hare, wrapped in a bit of sacking.", n: m });
      if (first) { first = false; bark(P.sib, "(from the clearing) Was that you? Tell me that was you!", 3.5); }
    } });
  hunt.spawn("deer", 3); hunt.spawn("hare", 4);
  // back to the clearing first, where they are waiting: they only see the bow when you get there
  if (Math.hypot(pl.pos.x - sib.pos.x, pl.pos.z - sib.pos.z) > 5) {
    UI.objective(`Take the seed back to your ${P.sibLower} at the clearing`);
    mark(sib);
    await until(() => Math.hypot(pl.pos.x - sib.pos.x, pl.pos.z - sib.pos.z) < 4);
    mark(null);
  }
  pl.showBow(true);
  G.lockMove = true; lookAt(sib, 2.5); sib.facePlayer();
  await say(P.sib, "A bow? He gave you a bow?");
  await say(P.sib, "Then go on — east, into the beeches. I'll start marking out the field.");
  G.lockMove = false; look(null);
  tutor("bow", "Creep up on them — crouch, and don't run; they hear a runner a long way off. Draw, and let go.", [["Hold right-click", "draw — and look closer"], ["Release", "loose"], ["C", "crouch"], ["F", "pull an arrow out"]], 10);
  const obj = onFrame(() => {
    const inRide = Math.hypot(pl.pos.x - HUNT.x, pl.pos.z - HUNT.z) < HUNT.r;
    UI.objective(kills >= NEED ? "" : `Hunt in the deer ride — ${kills} of ${NEED} animals${pl.arrows <= 3 ? ` · ${pl.arrows} arrow${pl.arrows === 1 ? "" : "s"} left` : ""}`);
    // the way there, and then the kill to dress; the living you find for yourself
    const down = hunt.animals.find(a => !a.alive);
    mark(down ? [down.pos.x, down.pos.z, down.pos.y + 0.8] : !inRide ? [HUNT.x, HUNT.z, w.heightAt(HUNT.x, HUNT.z) + 1.5] : null);
    // no arrows in the quiver and none left to pull out: the ones that flew into the thicket are found again
    if (!pl.arrows && !hunt.arrows.some(a => !a.in)) { pl.arrows = 6; bark(YOU(), "(searching the undergrowth) ...There's six of them.", 3); }
    // more beasts wander in when the ride is empty
    if (hunt.animals.filter(a => a.alive).length < 2) hunt.spawn(Math.random() < 0.5 ? "deer" : "hare", 1);
  });
  await until(() => kills >= NEED);
  obj(); mark(null); UI.objective(null);
  await wait(1);
  UI.objective("Take the meat back to the cabin");
  mark(sib);
  await until(() => Math.hypot(pl.pos.x - sib.pos.x, pl.pos.z - sib.pos.z) < 3.5);
  mark(null); UI.objective(null);
  G.lockMove = true; lookAt(sib, 2.5); sib.facePlayer();
  await say(P.sib, "Meat. Real meat. When did we last —");
  await say(P.sib, "We'll smoke it over the fire; it'll keep for weeks. Henning's a better friend than he lets on.");
  await say(P.sib, "Put it in the chest in the cabin for now. Out of reach of the foxes.");
  G.lockMove = false; look(null);
  pl.showBow(false);
  hunt.stop();
  await stowInChest(w, "meat", "Put the meat in the chest in the cabin");
}

// ---------------------------------------------------------------------------
//  the homestead as it stands, for every chapter after the seed is sown
// ---------------------------------------------------------------------------
// growth: 0 bare earth, 1 green shoots, 2 knee-high, 3 ripe and gold
function homestead(w, { stack = 6, growth = 1 } = {}) {
  w.showCabin(); w.setStack(stack); w.openTracks.add(3);
  // the old axe is yours now: on you, put away (1 takes it out), and no longer in the block
  if (w.blockAxe) w.blockAxe.visible = false;
  if (!G.player.axe) G.player.hasAxe = true;
  for (const i of ((loadSave() || {}).clearing || {}).felled || []) { const t = w.fellable[i]; if (t) { t.state = "gone"; t.g.visible = false; t.col.disabled = true; stump(w, t); } }
  const c = Math.cos(FIELD.ry), sn = Math.sin(FIELD.ry);
  const field = new THREE.Group(); w.root.add(field);
  const H = [0.12, 0.12, 0.45, 0.95][growth], C = [0x6a8a3a, 0x6a8a3a, 0x7a9a3e, 0xc8a850][growth];
  for (const o of [-2.2, 0, 2.2]) {
    const x = FIELD.x + o * c, z = FIELD.z - o * sn, y = w.heightAt(x, z);
    const soil = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 7), mat(0x3e2e22, { surface: "ground" }));
    soil.position.set(x, y + 0.02, z); soil.rotation.y = FIELD.ry; soil.receiveShadow = true; field.add(soil);
    if (growth > 0) for (const f of [-0.5, 0, 0.5]) for (let k = -3; k <= 3; k += growth > 1 ? 0.3 : 0.5) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(growth > 1 ? 0.05 : 0.03, H, 4), mat(C, { surface: "needles" }));
      m.position.set(x + f * c + k * sn, y + 0.08 + H / 2, z - f * sn + k * c); m.rotation.z = (Math.random() - 0.5) * 0.2; field.add(m);
    }
  }
  return field;
}
// ---- the end of a day: into the cabin, and to bed, instead of sleeping out by the fire ----
// Your brother or sister goes in first; you follow when you're ready. Resolves once you lie down.
async function bedtime(w, sib, { line = null } = {}) {
  const pl = G.player;
  G.lockMove = false; pl.seated = false; look(null);
  w.setCabinDoor(true);
  if (sib) {
    sib.path = []; sib.stopFollow(); sib.person.sitting = 0; sib.person.setPose("idle");
    if (line) bark(P.sib, line, 3.5);
    const b = w.bedSpot(1);
    if (b) sib.walkTo(b.x, b.z, 1.2).then(() => { if (sib.root.parent) lieOn(sib, b); });
  }
  const bed = w.bedSpot(0);
  UI.objective("Go to bed in the cabin");
  const pointer = onFrame(() => mark(w.insideCabin(pl.pos.x, pl.pos.z) ? [bed.x, bed.z, bed.y + 0.6] : (() => { const [x, z] = w.cabinToWorld(0, 3.3); return [x, z, w.cy + 1.6]; })()));
  tutor("bed", "The day's done. Go in and lie down — F at the bed.", [["F", "go to bed"]]);
  let slept = false;
  w.onSleep = { label: "Go to bed", use: () => { slept = true; } };
  await until(() => slept);
  w.onSleep = null; pointer(); mark(null); UI.objective(null);
  G.lockMove = true;
  await fade(1, 2);
  // lie down: the eye drops to the pallet
  pl.place(bed.x, bed.z, bed.ry); pl.pitch = 0.6;
  if (sib) { const b = w.bedSpot(1); if (b) { sib.path = []; lieOn(sib, b); } }
}

// the fence of trees round the clearing's south edge, where two people could lie hidden
const HIDE = { x: 35, z: -343 }, SIBHIDE = { x: 44, z: -339 };
const TIPS_WOODS = ["Get into the trees and crouch with C. His lantern only reaches so far.", "Keep a trunk between you and the lantern.", "Don't move while he looks your way. Wait for him to turn.", "Crouched, you can only be seen close to."];

// ===========================================================================
//  VIII. MARTINMAS
// ===========================================================================
const KESSLER = { model: "townsman", name: "The charcoal buyer", coat: 0x4a4a52, legs: 0x2a2a2e, hat: "hat", hatColor: 0x1e1a18, seed: 88 };
async function ch8(w, opts = {}) {
  setAtmo("dusk"); G.bugs.setKind(null);
  AUDIO.music(null); AUDIO.wind(true, 0.5);
  const pl = G.player;
  homestead(w, { stack: 6, growth: 1 });
  w.lightFire(true);
  pl.place(BLOCK.x - 1.2, BLOCK.z + 1, -Math.PI / 2);
  const sib = spawn(LOOKS[G.who === "brother" ? "sister" : "brother"], FIELD.x + 1.5, FIELD.z + 4, Math.PI);
  sib.person.setPose("gather");
  // his cart, left where the road meets the clearing
  const cartB = new Builder(); PROPS.cart(cartB, 29.2, -283, 0.2); const cart = cartB.build(); cart.position.y = w.heightAt(29.2, -283); cart.visible = false; w.root.add(cart);

  if (!opts.retry) {
    await wait(0.2);
    const c = card("Martinmas", "VIII. Martinmas", 3.2);
    await wait(1.2); fade(0, 2.4); await c;
    await wait(2.5);
    AUDIO.cart(0.25);
    await wait(1.4);
    sib.person.setPose("idle");
    G.lockMove = true; lookAt(sib, 3); sib.facePlayer();
    await say(P.sib, "Listen.");
    AUDIO.cart(0.35);
    await wait(1.2);
    await say(P.sib, "A cart. On the road — coming this way. It's Martinmas. Henning said.");
    await say(P.sib, "Put the fire out — kick earth over it. Then into the trees on the far side, and keep low. Don't move till he's gone.");
    G.lockMove = false; look(null);
  } else { fade(0, 1); }

  // ---- the fire out ----
  UI.objective("Put the fire out");
  mark([FIRE.x, FIRE.z, w.cy + 0.6]);
  let out = false;
  const fi = w.addInteract({ x: FIRE.x, y: w.cy + 0.5, z: FIRE.z, reach: 2.4, hold: 1.4, label: "Kick earth over the fire",
    onHoldTick: (dt, t) => { if (Math.floor(t * 3) !== Math.floor((t - dt) * 3)) FOLEY.strike("kickEarth", null, 0.6); }, use: () => { out = true; } });   // (a boot's worth of earth on the embers: not a spade)
  await until(() => out);
  w.removeInteract(fi); w.lightFire(false);
  // ---- into the trees ----
  UI.objective("Hide in the trees on the far side and crouch (C) — keep out of the lantern light");
  G.tension = 0.8;
  mark([HIDE.x, HIDE.z, w.cy + 0.8]);
  sib.stopFollow(); sib.walkTo(SIBHIDE.x, SIBHIDE.z, 2.4);
  tutor("hide", "", [["C", "crouch — only seen close to"], ["M", "keep the mouse"]], 7);
  const t0 = G.time;
  // (right in among the trees, not at their edge: he comes and looks from the clearing side)
  await until(() => Math.hypot(pl.pos.x - HIDE.x, pl.pos.z - HIDE.z) < 2.5 || G.time - t0 > 35);
  mark(null);
  UI.objective("Stay crouched and hidden until he goes");
  // ---- the charcoal buyer ----
  cart.visible = true;
  const door = [CABIN.x + Math.sin(CABIN.ry) * 4, CABIN.z + Math.cos(CABIN.ry) * 4];
  const route = [[30.5, -289], [31, -298], door, [FIELD.x + 2.5, FIELD.z + 1], [FIRE.x + 1.2, FIRE.z - 0.5], [STACK.x + 1.5, STACK.z + 1.5], [HIDE.x - 1, HIDE.z + 12], [31, -298], [30, -284]];
  const remarks = { 2: "Empty, I was told. Somebody's mended it, though.", 3: "Rye. Somebody has sown rye.", 4: "...Still warm.", 5: "Fresh-cut, this.", 6: "And where would I go, if I'd a cabin to hide from? ...The trees." };
  let creak = 0;
  const k = new Watchman(w, 88, route, { look: KESSLER, once: true, wait: 2.4, speed: 1.5, range: 22, crouchDiv: 3, light: w.lightPool[1],
    lines: ["Who's there?", "Someone there? Come out — I don't bite.", "Hm. A fox, is it?"],
    onArrive: i => { if (remarks[i]) bark("The charcoal buyer", remarks[i], 3.2); if (i === 6) { k.sweep = 0.9; k.baseYaw = Math.atan2(HIDE.x - k.a.pos.x, HIDE.z - k.a.pos.z); k.pause = 5; } else k.sweep = 0; } });
  let caught = false;
  const watch = onFrame(dt => {
    UI.eye(Math.min(1, k.sus));
    if (k.sus > 1 && !caught) caught = true;
    creak -= dt; if (creak <= 0 && k.i < 2) { creak = 2.6; AUDIO.cart(clamp(0.4 - Math.hypot(k.a.pos.x - pl.pos.x, k.a.pos.z - pl.pos.z) / 80, 0.05, 0.4)); }
  });
  const ok = await Promise.race([until(() => k.done).then(() => true), until(() => caught).then(() => false)]);
  G.tension = 0;
  watch(); UI.eye(0);
  if (!ok) {
    G.lockMove = true;
    bark("The charcoal buyer", "There. Two of you. Just as they said.", 2.5);
    await wait(1.4);
    G.sneakEase = Math.max(0.6, (G.sneakEase || 1) - 0.1);   // (caught again: the next try a little kinder)
    await caughtScreen(TIPS_WOODS);
    return startChapter(8, { retry: true });
  }
  k.a.remove(); cart.visible = false; G.sneakEase = undefined;
  UI.objective(null);
  await wait(2);
  sib.walkTo(pl.pos.x + 1.2, pl.pos.z + 0.8, 1.4);
  await wait(2.2);
  G.lockMove = true; lookAt(sib, 2.5); sib.facePlayer();
  await say(P.sib, "He counted everything. The cabin, the rye, the stack. Like a bailiff.");
  await say(YOU(), "He said 'somebody'. He didn't say who.");
  await say(P.sib, "Not yet.");
  G.lockMove = false; look(null);

  // ---- night: Henning comes up the road ----
  await fade(1, 2);
  setAtmo("firelight"); w.lightFire(true); SFX.fireLoop(true);
  pl.place(FIRE.x - 1.9, FIRE.z + 0.3, Math.PI / 2 - 0.25); pl.seated = true;
  sib.path = []; sib.person.sitting = 1; sib.person.setPose("sit"); sib.place(FIRE.x + 1.9, FIRE.z + 0.4, -Math.PI / 2); sib.faceTo(FIRE.x, FIRE.z);
  // (stood round the fire to your left, so you see him past it and not through it — the flames at the edge of the frame)
  const henning = spawn(HENNING, FIRE.x - 1.3, FIRE.z - 2.7, 0);
  henning.faceTo(FIRE.x, FIRE.z);
  look(new THREE.Vector3(henning.pos.x, w.cy + 1.5, henning.pos.z), 2);
  await fade(0, 2);
  await wait(1);
  await say("Henning", "His name's Kessler. He buys charcoal for the smiths in Hamburg, and he sells what he hears to whoever pays for it.");
  await say("Henning", "This year he asked about two children from the harbour. A grain merchant's two. There's money on them, he said.");
  await say(YOU(), "What did you tell him?");
  await say("Henning", "I told him the forester's cabin is empty. It is — as far as I know.");
  await wait(1);
  await say("Henning", "Now listen. Winter will be hard; the geese went over early. Get wood in — more than you think. And chink those walls with moss, or the wind will walk straight in and sit by your fire.");
  await say(P.sib, "Why do you help us?");
  await say("Henning", "I had a daughter. She'd be your age.");
  await wait(1.5);
  // he goes back down the road in the dark, and you go in
  { const r0 = w.road[w.road.length - 30]; henning.walkTo(r0.x, r0.z, 1.1).then(() => henning.remove()); }
  await bedtime(w, sib, { line: "Bed. Before I start thinking about Kessler." });
  SFX.fireLoop(false); AUDIO.wind(false);
  writeSave({ unlocked: 9 });
  await narrate("Kessler did not come back. The snow came nine days after Martinmas.", 4.5);
  return startChapter(9);
}

// ===========================================================================
//  IX. THE FIRST WINTER
// ===========================================================================
async function ch9(w, opts = {}) {
  setAtmo("snowday"); G.bugs.setKind(null);
  AUDIO.music("woods"); AUDIO.wind(true, 0.9);
  const pl = G.player;
  const saved = (loadSave() || {}).winter || {};
  const S = { stack: saved.stack ?? 12, wood: saved.wood || 0, moss: saved.moss || [], chinked: !!saved.chinked };
  const persist = () => writeSave({ winter: { ...S } });
  homestead(w, { stack: S.stack, growth: 1 });
  w.setSnow(1, 0.35);
  pl.place(CABIN.x + Math.sin(CABIN.ry) * 4.5, CABIN.z + Math.cos(CABIN.ry) * 4.5, CABIN.ry + Math.PI);
  const sib = spawn(LOOKS[G.who === "brother" ? "sister" : "brother"], FIRE.x + 1.4, FIRE.z + 0.6, -Math.PI / 2);
  // split firewood, stacked against the cabin
  const pile = new THREE.Group(); w.root.add(pile);
  const setPile = n => {
    pile.clear(); if (!n) return;
    const b = new Builder(), c = Math.cos(CABIN.ry), sn = Math.sin(CABIN.ry);
    const px = CABIN.x + 3.3 * c, pz = CABIN.z - 3.3 * sn;
    for (let i = 0; i < n; i++) { const row = Math.floor(i / 4), col = i % 4; addBillet(b, 0.1, 0.84 + (i * 37 % 11) * 0.008, px + (col - 1.5) * 0.22 * sn, w.cy + 0.1 + row * 0.19, pz + (col - 1.5) * 0.22 * c, Math.PI / 2, CABIN.ry, 0, i * 5 + row); }
    pile.add(b.build(BILLET_MAT));
  };
  setPile(S.wood);
  // moss under the snow on the rocks round the edge
  const MOSS = [0.4, 1.3, 2.2, 3.4, 4.3, 5.4].map((a, i) => ({ i, x: CLEARING.x + Math.cos(a) * 19, z: CLEARING.z + Math.sin(a) * 19 }));
  const mossObjs = {};
  for (const m of MOSS) {
    // the rock stays where it is; only the moss comes away
    const y = w.heightAt(m.x, m.z), rock = new Builder();
    rock.add(rockGeo(0.7), 0x6a665e, m.x, y + 0.2, m.z, 0.3, m.i, 0.2, 1.3, 0.6, 1.1, 0.06);
    w.root.add(rock.build(MAT.rough));
    if (S.moss.includes(m.i)) continue;
    const b = new Builder();
    b.add(new THREE.SphereGeometry(0.4, 8, 6), 0x4e6a30, m.x + 0.3, y + 0.5, m.z, 0, 0, 0, 1.2, 0.35, 1, 0.1);
    const o = b.build(MAT.rough); w.root.add(o); mossObjs[m.i] = o;
  }

  if (!opts.night) {
    await wait(0.2);
    const c = card("Nine days after Martinmas", "IX. The First Winter", 3.2);
    await wait(1.2); fade(0, 2.4); await c;
    if (!S.wood && !S.moss.length) {
      G.lockMove = true; lookAt(sib, 3); sib.facePlayer();
      await say(P.sib, "Henning was right. Look at it.");
      await say(P.sib, "We need firewood — a lot of it. Split what's left on the stack, at the block.");
      await say(P.sib, "And the walls. The wind comes through the gaps between the logs like they aren't there. There's moss on the rocks round the edge, under the snow. Stuff it into the chinks.");
      G.lockMove = false; look(null);
      tutor("split", "Put your back into it. Each log splits in two, and each half is an hour of warmth.", [["F", "hold at the block to split a log"]]);
    }
    const its = [];
    its.push(w.addInteract({ x: BLOCK.x, y: w.cy + 0.9, z: BLOCK.z, reach: 2.4, hold: 2.2, label: () => `Split a log (${S.stack} on the stack)`, can: () => S.stack > 0 && S.wood < 12,
      onHoldTick: (dt, t) => { if (Math.floor(t * 1.4) !== Math.floor((t - dt) * 1.4)) SFX.chop(); },
      use: () => { S.stack--; S.wood = Math.min(12, S.wood + 2); w.setStack(S.stack); setPile(S.wood); FOLEY.fall("logsDrop", null, 0.4); persist(); } }));
    for (const m of MOSS) {
      if (S.moss.includes(m.i)) continue;
      const it = w.addInteract({ x: m.x, y: w.heightAt(m.x, m.z) + 0.5, z: m.z, reach: 2.4, hold: 1, label: "Pull the moss from under the snow",
        use: () => { S.moss.push(m.i); w.root.remove(mossObjs[m.i]); w.removeInteract(it); FOLEY.strike("moss", null, 0.32); persist(); if (S.moss.length === 1) bark(P.sib, "Frozen stiff, but it'll soften by the fire."); } });
      its.push(it);
    }
    const door = [CABIN.x + Math.sin(CABIN.ry) * 3.4, CABIN.z + Math.cos(CABIN.ry) * 3.4];
    its.push(w.addInteract({ x: door[0], y: w.cy + 1.2, z: door[1], reach: 3, hold: 4, label: "Chink the walls with moss", can: () => S.moss.length >= 6 && !S.chinked,
      onHoldTick: (dt, t) => { if (Math.floor(t * 2) !== Math.floor((t - dt) * 2)) FOLEY.strike("chink", null, 0.3); },   // (moss pushed into the gaps between the logs)
      use: () => { S.chinked = true; persist(); bark(P.sib, "Listen. You can't hear the wind in the walls now."); } }));
    let mossTold = false;
    const obj = onFrame(() => {
      const parts = [];
      if (S.wood < 12 && S.stack > 0) parts.push(`Split firewood — ${S.wood} of 12`);
      if (!S.chinked) parts.push(S.moss.length < 6 ? `Gather moss from the rocks — ${S.moss.length} of 6` : "Chink the cabin walls with the moss");
      UI.objective(parts.join(" · "));
      // point the way: the block first, then the nearest moss, then the wall
      if (S.wood < 12 && S.stack > 0) mark([BLOCK.x, BLOCK.z, w.cy + 1.2]);
      else if (S.moss.length < 6) {
        let best = null, bd = Infinity;
        for (const m of MOSS) if (!S.moss.includes(m.i)) { const d = Math.hypot(m.x - pl.pos.x, m.z - pl.pos.z); if (d < bd) { bd = d; best = m; } }
        mark(best ? [best.x, best.z, w.heightAt(best.x, best.z) + 1.2] : null);
      } else if (!S.chinked) mark([door[0], door[1], w.cy + 1.6]);
      else mark(null);
      if (S.wood >= 12 && !S.moss.length && !mossTold) { mossTold = true; tutor("moss", "Enough wood. Now the walls — there's moss on the rocks round the edge of the clearing.", [["F", "hold at a mossy rock"]]); }
    });
    await until(() => (S.wood >= 12 || S.stack <= 0) && S.chinked);
    obj(); its.forEach(i => w.removeInteract(i));
    UI.objective(null); mark(null);
    await wait(1.5);
    bark(P.sib, "Look at the sky. Get inside — it's coming.", 3);
    await wait(3);
  }

  // ---- the blizzard night: shut in the cabin, keep the hearth alive until dawn ----
  G.lockMove = true;
  await fade(1, 2);
  setAtmo("snownight"); w.setSnow(1, 1); AUDIO.wind(true, 1.5); SFX.fireLoop(true);
  w.lightFire(false); w.lightHearth(true); w.setCabinDoor(false, true);
  let fire = 0.8, wood = 18, night = 0;      // (the twelve you split, and six kept dry under the bench)
  const DAWN = 85;
  setPile(wood);
  // the split wood came in with you, stacked by the hearth
  const [hx, hz] = w.cabinToWorld(-1.2, -2.1), [ix, iz] = w.cabinToWorld(-0.2, -0.9);
  const inPile = new THREE.Group(); w.root.add(inPile);
  const setInPile = n => {
    inPile.clear(); if (!n) return;
    const b = new Builder(), [px, pz] = w.cabinToWorld(0.3, -2.46);   // (along the back wall, beside the hearth)
    for (let i = 0; i < n; i++) { const row = Math.floor(i / 4), col = i % 4; addBillet(b, 0.1, 0.66 + (i * 37 % 11) * 0.007, px + (col - 1.5) * 0.21 * Math.cos(CABIN.ry), w.cabinY + 0.17 + row * 0.19, pz - (col - 1.5) * 0.21 * Math.sin(CABIN.ry), Math.PI / 2, CABIN.ry, 0, i * 5 + row); }
    inPile.add(b.build(BILLET_MAT));
  };
  setInPile(wood);
  pl.place(ix, iz, Math.atan2(-(hx - ix), -(hz - iz))); pl.pitch = -0.3;   // (looking down into the fire, not at the chimney breast)
  const sb = w.bedSpot(1);
  sib.path = []; sib.person.sitting = 1; sib.person.setPose("grieve"); sib.place(sb.x, sb.z); sib.faceTo(hx, hz);
  await fade(0, 2);
  G.lockMove = false;
  tutor("feed", "Don't let it go out. Feed it before it's embers — not after.", [["F", "feed the hearth"]]);
  const feed = w.addInteract({ x: hx, y: w.cabinY + 0.6, z: hz, reach: 2.4, label: () => `Feed the fire (${wood} split logs)`, can: () => wood > 0,
    use: () => { wood--; fire = Math.min(1, fire + 0.32); setPile(wood); setInPile(wood); FOLEY.fall("logsDrop", null, 0.3); } });
  const lines = [[12, "I can't feel my feet."], [30, "Tell me about the harbour. Anything. The smell of it."], [50, "Father used to say the winter's longest just before it turns."], [70, "It's getting lighter. Isn't it? Say it is."]];
  let gust = 6, failed = false;
  const tick = onFrame(dt => {
    night += dt;
    gust -= dt; let drop = 0.043 * dt;
    if (gust <= 0) { gust = 5 + Math.random() * 7; drop += 0.08; }
    fire = Math.max(0, fire - drop);
    w.setHearth(fire);
    while (lines.length && night > lines[0][0]) bark(P.sib, lines.shift()[1], 3.5);
    const left = Math.max(0, DAWN - night);
    UI.objective(`Keep the fire alive until dawn — ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")} · fire ${Math.round(fire * 100)}%`);
    if (fire <= 0.001) failed = true;
  });
  await until(() => failed || night >= DAWN);
  tick(); w.removeInteract(feed); UI.objective(null);
  if (failed) {
    G.lockMove = true;
    await fade(1, 2);
    await narrate("The fire went out. The cold came in, and it did not leave.", 4);
    writeSave({ winter: { ...S, wood: 12 } });
    return startChapter(9, { night: true });
  }
  // ---- dawn ----
  G.lockMove = true;
  setAtmo("snowday"); w.setSnow(1, 0.1); AUDIO.wind(true, 0.4);
  look(new THREE.Vector3(sib.pos.x, w.cy + 1.1, sib.pos.z), 2);
  await wait(1.5);
  await say(P.sib, "...It's light.");
  await say(YOU(), "It's light.");
  await wait(1.5);
  await fade(1, 3);
  SFX.fireLoop(false); AUDIO.wind(false);
  writeSave({ unlocked: 10, winter: { ...S, done: true } });
  await narrate("It was a long winter. We ate the turnips, and then we ate less.", 4.5);
  await narrate("But when the snow went, we were still there. And so was the rye.", 4.5);
  return startChapter(10);
}

// ---------------------------------------------------------------------------
//  the settlement, carried from chapter to chapter
// ---------------------------------------------------------------------------
function loadTown() {
  const s = loadSave() || {};
  const t = s.town || { store: (s.winter && s.winter.stack) ?? 6, rye: 30, people: [], felled: [], logs: [],
    // the first field, the one they dug with Henning's spade
    buildings: [{ type: "field", x: FIELD.x, z: FIELD.z, ry: FIELD.ry, dug: 3, sown: true, growth: 2, done: true }] };
  // the felled ring from the cabin's rebuilding carries over
  if (!s.town) for (const i of (s.clearing || {}).felled || []) t.felled.push({ i, day: -99 });
  return t;
}
// the cave's mouth: the steepest bit of hillside a good way out, off the roads, facing back towards the clearing
// the cave: at the end of one of the forks off the road (the woods know which) — a track that used to peter out in
// the trees now leads to it
function caveMouthSpot(w) { return w.caveBranch(); }
function startTown(w, unlocked, needed = []) {
  const S = loadTown();
  const town = new Town(w, S, () => writeSave({ town: S }), { keepClear: [[FIELD.x, FIELD.z, 5]] });
  town.unlocked = new Set([...unlocked, "path"]);           // (paths can always be laid)
  // what hasn't been researched can't be built — except what the chapter itself asks for, which it teaches
  town.researchGates = true;
  for (const k of needed) { const g = BUILD_GATES[k]; if (g && !town.knows(g)) S.tech.done.push(g); }
  G.town = town;
  w.showCabin(); w.openTracks.add(3);
  w.setFurniture(S.furniture || null);
  if ((S.homeTier || 1) >= 2) w.setHomeTier(S.homeTier);
  G.player.giveAxe(true); if (w.blockAxe) w.blockAxe.visible = false;
  // the caves, and their mouth in a hillside out in the forest
  if (!w.cave) {
    w.cave = new Caves(w);
    const m = caveMouthSpot(w); w.cave.mouth(m.x, m.z, m.ry);
    // and its fork is open to walk down
    if (m.n >= 0) { w.openTracks.add(m.n); w.caveFork = m.n; }
  }
  w.cave.found = !!(loadTown().caveFound);
  onFrame(dt => w.cave && w.cave.tick(dt));
  // once, a little after a settlement first exists: where to see all of it
  const g0 = GEN;
  setTimeout(() => {
    if (GEN !== g0 || G.town !== town || G.mode !== "play" || tipSeen("gov")) return;
    tutor("gov", "", [["G", "your government — the nation, the tech tree, and everyone in it"]], 8);
    if (town.researchGates && G.guide) G.guide("research");
    UI.hint("Press G to see your government: how the settlement is doing, what it knows, and everyone who lives here.", 7);
  }, 16000);
  return town;
}
const NEWCOMERS = [
  { name: "Tomas", sex: "m", job: "woodcutter" }, { name: "Grete", sex: "f", job: "farmer" }, { name: "Jan", sex: "m", job: "hauler" },
  { name: "Liesel", sex: "f", job: "farmer" }, { name: "Hinrich", sex: "m", job: "woodcutter" }, { name: "Anna", sex: "f", job: "hauler" },
  { name: "Claus", sex: "m", job: "farmer" }, { name: "Margarethe", sex: "f", job: "woodcutter" }, { name: "Peter", sex: "m", job: "hauler" },
  { name: "Elsabe", sex: "f", job: "farmer" }, { name: "Jochim", sex: "m", job: "woodcutter" }, { name: "Trine", sex: "f", job: "hauler" },
];
// more names, for when the list above has all come (sending for people can run through it)
const SPARE_NAMES = ["Hans", "Gesche", "Detlef", "Metta", "Berend", "Wiebke", "Harmen", "Abelke", "Lüder", "Tibbe", "Carsten", "Ilsabe", "Marten", "Beke", "Reimer", "Taleke"];
// and more again, the names of the country between the Elbe and the Weser in the 1680s, men's and women's by turns
const MORE_NAMES = ["Johann", "Sophia", "Dirk", "Adelheid", "Gerd", "Wobke", "Albert", "Hille", "Heinrich", "Rixe", "Eggert", "Ottilie", "Bartold", "Magdalena", "Gösche", "Agnete", "Ties", "Mette", "Volkmar", "Gretje", "Arend", "Lucia", "Henneke", "Sanne", "Evert", "Christina", "Meinert", "Becke", "Wilken", "Hedwig", "Ludolf", "Kunigunde"];
// who comes next: a name nobody here goes by, nobody on the road has, and nobody lies buried under —
// a stranger turning up the week after a burial with the dead one's name was a ghost, not a newcomer
function nextNewcomer(S, onRoad = []) {
  const used = new Set([...S.people.map(q => q.name), ...onRoad, ...(S.graves || []).map(g => g.name)]);
  const n = NEWCOMERS.find(q => !used.has(q.name));
  if (n) return n;
  const pool = SPARE_NAMES.concat(MORE_NAMES), i = pool.findIndex(x => !used.has(x));
  const jobs = ["woodcutter", "farmer", "hauler"];
  if (i >= 0) return { name: pool[i], sex: i % 2 ? "f" : "m", job: jobs[S.people.length % 3] };
  const k = S.people.length % pool.length;
  return { name: `${pool[k]} the younger`, sex: k % 2 ? "f" : "m", job: jobs[S.people.length % 3] };
}
const RECRUIT_COST = 12;
// what they say when you make a tool: what it is for, and what to go after next
G.emitCraft = r => {
  if (G.guide) G.guide("tools");
  const line = {
    pick1: "A pickaxe! Now the grey rocks round the clearing — swing at them. Stone makes a better one.",
    pick2: "Stone. That'll break the green-flecked copper rock out west, and the pale tin rock south of it. The ore wants smelting at a forge.",
    pick3: "Copper. It's soft, mind. Cast it with tin at the forge and you'll have bronze.",
    pick4: "Bronze! Now the red rock deep in the woods to the south: iron. Smelt it at the forge the same way.",
    pick5: "Iron. There's nothing in these woods that pick won't break.",
    axe3: "A copper head on the axe. You'll fell twice as fast. Well — faster.",
    axe4: "Bronze. That'll hold an edge.",
    axe5: "An iron axe. Tomas will want to borrow it.",
    spade3: "A copper spade. Grete will want that one.",
    spade5: "Iron. The fields will dig themselves. Nearly.",
    hammer1: "A mallet. We'll have the next cabin up by supper.",
    hammer2: "A stone hammer — mind your thumbs.",
    pack1: "A knapsack! You'll carry twice what you did. More hides and you could stitch a bigger one.",
    pack2: "That'll hold a fair load.",
    pack3: "A pedlar's frame. You could walk to Lübeck with that.",
    sword1: "A wooden sword. Well. It's better than your fists.",
    sword3: "A copper sword. Let them come up the road now.",
    sword4: "Bronze. That's a proper blade.",
    sword5: "Iron. Father would have laughed to see you with that.",
  }[r.tool + r.tier];
  const sib = (G.world && G.world.actors || []).find(a => a.isSibling);
  if (line && sib) bark(P.sib, line, 4.5);
};
// someone coming: the people about turn and watch them come, for a while, then go back to what they were at
function glance(watchers, target, secs = 8) {
  const who = watchers.filter(a => a && a !== target && a.root && a.root.parent && Math.hypot(a.pos.x - target.pos.x, a.pos.z - target.pos.z) < 45);
  for (const a of who) a.watch = target;
  setTimeout(() => { for (const a of who) if (a.watch === target) a.watch = null; }, secs * 1000);
}
// someone comes up the road and joins you
// (what you're told when a newcomer has brought something with them)
const outbreakTold = town => (p, where) => G.town === town && G.tell("trouble", where, `${p.name} has come ${where ? `to ${where}` : "up the road"} with ${diseaseName(p)}. Keep them apart if you can — a hospital with a doctor — or it may go round.`, 7);
async function arrival(town, p, say1) {
  const w = town.w, r0 = w.road[w.road.length - 30];
  // (one in seven or so brings something with them up the road — and it may go round)
  newcomerMayCarry(town, p, outbreakTold(town));
  const a = town.addPerson(p, r0.x, r0.z);
  if (G.guide) setTimeout(() => G.guide("settlers"), 12000);
  glance([...town.actors, ...(G.world.actors || []).filter(x => x.isSibling)], a, 9);
  if (say1) bark(p.name, say1, 3.5);
  // (some come with money of their own)
  const F = FAITHS[faithOf(p)];
  if (F.purse && town.techGates) { town.S.coin = (town.S.coin || 0) + F.purse; town.persist(); setTimeout(() => UI.hint(`${p.name} brings ${F.purse} DM of their own into the treasury.`, 4), 4000); }
  return a;
}

// ===========================================================================
//  X. THE STRANGER
// ===========================================================================
async function ch10(w) {
  setAtmo("morning"); G.bugs.setKind("flies");
  AUDIO.music("woods"); SFX.insectLoop(true);
  const pl = G.player;
  const town = startTown(w, ["cabin"]);
  const S = town.S;
  const f0 = S.buildings.find(b => b.type === "field"); if (f0) { f0.growth = 2; town.show(f0); }
  const door = [CABIN.x + Math.sin(CABIN.ry) * 4.2, CABIN.z + Math.cos(CABIN.ry) * 4.2];
  pl.place(door[0], door[1], CABIN.ry + Math.PI);
  const sib = spawn(LOOKS[G.who === "brother" ? "sister" : "brother"], FIRE.x + 1.4, FIRE.z + 0.6, -Math.PI / 2);
  const birds = onFrame((() => { let t = 2; return dt => { t -= dt; if (t <= 0) { t = 2 + Math.random() * 5; Math.random() < 0.85 ? SFX.bird() : SFX.crow(); } }; })());
  void birds;
  const day = onFrame(dt => town.update(dt, 400));
  void day;
  const MARTA = { name: "Marta", sex: "f", seed: 301, job: "hauler" }, PIETER = { name: "Pieter", sex: "m", seed: 302, child: true, job: "idle" };
  const already = S.people.some(p => p.name === "Marta");

  await wait(0.2);
  const c = card("Spring", "X. The Stranger", 3.2);
  await wait(1.2); fade(0, 2.4); await c;

  if (!already) {
    await wait(1.5);
    const r0 = w.road[w.road.length - 26];
    const marta = spawn(settlerLookFor(MARTA), r0.x, r0.z, 0), pieter = spawn(settlerLookFor(PIETER), r0.x + 0.8, r0.z + 0.6, 0);
    marta.walkTo(FIRE.x - 2.5, FIRE.z - 3.2, 1.1); pieter.walkTo(FIRE.x - 1.6, FIRE.z - 3.6, 1.1);
    G.lockMove = true; lookAt(sib, 3); sib.watch = marta;
    await say(P.sib, "Someone's on the road. Two of them — a woman, and a boy.");
    look(new THREE.Vector3(r0.x, w.cy + 1.4, r0.z), 1.2);
    await wait(4);
    lookAt(marta, 2.5); marta.facePlayer(); pieter.facePlayer();
    await say("Marta", "God keep you. We saw your smoke from the road. We've walked from the marshes, Wilster way.");
    await say("Marta", "Our village burned in the winter. Soldiers — Danes, or Swedes; by the end it didn't matter which. My husband...");
    await wait(1);
    await say("Pieter", "Have you got any bread?");
    lookAt(sib, 2); sib.watch = null; sib.facePlayer();
    await wait(0.8);
    await say(YOU(), "No bread. But there's rye in the field, and turnips, and a fire.");
    await say(P.sib, "We were strangers on a road once.");
    lookAt(marta, 2);
    await say("Marta", "One night. We'll be gone in the morning.");
    lookAt(sib, 2);
    await say(P.sib, "(quietly) They won't be. And they shouldn't be.");
    await say(P.sib, "They'll need a roof of their own. We know how to raise one now.");
    sib.watch = null; marta.remove(); pieter.remove();
    town.addPerson(MARTA, FIRE.x - 2.5, FIRE.z - 3.2); town.addPerson(PIETER, FIRE.x - 1.6, FIRE.z - 3.6);
    G.lockMove = false; look(null);
  } else town.spawnPeople();
  // your sibling fells trees and stacks the logs
  sib.settler = { job: "woodcutter" }; town.work(sib).catch(() => {});

  // ---- plan a cabin ----
  let site = S.buildings.find(b => b.type === "cabin" && !b.done && !b.done);
  if (!site && !S.buildings.some(b => b.type === "cabin")) {
    UI.objective("Plan a cabin for Marta and Pieter — press B");
    tutor("plans", "Press B for the plans. Choose the cabin, then walk it round till it sits right — green where it fits, red where it won't.", [["B", "plans"], ["R", "turn it"], ["Click", "set it down"]], 10);
    await until(() => S.buildings.some(b => b.type === "cabin"));
    site = S.buildings.find(b => b.type === "cabin");
  } else if (site) town.site(site);
  town.sitesAll();
  // ---- raise it ----
  tutor("raise", "Marta will carry logs from the stack to the site. Fell trees to keep the stack full, and bring logs yourself — F at the site.", [["Click", "fell a tree"], ["F", "take logs, add them to the site"]], 9);
  const obj = onFrame(() => {
    const b = S.buildings.find(b => b.type === "cabin" && !b.done);
    if (!b) return;
    const needDoor = b.logs >= BUILDINGS.cabin.cost && !b.door;
    if (needDoor && !S.doors && !obj.told) { obj.told = true; bark(P.sib, "The walls are all there — it wants a door, like ours did. The sawhorse, by the block. Hold F.", 4.5); }
    UI.objective(b.logs < BUILDINGS.cabin.cost ? `Raise Marta's cabin — ${b.logs} of ${BUILDINGS.cabin.cost} logs at the site · ${S.store} on the stack` : needDoor ? ((S.doors || 0) > 0 ? "Hang the door on Marta's cabin" : doorObj(S, "Marta's cabin")) : "Hold F at the site to raise the cabin");
    // (empty-handed, with logs still wanted: the marker on the stack, where they're taken from — on the site, you stood
    //  there with nothing to put down)
    const fetch = b.logs < BUILDINGS.cabin.cost && !(G.player.carryN > 0) && S.store > 0;
    mark(needDoor && !(S.doors > 0) ? ((S.store || 0) + (pl.carryN || 0) >= 2 ? [BLOCK.x + 1.3, BLOCK.z, w.cy + 1.1] : nearTree(w, pl)) : fetch ? [town.stackIt ? town.stackIt.x : STACK.x, town.stackIt ? town.stackIt.z : STACK.z, w.cy + 1] : [b.x, b.z, w.cy + 1.5]);
  });
  await until(() => S.buildings.some(b => b.type === "cabin" && b.done));
  obj(); mark(null); UI.objective(null);
  bark("Marta", "A roof. A door that shuts. Pieter — look.", 3.5);
  await wait(4);
  // evening comes on; Marta and Pieter sleep under their own roof, and you under yours
  G.lockMove = true;
  await fade(1, 1.6);
  setAtmo("dusk"); w.lightFire(true); SFX.fireLoop(true);
  town.stop(); G.town = town; town.stopped = true;
  sib.remove();
  const sib2 = spawn(LOOKS[G.who === "brother" ? "sister" : "brother"], FIRE.x + 1.4, FIRE.z + 0.6, -Math.PI / 2);
  await fade(0, 1.6);
  tutor("furnish", "Inside the cabin, B shows what you can make for it — a bed, a table, a chest — from logs off the stack.", [["B", "inside: furnish"]], 8);
  await bedtime(w, sib2, { line: "Two cabins. Who'd have thought it." });
  SFX.fireLoop(false);
  SFX.insectLoop(false);
  writeSave({ unlocked: 11 });
  await narrate("They stayed. Marta could fell a tree faster than either of us, and Pieter could eat a loaf faster than all three.", 5);
  await narrate("By midsummer, two more had come up the road.", 3.5);
  return startChapter(11);
}
// a settler's look, for a scene before they have joined
function settlerLookFor(p) {
  const r = p.seed || 7;
  return p.sex === "f" ? { model: "townswoman", name: p.name, skirt: true, apron: 0xe6dcc8, hat: "bonnet", seed: r, coat: 0x5a3b32, skirtColor: 0x3e4a5c, scale: p.child ? 0.72 : 1 }
    : { model: "townsman", name: p.name, hat: "cap", seed: r, coat: 0x4d5a3c, legs: 0x3a3028, scale: p.child ? 0.72 : 1 };
}

// ===========================================================================
//  XI. FORESTER — the last of the tutorial
// ===========================================================================
async function ch11(w) {
  setAtmo("afternoon"); G.bugs.setKind("flies");
  AUDIO.music("hope"); SFX.insectLoop(true);
  const pl = G.player;
  const town = startTown(w, ["cabin", "woodshed", "well", "field", "storehouse"], ["woodshed", "well"]);
  const S = town.S;
  // the rye stands ripe in high summer
  for (const b of S.buildings) if (b.type === "field" && b.sown) { b.growth = 3; town.show(b); }
  // two more have come: a woodcutter and a farmer
  for (const p of [{ name: "Tomas", sex: "m", seed: 311, job: "woodcutter" }, { name: "Grete", sex: "f", seed: 312, job: "farmer" }])
    if (!S.people.some(q => q.name === p.name)) S.people.push(p);
  town.spawnPeople();
  const sib = spawn(LOOKS[G.who === "brother" ? "sister" : "brother"], FIRE.x + 1.4, FIRE.z + 0.6, -Math.PI / 2);
  sib.settler = { job: "woodcutter" }; town.work(sib).catch(() => {});
  onFrame(dt => town.update(dt, 400));
  pl.place(CABIN.x + Math.sin(CABIN.ry) * 4.2, CABIN.z + Math.cos(CABIN.ry) * 4.2, CABIN.ry + Math.PI);
  const saved = (loadSave() || {}).summer || {};
  const T = { reaped: !!saved.reaped };
  const persistT = () => writeSave({ summer: { ...T } });

  await wait(0.2);
  const c = card("High summer", "XI. Forester", 3.2);
  await wait(1.2); fade(0, 2.4); await c;
  if (!saved.started) {
    G.lockMove = true; lookAt(sib, 3); sib.facePlayer();
    await say(P.sib, "Look at it. Six of us. Seven, when Henning comes up for his supper, which is most days now.");
    await say(P.sib, "The rye's ready. Reap it before the birds do. And we need water nearer than the stream, and somewhere dry to keep the wood, and more ground under the spade.");
    await say(P.sib, "Tomas fells, Grete farms, Marta carries. We just have to plan it.");
    await say(P.sib, "And Tomas and Grete are sleeping in the woodpile. They'll want a cabin of their own — logs, and a door, like Marta's.");
    await say(P.sib, "And the settlement's things want a place of their own, out of our cabin — a big chest under a bit of roof, by the fire. What's in our chest is ours: sell it to Henning and keep the DM.");
    await say(P.sib, "And make yourself a pickaxe — two logs at the chopping block will do for a wooden one. There's grey stone in rocks all round the clearing.");
    await say(P.sib, "Stone makes a better pick. A stone pick breaks the green copper rock out west, and the pale tin rock south of it. The ore wants a forge to smelt it — and copper and tin cast together there make bronze.");
    await say(P.sib, "A bronze pick breaks the red iron rock, deep in the woods to the south.");
    G.lockMove = false; look(null);
    G.guide && G.guide("tools");
    writeSave({ summer: { ...T, started: true } });
  }
  // reaping, by hand
  const reapIts = [];
  const addReap = () => {
    for (const b of S.buildings) if (b.type === "field" && b.sown && (b.growth ?? 1) >= 3 && !b._reap) {
      b._reap = w.addInteract({ x: b.x, y: w.heightAt(b.x, b.z) + 0.5, z: b.z, reach: 4.2, hold: 3, label: "Reap the rye",
        seg: [b.x - Math.sin(b.ry) * 3.4, b.z - Math.cos(b.ry) * 3.4, b.x + Math.sin(b.ry) * 3.4, b.z + Math.cos(b.ry) * 3.4],
        can: () => (b.growth ?? 1) >= 3,
        onHoldTick: (dt, t) => { if (Math.floor(t * 1.5) !== Math.floor((t - dt) * 1.5)) FOLEY.strike("reap", null, 0.7); },
        use: () => { S.rye += RYE_HARVEST; S.seed = +((S.seed ?? 3) + 0.3).toFixed(2); b.growth = 1; town.show(b); w.removeInteract(b._reap); b._reap = null; T.reaped = true; persistT(); town.persist(); FOLEY.strike("reap", null, 0.6); } });
      reapIts.push(b._reap);
    }
  };
  addReap();
  town.sitesAll();
  tutor("more", "Each needs its logs at the site, then your hands. Marta carries from the stack; you carry too.", [["B", "plans: well, woodshed, field"], ["J", "map"], ["T", "inventory"]], 9);
  // (the rye counts as reaped once none stands ripe, whoever reaped it — the farmers do it too)
  const ripeNow = () => S.buildings.some(b => b.type === "field" && b.sown && (b.growth ?? 1) >= 3);
  const need = () => { if (!T.reaped && !ripeNow()) { T.reaped = true; persistT(); } return needNow(); };
  T.stone = saved.stone || 0;
  G.emitMine = kind => { if (kind === "stone") { T.stone++; persistT(); } };
  // (Marta's, and one for Tomas and Grete: one more than stood when the chapter began — begun without Marta's, as a
  //  settlement that never had her, Tomas and Grete's is the one)
  const CABINS_WANTED = Math.min(2, S.buildings.filter(b => b.type === "cabin" && b.done).length + 1);
  const needNow = () => ({ reap: T.reaped, well: town.has("well"), shed: town.has("woodshed"), store: town.has("storehouse"), field: S.buildings.filter(b => b.type === "field" && b.done).length >= 2, cabin: S.buildings.filter(b => b.type === "cabin" && b.done).length >= CABINS_WANTED, pick: G.body.tools.pick >= 1, stone: T.stone >= 3 || G.body.tools.pick >= 2 });
  const obj = onFrame(() => {
    const n = need(), parts = [];
    if (!n.reap) parts.push("Reap the rye");
    const planned = t => S.buildings.some(b => b.type === t && !b.done);
    if (!n.well) parts.push(planned("well") ? "Build a well" : "Build a well (B)");
    if (!n.shed) parts.push(planned("woodshed") ? "Build a woodshed" : "Build a woodshed (B)");
    if (!n.cabin) { const site = S.buildings.find(b => b.type === "cabin" && !b.done); parts.push(!site ? "Plan a cabin for Tomas and Grete (B)" : site.logs >= BUILDINGS.cabin.cost && !site.door ? ((S.doors || 0) > 0 ? "Hang the door on Tomas and Grete's cabin" : doorObj(S, "Tomas and Grete's cabin")) : `Raise Tomas and Grete's cabin — ${site.logs} of ${BUILDINGS.cabin.cost} logs`); }
    // (none planned yet: say where it begins — there's no site for the marker to point at)
    if (!n.field) parts.push(S.buildings.some(b => b.type === "field" && !b.done) ? "Dig the second field" : "Plan a second field (B, then Field) and dig it");
    if (!n.store) parts.push("Build a store chest for the settlement (B)");
    if (!n.pick) parts.push("Make a wooden pickaxe at the chopping block (2 logs)");
    else if (!n.stone) parts.push(`Break the grey rocks for stone — ${Math.min(T.stone, 3)} of 3`);
    UI.objective(parts.length ? parts.join(" · ") : null);
    // the marker: the ripe rye first, then the nearest site waiting on you
    const ripe = !n.reap && S.buildings.find(b => b.type === "field" && b._reap);
    let tgt = ripe || null, bd = Infinity;
    if (!tgt) for (const b of S.buildings) if (!b.done) { const d = Math.hypot(b.x - pl.pos.x, b.z - pl.pos.z); if (d < bd) { bd = d; tgt = b; } }
    // (a site still wanting logs, and your arms empty: the stack first, where they're taken from)
    if (tgt && !tgt._reap && BUILDINGS[tgt.type] && (tgt.logs || 0) < (BUILDINGS[tgt.type].cost || 0) && !(pl.carryN > 0) && S.store > 0 && town.stackIt) tgt = { x: town.stackIt.x, z: town.stackIt.z };
    // (a cabin with its walls up that wants a door, and none hewn: the sawhorse, where it's made)
    else if (tgt && tgt.type === "cabin" && (tgt.logs || 0) >= BUILDINGS.cabin.cost && !tgt.door && !(S.doors > 0)) tgt = { x: BLOCK.x + 1.3, z: BLOCK.z };
    if (!tgt && !n.pick) tgt = { x: BLOCK.x, z: BLOCK.z };
    else if (!tgt && !n.stone) for (const k of w.rocks || []) if (k.kind === "stone" && !k.gone) { const d = Math.hypot(k.x - pl.pos.x, k.z - pl.pos.z); if (d < bd) { bd = d; tgt = k; } }
    mark(tgt ? [tgt.x, tgt.z, w.heightAt(tgt.x, tgt.z) + 1.5] : null);
  });
  await until(() => { const n = need(); return n.reap && n.well && n.shed && n.field && n.cabin && n.store && n.pick && n.stone; });
  G.emitMine = null;
  obj(); UI.objective(null); mark(null);
  await wait(1.5);
  bark(P.sib, "That's the lot. Come to the fire tonight — everyone.", 3.5);
  await wait(3);

  // ---- the naming ----
  G.lockMove = true;
  await fade(1, 2);
  setAtmo("firelight"); w.lightFire(true); SFX.fireLoop(true);
  town.stop();
  const ring = (i, n, r = 3.2) => [FIRE.x + Math.cos(i / n * TAU) * r, FIRE.z + Math.sin(i / n * TAU) * r];
  const folk = S.people.map((p, i) => { const [x, z] = ring(i + 2, S.people.length + 3); const a = spawn(settlerLookFor(p), x, z, 0); a.faceTo(FIRE.x, FIRE.z); a.person.sitting = p.child ? 0 : 1; a.person.setPose(p.child ? "idle" : "sit"); return a; });
  const [hx, hz] = ring(S.people.length + 2, S.people.length + 3);
  const henning = spawn(HENNING, hx, hz, 0); henning.faceTo(FIRE.x, FIRE.z);
  pl.place(...ring(0, S.people.length + 3, 3.4), 0); pl.seated = true;
  const [sx, sz] = ring(1, S.people.length + 3);
  sib.path = []; sib.stopFollow(); sib.place(sx, sz); sib.faceTo(FIRE.x, FIRE.z); sib.person.sitting = 1; sib.person.setPose("sit");
  look(new THREE.Vector3(FIRE.x, w.cy + 0.9, FIRE.z), 2);
  await fade(0, 2);
  await wait(1.2);
  lookAt(sib, 2);
  await say(P.sib, "They struck Father's name from the rolls. From the books. As if he'd never been.");
  await say(P.sib, "But this place can have a name. You say it.");
  const name = await G.ask("What will you call this place?", "Forester's Clearing");
  S.name = name; town.persist();
  await say(YOU(), `${name}.`);
  lookAt(henning, 2);
  await say("Henning", `${name}. It'll be on no map for a while. Then one day it will be, and they'll wonder who you were.`);
  lookAt(sib, 2);
  await say(P.sib, "Let them wonder.");
  await wait(1.5);
  await bedtime(w, sib, { line: `${name}. Say it again in the morning — I want to hear how it sounds.` });
  SFX.fireLoop(false); SFX.insectLoop(false);
  writeSave({ unlocked: 12 });
  await narrate(`${name}. We said it over and over that summer, as if it might wear out.`, 4.5);
  await narrate("Then the rye turned gold on the old field, and two more came up the road.", 4);
  return startChapter(12);
}

// ===========================================================================
//  the settlement's day: light, the fire, ripe rye to reap, and a bed for the night
// ===========================================================================
// the day goes round: [fraction of the day, atmosphere]
const DAYCYCLE = [[0, "dawn"], [0.08, "morning"], [0.3, "afternoon"], [0.55, "evening"], [0.7, "dusk"], [0.8, "night"], [0.95, "night"], [1, "dawn"]];
// winter wears the same hours, in snow
const WINTER_ATMO = { dawn: "snowday", morning: "snowday", afternoon: "snowday", evening: "snowday", dusk: "snownight", night: "snownight" };
// the weather, day by day: the same day always has the same sky. Each season has its own odds — April showers,
// summer storms, autumn rain and mist, and winter's snow some days and not others. The rain (or snow) comes in a
// spell part of the day, the cloud gathering ahead of it and breaking up after.
const WX = {
  spring: { rain: 0.4, storm: 0.1, grey: 0.25, mist: 0.35 },
  summer: { rain: 0.25, storm: 0.55, grey: 0.15, mist: 0.1 },
  autumn: { rain: 0.5, storm: 0.1, grey: 0.3, mist: 0.6 },
  winter: { rain: 0.6, storm: 0, grey: 0.4, mist: 0.2 },
};
function weatherOf(day, season) {
  const h = n => (x => x - Math.floor(x))(Math.sin(day * 127.1 + n * 311.7) * 43758.5453);
  const o = WX[season] || WX.summer;
  const wet = h(1) < o.rain, start = 0.08 + h(2) * 0.5;
  return {
    wet, storm: wet && h(3) < o.storm, grey: !wet && h(4) < o.grey, mist: h(5) < o.mist,
    start, end: Math.min(0.92, start + 0.12 + h(6) * 0.28), k: 0.45 + h(7) * 0.55, wind: (h(8) - 0.3) * 0.8,
  };
}
// how hard it is coming down at f, and how cloudy
function weatherAt(W, f) {
  const ramp = 0.035, inSpell = (lead) => Math.min(clamp((f - (W.start - lead)) / ramp, 0, 1), clamp(((W.end + lead) - f) / ramp, 0, 1));
  const fall = W.wet ? inSpell(0) * W.k : 0;
  const cloud = W.wet ? Math.max(inSpell(0.06) * (0.6 + W.k * 0.4), 0.2) : W.grey ? 0.55 : 0.05;
  // mist in the early morning, burning off as the sun climbs
  const mist = W.mist ? clamp(1 - (f - 0.03) / 0.12, 0, 1) * clamp(f / 0.02, 0, 1) : 0;
  return { fall, cloud, mist };
}
function dayCycle(w, town, DAY, { onReap } = {}) {
  const S = town.S, pl = G.player, ripe = new Map();
  town.nightly = true; town.dayLen = DAY;
  let snow = town.winter ? 1 : 0, hearth = false, lastRain = -1, lastUnder = false, bowAt = -1e9;
  const tick = onFrame(dt => {
    town.update(dt, DAY);
    const f = (town.t / DAY) % 1;
    S.clock = f; S.days = town.t / DAY;
    // snow comes in with winter and goes with it, over half a day
    const wantSnow = town.winter ? 1 : 0;
    snow += clamp(wantSnow - snow, -dt / (DAY * 0.5), dt / (DAY * 0.5));
    // the day's weather
    const W = weatherOf(town.day, town.season), X = weatherAt(W, f), under = w.sheltered && w.sheltered();
    w.setSnow(snow, snow > 0.5 ? X.fall : 0);
    const rainK = snow > 0.5 ? 0 : X.fall;
    if (w.setRain) w.setRain(rainK, W.wind);
    G.cloud = X.cloud; G.mist = X.mist;
    // a rainbow when a shower clears in daylight, with the sun out low enough to throw one, for a little while
    if (rainK > 0.25) bowAt = town.t;
    const sinceRain = (town.t - bowAt) / DAY, bowWant = W.wet && !snow && sinceRain > 0.004 && sinceRain < 0.07 && f > 0.06 && f < 0.6 && X.cloud < 0.85 ? Math.min(1, (0.07 - sinceRain) / 0.03) : 0;
    G.rainbow = (G.rainbow || 0) + (bowWant - (G.rainbow || 0)) * Math.min(1, dt * 0.5);
    // (the wind the smoke leans on: a breeze, stronger the wetter the day)
    G.windV = { x: 0.4 + W.wind * 2.2 * (0.4 + X.cloud), z: 0.15 + W.wind * 0.9 * (0.4 + X.cloud) };
    if (Math.abs(rainK - lastRain) > 0.02 || under !== lastUnder) { lastRain = rainK; lastUnder = under; AUDIO.rain(rainK, under); }
    // a storm: lightning, near and far, and the thunder after it as long as the strike was far
    if (W.storm && rainK > 0.4 && Math.random() < dt / 14) {
      const d = Math.random();
      // (now and then, close by, it comes down on a tree)
      if (d < 0.15 && Math.random() < 0.35 && town.lightning && town.lightning()) {}
      else { if (d < 0.75) G.flash = 1 - d; setTimeout(() => AUDIO.thunder(d), d * 4000); }
    }
    G.flash = Math.max(0, (G.flash || 0) - dt * 5) * (Math.random() < 0.85 ? 1 : 0.4);
    let i = 0; while (i < DAYCYCLE.length - 2 && f >= DAYCYCLE[i + 1][0]) i++;
    const [f0, a0] = DAYCYCLE[i], [f1, b0] = DAYCYCLE[i + 1];
    const a = snow > 0.5 ? WINTER_ATMO[a0] || a0 : a0, b = snow > 0.5 ? WINTER_ATMO[b0] || b0 : b0;
    blendAtmo(a, b, clamp((f - f0) / (f1 - f0), 0, 1));
    w.setFire(f > 0.6 || f < 0.1 ? 1 : 0.35);
    // on a winter night your own hearth is lit
    const wantHearth = town.winter && (f > 0.66 || f < 0.08);
    if (wantHearth !== hearth) { hearth = wantHearth; w.lightHearth(hearth); if (hearth) w.setHearth(0.9); }
    // ripe fields can be reaped by hand, as well as by the farmers
    for (const fl of S.buildings) if (fl.type === "field" && fl.sown && (fl.growth ?? 1) >= 3 && !ripe.has(fl)) {
      const it = w.addInteract({ x: fl.x, y: w.heightAt(fl.x, fl.z) + 0.5, z: fl.z, reach: 4.2, hold: 3, label: "Reap the rye", can: () => (fl.growth ?? 1) >= 3 && !town.winter,
        seg: [fl.x - Math.sin(fl.ry) * 3.4, fl.z - Math.cos(fl.ry) * 3.4, fl.x + Math.sin(fl.ry) * 3.4, fl.z + Math.cos(fl.ry) * 3.4],
        onHoldTick: (dt2, t) => { if (Math.floor(t * 1.5) !== Math.floor((t - dt2) * 1.5)) FOLEY.strike("reap", null, 0.7); },
        use: () => { S.rye += RYE_HARVEST; S.seed = +((S.seed ?? 3) + 0.3).toFixed(2); fl.growth = 1; town.show(fl); w.removeInteract(it); ripe.delete(fl); town.persist(); FOLEY.strike("reap", null, 0.6); if (onReap) onReap(fl); } });
      ripe.set(fl, it);
    }
  });
  // your bed is in the cabin: at night it takes you through to morning
  let sleeping = false, toldNight = -1;
  const nightNow = () => { const f = (town.t / DAY) % 1; return f > 0.6 || f < 0.04; };
  w.onSleep = { label: "Sleep until morning", can: () => nightNow() && !sleeping,
    use: async () => {
      sleeping = true; G.lockMove = true;
      await fade(1, 1.6);
      const f = (town.t / DAY) % 1;
      town.t = (Math.floor(town.t / DAY) + (f > 0.5 ? 1 : 0) + 0.03) * DAY;
      const bed = w.bedSpot(0); if (bed) pl.place(bed.x + Math.sin(bed.ry) * 0.9, bed.z + Math.cos(bed.ry) * 0.9, bed.ry + Math.PI);
      await wait(0.8);
      await fade(0, 1.6);
      G.lockMove = false; sleeping = false;
    } };
  const told = onFrame(() => { if (nightNow() && town.day !== toldNight && (town.t / DAY) % 1 > 0.62) { toldNight = town.day; UI.hint("Night's come. Your bed is in the cabin — sleep through to morning.", 5); } });
  // what hunger does, said out loud
  town.on("hungry", () => bark(P.sib, "There's no rye left. Reap something — tomorrow with nothing, and someone will go.", 4.5));
  town.on("left", (p, why) => UI.hint(why === "cold" ? `${p.name} went back down the road. There wasn't wood enough to keep a fire.` : `${p.name} went back down the road. There wasn't bread enough.`, 6));
  town.on("cold", () => bark(P.sib, "The stack's empty and the hearths are cold. Fell something — another night like this and someone will go.", 4.5));
  // the turn of the seasons, said once each
  let lastSeason = town.season;
  const seasons = onFrame(() => {
    if (town.season === lastSeason) return;
    lastSeason = town.season;
    const say1 = { spring: "Spring. The ground's soft again — the fields will grow.", summer: "Summer. Long days; get the logs in while it's dry.", autumn: "Autumn. Winter's two days off — stack firewood, and bread.", winter: "Winter. Nothing grows now, and every hearth burns a log a day." }[lastSeason];
    UI.hint(say1, 6);
  });
  return () => { tick(); told(); seasons(); G.cloud = 0; G.mist = 0; G.flash = 0; G.rainbow = 0; if (w.setRain) w.setRain(0); AUDIO.rain(0); w.onSleep = null; town.nightly = false; if (hearth) w.lightHearth(false); for (const it of ripe.values()) w.removeInteract(it); };
}
const sibling = () => LOOKS[G.who === "brother" ? "sister" : "brother"];
// places round the fire, for a gathering
const ringAt = (i, n, r = 3.2) => [FIRE.x + Math.cos(i / n * TAU) * r, FIRE.z + Math.sin(i / n * TAU) * r];

// ===========================================================================
//  XII. HARVEST HOME — how the settlement lives: beds, bread and work
// ===========================================================================
const JAN = { name: "Jan", sex: "m", seed: 321, job: "hauler" }, LIESEL = { name: "Liesel", sex: "f", seed: 322, job: "farmer" };
async function chHarvest(w) {
  const DAY = 360;
  G.bugs.setKind("flies"); AUDIO.music("hope"); SFX.insectLoop(true);
  const pl = G.player;
  const town = startTown(w, Object.keys(BUILDINGS));
  const S = town.S;
  S.name ??= "Forester's Clearing";
  town.spawnPeople(); town.sitesAll();
  const sib = spawn(sibling(), FIRE.x + 1.4, FIRE.z + 0.6, -Math.PI / 2);
  sib.settler = { job: "woodcutter" }; sib.homeBed = true; town.work(sib).catch(() => {});
  town.sibActor = sib;           // (for the people in the government, G)
  w.lightFire(true);
  pl.place(CABIN.x + Math.sin(CABIN.ry) * 4.2, CABIN.z + Math.cos(CABIN.ry) * 4.2, CABIN.ry + Math.PI);
  const saved = (loadSave() || {}).harvest || {};
  const H = { joined: !!saved.joined || S.people.some(p => p.name === JAN.name), job: !!saved.job, furnished: !!saved.furnished, reaped: !!saved.reaped, told: !!saved.told, stocked: !!saved.stocked };
  // (the start of autumn: whatever else has gone wrong, the last of the summer's sacks are in the stores, and a little money)
  if (!H.told) { const want = town.mouths() * 3 * RATION.rye; if ((S.rye || 0) < want) S.rye = Math.ceil(want); S.coin = Math.max(S.coin || 0, 10); S.hungry = 0; town.persist(); }
  const persistH = () => writeSave({ harvest: { ...H } });
  // the rye stands ripe on the first field
  const f0 = S.buildings.find(b => b.type === "field" && b.sown);
  if (f0 && !H.reaped) { f0.growth = 3; town.show(f0); }
  town.t = (4 + 0.1) * DAY;          // the first morning of autumn
  const stopTraders = [hennings(w, town), pedlar(w, town)];
  const stopDay = dayCycle(w, town, DAY, { onReap: () => { if (!H.reaped) { H.reaped = true; persistH(); bark(P.sib, "Sixty rye. Twelve days for one of us — and there are more than one of us, and it's four days before a field is ripe again. Watch the days' food on the board.", 6); } } });
  // Jan and his sister wait by the fire until there's a roof for them
  let visitors = H.joined ? [] : [spawn(settlerLookFor(JAN), FIRE.x - 2.9, FIRE.z + 1.4, 0), spawn(settlerLookFor(LIESEL), FIRE.x - 3.3, FIRE.z + 0.2, 0)];
  for (const v of visitors) v.faceTo(FIRE.x, FIRE.z);

  await wait(0.2);
  const c = card("Autumn", "XII. Harvest Home", 3.2);
  await wait(1.2); fade(0, 2.4); await c;
  if (!H.told && visitors.length) {
    G.lockMove = true; lookAt(sib, 3); sib.facePlayer();
    await say(P.sib, "The rye's ripe on the old field. And look who came up the road at first light.");
    lookAt(visitors[0], 2); visitors[0].facePlayer(); visitors[1].facePlayer();
    await say("Jan", "Jan Petersen, and my sister Liesel. From Pinneberg. The fever took our mother, and the landlord took the rest.");
    await say("Liesel", "Henning at the kiln said there was a place up here where nobody asks who your father was.");
    lookAt(sib, 2);
    await say(P.sib, "Nobody does. But every bed we have has somebody in it.");
    await say(P.sib, "Food first, though. Every one of us eats five rye a day — or three loaves, or two meat. Two more mouths is ten more rye a day.");
    await say(P.sib, "The board at the top says how many days' food we have. Under two and it goes red, and then people go hungry, and then they leave — or worse.");
    await say(P.sib, "So: reap the rye, and put someone in the fields to keep them sown. Hunters bring meat. And Henning and the pedlar both sell food, if there's money in the chest.");
    await say(P.sib, "Then a cabin for these two. Two beds — raise it, and they stay.");
    G.lockMove = false; look(null);
    H.told = true; persistH();
  }
  tutor("economy", "", [["B", "plans"], ["F", "talk to a settler: change their work"], ["T", "inventory"]], 9);
  // ---- the four things to learn, in any order ----
  const join = () => {
    H.joined = true; persistH();
    for (const v of visitors) v.remove(); visitors = [];
    const b = S.buildings.filter(q => q.type === "cabin" && q.done).pop();
    const [x, z] = b ? [b.x + 1.5, b.z + 4] : [FIRE.x - 3, FIRE.z];
    town.addPerson({ ...JAN }, x, z); town.addPerson({ ...LIESEL }, x + 1, z + 0.5);
    bark("Liesel", "Our own door. We'll not forget this.", 3.5);
  };
  town.on("built", b => { if (b.type === "cabin" && !H.joined) join(); });
  const hasFarmer = () => S.people.some(p => p.job === "farmer" && !p.child);
  town.on("job", () => { if (!H.job && hasFarmer()) { H.job = true; persistH(); bark(P.sib, "Good. The fields won't sow themselves.", 3); } });
  let stockTold = false;
  town.on("furnished", () => { if (!H.furnished) { H.furnished = true; persistH(); bark(P.sib, "Look at that. Like people live here.", 3); } });
  let shortTold = false;
  const obj = onFrame(() => {
    // anything already done, however it came to be done, comes off the board: the rye reaped by a farmer,
    // a cabin with room in it already standing, furniture already made
    if (!H.reaped && f0 && (f0.growth ?? 1) < 3) { H.reaped = true; persistH(); }
    if (!H.joined && visitors.length && town.beds - 2 - S.people.length >= 2) join();
    if (!H.furnished && (S.furniture || []).length) { H.furnished = true; persistH(); }
    if (!H.job && hasFarmer()) { H.job = true; persistH(); }
    if (!H.stocked && H.reaped && town.foodDays() >= 5) { H.stocked = true; persistH(); bark(P.sib, "Five days' food in the stores. Now we can think about roofs.", 4); }
    if (!H.stocked && H.reaped && H.job && !stockTold) { stockTold = true; bark(P.sib, "Still short. Send someone hunting (F, set them to hunter), sow every field, or buy food — Henning comes every third day, the pedlar every fourth.", 7); }
    const parts = [];
    if (!H.reaped) parts.push("Reap the rye");
    if (!H.joined) {
      const site = S.buildings.find(b => b.type === "cabin" && !b.done);
      parts.push(site ? (site.logs >= BUILDINGS.cabin.cost && !site.door ? ((S.doors || 0) > 0 ? "Hang the door on Jan and Liesel's cabin" : doorObj(S, "Jan and Liesel's cabin")) : `Raise Jan and Liesel's cabin — ${site.logs} of ${BUILDINGS.cabin.cost} logs`) : "Plan a cabin for Jan and Liesel (B)");
    }
    if (!H.job) parts.push("Put someone in the fields: F by a settler, and make them a farmer");
    if (!H.stocked) parts.push(`Lay in five days' food — ${town.foodDays().toFixed(1)} now`);
    if (!H.furnished) parts.push("Furnish your cabin (B inside)");
    UI.objective(parts.join(" · "));
    // the marker: the first thing still to do
    let m = null;
    if (!H.reaped && f0) m = [f0.x, f0.z, w.heightAt(f0.x, f0.z) + 1.4];
    // (and if there's no one to give work to yet, on to the next thing: the marker never just goes)
    if (!m && !H.job) { let best = null, bd = Infinity; for (const a of town.actors) if (!a.settler.child && !a.gone) { const d = Math.hypot(a.pos.x - pl.pos.x, a.pos.z - pl.pos.z); if (d < bd) { bd = d; best = a; } } m = best; }
    if (!m && !H.joined) { const site = S.buildings.find(b => b.type === "cabin" && !b.done);
      // (logs wanted and your arms empty: the stack; walls up and no door hewn: the sawhorse; else the site itself)
      if (site) m = site.logs < BUILDINGS.cabin.cost && !(pl.carryN > 0) && S.store > 0 && town.stackIt ? [town.stackIt.x, town.stackIt.z, w.cy + 1]
        : site.logs >= BUILDINGS.cabin.cost && !site.door && !(S.doors > 0) ? ((S.store || 0) + (pl.carryN || 0) >= 2 ? [BLOCK.x + 1.3, BLOCK.z, w.cy + 1.1] : nearTree(w, pl)) : [site.x, site.z, w.cy + 1.5]; }
    if (!m && !H.furnished && !w.insideCabin(pl.pos.x, pl.pos.z)) { const [x, z] = w.cabinToWorld(0, 3.4); m = [x, z, w.cy + 1.6]; }
    mark(m);
    if (!H.furnished && w.insideCabin(pl.pos.x, pl.pos.z) && S.store < 2 && !shortTold) { shortTold = true; bark(P.sib, "You'll want logs for that. Two for a bench — fell a tree, or wait for the stack.", 4); }
  });
  await until(() => H.reaped && H.joined && H.job && H.stocked && H.furnished);
  obj(); mark(null); UI.objective(null);
  await wait(1.5);
  bark(P.sib, "That's the harvest in. Come to the fire tonight — Henning says he's bringing ale.", 4);
  await wait(3.5);

  // ---- the harvest supper ----
  G.lockMove = true;
  await fade(1, 2);
  stopDay(); stopTraders.forEach(f => f()); town.stop(); G.town = town;
  sib.remove();
  setAtmo("firelight"); w.lightFire(true); w.setFire(1); SFX.fireLoop(true);
  const n = S.people.length + 3;
  const folk = S.people.map((p, i) => { const [x, z] = ringAt(i + 2, n); const a = spawn(settlerLookFor(p), x, z, 0); a.faceTo(FIRE.x, FIRE.z); a.person.sitting = p.child ? 0 : 1; a.person.setPose(p.child ? "idle" : "sit"); return a; });
  void folk;
  const [hx, hz] = ringAt(S.people.length + 2, n);
  const henning = spawn(HENNING, hx, hz, 0); henning.faceTo(FIRE.x, FIRE.z);
  pl.place(...ringAt(0, n, 3.4), 0); pl.seated = true;
  const [sx, sz] = ringAt(1, n);
  const sib2 = spawn(sibling(), sx, sz, 0); sib2.faceTo(FIRE.x, FIRE.z); sib2.person.sitting = 1; sib2.person.setPose("sit");
  look(new THREE.Vector3(FIRE.x, w.cy + 0.9, FIRE.z), 2);
  await fade(0, 2);
  await wait(1.2);
  lookAt(henning, 2);
  await say("Henning", "To the harvest. Thin, and late, and ours.");
  await say("Marta", "To the ones who aren't here to eat it.");
  await wait(1.5);
  await say("Henning", "There's another thing. I was in Bergedorf on Tuesday, with the charcoal.");
  await say("Henning", "Kessler has been at the Amtmann's door. He has a paper from Hamburg with your father's name on it, and forty thaler for the pair of you.");
  await say(YOU(), "Then he knows where we are.");
  await say("Henning", "He's always known. Now he has men to bring. A day, or two.");
  lookAt(sib2, 2);
  await say(P.sib, "...Then we'll be here when they come.");
  await wait(1.5);
  henning.remove();
  await bedtime(w, sib2, { line: "Sleep. Whatever comes, it comes in the morning." });
  SFX.fireLoop(false); SFX.insectLoop(false);
  writeSave({ unlocked: 13, harvest: { ...H, done: true } });
  await narrate("Nobody slept much. In the morning there was frost on the stack, and on the rye stubble, and on the road.", 5);
  return startChapter(13);
}

// ===========================================================================
//  XIII. THE RECKONING — they come for you, and the reckoning is not theirs
// ===========================================================================
const AMTMANN = { model: "magistrate", name: "The Amtmann", coat: 0x2a2630, legs: 0x1e1c22, hair: 0x6a5a4a, hat: "hat", collar: 0xf0ebe0, beard: 0x5a4a3a, seed: 33 };
const KESSLER2 = { ...KESSLER, name: "Kessler" };
async function chReckoning(w) {
  setAtmo("morning"); G.bugs.setKind(null); AUDIO.music(null); AUDIO.wind(true, 0.35);
  const pl = G.player;
  const town = startTown(w, Object.keys(BUILDINGS));
  const S = town.S;
  S.name ??= "Forester's Clearing";
  town.spawnPeople(); town.sitesAll();
  w.lightFire(true); w.setFire(0.6);
  const sib = spawn(sibling(), FIRE.x + 1.4, FIRE.z + 0.6, -Math.PI / 2);
  pl.place(CABIN.x + Math.sin(CABIN.ry) * 4.2, CABIN.z + Math.cos(CABIN.ry) * 4.2, CABIN.ry + Math.PI);
  const n = S.people.length + 4;

  await wait(0.2);
  const c = card("The first frost", "XIII. The Reckoning", 3.4);
  await wait(1.2); fade(0, 2.4); await c;
  G.lockMove = true; lookAt(sib, 3); sib.facePlayer();
  await say(P.sib, "Henning said today, or tomorrow. The Amtmann, and Kessler, and whoever they could hire.");
  await say(YOU(), "We could go into the trees. Like at Martinmas.");
  await say(P.sib, "And leave Marta, and Pieter, and all of them to answer for us? No.");
  await say(P.sib, "Not this time. We stand at the fire, all of us, and let them look.");
  G.lockMove = false; look(null);

  // ---- gather everyone at the fire ----
  const adults = () => town.actors.filter(a => !a.settler.child && !a.gone);
  const lines = ["I'll come.", "About time somebody asked.", "At the fire? Right.", "If they want you, they'll have to ask us first.", "I'll bring the axe. Just to hold."];
  let said = 0;
  const call = a => {
    town.summon(a, ...ringAt(S.people.indexOf(a.settler) + 2, n));
    bark(a.settler.name, lines[said++ % lines.length], 2.6);
    // the children come with the first grown-up called
    for (const k of town.actors) if (k.settler.child && !k.summoned) town.summon(k, ...ringAt(S.people.indexOf(k.settler) + 2, n));
  };
  town.talkLabel = (p, a) => a.summoned ? null : `Ask ${p.name} to come to the fire`;
  town.onTalk = (p, a) => { if (!a.summoned) call(a); return true; };
  sib.walkTo(...ringAt(1, n)).then(() => sib.faceTo(FIRE.x, FIRE.z));
  tutor("gather", "", [["F", "beside someone: ask them to the fire"]], 7);
  const obj = onFrame(() => {
    const all = adults(), k = all.filter(a => a.summoned).length;
    UI.objective(k < all.length ? `Bring everyone to the fire — ${k} of ${all.length}` : "Stand at the fire with them");
    let best = null, bd = Infinity;
    for (const a of all) if (!a.summoned) { const d = Math.hypot(a.pos.x - pl.pos.x, a.pos.z - pl.pos.z); if (d < bd) { bd = d; best = a; } }
    mark(best || [FIRE.x, FIRE.z, w.cy + 1]);
  });
  await until(() => adults().every(a => a.summoned) && Math.hypot(pl.pos.x - FIRE.x, pl.pos.z - FIRE.z) < 4.5);
  obj(); mark(null); UI.objective(null);
  town.onTalk = null; town.talkLabel = null;

  // ---- they come up the road ----
  const r0 = w.road[w.road.length - 30];
  const cartB = new Builder(); PROPS.cart(cartB, 29.2, -283, 0.2); const cart = cartB.build(); cart.position.y = w.heightAt(29.2, -283); w.root.add(cart);
  AUDIO.door(true, 0.3);
  await wait(1.5);
  bark(P.sib, "There. On the road.", 2.5);
  const amt = spawn(AMTMANN, r0.x, r0.z, 0), kes = spawn(KESSLER2, r0.x + 1, r0.z + 0.6, 0), wm = spawn(GUARD(95), r0.x - 1, r0.z + 0.4, 0);
  // every head at the fire turns to the road, and follows them up it
  for (const a of [...town.actors, sib]) a.watch = amt;
  const stand = [[33.2, -304.6], [35.4, -305.2], [31.2, -305.4]];
  [amt, kes, wm].forEach((a, i) => a.walkTo(...stand[i], 1.1).then(() => a.faceTo(FIRE.x, FIRE.z)));
  G.lockMove = true;
  lookAt(amt, 1.5);
  await Promise.race([until(() => !amt.path.length && !kes.path.length), wait(12)]); amt.path = []; kes.path = [];
  await wait(0.8);
  pl.faceTarget = null;
  await say("The Amtmann", "Which of you is master here?");
  await say(YOU(), "Nobody's master. We built it together.");
  lookAt(kes, 2);
  await say("Kessler", "Those two, Herr Amtmann. The merchant's two — you see? Just as I said. Forty thaler, and I'll take half for the finding.");
  lookAt(amt, 2);
  const scroll = amt.hold(makeScroll()); void scroll;
  await say("The Amtmann", "By warrant of the Honourable Council of Hamburg: the children of the grain merchant, whose name is struck from the rolls, to be returned to the city, to answer —");
  await say("Marta", "Then you'll return us with them. We're all of us from somewhere.");
  await say("Tomas", "There's forty thaler of timber on that stack. Go and fell your own.");
  await say("The Amtmann", "...I did not come here for a quarrel with honest people.");
  await say("Kessler", "Honest! Harbour thieves and runaways, the lot of them —");
  await wait(0.6);
  // someone else on the road, running
  const jak = spawn(JAKOB, r0.x, r0.z, 0), hen = spawn(HENNING, r0.x + 0.8, r0.z - 0.5, 0);
  jak.walkTo(34.2, -303.2, 2.6).then(() => jak.faceTo(amt.pos.x, amt.pos.z)); hen.walkTo(36.4, -303.8, 2.2).then(() => hen.faceTo(FIRE.x, FIRE.z));
  bark("Jakob", "Wait — wait! Herr Amtmann! In the Council's name!", 3);
  lookAt(jak, 1.5);
  await Promise.race([until(() => !jak.path.length), wait(12)]); jak.path = [];
  await wait(0.6);
  jak.hold(makeScroll());
  await say("Jakob", "The merchant's ledger. You carried it to me yourself, the night before they came.");
  await say("Jakob", "Two hundred and twelve sacks, and not one short. And the Council's tithe-book wrote them down as two hundred and sixty.");
  await say("Jakob", "Councillor Brandt took the difference, three years running. When your father's books showed it, Brandt called it malice, and the Council believed him.");
  await say("Jakob", "The Riga master swore to it before the Council in August. Brandt is in the cells. The sentence is struck — and your father's name is written back in the rolls. They read it out in the square. The same square.");
  lookAt(amt, 2);
  await say("The Amtmann", "Then this paper is worth nothing.");
  await say("Kessler", "And my forty thaler?");
  await say("The Amtmann", "Go home, Kessler.");
  kes.walkTo(r0.x, r0.z, 1.3).then(() => kes.remove());
  amt.walkTo(r0.x + 1, r0.z, 1.1).then(() => amt.remove()); wm.walkTo(r0.x - 1, r0.z, 1.1).then(() => wm.remove());
  await wait(2);
  for (const a of [...town.actors, sib]) a.watch = null;
  lookAt(jak, 2); jak.facePlayer();
  await say("Jakob", "Your father's house stands empty on the Deichstraße. The Council owes you that much, at least. Come home.");
  lookAt(sib, 2); sib.facePlayer();
  await say(P.sib, "...It's yours to say. You carried the ledger.");
  look(null);
  const choice = await G.choose("Where is home?", [`Stay — ${S.name} is home now`, "Go back to Hamburg"]);
  lookAt(sib, 2);
  if (choice === 0) {
    await say(YOU(), "We stay.");
    await say(P.sib, "Father said the city is good to those it loves. I'd rather live somewhere that's good to everyone.");
    lookAt(jak, 2);
    await say("Jakob", "...Then I'll sell the house, and send you what it fetches. Seed, and nails, and a saw that isn't older than I am.");
  } else {
    await say(YOU(), "We go back. For a while.");
    await say(P.sib, "To see his name written. And then we come back up this road, with a cart.");
    lookAt(jak, 2);
    await say("Jakob", "Then come in the morning, and ride with me. I'll wait.");
  }
  await wait(1.5);
  look(null);
  await fade(1, 3);
  S.days = 5.3;                          // the first frost: winter is a day off
  // what the house fetched: the settlement's first real money, for research above all
  if (!S.houseSold) { S.houseSold = true; S.coin = (S.coin || 0) + 70; }
  town.persist();
  writeSave({ unlocked: further((loadSave() || {}).unlocked || 1, 15), finishedTutorial: true, reckoning: choice === 0 ? "stayed" : "went" });
  if (choice === 1) await narrate("We went down the road to Hamburg, and saw his name in the rolls, in a clerk's good hand. By spring we had sold the house, and we came back up the road with a cart of seed and nails.", 6);
  else await narrate("Jakob sold the house on the Deichstraße. By spring a cart came up the road with seed, and nails, and a saw.", 5);
  await narrate("And with it, what was left of what the house fetched: seventy Deutsche Mark, in a purse sewn into the lining.", 4.5);
  await narrate(`${S.name} is yours. Build, fell, sow — and see who comes up the road.`, 4.5);
  await narrate("Two summers went by like that. And then, in the August of 1686, Jakob came up the road again.", 5);
  return startChapter(15);
}

// ===========================================================================
//  PART THREE: THE WARS. The Danes before Hamburg — a battle on the city's works, fought as the battles are, with your
//  company to command — and the Emperor's commission after it: the campaign, with you at the head of an army. All of it
//  well past the demo's Part One (the first six chapters): none of it reaches them
// ===========================================================================
const COLONEL = { model: "townsman", name: "Colonel Wendt", coat: 0x8a2622, legs: 0x2a2620, hair: 0x5a4a3a, hat: "hat", hatColor: 0x1e1a18, beard: 0x4a3a2a, seed: 88 };
// (the settlement as it stands, its people about it, and your brother or sister at the fire)
function settleScene(w, atmo, day = 2) {
  setAtmo(atmo); G.bugs.setKind("flies"); AUDIO.music(null); AUDIO.wind(true, 0.3);
  const pl = G.player, town = startTown(w, Object.keys(BUILDINGS)), S = town.S;
  town.day = day;   // (the season shown: these are summer's chapters — only shown, the settlement's own calendar untouched)
  S.name ??= "Forester's Clearing";
  town.spawnPeople(); town.sitesAll();
  w.lightFire(true); w.setFire(0.5);
  const sib = spawn(sibling(), FIRE.x + 1.4, FIRE.z + 0.6, -Math.PI / 2);
  pl.place(CABIN.x + Math.sin(CABIN.ry) * 4.2, CABIN.z + Math.cos(CABIN.ry) * 4.2, CABIN.ry + Math.PI);
  return { town, S, sib };
}
async function chDanes(w) {
  const { town, S, sib } = settleScene(w, "morning");
  await wait(0.2);
  const c = card("August 1686", "XIV. The Danes before Hamburg", 3.6);
  await wait(1.2); fade(0, 2.4); await c;
  const r0 = w.road[w.road.length - 30];
  const jak = spawn(JAKOB, r0.x, r0.z, 0);
  jak.walkTo(FIRE.x - 2.4, FIRE.z + 1.4, 2.6);
  bark("Jakob", "Is the kettle on? I've ridden since Bergedorf.", 3);
  lookAt(jak, 1.5);
  await Promise.race([until(() => !jak.path.length), wait(14)]); jak.path = [];
  G.lockMove = true; jak.facePlayer(); lookAt(jak, 2);
  await say("Jakob", "The King of Denmark is before Hamburg. Christian himself, with his siege guns, and an army round the walls from the Elbe to the Alster.");
  await say("Jakob", "He says the city owes him homage, as Holstein's lord. The Council says it owes homage to the Emperor and to no one else, and has shut the gates.");
  await say(YOU(), "And the charter?");
  await say("Jakob", "That's why I've ridden. A free settlement under the Council's protection sends what men it can when the city calls. The city is calling.");
  lookAt(sib, 2); sib.facePlayer();
  await say(P.sib, "Three years ago they'd have hanged us at the Marsh Gate. Now they want us on the walls.");
  await say(P.sib, "...But it's Father's city. And the charter is the only thing that keeps the next Brandt off this road.");
  lookAt(jak, 2);
  await say("Jakob", "The Duke of Celle is marching with the Lüneburg regiments, but he's days off yet. Until he comes it's the citizens on the works, and whoever answers.");
  await say("Jakob", "The Council's sergeants will put a coat and a musket on every one of you at the Steintor. You'll stand with the militia on the works by the Elbe, facing the Danish camp.");
  look(null);
  const choice = await G.choose("Who goes to Hamburg?", ["Every able hand: the most muskets", "Only those who volunteer: fewer, but steady"]);
  lookAt(sib, 2);
  if (choice === 0) await say(P.sib, "Then the settlement's empty for a fortnight. Marta can keep the fire.");
  else await say(P.sib, "Better ten who'll stand than twenty who'll run. I'll ask at the fire tonight.");
  look(null); G.lockMove = false;
  const P3 = { ...((loadSave() || {}).part3 || {}), company: choice };
  writeSave({ part3: P3 });
  await fade(1, 2.5);
  await narrate("Two days down the road we had come up three years before, and in at the Steintor, where the Council's sergeants handed out coats and muskets from the city's store.", 6);
  await narrate("By the afternoon we were on the works by the Elbe, with the city's militia, looking out at the Danish tents.", 4.5);
  // the battle: your company (the first of your side's, yours to command), the city's militia beside it, the Danes
  const H = battleById("hamburg");
  const mus = choice === 0 ? { musketeer: 12, pike: 4 } : { musketeer: 8, pike: 2, grenadier: 3 };
  // (the city itself at your back: Hamburg's stone walls, its defenders on the walk behind the parapet and its guns in the
  //  embrasures — not a field redoubt — and the Danish tents across the field)
  const b = { ...H, campaign: true, fort: null,
    map: { ...H.map, things: [["town", -1, 3, 1, 1686, 0, "hamburg"], ...H.map.things.filter(t => t[0] === "tents" || t[0] === "skyline" || t[0] === "ships")] },
    sides: [{ ...H.sides[0], name: `The city's militia, and the company from ${S.name}`, cos: [{ uni: "hamburg", muster: mus, guns: 0, call: { musketeer: "Militiaman" } }, ...H.sides[0].cos] }, H.sides[1]],
    after: ["The works held. Days later the Duke of Celle's regiments came up the Elbe road, and King Christian struck his camp and went home. Hamburg stayed free.",
      "The Danes drove you off the works by the Elbe, but the city held behind its walls until the Duke of Celle's regiments came up the road. King Christian struck his camp and went home. Hamburg stayed free."],
    onEnd: (won, killed, lost) => writeSave({ chapter: 16, unlocked: further((loadSave() || {}).unlocked || 1, 16), part3: { ...P3, hamburg: won ? "held" : "driven", killed, lost } }) };
  G.storyBattle(b, 16);
}
async function chCommission(w) {
  const P3 = (loadSave() || {}).part3 || {};
  const { S, sib } = settleScene(w, "afternoon", 3);
  // (come back to once the commission is taken: the Emperor's army, or home)
  if (P3.commission) {
    await wait(0.2); fade(0, 1.5);
    const ch = await G.choose("The Emperor's army is waiting", ["Back to the Emperor's army", `Stay at ${S.name}`]);
    if (ch === 0) return G.storyCampaign();
    return startChapter(14);
  }
  await wait(0.2);
  const c = card("Late summer, 1686", "XV. The Emperor's Commission", 3.6);
  await wait(1.2); fade(0, 2.4); await c;
  const r0 = w.road[w.road.length - 30];
  const jak = spawn(JAKOB, r0.x, r0.z, 0), col = spawn(COLONEL, r0.x + 0.9, r0.z - 0.5, 0);
  jak.walkTo(FIRE.x - 2.4, FIRE.z + 1.4, 2.4); col.walkTo(FIRE.x - 3.2, FIRE.z + 0.2, 2.2);
  lookAt(jak, 1.5);
  await Promise.race([until(() => !jak.path.length && !col.path.length), wait(14)]); jak.path = []; col.path = [];
  G.lockMove = true; jak.facePlayer(); col.facePlayer(); lookAt(jak, 2);
  const held = P3.hamburg !== "driven";
  if (held) await say("Jakob", "The Danes are gone. Christian struck his camp the day the Duke's regiments came up, and went home. Hamburg's free, and the Council knows who stood on the Elbe works.");
  else await say("Jakob", "The Danes are gone. They drove you off the Elbe works, but you held them long enough: the Duke's regiments came up, and Christian struck his camp. The Council knows who stood there first.");
  lookAt(col, 2);
  await say("Colonel Wendt", "Colonel Wendt, of the Duke of Celle's foot. I watched your company on the works, from the far bastion.");
  await say("Colonel Wendt", "The Duke is sending regiments to the Emperor's war in Hungary. The Emperor's army has been before Buda all summer, and Buda has been the Sultan's for a hundred and forty-five years.");
  await say("Colonel Wendt", "The Emperor wants officers who keep their men together when it goes badly. I have commissions to fill, and one has your name on it, if you'll take it: command of an army of the Emperor's.");
  await say(YOU(), "I'm a forester. I fell trees.");
  await say("Colonel Wendt", held ? "You held a line of militia against the King of Denmark's grenadiers. Most colonels I know couldn't." : "You held a line of militia against the King of Denmark's grenadiers longer than anyone thought you would. That's the whole of the trade.");
  lookAt(sib, 2); sib.facePlayer();
  await say(P.sib, "Go. The settlement will be here when you come back. I'll keep the ledger, and it'll balance.");
  look(null);
  const choice = await G.choose("The Emperor's commission", ["Take the Emperor's commission", `Stay at ${S.name}`]);
  G.lockMove = false;
  if (choice === 1) {
    lookAt(col, 2);
    await say("Colonel Wendt", "The commission will keep. If you change your mind, Jakob knows where to find me.");
    look(null);
    await fade(1, 2.5);
    await card("Free play", S.name, 3.5);
    return startChapter(14);
  }
  writeSave({ part3: { ...P3, commission: true } });
  await fade(1, 2.5);
  await narrate("So the forester out of Hamburg rode south-east with Colonel Wendt, down the Elbe and across Bohemia, to the Emperor's army on the Danube.", 6);
  await narrate("The campaign is yours to command. The Home button at the top of the map brings you back to the settlement whenever you like.", 5);
  G.storyCampaign();
}

// ---------------------------------------------------------------------------
//  Henning's cart: every third morning he comes up the road, and he trades
// ---------------------------------------------------------------------------
// Every DM in the settlement comes from outside it. He buys what you have too
// much of and sells what you are short of — and the odd thing that makes work go faster.
// Traders on the road: they come up to the top of the clearing on their days, buy and sell, and go.
// Every DM in the settlement comes from outside it — from them, or from a market.
function trader(w, town, spec) {
  const S = town.S;
  let here = null;
  const arrive = () => {
    const r0 = w.road[w.road.length - 30];
    const [cx, cz, stand] = spec.at;
    const cartB = new Builder(); PROPS.cart(cartB, cx, cz, 0.2); const cart = cartB.build(); cart.position.y = w.heightAt(cx, cz); w.root.add(cart);
    const h = spawn(spec.look, r0.x, r0.z, 0);
    glance(town.actors, h, 7);
    h.walkTo(stand[0], stand[1], 1.4).then(() => { if (h.root.parent) { h.faceTo(CLEARING.x, CLEARING.z); h.person.setPose("armsCrossed"); } });
    const it = w.addInteract({ get x() { return h.pos.x; }, get z() { return h.pos.z; }, get y() { return h.pos.y + 1.4; }, reach: 2.6, label: `Trade with ${spec.name}`,
      use: () => (G.guide && G.guide("trade"), G.openTrade && G.openTrade(spec.title, () => `Your purse ${G.dm(G.body.purse)} DM · the treasury ${G.dm(S.coin)} DM`, spec.offers(S), () => { town.persist(); town.showStore && town.showStore(); SFX.pickup(); })) });
    here = { h, cart, it, name: spec.name.split(" ")[0] };
    // (the settlers know when a trader is in, to sell him what they've made of their own)
    (town.tradersHere ??= new Set()).add(here);
    UI.hint(spec.hello, 6);
    G.report && G.report(`${spec.name} has come up the road with a cart to trade.`, "trade");
    tutor("trade", "", [["F", "beside a trader: buy and sell"]], 7);
  };
  const leave = () => {
    const { h, cart, it } = here; town.tradersHere && town.tradersHere.delete(here); here = null;
    w.removeInteract(it);
    const r0 = w.road[w.road.length - 30];
    h.person.setPose("idle");
    h.walkTo(r0.x, r0.z, 1.4).then(() => { h.remove(); w.root.remove(cart); });
  };
  const off = onFrame(() => {
    const f = town.frac, due = spec.due(town.day) && f > 0.1 && f < 0.6;
    if (due && !here) arrive();
    else if (!due && here) leave();
  });
  return () => { off(); if (here) leave(); };
}
G.saveChest = () => writeSave({ chest: (G.chest || []).map(x => x || null) });
// your own trade with a trader: arrows bought out of your own purse, and what you have put in your chest
// sold into it. The treasury is the settlement's, and only the settlement's trades draw on it.
function ownOffers(arrows, price) {
  const b = G.body, out = [];
  out.push({ label: `Buy ${arrows} arrows — your purse`, note: "For the bow.", get: `${price} DM`, can: () => (b.purse || 0) >= price, do: () => { b.purse -= price; b.dirty = true; G.player.arrows = (G.player.arrows || 0) + arrows; } });
  for (const it of (G.chest || []).filter(Boolean)) {
    const per = SELL_PRICE[it.icon]; if (!per) continue;
    const n = it.n || 1, pay = Math.floor(n * per); if (pay < 1) continue;
    out.push({ label: `Sell your ${it.name.toLowerCase()} (${n}) from your chest`, note: "What you gathered yourself: the DM is yours.", get: `+${pay} DM`, can: () => (G.chest || []).includes(it),
      do: () => { const i = G.chest.indexOf(it); if (i < 0) return; G.chest[i] = null; b.purse = (b.purse || 0) + pay; b.dirty = true; writeSave({ chest: G.chest.map(x => x || null) }); } });
  }
  return out;
}
// Henning, from the kiln, every third day: he buys what the settlement makes, and sells rye and good iron
function hennings(w, town) {
  return trader(w, town, {
    name: "Henning", title: "Henning's cart", look: HENNING, at: [29.2, -283, [30.4, -287.5]], due: d => d % 3 === 1,
    hello: "Henning's cart is at the top of the clearing, on the road. Sell him logs, bread and rye for DM — and he has things to sell.",
    offers: S => [
      { label: "Sell 6 logs", note: "Good dry spruce for the kilns.", get: "+2 DM", can: () => S.store >= 6, do: () => { S.store -= 6; S.coin += 2; } },
      { label: "Sell 6 loaves", note: "He knows a miller's wife who'll take them.", get: "+3 DM", can: () => S.bread >= 6, do: () => { S.bread -= 6; S.coin += 3; }, swap: { icon: "bread", n: 6, price: 3, sell: true } },
      { label: "Sell 25 rye", note: "", get: "+2 DM", can: () => S.rye >= 25, do: () => { S.rye -= 25; S.coin += 2; }, swap: { icon: "rye", n: 25, price: 2, sell: true } },
      { label: "Buy 25 rye", note: "A day's food for five.", get: "4 DM", can: () => S.coin >= 4, do: () => { S.coin -= 4; S.rye += 25; }, swap: { icon: "rye", n: 25, price: 4 } },
      { label: "Buy a good saw", note: "Trees come down quicker — for you and the woodcutters.", get: "10 DM", can: () => S.coin >= 10 && !S.upgrades.saw, done: () => S.upgrades.saw, do: () => { S.coin -= 10; S.upgrades.saw = true; } },
      { label: "Buy iron axe heads", note: "The woodcutters fell a third quicker.", get: "14 DM", can: () => S.coin >= 14 && !S.upgrades.axes, done: () => S.upgrades.axes, do: () => { S.coin -= 14; S.upgrades.axes = true; } },
      ...ownOffers(12, 4).map(o => ({ ...o, own: true })),
    ],
  });
}
// Tobias the pedlar, out of Lübeck, every fourth day: a pack-cart of everything, dear, and he buys planks, bricks and meat
const PEDLAR = { model: "townsman", name: "Tobias", coat: 0x5a3a2a, legs: 0x2e2a24, hair: 0x3a2a1e, hat: "tricorn", hatColor: 0x2a2420, vest: 0x9a7a3a, seed: 91 };
function pedlar(w, town) {
  return trader(w, town, {
    name: "Tobias the pedlar", title: "Tobias's pack-cart", look: PEDLAR, at: [25.2, -284.5, [26.6, -288.6]], due: d => d % 4 === 3,
    hello: "A pedlar has come up the road — Tobias, out of Lübeck. He sells food, arrows, tools and iron, and buys planks, bricks, meat — and any dish you've cooked, for what he thinks it's worth.",
    offers: S => [
      // food first: a pedlar on a hungry road sells what keeps
      { label: "Buy a sack of rye", note: "25 rye: a day's food for five.", get: "4 DM", can: () => S.coin >= 4, do: () => { S.coin -= 4; S.rye = (S.rye || 0) + 25; }, swap: { icon: "rye", n: 25, price: 4 } },
      { label: "Buy 15 loaves", note: "Lübeck bread, hard but sound: a day's food for five.", get: "5 DM", can: () => S.coin >= 5, do: () => { S.coin -= 5; S.bread = (S.bread || 0) + 15; }, swap: { icon: "bread", n: 15, price: 5 } },
      { label: "Buy a crate of smoked herring", note: "Ten meat's worth: a day's food for five.", get: "5 DM", can: () => S.coin >= 5, do: () => { S.coin -= 5; S.meat = (S.meat || 0) + 10; }, swap: { icon: "cookedmeat", n: 10, price: 5 } },
      { label: "Buy iron tools", note: "A set for one pair of hands: they work a quarter faster.", get: "8 DM", can: () => S.coin >= 8, do: () => { S.coin -= 8; S.tools = (S.tools || 0) + 1; } },
      { label: "Buy 4 iron", note: "Swedish bar iron.", get: "10 DM", can: () => S.coin >= 10, do: () => { S.coin -= 10; S.iron = (S.iron || 0) + 4; }, swap: { icon: "iron", n: 4, price: 10 } },
      { label: "Buy 10 stone", note: "Cut, and heavy on his poor horse.", get: "5 DM", can: () => S.coin >= 5 && (S.stone || 0) + 10 <= G.town.stoneCap, do: () => { S.coin -= 5; S.stone = (S.stone || 0) + 10; }, swap: { icon: "stone", n: 10, price: 5 } },
      { label: "Buy a rye seed", note: "To sow a new field.", get: "3 DM", can: () => S.coin >= 3, do: () => { S.coin -= 3; S.seed = +((S.seed || 0) + 1).toFixed(2); }, swap: { icon: "seed", n: 1, price: 3 } },
      { label: "Buy a barrel of salt pork", note: "12 meat: a day's food for six.", get: "6 DM", can: () => S.coin >= 6, do: () => { S.coin -= 6; S.meat = (S.meat || 0) + 12; }, swap: { icon: "cookedmeat", n: 12, price: 6 } },
      { label: "Sell 6 planks", note: "", get: "+4 DM", can: () => (S.planks || 0) >= 6, do: () => { S.planks -= 6; S.coin += 4; }, swap: { icon: "planks", n: 6, price: 4, sell: true } },
      { label: "Sell 10 bricks", note: "", get: "+5 DM", can: () => (S.bricks || 0) >= 10, do: () => { S.bricks -= 10; S.coin += 5; }, swap: { icon: "bricks", n: 10, price: 5, sell: true } },
      // ore and metal: he takes it down to Lübeck, to the foundries
      ...[["copperore", "copperore", "copper ore", 5, 5], ["tinore", "tinore", "tin ore", 5, 5], ["ore", "ironore", "iron ore", 5, 6], ["copper", "copper", "copper", 3, 6], ["tin", "tin", "tin", 3, 6], ["bronze", "bronze", "bronze", 3, 9], ["iron", "iron", "iron", 3, 9]].map(([k, icon, name, n, price]) =>
        ({ label: `Sell ${n} ${name}`, note: "For the foundries in Lübeck.", get: `+${price} DM`, can: () => (S[k] || 0) >= n, do: () => { S[k] -= n; S.coin += price; }, swap: { icon, n, price, sell: true } })),
      ...dishOffers().map(o => ({ ...o, own: true })),
      ...ownOffers(20, 7).map(o => ({ ...o, own: true })),
    ],
  });
}

// ===========================================================================
//  THE FREE COMPANY — the Reckoning's last account, in free play
// ===========================================================================
// Some while into free play (Father's name restored, or the third year), Jakob rides up the road: Brandt is out,
// and has spent what he had left on a free company, to burn the place where the ledger was hidden. Nine days to
// make ready: walls, arms, a watch, the raiders' camps cleared (each one left standing sends its men to swell the
// company), and sixty DM to the Amtmann puts his men on the lower road. Then, at dusk, they come up it — in two
// waves, the captain with the second. Cut him down and it's over; go down yourself, or let him get away, and they
// come back for the rest in six days, fewer by the ones you put in the grass. Won, the Amtmann comes up the road
// the next morning with the Council's bounty, and a charter.
const PREP = { walls: 8, arms: 4, watch: 3 };
function freeCompany(w, town, raids, camps) {
  const S = town.S, pl = G.player;
  const stand = [FIRE.x + 1.6, FIRE.z + 3.4];
  let jak = null, it = null, amt = null, amtIt = null, busy = false;
  const R = () => S.reck;
  const persist = () => town.persist();
  const prep = () => {
    const walls = S.buildings.filter(b => b.done && BUILDINGS[b.type] && BUILDINGS[b.type].wall).length;
    const arms = ["spears", "swords", "battleaxes", "muskets"].reduce((n, k) => n + (S[k] || 0), 0);
    const watch = S.people.filter(p => p.job === "watch" && !p.child).length;
    const open = camps.places().filter(p => camps.state(p.name).cleared == null).length;
    return { walls, arms, watch, open, paid: !!(R() && R().paid) };
  };
  // how many come: a dozen, two more for every camp left standing, four fewer with the Amtmann's men on the road,
  // and fewer by every one already put down
  const size = () => { const p = prep(), r = R() || {}; return Math.max(6, Math.min(18, 12 + p.open * 2 - (p.paid ? 4 : 0) - (r.cut || 0))); };
  const status = () => {
    const p = prep(), left = R().due - town.day;
    const tick = (ok, t) => ok ? `✓ ${t}` : t;
    return [left <= 0 ? "The Free Company comes tonight" : `The Free Company in ${left} day${left === 1 ? "" : "s"}`,
      tick(p.walls >= PREP.walls, `walls ${Math.min(p.walls, PREP.walls)}/${PREP.walls}`), tick(p.arms >= PREP.arms, `arms ${Math.min(p.arms, PREP.arms)}/${PREP.arms}`),
      tick(p.watch >= PREP.watch, `watch ${Math.min(p.watch, PREP.watch)}/${PREP.watch}`), tick(!p.open, p.open ? `${p.open} camp${p.open === 1 ? "" : "s"} standing` : "camps cleared"),
      tick(p.paid, p.paid ? "the Amtmann's men" : "the Amtmann (60 DM)")].join(" · ");
  };
  town.reckNote = () => { const r = R(); return r && r.stage === "riding" ? "Jakob has ridden up the road — he's at the fire" : r && r.stage === "warned" ? status() : r && r.stage === "won" && amt ? "The Amtmann has come up the road" : null; };

  // ---- Jakob, at the fire for as long as it lasts ----
  const placeJakob = (walk) => {
    if (jak) return;
    const r0 = w.road[w.road.length - 30];
    jak = spawn(JAKOB, walk ? r0.x : stand[0], walk ? r0.z : stand[1], 0);
    if (walk) jak.walkTo(stand[0], stand[1], 2.2).then(() => jak && jak.faceTo(FIRE.x, FIRE.z)); else jak.faceTo(FIRE.x, FIRE.z);
    it = w.addInteract({ get x() { return jak.pos.x; }, get z() { return jak.pos.z; }, get y() { return jak.pos.y + 1.4; }, reach: 2.6,
      label: () => R().stage === "riding" ? "Talk to Jakob — he's ridden all night" : "Talk to Jakob — how it stands",
      use: () => { if (!busy) talkJakob().catch(e => { busy = false; if (e !== ABORT) throw e; }); } });
  };
  const dropJakob = () => { if (it) w.removeInteract(it); it = null; if (jak) { const j = jak; jak = null; const r0 = w.road[w.road.length - 30]; j.walkTo(r0.x, r0.z, 1.4).then(() => j.remove()); } };
  const scene = async f => {
    busy = true; G.lockMove = true; mark(null);
    try { await f(); } finally { G.lockMove = false; look(null); busy = false; }
  };
  async function talkJakob() {
    const r = R();
    if (r.stage === "riding") return scene(async () => {
      lookAt(jak, 2.5); jak.facePlayer();
      await say("Jakob", "I've ridden all night. Brandt is out.");
      await say("Jakob", "The Council let him buy his way onto a ship for Bergen. He sold the passage instead, and everything else he had left.");
      await say("Jakob", "He's hired a free company with it — swords out of the Mecklenburg wars, and a captain called Wolff, who has burned better places than this for less.");
      await say(YOU(), "For what? The ledger's read. It's done.");
      await say("Jakob", "He says the ledger was forged, here, and he means there to be nothing left of the place to say otherwise. Nor of you.");
      await say("Jakob", "They're mustering at Bergedorf. Nine days, perhaps. They'll come up the road at dusk — they always do.");
      await say(P.sib, "Then we have nine days.");
      await say("Jakob", "Put up walls — eight lengths at least. Get blades into hands: four, from the smith or bought. A watch of three who know what they're doing.");
      await say("Jakob", "And the raiders in the woods. Wolff's been paying them. Every camp you leave standing is more swords at your gate.");
      await say("Jakob", "The Amtmann owes you a debt, and knows it. Sixty DM, and he'll put his own men on the lower road — fewer of Wolff's will get past them.");
      await say("Jakob", "I'll stay. I'm no use with a sword, but I can count.");
      Object.assign(r, { stage: "warned", due: town.day + 9, tries: r.tries || 0 });
      S.raid.next = Math.max(S.raid.next || 0, r.due + 5);
      persist();
      G.report && G.report("Councillor Brandt is out of the cells, and has hired a free company under a Captain Wolff. It is said they will come up the road within nine days.", "big");
      UI.hint("The Free Company comes in nine days. Make ready: walls, arms, a watch, the camps cleared — and the Amtmann's men, for 60 DM from the treasury (talk to Jakob). It shows on the objective.", 9);
    });
    // how it stands, and the Amtmann's men
    return scene(async () => {
      lookAt(jak, 2.5); jak.facePlayer();
      const p = prep(), left = r.due - town.day;
      await say("Jakob", `${left <= 0 ? "Tonight." : `${left} day${left === 1 ? "" : "s"}.`} By my count they'll be ${size()} — ${p.open ? `the camps you've left will add to them` : "and the woods are quiet, thanks to you"}.`);
      const opts = [r.paid ? "The Amtmann's men are on the road" : `Send 60 DM to the Amtmann for his men${(S.coin || 0) < 60 ? ` (the treasury has ${Math.floor(S.coin || 0)})` : ""}`, "That's all, Jakob"];
      look(null);
      const c = await G.choose("Jakob", opts);
      lookAt(jak, 2.5);
      if (c === 0 && !r.paid) {
        if ((S.coin || 0) < 60) { await say("Jakob", "Sixty, he said. Not a pfennig less — he has his own men to feed."); return; }
        S.coin -= 60; r.paid = true; persist(); town.showStore && town.showStore();
        await say("Jakob", "I'll write tonight. He'll hold the ford below Bergedorf: there'll be four fewer of them on the road.");
        G.report && G.report("The Amtmann's men will hold the ford below Bergedorf against Brandt's company.", "big");
      } else await say("Jakob", "Go on, then. I'll be here.");
    });
  }

  // ---- the night itself ----
  raids.onSiegeOver = ({ won, down }) => {
    const r = R(); if (!r) return;
    if (won) {
      r.stage = "won"; r.wonDay = town.day;
      S.swords = (S.swords || 0) + 4;
      persist();
      setTimeout(() => G.town === town && bark(P.sib, "They left their swords in the grass. Four of them, good ones. We'll keep them.", 5), 4000);
      G.report && G.report(`Brandt's free company was broken at the gate. Captain Wolff is cut down${down > 1 ? `, and ${down - 1} of his men with him` : ""}; the rest ran back down the road.`, "big");
      dropJakob();
    } else {
      r.cut = (r.cut || 0) + down; r.tries = (r.tries || 0) + 1;
      r.stage = "warned"; r.due = town.day + 6; S.raid.next = Math.max(S.raid.next || 0, r.due + 5);
      persist();
      setTimeout(() => G.town === town && bark(P.sib, `Wolff got away. He'll be back for the rest — six days, Jakob says. ${down ? `But there are ${down} fewer of them now.` : ""}`, 6), 7000);
      G.report && G.report(`Brandt's free company came up the road at dusk and was not stopped. Captain Wolff is still at large, and they will come again.`, "big");
    }
  };

  // ---- the morning after: the Amtmann, with the bounty and a charter ----
  async function talkAmtmann() {
    return scene(async () => {
      lookAt(amt, 2.5); amt.facePlayer();
      await say("The Amtmann", "Wolff's company is broken. The ones who ran were taken at the ford — and Brandt with the baggage, in a carter's coat.");
      await say("The Amtmann", "He'll hang in Hamburg this time. No ships.");
      amt.hold(makeScroll());
      await say("The Amtmann", "The Council sends the bounty on Wolff: a hundred Deutsche Mark. And this.");
      await say("The Amtmann", `A charter. ${S.name} is a free settlement under the Council's protection, and answers to no councillor's tithe-book again.`);
      lookAt(sib(), 2);
      await say(P.sib, "Father would have liked that. A ledger that balances.");
      look(null);
      S.coin = (S.coin || 0) + 100; S.charter = town.day;
      // (word gets round the woods: the raiders keep away a while)
      S.raid.count = Math.max(0, (S.raid.count || 0) - 3); S.raid.next = Math.max(S.raid.next || 0, town.day + 10);
      R().stage = "done"; persist(); town.showStore && town.showStore();
      G.report && G.report(`The Council's charter: ${S.name} is a free settlement. Councillor Brandt is to hang in Hamburg.`, "big");
      if (amtIt) w.removeInteract(amtIt); amtIt = null;
      const a = amt, r0 = w.road[w.road.length - 30]; amt = null;
      a.walkTo(r0.x, r0.z, 1.2).then(() => a.remove());
      await card("The account is closed", S.name + " — a free settlement", 3.5);
      await narrate("A hundred DM for the treasury, and four swords from the grass. And the road, for once, quiet.", 5);
    });
  }
  const sib = () => town.sibActor || jak || amt;

  // a reload part-way: Jakob back at the fire; a siege broken off is still to come tonight
  if (R() && R().stage === "siege") { R().stage = "warned"; R().due = Math.max(R().due, town.day); }
  if (R() && (R().stage === "riding" || R().stage === "warned")) placeJakob(false);

  onFrame(() => {
    const r = R(), f = town.frac, free = G.mode === "play" && !UI.dialogOpen && !G.cine && !G.lockMove && !busy && !(w.cave && w.cave.inside);
    if (!r) {
      if (!free || raids.active || f < 0.15 || f > 0.5) return;
      if (!(S.nameRestored != null || town.day >= 3 * YEAR) || town.day < 10) return;
      S.reck = { stage: "riding", day: town.day }; persist();
      placeJakob(true); mark(jak);
      AUDIO.door && AUDIO.door(true, 0.3);
      bark(P.sib, "A rider on the road — it's Jakob. He's ridden that horse half to death. Something's wrong.", 5);
      return;
    }
    if (r.stage === "riding" && jak && !G.marker) mark(jak);
    // dusk on the day: they come
    if (r.stage === "warned" && town.day >= r.due && f > 0.56 && f < 0.7 && free && !raids.band.length) {
      r.stage = "siege"; persist();
      raids.start({ n: size(), siege: true });
      return;
    }
    // the morning after: the Amtmann up the road
    if (r.stage === "won" && !amt && town.day > r.wonDay && f > 0.12 && f < 0.6 && free) {
      const r0 = w.road[w.road.length - 30];
      amt = spawn(AMTMANN, r0.x, r0.z, 0);
      amt.walkTo(stand[0], stand[1], 1.2).then(() => amt && amt.faceTo(FIRE.x, FIRE.z));
      amtIt = w.addInteract({ get x() { return amt.pos.x; }, get z() { return amt.pos.z; }, get y() { return amt.pos.y + 1.5; }, reach: 2.8, label: "Talk to the Amtmann",
        use: () => { if (!busy) talkAmtmann().catch(e => { busy = false; if (e !== ABORT) throw e; }); } });
      mark(amt);
      bark(P.sib, "The Amtmann's on the road — on his own horse this time, and smiling. That'll be a first.", 5);
    }
  });
}

// ===========================================================================
//  XIV. FREE PLAY — the settlement, open-ended
// ===========================================================================
// Multiplayer, co-op: someone else's colony, as their game says it is. Built from their settlement's state the same way
// a save is loaded, and drawn the same; but their game keeps the time and does all the work (see mp/colony.js), so
// here nothing is set going — no settlers sent to work, no traders, no raiders of our own.
export const FREE_DAY = 480;
export function startReplica(snap) {
  const w = new Woods();
  setWorld(w);
  const S = snap.S;
  const town = new Town(w, S, () => {}, { keepClear: [[FIELD.x, FIELD.z, 5]] });
  town.replica = true; town.techGates = true; town.researchGates = true;
  town.unlocked = new Set([...Object.keys(BUILDINGS), "path"]);
  G.town = town;
  w.showCabin(); w.openTracks.add(3);
  w.setFurniture(S.furniture || null);
  if ((S.homeTier || 1) >= 2) w.setHomeTier(S.homeTier);
  w.cave = new Caves(w);
  { const m = caveMouthSpot(w); w.cave.mouth(m.x, m.z, m.ry); if (m.n >= 0) { w.openTracks.add(m.n); w.caveFork = m.n; } }
  w.cave.found = !!S.caveFound;
  onFrame(dt => w.cave && w.cave.tick(dt));
  G.player.giveAxe(true); if (w.blockAxe) w.blockAxe.visible = false;
  town.t = snap.clock || 0; town.day = Math.floor(town.t / FREE_DAY);
  town.sitesAll();
  dayCycle(w, town, FREE_DAY);
  w.huntOpen = true; w.lightFire(true);
  // (the beasts are the host's, shown here as their game has them; your arrows fly here, and are told to it)
  new Hunt(w, HUNT, {});
  G.bugs.setKind("flies"); SFX.insectLoop(true);
  return { w, town };
}
// which save a multiplayer colony keeps to: its own, out of the six, and never remembered as the one last played
export const MP_SLOT = 9, NATION_SLOT = 8;
export function useSlot(n) { slot = n; }

async function chFree(w) {
  const DAY = 480;
  G.bugs.setKind("flies"); AUDIO.music("settlement"); SFX.insectLoop(true);
  const pl = G.player;
  const town = startTown(w, Object.keys(BUILDINGS));
  // the music follows the life of the place: fighting when raiders are in, a dance on a church day afternoon,
  // quieter airs at evening, the night's and the winter's own, and the settlement's working tunes by day
  { const g0 = GEN; let mt = 0;
    const offMusic = onFrame(dt => {
      if (g0 !== GEN) { offMusic(); return; }
      if ((mt -= dt) > 0) return; mt = 3;
      const t = G.town; if (!t) return;
      const f = t.frac, fight = (t.raids && t.raids.active) || (t.S.revolt && t.S.revolt.active);
      const night = f > 0.76 || f < 0.03, evening = f > 0.62 && !night;
      const sunday = t.day % 4 === 0 && f > 0.25 && f < 0.6 && t.has && t.has("church");
      AUDIO.music(fight ? "battle" : night ? "night" : t.winter ? "winter" : evening ? "evening" : sunday ? "feast" : "settlement");
    }); }
  const S = town.S;
  S.name ??= "Forester's Clearing";
  // free play is Forester's: what can be built and worked waits on what is known (G, the tech tree)
  town.techGates = true;
  town.spawnPeople(); town.sitesAll();
  const sib = spawn(sibling(), FIRE.x + 1.4, FIRE.z + 0.6, -Math.PI / 2);
  sib.settler = { job: "woodcutter" }; sib.homeBed = true; town.work(sib).catch(() => {});
  town.sibActor = sib;
  w.lightFire(true);
  pl.place(CABIN.x + Math.sin(CABIN.ry) * 4.2, CABIN.z + Math.cos(CABIN.ry) * 4.2, CABIN.ry + Math.PI);
  // time: the clock starts where you left it, day and season and all
  town.t = (S.days ?? S.clock ?? 0.1) * DAY;
  town.day = Math.floor(town.t / DAY);
  dayCycle(w, town, DAY);
  hennings(w, town); pedlar(w, town);
  // the deer ride and the woods round it: game to hunt, that comes back as it is taken
  w.huntOpen = true;
  const hunt = new Hunt(w, HUNT, {
    onDown: a => bark(YOU(), a.kind === "deer" ? "Down. Hold F to dress it." : a.kind === "boar" ? "...It's down. Careful — hold F to dress it." : "Got it. Hold F to take it.", 2.5),
    // (its own meat — venison, hare or boar — and the hide off it: four hides make a knapsack)
    onDress: (a, m) => { const k = a.K.meatKind || "meat"; G.packAdd(k, m, ITEM[k] ? ITEM[k].name : "Meat", ITEM[k] ? ITEM[k].note : ""); G.packAdd("hide", a.kind === "boar" ? 2 : 1); town.persist(); },
  });
  // and out in the woods all round: beasts of their own, that keep away from where people live
  hunt.roam();
  const WANT = { deer: 3, hare: 4, boar: 2 };
  const restock = () => { const n = k => hunt.animals.filter(a => a.kind === k && a.alive).length; for (const k in WANT) if (n(k) < WANT[k]) hunt.spawn(k, WANT[k] - n(k)); };
  restock();
  // (and through the day too, a beast at a time, so the ride is never long empty)
  { let rt = 40; onFrame(dt => { if ((rt -= dt) > 0) return; rt = 40; const n = k => hunt.animals.filter(a => a.kind === k && a.alive).length; const k = Object.keys(WANT).find(k => n(k) < WANT[k]); if (k) hunt.spawn(k, 1); }); }
  // the cave where the fork in the road runs out: a couple of days in, your sibling has an idea about it — ore to sell,
  // though it's no use to you yet, with nobody who knows how to forge it
  onFrame(() => {
    const cave = w.cave; if (!cave || !cave.mouthAt || G.mode !== "play") return;
    if (!S.caveAsked) {
      if (town.day < 2 || town.frac < 0.15 || town.frac > 0.6 || UI.dialogOpen || G.cine || G.lockMove || (town.raids && town.raids.active)) return;
      S.caveAsked = true; town.persist();
      const forge = town.has && town.has("forge");
      bark(P.sib, "There's a cave where the fork in the road runs out — I came on it gathering wood. Copper and tin in the rock, iron deeper in. Take a pickaxe and dig some out: Henning and Tobias will pay for ore.", 8);
      setTimeout(() => G.town === town && bark(P.sib, forge ? "And we've a forge now, so we can smelt what you bring back ourselves." : "Mind — we can't use any of it ourselves. Neither of us knows how to forge yet. Put it in your chest and sell it, and keep a little back for when we learn.", 7), 8500);
      // (and not with a wooden pick: copper wants stone at least)
      if ((G.body.tools.pick || 0) < 2) setTimeout(() => G.town === town && bark(P.sib, "But make a stone pickaxe first — a wooden one won't touch copper. A wooden pick at the chopping block, break some of the grey stone round the clearing with it, and then make a stone one.", 9), 17000);
      return;
    }
    if (!S.caveDone) {
      const m = cave.mouthAt;
      // first the stone pickaxe, at the chopping block; then the cave
      if ((G.body.tools.pick || 0) < 2) {
        if (!G.marker || G.marker.cave) G.marker = { x: BLOCK.x, z: BLOCK.z, y: w.cy + 1.4, pickFirst: true };
        if (!cave.inside && Math.hypot(pl.pos.x - m.x, pl.pos.z - m.z) < 6 && !S.pickWarned) { S.pickWarned = true; bark(P.sib, "Not with that. You'll want a stone pickaxe for the copper — come back when you've made one.", 5); }
        return;
      }
      if (G.marker && G.marker.pickFirst) { G.marker = null; if (!S.pickTold) { S.pickTold = true; bark(P.sib, "That'll break copper. Now the cave — it's marked.", 4); town.persist(); } }
      if (cave.inside || Math.hypot(pl.pos.x - m.x, pl.pos.z - m.z) < 5) { S.caveDone = true; town.persist(); if (G.marker && G.marker.cave) G.marker = null; return; }
      if (!G.marker) G.marker = { x: m.x, z: m.z, y: w.heightAt(m.x, m.z) + 2.6, cave: true };
    }
  });
  // and, from the second year, raiders
  const raids = new Raids(w, town);
  onFrame(dt => raids.update(dt));
  // and the settlement's guns, once it has any
  const guns = new Artillery(w, town);
  onFrame(dt => guns.update(dt));
  const racks = new Tannery(w, town);
  onFrame(dt => racks.update(dt));
  // the tribes, out at the edge of the woods, each with its lord and men for hire (placed first: the raiders camp clear of them)
  const tribes = new Tribes(w, town); G.tribes = tribes;
  onFrame(dt => tribes.update(dt));
  // and their camps in the woods, one near each settlement
  const camps = new Camps(w, town);
  onFrame(dt => camps.update(dt));
  // and, in time, the Reckoning's last account: Brandt's free company
  freeCompany(w, town, raids, camps);
  // the board says the season and the day, and what wants doing next
  // the objective: what the settlement you're standing in wants next, and a word on any other that needs you
  onFrame(() => {
    const cols = S.colonies || [], here = cols.length ? town.inColony(pl.pos.x, pl.pos.z) : null;
    const v = cols.length ? town.viewFor(here) : town;
    let txt = `${here ? here.name : S.name} — ${town.season}, day ${town.day + 1} · ${v.advice()}`;
    if (cols.length) {
      const notes = [];
      for (const c of [null, ...cols]) {
        if (c === here) continue;
        const o = town.viewFor(c), name = c ? c.name : S.name, n = o.S.people.length;
        if (n && o.foodDays() < 2) { const d = Math.max(0, Math.floor(o.foodDays())); notes.push(`${name} has food for ${d ? `${d} day` : "less than a day"}`); }
        else if (c && !n && town.bedsIn(c) > 0) notes.push(`${name} has beds and nobody in them — send for someone (G)`);
      }
      // (food short somewhere, and nobody carting: say who could)
      if (notes.some(n => /has food for/.test(n)) && !S.people.some(p => p.job === "carter")) notes.push("a carter would bring it by road (F beside a settler)");
      if (notes.length) txt += ` · ${notes.join(" · ")}`;
    }
    // (the Free Company on a line of its own: it is the thing that matters most, these nine days)
    const rk = town.reckNote && town.reckNote(); if (rk) txt += `\n${rk}`;
    // (in a co-op colony: and what you, yourself, might do next)
    if (G.mp && G.mp.nextForYou) { const you = G.mp.nextForYou(); if (you) txt += `\nYou: ${you}`; }
    UI.objective(txt);
  });
  // sending for someone: a trade chosen, a few DM for the letter and the road, a bed for them — and they come up it
  // (word sent from a town hall goes further, and costs less: 2 DM less for each step it has been rebuilt)
  town.recruitCost = () => Math.max(4, RECRUIT_COST - 2 * (town.hallTier || 0));
  town.recruit = (job, where = "") => {
    // (to the first settlement, or to one out in the forest: they live, work and eat there)
    const c = where ? (S.colonies || []).find(k => k.name === where) : null;
    const V = town.viewFor(c), pop = V.S.people.filter(q => !q.merc).length + (c ? 0 : 2), beds = town.bedsIn(c), sent = (town.sentTo ??= {})[where] || 0;
    if (beds <= pop + sent) return c ? `There's no bed free in ${c.name} — raise a cabin there first.` : "There's no bed free for anyone new — raise a cabin first.";
    const cost = town.recruitCost();
    if ((S.coin || 0) < cost) return `Sending for someone costs ${cost} DM.`;
    S.coin -= cost; town.sentFor = (town.sentFor || 0) + 1; town.persist();
    // (nor a name already promised to someone still on the road: three sent for at once were all Elsabe)
    const base = nextNewcomer(S, town.onRoad ??= new Set());
    const r = Math.random, main = JOB_SKILL[job];
    const p = { name: base.name, sex: base.sex, job, seed: 400 + S.people.length * 11 + Math.floor(r() * 7), sk: { [main]: 16 + Math.floor(r() * 12) } };
    if (c) p.home = c.name;
    town.sentTo[where] = sent + 1; town.onRoad.add(p.name);
    setTimeout(async () => {
      town.sentFor = Math.max(0, (town.sentFor || 1) - 1); town.sentTo[where] = Math.max(0, (town.sentTo[where] || 1) - 1); town.onRoad.delete(p.name);
      if (G.town !== town) return;
      if (c) { newcomerMayCarry(town, p, outbreakTold(town), c.name); town.addPerson(p, c.x + 1.5, c.z + 1.5); G.tell("people", c.name, `${p.name} has come to ${c.name} — a ${JOBS[job].name}, ${SKILL_NAME[main]} ${p.sk[main]}. They'll live and work there.`, 6); return; }
      await arrival(town, p, `You sent for a ${JOBS[job].name}? I'm ${p.name}. I've done this work before.`);
      G.tell("people", null, `${p.name} has come up the road — a ${JOBS[job].name}, ${SKILL_NAME[main]} ${p.sk[main]}.`, 5);
    }, 9000);
    return null;
  };
  // who comes up the road: when there is a bed, and bread enough
  town.on("day", async d => {
    restock();
    const pop = S.people.length + 2;
    // (nobody settles where the people are miserable: contentment under 40 turns them back down the road)
    if (town.bedsIn(null) > S.people.filter(p => !p.home && !p.merc).length + 2 && town.foodDays() >= 3 && town.contentment().value >= 40) {
      const n = nextNewcomer(S, town.onRoad || []);
      if (n) {
        const p = { ...n, seed: 400 + S.people.length * 11 };
        await arrival(town, p, ["God keep you. Is there room for one more?", "I heard there was a place up here. Is it true?", "I can work. I only need a roof.", "Henning at the kiln sent me."][S.people.length % 4]);
        G.tell("people", null, `${p.name} has come up the road, and stays. (${p.job})`, 5);
      }
    } else if (town.foodDays() < 1.5) bark(P.sib, town.winter ? "We're short of food, and nothing grows till spring. Henning's cart sells rye." : "We're short of food — the rye and the bread both. Reap what's ripe, or dig another field.", 4);
  });
  await wait(0.2);
  // (the money from the house, said once, where it will be spent)
  if (!S.houseSold) { S.houseSold = true; S.coin = (S.coin || 0) + 70; town.persist(); }
  if (S.houseSold && !S.houseTold) { S.houseTold = true; town.persist(); setTimeout(() => G.town === town && UI.hint("+70 DM from the sale of the house. Spend it on research: press G, then the tech tree.", 7), 7000); }
  const c = card(S.name, "Free play", 2.8);
  await wait(1); fade(0, 2); await c;
  tutor("free", "It's ours now. Build what we need — cabins bring people, fields feed them, a woodshed keeps the logs dry, a well makes the rye grow.", [["B", "plans"], ["G", "government"], ["V", "a building up close"], ["J", "map"], ["T", "inventory"]], 10);
  // free play goes on until you leave it
  await new Promise(() => {});
}

function makeSibAxe() {
  const g = new THREE.Group();
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.75, 6), new THREE.MeshStandardMaterial({ color: 0x8a6a45 }));
  h.position.y = 0; g.add(h);
  // (the head across the haft sideways, the blade leading to the left as the stroke comes round from the right)
  const hd = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.12, 0.035), new THREE.MeshStandardMaterial({ color: 0x5d6166, metalness: 0.7, roughness: 0.5 }));
  hd.position.set(0.06, -0.34, 0); g.add(hd);
  // (held level, the haft forward from the hands, so the stroke goes into the trunk from the side)
  return g;
}
function stump(w, t) {
  // (felled trees leave no stump: the ground is simply clear)
  return;
  if (t.stump) return;
  const m = makeStump(t, t.kind || (t.src && t.src.kind) || "spruce"); m.position.set(t.x, t.y - 0.02, t.z);
  w.root.add(m); t.stump = m;
}
void HOME; void input;
