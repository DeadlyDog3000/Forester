// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// The settlement: what can be built in the clearing, how it is planned and
// raised, the forest that pays for it, and the people who come to live there.
// The later chapters teach it a piece at a time; free play is all of it.
//
//   planning   B opens the plans; a building follows your eye as a ghost, R turns
//              it, click or F sets it down (red where it will not fit)
//   raising    carry logs to the site (F), then hold F to raise it
//   forestry   fell a tree and it drops logs; carry them to the stack or a site.
//              Stumps grow back, slowly, so the forest is never used up
//   people     settlers take jobs: woodcutters fell and stack, haulers carry from
//              the stack to building sites, farmers keep the fields

import { FOLEY } from "./foley.js";
import { ambitionsTick } from "./ambitions.js";
import { axeBonus, skillK, ITEM, digMul, buildMul } from "./body.js";
import { THREE, Builder, MAT, mat, clamp, TAU, groundTexture, cobbled, prismGeo, rng, addDetail, camera, makeFlame, footingOf } from "./core.js";
import { G, Actor, sfxEngine } from "./engine.js";
import { UI } from "./ui.js";
import { AUDIO } from "./audio.js";
import { makeStump, makeBow, modelCopy, makeAxe, makeArm, makeLogs, ensureModel, makeHorse, makeSpade, makeSheaf, makeSack, bowHold, SWAY, addSway, swayGeo } from "./models.js";
import { arrowSpeed } from "./hunt.js";
import { wallVis, wallEnds, WALL_H } from "./walls.js";
import { Smoke, Breath, chimneyMark } from "./smoke.js";
import { ARMS, ARM_KINDS } from "./raid.js";
import { gunsmithTick, benchFront } from "./gunsmith.js";
import { makeCannon } from "./cannon.js";
import { makeTannery } from "./tannery.js";
import { FAITHS, faithOf, dedication, dailyConversion } from "./faith.js";
import { NATIONS, NEAR, ensureEurope, europeDay, strengthOf, the, The } from "./europe.js";
import { DISEASES, catchSomething, sicken, diseaseName } from "./disease.js";
import { ensurePerson, gainSkill, workSkill, armSkill, temperWork, temperArm, JOB_SKILL, SKILL_NAME, MARKS, moodOf, skillLvl, MASTER_AT, trainCost, govBonus } from "./people.js";
import { mercLook } from "./tribes.js";
import * as PAVING from "./paving.js";
import { CLEARING, CABIN, STACK, BLOCK, FIRE, RING, HUNT, inPoly, POND, pondK } from "./woods.js";
import { FURNITURE, ROOM, halfSize, fitsRoom, ghostOf } from "./furnish.js";
import { TECH, START_TECH, BUILD_GATES, JOB_GATES, CIVIC, CIVIC_UPKEEP, techCost, techTime } from "./gov.js";
import { economyDay, shopVisual, shopOffers, lawsOf, KINDS } from "./economy.js";
import { openKitchen, cooking, isRawMeat } from "./cook.js";
import { feudTick, feudShift, peaceOffer, ensureFamilies, kinFor, fullName } from "./feud.js";
import { dineShift, eateryShift, eaterySolids, sideShift } from "./economy.js";
import { revoltCheck, revoltShift, revoltSwing, checkEnd } from "./rebellion.js";
import { colonyCheck, lay as layColony } from "./colony.js";
import { hookNews, setNewsView } from "./news.js";

// what wants a door hewn for it before it can be raised, and what a door takes
const NEEDS_DOOR = new Set(["cabin"]), DOOR_LOGS = 2;
export const BUILDINGS = {
  cabin:    { name: "Cabin", cost: 20, model: "cabin", w: 5.8, d: 6.8, beds: 2, icon: "cabin", note: "A home for two more people." },
  woodshed: { name: "Woodshed", cost: 8, model: "woodshed", w: 4.0, d: 2.6, store: 30, icon: "logs", note: "Keeps thirty more logs dry. Look at it (V) to build on a second and a third bay: seventy, then a hundred and twenty." },
  well:     { name: "Well", cost: 6, model: "well", w: 2.4, d: 2.4, icon: "well", note: "Water close by: the fields yield more." },
  field:    { name: "Field", cost: 0, w: 6.6, d: 7.4, dig: 3, icon: "seeds", note: "Three strips of rye. Dug, not built — and sown with a rye seed. Each harvest gives back a third of a seed." },
  bakery:   { name: "Bakery", cost: 14, model: "town/bakery", tiers: true, w: 7.6, d: 5.8, icon: "bread", note: "A baker turns rye into bread — bread goes more than twice as far as the grain." },
  quarry:   { name: "Quarry", cost: 16, model: "town/quarry_1", w: 9, d: 8, icon: "stone", note: "A quarryman cuts stone — for chimneys, footings, and better houses." },
  sawmill:  { name: "Sawmill", cost: 18, mats: { stone: 4 }, model: "town/sawmill", tiers: true, w: 9.4, d: 6, icon: "planks", note: "A sawyer turns four logs into two planks. Timber frames want planks." },
  brickworks: { name: "Brickworks", cost: 14, mats: { stone: 8 }, model: "town/brickworks", tiers: true, w: 8.6, d: 5.4, icon: "bricks", note: "Clay dug and fired with logs: bricks, for building as the Hanse builds." },
  mine:     { name: "Mine", cost: 20, mats: { stone: 6 }, model: "town/mine_1", w: 7, d: 8, icon: "ore", note: "A miner brings up iron ore from under the hill." },
  smelter:  { name: "Smelter", cost: 12, mats: { stone: 16, bricks: 6 }, model: "town/smelter", tiers: true, w: 8.4, d: 5.2, icon: "iron", note: "Ore and charcoal in, iron out." },
  forge:    { name: "Forge", cost: 14, mats: { stone: 10 }, model: "town/forge", tiers: true, w: 8, d: 6, icon: "tools", note: "A smith makes iron tools: everyone who has one works a quarter faster." },
  market:   { name: "Market", cost: 20, mats: { planks: 6 }, model: "town/market", tiers: true, w: 8.6, d: 10, icon: "coin", note: "Sells what you have too much of, every day, for DM (Deutsche Mark)." },
  townhall: { name: "Town hall", cost: 30, mats: { stone: 12, planks: 10 }, model: "town/townhall", tiers: true, w: 9.6, d: 10, icon: "townhall", note: "The seat of the town. Its clerk collects the taxes (more of them, the grander it is), its council settles feuds sooner and cheaper, word sent from it brings people up the road for less, and settlers bring their goods to it as to the stores. Everyone is a little prouder of the place. And a charter: without one, no town builds as a city does." },
  shop:     { name: "Shop", cost: 10, w: 4.2, d: 3.4, icon: "cabin", settlers: true, note: "A settler's own business." },
  stable:   { name: "Stable", cost: 14, mats: { stone: 4 }, w: 6.4, d: 4.2, icon: "stable", note: "Stalls for two horses. Take one out (F at the stable) and ride — more than twice as fast as walking. X gets you down, and it finds its own way home." },
  path:     { name: "Path", cost: 0, w: 2.2, d: 3.4, path: true, icon: "stone", note: "A trodden way between the houses, laid a strip at a time — free. Cobbled once the town is brick." },
  newsstand: { name: "News stand", cost: 8, w: 2.6, d: 2.0, icon: "newsstand", note: "A booth with the broadsheet pinned up: everything that's been going on in the settlements — births and deaths, who came and who went, who sold what to the pedlar, thefts, quarrels, the taxes, what went up and what came down. F to read it." },
  tannery:  { name: "Tanning rack", cost: 8, w: 5.6, d: 3.2, icon: "hide", note: "Two frames to stretch hides on, a vat of bark liquor and a scraping beam. Hold F there to lace up a hide from the hunt; in a few minutes it's leather, for a buff coat, or to sell. A tanner does it by himself with the stores' hides." },
  cannon:   { name: "Cannon", cost: 4, mats: { iron: 8, planks: 4 }, w: 2.2, d: 3.2, icon: "tools", note: "An iron gun on a field carriage, its mouth the way you lay it out. F to man it: look to aim, click to fire. Each ball costs an iron, and it takes a while to load again. In a raid, the watch fire it if you aren't there." },
  storehouse: { name: "Store chest", cost: 6, w: 2.4, d: 2.0, icon: "logs", note: "The settlement's stores kept in one place, a big chest under a little roof: take what the settlement has, or put things in. The chest in your cabin is your own." },
  palisade: { name: "Palisade", cost: 3, w: 3.2, d: 0.7, wall: "log", hp: 60, icon: "logs", note: "A length of sharpened logs, laid a length at a time and joined end to end. Raiders must hack through it. Three logs a length." },
  gate:     { name: "Gate", cost: 8, w: 3.6, d: 0.8, wall: "gate", hp: 90, icon: "logs", note: "A way through the palisade: it stands open, and is shut when raiders come." },
  stonewall: { name: "Stone wall", cost: 0, mats: { stone: 4 }, w: 3.2, d: 0.9, wall: "stone", hp: 150, icon: "stone", note: "A length of stone wall, laid like the palisade — and much harder to break." },
  church:   { name: "Church", cost: 24, mats: { stone: 10 }, model: "town/church", tiers: true, w: 7, d: 13, icon: "church", note: "Somewhere to pray, and to bury, and to be married. People are happier with one." },
  shrine:   { name: "Shrine", cost: 10, mats: { coin: 3 }, model: "town/shrine_1", w: 2.4, d: 2.2, icon: "shrine", note: "A wayside shrine, raised to one faith: somewhere of its own to pray, for those who hold it." },
  jail:     { name: "Jail", cost: 18, mats: { stone: 6 }, model: "town/jail", tiers: true, w: 5, d: 5, icon: "jail", note: "With a watchman on the job, a thief is caught in the night and held here a day — and what they took comes back." },
  hospital: { name: "Hospital", cost: 20, mats: { stone: 6 }, model: "town/hospital", tiers: true, w: 7, d: 5.4, icon: "hospital", note: "Beds for the sick. With a doctor at work in it, the ill are up in a day or two instead of most of a week." },
};
// what each work does with a shift: where, how long, what it takes from the stores and what it puts back
export const WORKS = {
  quarryman: { at: "quarry", time: 11, need: {}, give: { stone: 2 }, pose: "chop" },
  sawyer: { at: "sawmill", time: 11, need: { store: 3 }, give: { planks: 1 }, pose: "saw" },
  brickmaker: { at: "brickworks", time: 12, need: { store: 3 }, give: { bricks: 3 }, pose: "stir" },
  miner: { at: "mine", time: 14, need: {}, give: { ore: 1 }, pose: "chop" },
  smelter: { at: "smelter", time: 12, need: { ore: 3, store: 2 }, give: { iron: 1 }, pose: "dig" },
  smith: { at: "forge", time: 14, need: { iron: 2, store: 1 }, give: { tools: 1 }, pose: "hammer" },
  tanner: { at: "tannery", time: 40, need: { hide: 1 }, give: { leather: 1 }, pose: "stir" },
};
// what the materials are called, for the board and the labels
export const MAT_NAME = { leather: "leather", hide: "hides", store: "logs", stone: "stone", planks: "planks", bricks: "bricks", ore: "iron ore", iron: "iron", copperore: "copper ore", tinore: "tin ore", copper: "copper", tin: "tin", bronze: "bronze", tools: "tools", coin: "DM", spears: "spears", swords: "swords", battleaxes: "battle axes" };
// the store key for each thing you can carry in your pack
const PACK_ICON = { stone: "stone", planks: "planks", bricks: "bricks", ore: "ironore", copperore: "copperore", tinore: "tinore", copper: "copper", tin: "tin", bronze: "bronze", iron: "iron" };
// buildings you can walk about in, solid only where something stands: the quarry is its rock face round the back
// (a horseshoe, open to the front) and the crane's post; the pit and the cut blocks in it are open ground
// the buildings you can walk into, in at the door (the house you live in has its own way in)
const WALK_IN = new Set(["bakery", "sawmill", "brickworks", "smelter", "forge", "townhall", "church", "jail", "hospital", "shop"]);
const SOLID = {
  quarry: [[-4.2, -4.4, 1.2], [-2.4, -4.9, 1.2], [-0.6, -5.2, 1.1], [1.2, -5.1, 1.2], [3, -4.8, 1.2], [4.3, -4.2, 1.1], [-4.4, -3.1, 0.9], [4.4, -3, 0.9], [2.6, 1.5, 0.6], [2.5, 3.2, 0.35]],
};
// a woodshed grows by bays: the same shed again, built on beside it; what each size holds, and what the next bay costs
export const SHED_BAYS = {
  1: { holds: 30 },
  2: { holds: 70, name: "a second bay", mats: { store: 14, stone: 6 } },
  3: { holds: 120, name: "a third bay", mats: { store: 20, stone: 10, planks: 6 } },
};
// rebuilding a building in the next style: what it costs, what it's called, and what it needs first
// rebuilding costs what it is built of — a great deal of it — and no money
export const UPGRADES = {
  2: { style: "timber and plaster, as Hamburg builds", mats: { store: 10, planks: 16, stone: 12 } },
  3: { style: "red brick, as the Hanse builds", mats: { planks: 12, bricks: 45, stone: 20 } },
  4: { style: "stucco and glass, as a city builds now", mats: { planks: 20, bricks: 60, stone: 25, iron: 18 }, needs: t => t.S.buildings.some(b => b.done && b.type === "townhall" && (b.tier || 1) >= 3) ? null : "a town hall in brick first (the city's charter)" },
};
// a wooden bucket of water, carried by its rope handle
let _bucketG = null;
function bucketMesh() {
  const g = new THREE.Group();
  // (a real one, scanned — staves, iron hoops, a rope handle — water in it)
  { const m = modelCopy("prop_bucket"); if (m) { m.scene.position.y = -0.32; m.scene.scale.setScalar(0.75); g.add(m.scene); const w = new THREE.Mesh(new THREE.CircleGeometry(0.1, 12), mat(0x3a5a6a, { roughness: 0.15, surface: "none" })); w.rotation.x = -Math.PI / 2; w.position.y = -0.12; g.add(w); return g; } }
  if (!_bucketG) _bucketG = { b: new THREE.CylinderGeometry(0.13, 0.1, 0.24, 10, 1, true), w: new THREE.CircleGeometry(0.12, 10), h: new THREE.TorusGeometry(0.12, 0.008, 4, 10, Math.PI) };
  const b = new THREE.Mesh(_bucketG.b, mat(0x7a5634, { surface: "wood", side: THREE.DoubleSide })); b.position.y = -0.2; g.add(b);
  const w = new THREE.Mesh(_bucketG.w, mat(0x3a5a6a, { roughness: 0.15, surface: "none" })); w.rotation.x = -Math.PI / 2; w.position.y = -0.1; g.add(w);
  const hd = new THREE.Mesh(_bucketG.h, mat(0x8a7450, { surface: "none" })); hd.position.y = -0.08; g.add(hd);
  return g;
}
// ---- the rye in a strip of field: one clump of stalks after another in five rows, all drawn at once, stirring in the
// wind. Sown, it is a green flush of shoots; then knee-high green stalks; ripe, a waist-high gold with the ears nodding.
const _rye = {};
function ryeGeo(stage) {
  if (_rye[stage]) return _rye[stage];
  const pos = [], col = [], idx = [];
  const blade = (a, lean, h, w, c0, c1, ear) => {
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz * w, pz = dx * w, i0 = pos.length / 3;
    pos.push(-px, 0, -pz, px, 0, pz, -px * 0.5 + dx * lean * 0.5, h * 0.6, -pz * 0.5 + dz * lean * 0.5, px * 0.5 + dx * lean * 0.5, h * 0.6, pz * 0.5 + dz * lean * 0.5, dx * lean, h, dz * lean);
    const cm = c0.map((v, n) => (v + c1[n]) / 2);
    for (const k of [c0, c0, cm, cm, c1]) col.push(k[0], k[1], k[2]);
    idx.push(i0, i0 + 1, i0 + 3, i0, i0 + 3, i0 + 2, i0 + 2, i0 + 3, i0 + 4, i0, i0 + 3, i0 + 1, i0, i0 + 2, i0 + 3, i0 + 2, i0 + 4, i0 + 3);
    if (ear) {
      // the ear: a slim spindle of grain hanging over from the top of the stalk
      // (a slim ear, nodding over: from the top of the stalk outward and down, a little bulge of grain halfway)
      const j0 = pos.length / 3, tx = dx * lean, tz = dz * lean, ex = dx * 0.05, ez = dz * 0.05, ew = 0.009;
      pos.push(tx, h, tz, tx + ex * 0.5 - dz * ew, h + 0.01, tz + ez * 0.5 + dx * ew, tx + ex * 0.5 + dz * ew, h + 0.01, tz + ez * 0.5 - dx * ew, tx + ex, h - 0.085, tz + ez, tx + ex * 0.5, h + 0.02, tz + ez * 0.5);
      for (let n = 0; n < 5; n++) col.push(n === 3 ? 0.5 : 0.62, n === 3 ? 0.38 : 0.48, n === 3 ? 0.16 : 0.22);
      idx.push(j0, j0 + 1, j0 + 3, j0, j0 + 3, j0 + 2, j0, j0 + 4, j0 + 1, j0 + 1, j0 + 4, j0 + 3, j0 + 3, j0 + 4, j0 + 2, j0 + 2, j0 + 4, j0);
    }
  };
  const green = [[0.25, 0.36, 0.14], [0.45, 0.6, 0.25]], tall = [[0.3, 0.4, 0.16], [0.5, 0.64, 0.28]], gold = [[0.42, 0.34, 0.15], [0.68, 0.56, 0.27]];
  const n = stage === 1 ? 6 : 7;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + i * 0.9;
    if (stage === 1) blade(a, 0.05 + (i % 3) * 0.03, 0.1 + (i % 3) * 0.04, 0.012, green[0], green[1]);
    else if (stage === 2) blade(a, 0.04 + (i % 3) * 0.04, 0.42 + (i % 4) * 0.07, 0.01, tall[0], tall[1]);
    else blade(a, 0.05 + (i % 3) * 0.04, 0.85 + (i % 4) * 0.07, 0.008, gold[0], gold[1], true);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, 1, 0);
  g._shared = true;
  return (_rye[stage] = g);
}
let _ryeMat = null;
export function ryeStrip(b, o, stage, up, Y) {
  if (!_ryeMat) _ryeMat = addSway(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  const rows = [-0.62, -0.31, 0, 0.31, 0.62], dz = stage === 1 ? 0.3 : 0.22, nz = Math.floor(6.6 / dz), n = rows.length * nz;
  const m = new THREE.InstancedMesh(swayGeo(ryeGeo(stage), n), _ryeMat, n), d = new THREE.Object3D(), c = new THREE.Color(), sw = m.geometry.attributes.aSway.array;
  let i = 0;
  for (const f of rows) for (let k = 0; k < nz; k++) {
    const h1 = Math.sin((o + f) * 91.7 + k * 13.1) * 43758.5453, r1 = h1 - Math.floor(h1);
    const z = -3.3 + (k + 0.5) * dz + (r1 - 0.5) * 0.08, x = o + f + (r1 - 0.5) * 0.06;
    const y = up(x, z) + 0.06;
    d.position.set(x, y, z); d.rotation.set(0, r1 * 6.283, 0); const s = 0.9 + r1 * 0.25; d.scale.set(s, s * (0.9 + r1 * 0.2), s); d.updateMatrix();
    m.setMatrixAt(i, d.matrix); m.setColorAt(i, c.setScalar(0.9 + r1 * 0.2));
    // (the sway's foot in the world: the strip stands in the field's own group, at the field's height)
    sw[i * 3] = Y + y; sw[i * 3 + 1] = stage === 1 ? 0.6 : stage === 2 ? 0.8 : 1.2; sw[i * 3 + 2] = (x * 1.3 + z * 0.9 + b.x) % 6.283;
    i++;
  }
  m.castShadow = stage === 3; m.receiveShadow = true;
  return m;
}
// the model a building wears: a tiered one by its tier (1 the log original, 4 a city street), the cabin as the first house
export function modelKey(b) {
  const def = BUILDINGS[b.type];
  if (b.type === "cabin") return (b.tier || 1) > 1 ? `town/house_${b.tier}` : "cabin_town";
  // the well grows into a fountain in the square
  if (b.type === "well") return (b.tier || 1) >= 3 ? `town/fountain_${b.tier}` : "well";
  return def.tiers ? `${def.model}_${b.tier || 1}` : def.model;
}
// the year: eight days, and the last two of them winter
export const YEAR = 8, SEASONS = ["spring", "spring", "summer", "summer", "autumn", "autumn", "winter", "winter"];
export const LOGS_PER_TREE = 2, CARRY_MAX = 6;
// a harvest: sixty rye from a field, twelve more with a well (rye stands a stage every two days: four days from sowing). A day's food for one is five rye, or three loaves, or two meat
// (a dish from your kitchen is a day's food by itself); a baking turns four rye into six loaves, so bread goes further
export const RYE_HARVEST = 60, WELL_RYE = 12;
export const RATION = { rye: 5, bread: 3, meat: 2 };
const COLONY_KEYS = new Set(["store", "rye", "bread", "meat", "stone", "planks", "bricks", "seed", "hungry", "feast", "copper", "tin", "bronze", "iron", "copperore", "tinore", "ore", "tools"]);
const BAKE_RYE = 4, BAKE_LOAVES = 6;
// a harvest gives back a third of a rye seed: a field to sow takes a whole one
export const SEED_BACK = 0.3;
export const seedText = n => { const v = Math.round((n || 0) * 10) / 10; return `${Number.isInteger(v) ? v : v.toFixed(1)} rye seed${v === 1 ? "" : "s"}`; };
// the work a settler can be set to; talking to them (F) moves them on to the next
export const JOBS = {
  woodcutter: { name: "woodcutter", ask: "fell trees", reply: "Trees it is. Mind your heads." },
  hunter: { name: "hunter", ask: "hunt the deer ride for meat and hides", reply: "I'll bring back what I can carry." },
  hauler: { name: "hauler", ask: "carry logs and stone to the building sites (nobody else does)", reply: "I'll carry. Somebody has to." },
  carter: { name: "carter", ask: "cart food and logs along the roads, to whichever settlement is short", reply: "I'll hitch the cart. Tell them to leave the gate open." },
  farmer: { name: "farmer", ask: "work the fields", reply: "The fields, then. Good." },
  baker: { name: "baker", ask: "bake bread", reply: "Bread it is. Somebody keep that oven fed." },
  quarryman: { name: "quarryman", ask: "cut stone", reply: "Stone. My back will thank you." },
  sawyer: { name: "sawyer", ask: "saw planks", reply: "Planks it is." },
  brickmaker: { name: "brickmaker", ask: "make bricks", reply: "Clay and fire. I'll smell of it for a week." },
  miner: { name: "miner", ask: "work the mine", reply: "Down the hole, then." },
  smelter: { name: "smelter", ask: "work the smelter", reply: "I'll keep the furnace hot." },
  smith: { name: "smith", ask: "work the forge", reply: "Tools, then. Good ones." },
  tanner: { name: "tanner", ask: "tan the hides at the rack", reply: "Hides. I'll stink of the vat by supper." },
  doctor: { name: "doctor", ask: "tend the sick", reply: "Show me who's ailing." },
  watch: { name: "watchman", ask: "keep the watch against raiders", reply: "I'll keep my eyes on the road." },
  gunsmith: { name: "gunsmith", ask: "make muskets at the bench", reply: "Back to the bench, then." },
};
// the settlement earns room to grow at these many people (you and yours counted), and a claim can't be bigger than this
const GROW_AT = [8, 13, 19, 26, 34];
const MAX_CLAIM = 1000;
// the distance from a point to a segment
const segDist = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const JOB_ORDER = ["woodcutter", "hauler", "carter", "farmer", "hunter", "baker", "quarryman", "sawyer", "brickmaker", "miner", "smelter", "smith", "tanner", "doctor", "watch"];
// which building a job needs, if any
const JOB_AT = { baker: "bakery", ...Object.fromEntries(Object.entries(WORKS).map(([j, w]) => [j, w.at])) };
// (the sound engine is a page global; with it missing, as in a test, everything is quiet rather than broken)
const QUIET = new Proxy({}, { get: () => () => {} });
const SFX = () => sfxEngine() || QUIET;

// the stuff of a path: trodden earth, then cobbles
const PATH_MAT = {};
const PATH_COL = { mid: new THREE.Color(0x6c6448), rut: new THREE.Color(0x4e4232), dirt: new THREE.Color(0x7a6848) };
// ---- the sign over a building site: what it still needs, in icons and numbers ----
const SITE_ICON = { store: "../assets/sprites/items/logs.png", stone: "../assets/sprites/items/stone.png", planks: "../assets/sprites/items/planks.png",
  bricks: "../assets/sprites/items/bricks.png", iron: "../assets/sprites/items/iron.png", tools: "../assets/sprites/items/tool_iron.png" };
const iconImg = {};
const loadIcon = src => iconImg[src] ??= new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
export function siteSign(rows, ready) {
  // (as wide as its longest line: at a fixed 256 the door's — "Needs a door — hew one at the sawhorse" — was cut off at
  //  the dash)
  const FONT = "600 30px 'Open Sans', system-ui, sans-serif";
  let W = 256; { const m = document.createElement("canvas").getContext("2d"); m.font = FONT; for (const [k, text] of rows) W = Math.max(W, Math.ceil(m.measureText(text).width) + (SITE_ICON[k] ? 70 : 18) + 18); W = Math.min(720, W); }
  const H = 64 * Math.max(1, rows.length);
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sp.scale.set(W / 110, H / 110, 1); sp.renderOrder = 10;
  // (fading as you come up to it — close by, the F prompt says the same, and the sign would fill the view)
  const _p = new THREE.Vector3();
  sp.onBeforeRender = (r, sc, cam) => { sp.material.opacity = Math.max(0, Math.min(1, (cam.position.distanceTo(sp.getWorldPosition(_p)) - 3.5) / 3)); };
  (async () => {
    const c = cv.getContext("2d");
    c.fillStyle = "rgba(8,20,13,0.82)"; c.strokeStyle = ready ? "#8cc084" : "rgba(140,192,132,0.55)"; c.lineWidth = 3;
    c.beginPath(); c.roundRect(2, 2, W - 4, H - 4, 10); c.fill(); c.stroke();
    c.font = FONT; c.textBaseline = "middle"; c.imageSmoothingEnabled = false;
    for (let i = 0; i < rows.length; i++) {
      const [k, text, done] = rows[i], y = 32 + i * 64;
      const im = SITE_ICON[k] ? await loadIcon(SITE_ICON[k]) : null;
      if (im) c.drawImage(im, 14, y - 22, 44, 44);
      c.fillStyle = done ? "#8cc084" : "#f1ead8"; c.fillText(text, im ? 70 : 18, y + 1);
    }
    tex.needsUpdate = true;
  })();
  return sp;
}

// someone lying down on a bed (from w.bedSpot): on their back, head on the pillow
export function lieOn(a, bed) {
  a.place(bed.x + Math.sin(bed.ry) * 0.85, bed.z + Math.cos(bed.ry) * 0.85, bed.ry);
  a.person.sitting = 0; a.person.setPose("idle");
  // (rolled on to the back about the feet, the back is ~0.13 below them: lift by that, and by the pallet)
  a.lying = true; a.yOff = Math.max(0.05, bed.y - G.world.heightAt(bed.x, bed.z)) + 0.13;
}
// a settler's look, from a seed: townsman or townswoman, in their own colours
// a child grows from about two-thirds of a grown body to the whole of one, the head the last to catch up
export const CHILD_DAYS = 3 * YEAR, BABY_NAMES = { m: ["Jürgen", "Klaus", "Henning", "Peter", "Jan", "Hinrich", "Claus", "Lorenz", "Matthias", "Tönnies", "Jochim", "Asmus"], f: ["Anna", "Grete", "Elsabe", "Trine", "Margareta", "Catharina", "Engel", "Lene", "Dorothea", "Gesa", "Telse", "Marlene"] };
export const grownFrac = p => !p.child ? 1 : p.grownDay == null || p.bornDay == null ? 0.45 : Math.max(0, Math.min(1, (G.town ? G.town.day - p.bornDay : 0) / Math.max(1, p.grownDay - p.bornDay)));
const childScale = p => p.child ? 0.6 + 0.3 * grownFrac(p) : 1;
// the watch's uniform: a coat, breeches, a waistcoat, a sash, and a morion helmet or a tricorn
export const UNIFORM_DEFAULT = { coat: 0x7a2a26, legs: 0x2a2a30, vest: 0xc8b890, sash: null, hat: "helmet", hatColor: 0x1e1a18 };
// the watch's look, as the government has it: the same uniform on a man or a woman, in a helmet or a tricorn
export function watchLook(p, S) {
  const u = { ...UNIFORM_DEFAULT, ...(S && S.uniform || {}) }, f = p.sex === "f", tri = u.hat === "tricorn";
  return { model: (f ? "watchwoman" : "watchman") + (tri ? "_tricorn" : ""), name: p.name, seed: p.seed, coat: u.coat, legs: u.legs,
    skirt: f, skirtColor: f ? u.legs : undefined, vest: f ? undefined : u.vest, sash: u.sash ?? undefined, hide: u.sash == null ? ["sash"] : undefined, hatColor: tri ? u.hatColor : undefined };
}
export function settlerLook(p, S) {
  // (a hired man: in his own tribe's coat, not the watch's)
  if (p.merc) return mercLook(p);
  if (p.job === "watch" && !p.child && S) return watchLook(p, S);
  const r = p.seed;
  const pick = (a, k) => a[(r * 7 + k * 13) % a.length];
  return p.sex === "f"
    ? { model: "townswoman", name: p.name, skirt: true, apron: pick([0xf0ebe0, 0xe6dcc8, undefined], 1), hat: "bonnet", seed: r, coat: pick([0x6a5a48, 0x5a3b32, 0x4a4a3a], 2), skirtColor: pick([0x4a4038, 0x3e4a5c, 0x5a4a3a], 3), scale: childScale(p), headScale: p.child ? 1.28 - 0.2 * grownFrac(p) : 1 }
    : { model: "townsman", name: p.name, hat: p.child ? "cap" : pick(["tricorn", "cap", "hat"], 1), seed: r, coat: pick([0x5b4a3a, 0x4d5a3c, 0x3e4a5c, 0x6a4a32], 2), legs: pick([0x3a3028, 0x2e2e33, 0x4a4035], 3), scale: childScale(p), headScale: p.child ? 1.28 - 0.2 * grownFrac(p) : 1 };
}

export class Town {
  // state: { store, rye, buildings: [{type,x,z,ry,logs,dug,done}], people: [{name,sex,seed,job,child}], felled: [], logs: [] }
  constructor(w, state, persist, opts = {}) {
    this.w = w; this.S = state; this.persist = persist;
    this.S.store ??= 0; this.S.rye ??= 0; this.S.buildings ??= []; this.S.people ??= []; this.S.felled ??= []; this.S.logs ??= [];
    this.S.bread ??= 0; this.S.coin ??= 0; this.S.upgrades ??= {};
    // (two people of one name — sent for together before that was mended — are told apart: the later "the younger".
    // Opinions, feuds and shops know people by name, and would muddle the two.)
    { const seen = new Set(); for (const p of this.S.people) { let n = p.name; if (seen.has(n)) { n = `${p.name} the younger`; for (let k = 2; seen.has(n); k++) n = `${p.name} ${["", "", "II", "III", "IV"][k] || k}`; p.name = n; } seen.add(n); } }
    // rye seed: a field takes one to sow, and each harvest gives a little back (enough for three fields to start)
    this.S.seed ??= 3;
    for (const k of ["stone", "planks", "bricks", "ore", "iron", "tools"]) this.S[k] ??= 0;
    // what the settlement knows: Forester's starting three, and whatever it has already built
    if (!this.S.tech) {
      const known = new Set(START_TECH);
      for (const b of this.S.buildings) if (b.done && BUILD_GATES[b.type]) known.add(BUILD_GATES[b.type]);
      this.S.tech = { done: [...known], research: null };
    }
    this.S.soldToday ??= 0;
    this.dayLen = 300; this.nightly = false;
    this.opts = opts;
    this.vis = new Map();         // building -> its group in the world
    this.actors = [];
    this.bundles = [];
    this.stumps = new Map();
    this.hooks = [];
    hookNews(this);
    this.t = 0;
    this.day = 0;
    // the ground won from the forest as the settlement grew: those rings are trees to fell again, in the same order
    this.S.expand ??= 0;
    for (let k = 1; k <= this.S.expand; k++) w.clearRing(k);
    // and the ground you marked out yourself, claim by claim, in the order you marked it
    this.S.lobes ??= [];
    this.S.lobes.forEach((l, i) => w.clearArea(l.poly, i + 1));
    w.lobes = this.S.lobes;
    // the other settlements you have founded, and the roads to them
    this.S.colonies ??= [];
    // (a settlement founded before it kept stores of its own starts with a cart's worth)
    for (const c of this.S.colonies) { c.store ??= 8; c.rye ??= 40; c.seed ??= 1; layColony(this, c); }
    if ((this.S.homeTier || 1) >= 2 && w.setHomeTier) w.setHomeTier(this.S.homeTier);
    w.settled = true;
    // the trees felled before stay down (stumps), until they grow back
    // (by where it stood, if the list has shifted since)
    for (const f of this.S.felled) {
      let t = w.fellable[f.i];
      if (f.x != null && (!t || Math.hypot(t.x - f.x, t.z - f.z) > 0.5)) { t = w.fellable.find(q => Math.hypot(q.x - f.x, q.z - f.z) < 0.5); if (t) f.i = w.fellable.indexOf(t); }
      if (t) this.fellNow(t, true);
    }
    this.showStore();
    for (const b of this.S.buildings) this.show(b);
    // the settlers' own shops
    lawsOf(this.S); this.shopVis = new Map();
    for (const c of this.S.companies) if (!c.waiting) this.showShop(c);
    for (const l of this.S.logs) this.dropLogs(l.x, l.z, l.a, l.n, true, l.k);
    this.setupForestry();
    this.setupStack();
    this.showGraves();
  }

  // ---- materials: logs are the stack, the rest are kept in the stores ----
  have(k) { return this.S[k] || 0; }
  // ---- arms ----
  // (Blades: every weapon strikes harder; fists stay fists)
  armDmg(kind) { return ARMS[kind].dmg + (kind !== "fists" && this.knows("blades") ? 5 : 0); }
  armsKnown() { return ARM_KINDS.filter(k => this.techGates || this.researchGates ? this.knows(ARMS[k].tech) : k === "sword"); }
  armsCount() { return ARM_KINDS.reduce((n, k) => n + (this.S[ARMS[k].key] || 0), 0); }
  // the best weapon in the stores for you (you choose first)
  playerArm() { return ARM_KINDS.find(k => this.S[ARMS[k].key] > 0) || null; }
  // who gets what, best first: you, then the watch, then everyone else in turn; woodcutters have their axes, the rest their fists
  armFor(p) {
    // (a hired man brings his own)
    if (p && p.merc && p.merc.arm) return p.merc.arm;
    const order0 = this.S.people.filter(q => !q.child).sort((x, y) => (y.job === "watch") - (x.job === "watch"));
    const gi = order0.indexOf(p), guns = this.S.muskets || 0;
    if (gi >= 0 && gi < guns) return "musket";
    const pool = [];
    for (const k of ARM_KINDS) for (let i = 0; i < (this.S[ARMS[k].key] || 0); i++) pool.push(k);
    const pb = G.player && G.player.blade;
    if (pb && pb !== "axe" && G.player.axe) { const i = pool.indexOf(pb); if (i >= 0) pool.splice(i, 1); }
    const order = this.S.people.filter(q => !q.child).sort((x, y) => (y.job === "watch") - (x.job === "watch"));
    return pool[order.indexOf(p) - Math.min(guns, order.length)] || (p.job === "woodcutter" ? "axe" : "fists");
  }
  // the smith: tools, and — once the settlement knows how, and while there are fewer arms than hands to hold them — arms, by turns
  // the miner: iron ore mostly, and copper and tin as the seams give them
  minerWork() { const r = Math.random(), W = WORKS.miner; return r < 0.55 ? W : r < 0.8 ? { ...W, give: { copperore: 1 } } : { ...W, give: { tinore: 1 } }; }
  // the smelter: copper and tin ore down to metal first (they are wanted for bronze), then iron
  smelterWork() {
    const S = this.S, W = WORKS.smelter;
    if ((S.copperore || 0) >= 2 && (S.copper || 0) < 10) return { ...W, need: { copperore: 2, store: 1 }, give: { copper: 1 } };
    if ((S.tinore || 0) >= 2 && (S.tin || 0) < 10) return { ...W, need: { tinore: 2, store: 1 }, give: { tin: 1 } };
    return W;
  }
  smithWork() {
    const W = WORKS.smith, adults = this.S.people.filter(p => !p.child).length;
    // bronze before anything, as the first Forester's smith does: copper and tin into the crucible, one of each for two
    if ((this.S.copper || 0) >= 1 && (this.S.tin || 0) >= 1 && (this.S.bronze || 0) < 8) return { ...W, time: 12, need: { copper: 1, tin: 1, store: 1 }, give: { bronze: 1 } };
    const known = this.armsKnown();
    if (!known.length || this.armsCount() >= adults + 1) return W;
    this._forgeArm = !this._forgeArm;
    if (!this._forgeArm && (this.S.tools || 0) < adults) return W;
    // (Hilts: a weapon takes an iron less)
    return { ...W, time: 18, need: { iron: this.knows("hilts") ? 2 : 3, store: 1 }, give: { [ARMS[known[0]].key]: 1 } };
  }
  // what you carry counts too, when it is you building: stone in your pack is as good as stone in the stores
  carried(k) { const icon = PACK_ICON[k]; return icon && G.pack ? G.pack.filter(i => i.icon === icon).reduce((a, i) => a + (i.n || 1), 0) : 0; }
  haveYou(k) { return this.have(k) + this.carried(k); }
  afford(mats, you) { return Object.entries(mats || {}).every(([k, n]) => (you ? this.haveYou(k) : this.have(k)) >= n); }
  // (the stores first, then your own pack)
  pay(mats, you) {
    for (const [k, n] of Object.entries(mats || {})) this.take(k, n, you);
    if (mats && mats.store) this.showStore();
  }
  take(k, n, you) {
    const fromS = Math.min(n, this.have(k)); this.S[k] = (this.S[k] || 0) - (you ? fromS : n); let left = you ? n - fromS : 0;
    const icon = PACK_ICON[k];
    while (left > 0 && icon) {
      const it = G.pack.find(i => i.icon === icon); if (!it) break;
      const m = Math.min(left, it.n || 1); it.n = (it.n || 1) - m; left -= m;
      if (it.n <= 0) G.pack.splice(G.pack.indexOf(it), 1);
    }
    return n - left;
  }
  short(mats, you) { const h = k => you ? this.haveYou(k) : this.have(k); return Object.entries(mats || {}).filter(([k, n]) => h(k) < n).map(([k, n]) => `${n - h(k)} ${MAT_NAME[k] || k}`).join(", "); }
  costText(mats) { return Object.entries(mats || {}).map(([k, n]) => `${n} ${MAT_NAME[k] || k}`).join(", "); }
  // what a site still wants, beyond its logs
  wants(b) { const def = BUILDINGS[b.type], got = b.got || {}; return Object.fromEntries(Object.entries(def.mats || {}).map(([k, n]) => [k, n - (got[k] || 0)]).filter(([, n]) => n > 0)); }
  ready(b) { return b.logs >= BUILDINGS[b.type].cost && !Object.keys(this.wants(b)).length && (!NEEDS_DOOR.has(b.type) || !!b.door); }
  // a cabin wants a door hewn for it at the sawhorse, as the first one did
  doorWanted() { return this.S.buildings.filter(b => NEEDS_DOOR.has(b.type) && !b.done && !b.door).length > (this.S.doors || 0); }
  // tools in hand make every job quicker, as far as they go round
  get toolFactor() { const workers = this.S.people.filter(p => !p.child).length || 1; return 1 - 0.25 * Math.min(1, this.S.tools / workers); }
  // the grandest style anything stands in: the streets follow it
  get tierLevel() { return Math.max(1, ...this.S.buildings.filter(b => b.done).map(b => b.tier || 1)); }

  // ---- the time of day and of year ----
  get frac() { return (this.t / this.dayLen) % 1; }
  get season() { return SEASONS[((this.day % YEAR) + YEAR) % YEAR]; }
  get winter() { return this.season === "winter"; }
  isNight() { return this.nightly && (this.frac > 0.74 || this.frac < 0.03); }
  // how many sleep in a cabin: two, three once it is a house in timber and plaster (and one more with Land Ownership)
  sleeps(b) { return ((b.tier || 1) >= 2 ? 3 : 2) + (this.knows("landownership") ? 1 : 0); }
  // your own cabin, rebuilt as a house: a settler for every bed in it past your own two (three at most)
  get ownBeds() {
    if ((this.S.homeTier || 1) < 2) return 0;
    const beds = (this.w.furniture || []).filter(f => FURNITURE[f.type] && FURNITURE[f.type].bed).length;
    return Math.min(3, Math.max(0, beds - 2));
  }
  // the bed for the i-th settler, in the order they came: the cabins first, then your own house; null, by the fire
  bedFor(i) {
    if (i < 0) return null;
    for (const b of this.S.buildings) {
      if (!b.done || b.type !== "cabin") continue;
      const n = this.sleeps(b); if (i < n) return { b }; i -= n;
    }
    return i < this.ownBeds ? { own: true } : null;
  }
  // where someone sleeps; the rest by the fire
  homeOf(a) {
    const i = this.S.people.indexOf(a.settler);
    const bed = this.bedFor(i), b = bed && bed.b;
    if (bed && bed.own) return { door: [CABIN.x + Math.sin(CABIN.ry) * 3.7, CABIN.z + Math.cos(CABIN.ry) * 3.7], inside: true, own: true };
    if (b) return { door: [b.x + Math.sin(b.ry) * (BUILDINGS.cabin.d / 2 + 0.6), b.z + Math.cos(b.ry) * (BUILDINGS.cabin.d / 2 + 0.6)], inside: true, b };
    const k = i < 0 ? 0 : i;
    return { door: [FIRE.x + Math.cos(k * 1.3) * 2.4, FIRE.z + Math.sin(k * 1.3) * 2.4], inside: false };
  }
  // a house's door swung open, or shut (a log cabin's: the grander houses keep theirs inside the model, fixed)
  door(h, open) {
    if (h.own) { if (this.w.setCabinDoor && !this.w.insideCabin(G.player.pos.x, G.player.pos.z)) this.w.setCabinDoor(open, Math.hypot(G.player.pos.x - CABIN.x, G.player.pos.z - CABIN.z) > 25); return; }
    const g = h.b && this.vis.get(h.b), d = g && g.getObjectByName("door"); if (!d) return;
    if (d.userData.base == null) d.userData.base = d.rotation.y;
    const from = d.rotation.y, to = d.userData.base + (open ? 1.4 : 0); let t = 0;
    const near = G.player && Math.hypot(G.player.pos.x - h.b.x, G.player.pos.z - h.b.z) < 20;
    if (near && AUDIO.door) AUDIO.door(open);
    const tick = dt => { t = Math.min(1, t + dt * 2.2); const e = t * t * (3 - 2 * t); d.rotation.y = from + (to - from) * e; if (t >= 1) { const i = G.onFrame.indexOf(tick); if (i >= 0) G.onFrame.splice(i, 1); } };
    G.onFrame.push(tick);
  }
  // the day's work ends at dark: home, and indoors, until the morning
  async nightFall(a, sleep, alive) {
    a.person.held.clear(); a.person.setPose("idle");
    if (a.homeBed) {
      // your brother or sister sleeps in your own cabin, on the second pallet
      const bed = this.w.bedSpot && this.w.bedSpot(1);
      if (bed) { await a.walkTo(bed.x, bed.z, 1.2); alive(); lieOn(a, bed); }
    } else {
      const h = this.homeOf(a);
      await a.walkTo(h.door[0], h.door[1], 1.2); alive();
      // (the door opened, in, and shut behind them)
      if (h.inside) { a.faceTo(h.b ? h.b.x : CABIN.x, h.b ? h.b.z : CABIN.z); this.door(h, true); await sleep(0.7); alive(); a.root.visible = false; a.inside = true; await sleep(0.6); this.door(h, false); a.homeDoor = h; }
      else { a.faceTo(FIRE.x, FIRE.z); a.lying = true; a.yOff = 0.05; }
    }
    while (this.isNight() && !(this.raids && this.raids.active)) { await sleep(1.5); alive(); }
    // (and out again in the morning, the door opening ahead of them)
    const hd = a.homeDoor; a.homeDoor = null;
    if (hd && a.inside) { this.door(hd, true); await sleep(0.5); alive(); a.root.visible = true; a.inside = false; await sleep(0.9); this.door(hd, false); }
    a.root.visible = true; a.inside = false; a.lying = false; a.yOff = 0;
  }

  // ---- the washing: on a fine day a few of the houses have theirs out on a line beside the door, flapping in the
  // wind; it's in again before the rain, and by night ----
  washing(dt) {
    const w = this.w; if (!w || !w.root || this.colony) return;
    const f = this.frac, fine = !this.winter && f > 0.12 && f < 0.62 && (w.rainK || 0) < 0.05 && (G.cloud || 0) < 0.75;
    const houses = this.S.buildings.filter(b => b.done && b.type === "cabin").slice(0, 6);
    const lines = this._lines || (this._lines = new Map());
    for (const [b, L] of lines) if (!houses.includes(b)) { w.root.remove(L.g); lines.delete(b); }
    for (const [i, b] of houses.entries()) {
      // (not every house, and not every day: this house washes on its own days)
      const out = fine && ((this.day + i * 3) % 4 === 0 || (this.day + i) % 5 === 0);
      let L = lines.get(b);
      if (!L) {
        const g = new THREE.Group(), def = BUILDINGS.cabin, side = i % 2 ? 1 : -1, lx = side * (def.w / 2 + 1.6), c = Math.cos(b.ry), sn = Math.sin(b.ry);
        const at = (x, z) => [b.x + x * c + z * sn, b.z - x * sn + z * c];
        const [x0, z0] = at(lx, def.d / 2 - 0.5), [x1, z1] = at(lx, -def.d / 2 + 0.8);
        const y0 = this.w.heightAt(x0, z0), y1 = this.w.heightAt(x1, z1), post = mat(0x6a4a30, { surface: "wood" });
        for (const [x, z, y] of [[x0, z0, y0], [x1, z1, y1]]) { const pm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.9, 6), post); pm.position.set(x, y + 0.95, z); g.add(pm); }
        const len = Math.hypot(x1 - x0, z1 - z0), rope = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, len, 4), mat(0x9a8a6a, { surface: "none" }));
        rope.position.set((x0 + x1) / 2, (y0 + y1) / 2 + 1.82, (z0 + z1) / 2); rope.rotation.set(Math.PI / 2, Math.atan2(x1 - x0, z1 - z0), 0, "YXZ"); g.add(rope);
        // (shirts, a shift, an apron, a blanket: pale linen mostly, a coloured one or two)
        const cloths = [];
        const COLS = [0xe8e2d4, 0xdcd4c0, 0xe8e2d4, 0x8a6a4a, 0xc8b89a, 0x5a6a7a];
        for (let k = 0; k < 4; k++) {
          const t = 0.18 + k * 0.21, w2 = 0.45 + ((k + i) % 3) * 0.2, h2 = 0.55 + ((k * 2 + i) % 3) * 0.2;
          const piv = new THREE.Group(); piv.position.set(x0 + (x1 - x0) * t, (y0 + (y1 - y0) * t) + 1.8, z0 + (z1 - z0) * t); piv.rotation.y = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2;
          // (a shirt, pegged up by its shoulders, or a sheet or an apron)
          let geo;
          if (k % 2 === 0) {
            const sh = new THREE.Shape(), sw = 0.42, sl = 0.62;
            sh.moveTo(-sw / 2, 0); sh.lineTo(-sw / 2 - 0.28, -0.05); sh.lineTo(-sw / 2 - 0.3, -0.22); sh.lineTo(-sw / 2, -0.2); sh.lineTo(-sw / 2, -sl);
            sh.lineTo(sw / 2, -sl); sh.lineTo(sw / 2, -0.2); sh.lineTo(sw / 2 + 0.3, -0.22); sh.lineTo(sw / 2 + 0.28, -0.05); sh.lineTo(sw / 2, 0); sh.lineTo(0.07, 0); sh.lineTo(0, -0.07); sh.lineTo(-0.07, 0);
            geo = new THREE.ShapeGeometry(sh);
          } else { geo = new THREE.PlaneGeometry(w2, h2); geo.translate(0, -h2 / 2, 0); }
          const cl = new THREE.Mesh(geo, mat(COLS[(k + i * 2) % COLS.length], { surface: "cloth", side: THREE.DoubleSide }));
          piv.add(cl); g.add(piv); cloths.push({ piv, ph: Math.random() * 6 });
        }
        g.traverse(o => { if (o.isMesh) o.castShadow = true; });
        w.root.add(g); L = { g, cloths }; lines.set(b, L);
      }
      for (const cl of L.cloths) cl.piv.visible = out;
      if (out) {
        // (flapping: blown out by the wind, more on a windy day, each to its own time)
        const wk = G.windV ? Math.min(1, Math.hypot(G.windV.x, G.windV.z) / 2) : 0.2, t = this.t;
        for (const cl of L.cloths) cl.piv.rotation.x = 0.1 + wk * 0.5 + Math.sin(t * (2 + wk * 3) + cl.ph) * (0.08 + wk * 0.2);
      }
    }
  }
  // ---- smoke from the chimneys: a hearth's in the morning and the evening and all day in the cold, and the works' while
  // they are working ----
  chimneys(dt) {
    const w = this.w; if (!w || !w.root || !G.player) return;
    if (!this.smoke) this.smoke = new Smoke(w.root);
    const f = this.frac, cold = this.winter ? 1 : this.season === "autumn" ? 0.4 : 0, work = f > 0.03 && f < 0.62;
    const home = (f < 0.12 || f > 0.55 ? 0.5 : 0.08) + cold * 0.4;
    const K = { cabin: home, bakery: work ? 0.85 : 0.15, forge: work ? 0.8 : 0.05, smelter: work ? 1 : 0.1, brickworks: work ? 0.7 : 0.3, hospital: 0.2 + cold * 0.3, townhall: cold * 0.45 };
    const src = this._smokeSrc || (this._smokeSrc = []), v = this._smokeV || (this._smokeV = new THREE.Vector3()); src.length = 0;
    for (const [b, g] of this.vis) {
      const mk = g.userData.chimney; if (!mk || !g.visible) continue;
      const k = Math.min(1, K[b.type] ?? 0); if (k < 0.03) continue;
      mk.getWorldPosition(v); src.push({ x: v.x, y: v.y, z: v.z, k });
    }
    // the fire in the middle of the clearing: a thin column of it, a thicker one when it's built up for the night
    if (w.fire && w.fire.visible) { const fb = w.fire.userData.flame; w.fire.getWorldPosition(v); src.push({ x: v.x, y: v.y + 0.9, z: v.z, k: clamp((fb ? fb.base : 5) / 9, 0.2, 1) * 0.55 }); }
    // your own cabin, and more of it when the hearth is lit
    if (w.cabinChimney && w.cabinUp && w.cabin && w.cabin.visible) { w.cabinChimney.getWorldPosition(v); src.push({ x: v.x, y: v.y, z: v.z, k: w.hearth ? 0.85 : home }); }
    const sun = G.sun ? clamp(G.sun.intensity / 2.4, 0, 1) : 1, fog = G.scene.fog;
    const col = (this._smokeC || (this._smokeC = new THREE.Color())).set(0x77736f).multiplyScalar(0.35 + sun * 0.65).lerp(fog.color, 0.18);
    const wind = G.windV || { x: 0.5, z: 0.2 };
    // (the trees lean on the same wind, easing into a change of it)
    { const wl = Math.hypot(wind.x, wind.z) || 1, kWant = clamp((wl - 0.3) / 1.6, 0.1, 1);
      SWAY.k.value += (kWant - SWAY.k.value) * Math.min(1, dt * 0.3); SWAY.dir.value.set(wind.x / wl, wind.z / wl); }
    const scale = innerHeight * (window.devicePixelRatio || 1) / (2 * Math.tan(camera.fov * Math.PI / 360));
    this.smoke.update(dt, src, wind, G.player.pos, { color: col, fog: fog.color, near: fog.near, far: fog.far });
    this.smoke.mat.uniforms.uScale.value = scale;
    this.breathe(dt, { color: new THREE.Color(0xdfe4ea).multiplyScalar(0.3 + sun * 0.7).lerp(fog.color, 0.2), fog: fog.color, near: fog.near, far: fog.far, scale });
  }
  // breath you can see, in the cold: winter all day, and autumn's early mornings and nights
  breathe(dt, light) {
    const f = this.frac, cold = this.winter ? 1 : this.season === "autumn" && (f < 0.1 || f > 0.66) ? 0.6 : this.season === "spring" && f < 0.06 ? 0.4 : 0;
    if (!cold && !this.breath) return;
    if (!this.breath) this.breath = new Breath(this.w.root);
    if (cold && !(this.w.sheltered && this.w.sheltered())) {
      const pl = G.player, v = new THREE.Vector3();
      for (const a of this.actors) {
        if (a.inside || a.dead || !a.root.visible || !a.person || a.lying) continue;
        const dx = a.pos.x - pl.pos.x, dz = a.pos.z - pl.pos.z; if (dx * dx + dz * dz > 400) continue;
        // (a breath every three seconds or so standing, quicker walking, quicker still running)
        const sp = a.speed || 0;
        if ((a._breathT = (a._breathT ?? Math.random() * 3) - dt * (1 + sp * 0.5)) > 0) continue;
        a._breathT = 2.6 + Math.random() * 1.2;
        const hb = a.person.headBone; if (!hb) continue;
        hb.getWorldPosition(v);
        const fx = Math.sin(a.yaw || 0), fz = Math.cos(a.yaw || 0);
        this.breath.puff(v.x + fx * 0.14, v.y + 0.02, v.z + fz * 0.14, fx, fz, cold);
      }
      // and your own, out in front of you (more often when you have been running)
      if ((this._myBreath = (this._myBreath ?? 1) - dt * (1 + (G.panting || 0) * 1.5 + (pl.speed > 3 ? 0.8 : 0))) <= 0 && G.mode === "play" && !pl.horse) {
        this._myBreath = 2.8 + Math.random();
        const fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw);
        this.breath.puff(camera.position.x + fx * 0.45, camera.position.y - 0.32, camera.position.z + fz * 0.45, fx, fz, cold * 0.5);
      }
    }
    this.breath.update(dt, light);
  }

  // ---- what the settlement can hold ----
  get hearths() { return 1 + this.count("cabin"); }
  // the firewood kept back from building and the works, from the first day of autumn until winter's out: a log a day for
  // every hearth, for the winter's two days (the first settlement's: out in the forest they burn what they gather)
  woodReserve() { return this.colony || !(this.season === "autumn" || this.winter) ? 0 : this.hearths * 2; }
  get beds() { return 2 + this.ownBeds + this.S.buildings.filter(b => b.done && b.type === "cabin").reduce((a, b) => a + this.sleeps(b), 0); }
  // every tree gives two logs; a good saw and the sawing crafts make the felling quicker instead
  get logsPerTree() { return LOGS_PER_TREE; }
  // the town hall, the grander the better (1 logs to 4 stucco; nothing without one): its clerk, its council, its say
  // the council, once a town hall stands: whoever holds each office (p.office "gov" or "amb")
  officer(k) { return this.hallTier > 0 ? this.S.people.find(p => p.office === k && !p.child && !p.merc) || null : null; }
  get governor() { return this.officer("gov"); }
  get ambassador() { return this.officer("amb"); }
  setOffice(k, p) {
    for (const q of this.S.people) if (q.office === k) delete q.office;
    if (p) { delete p.office; p.office = k; if (p.follow) p.follow = false; }
    this.persist();
  }
  // something brought into the stores: n of it, and what the governor's eye on the trade adds (a share of one more
  // each time, up to the whole of one, kept count of until it makes a whole one)
  gainRes(k, n) {
    let add = 0; const g = this.governor, b = g ? govBonus(g, k) : 0;
    if (b > 0 && n > 0) { const acc = (this.S.govAcc ??= {}); acc[k] = (acc[k] || 0) + b; add = Math.floor(acc[k] + 1e-9); acc[k] = +(acc[k] - add).toFixed(3); }
    this.S[k] = (this.S[k] || 0) + n + add;
    if (add) this.S.govGot = { ...(this.S.govGot || {}), [k]: ((this.S.govGot || {})[k] || 0) + add };
    return add;
  }
  get hallTier() { return Math.max(0, ...this.S.buildings.filter(b => b.done && b.type === "townhall").map(b => b.tier || 1)); }
  // how much stone the stores have room for: fifty, doubled with every step the town hall is rebuilt
  get stoneCap() { return 50 * 2 ** Math.max(0, (this.hallTier || 0) - 1); }
  // (each settlement's own sheds: a view's buildings are already its own; the first settlement's are those not out in the forest)
  ownShed(b) { return b.done && b.type === "woodshed" && (this.colony || !this.inColony(b.x, b.z)); }
  // (the old stack by the cabin is cleared away once there's a woodshed: its ground is free to build on)
  stackGone() { return this.S.buildings.some(b => this.ownShed(b)); }
  // how far from the old stack's place a thing must keep: nothing at all, once it's gone
  stackClear(x, z, r) { return this.stackGone() || Math.hypot(STACK.x - x, STACK.z - z) >= r; }
  get storeCap() { return 40 + this.S.buildings.filter(b => this.ownShed(b)).reduce((a, b) => a + SHED_BAYS[b.bays || 1].holds, 0); }
  has(type) { return this.S.buildings.some(b => b.done && b.type === type); }
  count(type) { return this.S.buildings.filter(b => b.done && b.type === type).length; }

  // on a path? (for footsteps)
  pathAt(x, z) {
    for (const b of this.S.buildings) {
      if (b.type !== "path") continue;
      const dx = x - b.x, dz = z - b.z, c = Math.cos(b.ry), s2 = Math.sin(b.ry);
      const lx = dx * c - dz * s2, lz = dx * s2 + dz * c;
      if (Math.abs(lx) < 1.15 && Math.abs(lz) < 1.9) return true;
    }
    return false;
  }
  // ---- room: the settlement's edge, and growing it ----
  get clearR() { return CLEARING.r + this.S.expand * RING; }
  // trees still standing on ground marked to be cleared
  toClear() { return this.w.fellable.filter(t => ((t.ring && t.ring <= this.S.expand) || t.lobe) && (t.state === "up" || t.state === "shake")); }
  // ---- growing: every so many people, room to push the forest back — where you mark it out on the map ----
  get pop() { return this.S.people.length + 2; }
  // how many claims the settlement has earned and not yet made
  roomDue() { return GROW_AT.filter(n => this.pop >= n).length - this.S.lobes.length - this.S.expand; }
  nextGrowAt() { return GROW_AT.find(n => n > this.pop) || null; }
  // where the trees stand now: the old edge of the forest
  get treeline() { return CLEARING.r + 14 + this.S.expand * RING; }
  // is a point on the settlement's ground, near enough? (the old clearing out to the trees, or a claim, or within `pad` of one)
  inTerritory(x, z, pad = 0) {
    if (Math.hypot(x - CLEARING.x, z - CLEARING.z) <= this.treeline + pad) return true;
    if ((this.S.colonies || []).some(c => Math.hypot(x - c.x, z - c.z) <= c.r + pad)) return true;
    return this.S.lobes.some(l => inPoly(l.poly, x, z) || (pad > 0 && l.poly.some((p, i) => segDist(x, z, p, l.poly[(i + 1) % l.poly.length]) < pad)));
  }
  // a line drawn by hand ([[x, z], ...]) out from the settlement's ground and back to it: the ground it rings is claimed
  claimFor(pts) {
    const C = CLEARING;
    if (!pts || pts.length < 2) return { poly: [], area: 0, trees: 0, len: 0, ok: false, why: "Hold the left button and draw from the edge of the settlement out into the trees, and back" };
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const poly = pts.map(p => [p[0], p[1]]);
    // the new ground: what the line rings that isn't already ours (counted a pace at a time)
    const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]);
    let area = 0;
    for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) for (let z = Math.floor(Math.min(...zs)); z <= Math.max(...zs); z++)
      if (inPoly(poly, x + 0.5, z + 0.5) && !this.inTerritory(x + 0.5, z + 0.5)) area++;
    const fresh = (x, z) => inPoly(poly, x, z) && !this.inTerritory(x, z);
    const trees = this.w.fellable.filter(t => (t.state === "up" || t.state === "shake") && !t.lobe && fresh(t.x, t.z)).length
      + this.w.forest.filter(s => !s.gone && fresh(s.x, s.z)).length;
    const far = this.treeline + 30 + this.S.lobes.length * 10;
    const a = pts[0], b = pts[pts.length - 1];
    let why = null;
    if (this.roomDue() <= 0) why = this.nextGrowAt() ? `No room to grow until there are ${this.nextGrowAt()} of you` : "The settlement has grown as far as it can";
    else if (!this.inTerritory(a[0], a[1], 5)) why = "Start the line on the settlement's own ground, at its edge";
    else if (!this.inTerritory(b[0], b[1], 5)) why = "Bring the line back to the settlement's ground to close it";
    else if (area < 60) why = "That rings hardly any new ground — draw further out into the trees";
    else if (pts.some(p => Math.hypot(p[0] - C.x, p[1] - C.z) > far)) why = "Too far out — keep it closer to the settlement";
    else if (area > MAX_CLAIM) why = `Too much ground at once (${area} of ${MAX_CLAIM} square paces)`;
    return { poly, area, trees, len: Math.round(len), ok: !why, why };
  }
  claim(pts) {
    const c = this.claimFor(pts); if (!c.ok) return false;
    this.S.lobes.push({ poly: c.poly.map(p => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]), day: this.day });
    const trees = this.w.clearArea(this.S.lobes[this.S.lobes.length - 1].poly, this.S.lobes.length);
    this.w._mapDirty = true;
    this.persist();
    const sib = G.who === "sister" ? "Brother" : "Sister";
    UI.bark(sib, trees.length ? "Right — that ground's ours. Axes out, everyone: the trees on it come down." : "That ground's ours now.", 4.5);
    UI.hint(`The settlement is growing: ${trees.length} trees to fell on the new ground. Everyone but the farmers is felling them — you too. Build there once it's clear.`, 7);
    this.emit("expand", this.S.lobes.length);
    return true;
  }
  // is this spot on the settlement's ground? (the old circle, or a claim, with room for something r across)
  onGround(x, z, r) {
    if (Math.hypot(x - CLEARING.x, z - CLEARING.z) <= this.clearR + 6 - r * 0.5) return true;
    // (a settlement founded out in the forest)
    if ((this.S.colonies || []).some(c => Math.hypot(x - c.x, z - c.z) <= c.r + 2 - r * 0.5)) return true;
    for (const l of this.S.lobes) {
      if (!inPoly(l.poly, x, z)) continue;
      // (clear of the claim's outer edges by half its size: the edge on the circle is open to the old ground)
      let near = Infinity;
      for (let i = 0; i < l.poly.length; i++) {
        const p = l.poly[i], q = l.poly[(i + 1) % l.poly.length];
        // (an edge that runs through the old clearing is open to it)
        if (Math.hypot((p[0] + q[0]) / 2 - CLEARING.x, (p[1] + q[1]) / 2 - CLEARING.z) <= this.treeline) continue;
        near = Math.min(near, segDist(x, z, p, q));
      }
      if (near >= r * 0.45) return true;
    }
    return false;
  }

  // ---- knowledge: Forester's tech tree (gov.js), researched with DM and time ----
  knows(id) { return this.S.tech.done.includes(id); }
  // the way to a piece of knowledge: what must be learned first, in order (the first of them can be studied now)
  pathTo(id) {
    const out = [], seen = new Set();
    const walk = k => { if (seen.has(k) || this.knows(k) || !TECH[k]) return; seen.add(k); for (const r of TECH[k].req) walk(r); out.push(TECH[k]); };
    walk(id); return out;
  }
  // "Research X (G) — then Y, then Z — for a ..." : said so it can be done
  researchAdvice(id, forWhat) {
    const p = this.pathTo(id); if (!p.length) return null;
    const first = p[0], rest = p.slice(1).map(x => x.name);
    return `Research ${first.name} (G)${rest.length ? `, then ${rest.join(", then ")},` : ""} for ${forWhat}`;
  }
  canResearch(id) { const t = TECH[id]; return !!t && !this.knows(id) && !this.S.tech.research && t.req.every(r => this.knows(r)); }
  research(id) {
    const t = TECH[id];
    if (!t || this.knows(id)) return false;
    if (this.S.tech.research) { UI.hint("The scholars are already busy.", 3); return false; }
    if (!t.req.every(r => this.knows(r))) { UI.hint("Its prerequisites are not yet known.", 3); return false; }
    const cost = techCost(t);
    if (this.S.coin < cost) { UI.hint(`Research costs ${cost} DM. The treasury holds ${G.dm(this.S.coin)}.`, 3.5); return false; }
    this.S.coin -= cost;
    this.S.tech.research = { id, t: 0 };
    UI.hint(`Research begun: ${t.name} (${Math.round(techTime(t) / 60 * 10) / 10} min).`, 3.5);
    this.persist(); this.emit("researching", id);
    return true;
  }
  // (in free play the plans and the trades wait on what is known, as in Forester; the story chapters teach their own)
  // (research gates what can be built and worked in every chapter with a settlement, not only in free play)
  gated(type) { const g = (this.researchGates || this.techGates) && BUILD_GATES[type]; return g && !this.knows(g) ? TECH[g] : null; }
  // (a work done at a building needs only the building: whatever let you build it lets you staff it)
  jobGated(job) { const g = (this.researchGates || this.techGates) && JOB_GATES[job]; return g && !this.knows(g) && !(JOB_AT[job] && this.has(JOB_AT[job])) ? TECH[g] : null; }
  // what the knowledge does here
  get chopMul() { return (this.knows("axing") ? 0.65 : this.knows("treecutting") ? 0.8 : 1) * (this.S.upgrades.saw ? 0.9 : 1) * (this.knows("sawing") ? 0.85 : 1) * (this.knows("sawmills") ? 0.85 : 1); }
  get walkMul() { return (this.knows("horses") ? 1.15 : 1) + (this.knows("horsebreeding") ? 0.1 : 0) + (this.knows("saddling") ? 0.1 : 0); }
  get workMul() { return this.knows("stables") ? 0.8 : 1; }
  get perCabin() { return this.knows("landownership") ? 3 : 2; }
  // how the people feel, and why: 0 to 100
  contentment() {
    const S = this.S, why = [];
    const add = (n, text) => { if (n) why.push([n, text]); return n; };
    let v = 50;
    v += add(S.hungry ? -20 : 10, S.hungry ? "hungry" : "fed");
    if (this.winter) v += add(S.cold ? -20 : 8, S.cold ? "cold" : "warm by the hearth");
    const homeless = Math.max(0, S.people.filter(q => !q.merc).length - (this.beds - 2));   /* (hired men sleep rolled in their own cloaks by the fire) */
    v += add(-Math.min(20, homeless * 3), `no bed for ${homeless}`);
    if (S.lootedDay != null && this.day - S.lootedDay < 3) v += add(-12, "raiders took from the stores");
    if (this.has("church")) v += add(10, "a church");
    if (this.has("well")) v += add(4, "a well");
    if (this.has("market")) v += add(4, "a market");
    if (S.bread > 0) v += add(5, "bread on the table");
    if ((S.mournUntil || 0) > this.day) v += add(-10, "mourning the dead");
    v += add((this.tierLevel - 1) * 4, "the town they live in");
    for (const [id, n] of [["taming", 3], ["pets", 4], ["pettoys", 4]]) if (this.knows(id)) v += add(n, TECH[id].name.toLowerCase());
    return { value: clamp(Math.round(v), 0, 100), why };
  }

  // a turned rectangle (w along the building's width, d its depth) as circles: rows of them along the longer side
  // a building whose solid parts are only some of it: circles where they stand, [x, z, r] in its own frame
  solidAt(b, parts, top) {
    const col = this.w.col, c = Math.cos(b.ry), s = Math.sin(b.ry);
    return parts.map(([lx, lz, r]) => { const o = col.addCircle(b.x + lx * c + lz * s, b.z - lx * s + lz * c, r, top); o.npcPad = 0.3; return o; });
  }
  fitted(b, g, top) {
    const F = footingOf(g, g); if (!F) return null;
    const { x0, x1, z0, z1 } = F;
    if (!(x1 > x0 && z1 > z0)) return null;
    const c = Math.cos(b.ry), s = Math.sin(b.ry), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const box = (lx0, lx1, lz0, lz1) => { const cx = (lx0 + lx1) / 2, cz = (lz0 + lz1) / 2, o = this.w.col.addOBox(b.x + cx * c + cz * s, b.z - cx * s + cz * c, (lx1 - lx0) / 2, (lz1 - lz0) / 2, b.ry, top); o.npcPad = 0.3; return o; };
    // a building you can go into: its walls solid, with a doorway in the middle of the front where its door is
    // (the ground under it is already dug level for it)
    if (WALK_IN.has(b.type)) {
      const t = 0.3, dw = 0.8, X0 = x0 + 0.06, X1 = x1 - 0.06, Z0 = z0 + 0.06, Z1 = z1 - 0.06;
      // (the door on the building's own middle line — not the middle of all of it: a bakery's oven stands out to one side)
      const dx = Math.max(X0 + dw + t, Math.min(X1 - dw - t, 0));
      return [box(X0, X1, Z0, Z0 + t), box(X0, X0 + t, Z0, Z1), box(X1 - t, X1, Z0, Z1), box(X0, dx - dw, Z1 - t, Z1), box(dx + dw, X1, Z1 - t, Z1)];
    }
    return [box(x0 + 0.08, x1 - 0.08, z0 + 0.08, z1 - 0.08)];
  }
  footprint(b, w, d, top) {
    const col = this.w.col, c = Math.cos(b.ry), s = Math.sin(b.ry), out = [];
    const long = Math.max(w, d), short = Math.max(0.4, Math.min(w, d)), r = short / 2;
    const alongW = w >= d, n = Math.max(1, Math.ceil((long - short) / r) + 1);
    for (let i = 0; i < n; i++) {
      const k = n === 1 ? 0 : -((long - short) / 2) + i * (long - short) / (n - 1);
      const lx = alongW ? k : 0, lz = alongW ? 0 : k;
      // (people other than you keep 0.6 further off: the walls where they really are)
      const o = col.addCircle(b.x + lx * c + lz * s, b.z - lx * s + lz * c, r, top); o.npcPad = 0.6; out.push(o);
    }
    return out;
  }
  // ---- showing a building: a frame and a heap of logs while it goes up, the thing itself when done ----
  show(b) {
    // (pulled down: whoever was still at work on it doesn't put it back)
    if (b.gone) return;
    const w = this.w, def = BUILDINGS[b.type];
    let g = this.vis.get(b);
    if (g) { w.root.remove(g); if (g.userData.col) w.col.remove(g.userData.col); for (const c of g.userData.cols || []) w.col.remove(c); }
    // (a building's ground is dug level for it: a pad cut into the slope, with a bank round it)
    if (!def.path && b.type !== "field" && !def.wall && w.addPad) {
      const bays = b.type === "woodshed" ? b.bays || 1 : 1;
      w.addPad(b, b.x, b.z, b.ry, def.w * bays + 0.8, def.d + 0.8, this.baseY(b) + 0.05);
    }
    g = new THREE.Group(); g.position.set(b.x, this.baseY(b), b.z); g.rotation.y = b.ry;
    if (def.wall && !b.done) {
      // a length not yet raised: stakes at its ends and a line between, the logs piling beside it
      const stake = mat(0x8a6a44, { surface: "wood" }), line = mat(0xe8dcc0, { surface: "none" });
      for (const sx of [-def.w / 2, def.w / 2]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.7, 0.07), stake); m.position.set(sx, 0.35, 0); g.add(m); }
      const cord = new THREE.Mesh(new THREE.BoxGeometry(def.w, 0.015, 0.015), line); cord.position.y = 0.55; g.add(cord);
      const n = Math.min(b.logs || 0, def.cost || 0);
      if (n) g.add(makeLogs(Array.from({ length: n }, (_, i) => ({ x: -def.w / 2 + 0.5 + (i % 4) * 0.15, y: 0.1 + Math.floor(i / 4) * 0.2, z: 0.6, len: 2.2, r: 0.1, dir: "x" })), n));
      g.userData.cols = [];
    } else if (def.wall) {
      // a length of wall (or its rubble), with colliders along it, since the boxes can only lie square to the map
      wallVis(g, b, def);
      g.userData.cols = [];
      if (!b.broken && !(def.wall === "gate" && b.open)) {
        const [e0, e1] = wallEnds(b, def), n = Math.ceil(def.w / 0.45);
        for (let i = 0; i <= n; i++) { const k = i / n, cx = e0.x + (e1.x - e0.x) * k, cz = e0.z + (e1.z - e0.z) * k; g.userData.cols.push(w.col.addCircle(cx, cz, def.d / 2 + 0.05, w.heightAt(cx, cz) + WALL_H + 0.5)); }   // (the height is the world's, not above the ground)
      }
    } else if (b.type === "field") this.fieldVis(g, b);
    else if (b.type === "path") {
      const cob = this.tierLevel >= 3;
      // low-poly, like the ground: a flat-shaded strip of trodden earth, or of cobbles in a brick town — a few facets, no photograph
      // (trodden earth, mottled; cobbles set in it; under snow, a thin trodden cover that still shows the way)
      PATH_MAT.dirt ??= addDetail(new THREE.MeshStandardMaterial({ color: 0x8a6e4e, roughness: 1, flatShading: true }), { scale: 1.5, amount: 0.35, surface: "ground", snow: 0.28 });
      PATH_MAT.cob ??= addDetail(new THREE.MeshStandardMaterial({ color: 0x8c8880, roughness: 0.95, flatShading: true }), { scale: 1, amount: 0.2, surface: "stone", snow: 0.22 });
      // (laid on the ground as it is: down a slope it runs with the slope, and the next strip meets it)
      // (trodden earth: worn into two ruts with a hump between, its edges fading into whatever the ground is there,
      //  wider than the way itself so no hard edge shows — not a flat brown board laid on the grass)
      PATH_MAT.dirtV ??= addDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), { scale: 2, amount: 0.12, grain: 0.4, surface: "ground", snow: 0.28 });
      const pw = cob ? def.w : def.w * 1.5;
      const pg = new THREE.PlaneGeometry(pw, def.d + 0.4, cob ? 3 : 10, 8); pg.rotateX(-Math.PI / 2);
      this.drape(pg, b, 0.035, 0.03);
      if (!cob) this.pathColours(pg, b, pw / 2, false);
      const strip = new THREE.Mesh(pg, cob ? PATH_MAT.cob : PATH_MAT.dirtV);
      strip.receiveShadow = true; g.add(strip);
      // (a rounded end at each, so strips laid end to end at an angle meet with no notch between them)
      for (const s of [-1, 1]) {
        const cg = new THREE.CircleGeometry(pw / 2, cob ? 8 : 14); cg.rotateX(-Math.PI / 2); cg.translate(0, 0, s * def.d / 2);
        this.drape(cg, b, cob ? 0.05 : 0.03);
        if (!cob) this.pathColours(cg, b, pw / 2, true, s * def.d / 2);
        const cap = new THREE.Mesh(cg, strip.material); cap.receiveShadow = true; g.add(cap);
      }
      g.userData.cob = cob;
    } else if (b.type === "stable" && b.done) {
      // a lean-to on posts, boarded at the back and the ends, two stalls, hay — and a horse in, when yours isn't out
      const bb = new Builder(), W = BUILDINGS.stable.w, D = BUILDINGS.stable.d;
      for (const px of [-W / 2, 0, W / 2]) for (const pz of [-D / 2, D / 2]) bb.box(0.18, pz < 0 ? 2.6 : 2.2, 0.18, px, (pz < 0 ? 2.6 : 2.2) / 2, pz, 0x5a4230);
      bb.box(W, 1.6, 0.08, 0, 0.8, -D / 2, 0x6a4a2e);
      for (const px of [-W / 2, W / 2]) bb.box(0.08, 1.4, D, px, 0.7, 0, 0x6a4a2e);
      bb.box(0.08, 1.2, D * 0.8, 0, 0.6, -D * 0.1, 0x7a5634);
      const roof = new THREE.BoxGeometry(W + 0.6, 0.12, D + 0.8); bb.add(roof, 0x4e3a28, 0, 2.45, 0, -0.1, 0, 0);
      bb.box(1.1, 0.5, 0.7, W / 2 - 0.8, 0.25, -D / 2 + 0.5, 0xc8a850);
      bb.box(0.9, 0.35, 0.3, -W / 2 + 0.7, 0.9, -D / 2 + 0.25, 0x7a5634);
      const vis = bb.build(MAT.rough); vis.castShadow = true; g.add(vis);
      if (!G.player || !G.player.horse) { const h = makeHorse(0x6a4428); h.root.scale.setScalar(0.92); h.root.position.set(-W / 4, 0, -0.2); h.root.rotation.y = Math.PI; g.add(h.root); g.userData.horse = h; }
      g.userData.cols = this.solidAt(b, [[-W / 2 + 0.6, -D / 2 + 0.3, 0.45], [-W / 4, -D / 2 + 0.3, 0.45], [0, -D / 2 + 0.3, 0.45], [W / 4, -D / 2 + 0.3, 0.45], [W / 2 - 0.6, -D / 2 + 0.3, 0.45], [-W / 2, 0.6, 0.3], [W / 2, 0.6, 0.3]], w.heightAt(b.x, b.z) + 3);
      this.stableIt(b);
    } else if (b.type === "newsstand" && b.done) {
      // a booth: a counter with the papers stacked on it, a board behind with the broadsheet pinned up, a little roof
      const bb = new Builder(), W = 2.0;
      bb.box(W, 0.95, 0.6, 0, 0.475, 0.25, 0x6a4a2e, 0, 0.06);
      bb.box(W + 0.1, 0.06, 0.7, 0, 0.98, 0.25, 0x5a3e24);
      for (const px of [-W / 2, W / 2]) { bb.box(0.12, 2.3, 0.12, px, 1.15, -0.25, 0x5a4230); bb.box(0.1, 2.0, 0.1, px, 1.0, 0.55, 0x5a4230); }
      bb.box(W, 1.1, 0.06, 0, 1.6, -0.27, 0x7a5634);
      for (const [px, py, sw, sh] of [[-0.6, 1.72, 0.5, 0.66], [0.02, 1.68, 0.5, 0.74], [0.6, 1.75, 0.46, 0.6]]) { bb.box(sw, sh, 0.012, px, py, -0.235, 0xe6dcc4); bb.box(sw * 0.8, 0.07, 0.014, px, py + sh / 2 - 0.1, -0.232, 0x2a2420); for (let k = 0; k < 4; k++) bb.box(sw * 0.75, 0.025, 0.014, px, py + sh / 2 - 0.22 - k * 0.1, -0.232, 0x8a8276); }
      for (let k = 0; k < 3; k++) bb.box(0.42, 0.04, 0.3, -0.45 + k * 0.03, 1.03 + k * 0.04, 0.3, k % 2 ? 0xe6dcc4 : 0xd8ccb0);
      bb.box(0.3, 0.02, 0.4, 0.5, 1.02, 0.28, 0xe6dcc4);
      bb.add(prismGeo(W + 0.5, 0.45, 1.3, 0.12), 0x4e3a28, 0, 2.3, 0.15);
      const vis = bb.build(MAT.rough); vis.castShadow = true; g.add(vis);
      g.userData.cols = this.footprint(b, 2.0, 0.9, w.heightAt(b.x, b.z) + 2);
    } else if (b.type === "tannery" && b.done) {
      // the frames, the vat and the beam (tannery.js puts the hides on the frames)
      const tm = makeTannery(); tm.position.z = -0.75; g.add(tm); g.userData.tannery = tm;
      g.userData.cols = this.footprint(b, 4.6, 1.0, w.heightAt(b.x, b.z) + 2);
      if (this.tannery) setTimeout(() => this.tannery.paint(b), 0);
    } else if (b.type === "cannon" && b.done) {
      // the gun on its carriage (cannon.js aims it, fires it, and throws it back)
      const c = makeCannon(); g.add(c); g.userData.cannon = c;
      g.userData.cols = this.footprint(b, 1.0, 1.6, w.heightAt(b.x, b.z) + 1.2);
    } else if (b.type === "storehouse" && b.done) {
      // a big iron-bound chest on the ground, under a lean little roof on four posts
      const bb = new Builder();
      bb.box(1.5, 0.72, 0.85, 0, 0.36, 0, 0x6a4a2e, 0, 0.06);
      bb.box(1.56, 0.12, 0.9, 0, 0.78, 0, 0x5a3e24);
      for (const o of [-0.45, 0.45]) bb.box(0.07, 0.8, 0.92, o, 0.4, 0, 0x2a2724);
      for (const [px, pz] of [[-1.05, -0.85], [1.05, -0.85], [-1.05, 0.85], [1.05, 0.85]]) bb.box(0.14, 1.9, 0.14, px, 0.95, pz, 0x5a4230);
      bb.add(prismGeo(2.3, 0.55, 1.9, 0.18), 0x4e3a28, 0, 1.9, 0);
      const vis = bb.build(MAT.rough); vis.castShadow = true; g.add(vis);
      g.userData.cols = this.footprint(b, 1.6, 0.9, w.heightAt(b.x, b.z) + 1.2);
    } else if (b.done) {
      const key = modelKey(b), m = modelCopy(key);
      if (m) {
        g.add(m.scene);
        // (where its smoke comes out, if it has a chimney)
        const mk = chimneyMark(key); if (mk) { m.scene.add(mk); g.userData.chimney = mk; }
        // (the woodshed's own logs are drawn from the store, not always full; a bigger one is more bays of it, side by side)
        if (b.type === "woodshed") {
          const n = b.bays || 1, bays = [m.scene];
          for (let i = 1; i < n; i++) { const m2 = modelCopy(key); if (m2) { g.add(m2.scene); bays.push(m2.scene); } }
          bays.forEach((o, i) => { o.position.x += (i - (bays.length - 1) / 2) * def.w; o.traverse(q => { if (q.isMesh && /log/.test(q.name)) q.visible = false; }); });
        }
      } else {
        const bb = new Builder(); bb.box(def.w * 0.8, 2.4, def.d * 0.8, 0, 1.2, 0, 0x7a5634); g.add(bb.build());
        // the real one is fetched, and put up in place of this when it comes
        ensureModel(key).then(ok => { if (ok && this.vis.get(b) === g && !this.stopped) this.show(b); });
      }
      // solid: the building's own turned footprint, filled with a row of circles a little inside its walls —
      // a square box round a turned building stood out past its corners, and caught you walking round it
      // (or, once the real model stands there, a box turned with it and fitted to its own walls at a person's height —
      //  the circles were a guess, and you walked a metre into some walls and stopped short of others)
      g.userData.cols = SOLID[b.type] ? this.solidAt(b, SOLID[b.type], w.heightAt(b.x, b.z) + 8)
        : (m && this.fitted(b, g, w.heightAt(b.x, b.z) + 8)) || this.footprint(b, def.w * (b.type === "woodshed" ? b.bays || 1 : 1) - 1.2, def.d - 1.2, w.heightAt(b.x, b.z) + 8);
      this.upgradeSpot(b);
      if (this.streets !== undefined || b.tier > 2) this.updateStreets();
    } else {
      // stakes at the corners, a line between them, and the logs brought so far
      const bb = new Builder();
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bb.box(0.1, 1.1, 0.1, sx * def.w / 2, 0.55, sz * def.d / 2, 0x8a6a45);
      for (const [x0, z0, x1, z1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
        const ax = x0 * def.w / 2, az = z0 * def.d / 2, bx = x1 * def.w / 2, bz = z1 * def.d / 2;
        bb.box(Math.max(0.02, Math.abs(bx - ax)), 0.02, Math.max(0.02, Math.abs(bz - az)), (ax + bx) / 2, 0.9, (az + bz) / 2, 0xd8ceb4);
      }
      // the sign: what it still wants, or that it's ready for your hands
      if (b.type !== "field") {
        const want = this.wants(b), rows = [];
        rows.push(["store", `${Math.min(b.logs || 0, def.cost)} / ${def.cost} logs`, (b.logs || 0) >= def.cost]);
        for (const [k, n2] of Object.entries(def.mats || {})) rows.push([k, `${n2 - (want[k] || 0)} / ${n2} ${MAT_NAME[k]}`, !want[k]]);
        const ready = this.ready(b);
        if (NEEDS_DOOR.has(b.type)) rows.push(["", b.door ? "Door hung" : (this.S.doors || 0) > 0 ? "A door is hewn — hang it (F)" : "Needs a door — hew one at the sawhorse", !!b.door]);
        if (ready) rows.push(["", "Raise it — hold F", true]);
        const sign = siteSign(rows, ready);
        sign.position.set(0, 3.4 + rows.length * 0.28, 0);
        g.add(sign);
      }
      const n = Math.min(b.logs || 0, def.cost);
      g.add(bb.build(MAT.rough));
      if (n) g.add(makeLogs(Array.from({ length: n }, (_, i) => ({ x: (i % 5 - 2) * 0.32, y: 0.15 + Math.floor(i / 5) * 0.27, z: def.d / 2 + 1.2, len: 2.4, r: 0.15, dir: "x" })), n + 5));
    }
    w.root.add(g); this.vis.set(b, g);
    if (b.type === "woodshed" && b.done) this.showStore();
  }
  fieldVis(g, b) {
    const w = this.w, growth = b.growth ?? 0;
    // (the strips lie on the ground as it is: down a slope, they bend with it)
    const up = (lx, lz) => this.groundAt(b, lx, lz);
    for (let k = 0; k < 3; k++) {
      const o = (k - 1) * 2.2;
      if (k >= (b.dug || 0)) {
        const lg = new THREE.PlaneGeometry(1.7, 7, 1, 10); lg.rotateX(-Math.PI / 2); lg.translate(o, 0, 0); this.drape(lg, b, 0.04);
        const line = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: 0xc8962e, transparent: true, opacity: 0.18, depthWrite: false }));
        g.add(line); continue;
      }
      const sg = new THREE.PlaneGeometry(1.7, 7, 2, 12); sg.rotateX(-Math.PI / 2); sg.translate(o, 0, 0); this.drape(sg, b, 0.07, 0.03);
      const soil = new THREE.Mesh(sg, mat(0x3e2e22, { surface: "ground" }));
      soil.receiveShadow = true; g.add(soil);
      if (b.sown && growth > 0) g.add(ryeStrip(b, o, growth, up, this.baseY(b)));
    }
    // the day it's reaped, the sheaves stand in stooks on the stubble, leaned together to dry
    if (b.stooks != null && !b.sown && this.day - b.stooks < 1) {
      // (pale, dry straw, each sheaf its own shade and lean, and its head of ears at the top — not one orange tent)
      const sb = new Builder(), STRAW = [0xb9a77a, 0xc4b386, 0xad9a6c, 0xbfa878], EARS = [0x9c8658, 0xa8915f, 0x8f7b52], band = 0x7a6440;
      let n = 0;
      for (const [lx, lz] of [[-2.2, -2.4], [0, -2.2], [2.2, -2.5], [-2.1, 0.2], [0.1, 0.4], [2.2, 0.1], [-2.3, 2.6], [0.2, 2.4], [2.1, 2.7]]) {
        const y = up(lx, lz) + 0.06, turn = (lx * 1.7 + lz * 2.3) % 1;
        for (let k = 0; k < 8; k++) {
          const a = (k + turn) / 8 * Math.PI * 2, lean = 0.26 + ((k * 7 + n) % 3) * 0.04, h = 0.88 + ((k * 5 + n) % 4) * 0.04, r = 0.17 + ((k + n) % 2) * 0.03; n++;
          sb.add(new THREE.CylinderGeometry(0.055, 0.1, h, 6), STRAW[(k + n) % 4], lx + Math.cos(a) * r, y + h / 2, lz + Math.sin(a) * r, -Math.sin(a) * lean, 0, Math.cos(a) * lean);
          // (the ears, bunched and drooping a little over the top)
          sb.add(new THREE.SphereGeometry(0.07, 6, 4), EARS[(k + n) % 3], lx + Math.cos(a) * (r - h * Math.sin(lean) * 0.5 + 0.03), y + h * Math.cos(lean) + 0.02, lz + Math.sin(a) * (r - h * Math.sin(lean) * 0.5 + 0.03), 0, a, 0, 0.8, 1.5, 0.8);
        }
        sb.add(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 8), band, lx, y + 0.58, lz);
      }
      const st = sb.build(MAT.rough); st.castShadow = true; g.add(st);
    }
  }
  // where a building sits: at the lowest of its corners and middle, so on a slope it is dug into the hill, never
  // standing on air (a path or a field lies on the ground as it is, from its middle)
  baseY(b) {
    const w = this.w, def = BUILDINGS[b.type], h0 = w.heightAt(b.x, b.z);
    if (def.path || b.type === "field" || def.wall) return h0;
    const c = Math.cos(b.ry), s = Math.sin(b.ry), hw = def.w * (b.type === "woodshed" ? b.bays || 1 : 1) / 2 * 0.85, hd = def.d / 2 * 0.85;
    let lo = h0;
    for (const [lx, lz] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd], [0, -hd], [0, hd], [-hw, 0], [hw, 0]]) lo = Math.min(lo, w.heightAt(b.x + lx * c + lz * s, b.z - lx * s + lz * c));
    return lo - 0.05;
  }
  // the ground under a point of a building's own frame, from where the building stands
  groundAt(b, lx, lz) {
    const c = Math.cos(b.ry), s = Math.sin(b.ry);
    return this.w.heightAt(b.x + lx * c + lz * s, b.z - lx * s + lz * c) - this.baseY(b);
  }
  // lay a flat geometry (in the building's frame) over the ground: each point raised to the ground under it
  // a dirt path's colours, vertex by vertex across it: ruts, the hump, and the edges going over to the ground's own
  // colour (round: by the distance from the end's middle, for its rounded end)
  pathColours(geo, b, half, round = false, cz = 0) {
    const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = Math.cos(b.ry), s = Math.sin(b.ry);
    const gc = new THREE.Color(), tc = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i), lz = p.getZ(i), a = Math.min(1, (round ? Math.hypot(lx, lz - cz) : Math.abs(lx)) / half);
      const x = b.x + lx * c + lz * s, z = b.z - lx * s + lz * c;
      if (this.w.groundColour) this.w.groundColour(x, z, gc); else gc.set(0x6c7448);
      const n = Math.sin(x * 1.7 + z * 2.3) * 0.5 + Math.sin(x * 4.1 - z * 3.7) * 0.5;
      tc.copy(a < 0.16 ? PATH_COL.mid : a < 0.5 ? PATH_COL.rut : PATH_COL.dirt).offsetHSL(0, 0, n * 0.03);
      if (a < 0.16) tc.lerp(gc, 0.35);
      tc.lerp(gc, Math.min(1, Math.max(0, (a - 0.6 + n * 0.06) / 0.4)));
      col[i * 3] = tc.r; col[i * 3 + 1] = tc.g; col[i * 3 + 2] = tc.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  }
  drape(geo, b, lift = 0.03, jitter = 0, seed = 0) {
    const p = geo.attributes.position, base = this.baseY(b), c = Math.cos(b.ry), s = Math.sin(b.ry), rr = jitter ? rng(seed || Math.floor(b.x * 13 + b.z * 7)) : null;
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i), lz = p.getZ(i);
      p.setY(i, p.getY(i) + this.w.heightAt(b.x + lx * c + lz * s, b.z - lx * s + lz * c) - base + lift + (rr ? rr() * jitter : 0));
    }
    p.needsUpdate = true; geo.computeVertexNormals();
    return geo;
  }

  // ---- can it go here? inside the clearing, clear of everything solid, trees and other plans ----
  fits(type, x, z, ry) {
    // (never in the pond)
    { const d0 = BUILDINGS[type]; if (pondK(x, z) < 1.12 + Math.hypot(d0.w, d0.d) / 2 / POND.r) return false;
      const bq = this.w.brookAt && this.w.brookAt(x, z); if (bq && bq.d < bq.w + Math.hypot(d0.w, d0.d) / 2 + 0.5) return false; }
    if (type === "field") return this.fieldFits(x, z, ry);
    const def = BUILDINGS[type], w = this.w;
    const r = Math.hypot(def.w, def.d) / 2;
    if (!def.wall && !this.onGround(x, z, r)) return false;
    if (def.wall) {
      // a length of wall: out to the edge of the ground won, not through a building, a tree, or the same place twice
      if (Math.hypot(x - CLEARING.x, z - CLEARING.z) > this.clearR + 10 && !this.S.lobes.some(l => inPoly(l.poly, x, z) || l.poly.some((p, i) => i < l.poly.length - 1 && segDist(x, z, p, l.poly[i + 1]) < 4))) return false;
      for (const b of this.S.buildings) {
        const d2 = BUILDINGS[b.type];
        if (b.type === "path" || b.type === "field") continue;
        if (d2.wall) { if (Math.hypot(b.x - x, b.z - z) < 1.2) return false; continue; }
        if (Math.hypot(b.x - x, b.z - z) < Math.hypot(d2.w, d2.d) / 2 * 0.8 + 0.6) return false;
      }
      for (const t of w.fellable) if ((t.state === "up" || t.state === "shake") && Math.hypot(t.x - x, t.z - z) < 1.3) return false;
      return Math.hypot(FIRE.x - x, FIRE.z - z) > 3 && Math.hypot(CABIN.x - x, CABIN.z - z) > 4.5 && this.stackClear(x, z, 2.5);
    }
    if (def.path) {
      // a path strip: anywhere open — up to a door, beside a field, onto another strip — but not through a building or a tree
      for (const b of this.S.buildings) { if (b.type === "path" || b.type === "field") continue; const d2 = BUILDINGS[b.type]; if (Math.hypot(b.x - x, b.z - z) < Math.hypot(d2.w, d2.d) / 2 * 0.75) return false; }
      for (const t of w.fellable) if ((t.state === "up" || t.state === "shake") && Math.hypot(t.x - x, t.z - z) < 1.1) return false;
      return Math.hypot(FIRE.x - x, FIRE.z - z) > 1.8 && Math.hypot(CABIN.x - x, CABIN.z - z) > 3.2;
    }
    for (const b of this.S.buildings) {
      if (b.type === "path") continue;
      const d2 = BUILDINGS[b.type];
      // two fields lined up side by side may touch: they only clash where they really overlap
      if (type === "field" && b.type === "field" && Math.abs(Math.sin(ry - b.ry)) < 0.02) {
        const dx = x - b.x, dz = z - b.z, lx = dx * Math.cos(b.ry) - dz * Math.sin(b.ry), lz = dx * Math.sin(b.ry) + dz * Math.cos(b.ry);
        if (Math.abs(lx) < def.w - 0.05 && Math.abs(lz) < def.d - 0.05) return false;
        continue;
      }
      if (Math.hypot(b.x - x, b.z - z) < (d2.wall ? 1.4 + r * 0.8 : (Math.hypot(d2.w, d2.d) / 2 + r) * 0.8)) return false;
    }
    for (const t of w.fellable) if ((t.state === "up" || t.state === "shake") && Math.hypot(t.x - x, t.z - z) < r) return false;
    for (const [px, pz, pr] of [[CABIN.x, CABIN.z, 4.6], ...(this.stackGone() ? [] : [[STACK.x, STACK.z, 2]]), [BLOCK.x, BLOCK.z, 1.4], [FIRE.x, FIRE.z, 2.2]]) if (Math.hypot(px - x, pz - z) < pr + r * 0.8) return false;
    if (this.opts.keepClear) for (const [px, pz, pr] of this.opts.keepClear) if (Math.hypot(px - x, pz - z) < pr + r * 0.8) return false;
    for (const c of this.S.companies || []) if (!c.waiting && !c.refused && Math.hypot(c.x - x, c.z - z) < 2.8 + r * 0.8) return false;
    return true;
  }

  // ---- planning: the ghost follows your eye; resolves with the new building, or null ----
  plan(type) {
    const gate = this.gated(type);
    if (gate) { UI.hint(`${this.researchAdvice(gate.id, `a ${BUILDINGS[type].name.toLowerCase()}`)}.`, 5); return; }
    G.guide && G.guide("building");
    if (this.planning) this.planning.cancel();
    const def = BUILDINGS[type], w = this.w, pl = G.player;
    const ghost = new THREE.Group();
    const tint = new THREE.MeshStandardMaterial({ color: 0x7fe07a, transparent: true, opacity: 0.42, depthWrite: false, roughness: 0.8, emissive: 0x2a5a26, emissiveIntensity: 0.5 });
    const dress = obj => { obj.traverse(o => { if (o.isMesh || o.isInstancedMesh) { o.material = tint; o.castShadow = false; o.receiveShadow = false; } }); return obj; };
    // what it will look like: the building itself, pale green — its model when it has come, a block and a roof till then
    const body = new THREE.Group(); ghost.add(body);
    const standIn = () => {
      body.clear();
      if (def.wall) { wallVis(body, { x: 0, z: 0, ry: 0, open: false }, def); dress(body); return; }
      if (def.path || type === "field") { const flat = new THREE.Mesh(new THREE.BoxGeometry(def.w, 0.08, def.d), tint); flat.position.y = 0.04; body.add(flat); return; }
      const h = Math.min(5, 2.4 + Math.max(def.w, def.d) * 0.25);
      const walls = new THREE.Mesh(new THREE.BoxGeometry(def.w * 0.9, h, def.d * 0.9), tint); walls.position.y = h / 2; body.add(walls);
      const roof = new THREE.Mesh(prismGeo(def.w * 0.96, h * 0.55, def.d * 0.96, 0.5), tint); roof.position.y = h; body.add(roof);
    };
    standIn();
    const key = def.model ? modelKey({ type, tier: 1 }) : null;
    if (key) ensureModel(key).then(ok => { if (!ok || !ghost.parent) return; const m = modelCopy(key); if (m) { body.clear(); body.add(dress(m.scene)); } });
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(def.w, 0.05, def.d)), new THREE.LineBasicMaterial({ color: 0x7fe07a }));
    edge.position.y = 0.05; ghost.add(edge);
    w.root.add(ghost);
    let ry = CABIN.ry, x = 0, z = 0, ok = false;
    const strip = def.path || (def.wall && def.wall !== "gate");
    if (!strip || !this._pathKeys) UI.keys(strip ? [["Click", def.wall ? "lay a length" : "lay a strip"], ["Hold R / Y", "turn it"], ["B", "done"]] : [["Click", "set it here"], ["Hold R / Y", "turn it"], ["B", "put the plan away"]], 9);
    if (strip) this._pathKeys = true;
    if (def.wall && this._wallRy != null) ry = this._wallRy;
    return new Promise(res => {
      const input = G.input;
      const tick = (dt = 1 / 60) => {
        const f = pl.forward(), d = def.path ? 3 : def.wall ? 3.5 : 4 + Math.max(def.w, def.d) / 2;
        x = pl.pos.x + f.x * d; z = pl.pos.z + f.z * d;
        // turned smoothly while R is held (with Shift, the other way); nothing snaps
        // (and Y turns it the other way)
        if (input.down("KeyR")) ry += dt * 1.7 * (input.down("ShiftLeft") || input.down("ShiftRight") ? -1 : 1);
        if (input.down("KeyY")) ry -= dt * 1.7;
        // B puts the plan away, as Escape does
        if (input.hit("KeyB")) { done(null); return; }
        // (a path strip snaps onto the end of the last, so a path is laid in one piece)
        let px = x, pz = z, pry = ry;
        if (def.path) ({ x: px, z: pz, ry: pry } = this.snapPath(def, x, z, ry));
        // (a field lines up against the side or end of one already dug, so fields make one patchwork)
        if (type === "field") ({ x: px, z: pz, ry: pry } = this.snapField(def, x, z, ry));
        ok = this.fits(type, px, pz, pry);
        ghost.position.set(px, w.heightAt(px, pz), pz); ghost.rotation.y = pry;
        const col = ok ? 0x7fe07a : 0xe0503a; tint.color.setHex(col); edge.material.color.setHex(col);
        if ((input.click || input.hit("KeyF")) && ok && type === "field" && (this.S.seed || 0) < 1) {
          UI.hint(`A field needs a rye seed to sow it — you have ${seedText(this.S.seed)}. Each harvest gives back a third of one, and Henning sells them.`, 4);
        } else if ((input.click || input.hit("KeyF")) && ok) {
          // (a wall is laid out a length at a time, each a site of its own: its logs brought, then raised)
          if (def.wall) { this._wallRy = ry; done({ type, x, z, ry, logs: 0, dug: 0, done: false }); }
          else done({ type, x: px, z: pz, ry: pry, logs: 0, dug: 0, done: !!def.path });
        }
        if (input.hit("Escape")) done(null);
      };
      const done = b => {
        const i = G.onFrame.indexOf(tick); if (i >= 0) G.onFrame.splice(i, 1);
        w.root.remove(ghost); this.planning = null;
        // (in someone else's colony the plan goes to their game, which lays it out, by these same rules)
        if (b) { if (this.remoteAct) { this.remoteAct("plan", b); FOLEY.strike("stake", null, 0.7); } else this.commitPlan(b); }
        res(b);
        // (a path or a wall goes on: the next length is ready to lay until you put the plan away)
        if (b && strip) setTimeout(() => { if (!this.planning && !this.stopped) this.plan(type); }, 0);
        if (!b) this._wallRy = null;
      };
      this.planning = { cancel: () => done(null) };
      G.onFrame.push(tick);
    });
  }

  // a plan laid out: the site marked, and work on it can start
  commitPlan(b) {
    const def = BUILDINGS[b.type];
    if (b.type === "field") this.S.seed = +((this.S.seed || 0) - 1).toFixed(2);
    this.S.buildings.push(b); this.show(b); if (!def.path) this.site(b); this.clearStumps(b); this.persist(); FOLEY.strike("stake", null, 0.7);   // (the site staked out)
  }
  // ---- furnishing the cabin: a ghost of the piece stands where you look, inside the walls ----
  canAfford(type) { const d = FURNITURE[type]; return this.S.store >= (d.logs || 0) && this.S.rye >= (d.rye || 0); }
  furnish(type) {
    if (this.planning) this.planning.cancel();
    const d = FURNITURE[type], w = this.w, pl = G.player, input = G.input;
    const ghost = ghostOf(type);
    const tint = new THREE.MeshBasicMaterial({ color: 0x7fe07a, transparent: true, opacity: 0.4, depthWrite: false });
    ghost.traverse(o => { if (o.isMesh) o.material = tint; });
    w.root.add(ghost);
    let ry = 0;
    UI.keys([["Click", "set it here"], ["R / Y", "turn it"], ["B / Esc", "put the plan away"]], 9);
    return new Promise(res => {
      const tick = () => {
        if (input.hit("KeyR")) ry = (ry + Math.PI / 2) % TAU;
        if (input.hit("KeyY")) ry = (ry - Math.PI / 2 + TAU) % TAU;
        const f = pl.forward();
        const [lx, lz] = w.worldToCabin(pl.pos.x + f.x * 1.5, pl.pos.z + f.z * 1.5);
        const cand = { type, lx, lz, ry };
        const [hx, hz] = halfSize(cand);
        cand.lx = clamp(lx, -ROOM.x + hx, ROOM.x - hx); cand.lz = clamp(lz, -ROOM.z + hz, ROOM.z - hz);
        // not on your own feet
        const [px, pz] = w.worldToCabin(pl.pos.x, pl.pos.z);
        const onYou = Math.abs(px - cand.lx) < hx + 0.3 && Math.abs(pz - cand.lz) < hz + 0.3;
        const ok = fitsRoom(cand, w.furniture) && !onYou && this.canAfford(type);
        const [x, z] = w.cabinToWorld(cand.lx, cand.lz);
        ghost.position.set(x, w.cabinY + 0.07, z); ghost.rotation.y = CABIN.ry + ry;
        tint.color.setHex(ok ? 0x7fe07a : 0xe0503a);
        if ((input.click || input.hit("KeyF")) && ok) done(cand);
        else if (input.hit("Escape") || input.hit("KeyB") || !w.insideCabin(pl.pos.x, pl.pos.z)) done(null);
      };
      const done = f => {
        const i = G.onFrame.indexOf(tick); if (i >= 0) G.onFrame.splice(i, 1);
        w.root.remove(ghost); this.planning = null;
        if (f) {
          this.S.store -= d.logs || 0; this.S.rye -= d.rye || 0; this.showStore();
          this.S.furniture = [...w.furniture, f]; w.setFurniture(this.S.furniture);
          this.persist(); FOLEY.strike("furnish", null, 0.7); this.emit("furnished", f);   // (set down in the room)
          // made on the spot: a moment's hammering
          pl.workFor && pl.workFor("hammer", 1.8);
          UI.hint(`${d.name} made: ${[d.logs ? `${d.logs} logs` : "", d.rye ? `${d.rye} rye` : ""].filter(Boolean).join(" and ")} from the ${this.has("woodshed") ? "woodshed" : "stack"} (${this.S.store} left).`, 4);
        }
        res(f);
      };
      this.planning = { cancel: () => done(null) };
      G.onFrame.push(tick);
    });
  }

  // ---- a site to work at: bring logs, then raise it (or, for a field, dig it and sow it) ----
  site(b) {
    if (b.gone) return;
    const def = BUILDINGS[b.type], w = this.w, pl = G.player;
    if (b.done && b.type !== "field") return;
    if (b._it && w.interact.includes(b._it)) return;          // (already has one)
    const at = () => ({ x: b.x, z: b.z });
    const along = b.type === "field" ? [b.x - Math.sin(b.ry) * 3.4, b.z - Math.cos(b.ry) * 3.4, b.x + Math.sin(b.ry) * 3.4, b.z + Math.cos(b.ry) * 3.4] : null;
    const it = w.addInteract({
      x: b.x, y: w.heightAt(b.x, b.z) + (along ? 0.3 : 0.9), z: b.z, reach: along ? 4.2 : Math.max(def.w, def.d) / 2 + 1.6, seg: along,
      hold: () => b.type === "field" || (b.logs >= def.cost) ? 3 : 0,
      label: () => {
        if (b.type === "field") return (b.dug || 0) < 3 ? `Dig the field — strip ${(b.dug || 0) + 1} of 3` : this.winter && (!b.sown || (b.growth ?? 1) >= 3) ? "Frozen ground — nothing is reaped or sown till spring" : !b.sown ? "Sow the rye" : (b.growth ?? 1) >= 3 ? "Reap the rye" : "The rye is growing";
        if (b.logs < def.cost) return pl.carryN > 0 ? `Add ${Math.min(pl.carryN, def.cost - b.logs)} logs (${b.logs} of ${def.cost})` : `Bring logs — ${b.logs} of ${def.cost}${this.S.people.some(p => !p.child) && !this.S.people.some(p => p.job === "hauler") ? " · nobody is hauling: F beside a settler to make one a hauler" : ""}`;
        const want = this.wants(b);
        if (Object.keys(want).length && G.guide) G.guide("materials");
        if (Object.keys(want).length) return this.afford(want, true) ? `Put in ${this.costText(want)} (from the stores and your pack)` : `Needs ${this.costText(want)} — ${this.short(want, true)} short. ${G.body && !(G.body.tools.pick > 0) ? "Make a pickaxe at the chopping block (2 logs), then break stone at the grey rocks" : "Break stone at the grey rocks"}, or put it in the store chest`;
        if (NEEDS_DOOR.has(b.type) && !b.door) return (this.S.doors || 0) > 0 ? "Hang the door" : "Needs a door — hew one at the sawhorse";
        return `Raise the ${def.name.toLowerCase()}`;
      },
      can: () => b.type === "field" ? (!b.sown || ((b.growth ?? 1) >= 3 && !b._reap)) && !(this.winter && (b.dug || 0) >= 3) : (b.logs < def.cost ? pl.carryN > 0 : !(NEEDS_DOOR.has(b.type) && !b.door && !Object.keys(this.wants(b)).length && !(this.S.doors > 0))),
      // (the sound of the work: the spade biting, the sickle's swish, the seed falling; a hammer for building)
      onHoldTick: (dt, t) => {
        const at = n => Math.floor(t * n) !== Math.floor((t - dt) * n);
        if (b.type !== "field") { if (at(2.6)) SFX().hammer(); return; }
        if ((b.dug || 0) < 3) { if (at(0.9)) SFX().dig(); }
        else if (b.sown && (b.growth ?? 1) >= 3) { if (at(1.25)) FOLEY.strike("reap", null, 0.6); }
        else if (at(1.3)) FOLEY.strike("sow", null, 0.32);   // (the seed cast onto the strips)
      },
      use: () => {
        if (b.type === "field") {
          if ((b.dug || 0) < 3) { b.dug = (b.dug || 0) + 1; G.wear && G.wear("spade", 2); if (b.dug >= 3) b.done = true; }
          else if (b.sown && (b.growth ?? 1) >= 3) { const got = RYE_HARVEST + (this.has("well") ? WELL_RYE : 0); this.S.rye += got; b.growth = 0; b.sown = false; b.stooks = this.day; this.S.seed = +((this.S.seed || 0) + SEED_BACK).toFixed(2); UI.hint(`Reaped: ${got} rye to the stores, and ${SEED_BACK} of a rye seed.`, 3); }
          else { b.sown = true; b.growth = 1; b.growDays = 0; b.done = true; }
          this.show(b); this.persist(); SFX().dig(); this.emit("dug", b); G.guide && G.guide("field"); return;
        }
        if (b.logs < def.cost) {
          const n = Math.min(pl.carryN, def.cost - b.logs);
          b.logs += n; pl.carryN -= n; UI.carry(pl.carryN ? `Carrying ${pl.carryN} log${pl.carryN > 1 ? "s" : ""}` : null);
          this.show(b); this.persist(); FOLEY.fall("logsDrop", null, 0.4); return;
        }
        // the stone, planks and bricks come from the stores, as much as there is
        const want = this.wants(b);
        if (Object.keys(want).length) {
          b.got = b.got || {};
          for (const [k, n] of Object.entries(want)) { const m = Math.min(n, this.haveYou(k)); this.take(k, m, true); b.got[k] = (b.got[k] || 0) + m; }
          this.show(b); this.persist(); FOLEY.strike("matsDrop", null, 0.5); return;
        }
        if (NEEDS_DOOR.has(b.type) && !b.door) {
          if (!(this.S.doors > 0)) return;
          this.S.doors--; b.door = true; pl.workFor && pl.workFor("hammer", 1.2);
          this.show(b); this.persist(); SFX().build(); return;
        }
        b.done = true; w.removeInteract(it);
        G.wear && G.wear("hammer", 3);
        // a church or a shrine is raised to one faith: the state creed, or the biggest congregation
        if ((b.type === "church" || b.type === "shrine") && !b.faith) { b.faith = dedication(this); G.tell("work", (this.inColony(b.x, b.z) || {}).name, `The ${b.type} is dedicated: ${b.type === "church" ? FAITHS[b.faith].house : FAITHS[b.faith].shrine}.`, 5); }
        this.show(b); this.persist(); SFX().build(); this.emit("built", b);
        if (G.guide) { if (b.type === "forge") G.guide("forge"); else if (b.type === "storehouse") G.guide("stores"); else if (b.type !== "path" && !BUILDINGS[b.type].wall) G.guide("inspect"); }
        if (b.type === "woodshed" && this.count("woodshed") === 1) UI.hint(`The woodshed is up: the logs from the stack go in under its roof (${this.S.store}), and the old stack is cleared away.`, 6);
      },
    });
    // the interact system wants hold as a number; keep it current
    Object.defineProperty(it, "hold", { get: () => (b.type === "field" ? 3 * digMul(G.body) : (this.ready(b) ? 4 * buildMul(G.body) : 0)) * this.workMul });
    b._it = it;
  }
  sitesAll() { for (const b of this.S.buildings) { if (!b.done || b.type === "field") this.site(b); else this.upgradeSpot(b); } }
  // ---- Europe: its day, word of it, and what it means for you ----
  europeTick() {
    const S = this.S, E = ensureEurope(S);
    // a fortnight's news at most: the biggest first
    for (const n of europeDay(S, this.day).slice(0, 2)) UI.news({ ...n, abroad: true });
    // a crown that hates you, near enough to march, may declare war
    for (const id of NEAR) if (!E.war[id] && E.rel[id] <= -60 && Math.random() < 0.05) {
      E.war[id] = true; E.pact[id] = false;
      UI.news({ title: `${The(id)} declares war on ${S.name || "the settlement"}!`, sub: "Its soldiers will come up the road", img: "event_warparty" });
    }
    // trade pacts: customs, a DM a day each
    const pacts = Object.keys(E.pact).filter(id => E.pact[id] && !E.war[id]).length;
    if (pacts) { S.coin = (S.coin || 0) + pacts; this.showStore(); }
    this.persist();
  }
  // at war with one near enough to reach you? (its soldiers come instead of bandits)
  get enemy() { const E = this.S.europe; if (!E) return null; return [...NEAR].find(id => E.war[id]) || null; }
  makePeace(id, why) {
    const E = ensureEurope(this.S);
    E.war[id] = false; E.beaten[id] = 0; E.rel[id] = Math.max(E.rel[id], -20);
    UI.news({ title: `Peace with ${the(id)}.`, sub: why, img: "event_peace" }); this.persist();
  }
  // ---- sickness: some fall ill, day by day; the hospital and a doctor get them up again quickly ----
  sickness() {
    const S = this.S, E = S.europe, near = E ? [...NEAR].some(id => E.plague && E.plague[id]) : false;
    const doctor = this.has("hospital") && S.people.some(p => p.job === "doctor" && !(p.sick > 0));
    const cure = doctor ? 3 : 1;
    // (a hospital with a doctor keeps the sick apart from the rest: half as catching)
    const apart = doctor ? 0.5 : 1;
    const sick = S.people.filter(p => p.sick > 0);
    for (const p of [...S.people]) {
      if (p.sick > 0) {
        const D = DISEASES[p.disease] || DISEASES.fever;
        // it can kill: rarely with a doctor, more often without, and worse for the sickly, the young, and when the plague is about
        const die = D.die * (doctor ? 0.3 : 1) * (near && p.disease === "plague" ? 1.3 : 1) * (p.temper === "sickly" ? 1.5 : p.temper === "hardy" ? 0.5 : 1) * (p.child ? 1.5 : 1);
        if (Math.random() < die) { p.diedOf = D.name; this.killSettler(p, "sick"); continue; }
        p.sick -= cure;
        if (p.sick <= 0) {
          p.sick = 0;
          if (D.immune) { (p.immune ??= []).includes(p.disease) || p.immune.push(p.disease); }
          G.tell("people", p.home, `${p.name} is over ${D.name}.${D.immune ? " They'll not catch it again." : ""}`, 3);
          p.disease = null;
        }
        continue;
      }
      // caught off someone: each catching sickness in the settlement (the same settlement), a chance a day
      let caught = null;
      for (const q of sick) {
        if (q === p || q.home !== p.home) continue;
        const D = DISEASES[q.disease]; if (!D || !D.spread || (p.immune || []).includes(q.disease)) continue;
        if (Math.random() < D.spread * apart * (p.temper === "sickly" ? 1.5 : p.temper === "hardy" ? 0.6 : 1)) { caught = q; break; }
      }
      if (caught) {
        sicken(p, caught.disease);
        G.tell("trouble", p.home, `${p.name} has caught ${diseaseName(p)} from ${caught.name}.${doctor ? "" : " A hospital with a doctor keeps the sick apart, and slows it."}`, 6);
        continue;
      }
      // or falling ill of something new: likelier in the cold, with the plague about, and for the sickly; a well keeps the water clean
      let k = 0.02 * (near ? 4 : 1) * (this.winter && S.cold ? 2 : 1) * (p.temper === "sickly" ? 1.6 : p.temper === "hardy" ? 0.5 : 1) * (this.has("well") ? 0.8 : 1);
      if (Math.random() < k) {
        let id = catchSomething(this, { near, winter: this.winter, season: this.season, well: this.has("well") });
        if ((p.immune || []).includes(id)) id = "fever";
        sicken(p, id);
        G.tell("trouble", p.home, `${p.name} has fallen ill with ${diseaseName(p)}${near ? " — the plague is in the country round about" : ""}.${cure > 1 ? " The doctor will see to them." : this.has("hospital") ? " The hospital wants a doctor (F by someone)." : " A hospital and a doctor (Physick) would have them up sooner."}`, 6);
      }
    }
  }
  // ---- the law: in the night, a miserable settler may take from the stores ----
  // (Lutherans and Mennonites won't; a jail and a watchman catch the thief, who is held a day and disgraced)
  nightCrime() {
    const S = this.S;
    const thief = S.people.find(p => !p.child && p.jailedDay == null && !FAITHS[faithOf(p)].meek && this.mood(p).value < 30 && Math.random() < 0.35);
    if (!thief) return;
    // coin out of the treasury, or goods out of the stores — to be sold on to the next trader who comes up the road
    const GOODS = [["rye", 10, 0.1], ["bread", 5, 0.35], ["meat", 4, 0.5], ["planks", 4, 0.6], ["stone", 6, 0.4], ["bricks", 6, 0.4], ["iron", 1, 2.5]];
    const goods = GOODS.filter(([k, n]) => (S[k] || 0) >= n);
    const takeCoin = (S.coin || 0) >= 3 && (!goods.length || Math.random() < 0.4);
    const coin = takeCoin ? Math.min(S.coin, 3 + Math.floor(Math.random() * 4)) : 0;
    const g = !takeCoin && goods.length ? goods[Math.floor(Math.random() * goods.length)] : null;
    if (!coin && !g) return;
    const item = g ? g[0] : null, n = g ? g[1] : 0;
    const name = k => ({ rye: "rye", bread: "loaves", meat: "meat", planks: "planks", stone: "stone", bricks: "bricks", iron: "iron" })[k] || k;
    if (coin) S.coin -= coin; else S[item] -= n;
    S.thefts = (S.thefts || 0) + 1;
    const what = coin ? `${coin} DM` : `${n} ${name(item)}`;
    const watch = S.people.some(p => p.job === "watch" && p !== thief), jail = this.has("jail");
    if (jail && watch && Math.random() < 0.85) {
      if (coin) S.coin += coin; else S[item] += n;
      thief.jailedDay = this.day; S.caught = (S.caught || 0) + 1;
      this.setMark(thief, "disgraced", `caught taking ${what} from the stores, and held in the jail`);
      G.tell("crime", thief.home, `In the night ${thief.name} took ${what} from the stores. The watch caught them: it's back, and they're in the jail for the day.`, 7);
    } else {
      // got away with it: coin into their own purse; goods hidden away, for the next trader
      if (coin) thief.purse = Math.round(((thief.purse || 0) + coin) * 10) / 10;
      else { const l = thief.loot; if (l && l.k === item) { l.n += n; l.worth += n * g[2]; } else thief.loot = { k: item, n, name: name(item), worth: Math.round(n * g[2] * 10) / 10 }; }
      G.tell("crime", null, `In the night someone took ${what} from the stores. ${!jail ? "There's no jail" : "There's no watchman"} — nobody was caught. (Research Policing for a jail and the watch.)${coin ? "" : " Whoever it was will want to sell it on."}`, 7);
    }
    this.persist(); this.showStore();
  }
  // a new strip of path: an end near another strip's end is moved onto it, and nearly in line it runs straight on
  snapPath(def, x, z, ry) {
    const h = def.d / 2, ux = Math.sin(ry), uz = Math.cos(ry);
    const strips = this.S.buildings.filter(b => b.type === "path");
    const ends = strips.flatMap(b => [-1, 1].map(e => ({ b, e, x: b.x + Math.sin(b.ry) * h * e, z: b.z + Math.cos(b.ry) * h * e })));
    let best = null, bd = 2.4;
    for (const b of strips) {
      for (const e of [-1, 1]) {
        const ex = b.x + Math.sin(b.ry) * h * e, ez = b.z + Math.cos(b.ry) * h * e;
        // (an end another strip already goes on from is taken)
        if (ends.some(o => o.b !== b && Math.hypot(o.x - ex, o.z - ez) < 0.5)) continue;
        for (const s of [-1, 1]) {
          const ax = x + ux * h * s, az = z + uz * h * s, d = Math.hypot(ax - ex, az - ez);
          if (d < bd) bd = d, best = { ex, ez, e, s, b };
        }
      }
    }
    if (!best) return { x, z, ry, snapped: false };
    // within 25 degrees of the old strip's line (either way along it), it carries straight on
    let r = ry;
    const diff = Math.atan2(Math.sin(ry - best.b.ry), Math.cos(ry - best.b.ry));
    if (Math.abs(diff) < 0.44) r = best.b.ry; else if (Math.abs(diff) > Math.PI - 0.44) r = best.b.ry + Math.PI;
    // this strip's near end goes onto the old end, and the strip lies away from it
    const out = best.e;   // (the old strip runs out of this end along +e)
    const bx = Math.sin(best.b.ry) * out, bz = Math.cos(best.b.ry) * out;
    let vx = Math.sin(r), vz = Math.cos(r);
    if (vx * bx + vz * bz < 0) { vx = -vx; vz = -vz; }       // (pointed on, not back over the old one)
    if (Math.abs(diff) >= 0.44 && Math.abs(diff) <= Math.PI - 0.44 && vx * bx + vz * bz < 0.05) {
      // a corner: it goes off to the side you are putting it
      if (vx * (x - best.ex) + vz * (z - best.ez) < 0) { vx = -vx; vz = -vz; }
    }
    return { x: best.ex + vx * h, z: best.ez + vz * h, ry: r, snapped: true };
  }
  // a field is a flat rectangle, not a round building: what matters is what stands on that rectangle (or right at its
  // edge), and that its corners are on cleared ground — so fields can lie edge to edge, and up close to things
  fieldFits(x, z, ry) {
    const def = BUILDINGS.field, w = this.w, hw = def.w / 2, hd = def.d / 2, c = Math.cos(ry), sn = Math.sin(ry);
    const loc = (px, pz) => { const dx = px - x, dz = pz - z; return [dx * c - dz * sn, dx * sn + dz * c]; };
    const edge = (px, pz) => { const [lx, lz] = loc(px, pz); return Math.hypot(Math.max(0, Math.abs(lx) - hw), Math.max(0, Math.abs(lz) - hd)); };
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) { const lx = sx * hw, lz = sz * hd; if (!this.onGround(x + lx * c + lz * sn, z - lx * sn + lz * c, 1)) return false; }
    for (const b of this.S.buildings) {
      if (b.type === "path") continue;
      const d2 = BUILDINGS[b.type];
      if (b.type === "field") {
        if (Math.abs(Math.sin(ry - b.ry)) < 0.02) { const [lx, lz] = loc(b.x, b.z); if (Math.abs(lx) < def.w - 0.05 && Math.abs(lz) < def.d - 0.05) return false; }
        else if (edge(b.x, b.z) < Math.hypot(d2.w, d2.d) / 2 * 0.7) return false;
        continue;
      }
      if (edge(b.x, b.z) < (d2.wall ? 0.9 : Math.hypot(d2.w, d2.d) / 2 * 0.8)) return false;
    }
    for (const t of w.fellable) if ((t.state === "up" || t.state === "shake") && edge(t.x, t.z) < 0.5) return false;
    for (const [px, pz, pr] of [[CABIN.x, CABIN.z, 4.4], ...(this.stackGone() ? [] : [[STACK.x, STACK.z, 1.6]]), [BLOCK.x, BLOCK.z, 1.2], [FIRE.x, FIRE.z, 2.2]]) if (edge(px, pz) < pr) return false;
    // (a spot kept clear for the first field doesn't keep other fields away from it, once the field is there)
    if (this.opts.keepClear) for (const [px, pz, pr] of this.opts.keepClear) if (edge(px, pz) < pr && !this.S.buildings.some(b => b.type === "field" && Math.hypot(b.x - px, b.z - pz) < 2)) return false;
    for (const co of this.S.companies || []) if (!co.waiting && !co.refused && edge(co.x, co.z) < 2.8) return false;
    return true;
  }
  // a new field near an old one: set edge to edge with it, square to it, on whichever side is nearest where you look
  snapField(def, x, z, ry) {
    const cands = [];
    const fields = this.S.buildings.filter(b => b.type === "field");
    for (const f of fields) {
      const ux = Math.cos(f.ry), uz = -Math.sin(f.ry), vx = Math.sin(f.ry), vz = Math.cos(f.ry);
      for (const [sx, sz] of [[def.w, 0], [-def.w, 0], [0, def.d], [0, -def.d]]) {
        const cx = f.x + ux * sx + vx * sz, cz = f.z + uz * sx + vz * sz;
        // (a place another field already has is taken)
        if (fields.some(o => o !== f && Math.hypot(o.x - cx, o.z - cz) < 1)) continue;
        const d = Math.hypot(cx - x, cz - z);
        if (d < 4.5) cands.push({ x: cx, z: cz, ry: f.ry, d });
      }
    }
    // (the nearest side it will really go on; failing that, the nearest, shown red)
    cands.sort((a, b) => a.d - b.d);
    return cands.find(q => this.fieldFits(q.x, q.z, q.ry)) || cands[0] || { x, z, ry };
  }
  // ---- walls ----
  // a new length's ends meet an old one's where they are near: the nearer end is moved onto it
  snapWall(def, x, z, ry) {
    const ux = Math.cos(ry), uz = -Math.sin(ry), h = def.w / 2;
    let best = null, bd = 1.4;
    for (const b of this.S.buildings) {
      const d2 = BUILDINGS[b.type]; if (!d2.wall) continue;
      for (const e of wallEnds(b, d2)) for (const s of [-1, 1]) {
        const ax = x + ux * h * s, az = z + uz * h * s, d = Math.hypot(ax - e.x, az - e.z);
        if (d < bd) { bd = d; best = { x: x + (e.x - ax), z: z + (e.z - az) }; }
      }
    }
    return best || { x, z };
  }
  // a blow at a length of wall; at nothing it's breached — rubble, and a way through, until it's mended
  hitWall(b, dmg) {
    const def = BUILDINGS[b.type];
    if (b.broken) return;
    b.hp = (b.hp ?? def.hp) - dmg;
    AUDIO.clang && Math.random() < 0.3 && AUDIO.clang(0.3, { x: b.x, z: b.z });
    SFX().chop();
    if (b.hp <= 0) { b.broken = true; b.hp = 0; this.show(b); this.persist(); FOLEY.fall("timberFall", { x: b.x, z: b.z }, 0.6); G.tell("big", null, `The raiders have broken through the ${def.name.toLowerCase()}!`, 4); }
  }
  // the nearest standing length of wall (or a shut gate) to a point, and the nearest spot on it
  wallNear(p, within = 4) {
    let best = null, bd = within;
    for (const b of this.S.buildings) {
      const def = BUILDINGS[b.type]; if (!def.wall || !b.done || b.broken || (def.wall === "gate" && b.open)) continue;
      const [e0, e1] = wallEnds(b, def), ex = e1.x - e0.x, ez = e1.z - e0.z;
      const k = Math.max(0, Math.min(1, ((p.x - e0.x) * ex + (p.z - e0.z) * ez) / (ex * ex + ez * ez)));
      const x = e0.x + ex * k, z = e0.z + ez * k, d = Math.hypot(p.x - x, p.z - z);
      if (d < bd) { bd = d; best = { b, x, z, d }; }
    }
    return best;
  }
  repairCost(b) { const def = BUILDINGS[b.type], k = b.broken ? 0.6 : 0.3; return { ...(def.cost ? { store: Math.max(1, Math.ceil(def.cost * k)) } : {}), ...Object.fromEntries(Object.entries(def.mats || {}).map(([m, n]) => [m, Math.max(1, Math.ceil(n * k))])) }; }
  repair(b) {
    const cost = this.repairCost(b);
    if (!this.afford(cost, true)) return `Mending it takes ${this.costText(cost)} — ${this.short(cost, true)} short.`;
    this.pay(cost, true); b.broken = false; b.hp = BUILDINGS[b.type].hp; this.show(b); this.showStore(); this.persist(); SFX().build();
    return null;
  }
  // gates stand open, and are shut while raiders are about
  updateGates() {
    const shut = !!(this.raids && this.raids.active);
    for (const b of this.S.buildings) {
      if (b.type !== "gate" || b.broken || !b.done) continue;
      const open = !shut;
      if (!!b.open !== open) { b.open = open; this.show(b); SFX().timberCrack && SFX().timberCrack(); }
    }
  }
  // ---- keeping and pulling down ----
  upkeepOf(b) { return b.done && CIVIC.has(b.type) ? CIVIC_UPKEEP : 0; }
  upkeepBill() { return this.S.buildings.reduce((n, b) => n + this.upkeepOf(b), 0); }
  get untended() { return this.techGates && this.S.unpaidDay === this.day; }
  // the building you are looking at: the nearest whose footprint the view points into, within a stone's throw
  buildingAt(pl = G.player, far = 16) {
    const f = pl.forward();
    let best = null, bs = Infinity;
    for (const b of this.S.buildings) {
      const def = BUILDINGS[b.type], dx = b.x - pl.pos.x, dz = b.z - pl.pos.z, d = Math.hypot(dx, dz);
      const r = Math.max(def.w, def.d) / 2;
      if (d > far + r) continue;
      // how far the line of sight passes from its middle, at its distance
      const along = dx * f.x + dz * f.z; if (along < -r) continue;
      const off = Math.abs(dx * f.z - dz * f.x);
      if (off > r + 0.5 && d > r) continue;
      const score = d + off * 2;
      if (score < bs) { bs = score; best = b; }
    }
    return best;
  }
  // what pulling it down gives back: half (three quarters, knowing Ownership); an unfinished site gives back all it was given
  refundOf(b) {
    const def = BUILDINGS[b.type];
    if (!b.done) return { store: b.logs || 0, ...(b.got || {}) };
    const k = this.knows("ownership") ? 0.75 : 0.5, out = {};
    if (def.cost) out.store = Math.floor(def.cost * k);
    for (const [m, n] of Object.entries(def.mats || {})) out[m] = Math.floor(n * k);
    return out;
  }
  dismantle(b) {
    const w = this.w, def = BUILDINGS[b.type];
    if (this.raids && this.raids.active) { UI.hint("Not with raiders in the settlement.", 3); return false; }
    const back = this.refundOf(b);
    const g = this.vis.get(b);
    if (g) { w.root.remove(g); if (g.userData.col) w.col.remove(g.userData.col); for (const c of g.userData.cols || []) w.col.remove(c); this.vis.delete(b); }
    if (b._it) { w.removeInteract(b._it); b._it = null; }
    this.S.buildings.splice(this.S.buildings.indexOf(b), 1);
    b.gone = true;
    // what comes back goes in the stores (logs as far as there is room for them)
    for (const [k, n] of Object.entries(back)) this.S[k] = (this.S[k] || 0) + n;
    this.S.store = Math.min(this.S.store, this.storeCap);
    this.showStore(); this.updateStreets(); this.persist(); FOLEY.fall("logsDrop", null, 0.45);
    UI.hint(`The ${def.name.toLowerCase()} is pulled down${Object.keys(back).length ? ` — back in the stores: ${this.costText(back)}` : ""}.`, 5);
    this.emit("dismantled", b);
    return true;
  }

  // ---- rebuilding in the next style: log, then Hamburg timber, then Hanseatic brick, then a city's stucco ----
  // ---- a woodshed made bigger: a bay built on beside it, if there is room ----
  // at a stable's open front: take a horse out (or put yours back)
  stableIt(b) {
    if (b._horseIt) this.w.removeInteract(b._horseIt);
    const d = BUILDINGS.stable.d / 2 + 1.2, pl = G.player;
    b._horseIt = this.w.addInteract({ x: b.x + Math.sin(b.ry) * d, y: this.w.heightAt(b.x, b.z) + 1.2, z: b.z + Math.cos(b.ry) * d, reach: 2.6,
      label: () => pl.horse ? "Put the horse back in the stable" : "Take a horse out, and ride",
      can: () => this.S.buildings.includes(b) && b.done,
      use: () => {
        if (pl.horse) { pl.dismount(); this.show(b); UI.hint("The horse is back in its stall.", 2.5); return; }
        pl.mount(); this.show(b);
        G.guide && G.guide("horse");
        UI.hint("Up you go. Walk and run as ever — far quicker. X to get down (it finds its own way home).", 5);
      } });
  }
  // ---- the settlers' companies: a shop staked out, built from timber the owner fells, then kept ----
  startShop(c) { c.waiting = false; this.showShop(c); this.persist(); }
  showShop(c) {
    const w = this.w, old = this.shopVis.get(c);
    if (old) { w.root.remove(old.g); for (const o of old.cols) w.col.remove(o); if (old.it) w.removeInteract(old.it); }
    const g = shopVisual(c), fake = { x: c.x, z: c.z, ry: c.ry, type: "shop" };
    if (w.addPad) w.addPad(c, c.x, c.z, c.ry, BUILDINGS.shop.w + 0.8, BUILDINGS.shop.d + 0.8, this.baseY(fake) + 0.05);
    g.position.set(c.x, this.baseY(fake), c.z); g.rotation.y = c.ry; w.root.add(g);
    const cols = c.built ? this.solidAt(fake, [[-1.2, -1.2, 0.5], [0, -1.2, 0.5], [1.2, -1.2, 0.5], [-1.75, 0.1, 0.45], [1.75, 0.1, 0.45], [0, 1.05, 0.4], [-1.1, 1.05, 0.4], [1.1, 1.05, 0.4]].concat(c.kind === "eatery" ? eaterySolids() : []), w.heightAt(c.x, c.z) + 3) : [];
    const fx = c.x + Math.sin(c.ry) * 2.6, fz = c.z + Math.cos(c.ry) * 2.6;
    const it = w.addInteract({ x: fx, y: w.heightAt(fx, fz) + 1.2, z: fz, reach: 2.4,
      label: () => c.built ? `Buy at ${c.name} (${c.stock || 0} in stock)` : `${c.name} — ${c.owner} is building it (${Math.min(10, c.logs || 0)} of 10 logs)`,
      can: () => !!c.built,
      use: () => G.openTrade && G.openTrade(c.name, () => `Your purse ${G.dm(G.body.purse)} DM · ${c.owner}'s shop`, shopOffers(this, c), () => { this.persist(); this.showShop(c); }) });
    this.shopVis.set(c, { g, cols, it });
  }
  // a shift for a company's owner: asking leave, gathering timber, building, or keeping shop; false to do their usual work
  async companyShift(a, c, sleep, alive) {
    const pl = G.player, S = this.S;
    if (c.refused) return false;
    if (c.waiting) {
      // with the law, they come and ask you first — and show you where
      if (c.asking || !pl || Math.hypot(pl.pos.x - a.pos.x, pl.pos.z - a.pos.z) > 70) return false;
      // (not in the middle of a fight, or of anything else you're busy with)
      if ((this.raids && this.raids.active) || G.lockMove || G.cine) return false;
      a.doing = `looking for you, to ask leave to open ${c.name}`;
      await Promise.race([a.walkTo(pl.pos.x + 1.2, pl.pos.z + 1.2, 1.4), sleep(8)]); alive();
      if (Math.hypot(pl.pos.x - a.pos.x, pl.pos.z - a.pos.z) > 4 || UI.dialogOpen || G.mode !== "play" || (this.raids && this.raids.active) || G.lockMove) return true;
      c.asking = true; a.faceTo(pl.pos.x, pl.pos.z);
      const prev = G.marker; G.marker = { x: c.x, z: c.z, y: 2 };
      UI.bark(a.settler.name, `I've a mind to open a shop — ${c.name}. There, where the marker is. Will you allow it?`, 6);
      G.openTrade && G.openTrade(`${a.settler.name} asks leave`, `${c.name} · ${KINDS[c.kind].name.toLowerCase()}`, [
        { icon: "cabin", label: "Yes — build it there", note: "They gather the timber themselves, and pay the business tax on what they sell.", get: "", can: () => true, do: () => { c.waiting = false; a.settler.purse = (a.settler.purse || 0) - 10; this.startShop(c); UI.bark(a.settler.name, "Thank you. You'll not regret it.", 3); G.marker = prev; G.closeTrade && G.closeTrade(); } },
        { icon: "cabin", label: "No", note: "They'll take it hard.", get: "", can: () => true, do: () => { c.refused = true; c.waiting = false; this.persist(); UI.bark(a.settler.name, "...As you say.", 3); G.marker = prev; G.closeTrade && G.closeTrade(); } },
      ], null);
      await sleep(10); alive(); c.asking = false; if (G.marker && G.marker.x === c.x) G.marker = prev;
      return true;
    }
    // they give their own business half their time at most: the settlement's work is mainly up to you
    if (Math.random() < 0.5) return false;
    if (!c.built) {
      if ((c.logs || 0) >= 10) {
        a.doing = `raising the shop for ${c.name}`;
        await a.walkTo(c.x + Math.sin(c.ry) * 2.6, c.z + Math.cos(c.ry) * 2.6, 1.2); alive();
        a.faceTo(c.x, c.z); a.person.setPose("hammer"); await sleep(8); alive(); a.person.setPose("idle");
        c.built = true; c.stock = 3; this.showShop(c); this.persist(); this.sfxAt(a, "build");
        G.tell("trade", c.home || (this.inColony(c.x, c.z) || {}).name, `${c.name} is open for trade. You can buy there for less than the pedlar asks.`, 5);
        return true;
      }
      // the timber for it, felled and carried by the owner
      const trees = this.w.fellable.filter(t => t.state === "up" && !t.claimed && Math.hypot(t.x - c.x, t.z - c.z) < 60);
      if (!trees.length) return false;
      trees.sort((p, q) => Math.hypot(p.x - a.pos.x, p.z - a.pos.z) - Math.hypot(q.x - a.pos.x, q.z - a.pos.z));
      const t = trees[0]; t.claimed = "company";
      a.doing = `felling timber for ${c.name}`;
      await a.walkTo(t.x + 1.1, t.z + 0.4, 1.3); alive();
      a.faceTo(t.x, t.z); a.person.setPose("chop");
      const axe = a.hold(makeAxe()); axe.rotation.y = Math.PI / 2;
      await sleep(5 * this.chopMul); alive();
      a.person.setPose("idle"); a.person.held.remove(axe);
      this.fell(t, t.x - a.pos.x, t.z - a.pos.z, false);
      await sleep(2.5); alive();
      a.person.setPose("hold"); await a.walkTo(c.x + 2.4, c.z, 1.1); alive(); a.person.setPose("idle");
      c.logs = (c.logs || 0) + 3; this.showShop(c); this.persist();
      return true;
    }
    if (c.kind === "eatery") return eateryShift(this, a, c, sleep, alive);
    a.doing = `keeping shop at ${c.name}`;
    await a.walkTo(c.x + Math.sin(c.ry) * 0.2, c.z + Math.cos(c.ry) * 0.2 - 0.3 * Math.cos(c.ry), 1.2); alive();
    a.faceTo(c.x + Math.sin(c.ry) * 3, c.z + Math.cos(c.ry) * 3); a.person.setPose("armsCrossed");
    await sleep(12); alive(); a.person.setPose("idle");
    c.stock = Math.min(12, (c.stock || 0) + 2); this.showShop(c); this.persist();
    return true;
  }
  // a shift at your side
  async followShift(a, sleep, alive) {
    const pl = G.player, cave = this.w.cave;
    if (a.knocked && G.time < a.knocked) { a.doing = "knocked down"; a.lying = true; await sleep(1); alive(); return true; }
    if (a.knocked) { a.knocked = 0; a.lying = false; a.hp = 50; }
    a.root.visible = true; a.inside = false;
    // (down into the caves with you, and out again)
    if (cave) {
      const youIn = cave.inside, heIn = cave.holds(a.pos.x, a.pos.z);
      if (youIn !== heIn) { a.place(pl.pos.x + 1.4, pl.pos.z + 1.2); await sleep(0.3); return true; }
    }
    // a bandit awake and near: at him
    const foe = cave && cave.inside ? (cave.band || []).filter(b => !b.down && b.woke).sort((p, q) => Math.hypot(p.a.pos.x - a.pos.x, p.a.pos.z - a.pos.z) - Math.hypot(q.a.pos.x - a.pos.x, q.a.pos.z - a.pos.z))[0] : null;
    if (foe && Math.hypot(foe.a.pos.x - a.pos.x, foe.a.pos.z - a.pos.z) < 18) {
      const arm = this.armFor(a.settler);
      if (a.armKind !== arm) { a.person.held.clear(); if (arm !== "fists") a.hold(makeArm(arm)); a.armKind = arm; }
      a.doing = "fighting at your side";
      const d = Math.hypot(foe.a.pos.x - a.pos.x, foe.a.pos.z - a.pos.z);
      if (d > 1.6) { await Promise.race([a.approach(foe.a.pos, 1.3, 3.2), sleep(0.7)]); alive(); return true; }
      a.faceTo(foe.a.pos.x, foe.a.pos.z); a.person.setPose(Math.random() < 0.3 ? "overhead" : "chop"); await sleep(0.6); alive(); a.person.setPose("idle");
      if (!foe.down && Math.hypot(foe.a.pos.x - a.pos.x, foe.a.pos.z - a.pos.z) < 2) { foe.hurt(this.armDmg(arm) * armSkill(a.settler, "fighting")); this.learn(a, "fighting", 0.5); }
      await sleep(0.8); return true;
    }
    // otherwise, close behind you
    a.doing = "following you";
    const d = Math.hypot(pl.pos.x - a.pos.x, pl.pos.z - a.pos.z);
    if (d > 3.2) { await Promise.race([a.walkTo(pl.pos.x + 1.2, pl.pos.z + 1.0, d > 10 ? 4.2 : 3.0), sleep(0.6)]); alive(); }
    else { a.faceTo(pl.pos.x, pl.pos.z); await sleep(0.5); alive(); }
    return true;
  }
  canEnlarge(b) { return b.done && b.type === "woodshed" && (b.bays || 1) < 3; }
  enlargeRoom(b) {
    const n = (b.bays || 1) + 1, def = BUILDINGS.woodshed, hw = def.w * n / 2, hd = def.d / 2, c = Math.cos(b.ry), s = Math.sin(b.ry);
    for (const o of this.S.buildings) {
      if (o === b || o.type === "path" || o.type === "field") continue;
      const d2 = BUILDINGS[o.type], r = d2.wall ? 0.6 : Math.min(d2.w, d2.d) / 2;
      const dx = o.x - b.x, dz = o.z - b.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < hw + r && Math.abs(lz) < hd + r) return `the ${d2.name.toLowerCase()} beside it is in the way`;
    }
    for (const [px, pz, pr, what] of [[CABIN.x, CABIN.z, 4, "the cabin"], [FIRE.x, FIRE.z, 1.5, "the fire"], [BLOCK.x, BLOCK.z, 1, "the chopping block"]]) {
      const dx = px - b.x, dz = pz - b.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < hw + pr && Math.abs(lz) < hd + pr) return `${what} is in the way`;
    }
    return null;
  }
  enlarge(b) {
    const u = SHED_BAYS[(b.bays || 1) + 1]; if (!u) return false;
    const blocked = this.enlargeRoom(b);
    if (blocked) { UI.hint(`No room for another bay: ${blocked}.`, 4); return false; }
    if (!this.afford(u.mats, true)) { UI.hint(`Not yet — ${this.short(u.mats, true)} short.`, 4); return false; }
    this.pay(u.mats, true);
    b.bays = (b.bays || 1) + 1;
    this.show(b); this.showStore(); this.persist(); SFX().build();
    UI.hint(`The woodshed has ${b.bays === 2 ? "a second" : "a third"} bay: the store holds ${this.storeCap} logs now.`, 5);
    this.emit("upgraded", b);
    return true;
  }
  // what a building is called: a cabin rebuilt is a house
  nameOf(b) { return b.type === "cabin" && (b.tier || 1) >= 2 ? "House" : BUILDINGS[b.type].name; }
  // your own cabin rebuilt as a house: plastered inside, room for settlers in the beds past your own
  upgradeHome() {
    if ((this.S.homeTier || 1) >= 2) return false;
    const u = UPGRADES[2];
    if (!this.afford(u.mats, true)) { UI.hint(`Not yet — ${this.short(u.mats, true)} short.`, 4); return false; }
    this.pay(u.mats, true);
    this.S.homeTier = 2; this.persist(); SFX().build();
    this.w.setHomeTier && this.w.setHomeTier(2);
    UI.hint("Your cabin is a house now: timber and plaster inside, boards on the floor, and a kitchen by the hearth (F at the range to cook). Every bed past your own two sleeps a settler — make more beds here (B).", 8);
    return true;
  }
  canUpgrade(b) { const def = BUILDINGS[b.type]; return b.done && (def.tiers || b.type === "cabin" || b.type === "well") && (b.tier || 1) < 4; }
  // (rebuilding is offered only when you inspect a building — V — not by walking up to it)
  upgradeSpot() {}
  upgrade(b) {
    const def = BUILDINGS[b.type], u = UPGRADES[(b.tier || 1) + 1];
    const need = u.needs && u.needs(this);
    if (need) { UI.hint(`First: ${need}.`, 4); return false; }
    if (!this.afford(u.mats, true)) { UI.hint(`Not yet — ${this.short(u.mats, true)} short.`, 4); return false; }
    this.pay(u.mats, true);
    b.tier = (b.tier || 1) + 1;
    this.show(b); this.persist(); SFX().build();
    UI.hint(b.type === "cabin" && b.tier === 2 ? `The cabin is a house now, in timber and plaster: it sleeps ${this.sleeps(b)}.` : `The ${this.nameOf(b).toLowerCase()} stands rebuilt in ${u.style.split(",")[0]}.`, 5);
    this.updateStreets();
    this.emit("upgraded", b);
    return true;
  }
  // ---- the ground between the houses: trodden earth, then cobbles, then paving and street lamps ----
  updateStreets() {
    const lvl = this.tierLevel, w = this.w;
    // (and laid again when a house goes up or comes down: the streets go to the doors)
    const sig = lvl < 3 ? "" : this.S.buildings.filter(b => b.done !== false).map(b => b.type + Math.round(b.x * 2) + "," + Math.round(b.z * 2) + "," + Math.round((b.ry || 0) * 10) + (b.bays || "")).join(";");
    if (this.streetLvl === lvl && this.streetSig === sig) return;
    const was = this.streetLvl; this.streetLvl = lvl; this.streetSig = sig;
    if (was !== lvl) for (const b of this.S.buildings) if (b.type === "path" && this.vis.get(b) && this.vis.get(b).userData.cob !== (lvl >= 3)) this.show(b);
    if (this.streets) { w.root.remove(this.streets); this.streets.traverse(o => { if (o.isMesh && o.userData.paving) o.geometry.dispose(); }); this.streets = null; this.paving = null; }
    if (lvl < 3) return;
    const g = new THREE.Group(), rects = [];
    for (const b of this.S.buildings) { const d = BUILDINGS[b.type]; if (!d || b.done === false || (this.inColony && this.inColony(b.x, b.z)) || /field|farm|pen|pasture|graveyard|garden/.test(b.type)) continue;
      rects.push({ x: b.x, z: b.z, ry: b.ry || 0, w: (d.w || 4) * (b.type === "woodshed" ? b.bays || 1 : 1), d: d.d || 4, path: !!d.path }); }
    if (w.cabinUp || w.cabin) rects.push({ x: CABIN.x, z: CABIN.z, ry: CABIN.ry, w: 5.8, d: 6.8 });
    const P = this.paving = PAVING.plan({ x: FIRE.x, z: FIRE.z, r: 6.2 }, rects);
    const road = PAVING.lay(P, (x, z) => w.heightAt(x, z), { color: lvl >= 4 ? 0x7c7a78 : 0x8f877a, mud: lvl >= 4 ? 0.2 : 0.5 }); road.userData.paving = true;
    g.add(road);
    // street lamps along the streets and about the square
    const spots = []; for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.7; spots.push([FIRE.x + Math.cos(a) * 6.4, FIRE.z + Math.sin(a) * 6.4, a]); }
    for (const q of P.segs) { const L = Math.hypot(q.x1 - q.x0, q.z1 - q.z0); if (L < 7) continue; const nx = -(q.z1 - q.z0) / L, nz = (q.x1 - q.x0) / L, t = 0.62; spots.push([q.x0 + (q.x1 - q.x0) * t + nx * (q.r + 0.1), q.z0 + (q.z1 - q.z0) * t + nz * (q.r + 0.1), Math.atan2(nz, nx)]); }
    const lit = []; for (const [x, z, a] of spots) {
      if (lit.length >= 10) break;
      if (lit.some(l => Math.hypot(l[0] - x, l[1] - z) < 7) || w.col.solidAt(x, w.heightAt(x, z) + 1, z, 0.5)) continue;
      const lm = modelCopy(lvl >= 4 ? "town/lamp_4" : "town/lamp_1");
      if (!lm) { ensureModel(lvl >= 4 ? "town/lamp_4" : "town/lamp_1").then(() => { this.streetLvl = null; this.updateStreets(); }); break; }
      lm.scene.position.set(x, w.heightAt(x, z), z); lm.scene.rotation.y = -a + Math.PI / 2; lit.push([x, z]);
      g.add(lm.scene);
    }
    w.root.add(g); this.streets = g;
  }

  // (whether a place is on the paving: no grass there)
  isPaved(x, z) { return !!this.paving && PAVING.pavedAt(this.paving, x, z) < 0.25; }

  on(ev, f) { this.hooks.push([ev, f]); }
  emit(ev, x, y) { for (const [e, f] of this.hooks) if (e === ev) f(x, y); }

  // ---- the stack by the cabin: logs in, logs out ----
  // where the logs are kept: the stack by the cabin, or, once there is one, in front of the woodshed
  get stackAt() {
    const sh = this.S.buildings.find(b => this.ownShed(b));
    if (!sh) return this.colony ? { x: this.colony.x + 2.2, z: this.colony.z + 1.6 } : { x: STACK.x, z: STACK.z };
    const d = BUILDINGS.woodshed.d / 2 + 1.0;
    return { x: sh.x + Math.sin(sh.ry) * d, z: sh.z + Math.cos(sh.ry) * d };
  }
  // the logs, drawn as they are: the stack by the cabin fills as the store does; a woodshed takes them all in,
  // and the old stack and its platform are gone
  showStore() {
    const w = this.w, all = this.S.buildings.filter(b => b.done && b.type === "woodshed");
    const mine = all.filter(b => !this.inColony(b.x, b.z));
    const fillOf = c => { const v = this.viewFor(c), cap = v.storeCap; return { n: c ? c.store || 0 : this.S.store, fill: cap ? clamp((c ? c.store || 0 : this.S.store) / cap, 0, 1) : 0 }; };
    // (the stack's platform is solid only while it's there: with a woodshed it's gone, and you walk over where it stood)
    if (w.stackCol) w.stackCol.disabled = !!mine.length;
    if (!mine.length) { const { n, fill } = fillOf(null); w.stack.visible = true; w.setStack(n > 0 ? Math.max(1, Math.round(fill * 24)) : 0); }
    else w.stack.visible = false;
    // the settlements out in the forest: a stack in the yard, until there's a shed
    for (const c of this.S.colonies || []) {
      const y = this.yards && this.yards.get(c.name); if (!y) continue;
      const hasShed = all.some(b => this.inColony(b.x, b.z) === c), { n, fill } = fillOf(c), k = hasShed || n <= 0 ? 0 : Math.max(1, Math.round(fill * 24));
      if (y.pile.userData.n === k) continue;
      y.pile.userData.n = k; y.pile.clear();
      if (k) { const L = []; for (let i = 0; i < k; i++) { const row = Math.floor(i / 6), col = i % 6; L.push({ x: (col - 2.5) * 0.31 + (row % 2) * 0.15, y: 0.17 + row * 0.28, z: 0, len: 1.6, r: 0.15, dir: "z" }); } y.pile.add(makeLogs(L, k)); }
    }
    for (const b of all) {
      const g = this.vis.get(b); if (!g) continue;
      const { n: stock, fill } = fillOf(this.inColony(b.x, b.z));
      const bays = b.bays || 1, n = stock > 0 ? Math.max(1, Math.round(fill * 30)) : 0;
      if (g.userData.pileN === n && g.userData.pileBays === bays) continue;
      g.userData.pileN = n; g.userData.pileBays = bays;
      if (g.userData.pile) g.remove(g.userData.pile);
      // two stacks along the shed, five logs deep, as many rows as there are logs for
      const L = [];
      for (let k = 0; k < n; k++) {
        const side = k % 2, idx = Math.floor(k / 2), row = Math.floor(idx / 5), col = idx % 5;
        L.push({ x: side ? 0.8 : -0.8, y: 0.17 + row * 0.29, z: -0.1 + (col - 2) * 0.31 + (row % 2) * 0.05, len: 1.5, r: 0.15, dir: "x" });
      }
      // (each bay filled alike)
      const pile = new THREE.Group();
      if (n) for (let i = 0; i < bays; i++) { const p = makeLogs(L, n); p.position.x = (i - (bays - 1) / 2) * BUILDINGS.woodshed.w; pile.add(p); }
      g.userData.pile = pile; g.add(pile);
    }
  }
  // A settlement out in the forest has a yard as the first has: a chopping block to make tools at, a sawhorse to hew
  // doors on, and its own log stack — or its woodshed, once it has one — to put logs in and take them out. All of it
  // works from that settlement's own logs.
  colonyYard(c) {
    const w = this.w, pl = G.player;
    this.yards ??= new Map();
    if (this.yards.has(c.name)) return;
    const v = () => this.viewFor(c);
    const bx = c.x - 3.4, bz = c.z + 2.6, y = w.heightAt(bx, bz), b = new Builder();
    b.add(new THREE.CylinderGeometry(0.42, 0.48, 0.6, 10), 0x6a4a30, bx, y + 0.3, bz);
    b.add(new THREE.CylinderGeometry(0.4, 0.4, 0.02, 10), 0xb89a70, bx, y + 0.61, bz);
    for (const sd of [-0.7, 0.7]) { b.box(0.08, 0.9, 0.08, bx + 1.3 + sd, y + 0.45, bz + 0.35, 0x5a4030); b.box(0.08, 0.9, 0.08, bx + 1.3 + sd, y + 0.45, bz - 0.35, 0x5a4030); }
    b.box(1.8, 0.1, 0.12, bx + 1.3, y + 0.9, bz, 0x6a4a30);
    const m = b.build(); w.root.add(m);
    w.col.addCircle(bx, bz, 0.5, y + 0.6); w.col.addRect(bx + 1.3, bz, 1.8, 0.8, y + 0.9);
    const st = v().stackAt, pile = new THREE.Group(); pile.position.set(st.x, w.heightAt(st.x, st.z), st.z); w.root.add(pile);
    const shed = () => v().S.buildings.some(q => q.done && q.type === "woodshed");
    const its = [
      w.addInteract({ x: bx, y: y + 0.8, z: bz, reach: 2.0, label: "Make tools", use: () => { G.craftS = v().S; G.openCraft && G.openCraft(); } }),
      w.addInteract({ x: bx + 1.3, y: y + 0.9, z: bz, reach: 2.4, anim: "saw", get hold() { return 4 * buildMul(G.body); },
        label: () => `Hew a door (${DOOR_LOGS} logs${pl.carryN > 0 ? ` — ${Math.min(DOOR_LOGS, pl.carryN)} of them the ones you're carrying` : ` from ${c.name}'s ${shed() ? "woodshed" : "stack"}`})`,
        can: () => (c.store || 0) + (pl.carryN || 0) >= DOOR_LOGS && v().doorWanted(),
        onHoldTick: (dt, t) => { if (Math.floor(t * 1.6) !== Math.floor((t - dt) * 1.6)) FOLEY.play("saw", { vol: 0.45, rate: [0.9, 1.1] }); },
        use: () => { const own = Math.min(DOOR_LOGS, pl.carryN || 0); pl.carryN -= own; c.store -= DOOR_LOGS - own; this.S.doors = (this.S.doors || 0) + 1; this.showStore(); this.persist(); SFX().build(); UI.hint("A door, hewn. Hang it on the cabin — F at the site.", 4); } }),
      w.addInteract({ get x() { return v().stackAt.x; }, y: y + 0.8, get z() { return v().stackAt.z; }, reach: 2.6,
        label: () => pl.carryN > 0 ? `${shed() ? `Put the logs in ${c.name}'s woodshed` : `Stack the logs at ${c.name}`} (${pl.carryN})` : `Take logs from ${c.name}'s ${shed() ? "woodshed" : "stack"} (${c.store || 0})`,
        can: () => pl.carryN > 0 ? (c.store || 0) < v().storeCap : (c.store || 0) > 0,
        use: () => {
          if (pl.carryN > 0) { const n = Math.min(pl.carryN, v().storeCap - (c.store || 0)); c.store = (c.store || 0) + n; pl.carryN -= n; }
          else { const n = Math.min(CARRY_MAX, c.store || 0); c.store -= n; pl.carryN += n; }
          UI.carry(pl.carryN ? `Carrying ${pl.carryN} log${pl.carryN > 1 ? "s" : ""}` : null);
          this.showStore(); this.persist(); FOLEY.fall("logsDrop", null, 0.4);
        } }),
    ];
    this.yards.set(c.name, { pile, its, m });
  }
  // ---- the settlements: the first, and any founded out in the forest, each with its own people and its own stores ----
  // (the treasury, the research and the laws are the nation's, shared; logs, food, stone and the like are each
  // settlement's own, and so are the people who live there — they work and eat where they live)
  // free beds where: in the first settlement (your house's spare beds counted), or in one out in the forest (its cabins)
  bedsIn(c) { const v = this.viewFor(c); return c ? v.beds - 2 : v.beds; }
  inColony(x, z) { return (this.S.colonies || []).find(c => Math.hypot(x - c.x, z - c.z) <= c.r + 6) || null; }
  colonyOf(p) { return p && p.home ? (this.S.colonies || []).find(c => c.name === p.home) || null : null; }
  // the town as it looks from one settlement: its people, its buildings, its stores (the rest is the nation's)
  viewFor(c) {
    const key = c ? c.name : "";
    this._views ??= new Map();
    if (this._views.has(key)) return this._views.get(key);
    const town = this, S = this.S;
    const here = b => c ? Math.hypot(b.x - c.x, b.z - c.z) <= c.r + 6 : !(S.colonies || []).some(k => Math.hypot(b.x - k.x, b.z - k.z) <= k.r + 6);
    const vS = new Proxy(S, {
      get(t, k) {
        if (c && COLONY_KEYS.has(k)) { if (k === "feast") return (c.feast ??= []); return c[k] ?? 0; }
        if (k === "buildings") return t.buildings.filter(here);
        if (k === "people") return t.people.filter(p => c ? p.home === c.name : !p.home);
        return t[k];
      },
      set(t, k, v) { if (c && COLONY_KEYS.has(k)) c[k] = v; else t[k] = v; return true; },
    });
    const v = Object.create(town);
    Object.defineProperty(v, "S", { value: vS });
    // (what changes the whole town, or saves it, is done by the town itself, never through a view)
    for (const m of ["persist", "showStore", "killSettler", "leave", "addPerson", "showGraves", "setMark", "emit", "show", "site"]) v[m] = (...a) => town[m](...a);
    v.colony = c;
    if (c) {
      // (out there nobody sleeps in your house, and the fire they sit by is their own)
      Object.defineProperty(v, "ownBeds", { get: () => 0 });
      v.homeOf = a => { const h = town.homeOf.call(v, a); if (h.inside) return h; const k = Math.max(0, vS.people.indexOf(a.settler)); return { door: [c.x + Math.cos(k * 1.3) * 2.4, c.z + Math.sin(k * 1.3) * 2.4], inside: false }; };
    }
    this._views.set(key, v);
    return v;
  }
  // how many eat from the stores each day (everyone but you: you eat from your own pack), Horse Feed making it go further
  // (the first settlement's people only: each settlement out in the forest feeds its own)
  mouths() { return (this.colony ? this.S.people.length : this.S.people.filter(p => !p.home).length + 1) * (this.knows("horsefeed") ? 0.8 : 1); }
  // how many days the food in the stores would last
  foodDays() { const S = this.S; return ((S.rye || 0) / RATION.rye + (S.bread || 0) / RATION.bread + (S.meat || 0) / RATION.meat + (S.feast ? S.feast.length : 0)) / Math.max(0.8, this.mouths()); }
  // ---- carting between the settlements: whichever is short of food or logs, from whichever has plenty ----
  // (asked of the whole town: the settlements in want, worst first, each matched with the one best able to spare)
  supplyPlan(busy = new Set()) {
    const all = [null, ...(this.S.colonies || [])];
    if (all.length < 2) return null;
    const winter = this.winter, low = winter ? 20 : 8, need = [], have = [];
    for (const c of all) {
      const v = this.viewFor(c), fd = v.foodDays(), lg = c ? c.store || 0 : this.S.store;
      if (!c || v.S.people.length) {
        if (fd < 4) need.push({ c, kind: "food", urgency: (4 - fd) * 2 });
        if (lg < low) need.push({ c, kind: "logs", urgency: (low - lg) / low * (winter ? 5 : 1.5) });
      }
      have.push({ c, v, fd, lg });
    }
    need.sort((p, q) => q.urgency - p.urgency);
    for (const n of need) {
      if (busy.has(`${n.c ? n.c.name : ""}:${n.kind}`)) continue;
      const src = have.filter(h => h.c !== n.c && (n.kind === "food" ? h.fd > 7 : h.lg > 25)).sort((p, q) => n.kind === "food" ? q.fd - p.fd : q.lg - p.lg)[0];
      if (src) return { from: src.c, to: n.c, kind: n.kind, key: `${n.c ? n.c.name : ""}:${n.kind}` };
    }
    return null;
  }
  // the way by road from one settlement's stores to another's (the first settlement's at the road ends; one out in the forest at the other)
  roadRoute(from, to) {
    const pts = [], at = c => this.viewFor(c).stackAt;
    if (from) pts.push(...from.road.slice().reverse());
    if (to) pts.push(...to.road);
    const end = at(to); pts.push([end.x + 1.2, end.z + 0.8]);
    return pts;
  }
  // a handcart, drawn behind whoever pulls it: a box on two wheels, the load heaped in it
  makeCart(kind) {
    const g = new THREE.Group(), wood = mat(0x7a5a3a, { surface: "wood" }), dark = mat(0x4a3622, { surface: "wood" });
    const bed = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 1.1), wood); bed.position.set(0, 0.5, 0); g.add(bed);
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 1.1), wood); side.position.set(sx * 0.45, 0.66, 0); g.add(side);
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 12), dark); wh.rotation.z = Math.PI / 2; wh.position.set(sx * 0.52, 0.34, -0.05); g.add(wh);
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 1.0), dark); sh.position.set(sx * 0.3, 0.62, 0.95); sh.rotation.x = 0.28; g.add(sh);
    }
    for (const sz of [-1, 1]) { const end = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 0.05), wood); end.position.set(0, 0.66, sz * 0.55); g.add(end); }
    if (kind === "logs") {
      const L = []; for (let i = 0; i < 7; i++) L.push({ x: -0.3 + (i % 4) * 0.2 + (i > 3 ? 0.1 : 0), y: 0.66 + (i > 3 ? 0.17 : 0), z: 0, len: 1.25, r: 0.09, dir: "z" });
      g.add(makeLogs(L, 11));
    } else {
      for (let i = 0; i < 5; i++) { const s = makeSack(); s.scale.setScalar(1.5); s.position.set(-0.22 + (i % 3) * 0.22, 0.54 + (i > 2 ? 0.2 : 0), -0.25 + Math.floor(i / 3) * 0.4 + (i > 2 ? 0.1 : 0)); s.rotation.y = i * 1.3; g.add(s); }
    }
    g.position.set(0, 0, -1.25);
    return g;
  }
  // a field staked out and not yet dug, that nobody else is digging
  // whose work the new fields are: a farmer, or failing that a hauler, or anyone grown (not someone who keeps a shop)
  digger() {
    const grown = this.S.people.filter(p => !p.child && !p.sick && !p.follow && p.jailedDay == null);
    return grown.find(p => p.job === "farmer") || grown.find(p => p.job === "hauler") || grown.find(p => p.job === "idle") || grown[0] || null;
  }
  newField(a) { return this.S.buildings.find(b => b.type === "field" && !b.done && (b.dug || 0) < 3 && (!b._farm || b._farm === a || b._farm.gone || !b._farm.root.parent)); }
  // the settlement on the map: each building its own turned footprint (red, as the map draws buildings; a site only
  // staked out, dashed), fields as ploughland, paths as tracks
  drawOnMap(c, X, Z, S, TOWN, INK) {
    const rect = (b, w, d) => {
      const co = Math.cos(b.ry), si = Math.sin(b.ry);
      c.beginPath();
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz], i) => { const lx = sx * w / 2, lz = sz * d / 2, x = X(b.x + lx * co + lz * si), z = Z(b.z - lx * si + lz * co); i ? c.lineTo(x, z) : c.moveTo(x, z); });
      c.closePath();
    };
    for (const b of this.S.buildings) {
      const def = BUILDINGS[b.type]; if (!def) continue;
      if (def.path) { rect(b, def.w * 0.8, def.d); c.fillStyle = "rgba(150,112,70,0.75)"; c.fill(); continue; }
      if (b.type === "field") {
        rect(b, def.w, def.d); c.fillStyle = b.sown ? ((b.growth ?? 1) >= 3 ? "rgba(200,170,80,0.8)" : "rgba(120,140,60,0.7)") : "rgba(120,90,55,0.6)"; c.fill(); c.strokeStyle = "rgba(60,45,30,0.5)"; c.lineWidth = 0.6; c.stroke();
        // (close in, its furrows: the strips it was dug in)
        if (S > 2.2) {
          const co = Math.cos(b.ry), si = Math.sin(b.ry); c.strokeStyle = "rgba(70,50,30,0.45)"; c.lineWidth = 0.6; c.beginPath();
          for (let k = -2; k <= 2; k++) { const lx = k * def.w / 6; for (const lz of [-def.d / 2 + 0.3, def.d / 2 - 0.3]) { const x = X(b.x + lx * co + lz * si), z = Z(b.z - lx * si + lz * co); lz < 0 ? c.moveTo(x, z) : c.lineTo(x, z); } }
          c.stroke();
        }
        continue;
      }
      if (def.wall) { rect(b, def.w, Math.max(def.d, 0.6)); c.fillStyle = INK; c.fill(); continue; }
      rect(b, def.w * (b.type === "woodshed" ? b.bays || 1 : 1), def.d);
      if (b.done) { c.fillStyle = TOWN; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.8; c.stroke(); }
      else { c.setLineDash([2, 2]); c.strokeStyle = TOWN; c.lineWidth = 1; c.stroke(); c.setLineDash([]); }
    }
    // on the big map, close in: what each building is, written beside it as a surveyor would
    if (S >= 3 && c.canvas.width > 400) {
      c.font = `italic ${Math.min(13, 6 + S * 1.1)}px "IM Fell English", Georgia, serif`; c.textAlign = "center"; c.textBaseline = "top";
      for (const b of this.S.buildings) {
        const def = BUILDINGS[b.type]; if (!def || def.path || def.wall || b.type === "field") continue;
        const x = X(b.x), y = Z(b.z) + def.d * S * 0.55 + 2;
        if (x < -40 || y < -20 || x > c.canvas.width + 40 || y > c.canvas.height + 20) continue;
        const name = (b.done ? "" : "site: ") + (b.type === "cabin" && (b.tier || 1) > 1 ? "house" : def.name.toLowerCase());
        c.lineWidth = 3; c.strokeStyle = "rgba(236,222,186,0.85)"; c.strokeText(name, x, y); c.fillStyle = INK; c.fillText(name, x, y);
      }
    }
  }
  // where the settlement's rye goes in and comes out: in front of the store chest nearest this place, or the stack by the cabin
  // ({x, z} to stand at; {cx, cz} to face)
  chestAt(near) {
    let best = null, bd = Infinity;
    // (the stores, a storehouse, or the town hall — settlers take their goods to whichever is nearest)
    for (const b of this.S.buildings) if (b.done && (b.type === "storehouse" || b.type === "townhall")) { const d = Math.hypot(b.x - near.x, b.z - near.z); if (d < bd) { bd = d; best = b; } }
    const s0 = this.stackAt;
    if (!best || Math.hypot(s0.x - near.x, s0.z - near.z) < bd) return { x: s0.x + 1.0, z: s0.z + 0.6, cx: s0.x, cz: s0.z };
    const o = BUILDINGS[best.type].d / 2 + 0.8;
    return { x: best.x + Math.sin(best.ry) * o, z: best.z + Math.cos(best.ry) * o, cx: best.x, cz: best.z };
  }
  setupStack() {
    const w = this.w, pl = G.player, at = () => this.stackAt;
    // the store chest: the settlement's stores, to take from and put into
    if (this.storeIt) w.removeInteract(this.storeIt);
    const store = () => { let best = null, bd = Infinity; for (const b of this.S.buildings) if (b.done && b.type === "storehouse") { const d = Math.hypot(b.x - pl.pos.x, b.z - pl.pos.z); if (d < bd) { bd = d; best = b; } } return best; };
    this.storeIt = w.addInteract({ get x() { const b = store(); return b ? b.x : 1e6; }, get z() { const b = store(); return b ? b.z : 1e6; }, get y() { const b = store(); return b ? w.heightAt(b.x, b.z) + 0.8 : 0; }, reach: 2.4,
      label: () => { const b = store(), c = b && this.inColony(b.x, b.z); return c ? `Open ${c.name}'s store chest` : "Open the settlement's store chest"; },
      can: () => !!store(), use: () => { const b = store(); G.chestView = this.viewFor(b && this.inColony(b.x, b.z)); G.chestS = G.chestView.S; G.openChest && G.openChest("stores"); } });
    // the news stand: the broadsheet, with the news of the settlement it stands in first
    if (this.newsIt) w.removeInteract(this.newsIt);
    const stand = () => { let best = null, bd = Infinity; for (const b of this.S.buildings) if (b.done && b.type === "newsstand") { const d = Math.hypot(b.x - pl.pos.x, b.z - pl.pos.z); if (d < bd) { bd = d; best = b; } } return best; };
    const front = () => { const b = stand(); if (!b) return { x: 1e6, z: 1e6 }; return { x: b.x + Math.sin(b.ry) * 0.9, z: b.z + Math.cos(b.ry) * 0.9 }; };
    this.newsIt = w.addInteract({ get x() { return front().x; }, get z() { return front().z; }, get y() { return w.heightAt(front().x, front().z) + 1.1; }, reach: 2.6,
      label: "Read the news", can: () => !!stand(),
      use: () => { const b = stand(), c = b && this.inColony(b.x, b.z); setNewsView(c ? c.name : null); G.openNews && G.openNews(); } });
    // the chopping block: make tools; the forge (once there is one): smelt ore, and cast bronze
    // (at the side of whichever forge is nearest you, out of the way of its door)
    const forge = () => { let best = null, bd = Infinity; for (const b of this.S.buildings) if (b.done && b.type === "forge") { const d = Math.hypot(b.x - pl.pos.x, b.z - pl.pos.z); if (d < bd) { bd = d; best = b; } } return best; };
    const side = () => { const b = forge(); if (!b) return { x: 1e6, z: 1e6 }; const def = BUILDINGS.forge, o = def.w / 2 + 0.9; return { x: b.x + Math.cos(b.ry) * o, z: b.z - Math.sin(b.ry) * o }; };
    if (this.craftIt) w.removeInteract(this.craftIt);
    this.craftIt = w.addInteract({ x: BLOCK.x, y: w.cy + 0.8, z: BLOCK.z, reach: 2.0, label: "Make tools", use: () => { G.craftS = null; G.openCraft && G.openCraft(); } });
    if (this.smeltIt) w.removeInteract(this.smeltIt);
    const METAL = { copperore: "copper", tinore: "tin", ironore: "iron" };
    const ore = () => G.pack.find(i => METAL[i.icon]);
    this.smeltIt = w.addInteract({ get x() { return side().x; }, get z() { return side().z; }, get y() { return w.heightAt(side().x, side().z) + 1; }, reach: 2.8, hold: 3, anim: "hammer",
      label: () => { const o = ore(); return o ? `Smelt the ${METAL[o.icon]} ore at the forge (${o.n})` : "Smelt ore"; },
      can: () => !!ore() && !!forge(),
      onHoldTick: (dt, t) => { if (Math.floor(t * 2) !== Math.floor((t - dt) * 2)) FOLEY.strike("anvil", null, 0.55); },
      use: () => {
        const o = ore(); if (!o) return;
        const to = METAL[o.icon], have = G.pack.find(i => i.icon === to);
        if (have) have.n = (have.n || 1) + o.n; else G.pack.push({ icon: to, name: ITEM[to].name, note: ITEM[to].note, n: o.n });
        G.pack.splice(G.pack.indexOf(o), 1);
        UI.hint(`${o.n} ${ITEM[to].name.toLowerCase()}, smelted.`, 3); FOLEY.strike("quench", null, 0.6);
      } });
    // bronze, as the first Forester makes it: copper and tin melted together in the smith's crucible, one of each for two
    if (this.alloyIt) w.removeInteract(this.alloyIt);
    const packN = k => (G.pack.find(i => i.icon === k) || {}).n || 0;
    this.alloyIt = w.addInteract({ get x() { return side().x; }, get z() { return side().z; }, get y() { return w.heightAt(side().x, side().z) + 1.1; }, reach: 2.8, hold: 3, anim: "hammer",
      label: () => `Cast bronze at the forge: copper and tin (${Math.min(packN("copper"), packN("tin"))})`,
      can: () => !!forge() && !ore() && packN("copper") > 0 && packN("tin") > 0,
      onHoldTick: (dt, t) => { if (Math.floor(t * 2) !== Math.floor((t - dt) * 2)) FOLEY.strike("anvil", null, 0.55); },
      use: () => {
        const n = Math.min(packN("copper"), packN("tin"));
        for (const k of ["copper", "tin"]) { const it = G.pack.find(i => i.icon === k); it.n -= n; if (it.n <= 0) G.pack.splice(G.pack.indexOf(it), 1); }
        const have = G.pack.find(i => i.icon === "bronze");
        if (have) have.n = (have.n || 1) + n * 2; else G.pack.push({ icon: "bronze", name: ITEM.bronze.name, note: ITEM.bronze.note, n: n * 2 });
        UI.hint(`${n * 2} bronze, cast.`, 3); FOLEY.strike("quench", null, 0.6);
      } });
    // the fire: meat roasted over it (raw, it brings the plague)
    if (this.cookIt) w.removeInteract(this.cookIt);
    this.cookIt = w.addInteract({ x: FIRE.x, y: w.cy + 0.4, z: FIRE.z, reach: 2.6, hold: 3, anim: "craft",
      label: () => `Roast your ${G.pack.some(i => i.icon === "fish") && !G.pack.some(i => isRawMeat(i.icon) && i.icon !== "fish") ? "fish" : G.pack.some(i => i.icon === "fish") ? "meat and fish" : "meat"} over the fire (${G.pack.filter(i => isRawMeat(i.icon)).reduce((s, i) => s + (i.n || 1), 0)})${(this.S.homeTier || 1) >= 2 ? " — or cook it properly in the kitchen" : ""}`,
      can: () => G.pack.some(i => isRawMeat(i.icon)),
      onHoldTick: (dt, t) => { if (Math.floor(t * 0.8) !== Math.floor((t - dt) * 0.8)) FOLEY.sizzle(null, 0.4); },
      use: () => {
        const m = G.pack.find(i => isRawMeat(i.icon)); if (!m) return;
        const have = G.pack.find(i => i.icon === "cookedmeat");
        if (have) have.n = (have.n || 1) + (m.n || 1); else G.pack.push({ icon: "cookedmeat", name: "Roast meat", note: "Cooked over the fire. Safe to eat — and better for it.", n: m.n || 1 });
        G.pack.splice(G.pack.indexOf(m), 1);
        UI.hint("Roasted. It smells like a feast day.", 3); FOLEY.sizzle(null, 0.5);
      } });
    // the kitchen in your house (once it is a house): dishes, judged
    // (only once your cabin has been rebuilt as a house: until then there is only the fire)
    G.openKitchen = () => ((this.S.homeTier || 1) >= 2 ? openKitchen(this) : UI.hint("There's no kitchen yet — rebuild your cabin as a house first (B, inside).", 4)); G.cooking = cooking;
    // the hospital: the plague cured, if you go to it
    if (this.cureIt) w.removeInteract(this.cureIt);
    const hosp = () => { let best = null, bd = Infinity; for (const b of this.S.buildings) if (b.done && b.type === "hospital") { const d = Math.hypot(b.x - pl.pos.x, b.z - pl.pos.z); if (d < bd) { bd = d; best = b; } } return best; };
    const hdoor = () => { const b = hosp(); if (!b) return { x: 1e6, z: 1e6 }; const o = BUILDINGS.hospital.d / 2 + 1; return { x: b.x + Math.sin(b.ry) * o, z: b.z + Math.cos(b.ry) * o }; };
    this.cureIt = w.addInteract({ get x() { return hdoor().x; }, get z() { return hdoor().z; }, get y() { return w.heightAt(hdoor().x, hdoor().z) + 1.2; }, reach: 3, hold: 2,
      label: "Be tended for the plague", can: () => !!hosp() && G.body && G.body.plague > 0,
      use: () => { G.body.plague = 0; G.body.dirty = true; UI.hint("They bled you, and fed you broth, and sat by you through the night. The fever's gone.", 5); } });
    // the sawhorse by the block: a door for each new cabin, hewn from logs off the stack
    if (this.sawIt) w.removeInteract(this.sawIt);
    this.sawIt = w.addInteract({ x: BLOCK.x + 1.3, y: w.cy + 0.9, z: BLOCK.z, reach: 2.4, anim: "saw",
      get hold() { return 4 * buildMul(G.body); },
      // (the logs in your arms first, then the stack's)
      label: () => `Hew a door (${DOOR_LOGS} logs${pl.carryN > 0 ? ` — ${Math.min(DOOR_LOGS, pl.carryN)} of them the ones you're carrying` : ` from the ${this.has("woodshed") ? "woodshed" : "stack"}`})`,
      can: () => this.doorWanted() && this.S.store + (pl.carryN || 0) >= DOOR_LOGS,
      onHoldTick: (dt, t) => { if (Math.floor(t * 1.6) !== Math.floor((t - dt) * 1.6)) FOLEY.play("saw", { vol: 0.45, rate: [0.9, 1.1] }); },
      use: () => {
        const own = Math.min(DOOR_LOGS, pl.carryN || 0); pl.carryN -= own; this.S.store -= DOOR_LOGS - own;
        this.S.doors = (this.S.doors || 0) + 1; this.showStore(); this.persist(); SFX().build(); UI.hint("A door, hewn. Hang it on the cabin — F at the site.", 4);
      } });
    this.stackIt = w.addInteract({ get x() { return at().x; }, y: w.cy + 0.8, get z() { return at().z; }, reach: 2.6,
      label: () => { const shed = this.S.buildings.some(b => this.ownShed(b)); return pl.carryN > 0 ? `${shed ? "Put the logs in the woodshed" : "Stack the logs"} (${pl.carryN})` : `Take logs from the ${shed ? "woodshed" : "stack"} (${this.S.store})`; },
      can: () => pl.carryN > 0 ? this.S.store < this.storeCap : this.S.store > 0,
      use: () => {
        if (pl.carryN > 0) { const n = Math.min(pl.carryN, this.storeCap - this.S.store); this.S.store += n; pl.carryN -= n; }
        else { const n = Math.min(CARRY_MAX, this.S.store); this.S.store -= n; pl.carryN += n; }
        UI.carry(pl.carryN ? `Carrying ${pl.carryN} log${pl.carryN > 1 ? "s" : ""}` : null);
        this.showStore(); this.persist(); FOLEY.fall("logsDrop", null, 0.4);
      } });
  }

  // ---- felling: swing at a standing tree, it falls, it leaves logs ----
  setupForestry() {
    const w = this.w, pl = G.player;
    G.onSwing = () => {
      // (a blow on a man wears the blade in your hands: your own sword, or the axe)
      const hitMan = () => { G.impact(); if (pl.blade === "sword" && G.body && G.body.tools.sword > 0) G.wear("sword"); else if ((pl.blade || "axe") === "axe") G.wear("axe"); };
      if (this.raids && this.raids.swing(pl)) return hitMan();
      if (revoltSwing(this, pl)) return hitMan();
      if (w.cave && w.cave.swing(pl)) return hitMan();
      if (w.camps && w.camps.swing(pl)) return hitMan();
      if (!(pl.blade && pl.blade !== "axe")) w.adoptNear && w.adoptNear(pl);
      if (pl.blade && pl.blade !== "axe" && ARMS[pl.blade]) { if (!this._bladeTip) { this._bladeTip = true; UI.hint(`A ${ARMS[pl.blade].name.toLowerCase()} won't fell a tree. Take the axe for that.`, 3); } return; }
      const f = pl.forward();
      let best = null, bd = 2.4;
      for (const t of w.fellable) {
        if (t.state !== "up" && t.state !== "shake") continue;
        if (t.claimed) continue;
        const dx = t.x - pl.pos.x, dz = t.z - pl.pos.z, d = Math.hypot(dx, dz);
        if (d < bd && (dx * f.x + dz * f.z) / d > 0.45) { bd = d; best = t; }
      }
      if (!best) return;
      SFX().chop(); G.impact && G.impact(); G.wear && G.wear("axe");
      G.woodChips && G.woodChips(best, 1);
      // (Tree Cutting and Axing: a stroke that bites deeper, now and then — a fifth, then a third, quicker)
      best.hp = (best.hp ?? 4) - 1 - (Math.random() < 1 / this.chopMul - 1 + axeBonus(G.body) + skillK(G.body, "strength") * 0.6 ? 1 : 0);
      G.practise && G.practise("strength", 0.6);
      if (best.hp > 0) { best.state = "shake"; best.shake = 0.25; return; }
      G.woodChips && G.woodChips(best, 2.2);
      G.achCount && G.achCount("trees");
      this.fell(best, best.x - pl.pos.x, best.z - pl.pos.z, true);
    };
  }
  // the nearest tree of the forest past the settlement's edge, taken up for felling (as one you fell yourself: it grows
  // back in time, out of sight — so a settlement that has cleared all its own ground still has wood)
  wildTree(from) {
    const w = this.w; if (!w.forest || !w.adopt || !from) return null;
    let best = null, bd = 70;
    for (const s of w.forest) {
      if (s.gone) continue;
      const d = Math.hypot(s.x - from.x, s.z - from.z);
      if (d >= bd || this.onGround(s.x, s.z, 0) || (w.anyRoadDist && w.anyRoadDist(s.x, s.z).d < 4)) continue;
      bd = d; best = s;
    }
    if (!best) return null;
    const t = w.adopt(best); t.wild = true;
    return t;
  }
  // struck by lightning in a storm: a tree near you (but not on top of you) splits with the crack, burns a while at the
  // crown as it goes over, and leaves its logs where it falls
  lightning() {
    const p = G.player && G.player.pos; if (!p) return false;
    const trees = this.w.fellable.filter(t => t.state === "up" && !t.claimed && Math.hypot(t.x - p.x, t.z - p.z) > 14 && Math.hypot(t.x - p.x, t.z - p.z) < 70);
    if (!trees.length) return false;
    const t = trees[Math.floor(Math.random() * trees.length)];
    G.flash = 1.4; AUDIO.thunder && AUDIO.thunder(0);
    // (flames at the crown, riding the tree down, and dying away)
    const fl = makeFlame(2.2, new THREE.PointLight(0xff8a3a, 6, 16, 1.6)); fl.position.set(0, (t.h || 9) * 0.8, 0); t.g.add(fl); this.w.flames && this.w.flames.push(fl);
    setTimeout(() => { t.g.remove(fl); const i = this.w.flames ? this.w.flames.indexOf(fl) : -1; if (i >= 0) this.w.flames.splice(i, 1); }, 9000);
    const a = Math.random() * Math.PI * 2;
    this.fell(t, Math.sin(a), Math.cos(a), true);
    G.tell && G.tell("work", null, "Lightning took a tree in the woods — it's down, and there are logs to be had where it fell.", 5);
    return true;
  }
  fell(t, dx, dz, dropLogs) {
    if (this.onFell) this.onFell(t, dx, dz);         // (told to the others in a co-op colony, to see it come down)
    const l = Math.hypot(dx, dz) || 1;
    t.state = "falling"; t.fall = 0; t.col.disabled = true;
    t.dir = { x: dx / l, z: dz / l };
    t.axis = new THREE.Vector3(dz / l, 0, -dx / l);
    // (heard across the clearing, but not from the far side of the forest)
    const heard = () => !G.player || Math.hypot(t.x - G.player.pos.x, t.z - G.player.pos.z) < 45;
    if (heard()) FOLEY.fellStart({ x: t.x, z: t.z });
    if (G.startleBirds) G.startleBirds(t.x, t.z);
    t.onDown = () => {
      if (heard()) { const r = (t.h || 9) * 0.5; FOLEY.crash(1, { x: t.x + t.dir.x * r, z: t.z + t.dir.z * r }); }
      const i = this.w.fellable.indexOf(t);
      if (!t.wild && !this.S.felled.some(f => f.i === i)) this.S.felled.push({ i, day: this.day, x: Math.round(t.x * 10) / 10, z: Math.round(t.z * 10) / 10 });
      if (dropLogs) this.dropLogs(t.x + t.dir.x * 1.6, t.z + t.dir.z * 1.6, Math.atan2(t.dir.x, t.dir.z), this.logsPerTree, false, t.kind || (t.src && t.src.kind));
      this.persist();
      setTimeout(() => this.fellNow(t), 1500);
    };
  }
  fellNow(t, instant) {
    t.g.visible = false; t.state = "gone"; t.col.disabled = true;
    const rec = () => this.S.felled.find(f => f.i === this.w.fellable.indexOf(t));
    if (t.dug || (rec() || {}).dug) { t.dug = true; return; }
    // (no stump left behind: the ground is clear where it stood, until a tree comes up there again)
  }
  // a stump grows back into a young tree, then a tree
  // is there anything of ours where a tree would come up? (buildings, paths, fields, walls, shops, the roads out)
  builtNear(x, z) {
    for (const b of this.S.buildings) {
      const d = BUILDINGS[b.type], r = d.path ? 2.6 : d.wall ? 1.6 : Math.hypot(d.w, d.d) / 2 + 2;
      if (Math.hypot(b.x - x, b.z - z) < r) return true;
    }
    for (const c of this.S.companies || []) if (Math.hypot(c.x - x, c.z - z) < 5) return true;
    for (const c of this.S.colonies || []) { if (Math.hypot(c.x - x, c.z - z) < c.r + 2) return true; if (c.road.some((p, i) => i < c.road.length - 1 && segDist(x, z, p, c.road[i + 1]) < 3.5)) return true; }
    if (!this.stackClear(x, z, 3) || Math.hypot(FIRE.x - x, FIRE.z - z) < 4 || Math.hypot(CABIN.x - x, CABIN.z - z) < 6) return true;
    return false;
  }
  // a stump on the settlement's own ground that nobody is at yet (out in the forest they're left to grow again)
  stumpToDig() {
    for (const t of this.stumps.keys()) if (!t.claimed && (t.noReach || 0) < 2 && this.onGround(t.x, t.z, 0)) return t;
    return null;
  }
  // stumps under something newly laid out are grubbed up with it, and nothing grows there again
  clearStumps(b) {
    const d = BUILDINGS[b.type], r = d.path ? 2.4 : Math.hypot(d.w, d.d) / 2 + 0.5;
    for (const [t, m] of [...this.stumps]) {
      if (Math.hypot(t.x - b.x, t.z - b.z) > r) continue;
      this.w.root.remove(m); this.stumps.delete(t); if (m.userData.it) this.w.removeInteract(m.userData.it);
      t.dug = true; const f = this.S.felled.find(q => q.i === this.w.fellable.indexOf(t)); if (f) f.dug = true;
    }
  }
  // the stump goes when a tree comes up on it again (ours, and any left from the chapters before)
  dropStump(t) {
    const m = this.stumps.get(t); if (m) { this.w.root.remove(m); this.stumps.delete(t); if (m.userData.it) this.w.removeInteract(m.userData.it); }
    if (t.stump) { this.w.root.remove(t.stump); t.stump = null; }
    // (and it's no longer down: not felled again when the game is loaded)
    const i = this.w.fellable.indexOf(t); if (i >= 0 && this.S.felled.some(f => f.i === i && !f.dug)) { this.S.felled = this.S.felled.filter(f => f.i !== i); this.persist(); }
  }
  regrow(t) {
    if (t.dug) return;
    // (nothing comes up through a path, or against a wall)
    if (this.builtNear(t.x, t.z)) return;
    this.dropStump(t);
    G.clearNotch && G.clearNotch(t);
    t.g.visible = true; t.state = "up"; t.col.disabled = false; t.hp = 4; t.claimed = null;
    t.g.rotation.set(0, 0, 0);
    // (a new tree: its fall still to come, and swaying in the wind again)
    t.th = null; t.om = 0; t.hits = 0; t.fall = 0;
    t.g.traverse(o => { const a = o.geometry && o.geometry.attributes.aSway, sv = o.geometry && o.geometry.userData.sway; if (a && sv) { for (let k = 0; k < a.count; k++) a.setXYZ(k, sv[0], sv[1], sv[2]); a.needsUpdate = true; } });
    const i = this.w.fellable.indexOf(t);
    this.S.felled = this.S.felled.filter(f => f.i !== i);
  }
  dropLogs(x, z, a, n, restoring, kind = null) {
    const w = this.w, pl = G.player;
    // (they lie where the tree fell, however far out: carry them home, or leave them for a hauler)
    const y = w.heightAt(x, z), dx = Math.sin(a), dz = Math.cos(a);
    const g = new THREE.Group();
    // three logs, two side by side and one on top, across the line the tree fell along
    const pile = makeLogs([0, 1, 2].map(i => ({ x: (i - 1) * 0.3, y: 0.15 + (i === 1 ? 0.24 : 0), z: 0, len: 1.8, r: 0.15, dir: "z" })), Math.floor(x * 13 + z), kind);
    pile.rotation.y = a; g.add(pile);
    g.position.set(x, y, z); w.root.add(g);
    const b = { g, x, z, a, n, k: kind };
    b.it = w.addInteract({ x, y: y + 0.4, z, reach: 2.4, label: () => `Take the logs (${b.n})`,
      can: () => pl.carryN < CARRY_MAX,
      use: () => {
        const take = Math.min(b.n, CARRY_MAX - pl.carryN);
        pl.carryN += take; b.n -= take; FOLEY.fall("logsDrop", null, 0.3);
        UI.carry(`Carrying ${pl.carryN} log${pl.carryN > 1 ? "s" : ""}`);
        if (b.n <= 0) this.pickUp(b);
        this.saveLogs();
      } });
    this.bundles.push(b);
    if (!restoring) this.saveLogs();
    return b;
  }
  pickUp(b) { this.w.removeInteract(b.it); this.w.root.remove(b.g); this.bundles.splice(this.bundles.indexOf(b), 1); }
  saveLogs() { this.S.logs = this.bundles.map(b => ({ x: b.x, z: b.z, a: b.a, n: b.n, ...(b.k ? { k: b.k } : {}) })); this.persist(); }

  // ---- people ----
  addPerson(p, x, z) {
    ensurePerson(p);
    // a family name: someone new may be kin to a family already here
    if (!p.family && this.S.people.length && !this.S.people.includes(p)) { const k = kinFor(this.S, p); if (k) setTimeout(() => UI.hint(`${p.name} is kin to ${k.name} — another of the ${p.family}s.`, 5), 4000); }
    if (!this.S.people.includes(p)) this.S.people.push(p);
    if (!p.family) ensureFamilies(this.S);
    const a = new Actor(settlerLook(p, this.S), x ?? CLEARING.x + 2, z ?? CLEARING.z + 6, 0);
    a.settler = p; a.dress = this.dressOf(p); this.actors.push(a);
    if (!p.child) {
      // (while a story is gathering people, it decides what talking does; otherwise it changes their work)
      a.talkIt = this.w.addInteract({ get x() { return a.pos.x; }, get z() { return a.pos.z; }, get y() { return a.pos.y + 1.4; }, reach: 2.4, actor: a,
        can: () => !a.gone && !a.inside && (this.onTalk ? !!(this.talkLabel && this.talkLabel(p, a)) : !a.summoned),
        label: () => (this.talkLabel && this.talkLabel(p, a)) || `Talk to ${fullName(p)} (${JOBS[p.job || "hauler"].name}, of ${this.homeName(p)}) — set their work`,
        use: () => {
          if (this.onTalk && this.onTalk(p, a)) return;
          this.chooseJob(p);
        } });
    }
    // (they work where they live: out in a settlement in the forest, with its fields and sites and its own stores)
    this.work.call(this.viewFor(this.colonyOf(p)), a).catch(e => { if (e !== "stop") console.error(e); });
    this.persist();
    return a;
  }
  spawnPeople() { ensureFamilies(this.S); this.S.people.forEach((p, i) => this.addPerson(p, CLEARING.x - 6 + (i % 4) * 3, CLEARING.z + 8 + Math.floor(i / 4) * 2)); }
  stop() { this.stopped = true; for (const a of this.actors) { if (a.talkIt) this.w.removeInteract(a.talkIt); a.remove(); } this.actors = []; if (this.planning) this.planning.cancel(); G.onSwing = null; }
  // (baking only once there is a bakery)
  // (carting only once there is a second settlement to cart to)
  jobsOpen() { return JOB_ORDER.filter(j => (!JOB_AT[j] || this.has(JOB_AT[j])) && !this.jobGated(j) && (j !== "carter" || (this.S.colonies || []).length)); }
  nextJob(p) { const jobs = this.jobsOpen(); return jobs[(jobs.indexOf(p.job) + 1) % jobs.length]; }
  // choosing someone's work from a list, rather than going round them all
  // the settlement someone belongs to: one out in the forest, or the first
  homeName(p) { return (p && p.home) || this.S.name || "Forester's Clearing"; }
  chooseJob(p) {
    // (they turn to you and talk, with their hands, while you decide)
    const ta = this.actors.find(x => x.settler === p);
    if (ta && !ta.lying && !ta.inside) { ta.facePlayer(); ta.person.setPose("talk"); setTimeout(() => { if (ta.person && ta.person.pose === "talk") ta.person.setPose("idle"); ta.stopFacing && ta.stopFacing(); }, 5000); }
    if (!G.openTrade) { p.job = this.nextJob(p); this.persist(); return; }
    const count = j => this.S.people.filter(q => q.job === j).length;
    // a watchman can be asked to come with you — into the woods, into the caves — and fight at your side
    const follow = p.job === "watch" ? [{ icon: "weapon", label: p.follow ? "Go back to your watch" : "Follow me", note: p.follow ? "Back to guarding the settlement." : "Stay at my side and fight with me — anywhere, even down in the caves.", get: "", can: () => true, done: () => false,
      do: () => { p.follow = !p.follow; this.persist(); UI.bark(p.name, p.follow ? "Lead on. I'm right behind you." : "Back to the road, then.", 3); G.closeTrade && G.closeTrade(); } }] : [];
    // a hired man: no trade of yours to put him to — he follows you or keeps the watch, and is paid off when you've done with him
    if (p.merc) {
      const m = p.merc;
      G.openTrade(`${fullName(p)}, hired`, `of ${m.tribeName || "the tribes"} · ${m.wage} DM a day${m.owed ? ` · ${m.owed} day${m.owed > 1 ? "s" : ""} unpaid` : ""}`, [...follow,
        { icon: "coin", label: "Pay him off", note: "Done with him: he takes his day's wage and goes home to his tribe.", get: `${m.wage} DM`,
          do: () => { this.S.coin = Math.max(0, (this.S.coin || 0) - m.wage); UI.bark(p.name, "Fair dealing. Send to my lord if you need us again.", 3.5); window.__foley && window.__foley.strike && window.__foley.strike("coinsCount", null, 0.5); this.leave("paid off", p); G.closeTrade && G.closeTrade(); } }]);
      return;
    }
    const peace = peaceOffer(this, p);
    G.openTrade(`${fullName(p)}'s work`, `of ${this.homeName(p)} · now a ${JOBS[p.job || "hauler"].name}`, (peace ? [peace] : []).concat(follow).concat(this.jobsOpen().map(j => ({
      icon: "axe", label: JOBS[j].name[0].toUpperCase() + JOBS[j].name.slice(1), note: `${JOBS[j].ask[0].toUpperCase() + JOBS[j].ask.slice(1)}${WORKS[j] ? ` — ${this.costText(WORKS[j].need) || "nothing"} in, ${this.costText(WORKS[j].give)} out` : ""}`,
      get: `${count(j)} at it`, can: () => p.job !== j, done: () => p.job === j, doneText: " — now",
      do: () => {
        const was = p.job; p.job = j; if (j !== "watch") p.follow = false; this.persist(); UI.bark(p.name, JOBS[j].reply, 3); this.emit("job", p); G.closeTrade && G.closeTrade();
        // (into the watch's uniform, or out of it)
        if ((was === "watch") !== (j === "watch")) this.refreshWatch();
      } }))), null);
  }
  // called away from their work, to stand somewhere (the fire, for a gathering)
  summon(a, x, z) {
    a.summoned = true; a.person.held.clear(); a.person.setPose("idle");
    return a.walkTo(x, z, 1.3).then(() => { if (a.root.parent) a.faceTo(FIRE.x, FIRE.z); });
  }
  // ---- people: how quick they are at a thing, what they learn by it, where they sleep ----
  // (skill and temperament both: a master industrious hand is quick; an idle novice slow)
  pace(a, id) { const p = a.settler || {}, fm = (p.name && FAITHS[faithOf(p)].workMul) || 1; return (id ? workSkill(p, id) * temperWork(p) : temperWork(p)) * fm; }
  learn(a, id, amount = 1) {
    const p = a.settler; if (!p || !p.name || !id) return;
    // a master working nearby teaches faster
    const near = skillLvl(p, id) < MASTER_AT && this.actors.some(o => o !== a && o.settler && skillLvl(o.settler, id) >= MASTER_AT && Math.hypot(o.pos.x - a.pos.x, o.pos.z - a.pos.z) < 14);
    const lvl = gainSkill(p, id, amount, near);
    if (lvl) (lvl % 25 === 0 ? G.tell.bind(null, "people", p.home) : UI.hint.bind(UI))(`${p.name} reaches ${SKILL_NAME[id]} ${lvl}${lvl >= 100 ? " — a master of it" : ""}.`, 4);
  }
  // training out of the treasury: a level in the skill of their work, the dearer the better they are already
  train(p) {
    const id = JOB_SKILL[p.job || "hauler"], lvl = skillLvl(p, id), cost = trainCost(lvl);
    if (lvl >= 100) return `${p.name} is already a master.`;
    if ((this.S.coin || 0) < cost) return `Training ${p.name} costs ${cost} DM.`;
    this.S.coin -= cost; p.sk ??= {}; p.sk[id] = lvl + 1; p.sx && (p.sx[id] = 0);
    this.persist(); SFX().coin && SFX().coin();
    return null;
  }
  bedOf(p) { return !!this.bedFor(this.S.people.indexOf(p)); }
  mood(p) { return moodOf(this, p); }
  setMark(p, id, why) {
    if (!p || !p.name || p.child || p.mark === id) return;
    p.mark = id; this.persist();
    G.tell("people", p.home, `${p.name} — ${MARKS[id].name.toLowerCase()}: ${why}`, 5);
  }
  // dead: cut down in a raid or in the streets, starved, frozen, or taken by a fever. They are buried at the edge
  // of the clearing, and everyone mourns a few days
  killSettler(a, why = "raid") {
    if (!a) return;
    if (a && !a.settler && !a.root) a = this.actors.find(x => x.settler === a) || { settler: a };
    const p = a.settler; if (!p || a.dead) return;
    // (your brother or sister works among them, but is not one of them to bury: the story needs them)
    if (a.isSibling || !p.name) return false;
    a.dead = true;
    const i = this.S.people.indexOf(p); if (i >= 0) this.S.people.splice(i, 1);
    if (a.root) {
      if (a.talkIt) this.w.removeInteract(a.talkIt);
      a.lying = true; a.path = []; a.person.held.clear(); a.onUpdate = null; a.knocked = Infinity; a.yOff = 0.05;
      const violent = why === "raid" || why === "revolt" || why === "cave" || why === "war";
      if (violent) AUDIO.voice("fear", { at: a.pos, high: p.sex === "f" || !!p.child });
      // (a body cut down lies where it fell for a while; one that died abed is carried out quietly)
      setTimeout(() => { a.remove(); const j = this.actors.indexOf(a); if (j >= 0) this.actors.splice(j, 1); }, violent ? 30000 : 1500);
    }
    (this.S.graves ??= []).push({ name: p.name, day: this.day, why, of: why === "sick" ? p.diedOf || null : undefined });
    this.S.mournUntil = this.day + 3;
    this.showGraves(); this.persist(); this.emit("died", p, why);
    const how = {
      raid: "Cut down in the raid.", revolt: "Killed in the fighting in the streets.", cave: "Killed down in the caves, in the dark.",
      hunger: "Starved: there was nothing left in the stores.", feud: "Beaten to death in the feud between the families.", cold: "Froze in the night, with no wood for the hearth.", sick: `Taken by ${p.diedOf || "a fever"}.`, war: "Fell in the war, on the enemy's road.",
    }[why] || "";
    UI.news({ title: `${p.name} is dead`, sub: `${how} Buried at the edge of the clearing, by the ones who were left.`, img: "event_war" });
    return true;
  }
  // the graves: a row of wooden crosses at the north-west edge of the clearing, each with its name
  showGraves() {
    const w = this.w, list = this.S.graves || [];
    if (this.graveG) w.root.remove(this.graveG);
    for (const it of this.graveIts || []) w.removeInteract(it);
    this.graveIts = [];
    if (!list.length) return;
    const HOW = { raid: "cut down in a raid", revolt: "killed in the rising", cave: "killed in the caves", hunger: "starved", feud: "killed in a feud", cold: "froze in the night", sick: "taken by sickness", war: "fell in the war" };
    const g = this.graveG = new THREE.Group();
    const wood = mat(0x6a4a30, { surface: "wood" }), earth = mat(0x4a3a2a, { surface: "none" });
    list.forEach((gr, i) => {
      const x = CLEARING.x - 15 + (i % 6) * 1.6, z = CLEARING.z - 12 - Math.floor(i / 6) * 2.4, y = w.heightAt(x, z);
      const mound = new THREE.Mesh(new THREE.SphereGeometry(0.55, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), earth); mound.scale.set(0.9, 0.35, 1.8); mound.position.set(x, y, z + 0.6); g.add(mound);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 0.08), wood); post.position.set(x, y + 0.5, z); g.add(post);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.07, 0.07), wood); arm.position.set(x, y + 0.75, z); g.add(arm);
      // (look at it, and the cross says who lies there)
      const text = `Here lies ${gr.name}${gr.why && HOW[gr.why] ? ` — ${HOW[gr.why]}` : ""}, on day ${(gr.day || 0) + 1}`;
      this.graveIts.push(w.addInteract({ x, y: y + 0.8, z, reach: 2.2, label: text, use: () => UI.hint(`${text}.`, 4) }));
    });
    w.root.add(g);
  }
  // the hired men: each his wage in the morning; two mornings unpaid, and he goes home to his tribe
  payMercs() {
    const men = this.S.people.filter(p => p.merc); if (!men.length) return;
    let coin = this.S.coin || 0, paid = 0; const left = [];
    for (const p of men) {
      const w = p.merc.wage || 1;
      if (coin >= w) { coin -= w; paid += w; p.merc.owed = 0; p.merc.days = (p.merc.days || 0) + 1; }
      else if ((p.merc.owed = (p.merc.owed || 0) + 1) >= 2) left.push(p);
    }
    this.S.coin = +coin.toFixed(2); this.S.mercPaid = paid;
    if (men.some(p => p.merc.owed === 1)) UI.hint(`The treasury couldn't pay every hired man today. Unpaid tomorrow, they go home.`, 6);
    for (const p of left) { this.leave("unpaid", p); }
    if (left.length) G.report && G.report(`${left.length === 1 ? `${left[0].name}, a hired man,` : `${left.length} hired men`} went home unpaid to ${left[0].merc.tribeName || "their tribe"}.`, "big");
  }
  // the newest to come goes back down the road (hunger does this) — or, named, someone who can't bear it here
  // the first to go when there isn't enough: the sick, the sickly and the children, then anyone
  weakest() {
    const P = this.S.people; if (!P.length) return null;
    const w = q => (q.sick > 0 ? 3 : 0) + (q.temper === "sickly" ? 2 : 0) + (q.child ? 1 : 0) - (q.temper === "hardy" ? 2 : 0) + Math.random();
    return P.reduce((b, q) => (w(q) > w(b) ? q : b));
  }
  leave(why = "hunger", who = null) {
    const p = who || [...this.S.people].reverse().find(q => !q.child); if (!p) return;
    this.S.people.splice(this.S.people.indexOf(p), 1);
    const a = this.actors.find(x => x.settler === p);
    if (a) {
      a.gone = true; if (a.talkIt) this.w.removeInteract(a.talkIt);
      const r0 = this.w.road[this.w.road.length - 30];
      a.walkTo(r0.x, r0.z, 1.2).then(() => { a.remove(); const i = this.actors.indexOf(a); if (i >= 0) this.actors.splice(i, 1); });
    }
    this.persist(); this.emit("left", p, why);
  }
  // a settler given a new body where they stand (grown up, or the watch in a new uniform): the old one and its day's work
  // stopped, a new one made from their look as it is now
  rebuildActor(a) {
    const p = a.settler, x = a.pos.x, z = a.pos.z;
    a.gone = true; if (a.talkIt) this.w.removeInteract(a.talkIt);
    a.remove(); const i = this.actors.indexOf(a); if (i >= 0) this.actors.splice(i, 1);
    return this.addPerson(p, x, z);
  }
  // the watch's uniform, as the government has it (G, Taxes & trade): everyone on the watch put into it
  // (checked every few seconds: whoever is dressed wrong for their work — put on the watch, taken off it, the uniform
  // changed while they were indoors — changes as soon as they're out and not in a fight)
  dressOf(p) { return p.merc ? "merc" : p.job === "watch" && !p.child ? JSON.stringify(watchLook(p, this.S)) : "own"; }
  refreshWatch() {
    if ((this.raids && this.raids.active) || (this.S.revolt && this.S.revolt.active)) return;
    for (const a of this.actors.slice()) if (a.settler && !a.gone && !a.dead && !a.inside && !a.lying && !a.fighting && !a.summoned && (a.dress ?? "own") !== this.dressOf(a.settler)) this.rebuildActor(a);
  }
  // ---- children: born to a family that has a man and a woman and is doing well, and grown in three years ----
  growChildren() {
    const S = this.S;
    for (const p of S.people.slice()) {
      if (!p.child) continue;
      // (a child from before ageing: partway grown already)
      if (p.grownDay == null) { p.bornDay = this.day - Math.round(CHILD_DAYS * 0.55); p.grownDay = this.day + Math.round(CHILD_DAYS * 0.45); }
      const a = this.actors.find(x => x.settler === p);
      if (this.day >= p.grownDay) {
        p.child = false; p.job = "hauler"; p.sk = {}; delete p.temper; ensurePerson(p);
        UI.news && UI.news({ title: `${p.name} is grown`, sub: `${fullName(p)} is old enough to do a grown person's work now. They'll haul to begin with — F beside them to set their work.`, img: "event_peace" });
        // (a new body for the grown one, and someone to talk to about work)
        if (a) this.rebuildActor(a);
      } else if (a && a.person) {
        a.person.body.scale.setScalar(childScale(p));
        a.person.setHeadScale && a.person.setHeadScale(1.28 - 0.2 * grownFrac(p));
      }
    }
    // a birth, now and then
    const days = this.foodDays ? this.foodDays() : 9;
    if (days < 3 || this.winter && Math.random() < 0.5) return;
    const fams = {};
    for (const p of S.people) if (p.family) (fams[p.family] ??= []).push(p);
    for (const [f, ps] of Object.entries(fams)) {
      const mum = ps.find(p => !p.child && p.sex === "f" && !(p.sick > 0) && p.jailedDay == null), dad = ps.find(p => !p.child && p.sex === "m");
      if (!mum || !dad || ps.filter(p => p.child).length >= 3 || (mum.lastBorn != null && this.day - mum.lastBorn < YEAR * 1.5)) continue;
      if (this.mood && this.mood(mum).value < 45) continue;
      if (Math.random() > 0.05) continue;
      const sex = Math.random() < 0.5 ? "m" : "f", used = new Set(S.people.map(q => q.name));
      const name = BABY_NAMES[sex].find(n => !used.has(n)) || `${BABY_NAMES[sex][this.day % 12]} the younger`;
      const kid = { name, sex, seed: Math.floor(Math.random() * 1e6), child: true, job: "idle", family: f, bornDay: this.day, grownDay: this.day + CHILD_DAYS, faith: mum.faith };
      if (mum.home) kid.home = mum.home;
      mum.lastBorn = this.day;
      const ma = this.actors.find(x => x.settler === mum);
      this.addPerson(kid, ma ? ma.pos.x + 0.8 : undefined, ma ? ma.pos.z + 0.8 : undefined);
      UI.news && UI.news({ title: `A child for the ${f}s`, sub: `${mum.name} and ${dad.name} have a ${sex === "m" ? "son" : "daughter"}: ${name}. Another mouth to feed — and in three years, another pair of hands.`, img: "event_peace" });
      this.emit("born", kid);
      break;
    }
  }
  // what wants doing next, in a word to the player
  advice() {
    const S = this.S, pop = S.people.filter(q => !q.merc).length + 2, need = Math.ceil(pop / 2);
    // (a building that waits on knowledge is advised as the research, not the building)
    const build = (type, text) => { const g = this.gated(type); return g ? this.researchAdvice(g.id, `a ${BUILDINGS[type].name.toLowerCase()}`) : text; };
    const site = S.buildings.find(b => !b.done && b.type !== "field");
    const field = S.buildings.find(b => b.type === "field" && !b.sown);
    if (this.raids && this.raids.active && this.raids.siege) { const R = this.raids; return R.pending ? `The Free Company! ${R.band.filter(r => r.alive).length} at the gate, and more on the road — hold them` : R.boss && R.boss.alive ? "Captain Wolff is here, in the red coat — cut him down and it's over" : `The Free Company! ${R.band.filter(r => r.alive).length} in the settlement — hold them`; }
    if (this.raids && this.raids.active) return `Raiders! ${this.raids.band.filter(r => r.alive).length} in the settlement — drive them off with the axe or the bow before they carry off the stores`;
    if (S.caveAsked && !S.caveDone && ((G.body && G.body.tools.pick) || 0) < 2) return `Make a stone pickaxe at the chopping block before the cave — a wooden pick first (F at the block), to break the grey stone round the clearing`;
    if (S.caveAsked && !S.caveDone) return `${G.who === "sister" ? "Brother" : "Sister"} wants you to dig ore in the cave where the fork in the road runs out (marked). Sell it to Henning or Tobias${this.has("forge") ? "" : " — you can't forge it yourselves yet"}`;
    // (firewood before anything else that can wait: a cold winter empties the settlement)
    if (!this.colony && (this.winter || this.season === "autumn") && S.store < this.hearths * 2) {
      const n = this.hearths, left = this.winter ? 0 : (YEAR - 2) - (((this.day % YEAR) + YEAR) % YEAR);
      return this.winter ? `Winter: ${n} hearth${n > 1 ? "s" : ""} burn ${n} log${n > 1 ? "s" : ""} a day, and the stack is at ${S.store} — fell trees, or people will freeze`
        : `Winter in ${left} day${left === 1 ? "" : "s"} — ${n} hearth${n > 1 ? "s" : ""} will want ${n * 2} logs; the stack is at ${S.store}. Building waits till it's stacked`;
    }
    const clear = this.toClear().length;
    if (clear) return `Clear the new ground: ${clear} tree${clear > 1 ? "s" : ""} left past the old edge — everyone is felling`;
    if (S.lobes && this.roomDue() > 0) return `Room to grow — ${this.pop} of you now: open the map (J) and mark out new ground beyond the edge`;
    if (this.foodDays() < 3) return this.harvestable().length ? "Food is low — reap the ripe field" : this.winter ? "Food is low, and nothing grows in winter — buy rye from Henning's cart" : "Food is low — dig and sow another field (B)";
    if (!this.has("bakery") && S.people.length >= 4) return build("bakery", "Build a bakery (B): bread goes more than twice as far as the grain");
    if (this.has("bakery") && !S.people.some(p => p.job === "baker")) return "The bakery stands idle — talk to someone (F) and set them to baking";
    if (site) return `Bring logs to the ${BUILDINGS[site.type].name.toLowerCase()} (${site.logs} of ${BUILDINGS[site.type].cost})`;
    if (field && !this.winter) return "Finish digging the new field";
    // nobody yet but the two of you: there is no one to ask, so the first thing is somewhere for people to live
    const hands = S.people.filter(p => !p.child).length;
    if (!hands) return this.beds > pop ? "It's only the two of you — keep the rye up, and settlers will come up the road to the free beds" : "It's only the two of you — raise a cabin (B), and settlers will come up the road";
    if (!this.winter && !S.people.some(p => p.job === "farmer")) return "No one is farming — talk to someone (F) and set them to the fields";
    // the works, each standing idle without a pair of hands
    for (const [j, wk] of Object.entries(WORKS)) if (this.has(wk.at) && !S.people.some(p => p.job === j)) return `The ${BUILDINGS[wk.at].name.toLowerCase()} stands idle — set someone to work as a ${JOBS[j].name} (F by them)`;
    if (!this.has("quarry")) return build("quarry", "Open a quarry (B): stone, for chimneys and better houses");
    if (!this.has("sawmill")) return build("sawmill", "Build a sawmill (B): planks, for rebuilding in timber as Hamburg does");
    const up = S.buildings.find(b => this.canUpgrade(b) && (b.tier || 1) === 1 && b.type !== "well");
    if (up && this.afford(UPGRADES[2].mats)) return `Rebuild a ${BUILDINGS[up.type].name.toLowerCase()} in timber and plaster — F at its front`;
    if (!this.has("brickworks") && S.buildings.some(b => (b.tier || 1) >= 2)) return "Build a brickworks (B): bricks, for building as the Hanse builds";
    if (!this.has("townhall") && S.people.length >= 8) return build("townhall", "Raise a town hall (B): a charter, and a seat for the town");
    if (this.beds <= pop) return "Every bed is taken — raise a cabin (B), and someone may come up the road";
    if (!this.has("woodshed") && S.store > this.storeCap - 8) return "The stack is nearly full — build a woodshed (B)";
    if (!this.has("well")) return "Dig a well (B): the fields will yield more";
    if ((S.coin || 0) < 15 && !this.has("market")) return "Short of DM? Sell logs, bread and rye to the traders on the road — Henning comes every third day, Tobias the pedlar every fourth";
    return "A bed is free: keep the rye up, and someone will come up the road";
  }

  // each settler's day: their job, over and over
  // a settler's sound: only heard near them (the engine's sounds have no distance of their own)
  // (a settler's work, heard where it's done: the first Forester's few sounds by name, or any of the recorded work —
  //  logs set down on the pile, the seed cast, the rye reaped — placed at the settler)
  sfxAt(a, name, vol = 0.55) { const p = G.player && G.player.pos; if (p && Math.hypot(a.pos.x - p.x, a.pos.z - p.z) >= 22) return; const S = SFX(); if (S[name]) S[name](); else FOLEY.strike(name, a.pos, vol); }
  async work(a) {
    // (in the game's own time, not the clock's: paused, nobody's work gets done; hurried, it's done sooner)
    const sleep = s => new Promise(r => { const until = this.t + s; const tick = () => (this.t >= until || this.stopped ? r() : setTimeout(tick, 40)); setTimeout(tick, Math.min(40, s * 1000)); });
    const alive = () => { if (a.dead) throw "stop"; if (this.stopped || a.gone || a.summoned || !G.world || G.world !== this.w) { a.root.visible = true; a.lying = false; throw "stop"; } };
    await sleep(Math.random() * 3);
    while (true) {
      alive();
      if (this.isNight() && !(this.raids && this.raids.active) && !(this.S.revolt && this.S.revolt.active) && !a.settler.follow) { a.doing = "asleep"; await this.nightFall(a, sleep, alive); continue; }
      let job = a.settler.job || "hauler";
      // (a carter with nothing to cart lends a hand hauling for a while)
      if ((job === "carter" || job === "woodcutter") && a.helpHaul > G.time) job = "hauler";
      // raiders in the settlement: every grown settler fights — with what the smith has made, an axe, or their fists;
      // the children hide by the fire
      const raid = this.raids && this.raids.active;
      // the settlement risen against you: everyone takes a side
      if (this.S.revolt && this.S.revolt.active && await revoltShift(this, a, sleep, alive)) continue;
      // a watchman at your side: with you wherever you go, and at your enemies
      if (a.settler.follow && !raid && await this.followShift(a, sleep, alive)) continue;
      if (a.knocked) {
        if (raid && G.time < a.knocked) { a.doing = "knocked down"; await sleep(1); alive(); continue; }
        a.knocked = 0; a.lying = false; a.yOff = 0; a.hp = 50;
      }
      if (!raid && a.fighting) {
        a.fighting = false; a.duel = null; a.squareTo = null; if (a.armKind) { a.person.held.clear(); a.armKind = null; } a.hp = 50;
        // stood in the fight and came through: hardened; beaten down and left lying: bitter
        if (a.wasKnocked) { if (a.settler.mark !== "hardened") this.setMark(a.settler, "bitter", "beaten down in the raid, and hasn't forgotten it"); }
        else this.setMark(a.settler, "hardened", "stood up to the raiders, and is less afraid of the next");
        a.wasKnocked = false;
      }
      // sick: in bed — the hospital's, if there is one — until it passes
      if (a.settler.sick > 0) {
        const hos = this.S.buildings.find(b => b.done && b.type === "hospital");
        a.doing = hos ? "sick, in the hospital" : "sick in bed";
        if (hos) { await a.walkTo(hos.x + Math.sin(hos.ry) * 3.6, hos.z + Math.cos(hos.ry) * 3.6, 0.9); alive(); a.root.visible = false; a.inside = true; }
        else { const h = this.homeOf(a); await a.walkTo(h.door[0], h.door[1], 0.9); alive(); if (h.inside) { a.root.visible = false; a.inside = true; } }
        await sleep(8); alive();
        if (!(a.settler.sick > 0)) { a.root.visible = true; a.inside = false; }
        continue;
      }
      if (a.inside && !this.isNight()) { a.root.visible = true; a.inside = false; }
      // held in the jail until the next day
      if (a.settler.jailedDay != null) {
        if (a.settler.jailedDay === this.day && this.has("jail")) {
          const j = this.S.buildings.find(b => b.done && b.type === "jail");
          a.doing = "held in the jail";
          await a.walkTo(j.x + Math.sin(j.ry) * 4.2, j.z + Math.cos(j.ry) * 4.2, 1.0); alive();
          a.person.setPose("armsCrossed"); await sleep(8); alive(); a.person.setPose("idle");
          continue;
        }
        a.settler.jailedDay = null;
      }
      // (once there is Policing, the watch does the fighting and everyone else takes cover)
      // (once beaten down, they've had enough: up again, they take cover with the rest)
      if (raid && !a.settler.child && (a.settler.merc || (!a.wasKnocked && !(a.settler.name && FAITHS[faithOf(a.settler)].pacifist))) && (!this.knows("policing") || job === "watch")) {
        // one raider each: the one they've squared up to, or the nearest nobody has yet
        const mine = a.duel && a.duel.alive && a.duel.duel === a ? a.duel : null;
        const r = mine || this.raids.claim(a) || null, near = r || this.raids.nearest(a.pos);
        if (near) {
          const arm = this.armFor(a.settler);
          if (a.armKind !== arm) { a.person.held.clear(); if (arm !== "fists") a.hold(makeArm(arm)); a.armKind = arm; }
          a.fighting = true;
          if (!r) {
            // every raider has someone on him already: ready, a few steps off, to step in when one falls
            a.duel = null; a.squareTo = near;
            a.doing = "waiting to step into the fight";
            const d = Math.hypot(near.pos.x - a.pos.x, near.pos.z - a.pos.z);
            if (d > 6 || d < 3.5) await Promise.race([a.approach(near.pos, 4.5, 2.6), sleep(0.8)]);
            else await sleep(0.6);
            alive(); continue;
          }
          a.squareTo = r;
          a.doing = (arm === "fists" ? "fighting a raider with bare fists" : `fighting a raider with ${arm === "axe" ? "an" : "a"} ${ARMS[arm].name.toLowerCase()}`);
          const d = Math.hypot(r.pos.x - a.pos.x, r.pos.z - a.pos.z);
          // a musket: a shot from where they stand, if it's loaded and he's in range; then it's a club till it's loaded
          if (arm === "musket" && !(a.gunAt > G.time) && d < 16) {
            a.path = []; a.faceTo(r.pos.x, r.pos.z); a.person.setPose("point"); await sleep(0.8); alive();
            AUDIO.gunshot && AUDIO.gunshot(0.9, a.pos);
            if (G.gunSmoke) { const fd = new THREE.Vector3(Math.sin(a.yaw), 0, Math.cos(a.yaw)); G.gunSmoke(new THREE.Vector3(a.pos.x, a.pos.y + 1.45, a.pos.z).addScaledVector(fd, 1.1), fd); }
            if (r.alive && Math.random() < 0.7) r.damage(55, a);
            a.gunAt = G.time + 9; a.person.setPose("idle"); await sleep(0.6); continue;
          }
          if (d > 2.1) { await Promise.race([a.approach(r.pos, 1.4, 3.0), sleep(0.6)]); alive(); continue; }
          // thrown off by a parry: a moment to find their feet
          if (a.stagger && G.time < a.stagger) { await sleep(a.stagger - G.time); alive(); continue; }
          // he's winding up: step back out of it, or stand and take it (the steadier stand their ground)
          if (r.wind > 0 && Math.random() < 0.4) { await Promise.race([a.approach(r.pos, 2.2, 2.8), sleep(0.5)]); alive(); continue; }
          // between blows: circling him, feeling for an opening
          if (Math.random() < 0.35) { await Promise.race([a.circleAbout(r.pos, 1.5, 1.4), sleep(0.7)]); alive(); continue; }
          if (d > 1.6) { await Promise.race([a.approach(r.pos, 1.3, 2.4), sleep(0.4)]); alive(); }
          // (a stroke from the side, or now and then from above; it lands as the swing comes through)
          a.path = []; a.faceTo(r.pos.x, r.pos.z); a.person.setPose(arm !== "fists" && Math.random() < 0.3 ? "overhead" : arm === "fists" ? "punch" : "chop"); await sleep(0.6); alive(); a.person.setPose("idle");
          if (!a.knocked && r.alive && Math.hypot(r.pos.x - a.pos.x, r.pos.z - a.pos.z) < 1.9) { r.damage(this.armDmg(arm) * armSkill(a.settler, "fighting") * temperArm(a.settler), a); this.learn(a, "fighting", 0.5); AUDIO.whoosh(arm === "fists" ? 0.3 : 0.45, arm !== "fists"); if (Math.random() < 0.3) AUDIO.voice(Math.random() < 0.5 ? "war" : "grunt", { at: a.pos, high: a.settler.sex === "f" }); }
          await sleep(arm === "fists" ? 0.55 : 0.8); continue;
        }
      }
      if (raid) {
        if (a.duel) { a.duel = null; a.squareTo = null; if (a.armKind) { a.person.held.clear(); a.armKind = null; } }
        a.doing = "taking cover from the raiders";
        await a.walkTo(FIRE.x + Math.cos(a.settler.seed || 0) * 3, FIRE.z + Math.sin(a.settler.seed || 0) * 3, 2.6); alive();
        a.person.setPose("armsCrossed"); await sleep(2); alive(); a.person.setPose("idle");
        continue;
      }
      // the council: the governor and the ambassador spend the working day at the town hall, over the ledgers and
      // the letters, and not at their old work (the ambassador away now and then to the tribes)
      if (a.settler.office && !a.settler.child && !this.isNight()) {
        const hall = this.hallTier > 0 && this.S.buildings.find(b => b.done && b.type === "townhall");
        if (!hall) { delete a.settler.office; this.persist(); }
        else {
          const gov = a.settler.office === "gov", away = !gov && this.day % 5 === (a.settler.seed || 0) % 5;
          a.doing = gov ? "governing, at the town hall" : away ? "away to the tribes, as your ambassador" : "writing to the tribes, at the town hall";
          const dx = hall.x + Math.sin(hall.ry) * (BUILDINGS.townhall.d / 2 + 0.9), dz = hall.z + Math.cos(hall.ry) * (BUILDINGS.townhall.d / 2 + 0.9);
          await Promise.race([a.walkTo(dx, dz, 1.0), sleep(50)]); alive();
          a.root.visible = false; a.inside = true;
          await sleep(14); alive();
          if (!gov) this.learn(a, "diplomacy", 0.6);
          continue;
        }
      }
      const fv = this.frac;
      // the Lord's day (every fourth): in the morning the bell, and the faithful of the church's own creed go in to the
      // service, and come out again an hour or two later
      const church = !raid && !this.colony && this.day % 4 === 0 && fv > 0.1 && fv < 0.24 && a.churchDay !== this.day && this.S.buildings.find(b => b.done && b.type === "church" && b.faith && b.faith === faithOf(a.settler));
      if (church) {
        a.churchDay = this.day; a.doing = "going to church";
        if (this.bellDay !== this.day) { this.bellDay = this.day; const pl = G.player; if (pl && Math.hypot(pl.pos.x - church.x, pl.pos.z - church.z) < 80) { AUDIO.bell && AUDIO.bell(0.9, 0.7); setTimeout(() => AUDIO.bell && AUDIO.bell(0.9, 0.7), 1400); setTimeout(() => AUDIO.bell && AUDIO.bell(0.9, 0.7), 2800); } }
        const dx = church.x + Math.sin(church.ry) * (BUILDINGS.church.d / 2 + 0.8), dz = church.z + Math.cos(church.ry) * (BUILDINGS.church.d / 2 + 0.8);
        await Promise.race([a.walkTo(dx, dz, 1.1), sleep(40)]); alive();
        a.root.visible = false; a.inside = true; a.doing = "at church";
        while (this.frac < 0.3 && !(this.raids && this.raids.active)) { await sleep(2); alive(); }
        a.root.visible = true; a.inside = false;
        continue;
      }
      // first thing in the morning: water from the well, wound up in the bucket and carried home
      const well = !raid && !this.colony && !a.settler.child && fv > 0.03 && fv < 0.13 && !a.waterDay && Math.random() < 0.2 && this.S.buildings.find(b => b.done && b.type === "well");
      if (fv > 0.2) a.waterDay = false;
      if (well) {
        a.waterDay = true; a.doing = "fetching water from the well";
        const sx = well.x + Math.sin(well.ry) * 1.3, sz = well.z + Math.cos(well.ry) * 1.3;
        await Promise.race([a.walkTo(sx, sz, 1.1), sleep(30)]); alive();
        a.faceTo(well.x, well.z); a.person.setPose("stir"); await sleep(3.5); alive();
        const bucket = a.hold(bucketMesh()); a.person.setPose("hold");
        const h = this.homeOf(a);
        await Promise.race([a.walkTo(h.door[0], h.door[1], 1.0), sleep(40)]); alive();
        a.person.held.remove(bucket); a.person.setPose("idle"); await sleep(1.5);
        continue;
      }
      // the evening, before the dark: some come and sit on the logs round the fire for a while, facing it
      if (!raid && !this.colony && !a.settler.child && fv > 0.6 && fv < 0.73 && !a.sitDay && Math.random() < 0.5) {
        const seats = this.fireSeats || (this.fireSeats = [[-1, 0.3, 0.3], [-1, 0.3, 0.3, 1], [1, 0.4, -0.3], [1, 0.4, -0.3, 1]].map(([sd, oz, ry, k]) => {
          const off = (k ? 0.45 : -0.45); return { x: FIRE.x + sd * 1.9 + Math.sin(ry) * off, z: FIRE.z + oz + Math.cos(ry) * off, by: null };
        }));
        const seat = seats.find(q => !q.by);
        if (seat) {
          seat.by = a; a.sitDay = true; a.doing = "sitting by the fire";
          try {
            await Promise.race([a.walkTo(seat.x + (seat.x < FIRE.x ? -0.5 : 0.5), seat.z, 1.1), sleep(25)]); alive();
            a.place(seat.x, seat.z, Math.atan2(FIRE.x - seat.x, FIRE.z - seat.z)); a.faceTo(FIRE.x, FIRE.z);
            a.person.sitting = 1; a.person.setPose("sit");
            const until = this.t + 25 + Math.random() * 30;
            while (this.t < until && this.frac < 0.74 && !(this.raids && this.raids.active)) { await sleep(2); alive(); a.faceTo(FIRE.x, FIRE.z); }
          } finally { seat.by = null; if (a.person) { a.person.sitting = 0; a.person.setPose("idle"); } }
          continue;
        }
      }
      if (fv < 0.5) a.sitDay = false;
      // a feud: one of the other family about, and they go for them
      if (!raid && this.techGates && await feudShift(this, a, sleep, alive)) continue;
      // midday, with money in their purse: a meal at an eatery
      if (!raid && await dineShift(this, a, sleep, alive)) continue;
      if (!raid && !this.isNight() && await sideShift(this, a, sleep, alive)) continue;
      // their own business, if they have one: part of their time goes to it
      const own = !raid && !a.settler.child && this.S.companies && this.S.companies.find(c => c.owner === a.settler.name);
      if (own && await this.companyShift(a, own, sleep, alive)) continue;
      // a field staked out and not yet dug: the one whose work it is (the farmer; with none, the hauler; or anyone grown)
      // turns it over a strip at a time with the spade, and then it's ready to sow
      if (!raid && !this.winter && this.digger() === a.settler && this.newField(a)) {
        const f = this.newField(a); f._farm = a;
        a.doing = `digging the new field — strip ${(f.dug || 0) + 1} of 3`;
        const strip = (f.dug || 0) % 3, o = (strip - 1) * 2.2;
        const c = Math.cos(f.ry), sn = Math.sin(f.ry), at = lz => [f.x + o * c + lz * sn, f.z - o * sn + lz * c];
        const sp = a.hold(makeSpade()); sp.rotation.z = Math.PI;
        try {
          for (const lz of [-2.8, -1, 0.9, 2.7]) {
            const [x, z] = at(lz);
            await a.walkTo(x, z, 1.0); alive();
            const [nx, nz] = at(lz + 1); a.faceTo(nx, nz);
            a.person.setPose("dig");
            await sleep(2.2 * this.workMul * this.pace(a, "farming")); alive();
            if (Math.random() < 0.6) this.sfxAt(a, "dig");
            a.person.setPose("idle");
          }
        } finally { a.person.held.remove(sp); f._farm = null; }
        f.dug = Math.min(3, (f.dug || 0) + 1);
        // (dug: a field now, bare and waiting for the seed — the farmers sow it next)
        if (f.dug >= 3) { f.done = true; f.sown = false; this.emit("dug", f); }
        this.learn(a, "farming", 0.5); this.show(f); this.persist(); this.sfxAt(a, "dig");
        continue;
      }
      // no farmer: whoever does the fields in their place reaps and sows them too, before their own work
      if (!this.winter && this.digger() === a.settler && job !== "farmer" && !this.S.people.some(q => q.job === "farmer" && !q.child)
        && this.S.buildings.some(b => b.type === "field" && b.done && (!b.sown || (b.growth ?? 1) >= 3))) job = "farmer";
      // ground to clear: everyone who can swing an axe goes felling until it is done
      // (everyone clears ground for the settlement when it wants room — except the farmers, who have their fields)
      let loose = null, stump = null;
      const clearing = !a.settler.child && job !== "farmer" && job !== "gunsmith" && this.toClear().some(t => !t.claimed);
      const site = this.S.buildings.find(b => !b.done && b.type !== "field" && b.logs < BUILDINGS[b.type].cost);
      const matSite = !site && this.S.buildings.find(b => !b.done && b.type !== "field" && Object.entries(this.wants(b)).some(([k]) => this.have(k) > 0));
      const works = job === "smith" ? this.smithWork() : job === "smelter" ? this.smelterWork() : job === "miner" ? this.minerWork() : WORKS[job], workAt = works && this.S.buildings.find(b => b.done && b.type === works.at);
      if (clearing) {
        // (falls through to the felling below)
      }
      if (!clearing && job === "hauler" && matSite) {
        a.doing = `carrying stores to the ${BUILDINGS[matSite.type].name.toLowerCase()}`;
        // stone and planks and bricks from the stores, carried to the site
        await a.walkTo(this.stackAt.x + 1.0, this.stackAt.z + 0.6, 1.3); alive();
        a.person.setPose("hold");
        await a.walkTo(matSite.x + 1.6, matSite.z + BUILDINGS[matSite.type].d / 2 + 1.4, 1.1); alive();
        matSite.got = matSite.got || {};
        let left = 4;
        for (const [k, n] of Object.entries(this.wants(matSite))) { const m = Math.min(n, this.have(k), left); this.S[k] -= m; matSite.got[k] = (matSite.got[k] || 0) + m; left -= m; }
        a.person.setPose("idle"); this.show(matSite); this.persist(); this.sfxAt(a, "matsDrop"); this.learn(a, "building", 0.6);
        await sleep(2);
      } else if (!clearing && works && workAt && this.untended) {
        a.doing = `waiting at the ${BUILDINGS[workAt.type].name.toLowerCase()} — the keep isn't paid`;
        a.person.setPose("armsCrossed"); await sleep(6); alive(); a.person.setPose("idle");
      } else if (!clearing && works && workAt) {
        a.doing = `at the ${BUILDINGS[workAt.type].name.toLowerCase()}`;
        // a shift at the works: walk there, work, and if the stores had what it takes, put back what it makes
        const def = BUILDINGS[workAt.type];
        const wx = workAt.x + Math.sin(workAt.ry) * (def.d / 2 + 0.8), wz = workAt.z + Math.cos(workAt.ry) * (def.d / 2 + 0.8);
        await a.walkTo(wx, wz, 1.2); alive();
        a.faceTo(workAt.x, workAt.z);
        if (works.give && works.give.stone && (this.S.stone || 0) >= this.stoneCap) { a.doing = `idle — the stores are full of stone (${this.stoneCap}; a grander town hall makes room)`; a.person.setPose("armsCrossed"); await sleep(8); alive(); a.person.setPose("idle"); continue; }
        if (works.need.store && (this.S.store || 0) - works.need.store < this.woodReserve()) { a.doing = `waiting at the ${BUILDINGS[workAt.type].name.toLowerCase()} — the logs are kept for the winter fires`; a.person.setPose("armsCrossed"); await sleep(8); alive(); a.person.setPose("idle"); continue; }
        if (!this.afford(works.need)) { a.doing = `waiting at the ${BUILDINGS[workAt.type].name.toLowerCase()} for ${this.short(works.need)}`; a.person.setPose("armsCrossed"); await sleep(6); alive(); a.person.setPose("idle"); continue; }
        a.person.setPose(works.pose);
        // (Deep Shafts: quarries and mines work 30% faster, and bring up more; Blast Furnace: twice the iron)
        const deep = this.knows("deepshafts") && (works.at === "quarry" || works.at === "mine");
        const skill = JOB_SKILL[job];
        const time = works.time * this.toolFactor * (deep ? 0.7 : 1) * this.pace(a, skill);
        if (works.pose === "chop") { const axe = a.hold(makeAxe()); axe.rotation.y = Math.PI / 2; await sleep(time); a.person.held.remove(axe); }
        else await sleep(time);
        alive();
        if (this.afford(works.need)) {
          this.pay(works.need);
          for (const [k, n] of Object.entries(works.give)) { this.gainRes(k, n * (works.at === "smelter" && this.knows("blastfurnace") ? 2 : 1) + (deep ? 1 : 0)); if (k === "stone") this.S.stone = Math.min(this.S.stone, this.stoneCap); }
          this.persist(); this.sfxAt(a, "build"); this.learn(a, skill, 1);
        }
        a.person.setPose("idle");
        await sleep(1.5);
      } else if (!clearing && job === "hauler" && (loose = this.bundles.find(b => !b.claimed && Math.hypot(b.x - CLEARING.x, b.z - CLEARING.z) < this.clearR + 45))) {
        // logs lying about — by the woodshed, or where a tree was felled: carried in and stacked
        loose.claimed = a; a.doing = "carrying logs in to the woodshed";
        await a.walkTo(loose.x + 0.8, loose.z + 0.8, 1.3); alive();
        if (!this.bundles.includes(loose)) { continue; }
        const n = Math.min(loose.n, CARRY_MAX, Math.max(0, this.storeCap - this.S.store));
        if (n <= 0) { loose.claimed = null; a.doing = "waiting — the woodshed is full"; await sleep(8); continue; }
        loose.n -= n; if (loose.n <= 0) this.pickUp(loose); else loose.claimed = null; this.saveLogs();
        a.person.setPose("hold");
        await a.walkTo(this.stackAt.x + 1.0, this.stackAt.z + 0.6, 1.1); alive();
        a.person.setPose("idle");
        this.S.store = Math.min(this.storeCap, this.S.store + n); this.showStore(); this.persist(); this.sfxAt(a, "logsDrop");
        await sleep(2);
      } else if (!clearing && job === "hauler" && site && this.S.store > this.woodReserve()) {
        a.doing = `carrying logs to the ${BUILDINGS[site.type].name.toLowerCase()}`;
        await a.walkTo(this.stackAt.x + 1.0, this.stackAt.z + 0.6, 1.3); alive();
        // (never the winter's firewood: that stays on the stack)
        const n = Math.min(4, this.S.store - this.woodReserve(), BUILDINGS[site.type].cost - site.logs); if (n <= 0) continue;
        this.S.store -= n; this.showStore(); a.person.setPose("hold");
        await a.walkTo(site.x + 1.6, site.z + BUILDINGS[site.type].d / 2 + 1.4, 1.1); alive();
        // (the site pulled down while they were on the way: the logs go back on the stack)
        if (site.gone) { this.S.store = Math.min(this.storeCap, this.S.store + n); a.person.setPose("idle"); this.showStore(); this.persist(); continue; }
        site.logs = Math.min(BUILDINGS[site.type].cost, site.logs + n); a.person.setPose("idle"); this.show(site); this.persist(); this.sfxAt(a, "logsDrop"); this.learn(a, "building", 0.6);
        await sleep(2);
      } else if (!clearing && job === "hauler" && !site && (stump = this.stumpToDig())) {
        // nothing to carry: the stumps left in the settlement, grubbed out one by one
        stump.claimed = a; a.doing = "digging out an old stump";
        // (one they can't get to — penned in by trees, or over a bank — is given up, and after twice, left be)
        await Promise.race([a.walkTo(stump.x + 0.9, stump.z + 0.5, 1.2), sleep(45)]); alive();
        if (Math.hypot(a.pos.x - stump.x, a.pos.z - stump.z) > 2.6) { stump.claimed = null; stump.noReach = (stump.noReach || 0) + 1; a.path = []; continue; }
        if (!this.stumps.has(stump)) { stump.claimed = null; continue; }
        a.faceTo(stump.x, stump.z); a.person.setPose("dig");
        const sp = a.hold(makeSpade()); sp.rotation.z = Math.PI;
        for (let i = 0; i < 5; i++) { await sleep(1.1 * this.pace(a, "building")); alive(); this.sfxAt(a, "dig"); }
        a.person.held.remove(sp); a.person.setPose("idle");
        const m = this.stumps.get(stump);
        if (m) { this.w.root.remove(m); this.stumps.delete(stump); if (m.userData.it) this.w.removeInteract(m.userData.it); }
        stump.dug = true; stump.claimed = null; const f = this.S.felled.find(q => q.i === this.w.fellable.indexOf(stump)); if (f) f.dug = true;
        this.persist(); this.learn(a, "building", 0.4);
        await sleep(1.5);
      } else if (clearing || job === "woodcutter" || (job === "hauler" && site)) {
        a.doing = clearing ? "clearing ground for the settlement" : "felling trees";
        const trees = clearing ? this.toClear().filter(t => t.state === "up" && !t.claimed) : this.w.fellable.filter(t => t.state === "up" && !t.claimed);
        // (the trees on the settlement's own ground all down: out to the forest beyond its edge)
        if (!trees.length && !clearing) { const wt = this.wildTree(this.stackAt); if (wt) trees.push(wt); }
        // (no tree to be had: a hand with the hauling for a while, rather than standing about)
        if (!trees.length) { a.helpHaul = G.time + 60; await sleep(2); continue; }
        trees.sort((p, q) => Math.hypot(p.x - a.pos.x, p.z - a.pos.z) - Math.hypot(q.x - a.pos.x, q.z - a.pos.z));
        const reach = trees.filter(q => (q.noReach || 0) < 2), t = reach[Math.floor(Math.random() * Math.min(5, reach.length))];
        if (!t) { a.helpHaul = G.time + 60; await sleep(2); continue; }
        t.claimed = "settler";
        const dx = CLEARING.x - t.x, dz = CLEARING.z - t.z, l = Math.hypot(dx, dz);
        // (one they can't get to is left for now — and after twice, for good)
        await Promise.race([a.walkTo(t.x + dx / l * 1.1, t.z + dz / l * 1.1, 1.3), sleep(60)]); alive();
        if (Math.hypot(a.pos.x - t.x, a.pos.z - t.z) > 3) { t.claimed = null; t.noReach = (t.noReach || 0) + 1; a.path = []; continue; }
        a.faceTo(t.x, t.z); a.person.setPose("chop");
        const axe = a.hold(makeAxe()); axe.rotation.y = Math.PI / 2;   // (the blade sideways, into the trunk)
        for (let i = 0; i < (this.S.upgrades.axes ? 4 : 6); i++) { await sleep(0.8 * this.chopMul * this.pace(a, "woodcutting")); alive(); if (Math.hypot(a.pos.x - G.player.pos.x, a.pos.z - G.player.pos.z) < 24) this.sfxAt(a, "chop"); }
        a.person.setPose("idle"); a.person.held.remove(axe);
        this.fell(t, -dx, -dz, false); this.learn(a, "woodcutting", 1);
        await sleep(2.6); alive();
        a.person.setPose("hold");
        await Promise.race([a.walkTo(this.stackAt.x + 1.1, this.stackAt.z + 0.4, 1.2), sleep(80)]); alive();
        a.person.setPose("idle");
        this.gainRes("store", this.logsPerTree); this.S.store = Math.min(this.storeCap, this.S.store); this.showStore(); this.persist(); this.sfxAt(a, "logsDrop");
        await sleep(3 + Math.random() * 3);
      } else if (job === "carter") {
        // the carter goes where they are wanted: loads up at the stores that can spare it, and hauls it by road to the ones that can't
        const root = G.town || this, busy = (root._carting ??= new Set());
        const plan = root.supplyPlan && root.supplyPlan(busy);
        // (nothing to cart: a hand with the odd jobs about the place — kindling, the garden, a snare — and back to the cart)
        if (!plan) { if (!this.isNight() && Math.random() < 0.7 && await sideShift(this, a, sleep, alive)) continue; if (!this.isNight() && Math.random() < 0.6) { a.helpHaul = G.time + 60; continue; } a.doing = "by the cart — nothing needs carting"; a.person.setPose("armsCrossed"); await sleep(10); alive(); a.person.setPose("idle"); continue; }
        busy.add(plan.key);
        const src = root.viewFor(plan.from), dst = root.viewFor(plan.to), name = c => c ? c.name : root.S.name || "Forester's Clearing";
        let load = null, cart = null;
        try {
          a.doing = `going for ${plan.kind === "food" ? "food" : "logs"} at ${name(plan.from)}, for ${name(plan.to)}`;
          // (to the stores the goods are in: by road, if the carter lives elsewhere)
          const here = this.colony || null;
          if (here !== plan.from) await a.walk(root.roadRoute(here, plan.from), 1.25); else { const st = src.stackAt; await a.walkTo(st.x + 1.2, st.z + 0.8, 1.25); }
          alive();
          // what can be spared, and what is wanted
          const sS = src.S, dS = dst.S;
          if (plan.kind === "food") {
            let want = Math.min(12, (6 - dst.foodDays()) * Math.max(1, dst.mouths()), (src.foodDays() - 6) * Math.max(1, src.mouths()));
            if (want < 1) { busy.delete(plan.key); continue; }
            load = { rye: 0, bread: 0, meat: 0 };
            for (const k of ["rye", "bread", "meat"]) { const n = Math.min(sS[k] || 0, Math.floor(want * RATION[k])); load[k] = n; sS[k] = (sS[k] || 0) - n; want -= n / RATION[k]; }
          } else {
            const n = Math.min(20, (sS.store || 0) - 15, dst.storeCap - (dS.store || 0));
            if (n < 3) { busy.delete(plan.key); continue; }
            load = { store: n }; sS.store -= n;
          }
          root.showStore(); root.persist(); this.sfxAt(a, "pickup");
          cart = this.makeCart(plan.kind); a.root.add(cart); a.person.setPose("hold");
          a.doing = `carting ${plan.kind === "food" ? "food" : "logs"} from ${name(plan.from)} to ${name(plan.to)}`;
          await a.walk(root.roadRoute(plan.from, plan.to), 1.0); alive();
          for (const [k, n] of Object.entries(load)) dS[k] = Math.min(k === "store" ? dst.storeCap : Infinity, (dS[k] || 0) + n);
          a.root.remove(cart); cart = null; a.person.setPose("idle");
          root.showStore(); root.persist(); this.sfxAt(a, "build"); this.learn(a, "building", 1.2);
          const said = plan.kind === "food" ? Object.entries(load).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${k}`).join(", ") : `${load.store} logs`;
          if (G.report) G.report(`${fullName(a.settler)} carted ${said} from ${name(plan.from)} to ${name(plan.to)}.`, "trade", plan.to ? plan.to.name : null);
          load = null;
          await sleep(4);
        } catch (e) {
          // (stopped on the way: whatever was on the cart goes back where it came from)
          if (load) { for (const [k, n] of Object.entries(load)) src.S[k] = (src.S[k] || 0) + n; root.persist(); }
          if (cart) { a.root.remove(cart); }
          throw e;
        } finally { busy.delete(plan.key); }
        // (home again by road, if home is elsewhere)
        const home = this.colony || null;
        if (home !== plan.to) { a.doing = `on the road home to ${name(home)}`; await a.walk(root.roadRoute(plan.to, home), 1.25); alive(); }
      } else if (job === "hunter") {
        // out to the deer ride with a bow: a beast picked out, stalked to within a long bowshot, the bow drawn and the
        // arrow loosed — a real one, that flies, and hits or doesn't. Brought down, it's dressed where it fell, and the
        // meat and the hide carried home; missed, it bolts, and there's another try or two before they give it up
        const H = G.hunt; let cur = null;
        a.doing = "hunting in the deer ride";
        const bow = makeBow();
        const held = bowHold(a.person, bow); if (!held) { bow.rotation.set(0, Math.PI / 2, 0); a.hold(bow, true); }
        try {
          const ang = Math.random() * Math.PI * 2;
          await a.walkTo(HUNT.x + Math.cos(ang) * HUNT.r * 0.6, HUNT.z + Math.sin(ang) * HUNT.r * 0.6, 1.3); alive();
          const skill = skillLvl(a.settler, "hunting") / 100;
          const prey = () => H && H.animals ? H.animals.filter(q => q.alive && !q.puppet && !q.hunted && !q.fawn && Math.hypot(q.pos.x - HUNT.x, q.pos.z - HUNT.z) < HUNT.r + 40)
            .sort((p, q) => Math.hypot(p.pos.x - a.pos.x, p.pos.z - a.pos.z) - Math.hypot(q.pos.x - a.pos.x, q.pos.z - a.pos.z))[0] : null;
          let got = null; cur = null;
          for (let tries = 0; tries < 3 && !got; tries++) {
            const q = prey();
            if (!q) { a.person.setPose("armsCrossed"); a.doing = "waiting in cover for something to come"; await sleep(10 * this.pace(a, "hunting")); alive(); a.person.setPose("idle"); continue; }
            q.hunted = a; cur = q;
            // in close, slowly, downwind of it
            a.doing = `stalking a ${q.K.name}`;
            for (let k = 0; k < 12 && q.alive && Math.hypot(q.pos.x - a.pos.x, q.pos.z - a.pos.z) > 20; k++) {
              const dx = q.pos.x - a.pos.x, dz = q.pos.z - a.pos.z, d = Math.hypot(dx, dz);
              await Promise.race([a.walkTo(a.pos.x + dx / d * Math.min(6, d - 18), a.pos.z + dz / d * Math.min(6, d - 18), 0.8), sleep(4)]); alive();
            }
            if (!q.alive) { q.hunted = null; continue; }
            // the bow drawn, a breath held, and loosed
            a.faceTo(q.pos.x, q.pos.z); a.person.setPose("idle"); a.person.aimWant = true; a.doing = `drawing on a ${q.K.name}`;
            await sleep(1.4); alive();
            if (H && q.alive) {
              const from = new THREE.Vector3(a.pos.x, a.pos.y + 1.45, a.pos.z), to = q.centre(), d = from.distanceTo(to), v = arrowSpeed(0.9, false);
              to.y += 4.9 * (d / v) ** 2;                    // (aimed up a little, for the drop)
              const dir = to.sub(from).normalize(), wob = 0.07 - skill * 0.05;
              dir.x += (Math.random() - 0.5) * wob; dir.y += (Math.random() - 0.5) * wob * 0.6; dir.z += (Math.random() - 0.5) * wob; dir.normalize();
              from.addScaledVector(dir, 0.5);
              H.loose(from, dir, 0.9, false, a);
              if (G.player && Math.hypot(a.pos.x - G.player.pos.x, a.pos.z - G.player.pos.z) < 30) AUDIO.twang && AUDIO.twang(0.5);
            }
            await sleep(1.2); alive(); a.person.setPose("idle"); a.person.aimWant = false;
            if (!q.alive) got = q; else { q.hunted = null; a.doing = "after it again — it bolted"; this.learn(a, "hunting", 0.3); }
          }
          if (got) {
            // dressed where it fell, then home with the meat and the hide
            a.doing = `dressing the ${got.K.name}`;
            await a.walkTo(got.pos.x + 0.8, got.pos.z + 0.4, 1.1); alive();
            a.faceTo(got.pos.x, got.pos.z); a.person.setPose("gather"); await sleep(5); alive();
            const meat = got.K.meat || 2;
            H.takeBy(got); cur = null;
            a.person.setPose("hold"); a.doing = `carrying a ${got.K.name}'s meat home`;
            await a.walkTo(this.stackAt.x + 1.4, this.stackAt.z - 0.6, 1.2); alive(); a.person.setPose("idle");
            this.gainRes("meat", meat); this.gainRes("hide", got.kind === "boar" ? 2 : 1); this.persist(); this.sfxAt(a, "pickup"); this.learn(a, "hunting", 1);
          } else a.doing = "coming back from the hunt with nothing";
          await sleep(2);
        } finally {
          if (held) { a.person.aimHold(null); a.person.aimWant = false; } else a.person.heldL.remove(bow); a.person.setPose("idle");
          // (called away before it was dressed: what they'd brought down isn't left lying for ever — it's in the stores)
          if (cur) { if (cur.alive) cur.hunted = null; else if (H && H.animals.includes(cur)) { H.takeBy(cur); this.S.meat = (this.S.meat || 0) + (cur.K.meat || 2); this.S.hide = (this.S.hide || 0) + 1; } }
        }
      } else if (job === "doctor" && this.has("hospital")) {
        const hos = this.S.buildings.find(b => b.done && b.type === "hospital");
        const sick = this.S.people.filter(q => q.sick > 0);
        a.doing = sick.length ? `tending ${sick.map(q => q.name).join(", ")}` : "at the hospital, with nobody ill";
        await a.walkTo(hos.x + Math.sin(hos.ry) * 3.4 + 1, hos.z + Math.cos(hos.ry) * 3.4, 1.2); alive();
        a.faceTo(hos.x, hos.z); a.person.setPose(sick.length ? "stir" : "armsCrossed");
        await sleep(8 * this.pace(a, "physicking")); alive(); a.person.setPose("idle");
        if (sick.length) { this.S.tended = this.day; this.learn(a, "physicking", 1); }
        await sleep(2);
      } else if (job === "baker" && this.has("bakery") && this.S.rye >= BAKE_RYE) {
        const bk = this.S.buildings.find(b => b.done && b.type === "bakery");
        // the rye fetched from the store chest first, a sack of it on the shoulder
        const ch = this.chestAt(bk);
        a.doing = "fetching rye from the store chest";
        await a.walkTo(ch.x, ch.z, 1.2); alive();
        a.faceTo(ch.cx, ch.cz); a.person.setPose("reach"); await sleep(1.2); alive();
        if (this.S.rye < BAKE_RYE) { a.person.setPose("idle"); continue; }
        this.sfxAt(a, "pickup");
        const sack = a.hold(makeSack()); a.person.setPose("hold");
        a.doing = "carrying rye to the bakery";
        // at the oven, on the bakery's right-hand side
        const ox = bk.x + Math.cos(bk.ry) * 3.2 - Math.sin(bk.ry) * 1.6, oz = bk.z - Math.sin(bk.ry) * 3.2 - Math.cos(bk.ry) * 1.6;
        try { await a.walkTo(ox, oz, 1.2); alive(); } finally { a.person.held.remove(sack); }
        a.doing = "baking";
        a.faceTo(bk.x + Math.cos(bk.ry) * 3.6, bk.z - Math.sin(bk.ry) * 3.6); a.person.setPose("hammer");
        await sleep(9 * this.pace(a, "crafting")); alive();
        if (this.S.rye >= BAKE_RYE) { this.S.rye -= BAKE_RYE; this.gainRes("bread", BAKE_LOAVES); this.persist(); this.sfxAt(a, "pickup"); this.learn(a, "crafting", 1); }
        a.person.setPose("idle");
        await sleep(2);
      } else if (job === "gunsmith" && benchFront(this)) {
        // at his bench: filing and fitting, the vice, the little forge-pot — busy while there are orders, idle while not
        const f = benchFront(this), busy = (this.S.gunOrders || []).length > 0;
        a.doing = busy ? "making a musket" : "at his bench, waiting on an order";
        await a.walkTo(f.x, f.z, 1.2); alive();
        a.faceTo(this.S.gunsmith.x, this.S.gunsmith.z); a.person.setPose(busy ? "hammer" : "armsCrossed");
        await sleep(busy ? 7 : 5); alive();
        if (busy && Math.random() < 0.6) FOLEY.strike("anvil", a.pos, 0.45);
        a.person.setPose("idle");
      } else if (job === "farmer") {
        // the fields as they need it: a ripe one reaped first, then bare ground sown, then the growing rye weeded —
        // a strip at a time, walked down its length, stooping at each stop
        const fields = this.S.buildings.filter(b => b.type === "field" && b.done);
        const free = f => !f._farm || f._farm === a || f._farm.gone || !f._farm.root.parent;
        const ripe = !this.winter && fields.find(f => f.sown && (f.growth ?? 1) >= 3 && free(f)), bare = !this.winter && fields.find(f => !f.sown && free(f));
        const growing = fields.filter(f => f.sown && (f.growth ?? 1) < 3);
        const f = ripe || bare || (growing.length ? growing[Math.floor(Math.random() * growing.length)] : null);
        if (!f) { a.doing = this.winter ? "waiting out the winter — nothing is reaped or sown till spring" : "waiting on the rye"; await a.walkTo(FIRE.x + (Math.random() - 0.5) * 6, FIRE.z + 3 + Math.random() * 2, 1); await sleep(6); continue; }
        const task = f === ripe ? "reap" : f === bare ? "sow" : "tend";
        if (task !== "tend") f._farm = a;
        a.doing = task === "reap" ? "reaping the rye" : task === "sow" ? "sowing the field" : "weeding the rye";
        const strip = task === "tend" ? Math.floor(Math.random() * 3) : (f.progress || 0) % 3, o = (strip - 1) * 2.2;
        const c = Math.cos(f.ry), sn = Math.sin(f.ry), at = lz => [f.x + o * c + lz * sn, f.z - o * sn + lz * c];
        for (const lz of [-2.8, -1, 0.9, 2.7]) {
          const [x, z] = at(lz);
          await a.walkTo(x, z, 1.0); alive();
          const [nx, nz] = at(lz + 1); a.faceTo(nx, nz);
          a.person.setPose(task === "reap" ? "reap" : task === "sow" ? "sow" : "gather");
          await sleep(1.8 * this.workMul * this.pace(a, "farming")); alive();
          if (Math.random() < 0.5) this.sfxAt(a, task === "reap" ? "chop" : "pickup");
          a.person.setPose("idle");
        }
        this.learn(a, "farming", 0.7);
        if (task === "tend") { f.tended = this.day; }
        else if ((f.progress = (f.progress || 0) + 1) >= 3) {
          f.progress = 0; f._farm = null;
          if (task === "reap") {
            // reaped: the field bare again, and the sheaves carried in their arms to the store chest
            const got = RYE_HARVEST + (this.has("well") ? WELL_RYE : 0);
            f.growth = 0; f.sown = false; f.stooks = this.day; this.show(f); this.persist(); this.sfxAt(a, "reap");
            const ch = this.chestAt(f), sheaf = a.hold(makeSheaf());
            a.person.setPose("hold"); a.doing = "carrying the rye to the store chest";
            // (whatever stops them on the way, the rye still goes in: it's never lost on the road)
            try { await a.walkTo(ch.x, ch.z, 1.1); alive(); a.faceTo(ch.cx, ch.cz); a.person.setPose("reach"); await sleep(0.9); }
            finally { a.person.held.remove(sheaf); a.person.setPose("idle"); this.gainRes("rye", got); this.S.seed = +((this.S.seed || 0) + SEED_BACK).toFixed(2); this.persist(); }
            this.sfxAt(a, "pickup"); this.emit("reaped", f, got);
            alive();
            continue;
          }
          else { f.sown = true; f.growth = 1; f.growDays = 0; }
          this.show(f); this.persist(); this.sfxAt(a, "sow");
        } else f._farm = null;
      } else {
        // a downpour, and nothing that needs doing: indoors till it eases (those with a roof of their own)
        if ((this.w.rainK || 0) > 0.55 && !this.colony) {
          const h = this.homeOf(a);
          if (h.inside) {
            a.doing = "indoors out of the rain";
            await Promise.race([a.walkTo(h.door[0], h.door[1], 1.6), sleep(30)]); alive();
            this.door(h, true); await sleep(0.6); alive(); a.root.visible = false; a.inside = true; await sleep(0.6); this.door(h, false);
            const until = this.t + 90;
            try { while ((this.w.rainK || 0) > 0.3 && this.t < until && !this.isNight()) { await sleep(3); alive(); } }
            finally { if (!this.isNight()) { a.root.visible = true; a.inside = false; } }
            if (!this.isNight()) { this.door(h, true); setTimeout(() => this.door(h, false), 1500); }
            continue;
          }
        }
        // a child: playing — chasing the others, running about, crouched over something in the grass, or at mother's side
        if (a.settler.child && !this.isNight()) {
          const F = this.colony || FIRE, kids = this.actors.filter(o => o !== a && o.settler && o.settler.child && !o.inside && o.root.visible);
          const mum = this.actors.find(o => o.settler && !o.settler.child && o.settler.sex === "f" && o.settler.family && o.settler.family === a.settler.family && !o.inside);
          const r = Math.random();
          if (kids.length && r < 0.45) {
            // tag: after one of the others, flat out, then off again the other way
            const k = kids[Math.floor(Math.random() * kids.length)];
            a.doing = `playing tag with ${k.settler.name}`;
            await Promise.race([a.walkTo(k.pos.x + (Math.random() - 0.5) * 1.5, k.pos.z + (Math.random() - 0.5) * 1.5, 3.0), sleep(6)]); alive();
            await sleep(0.5 + Math.random());
          } else if (r < 0.65) {
            a.doing = "running about, playing";
            for (let i = 0; i < 3; i++) { const a2 = Math.random() * 6.28; await Promise.race([a.walkTo(F.x + Math.cos(a2) * (4 + Math.random() * 7), F.z + Math.sin(a2) * (4 + Math.random() * 7), 2.6 + Math.random() * 0.8), sleep(6)]); alive(); }
          } else if (r < 0.85 || !mum) {
            a.doing = "playing in the grass";
            const a2 = Math.random() * 6.28; await a.walkTo(F.x + Math.cos(a2) * (5 + Math.random() * 8), F.z + Math.sin(a2) * (5 + Math.random() * 8), 1.4); alive();
            a.person.setPose("gather"); await sleep(4 + Math.random() * 5); alive(); a.person.setPose("idle");
          } else {
            a.doing = `by ${mum.settler.name}`;
            await Promise.race([a.walkTo(mum.pos.x + 0.9, mum.pos.z + 0.6, 1.5), sleep(12)]); alive();
            a.faceTo(mum.pos.x, mum.pos.z); a.person.setPose("talk"); await sleep(3 + Math.random() * 3); alive(); a.person.setPose("idle");
          }
          continue;
        }
        // nothing to do: idle about the fire and the cabins — and if somebody else is idling there too, a word with them
        a.doing = "idle";
        const other = Math.random() < 0.6 && this.actors.find(o => o !== a && o.settler && !o.settler.child && /^idle|^talking with/.test(o.doing || "") && !o.inside && Math.hypot(o.pos.x - a.pos.x, o.pos.z - a.pos.z) < 14);
        if (other) {
          a.doing = `talking with ${other.settler.name}`;
          await Promise.race([a.approach(other.pos, 1.3, 1.1), sleep(12)]); alive();
          a.faceTo(other.pos.x, other.pos.z);
          for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) {
            a.person.setPose(Math.random() < 0.6 ? "talk" : "idle"); await sleep(2.5 + Math.random() * 2.5); alive();
            a.faceTo(other.pos.x, other.pos.z);
          }
          a.person.setPose("idle");
          continue;
        }
        { const F = this.colony || FIRE; await a.walkTo(F.x + (Math.random() - 0.5) * 8, F.z + (Math.random() - 0.5) * 8, 1.0); } alive();
        await sleep(4 + Math.random() * 6);
      }
    }
  }

  // ---- time: days pass; the forest grows back, fields ripen, people eat ----
  update(dt, dayLength = 300) {
    // (a copy of someone else's colony, in multiplayer: their game keeps the time and does the work; this only shows it)
    if (this.replica) { this.t += dt; this.dayLen = dayLength; this.chimneys(dt); this.washing(dt); this.day = Math.floor(this.t / dayLength); return; }
    this.t += dt; this.dayLen = dayLength;
    this.chimneys(dt); this.washing(dt);
    if ((this._dressT = (this._dressT || 0) + dt) > 3) { this._dressT = 0; this.refreshWatch(); }
    // how long it has been played (free play): some things wait on it
    if (G.mode === "play" && this.techGates) this.S.playSecs = (this.S.playSecs || 0) + dt;
    if (this.S.revolt && this.S.revolt.active && (this._revT = (this._revT || 0) - dt) <= 0) { this._revT = 1; checkEnd(this); }
    if (this.techGates && (this._colT = (this._colT || 0) - dt) <= 0) { this._colT = 2; colonyCheck(this); }
    if (this.techGates) feudTick(this, dt);
    gunsmithTick(this, dt);
    this.updateGates();
    // the scholars at their desk
    const r = this.S.tech.research;
    if (r) {
      r.t += dt;
      const t = TECH[r.id];
      if (r.t >= techTime(t)) {
        this.S.tech.research = null; this.S.tech.done.push(t.id);
        UI.hint(`Research complete: ${t.name} — ${t.desc}.`, 6);
        FOLEY.cmp("parchment", 0.5); this.persist(); this.emit("researched", t.id);
      }
    }
    const day = Math.floor(this.t / dayLength);
    if (day !== this.day) {
      this.day = day;
      const winter = this.winter;
      // stumps from more than two days ago come back, a few a day
      // (Replanting: saplings grow twice as fast)
      const regrowDays = this.knows("replanting") ? 1 : 2, regrowOdds = this.knows("replanting") ? 0.7 : 0.35;
      for (const f of this.S.felled.slice()) if (this.day - (f.day ?? -9) >= regrowDays && Math.random() < regrowOdds) { const t = this.w.fellable[f.i]; if (t && t.state === "gone" && !t.ring && !t.lobe) this.regrow(t); }
      // (yesterday's stooks carried in)
      for (const b of this.S.buildings) if (b.type === "field" && b.stooks != null && this.day - b.stooks >= 1) { b.stooks = null; this.show(b); }
      // fields grow a stage a day; a ripe field waits for someone to reap it — the farmers, or you
      // (nothing grows in winter)
      for (const b of this.S.buildings) if (b.type === "field" && b.sown && !winter) {
        // (Agriculture: crops ripen 30% faster)
        // (weeded yesterday: now and then a stage further)
        // (a stage every second day; Agriculture or yesterday's weeding now and then brings the next one a day early)
        if ((b.growth ?? 1) < 3) {
          b.growDays = (b.growDays || 0) + 1 + ((this.knows("agriculture") && Math.random() < 0.3) || (b.tended >= this.day - 1 && Math.random() < 0.25) ? 1 : 0);
          if (b.growDays >= 2) { b.growDays = 0; b.growth = Math.min(3, (b.growth ?? 1) + 1); this.show(b); }
        }
      }
      this.growChildren();
      // the hired men's wages, every morning, out of the treasury
      this.payMercs();
      // (the governor's day: what their eye on the trades brought in yesterday, told once)
      if (this.S.govGot) { const g = this.S.govGot; this.S.govGot = null; this.S.govYest = g; }
      // everyone eats: a day's food each — a dish you cooked, or three loaves, or two meat, or five rye, the best there is first;
      // two days with nothing, and the newest to come leaves
      // (Horse Feed: hunger fades 20% slower)
      let mouths = this.mouths();
      // first the dishes you cooked and put in the stores, the best first: whoever gets one is glad of it
      if (this.S.feast && this.S.feast.length) {
        const dishes = this.S.feast.sort((p, q) => q.stars - p.stars), eaters = this.S.people.filter(p => !p.child).sort(() => Math.random() - 0.5);
        let fed = 0;
        for (const p of eaters) { const d = dishes.shift(); if (!d) break; p.meal = { day: this.day, stars: d.stars, name: d.name, where: "from your kitchen" }; fed++; }
        mouths = Math.max(0, mouths - fed);
        if (fed) UI.hint(`${fed} of your people ate your cooking today${fed > 1 ? "" : ""} — ${dishes.length ? `${dishes.length} dish${dishes.length > 1 ? "es" : ""} left in the stores` : "the dishes are all gone"}.`, 4);
      }
      // then bread, then the meat the hunters brought in, then the rye as it is
      for (const k of ["bread", "meat"]) {
        const n = Math.min(this.S[k] || 0, Math.ceil(mouths * RATION[k] - 1e-6));
        this.S[k] = (this.S[k] || 0) - n; mouths = Math.max(0, mouths - n / RATION[k]);
      }
      const need = Math.ceil(mouths * RATION.rye - 1e-6);
      if (this.S.rye >= need) { this.S.rye -= need; this.S.hungry = 0; }
      else {
        this.S.rye = 0; this.S.hungry = (this.S.hungry || 0) + 1;
        if (this.S.hungry === 2) this.leave("hunger");
        else if (this.S.hungry > 2) this.killSettler(this.weakest(), "hunger");
        else this.emit("hungry", this.day);
      }
      // the settlements out in the forest eat from their own stores, the same way
      for (const c of this.S.colonies || []) {
        const folk = this.S.people.filter(p => p.home === c.name); if (!folk.length) continue;
        let m = folk.length * (this.knows("horsefeed") ? 0.8 : 1);
        for (const k of ["bread", "meat"]) { const n = Math.min(c[k] || 0, Math.ceil(m * RATION[k] - 1e-6)); c[k] = (c[k] || 0) - n; m = Math.max(0, m - n / RATION[k]); }
        const want = Math.ceil(m * RATION.rye - 1e-6);
        if ((c.rye || 0) >= want) { c.rye -= want; c.hungry = 0; }
        else {
          c.rye = 0; c.hungry = (c.hungry || 0) + 1;
          if (c.hungry === 1) G.tell("trouble", c.name, `${c.name} has run out of food. Carry or send food there, or someone will leave.`, 6);
          else this.leave("hunger", folk[folk.length - 1]);
        }
      }
      // the market sells what there is too much of
      if (this.has("market")) {
        const sell = [["bread", 20, 1, 2], ["planks", 16, 1, 1], ["bricks", 30, 2, 1], ["stone", 30, 3, 1], ["store", this.storeCap - 10, 3, 1]];
        let got = 0;
        // (Trading, then Marketing: market prices a Mark more, then another)
        const plus = (this.knows("trading") ? 1 : 0) + (this.knows("marketing") ? 1 : 0);
        for (const [k, keep, per, price] of sell) { const n = Math.min(10, Math.floor(Math.max(0, this.have(k) - keep) / per)); this.S[k] -= n * per; got += n * (price + (n ? plus : 0)); }
        this.S.soldToday = got;
        if (got) { this.S.coin += got; this.showStore(); this.emit("sold", got); }
      }
      // in winter every hearth burns a log a day; two cold days, and someone goes
      if (winter) {
        if (G.guide) G.guide("winter");
        const fire = this.hearths;
        if (this.S.store >= fire) { this.S.store -= fire; this.S.cold = 0; this.showStore(); }
        else {
          this.S.store = 0; this.showStore(); this.S.cold = (this.S.cold || 0) + 1;
          if (this.S.cold === 2) this.leave("cold");
          else if (this.S.cold > 2) this.killSettler(this.weakest(), "cold");
          else this.emit("cold", this.day);
        }
      }
      // autumn: a word to you about the winter's firewood, at the start of it and again on its last day, if it's short
      { const d = ((this.day % YEAR) + YEAR) % YEAR, n = this.hearths, need = n * 2;
        if ((d === YEAR - 4 || d === YEAR - 3) && (this.S.store || 0) < need && this.S.woodTold !== this.day) {
          this.S.woodTold = this.day;
          const sib = G.who === "sister" ? "Brother" : "Sister", eve = d === YEAR - 3;
          UI.bark(sib, eve ? `Winter tomorrow, and the stack's at ${this.S.store || 0}. ${n} hearth${n > 1 ? "s" : ""}, ${need} logs to see it out — everyone to the trees, or someone freezes.`
            : `Autumn. In two days it's winter: ${n} hearth${n > 1 ? "s" : ""}, a log a day each — we want ${need} logs on the stack. I'll keep the builders off it till we have them.`, 8);
          G.report && G.report(eve ? `Winter comes tomorrow, and the woodpile is short: ${this.S.store || 0} log${(this.S.store || 0) === 1 ? "" : "s"} for ${n} hearth${n > 1 ? "s" : ""}.` : `Autumn: ${need} logs wanted on the stack for the winter fires. Building waits till they're there.`, "trouble");
        } }
      // room to grow: said once for each claim earned
      const due = this.roomDue();
      if (due > 0 && this.S.growTold !== this.S.lobes.length + this.S.expand + due) {
        this.S.growTold = this.S.lobes.length + this.S.expand + due;
        const sib = G.who === "sister" ? "Brother" : "Sister";
        UI.bark(sib, `There's ${this.pop} of us now. We could push the forest back — open the map and mark out where.`, 5);
        UI.hint("Room to grow: open the map (J) and draw a line through the trees beyond the edge. The ground between it and the settlement is cleared for building.", 8);
        G.guide && G.guide("expand");
      }
      if (this.techGates) {
        // the slow road to the state church
        for (const p of dailyConversion(this)) G.tell("people", p.home, `${p.name} is received into the ${FAITHS[p.faith].house} — ${FAITHS[p.was].name} no longer.`, 6);
        this.nightCrime();
        this.europeTick();
        ambitionsTick(this);
        this.sickness();
      }
      // each person's own mood, day by day: two miserable days and they go; four good ones and they settle in for good
      if (this.techGates) for (const p of this.S.people.slice()) {
        if (p.child) continue;
        const m = this.mood(p).value;
        p.low = m < 25 ? (p.low || 0) + 1 : 0;
        p.good = m >= 75 ? (p.good || 0) + 1 : 0;
        if (p.good >= 4 && !p.mark) this.setMark(p, "contented", "warm, fed and unbothered a good while now");
        if (p.low >= 2) { UI.hint(`${p.name} can't bear it here any longer, and goes back down the road. (G, People, shows how everyone feels.)`, 7); this.leave("unhappy", p); }
        else if (p.low === 1) G.tell("trouble", p.home, `${p.name} is miserable (${m}). Another day like this and they'll leave — see G, People, for why.`, 6);
      }
      // the day's keep: a DM for every work that must be tended, out of the treasury; short, and they go untended
      if (this.techGates) {
        // (the halves are owed until they make a whole DM)
        const owe = (this.S.keepOwed || 0) + this.upkeepBill(), bill = Math.floor(owe);
        this.S.keepOwed = owe - bill;
        if (bill) {
          const paid = Math.min(bill, Math.max(0, this.S.coin || 0));
          this.S.coin = (this.S.coin || 0) - paid;
          this.S.unpaidDay = paid < bill ? this.day : null;
          if (paid < bill) G.tell("trouble", null, `The treasury is ${bill - paid} DM short of the day's keep (${bill} DM): the works stand untended until it's paid. Sell to the traders, or pull something down (V).`, 7);
          this.showStore();
        }
      }
      // wages sold to the pedlar, taxes, and the companies' trade; and whether they will stand for it any longer
      if (this.techGates) { economyDay(this); revoltCheck(this); }
      this.persist();
      this.emit("day", this.day);
    }
  }

  // a ripe field can be reaped by hand
  harvestable() { return this.winter ? [] : this.S.buildings.filter(b => b.type === "field" && b.sown && (b.growth ?? 1) >= 3); }
}
