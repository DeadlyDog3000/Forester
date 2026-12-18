// ===========================================================================
//  FORESTER: RECKONING
//  Copyright (c) 2026 Roan Fraese, trading as DeadlyDog Productions.
//  All rights reserved. See reckoning/LICENSE.
// ===========================================================================

// Boot, the front door, the pause menu, and the loop.

import { reflections } from "./water.js";
import { renderer, clamp } from "./core.js";
import { G, Player, frame, setAtmo, input, drawMap, setGraphics, dm, post } from "./engine.js";
import { INK as MAPINK, SERIF as MAPSERIF, compass as mapCompass } from "./map.js";
import { BUILDINGS as TOWN_BUILDINGS, JOBS, MAT_NAME, YEAR, UPGRADES, WORKS, SHED_BAYS, UNIFORM_DEFAULT, settlerLook } from "./town.js";
import { TECH, TECH_TREES, techCost, techTime } from "./gov.js";
import { FURNITURE } from "./furnish.js";
import { UI, $ } from "./ui.js";
import { ACTIONS, keyOf, keyName, bind as bindKey, resetKeys, listenFor, shownAs, changed as changedKey } from "./keys.js";
import { AUDIO } from "./audio.js";
import { FOOD, BODY_SKILLS, SKILL_MAX, xpFor, TIER_NAME, TOOL_RECIPES, ITEM, nextTier, PLAGUE_SECS, roomFor, packSlots, slotsUsed, toolLeft, TOOL_LIFE, packLayout, setToolItems } from "./body.js";
import { CHAPTERS, STORY_ORDER, storyRank, chapterOf, chapterNumeral, resetForMode, LOOKS, startChapter, loadSave, writeSave, clearSave, SLOTS, getSlot, setSlot, readSlot, writeSlot, clearSlot, MP_SLOT, NATION_SLOT, useSlot, applyStoryLook, storyLookOf } from "./story.js";
import { CHANGELOG } from "./changelog.js";
import { FOLEY } from "./foley.js";
import { GUIDE, GUIDE_ORDER } from "./guide.js";
import { KINDS } from "./economy.js";
import { AMBITIONS, ambitionsDone } from "./ambitions.js";
import { loadModels } from "./models.js";
import { goreOff } from "./gore.js";
import { full, gate, activate, recheck, SHOP, SALES_OPEN, buyUrl, startPurchase, watchPurchase, saleOn } from "./licence.js";
import { ARMS } from "./raid.js";
import { SKILLS, SKILL_NAME, JOB_SKILL, TEMPER, MARKS, topSkills, skillLvl, trainCost } from "./people.js";
import { FAITHS, FAITH_IDS, faithOf, census, dedication } from "./faith.js";
import { NATIONS, NATION_FAITH, NEAR, ensureEurope, drawEurope, nationAt, relWord, strengthOf, the, MAP_ASPECT, citiesOf, cityAt, cityOwner, cityFirstOwner, buildGrid, CITIES, gridOf, llOf, MG_W, useSheet, warmSheet } from "./europe.js";
import { EuropeView3D } from "./europe3d.js";
import { familyReport, feudsOf, fullName } from "./feud.js";
import { renderNews } from "./news.js";
import { initLobby, openLobby, openLookEditor, askUser, hasUser, openSoloFrontier, SCREENS as MP_SCREENS, pvpIdentity, knownServers } from "./mp/lobby.js";
import { initPvp, PVP_SCREENS, storyBattle } from "./pvp.js";
import { openStoryCampaign } from "./campaign.js";
import { HOST } from "./mp/net.js";
import { MPGame } from "./mp/mpgame.js";
import { ColonyHost, ColonyGuest } from "./mp/colony.js";
import { NationGame } from "./mp/nations.js";
import { UISFX } from "./uisfx.js";
import "./ambience.js";
import { renderAchievements } from "./achievements.js";
import { lookOpts as mpLookOpts, isF as mpIsF } from "./mp/look.js";
import { lordScreen, lordTick } from "./tribes.js";
import { fillPortrait } from "./portraits.js";
import { govBonus, RES_SKILL, RES_NAME, dipScore, ambDiscount, AMB_MAX_OFF } from "./people.js";

/* global SFX */

$("view").appendChild(renderer.domElement);

// ---- settings ----
const SET_KEY = "reckoning.settings.v1";
try { Object.assign(G.settings, JSON.parse(localStorage.getItem(SET_KEY)) || {}); } catch (e) {}
G.saveSettings = () => { try { localStorage.setItem(SET_KEY, JSON.stringify(G.settings)); } catch (e) {} };
// the very first run: a graphics preset to suit the machine — High on Apple's own chips and on a real graphics card;
// Balanced on graphics built into the processor (Intel's, and AMD's "Radeon Graphics" and Vega); Performance where
// there's no graphics card being used at all (drawn in software). The player can change it in Settings either way
let gpuName = "";
try { const gl = renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info"); gpuName = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch (e) {}
if (!G.settings.quality) {
  const soft = /llvmpipe|swiftshader|software|basic render|microsoft basic/i.test(gpuName);
  const built = /intel|radeon\(tm\) graphics|radeon graphics|radeon vega|vega \d+ graphics|mali|adreno|powervr/i.test(gpuName) && !/apple m\d|arc\b|radeon (rx|pro)/i.test(gpuName);
  G.settings.quality = soft ? "performance" : built ? "balanced" : "high";
}
function applySettings() {
  const s = G.settings;
  try { SFX.setMaster(s.volume); } catch (e) {}
  window.__reckonMusic = s.music;
  AUDIO.setMusicVolume(s.music ? 1 : 0);
  $("setSens").value = s.sens; $("setFov").value = s.fov; $("setVol").value = s.volume;
  $("setInvert").checked = s.invert; $("setMusic").checked = s.music; $("setGore").checked = s.gore !== false;
  // the graphics preset fills in the boosters; touching any booster makes it Custom
  if (s.quality === "low") s.quality = "performance";      // (the old two-way setting)
  const P = PRESETS[s.quality];
  if (P) Object.assign(s, P);
  $("setQuality").value = s.quality || "high";
  $("setScale").value = s.scale ?? 1; $("scaleVal").textContent = Math.round((s.scale ?? 1) * 100) + "%";
  $("setDynres").checked = !!s.dynres; $("setShadows").value = s.shadows || "high"; $("setDraw").value = String(s.draw ?? 1); $("setTrees").value = s.trees || "full";
  $("setCap").value = String(s.cap || 0); $("setFps").checked = !!s.showFps;
  $("setChat").value = String(s.chat || 1); document.documentElement.style.setProperty("--chat-k", String(s.chat || 1));
  $("setDark").checked = !!s.dark; document.body.classList.toggle("dark-fantasy", !!s.dark);
  post.on = s.post !== false; $("setPost").checked = post.on;
  // (water's mirror: off when the game is set to run as light as it can)
  reflections(s.quality !== "performance");
  post.ao = post.on && s.ao !== false; $("setAO").checked = s.ao !== false; $("setAO").disabled = !post.on;
  // saturation and pixelation: the colour turned up or down, and the picture drawn in bigger, harder pixels
  const sat = s.sat ?? 1, pix = s.pix ?? 1;
  $("setSat").value = sat; $("satVal").textContent = Math.round(sat * 100) + "%";
  $("setPix").value = pix; $("pixVal").textContent = pix > 1 ? `${pix}×` : "off";
  const cv = renderer.domElement;
  cv.style.filter = [s.dark ? "saturate(0.6) contrast(1.15) sepia(0.12)" : "", Math.abs(sat - 1) > 0.01 ? `saturate(${sat})` : ""].filter(Boolean).join(" ");
  cv.style.imageRendering = s.dark || pix > 1 ? "pixelated" : "";
  G.reAtmo && G.reAtmo();
  $("fpsMeter").classList.toggle("hidden", !s.showFps);
  setGraphics({ shadows: s.shadows || "high", drawMul: +(s.draw ?? 1) });
  // forest detail: how far out the trees are drawn whole, with every facet and a shadow, before the plainer ones
  G.treeNear = { full: 55, medium: 22, low: 0 }[s.trees || "full"] ?? 55;
  if (!s.dynres) dynScale = 1;
  applyScale();
  G.redraw = true;   // (seen at once even with the game held still behind the menu)
  $("sensVal").textContent = (+s.sens).toFixed(2); $("fovVal").textContent = s.fov + "°"; $("volVal").textContent = Math.round(s.volume * 100) + "%";
}
for (const [id, key, num] of [["setSens", "sens", true], ["setFov", "fov", true], ["setVol", "volume", true], ["setSat", "sat", true], ["setPix", "pix", true]]) {
  $(id).addEventListener("input", e => { G.settings[key] = num ? +e.target.value : e.target.value; applySettings(); G.saveSettings(); });
}
$("setQuality").addEventListener("change", e => { G.settings.quality = e.target.value; applySettings(); G.saveSettings(); });
// ---- your keys: each action, the key it's on — click it and press another. A key another action had is swapped over to
//      it, so nothing's ever left without one ----
function drawKeys(note = "") {
  relabelControls();
  const el = $("keyBinds");
  el.innerHTML = ACTIONS.map(a => `<div class="kb-row${changedKey(a.id) ? " moved" : ""}"><span>${a.label}</span><button class="kb-key" data-kb="${a.id}">${keyName(keyOf(a.id))}</button></div>`).join("")
    + `<div class="kb-foot"><span class="kb-note" id="kbNote">${note || "Click a key, then press the one you want. Esc and the number keys stay as they are."}</span><button class="kb-reset" id="kbReset">Reset all</button></div>`;
}
$("setKeysOpen").onclick = () => { const el = $("keyBinds"), open = el.classList.toggle("hidden") === false; $("setKeysOpen").textContent = open ? "Done" : "Change keys…"; if (open) drawKeys(); else listenFor(null); };
$("keyBinds").addEventListener("click", e => {
  if (e.target.id === "kbReset") { resetKeys(); drawKeys("Every key back as it was."); return; }
  const b = e.target.closest("[data-kb]"); if (!b) return;
  for (const x of document.querySelectorAll(".kb-key.wait")) x.classList.remove("wait");
  b.classList.add("wait"); b.textContent = "Press a key…";
  const id = b.dataset.kb, a = ACTIONS.find(x => x.id === id);
  listenFor(code => {
    if (code === "Escape") { drawKeys("Left as it was."); return; }
    const r = bindKey(id, code);
    drawKeys(!r.ok ? r.why : r.swapped ? `${a.label}: ${keyName(code)}. ${r.swapped} takes its old key, ${keyName(keyOf(ACTIONS.find(x => x.label === r.swapped).id))}.` : `${a.label}: ${keyName(code)}.`);
  });
});
// (the controls list shows your keys, not the ones the game came with)
// (and every key written into the page — the panels' "B or F to close", the map's, the guide's — the same; not the
//  settings' own list of keys, which says them as they are)
//  settings' own list of keys, which says them as they are. The page's own are marked the first time, at the start: what's
//  drawn later — the guide's, the cooking's — is written in the right key already, and isn't turned again)
function relabelControls(first = false) {
  for (const k of document.querySelectorAll(first ? "kbd" : "kbd[data-k], #controls kbd")) { if (k.closest("#keyBinds")) continue; k.dataset.k ??= k.textContent; k.textContent = shownAs(k.dataset.k) || k.dataset.k; }
}
relabelControls(true);
// ---- FPS boosters ----
const PRESETS = {
  // (High keeps everything, and draws fewer pixels only when it must to keep up: on a Retina screen at full size even
  //  Apple's chips were drawing three times the pixels of an ordinary one, and ran at 35 a second, which is laggy)
  // (Ultra: the cascaded shadows, and the full resolution kept even when it costs frames — for a strong graphics card)
  ultra: { scale: 1, dynres: false, shadows: "ultra", draw: 1, trees: "full", post: true, ao: true },
  high: { scale: 1, dynres: true, shadows: "high", draw: 1, trees: "full", post: true, ao: true },
  balanced: { scale: 0.85, dynres: true, shadows: "low", draw: 0.75, trees: "medium", post: true, ao: false },
  performance: { scale: 0.65, dynres: true, shadows: "off", draw: 0.55, trees: "low", post: false, ao: false },
};
let dynScale = 1;
function applyScale() {
  const s = G.settings;
  // (Dark Fantasy draws at a fraction of the resolution, in big hard-edged pixels)
  const pr = (s.dark ? 0.42 * dynScale : Math.min(devicePixelRatio, 1.75) * (s.scale ?? 1) * dynScale) / (s.pix ?? 1);
  if (Math.abs(renderer.getPixelRatio() - pr) > 0.01) renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight);
}
const custom = (key, val) => { G.settings[key] = val; G.settings.quality = "custom"; applySettings(); G.saveSettings(); };
$("setScale").addEventListener("input", e => custom("scale", +e.target.value));
$("setDynres").addEventListener("change", e => custom("dynres", e.target.checked));
$("setShadows").addEventListener("change", e => custom("shadows", e.target.value));
$("setDraw").addEventListener("change", e => custom("draw", +e.target.value));
$("setTrees").addEventListener("change", e => custom("trees", e.target.value));
$("setCap").addEventListener("change", e => { G.settings.cap = +e.target.value; G.saveSettings(); });
$("setChat").addEventListener("change", e => { G.settings.chat = +e.target.value; applySettings(); G.saveSettings(); });
// fullscreen: the whole screen, or a window. (The app's F11 fills the window to the screen as well; either way the box
// shows how it is.) Kept as a setting, and taken up again at your first click into the game, as a browser requires
const isFull = () => !!document.fullscreenElement || (Math.abs(innerWidth - screen.width) < 2 && Math.abs(innerHeight - screen.height) < 2);
function setFull(on) {
  try {
    if (on && !document.fullscreenElement) { const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => {}); }
    else if (!on && document.fullscreenElement) document.exitFullscreen();
  } catch (e) {}
}
$("setFull").checked = isFull();
$("setFull").addEventListener("change", e => { G.settings.fullscreen = e.target.checked; G.saveSettings(); setFull(e.target.checked); });
const syncFull = () => { const f = isFull(); $("setFull").checked = f; };
document.addEventListener("fullscreenchange", syncFull); addEventListener("resize", syncFull);
addEventListener("mousedown", function first() { removeEventListener("mousedown", first); if (G.settings.fullscreen && !isFull()) setFull(true); });
$("setFps").addEventListener("change", e => { G.settings.showFps = e.target.checked; applySettings(); G.saveSettings(); });
$("setPost").addEventListener("change", e => custom("post", e.target.checked));
$("setAO").addEventListener("change", e => custom("ao", e.target.checked));
// the frame rate, measured each half second: shown if asked, and used by auto resolution
let fpsN = 0, fpsT = 0, lowFor = 0, slowFor = 0;
function meterFps(dtReal) {
  fpsN++; fpsT += dtReal;
  if (fpsT < 0.5) return;
  const fps = fpsN / fpsT; fpsN = 0; fpsT = 0;
  const s = G.settings, m = $("fpsMeter");
  if (s.showFps) { m.textContent = `${Math.round(fps)} FPS${dynScale < 1 ? ` · ${Math.round((s.scale ?? 1) * dynScale * 100)}%` : ""}`; m.classList.toggle("slow", fps < 30); }
  // (on High, and running slowly — under 28 a second for half a minute of play — stepped down to Balanced, once, and
  //  said so: a machine the first guess got wrong isn't left struggling)
  if (s.quality === "high" && G.mode === "play" && !s.autoEased) {
    slowFor = fps < 28 ? slowFor + 0.5 : Math.max(0, slowFor - 1);
    if (slowFor >= 30) { slowFor = 0; s.autoEased = true; s.quality = "balanced"; applySettings(); G.saveSettings(); UI.hint("The game was running slowly, so the graphics are now Balanced. Settings → Graphics to change it back.", 6); }
  }
  // (and still slow on Balanced — a weak machine, or one built into the processor that was taken for more: Performance,
  //  once, the same way)
  else if (s.quality === "balanced" && G.mode === "play" && !s.autoEased2) {
    slowFor = fps < 22 ? slowFor + 0.5 : Math.max(0, slowFor - 1);
    if (slowFor >= 30) { s.autoEased = s.autoEased2 = true; s.quality = "performance"; applySettings(); G.saveSettings(); UI.hint("The game was still running slowly, so the graphics are now Performance. Settings → Graphics to change it back.", 6); }
  }
  if (s.dynres && G.mode === "play") {
    const aim = s.cap ? s.cap * 0.92 : 50;
    if (fps < aim) lowFor++; else lowFor = 0;
    if (lowFor >= 2 && dynScale > 0.5) { dynScale = Math.max(0.5, dynScale - 0.1); lowFor = 0; applyScale(); }
    else if (fps > aim + 8 && dynScale < 1) { dynScale = Math.min(1, dynScale + 0.05); applyScale(); }
  }
}
// (gore off: what's already been shed goes too, and the fallen are whole)
$("setGore").addEventListener("change", e => { G.settings.gore = e.target.checked; G.saveSettings(); if (!e.target.checked) goreOff(); });
for (const [id, key] of [["setInvert", "invert"], ["setMusic", "music"], ["setDark", "dark"]]) {
  $(id).addEventListener("change", e => { G.settings[key] = e.target.checked; applySettings(); G.saveSettings(); });
}

// ---- the player's body exists from the start; the look is set on choosing ----
G.player = new Player();

// ---- screens ----
const screens = ["title", "modeSel", "choose", "chapters", "settings", "controls", "pause", "updates", "slots", "credits", "achievements", "buy", ...MP_SCREENS, ...PVP_SCREENS];
let back = "title";
function screen(id) {
  for (const s of screens) UI.show(s, s === id);
  // (the demo's choice of game: what's the full game's said on its card before it's chosen)
  if (id === "modeSel") { $("modeFreeNote").textContent = full() ? "" : "In the full game."; if (HOST) $("modeFrontierNote").textContent = full() ? "" : "In the full game."; }
  $("menus").classList.toggle("hidden", !id);
  // (a menu over the game: the game's passing hints kept out from under it, where they showed through its buttons)
  document.body.classList.toggle("menu-open", !!id);
  // (the campaign's map: the court's music, the Canon and the minuets; back to the menus, the title's again)
  // (and out of it into the game itself — the story's settlement, by its Home button — the court's music stops: the
  //  settlement has its own, or the quiet of the woods)
  if (id === "campaign") AUDIO.music("court"); else if (AUDIO._mood === "court") AUDIO.music(id ? "title" : null);
  try { FOLEY.room(id === "campaign"); } catch (e) {}
  // (the battles menu: the campaign's map likely next — its hills shaded ahead, while nothing else is happening)
  if (id === "pvp" && !screen.warmed) { screen.warmed = true; (window.requestIdleCallback || (f => setTimeout(f, 600)))(() => { try { warmSheet("world", A => { const cw = Math.max(innerWidth, innerHeight / A); return Math.round(Math.min(2600, Math.max(1200, cw * Math.min(2, devicePixelRatio || 1)))); }); } catch (e) {} }, { timeout: 4000 }); }
  G.onScreen && G.onScreen(id);
}
function refreshTitle() {
  const s = loadSave();
  UI.show("btnContinue", !!s);
  // (the chapter and the save on a small second line, so the button keeps the width of the others)
  $("btnContinue").innerHTML = s ? `Continue<small class="btn-sub">${chapterOf(s.chapter || 1).title}${getSlot() > 1 ? ` · save ${getSlot()}` : ""}</small>` : "Continue";
  UI.show("btnChapters", !!s);
  // (a story under way: Continue is the big button, and starting another is a quieter one under it)
  $("btnNew").innerHTML = s ? "New story" : `<span class="start-here">Start here</span>Begin the story<small class="btn-sub">Hamburg, 1683 · ${CHAPTERS[0].title}</small>`;
  $("btnNew").classList.toggle("primary", !s); $("btnNew").classList.toggle("tm-second", !!s);
  // (the demo: said so on the cards, and the way to the rest)
  const f = full();
  $("tmStoryKick").textContent = f ? "The story · the campaign" : "Demo · Part One of the story";
  $("tmOnlineKick").textContent = f ? "Multiplayer" : "Multiplayer · try a battle";   // (one line, as the story's beside it: the longer one wrapped, and set Online lower than Single Player)
  $("btnCampaign").innerHTML = `The campaign<small class="btn-sub">Europe, 1683 · ${f ? "a crown of your own to rule" : "in the full game"}</small>`;
  UI.show("btnUnlock", !f);
}
function toTitle() {
  G.endFreecam && G.endFreecam();
  G.mode = "title";
  if (overlay) showOverlay(overlay, false);
  setFreeLook(false);
  document.exitPointerLock && document.exitPointerLock();
  UI.show("hud", false);
  UI.fadeNow(0);
  AUDIO.music("title");
  refreshTitle();
  screen("title");
  $("menus").classList.add("backdrop");
  askReview();
}
G.toTitle = toTitle;
// (once, after a couple of hours of the full game, on the way back to the title from a game, never in the middle of one: a
//  review asked for. It's one person's game, and a review on its page is what a stranger reads first)
function askReview() {
  const el = $("tmReview"); if (!el) return;
  let asked = true, mins = 0; try { asked = !!localStorage.getItem("reckoning.reviewAsked"); mins = +localStorage.getItem("reckoning.minutes") || 0; } catch (e) {}
  if (asked || mins < 120 || !full() || location.protocol !== "app:") return;
  try { localStorage.setItem("reckoning.reviewAsked", String(Date.now())); } catch (e) {}
  el.classList.remove("hidden");
  $("tmReviewGo").onclick = () => { el.classList.add("hidden"); window.open("https://deadlydog3000.github.io/deadlydog-productions/reckoning.html#reviews-section", "_blank"); };
  $("tmReviewNo").onclick = () => el.classList.add("hidden");
}
// (and the browser's own dragging of a picture, stopped wherever it starts)
document.addEventListener("dragstart", e => { if (e.target && e.target.tagName === "IMG") e.preventDefault(); }, true);
// (a menu screen opened from somewhere other than the pause menu — the campaign's — and Back returns there)
G.openFrom = (from, id) => { back = from; if (id === "controls") relabelControls(); screen(id); };

// M lets go of the mouse without pausing, so that release must not pause
let freeMouse = false;
function setFreeLook(on) {
  input.freeLook = on;
  document.body.style.cursor = on ? "none" : "";
}
// take the mouse; where the browser refuses the lock, look with a hidden free cursor instead. (A lock can take a moment
// to come — longer in the app than in a browser — so it is waited for, and asked for again at the next click; the
// moment it does come, the free cursor gives way to it, so turning never stops at the edge of the screen.)
function lock() {
  const el = renderer.domElement;
  // (a lock asked for again too soon after one was let go — M, then M again — is refused: so it's asked for again a few
  //  times over the next moments, while the key press still counts as yours, instead of falling back to the free cursor,
  //  which stops turning at the edge of the screen)
  // (never while you're placing your company before a battle: the pointer is yours to move then — see pvp.js, deploy)
  const ask = () => { if (G.deploying) return; try { const p = el.requestPointerLock && el.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} };
  ask();
  for (const ms of [350, 700, 1100, 1600, 2400, 3400]) setTimeout(() => { if (!document.pointerLockElement && G.mode === "play" && !overlay) ask(); }, ms);
  setTimeout(() => {
    if (document.pointerLockElement || G.mode !== "play" || G.deploying) return;
    setFreeLook(true);
    // some embedded browsers forbid the lock outright; say so once, rather than let the cursor wander off
    if (!lock.warned && location.protocol !== "app:") { lock.warned = true; UI.hint("This browser will not lock the mouse, so the cursor can leave the window. Open the game in Chrome or Safari to look around freely.", 8); }
  }, 3800);
}
document.addEventListener("pointerlockchange", () => { if (document.pointerLockElement && input.freeLook) setFreeLook(false); });
// (for the developer's panel: let go of the mouse without pausing, and take it again)
G.releaseMouse = () => { if (document.pointerLockElement) { freeMouse = true; document.exitPointerLock(); } else if (input.freeLook) setFreeLook(false); };
G.lockMouse = () => lock();
// M: lock the mouse, or where the browser refuses the lock, look with a hidden free cursor
function toggleMouse() {
  if (document.pointerLockElement) { freeMouse = true; document.exitPointerLock(); return; }
  if (input.freeLook) { setFreeLook(false); return; }
  lock();
}
// (Part Three's battle and campaign, handed over from the story: the chapter stopped, and the story taken up again
//  when they're done — the battle's result screen goes back to the next chapter; the campaign's Home, to the settlement)
G.storyBattle = (b, next) => { resetForMode(); storyBattle(b, () => play(next)); };
G.storyCampaign = () => {
  resetForMode();
  G.endFreecam && G.endFreecam(); G.mode = "title"; setFreeLook(false); document.exitPointerLock && document.exitPointerLock();
  UI.show("hud", false); UI.fadeNow(0); try { AUDIO.music(null); } catch (e) {} $("menus").classList.add("backdrop");
  openStoryCampaign({ home: () => play(14), she: G.who === "sister" });
};
function play(chapter, opts) {
  AUDIO.init();
  applySettings();
  G.mode = "play";
  screen(null);
  $("menus").classList.remove("backdrop");
  UI.show("hud", true);
  applyStoryLook((loadSave() || {}).look, G.who);
  G.player.setModel(LOOKS[G.who]);
  G.player.model.scaleBase = LOOKS[G.who].scale;
  lock();
  startChapter(chapter, opts);
}

// a new game: first, which of the six saves it goes in
// (a first game, every save empty: nothing to choose between — straight on, into the first)
$("btnNew").onclick = () => { slotMode = "new"; if (Array.from({ length: SLOTS }, (_, i) => readSlot(i + 1)).every(s => !s)) { setSlot(1); back = "title"; modeFrom = "title";
    // (the demo has only the story to begin: straight to who you are, not a choice of three with two of them locked)
    if (!full()) { newMode = "story"; screen("choose"); return; }
    screen("modeSel"); return; } back = "title"; buildSlots(); screen("slots"); };
$("btnSlots").onclick = () => { back = "title"; slotMode = "play"; buildSlots(); screen("slots"); };
// ---- a lost game brought back: the app puts by a copy of all the saves before every new version; any of them can be
// put back in place of the saves now (which are themselves put by first, so nothing is lost by trying) ----
async function drawBackups(open) {
  const el = $("slotBackups"), K = window.reckoningKeep; if (!el) return;
  if (!K || !K.backups) { el.classList.add("hidden"); return; }
  el.classList.remove("hidden"); el.classList.toggle("open", !!open);
  if (!open) { el.innerHTML = `<button class="linkish" id="bkOpen">Lost a game? Bring back an earlier copy of your saves</button>`; $("bkOpen").onclick = () => drawBackups(true); return; }
  el.innerHTML = `<p class="sub">Looking…</p>`;
  let list = []; try { list = await K.backups(); } catch (e) {}
  const mb = n => n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
  el.innerHTML = list.length ? `<p class="sub">Before every new version the app put by a copy of all your saves: your games, your name online, your records. Choose one to put back — the game restarts with it. (Your saves as they are now are put by first, so you can come back to them the same way.) The biggest is likely the one with the most played.</p>
    <div class="bk-list">${list.map(b => `<button class="btn ghost bk" data-bk="${b.name.replace(/"/g, "")}"><b>${new Date(b.at).toLocaleString()}</b><small>${b.name.replace(/^before-/, "before ").replace(/-from-/, ", from ").replace(/-\d{4}-\d\d-\d\d$/, "")} · ${mb(b.size)}</small></button>`).join("")}</div>
    <button class="linkish" id="bkClose">Never mind</button>`
    : `<p class="sub">No earlier copies of your saves on this computer yet.</p><button class="linkish" id="bkClose">Close</button>`;
  $("bkClose").onclick = () => drawBackups(false);
  for (const b of el.querySelectorAll("[data-bk]")) b.onclick = async () => {
    if (!confirm(`Put back the saves from ${b.querySelector("b").textContent}? The game will restart. Your saves as they are now are kept as a backup too.`)) return;
    el.innerHTML = `<p class="sub">Putting it back — the game restarts…</p>`;
    try { G.flushSave && G.flushSave(); } catch (e) {}
    await K.restore(b.dataset.bk);
  };
}
$("btnContinue").onclick = () => { const s = loadSave(); if (!s) return; G.who = s.who || "brother"; play(s.chapter || 1); };
$("btnChapters").onclick = () => { buildChapters(); back = "title"; screen("chapters"); };
// multiplayer: the lobby, and from it into a game
// (a colony you host is kept in a save of its own; the one you were playing is put back after)
let mpSlotWas = null;
function mpDone() { if (mpSlotWas != null) { useSlot(mpSlotWas); mpSlotWas = null; } }
$("btnMulti").onclick = () => { if (!gate("worlds")) return; back = "title"; openLobby(); };
// ---- the full game: the page that offers it, from the title or wherever the demo stops ----
const BUY_WHY = { frontier: "The Frontier is in the full game: an island, a continent or the whole Earth, wild, yours to cross and claim. The demo is Part One of the story.", free: "Free play is in the full game: a clearing of your own from the first day, with no story to it, grown into a nation as long as you like. The demo is Part One of the story.", story: "That's the end of Part One, and of the demo. Part Two is next: the rye in before the frost, your people through their first winter, and in the spring, strangers on the road with nowhere else to go. Then a settlement of your own, and a reckoning. It's all in the full game, and your save carries straight on.", online: "Battles, duels and the campaign are in the full game. The demo is Part One of the story.", worlds: "The Worlds & colonies are in the full game.", campaign: "The campaign is in the full game: Europe in 1683, and a crown of your own to rule, alone or with a friend. The demo is Part One of the story.", title: "Everything the demo has, and the rest." };
G.openBuy = what => {
  if (G.mode === "play" || G.mode === "pause") { toTitle(); }
  $("buyKick").textContent = what === "story" ? "The demo ends here" : "The full game";
  $("buyWhy").textContent = BUY_WHY[what] || BUY_WHY.title;
  $("buyList").innerHTML = [`The whole story — all ${CHAPTERS.filter(c => !/free play/i.test(c.title)).length} chapters, Hamburg to a city of your own, and free play after`, "The campaign — Europe in 1683 and a crown of your own, from Easy to Ruthless, alone or with a friend", "Battles & duels, against the bots or other players, ranked", "Worlds & colonies — the Wide World, a co-op colony, nations, Frontier", "Every update to come"].map(x => `<li>${x}</li>`).join("");
  $("buyPrice").textContent = saleOn() ? `${SHOP.sale.name}: ${SHOP.sale.price}, was ${SHOP.price} (until ${SHOP.sale.ends})` : SHOP.price; $("buyMsg").textContent = ""; $("buyMsg").className = "buy-msg";
  screen("buy");
};
G.demoGate = () => gate("story");
$("btnUnlock").onclick = () => G.openBuy("title");
// (a sale on: the title's link says so)
if (saleOn() && $("btnUnlock")) $("btnUnlock").textContent = `${SHOP.sale.name} · the full game ${SHOP.sale.price}`;
// (bought from here: Stripe's checkout in the browser, and the game unlocking itself as soon as it's paid)
const bought = (key, a) => {
  const m = $("buyMsg");
  if (a && a.ok) { m.className = "buy-msg good"; m.textContent = `Paid — thank you. The whole game is yours. Your key, for your other computers: ${key}`; refreshTitle(); }
  else { m.className = "buy-msg bad"; m.textContent = `Paid — your key is ${key}. It didn't unlock this computer by itself: paste it above and press Unlock. (${a ? a.why : ""})`; $("buyKey").value = key; }
};
$("buyGo").onclick = async () => {
  if (SHOP.checkout) { window.open(buyUrl(), "_blank"); return; }
  const m = $("buyMsg"); m.className = "buy-msg"; m.textContent = "Opening the checkout…";
  const r = await startPurchase();
  if (!r.ok) { m.className = "buy-msg bad"; m.textContent = r.why; return; }
  m.textContent = "The checkout's open in your browser. Pay there, and the game unlocks by itself — you can leave this page open.";
  watchPurchase(bought);
};
// (a checkout opened in an earlier session, still being paid for: watched for again)
watchPurchase(bought);
$("buyBack").onclick = () => { screen("title"); refreshTitle(); };
$("buyUnlock").onclick = async () => {
  const m = $("buyMsg"); m.className = "buy-msg"; m.textContent = "Checking with the shop…";
  const r = await activate($("buyKey").value);
  if (r.ok) { m.className = "buy-msg good"; m.textContent = "Unlocked — thank you. The whole game is yours."; refreshTitle(); setTimeout(() => { if ($("buy") && !$("buy").classList.contains("hidden")) { screen("title"); refreshTitle(); } }, 1800); }
  else { m.className = "buy-msg bad"; m.textContent = r.why; }
};
recheck();
initLobby({
  screen,
  enter(net, inMsg, me, target) {
    // (the lobby's tunes stop at the door: the game has its own music, or the quiet of the woods)
    try { AUDIO.music(null); } catch (e) {}
    const lost = text => { mpDone(); toTitle(); openLobby(); $("mpNote").textContent = text; $("mpNote").classList.add("bad"); };
    // Classic: a nation each — your own real free play, in a save of its own, with the others' nations beside it
    if (inMsg.room.mode === "nations") {
      mpSlotWas = getSlot(); useSlot(NATION_SLOT);
      const want = target && target.colony;
      if (want === "new" || !(readSlot(NATION_SLOT) || {}).town) { clearSlot(NATION_SLOT); writeSave({ who: mpIsF(me.look) ? "sister" : "brother", chapter: 14, unlocked: 14 }); }
      // (your own settlement, loaded: at first, and again on coming home from a battle you led in someone else's)
      const loadHome = done => {
        G.who = (loadSave() || {}).who || "brother";
        play(14);
        const wait = setInterval(() => {
          if (!G.town || G.town.replica || !G.town.raids) return;
          clearInterval(wait);
          G.player.setModel(mpLookOpts(me.look, me.name)); G.player.model.scaleBase = me.look.height || 1;
          done();
        }, 200);
      };
      loadHome(() => new NationGame(net, inMsg, me, { lost, home: loadHome }));
      return;
    }
    // a co-op colony: the real free play — your own, kept in its own save, or the host's, as their game has it
    if (inMsg.room.mode === "colony") {
      if (target && target.host) {
        mpSlotWas = getSlot(); useSlot(MP_SLOT);
        if (target.colony !== "continue" || !(readSlot(MP_SLOT) || {}).town) { clearSlot(MP_SLOT); writeSave({ who: mpIsF(me.look) ? "sister" : "brother", chapter: 14, unlocked: 14 }); }
        G.who = (loadSave() || {}).who || "brother";
        play(14);
        const wait = setInterval(() => {
          if (!G.town || G.town.replica) return;
          clearInterval(wait);
          G.player.setModel(mpLookOpts(me.look, me.name)); G.player.model.scaleBase = me.look.height || 1;
          new ColonyHost(net, inMsg, me, { lost });
        }, 200);
        return;
      }
      AUDIO.init(); applySettings();
      G.mode = "play"; screen(null); $("menus").classList.remove("backdrop"); UI.show("hud", true);
      new ColonyGuest(net, inMsg, me, { lost });
      lock();
      return;
    }
    AUDIO.init(); applySettings();
    G.mode = "play"; screen(null); $("menus").classList.remove("backdrop"); UI.show("hud", true);
    new MPGame(net, inMsg, me, target, { lost });
    lock();
  },
});
// the duel: a loadout, a match (another player, or a bot as good as you), and back here after
initPvp({
  screen, get ICON() { return ICON; }, identity: pvpIdentity, servers: knownServers, user: () => { try { return localStorage.getItem("reckoning.mp.user") || ""; } catch (e) { return ""; } },
  begin() { try { AUDIO.music(null); } catch (e) {} AUDIO.init(); applySettings(); G.mode = "play"; screen(null); $("menus").classList.remove("backdrop"); UI.show("hud", true); lock(); },
  end() { toTitle(); },
  // (a battle played back: the menus out of the way, and no tune over it — the reel brings its own)
  film() { try { AUDIO.music(null); } catch (e) {} AUDIO.init(); applySettings(); screen(null); $("menus").classList.remove("backdrop"); UI.show("hud", false); },
});
// (the first time the game is opened: who are you to other players?)
if (!hasUser() && !/[?&](autoplay|probe)/.test(location.search) && !window.__probe) askUser(() => screen("title"));
$("btnSettings").onclick = () => { back = "title"; screen("settings"); };
// the menus by keyboard: up and down through the buttons of the screen that's up (Enter presses one, as ever)
addEventListener("keydown", e => {
  if (G.mode === "play" || !/^Arrow(Up|Down)$/.test(e.code) || /^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName)) return;
  const scr = [...document.querySelectorAll("#menus .screen")].find(s => !s.classList.contains("hidden")); if (!scr) return;
  const bs = [...scr.querySelectorAll("button")].filter(b => b.offsetParent && !b.disabled); if (!bs.length) return;
  e.preventDefault();
  const i = bs.indexOf(document.activeElement), n = e.code === "ArrowDown" ? (i + 1) % bs.length : (i <= 0 ? bs.length - 1 : i - 1);
  bs[n].focus(); window.__uisfx && window.__uisfx.hover();
});
$("btnControls").onclick = () => { back = "title"; relabelControls(); screen("controls"); };
$("btnUpdates").onclick = () => { back = "title"; screen("updates"); };
$("btnCredits").onclick = () => { back = "title"; screen("credits"); };
$("btnAch").onclick = () => { back = "title"; renderAchievements($("achList")); screen("achievements"); };
$("btnPauseAch").onclick = () => { back = "pause"; renderAchievements($("achList")); screen("achievements"); };
// your look, changed mid-game (not in someone else's game: there you're as you came)
$("btnPauseLook").onclick = () => {
  if (G.mp && !G.mp.ownSave) return;
  const s = loadSave() || {}, who = G.who || "brother";
  openLookEditor({ body: who, look: s.look || storyLookOf(who), title: "How do you look?", go: "Done", cancel: () => screen("pause"),
    done: look => { writeSave({ look }); applyStoryLook(look, who); if (!G.mp) { G.player.setModel(LOOKS[who]); G.player.model.scaleBase = LOOKS[who].scale; } screen("pause"); } });
};
// who's in this game with you (and for the host: send someone away, ban them, or let them back)
$("btnPausePeople").onclick = () => { if (!G.mp) return; resume(); setTimeout(() => G.mp && (G.mp.togglePeople ? G.mp.togglePeople(true) : G.mp.toggleList && G.mp.toggleList(true)), 60); };
// quit: in the desktop app, closing the window ends the game (a browser tab cannot be closed by its page, so there it isn't offered)
if (/Electron/.test(navigator.userAgent)) { $("btnQuitGame").classList.remove("hidden"); $("btnQuitGame").onclick = () => window.close(); }
// the update log: each with its picture — a look at it in the game, or (for the older ones) the game's own painting of
// whatever it was mostly about
const UPD_ART = [
  [/\b(sea|seas|boat|boats|ship|ships|rowboat|oars?|harbour|swim|swimming|swell|waves)\b/i, ["cut1_hamburg"]],
  [/\b(duel|pvp|musket|pistol|crossbow|cannon|guns?|powder|sword|battle|war party|raiders?|raids?|soldiers?|siege|fight|claim war)\b/i, ["event_war", "event_warparty", "vig_firstwar"]],
  [/crown|king|realm|nation|govern|law|rebellion|tax/i, ["event_conquest", "event_peace"]],
  [/trade|caravan|market|merchant|pedlar|sell|coin|DM\b/i, ["event_caravan"]],
  [/sick|plague|disease|illness|fever|died|death|grave/i, ["event_defeat"]],
  [/ally|allies|alliance|peace|treaty/i, ["event_peace"]],
  [/winter|snow|cold|frost|ice\b/i, ["vig_firstwinter"]],
  [/child|born|birth|family/i, ["vig_firstchild"]],
  [/settler|newcomer|recruit|people come|stranger/i, ["vig_firstrecruit"]],
  [/hamburg|harbour|city|quay|chapter|story/i, ["cut1_hamburg", "cut2_accusation"]],
  [/road|flight|escape|journey|walk out/i, ["cut3_flight"]],
  [/fire|burn|ruin|smoke/i, ["ruins_scene"]],
  [/cabin|house|roof|build|wall|hall|door|furniture|bed/i, ["vig_cabindone", "vig_village"]],
  [/town|village|settlement|colony|hamlet/i, ["vig_settlement", "vig_village"]],
  [/forest|wood|tree|clearing|hunt|deer|beast|fish|river|sea|boat|lake|map|earth|world|cave/i, ["cut4_clearing", "vig_settlement"]],
];
function updArt(u) {
  if (u.img) return u.img;
  const text = u.title + " " + u.items.join(" "), seed = [...u.v].reduce((a, c) => a * 31 + c.charCodeAt(0), 7);
  for (const [re, list] of UPD_ART) if (re.test(text)) return `../assets/sprites/ui/${list[seed % list.length]}.png`;
  const any = ["cut4_clearing", "vig_settlement", "vig_village", "vig_cabindone"];
  return `../assets/sprites/ui/${any[seed % any.length]}.png`;
}
// (a patch — x.y.z, z past nought — a plain card; the updates themselves with their pictures)
const isPatch = u => /^\d+\.\d+\.[1-9]/.test(u.v) && !u.img;
$("updateList").innerHTML = CHANGELOG.map((u, i) => `<article class="upd${u.img ? " shot" : ""}${isPatch(u) ? " patch" : ""}">${isPatch(u) ? "" : `<img class="upd-img" src="${updArt(u)}" alt="" loading="${i < 3 ? "eager" : "lazy"}" decoding="async">`}<div class="upd-head"><span class="upd-v">${u.v}</span><span class="upd-t">${u.title}</span><span class="upd-d">${u.date}</span></div><ul>${u.items.map(i => `<li>${i}</li>`).join("")}</ul></article>`).join("");
for (const b of document.querySelectorAll("[data-back]")) b.onclick = () => screen(back);
for (const b of document.querySelectorAll("[data-who]")) b.onclick = () => {
  const who = b.dataset.who;
  // first, how they look: the builder, with their body; then the game
  openLookEditor({ body: who, look: storyLookOf(who), title: who === "sister" ? "The Sister — how does she look?" : "The Brother — how does he look?", go: "Begin", cancel: () => screen("choose"),
    done: look => startNew(who, look) });
};
function startNew(who, look) {
  G.who = who;
  // a new game starts the clearing from nothing (free play: your own settlement from the first day, no story)
  const s = loadSave() || {}, free = newMode === "free";
  clearSave();
  writeSave({ who: G.who, chapter: free ? 14 : 1, unlocked: Math.max(s.unlocked || 1, free ? 14 : 1), look, freeStart: free || undefined });
  play(free ? 14 : 1);
}
// ---- a new game: the story, free play, or the frontier on your own ----
let newMode = "story";
// (back the way you came: to the saves, and from there to the title; or, with no saves yet and so none shown, to the
//  title itself — once to an empty page of saves)
let modeFrom = "slots";
$("modeBack").onclick = () => { back = "title"; if (modeFrom === "title") screen("title"); else { buildSlots(); screen("slots"); } };
for (const b of document.querySelectorAll("[data-mode]")) b.onclick = () => {
  newMode = b.dataset.mode;
  // (free play and the Frontier are the full game's: said so before a settler is drawn up, not after)
  if (newMode === "free" && !gate("free")) return;
  if (newMode === "frontier") { if (gate("frontier")) openSoloFrontier(); return; }
  back = "modeSel"; screen("choose");
};
{ const fn = $("modeFrontierNote"), fb = document.querySelector('[data-mode="frontier"]'); if (!HOST) { fn.textContent = "Needs the desktop app, to keep the world on this computer."; fb.disabled = true; } }
// ---- the six saves ----
let slotMode = "play", slotArmed = null, slotImportTo = 0;
const slotWhen = at => { if (!at) return ""; const d = new Date(at), m = (Date.now() - at) / 60000; return m < 1 ? "just now" : m < 60 ? `${Math.round(m)} min ago` : m < 60 * 24 ? `${Math.round(m / 60)} h ago` : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); };
function slotDesc(s) {
  if (!s) return { t: "Empty", d: "" };
  const c = chapterOf(s.chapter || 1), who = s.who === "sister" ? "The Sister" : "The Brother";
  const town = s.town && s.chapter >= 11 ? `${s.town.name || "The clearing"} — ${(s.town.people || []).length + 2} souls${s.town.days != null ? `, day ${Math.floor(s.town.days) + 1}` : ""}` : c.kicker;
  return { t: `${c.title}`, d: `${who} · ${esc(town)}<br>Played ${slotWhen(s.at)}` };
}
function buildSlots() {
  drawBackups(false);
  $("slotsTitle").textContent = slotMode === "new" ? "A new game — which save?" : "Saves";
  $("slotsSub").textContent = slotMode === "new" ? "Pick an empty save, or one to start over (the game in it will be gone)." : "Six games, side by side. Export one to keep it safe or to carry it to another computer; import it back into any save.";
  const cur = getSlot();
  $("slotList").innerHTML = Array.from({ length: SLOTS }, (_, i) => {
    const n = i + 1, s = readSlot(n), d = slotDesc(s), armed = slotArmed && slotArmed.n === n ? slotArmed.act : null;
    const acts = slotMode === "new"
      ? [`<button data-slot="${n}" data-act="new" class="primary${s ? " danger" : ""}${armed === "new" ? " armed" : ""}">${!s ? "Start here" : armed === "new" ? "Click again — this game will be gone" : "Start over here"}</button>`]
      : [s ? `<button data-slot="${n}" data-act="play" class="primary">Continue</button>` : `<button data-slot="${n}" data-act="new">New game</button>`,
         s ? `<button data-slot="${n}" data-act="export">Export</button>` : "",
         `<button data-slot="${n}" data-act="import">Import</button>`,
         s ? `<button data-slot="${n}" data-act="delete" class="danger${armed === "delete" ? " armed" : ""}">${armed === "delete" ? "Click again to delete" : "Delete"}</button>` : ""];
    return `<div class="slot${n === cur && s ? " cur" : ""}"><div class="sl-n">Save ${n}${n === cur && s ? " · last played" : ""}</div><div class="sl-t">${d.t}</div><div class="sl-d">${d.d}</div><div class="sl-acts">${acts.join("")}</div></div>`;
  }).join("");
}
$("slotList").addEventListener("click", e => {
  const b = e.target.closest("button[data-act]"); if (!b) return;
  const n = +b.dataset.slot, act = b.dataset.act, s = readSlot(n);
  // (the two that lose a game ask twice)
  if ((act === "delete" || (act === "new" && s && slotMode === "new")) && !(slotArmed && slotArmed.n === n && slotArmed.act === act)) { slotArmed = { n, act }; buildSlots(); return; }
  slotArmed = null;
  if (act === "play") { setSlot(n); G.who = s.who || "brother"; play(s.chapter || 1); }
  else if (act === "new") { setSlot(n); back = "slots"; slotMode = "new"; modeFrom = "slots"; screen("modeSel"); }
  else if (act === "delete") { clearSlot(n); if (n === getSlot()) refreshTitle(); buildSlots(); }
  else if (act === "export") {
    const blob = new Blob([JSON.stringify({ game: "forester-reckoning", version: CHANGELOG[0].v, save: n, data: s }, null, 1)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `forester-reckoning-save${n}-${(chapterOf(s.chapter || 1).title || "").toLowerCase().replace(/[^a-z]+/g, "-")}.json`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  } else if (act === "import") { slotImportTo = n; $("slotFile").value = ""; $("slotFile").click(); }
});
$("slotFile").addEventListener("change", async () => {
  const f = $("slotFile").files[0]; if (!f || !slotImportTo) return;
  let ok = false;
  try {
    const j = JSON.parse(await f.text()), d = j && j.game === "forester-reckoning" ? j.data : j;
    // a save is an object with a chapter it has reached and who is playing; anything else is not one of ours
    if (d && typeof d === "object" && d.chapter >= 1 && d.chapter <= CHAPTERS.length && (d.who === "brother" || d.who === "sister")) ok = writeSlot(slotImportTo, { ...d, at: Date.now() });
  } catch (e) { ok = false; }
  buildSlots(); refreshTitle();
  // (after the list is redrawn, which puts the usual words back)
  $("slotsSub").textContent = ok ? `Imported into save ${slotImportTo}.` : "That file isn't a Forester: Reckoning save.";
});
// (the version, under the title)
{ const v = document.getElementById("verNum"); if (v && CHANGELOG[0]) v.textContent = `Version ${CHANGELOG[0].v}`; }
// (how many play: the desktop game, a few seconds after it starts, says hello to the server with a random number it
//  made for itself the first time — nothing else about the computer or the player — with its version, its platform and
//  whether it's the full game. Only the app itself: not the tests, not a page in a browser. See server/stats.cjs)
if (location.protocol === "app:") setTimeout(() => {
  try {
    let id = localStorage.getItem("reckoning.anon.id");
    if (!/^[0-9a-f]{16}$/.test(id || "")) { id = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, "0")).join(""); localStorage.setItem("reckoning.anon.id", id); }
    const p = /Mac/i.test(navigator.userAgent) ? "mac" : /Win/i.test(navigator.userAgent) ? "win" : "web";
    fetch(`${SHOP.server}/hello?i=${id}&v=${encodeURIComponent(CHANGELOG[0] ? CHANGELOG[0].v : "?")}&p=${p}&f=${full() ? 1 : 0}`, { mode: "no-cors", cache: "no-store" }).catch(() => {});
  } catch (e) {}
}, 5000);
// (and how long it is played: each second counts only while a game is open (not the title screen, not paused), the
//  window in front and the player at it: a key, the mouse, a touch or a pad's button in the last minute. Every sixty
//  such seconds a beat goes with the same number, a minute played. Left open behind something else, or walked away
//  from, it isn't counted. Only minutes, nothing about the game itself. See server/stats.cjs)
const PLAYTIME = { s: 0, at: Date.now() };
for (const e of ["keydown", "mousedown", "mousemove", "wheel", "pointerdown", "touchstart"]) addEventListener(e, () => { PLAYTIME.at = Date.now(); }, { passive: true, capture: true });
if (location.protocol === "app:") setInterval(() => {
  try {
    if (navigator.getGamepads && [...navigator.getGamepads()].some(p => p && p.buttons.some(b => b.pressed))) PLAYTIME.at = Date.now();
    if (G.mode !== "play" || document.hidden || !document.hasFocus() || Date.now() - PLAYTIME.at > 60e3) return;
    if (++PLAYTIME.s < 60) return; PLAYTIME.s = 0;
    try { localStorage.setItem("reckoning.minutes", String((+localStorage.getItem("reckoning.minutes") || 0) + 1)); } catch (e) {}   /* (kept here only: for the one ask below) */
    const id = localStorage.getItem("reckoning.anon.id"); if (!/^[0-9a-f]{16}$/.test(id || "")) return;
    fetch(`${SHOP.server}/play?g=reckoning&i=${id}`, { mode: "no-cors", cache: "no-store" }).catch(() => {});
  } catch (e) {}
}, 1000);
function buildChapters() {
  const s = loadSave() || {}, u = s.unlocked || 1;
  const list = $("chapterList");
  list.innerHTML = "";
  for (const c of STORY_ORDER.map(n => chapterOf(n))) {
    if (storyRank(c.n) > storyRank(u)) continue;             // what you have not reached yet is not shown at all
    const b = document.createElement("button");
    b.className = "chapter";
    b.innerHTML = `<span class="ch-n">${chapterNumeral(c.n)}</span><span class="ch-t">${c.title}</span><span class="ch-k">${c.kicker}</span>`;
    b.onclick = () => { G.who = s.who || "brother"; if (c.n === 6 && s.clearing && s.clearing.done) writeSave({ clearing: {} }); play(c.n); };
    list.appendChild(b);
  }
}

// ---- inventory (T) ----
const ICON = {
  hide: "art/item_hide.png", pack1: "art/item_pack.png", pack2: "art/item_pack.png", pack3: "art/item_pack.png",
  key: "art/item_key.png", blackberries: "art/item_blackberries.png", ledger: "art/item_ledger.png", door: "art/item_door.png", spade: "art/item_spade.png", stone: "art/item_stone.png", iron: "art/item_ironbar.png", ore: "art/item_stone.png", tools: "art/item_axe.png", planks: "art/item_planks.png", bricks: "art/item_bricks.png", bread: "art/item_bread.png", coin: "art/item_coin.png", cart: "../assets/sprites/items/wheat.png", meat: "art/item_meat.png", venison: "art/item_meat.png", hare: "art/item_meat.png", boar: "art/item_meat.png", fish: "art/item_fish.png", mushrooms: "art/item_mushrooms.png", dish: "art/item_cookedmeat.png", cookedmeat: "art/item_cookedmeat.png", map: "art/item_map.png", bow: "art/item_bow.png", arrows: "art/item_arrows.png", seeds: "../assets/sprites/items/seeds.png", well: "../assets/sprites/items/well.png", church: "../assets/sprites/items/church.png", townhall: "../assets/sprites/items/townhall.png", jail: "../assets/sprites/items/jail.png", hospital: "../assets/sprites/items/hospital.png", stable: "../assets/sprites/items/stable.png", shrine: "../assets/sprites/items/shrine.png", newsstand: "../assets/sprites/items/newsstand.png",
  hammer1: "../assets/sprites/items/tool_stone.png", hammer2: "../assets/sprites/items/tool_stone.png", hammer3: "../assets/sprites/items/tool_bronze.png", hammer4: "../assets/sprites/items/tool_bronze.png", hammer5: "art/item_axe.png",
  sword1: "../assets/sprites/items/weapon_stone.png", sword3: "../assets/sprites/items/weapon_bronze.png", sword4: "../assets/sprites/items/weapon_bronze.png", sword5: "art/item_sword.png",
  pick5: "art/item_pick5.png", tinore: "../assets/sprites/items/tin_ore.png", tin: "../assets/sprites/items/tin.png", bronze: "../assets/sprites/items/bronze.png",
  pick1: "art/item_pick1.png", pick2: "art/item_pick2.png", pick3: "art/item_pick3.png", pick4: "art/item_pick4.png",
  copperore: "../assets/sprites/items/copper_ore.png", ironore: "../assets/sprites/items/iron_ore.png", copper: "../assets/sprites/items/copper.png", ironbar: "art/item_ironbar.png",
  axe: "art/item_axe.png", weapon: "art/item_sword.png", logs: "art/item_logs.png", cabin: "../assets/sprites/buildings/log_cabin_32.png",
};
G.icons = ICON;   // (the item and building pictures, for the other screens that show them: Frontier's plans)
// rye (the grain, threshed, by the sack) drawn here as a sheaf, so it isn't mistaken for the seed corn
ICON.rye = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d");
  x.lineCap = "round";
  for (let i = -5; i <= 5; i++) { const a = i * 0.075; x.strokeStyle = "#c9a85a"; x.lineWidth = 2.2; x.beginPath(); x.moveTo(32 + i * 0.6, 58); x.lineTo(32 + Math.sin(a) * 34, 58 - Math.cos(a) * 34); x.stroke();
    x.fillStyle = "#a8823e"; x.save(); x.translate(32 + Math.sin(a) * 38, 58 - Math.cos(a) * 38); x.rotate(a); x.beginPath(); x.ellipse(0, 0, 2.6, 7, 0, 0, Math.PI * 2); x.fill(); x.restore(); }
  x.strokeStyle = "#7a5a2a"; x.lineWidth = 4; x.beginPath(); x.moveTo(25, 44); x.lineTo(39, 44); x.stroke();
  return c.toDataURL(); })();
ICON.seed = ICON.seed || ICON.seeds;
// the musket's picture, drawn here: a walnut stock and a long dark barrel, slanting
ICON.musket = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d");
  x.translate(32, 32); x.rotate(-0.62); x.fillStyle = "#5a3820"; x.fillRect(-28, -3, 26, 7); x.beginPath(); x.moveTo(-28, -3); x.lineTo(-34, -6); x.lineTo(-34, 9); x.lineTo(-28, 4); x.fill();
  x.fillStyle = "#3a3c40"; x.fillRect(-4, -2, 36, 4); x.fillStyle = "#b08a3a"; x.fillRect(8, -3, 2, 6); x.fillRect(-35, -6, 2, 15); x.fillStyle = "#2a2a2c"; x.fillRect(-10, -6, 5, 4);
  return c.toDataURL(); })();
// the pistol's: a short barrel, and the stock dropping steeply to a brass pommel
ICON.pistol = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d");
  x.translate(30, 30); x.rotate(-0.25); x.fillStyle = "#3a3c40"; x.fillRect(-6, -6, 34, 5); x.fillStyle = "#5a3820"; x.fillRect(-10, -3, 30, 5);
  x.beginPath(); x.moveTo(-10, -3); x.lineTo(-2, 2); x.lineTo(-12, 22); x.lineTo(-22, 18); x.closePath(); x.fill();
  x.fillStyle = "#b08a3a"; x.beginPath(); x.ellipse(-18, 21, 6, 5, 0.4, 0, Math.PI * 2); x.fill(); x.fillRect(26, -7, 3, 7);
  x.strokeStyle = "#b08a3a"; x.lineWidth = 1.6; x.beginPath(); x.arc(-1, 5, 4, 0, Math.PI); x.stroke();
  x.fillStyle = "#2a2a2c"; x.fillRect(-9, -9, 5, 4); return c.toDataURL(); })();
// a battle axe (a bearded head, broad and dark, on a long haft) and a spear (a leaf-shaped head on an ash shaft)
ICON.battleaxe = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d");
  x.translate(32, 32); x.rotate(0.75); x.fillStyle = "#6a4a2a"; x.fillRect(-2.5, -28, 5, 58); x.fillStyle = "#3a3c40";
  x.beginPath(); x.moveTo(2, -24); x.quadraticCurveTo(22, -26, 20, -6); x.quadraticCurveTo(12, -12, 2, -8); x.closePath(); x.fill();
  x.beginPath(); x.moveTo(-2, -22); x.lineTo(-11, -18); x.lineTo(-2, -13); x.fill(); x.fillStyle = "#9aa0a8"; x.fillRect(16, -22, 3, 14);
  return c.toDataURL(); })();
ICON.spear = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d");
  x.translate(32, 32); x.rotate(0.78); x.fillStyle = "#8a6a44"; x.fillRect(-1.8, -14, 3.6, 46); x.fillStyle = "#3a3c40"; x.fillRect(-3, -15, 6, 4);
  x.fillStyle = "#9aa0a8"; x.beginPath(); x.moveTo(0, -31); x.quadraticCurveTo(7, -22, 0, -12); x.quadraticCurveTo(-7, -22, 0, -31); x.fill();
  return c.toDataURL(); })();
// the crossbow's picture, and its bolts', drawn here too
ICON.crossbow = ICON.crossbow5 = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d");
  x.translate(32, 34); x.rotate(-0.7); x.fillStyle = "#6a4428"; x.fillRect(-26, -3, 46, 6); x.fillRect(-30, -5, 8, 10);
  x.strokeStyle = "#8a8e96"; x.lineWidth = 3.2; x.beginPath(); x.moveTo(14, -20); x.quadraticCurveTo(24, 0, 14, 20); x.stroke();
  x.strokeStyle = "#e8e0c8"; x.lineWidth = 1; x.beginPath(); x.moveTo(14, -20); x.lineTo(2, 0); x.lineTo(14, 20); x.stroke();
  x.fillStyle = "#3a3c40"; x.fillRect(-6, 3, 3, 7); return c.toDataURL(); })();
// the fishing rod: a long, slender rod of hazel slanting up, its joints whipped dark, the line hanging from its top with
// a hook and a worm on it — no float, no reel
ICON.rod = ICON.rod1 = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d");
  x.lineCap = "round";
  const seg = (x0, y0, x1, y1, w, col) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); };
  seg(6, 60, 20, 44, 4.2, "#4a2e1a"); seg(20, 44, 32, 30, 3.2, "#9a7a4e"); seg(32, 30, 43, 17, 2.4, "#9a7a4e"); seg(43, 17, 54, 5, 1.5, "#a8885a");
  for (const [jx, jy] of [[20, 44], [32, 30], [43, 17]]) { x.fillStyle = "#2a1c10"; x.beginPath(); x.arc(jx, jy, 2.1, 0, Math.PI * 2); x.fill(); }
  x.strokeStyle = "rgba(225,215,190,0.95)"; x.lineWidth = 1; x.beginPath(); x.moveTo(54, 5); x.quadraticCurveTo(57, 24, 55, 46); x.stroke();
  x.strokeStyle = "#7a7e84"; x.lineWidth = 1.4; x.beginPath(); x.arc(53, 49, 3, -0.3, Math.PI * 0.9); x.stroke();
  x.fillStyle = "#c07a70"; x.beginPath(); x.ellipse(51, 52, 1.6, 3.2, 0.5, 0, Math.PI * 2); x.fill();
  return c.toDataURL(); })();
// the canteen: a little wooden keg on its cord
ICON.canteen = ICON.canteen1 = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d");
  x.strokeStyle = "#3a2a1a"; x.lineWidth = 2.5; x.beginPath(); x.moveTo(18, 22); x.quadraticCurveTo(32, 2, 46, 22); x.stroke();
  x.fillStyle = "#8a6038"; x.beginPath(); x.ellipse(32, 38, 17, 15, 0, 0, Math.PI * 2); x.fill();
  x.strokeStyle = "#3a3c40"; x.lineWidth = 2.6; for (const dx of [-9, 9]) { x.beginPath(); x.ellipse(32 + dx, 38, 3, 15, 0, 0, Math.PI * 2); x.stroke(); }
  x.fillStyle = "#5a3a20"; x.fillRect(29, 18, 6, 7); x.fillStyle = "#c8a878"; x.fillRect(30, 15, 4, 4); return c.toDataURL(); })();
// leather: a tanned skin, folded; and a buff coat
ICON.leather = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d");
  x.fillStyle = "#7a4e2c"; x.beginPath(); x.moveTo(12, 20); x.lineTo(28, 14); x.lineTo(50, 18); x.lineTo(54, 40); x.lineTo(40, 50); x.lineTo(16, 46); x.closePath(); x.fill();
  x.fillStyle = "#9a6a40"; x.beginPath(); x.moveTo(12, 20); x.lineTo(28, 14); x.lineTo(50, 18); x.lineTo(30, 28); x.closePath(); x.fill();
  x.strokeStyle = "#4a2e18"; x.lineWidth = 1.5; x.stroke(); return c.toDataURL(); })();
ICON.coat1 = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d");
  x.fillStyle = "#c8a46a"; x.beginPath(); x.moveTo(22, 10); x.lineTo(42, 10); x.lineTo(54, 20); x.lineTo(48, 30); x.lineTo(44, 26); x.lineTo(44, 56); x.lineTo(20, 56); x.lineTo(20, 26); x.lineTo(16, 30); x.lineTo(10, 20); x.closePath(); x.fill();
  x.strokeStyle = "#6a4a28"; x.lineWidth = 1.6; x.stroke(); x.beginPath(); x.moveTo(32, 12); x.lineTo(32, 56); x.stroke();
  x.fillStyle = "#6a4a28"; for (let i = 0; i < 4; i++) x.fillRect(29, 20 + i * 9, 6, 2); return c.toDataURL(); })();
ICON.canteen2 = ICON.leather;
ICON.bolts = ICON.bolts0 = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d");
  for (let i = 0; i < 3; i++) { x.save(); x.translate(20 + i * 10, 34); x.rotate(-0.75); x.fillStyle = "#8a6a44"; x.fillRect(-18, -1.6, 30, 3.2); x.fillStyle = "#5a5e66"; x.beginPath(); x.moveTo(12, -4); x.lineTo(20, 0); x.lineTo(12, 4); x.fill(); x.fillStyle = "#c8c0a8"; x.fillRect(-19, -4, 5, 8); x.restore(); }
  return c.toDataURL(); })();
// (the long arms, the pistol, the battle axe and the dagger: drawn as the other items are, in tools/make_icons.py)
Object.assign(ICON, { musket: "art/item_musket.png", pistol: "art/item_pistol.png", battleaxe: "art/item_battleaxe.png", dagger: "art/item_dagger.png" });
const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let invItems = [], invPieces = [];
const cap1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;
function slot(it, cap) {
  if (!it) return `<div class="mc-slot"></div>`;
  invItems.push(it);
  const i = invItems.length - 1;
  return `<div class="mc-slot${it.dim ? " dim" : ""}" data-i="${i}"><img src="${ICON[it.icon]}" alt="">${it.n != null && it.n !== 1 ? `<span class="mc-n">${esc(it.n)}</span>` : ""}${cap ? `<span class="mc-cap">${esc(cap)}</span>` : ""}${it.wear != null && it.wear < 1 ? `<span class="dur${it.wear < 0.15 ? " low" : ""}"><i style="width:${Math.round(it.wear * 100)}%"></i></span>` : ""}</div>`;
}
// your tools, as things in your pack: each with its own place in the grid
function toolItems() {
  const pl = G.player, tl = G.body && G.body.tools; if (!pl || !tl) return [];
  const T = (k, icon, name, note) => { const t = tl[k] || 0; if (!t) return null; const left = toolLeft(G.body, k), worn = left < 1 ? ` — about ${Math.max(1, Math.round(left * TOOL_LIFE[t]))} strokes left of ${TOOL_LIFE[t]}` : ""; return { key: k, icon, name, note: note + worn, wear: left }; };
  const spadeInPack = (G.pack || []).some(i => i.icon === "spade");
  return [
    pl.hasAxe || pl.axe ? T("axe", "axe", tl.axe >= 3 ? `${cap1(TIER_NAME[tl.axe])} axe` : "Old felling axe", "Fells trees; a better head fells them in fewer strokes.") : null,
    T("pick", "pick" + (tl.pick || 1), `${cap1(TIER_NAME[tl.pick] || "")} pickaxe`, ["", "Breaks the grey stone.", "Breaks copper and tin rock.", "Breaks copper and tin, quicker.", "Breaks iron rock.", "Breaks anything."][tl.pick || 0]),
    G.town && !spadeInPack ? T("spade", "spade", tl.spade >= 3 ? `${cap1(TIER_NAME[tl.spade])} spade` : "Henning's spade", "Digs fields; a better one digs them quicker.") : null,
    T("hammer", "hammer" + (tl.hammer || 1), `${cap1(TIER_NAME[tl.hammer] || "")} hammer`, "Raises buildings quicker."),
    T("sword", "sword" + (tl.sword || 1), `${cap1(TIER_NAME[tl.sword] || "")} sword, your own`, "For the raiders."),
    pl.hasBow ? { key: "bow", icon: "bow", name: pl.bowMade ? "Your hunting bow" : "Henning's old bow", note: "Hold right-click to draw, let go to loose." } : null,
    pl.hasBow ? { key: "arrows", icon: "arrows", name: "Arrows", n: pl.arrows || 0, note: "Pull your misses out of the ground to use them again." } : null,
    tl.rod ? { key: "rod", icon: "rod", name: "Fishing rod", note: "At the water: click to cast, and click again the moment the line is drawn away under." } : null,
    tl.musket ? { key: "musket", icon: "musket", name: "Your musket", note: "Right mouse to raise it to your eye, click to fire. Then it wants loading: six slow seconds of powder, ball and ramrod." } : null,
    tl.crossbow ? { key: "crossbow", icon: "crossbow", name: "Your crossbow", note: "Right-click to aim, click to loose. Slow to span." } : null,
    tl.crossbow ? { key: "bolts", icon: "bolts", name: "Bolts", n: tl.bolts || 0, note: "For the crossbow." } : null,
  ].filter(Boolean);
}
setToolItems(toolItems);
function renderInventory() {
  if (pkDrag) return;
  const pl = G.player, camp = G.camp;
  invItems = [];
  // the two hands: what's in them now — a blade, the pick or the bow, food — and whatever you carry in your arms
  const hands = [null, null], tl0 = G.body && G.body.tools;
  const held = hotbarItems()[selIndex(hotbarItems())];
  if (held) hands[0] = { ...held, use: held.tool === "gun" ? "Right mouse to aim, click to fire" : held.tool === "bow" ? "Hold right-click to draw" : held.tool === "xbow" ? "Right-click to aim, click to loose" : FOOD[held.icon] ? "Click to eat" : "Click to swing" };
  else if (pl.axe) hands[0] = { icon: "axe", name: "Old felling axe", note: "Grey haft, good head.", use: "Click to swing" };
  if (pl.carryN > 0) hands[1] = { icon: "logs", n: pl.carryN, name: "Spruce logs", note: camp ? `Your arms hold ${camp.carryMax}.` : "", use: "Stack them by the cabin" };
  else if (UI.carrying) hands[/ledger/i.test(UI.carrying) ? 0 : 1] = { icon: /ledger/i.test(UI.carrying) ? "ledger" : "logs", name: UI.carrying, note: /ledger/i.test(UI.carrying) ? "The tally of the Baltic grain, for Jakob to sign." : "" };
  let html = `<div class="mc-sec">Hands <span class="mc-hint" style="float:right">your own purse: ${dm(G.body && G.body.purse)} DM</span></div><div class="mc-row hands">${slot(hands[0])}${slot(hands[1])}</div>`;
  // your pack, as a grid: every thing in it takes the room it takes, your tools and the bow among them. Drag a thing
  // to move it; drop it on another to change them over; click food to eat it
  const L = packLayout(G.pack, G.body), tl = G.body && G.body.tools;
  const bag = tl && tl.pack ? ["", "a hide knapsack", "a stitched pack", "a pedlar's frame pack"][tl.pack] : "no knapsack — four hides make one";
  const used = L.pieces.reduce((a, p) => a + p.w * p.h, 0);
  html += `<div class="mc-sec">Your pack <span class="mc-hint" style="float:right">${used} of ${L.W * L.H} squares · ${bag}</span></div>`;
  html += `<div class="pk-grid" id="pkGrid" style="--W:${L.W};--H:${L.H}">`;
  invPieces = [];
  for (const p of L.pieces) {
    invItems.push(p.it); invPieces.push(p); const i = invItems.length - 1;
    html += `<div class="pk-it${p.tool ? " tool" : ""}" data-i="${i}" data-p="${invPieces.length - 1}" style="left:calc(${p.x} * var(--g));top:calc(${p.y} * var(--g));width:calc(${p.w} * var(--g));height:calc(${p.h} * var(--g))"><img src="${ICON[p.it.icon] || ICON.logs}" alt="">${p.n != null && p.n !== 1 ? `<span class="mc-n">${esc(p.n)}</span>` : ""}${p.it.wear != null && p.it.wear < 1 ? `<span class="dur${p.it.wear < 0.15 ? " low" : ""}"><i style="width:${Math.round(p.it.wear * 100)}%"></i></span>` : ""}</div>`;
  }
  html += `</div>`;
  // (what didn't fit: still yours, but it's no place to keep it — make room, or put it in a chest)
  if (L.over.length) {
    html += `<div class="mc-sec">Won't fit <span class="mc-hint" style="float:right">make room in the pack, or put it in a chest</span></div><div class="mc-row">`;
    for (const p of L.over.slice(0, 9)) html += slot(p.it);
    html += `</div>`;
  }
  if (camp) {
    html += `<div class="mc-sec">At the clearing</div><div class="mc-row">`;
    html += slot({ icon: "logs", n: camp.logs, name: "Logs on the stack", note: `${camp.logs} stacked by the cabin.`, dim: camp.logs === 0 });
    html += slot({ icon: "door", name: "Door", note: camp.door ? "Hewn. Crooked, and perfect." : `Hew it at the block: ${camp.doorCost} logs from the stack.`, dim: !camp.door });
    html += slot({ icon: "cabin", n: `${Math.min(camp.logs, camp.cabinCost)}/${camp.cabinCost}`, name: "The cabin", note: `Needs ${camp.cabinCost} logs and the door.`, dim: !(camp.door && camp.logs >= camp.cabinCost) });
    html += `${"<div class=\"mc-slot\"></div>".repeat(6)}</div>`;
  }
  $("invBody").innerHTML = html;
}
function showTip(e) {
  const tip = $("invTip"), el = e.target.closest && e.target.closest(".mc-slot[data-i], .pk-it[data-i]");
  if (!el || pkDrag) { tip.classList.add("hidden"); return; }
  const it = invItems[+el.dataset.i];
  const use = it.use || (FOOD[it.icon] && G.pack.includes(it) ? "Click to eat" : "");
  tip.innerHTML = `${esc(it.name)}${it.note ? `<span class="tip-note">${esc(it.note)}</span>` : ""}${use ? `<span class="tip-use">${esc(use)}</span>` : ""}`;
  tip.classList.remove("hidden");
  tip.style.left = Math.min(e.clientX + 16, innerWidth - tip.offsetWidth - 8) + "px";
  tip.style.top = Math.max(8, e.clientY - 30) + "px";
}
$("inventory").addEventListener("mousemove", showTip);
$("inventory").addEventListener("mouseleave", () => $("invTip").classList.add("hidden"));
// food on you: a click on it in the inventory eats it there and then
$("inventory").addEventListener("click", e => {
  if (pkDrag || performance.now() - pkDropAt < 150) return;
  const el = e.target.closest && e.target.closest(".mc-slot[data-i], .pk-it[data-i]"); if (!el) return;
  const it = invItems[+el.dataset.i];
  if (it && FOOD[it.icon] && G.pack.includes(it)) { eat(it); setTimeout(renderInventory, 50); }
});
// moving things about the pack: take a thing up and it follows the pointer, its outline shown where it would go —
// green where it fits, red where it doesn't; let go and it's there. Let go over one other thing and the two change over
// (if the other fits where the first was). Anywhere it won't go, it goes back
let pkDrag = null, pkDropAt = 0;
$("inventory").addEventListener("pointerdown", e => {
  if (e.button !== 0) return;
  const el = e.target.closest && e.target.closest(".pk-it[data-p]"); if (!el) return;
  const p = invPieces[+el.dataset.p]; if (!p) return;
  const grid = $("pkGrid"), g = grid.getBoundingClientRect(), cell = g.width / (+getComputedStyle(grid).getPropertyValue("--W") || 8);
  const r = el.getBoundingClientRect();
  pkDrag = { p, el, cell, dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY, moved: false, at: null };
  e.preventDefault();
});
addEventListener("pointermove", e => {
  const d = pkDrag; if (!d) return;
  if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5) return;
  const grid = $("pkGrid"); if (!grid) { pkDrag = null; return; }
  if (!d.moved) {
    d.moved = true; d.el.classList.add("lifted"); $("invTip").classList.add("hidden");
    d.shadow = document.createElement("div"); d.shadow.className = "pk-drop"; grid.appendChild(d.shadow);
    window.__foley && window.__foley.packOut(0.25);
  }
  const g = grid.getBoundingClientRect(), left = e.clientX - d.dx, top = e.clientY - d.dy;
  d.el.style.left = (left - g.left) + "px"; d.el.style.top = (top - g.top) + "px";
  const x = Math.round((left - g.left) / d.cell), y = Math.round((top - g.top) / d.cell);
  d.at = [x, y];
  const ok = pkPlace(d.p, x, y, true);
  d.shadow.style.cssText = `left:calc(${x} * var(--g));top:calc(${y} * var(--g));width:calc(${d.p.w} * var(--g));height:calc(${d.p.h} * var(--g))`;
  d.shadow.classList.toggle("bad", !ok);
});
addEventListener("pointerup", () => {
  const d = pkDrag; if (!d) return;
  pkDrag = null;
  if (!d.moved) return;
  pkDropAt = performance.now();
  if (d.at && pkPlace(d.p, d.at[0], d.at[1], false)) window.__foley && window.__foley.packIn(0.25);
  renderInventory();
});
// can piece p go at x, y (try: only ask) — into empty room, or changing places with the one thing that's there
function pkPlace(p, x, y, tryOnly) {
  const L = packLayout(G.pack, G.body), W = L.W, H = L.H;
  if (x < 0 || y < 0 || x + p.w > W || y + p.h > H) return false;
  const me = L.pieces.find(q => q.it === p.it && q.k === p.k && !!q.tool === !!p.tool); if (!me) return false;
  const under = new Set();
  for (let j = y; j < y + p.h; j++) for (let i = x; i < x + p.w; i++) { const o = L.occ[j * W + i]; if (o >= 0 && o !== me.id) under.add(o); }
  const set = (q, qx, qy) => { if (q.tool) (G.body.gridPos || (G.body.gridPos = {}))[q.it.key] = [qx, qy]; else { const a = q.it.pos || (q.it.pos = []); a[q.k] = [qx, qy]; } };
  if (!under.size) { if (!tryOnly) { set(me, x, y); G.body.dirty = true; } return true; }
  if (under.size > 1) return false;
  // a change-over: the other goes where this one was, if it fits there once this one has moved
  const other = L.pieces.find(q => q.id === [...under][0]);
  const occ = L.occ.slice(); const clear = q => { for (let j = q.y; j < q.y + q.h; j++) for (let i = q.x; i < q.x + q.w; i++) occ[j * W + i] = -1; };
  clear(me); clear(other);
  for (let j = y; j < y + p.h; j++) for (let i = x; i < x + p.w; i++) occ[j * W + i] = me.id;
  const ox = me.x, oy = me.y;
  if (ox + other.w > W || oy + other.h > H) return false;
  for (let j = oy; j < oy + other.h; j++) for (let i = ox; i < ox + other.w; i++) if (occ[j * W + i] >= 0) return false;
  if (!tryOnly) { set(me, x, y); set(other, ox, oy); G.body.dirty = true; }
  return true;
}
// ---- the chest in the cabin: nine places, one long row; click a thing to put it in or take it out ----
const CHEST_SLOTS = 9;
// what the stores keep that can be carried: the store's key, the thing in your pack, its name
const STORE_ITEMS = [["rye", "rye", "Rye"], ["seed", "seed", "Rye seed"], ["bread", "bread", "Bread"], ["meat", "cookedmeat", "Roast meat"], ["stone", "stone", "Stone"], ["planks", "planks", "Planks"], ["bricks", "bricks", "Bricks"], ["ore", "ironore", "Iron ore"], ["copperore", "copperore", "Copper ore"], ["tinore", "tinore", "Tin ore"], ["copper", "copper", "Copper"], ["tin", "tin", "Tin"], ["bronze", "bronze", "Bronze"], ["iron", "iron", "Iron"], ["tools", "tools", "Tools"]];
let chestNote = "";
let chestMode = "own";
// (how much room is left in your pack, in squares)
function roomLeft() { const L = packLayout(G.pack, G.body); return L.W * L.H - L.pieces.reduce((a, p) => a + p.w * p.h, 0); }
function renderChest() {
  const box = G.chest || (G.chest = []);
  invItems = [];
  let h = "";
  if (chestMode === "mpstores" && G.mp) {
    // Frontier's store, at the town hall or a woodshed: what the store holds (the server's), and what you carry
    const M = G.mp, st = M.stock || {}, rows = [["wood", "logs", "Logs", st.wood | 0, "In the store. Click to take an armful (six)."], ["stone", "stone", "Stone", st.stone | 0, "In the store. Click to take five."], ["food", "cookedmeat", "Food", st.food | 0, "The settlers' food (the same as the count at the top of the screen). Click to take a meal of it — two."]].filter(r => r[3] > 1 || (r[0] !== "food" && r[3] > 0));
    h += `<div class="mc-sec">The store <span class="mc-hint">click to take · click what you carry to put it in</span></div><div class="mc-row wrap">`;
    h += rows.length ? rows.map(([k, icon, name, n, note]) => slot({ icon, name, n, note }).replace('class="mc-slot', `data-mpstore="${k}" class="mc-slot`)).join("") : `<span class="ch-note">The store is empty.</span>`;
    if (M.carry > 0) h += `</div><div class="mc-sec">In your arms</div><div class="mc-row">` + slot({ icon: "logs", name: "Logs", n: M.carry, note: "Click to stack them in the store." }).replace('class="mc-slot', 'data-mparms="1" class="mc-slot');
  } else if (chestMode === "stores" && G.town) {
    // the settlement's store chest: everything the stores hold, and what you carry to put in
    const S = G.chestS || G.town.S, list = STORE_ITEMS.filter(([k]) => (S[k] || 0) > 0);
    h += `<div class="mc-sec">The settlement's stores <span class="mc-hint">click to take five · click what you carry to put it in</span></div><div class="mc-row wrap">`;
    h += list.length ? list.map(([k, icon, name]) => slot({ icon, name, n: Math.round(S[k] * 10) / 10, note: k === "rye" ? "In the stores. Click to take a sack of twenty-five." : "In the stores. Click to take up to five." }).replace('class="mc-slot', `data-store="${k}" class="mc-slot`)).join("") : `<span class="ch-note">The stores are empty.</span>`;
  } else {
    h += `<div class="mc-sec">Your own chest <span class="mc-hint">yours to keep — or to sell to the traders for your purse</span></div><div class="mc-row">`;
    for (let i = 0; i < CHEST_SLOTS; i++) h += box[i] ? slot(box[i]).replace('class="mc-slot', `data-chest="${i}" class="mc-slot`) : `<div class="mc-slot"></div>`;
  }
  h += `</div><div class="mc-sec">In your pack <span class="mc-hint">${roomLeft()} squares free</span></div><div class="mc-row wrap">`;
  const pack = G.pack;
  for (let i = 0; i < Math.max(9, pack.length); i++) h += pack[i] ? slot(pack[i]).replace('class="mc-slot', `data-pack="${i}" class="mc-slot`) : i < 9 ? `<div class="mc-slot"></div>` : "";
  h += `</div><div class="ch-note">${esc(chestNote)}</div>`;
  $("chestBody").innerHTML = h;
  $("chestTitle").textContent = chestMode === "mpstores" ? "The store" : chestMode === "stores" ? "The store chest" : "Your chest";
}
$("chestBody").addEventListener("click", e => {
  const el = e.target.closest(".mc-slot"); if (!el) return;
  const box = G.chest || (G.chest = []);
  // the same kind of thing goes on the same pile
  const put = (list, it, max) => {
    const same = list.find(x => x && x.icon === it.icon && x.name === it.name && it.n != null);
    if (same) { same.n = (same.n || 1) + (it.n || 1); return true; }
    const free = list.findIndex(x => !x);
    if (free >= 0 && free < max) { list[free] = it; return true; }
    if (list.length < max) { list.push(it); return true; }
    return false;
  };
  // (Frontier: the server's store — asked, and the answer comes back as the pack and the stock)
  if (chestMode === "mpstores" && G.mp) {
    const M = G.mp, id = M.storeAt, PUT = { stone: "stone", fish: "food", meat: "meat", cookedmeat: "roast" };
    if (el.dataset.mpstore) { M.net.send({ t: "storetake", id, k: el.dataset.mpstore, n: el.dataset.mpstore === "stone" ? 5 : 1 }); chestNote = ""; FOLEY.packIn(); }
    else if (el.dataset.mparms) { M.net.send({ t: "storeput", id, k: "wood" }); FOLEY.packOut(); }
    else if (el.dataset.pack != null) { const it = G.pack[+el.dataset.pack]; if (it && PUT[it.icon]) { M.net.send({ t: "storeput", id, k: PUT[it.icon], n: 99 }); FOLEY.packOut(); chestNote = it.icon === "cookedmeat" ? "Put in the store: it feeds the settlers, two to a roast." : "Put in the store."; } else chestNote = "The store doesn't keep that."; }
    setTimeout(renderChest, 150); return;
  }
  if (el.dataset.store != null && G.town) {
    // out of the stores and into your hands: five at a time
    // (rye by the sack of twenty-five; seed only whole)
    const k = el.dataset.store, S = G.chestS || G.town.S, n = Math.floor(Math.min(k === "rye" ? 25 : 5, S[k] || 0)), [, icon, name] = STORE_ITEMS.find(x => x[0] === k);
    if (n > 0) { const got = G.packAdd(icon, n, name); S[k] -= got; G.town.persist(); chestNote = got ? `Took ${got} ${name.toLowerCase()} from the stores.` : "Your pack is full."; if (got) FOLEY.packIn(); }
    renderChest(); return;
  }
  if (el.dataset.pack != null && chestMode === "stores" && G.town) {
    // into the stores, if the stores keep such a thing
    const it = G.pack[+el.dataset.pack], row = it && STORE_ITEMS.find(x => x[1] === it.icon);
    // a dish you cooked goes to feed the settlement: the best are eaten first, and whoever eats one is the happier for it
    if (it && it.icon === "dish") {
      const S = G.chestS || G.town.S; S.feast ??= [];
      for (let i = 0; i < (it.n || 1); i++) S.feast.push({ name: it.base, stars: it.stars });
      G.pack.splice(G.pack.indexOf(it), 1); G.town.persist(); chestNote = `Put in the stores: tomorrow it feeds someone, and ${it.stars >= 3.5 ? "they'll be glad of it" : it.stars >= 2 ? "they'll eat it" : "they'll grumble"}.`; FOLEY.packOut();
      renderChest(); return;
    }
    // (stone, only as much as the stores have room for)
    if (row && row[0] === "stone") {
      const SS = G.chestS || G.town.S, cap = (G.chestS && G.chestView || G.town).stoneCap, room = Math.max(0, cap - (SS.stone || 0)), n = Math.min(room, it.n || 1);
      if (!n) { chestNote = `The stores hold ${cap} stone, and they're full. A grander town hall makes room for more.`; renderChest(); return; }
      SS.stone = (SS.stone || 0) + n; it.n = (it.n || 1) - n; if (!it.n) G.pack.splice(G.pack.indexOf(it), 1); G.town.persist(); chestNote = n < (n + (it.n || 0)) && it.n ? `Put in ${n} — the stores are full of stone now.` : "Put in the stores."; FOLEY.packOut(); renderChest(); return;
    }
    if (row) { const SS = G.chestS || G.town.S; SS[row[0]] = (SS[row[0]] || 0) + (it.n || 1); G.pack.splice(G.pack.indexOf(it), 1); G.town.persist(); chestNote = `Put in the stores.`; FOLEY.packOut(); }
    else chestNote = "The stores don't keep that.";
    renderChest(); return;
  }
  if (el.dataset.pack != null) {
    const it = G.pack[+el.dataset.pack]; if (!it) return;
    if (it.icon === "key" || it.icon === "map") { chestNote = "You keep that on you."; renderChest(); return; }
    if (put(box, it, CHEST_SLOTS)) { G.pack.splice(G.pack.indexOf(it), 1); chestNote = ""; FOLEY.packOut(); }
    else chestNote = "The chest is full.";
  } else if (el.dataset.chest != null) {
    const i = +el.dataset.chest, it = box[i]; if (!it) return;
    if (roomFor(G.pack, G.body, it.icon) < (it.n || 1)) { chestNote = "Your pack hasn't room for all of that."; renderChest(); return; }
    box[i] = null;
    const same = G.pack.find(x => x.icon === it.icon && x.name === it.name && it.n != null);
    if (same) same.n = (same.n || 1) + (it.n || 1); else { delete it.pos; G.pack.push(it); }
    chestNote = ""; FOLEY.packIn();
  }
  writeSave({ chest: box.map(x => x || null) });
  renderChest();
});
G.chestOpen = () => overlay === "chest";
G.renderChest = () => { if (overlay === "chest") renderChest(); };
G.openChest = (mode = "own") => {
  if (G.guide && G.town) G.guide(mode === "own" ? "chest" : "stores");
  chestMode = mode; chestNote = ""; if (mode !== "stores") G.chestS = null; { const F = window.__foley; if (mode === "stores") AUDIO.door && AUDIO.door(true, 0.2); else F && F.strike && F.strike("chestOpen", null, 0.6); } showOverlay("chest", true); renderChest();
  // (the first time: whose chest this is)
  if (mode === "own" && !G._toldOwnChest) { G._toldOwnChest = true; UI.hint("This chest is yours, not the settlement's. What you put in it you can sell to Henning or the pedlar — the DM goes in your own purse. The settlement's things are in its store chest.", 8); }
};
// ---- tools, made at the chopping block: logs from the stack, the rest from what you carry ----
const packN = k => (G.pack.find(i => i.icon === k) || {}).n || 0;
// what the settlement's stores hold of a thing (logs are the stack; iron ore is "ore" in the stores)
// (made at a settlement's own chopping block out in the forest: from that settlement's stores)
const craftStores = () => G.craftS || (G.town && G.town.S);
const storeN = k => craftStores() ? (craftStores()[k === "logs" ? "store" : k === "ironore" ? "ore" : k] || 0) : 0;
const haveFor = (k, n) => k === "logs" ? storeN(k) >= n : packN(k) + storeN(k) >= n;
// metal is only worked at a forge: copper, bronze and iron recipes are shown once there is one
const METALS = ["copper", "tin", "bronze", "iron"];
const craftUnlocked = r => !Object.keys(r.cost).some(k => METALS.includes(k)) || !!(G.town && G.town.has && G.town.has("forge"));
function renderCraft() {
  const tl = G.body.tools;
  // every making you could reach with what's built: better than what you have, its metal workable here; the ones
  // short of something shown with what's missing
  const rows = [], later = [];
  TOOL_RECIPES.forEach((r, i) => {
    if (!r.item && r.tier <= (tl[r.tool] || 0)) return;
    if (r.tool === "bow" && G.player.hasBow) return;
    if (r.tool === "arrows" && !G.player.hasBow) return;
    if (!craftUnlocked(r)) { later.push(r); return; }
    const short = Object.entries(r.cost).filter(([k, n]) => !haveFor(k, n));
    const cost = Object.entries(r.cost).map(([k, n]) => { const lack = short.some(([x]) => x === k); return `<span class="${lack ? "cr-lack" : ""}">${n} ${k === "logs" ? (n === 1 ? "log" : "logs") + " from the stack" : ITEM[k].name.toLowerCase() + (n > 1 && k === "hide" ? "s" : "")}${lack ? ` (have ${k === "logs" ? storeN(k) : packN(k) + storeN(k)})` : ""}</span>`; }).join(", ");
    const icon = r.tool === "rod" ? ICON.rod : r.tool === "bow" ? ICON.bow : r.tool === "arrows" ? ICON.arrows : r.tool === "axe" ? ICON.axe : r.tool === "spade" ? ICON.spade : ICON[r.tool + r.tier] || ICON.logs;
    const ok = !short.length;
    rows.push([ok ? 0 : 1, r.tool, r.tier, `<div class="cr-row${ok ? "" : " cr-short"}"><img src="${icon}" alt=""><div><div class="sk-name">${r.name}</div><div class="sk-does">${r.note}</div><div class="cr-cost">${cost}</div></div>
      <button class="btn primary" data-r="${i}"${ok ? "" : " disabled"}>${ok ? "Make" : "Need more"}</button></div>`]);
  });
  rows.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]) || a[2] - b[2]);
  const lockNote = later.length ? `<p class="cr-none">Copper, bronze and iron tools are made at a forge — build one, and ${later.length} more recipe${later.length > 1 ? "s" : ""} open up.</p>` : "";
  $("craftBody").innerHTML = `<div class="sk-sub">What you can make here. Stone from the grey rocks; copper, tin and iron broken with a good enough pick and smelted at a forge; bronze cast there from copper and tin.</div>${rows.map(r => r[3]).join("") || `<p class="cr-none">You have the best of everything you can make here.</p>`}${lockNote}`;
}
$("craftBody").addEventListener("click", e => {
  const b = e.target.closest("button[data-r]"); if (!b || b.disabled) return;
  const r = TOOL_RECIPES[+b.dataset.r];
  if (!craftUnlocked(r) || !Object.entries(r.cost).every(([k, n]) => haveFor(k, n))) return;
  for (const [k, n] of Object.entries(r.cost)) {
    if (k === "logs") { craftStores().store -= n; G.town.showStore && G.town.showStore(); G.town.persist(); }
    else {
      // what you carry first, then the stores
      const it = G.pack.find(i => i.icon === k), fromPack = Math.min(n, it ? it.n : 0);
      if (it) { it.n -= fromPack; if (it.n <= 0) G.pack.splice(G.pack.indexOf(it), 1); }
      if (n > fromPack) { const key = k === "ironore" ? "ore" : k; craftStores()[key] -= n - fromPack; G.town.persist(); }
    }
  }
  // (the bow and its arrows are kept as the story's bow is: on you, and in the save)
  if (r.tool === "bow") { G.player.hasBow = true; G.player.bowMade = true; G.player.arrows = G.player.arrows || 0; if (G.world) G.world.huntOpen = true; if (!G.mp || G.mp.ownSave) writeSave({ bow: true }); }
  else if (r.tool === "arrows") G.player.arrows = (G.player.arrows || 0) + r.item;
  else if (r.item) G.body.tools[r.tool] = (G.body.tools[r.tool] || 0) + r.item; else G.body.tools[r.tool] = r.tier;
  G.body.dirty = true;
  // the new one in your hands
  if (r.tool === "crossbow") G.player.showXbow(true); else if (r.tool === "bolts") {} else if (r.tool === "pick") G.player.wield("pick"); else if (r.tool === "sword") G.player.wield("sword"); else if (G.player.axe && (G.player.blade || "axe") === "axe") { G.player.giveAxe(false); G.player.giveAxe(true); }
  G.player.workFor && G.player.workFor("hammer", 1.6);
  UI.hint(`${r.name} made.`, 3);
  // (heard as the making is: hides laced into a pack, a stone or metal head knocked onto its haft, a wooden thing whittled
  //  with the knife — not a chime)
  { const F = window.__foley, metal = Object.keys(r.cost).some(k => ["stone", "copper", "bronze", "iron"].includes(k));
    if (r.tool === "pack" && window.__sfxRec && window.__foresterBus) window.__sfxRec("leather", window.__foresterBus, 0.17) || UISFX.craft();
    else if (F && F.strike) F.strike(metal ? "hammer" : "whittle", null, metal ? 0.5 : 0.4);
    else UISFX.craft(); }
  G.emitCraft && G.emitCraft(r);
  renderCraft();
});
G.openCraft = () => showOverlay("craft", true);
G.openNews = () => showOverlay("paper", true);
// ---- the keys (Tab): all of them in one place, what each does now ----
function renderKeys() {
  const K = (keys, what) => `<div class="kr-k">${keys.map(k => `<kbd>${k}</kbd>`).join(" ")}</div><div>${what}</div>`;
  const sec = t => `<div class="kr-sec">${t}</div>`;
  let h = sec("Moving") + K(["W", "A", "S", "D"], "Walk") + K(["Shift"], "Run") + K(["C"], "Crouch") + K(["Space"], "Jump · move a conversation on") + K(["Q", "E"], "Lean") + K(["Z"], "Hold to look closer") + K(["M"], "Lock or free the mouse");
  h += sec("Doing") + K(["F"], "Take, open, talk — hold it for work that takes time · close a menu") + K(["Left click"], "Swing what you hold — the way you look is the way it comes") + K(["Right click"], "Draw the bow · raise your guard") + K(["R"], "Load the musket or pistol · wind the crossbow") + K(["1", "–", "9"], "Take out a tool · eat food in that slot");
  h += sec("Seeing") + K(["J"], "The map") + K(["T"], "Inventory") + K(["P"], "Skills") + K(["H"], "The guide: how everything works") + K([";"], "Free camera — fly the view loose, ; again to come back") + K(["X"], "Get down off your horse") + K(["Tab"], "These keys");
  if (G.town) h += sec("The settlement") + K(["B"], "Plans — what you can build") + K(["V"], "Inspect a building: upkeep, mend, rebuild, pull down") + K(["G"], "Government: the nation, research, people, faith, Europe, ambitions");
  h += sec("") + K(["Esc"], "Pause");
  $("keysBody").innerHTML = `<div class="kr-grid">${h}</div>`;
}
// the inventory's and the skills' little tabs: from one to the other
for (const b of document.querySelectorAll(".mc-links button")) b.onclick = () => showOverlay(b.dataset.go, true);
// ---- skills (P): each from 1 to 100, and what the next level wants ----
function renderSkills() {
  const b = G.body; if (!b) return;
  const rows = BODY_SKILLS.map(sk => {
    const v = b.skills[sk.id], max = v.lv >= SKILL_MAX, k = max ? 1 : v.xp / xpFor(v.lv);
    return `<div class="sk-row"><div class="sk-name">${sk.name}</div><div class="sk-lv">${v.lv}<small> / ${SKILL_MAX}</small></div>
      <div class="sk-bar"><div style="width:${Math.round(k * 100)}%"></div></div>
      <div class="sk-does">${sk.does}</div><div class="sk-grows">${max ? "As good as anyone has ever been." : sk.grows}</div></div>`;
  }).join("");
  $("skillsBody").innerHTML = `<div class="sk-sub">You grow better at what you do. Hunger: ${Math.round(b.hunger * 100)}% fed.</div>${rows}`;
}
// ---- overlays (inventory, map): one at a time; the cursor comes back and you stand still ----
let overlay = null, overlayTimer = 0;
// (a menu open holds you still by a lock of its own: closing it can't undo a scene's hold that began while it was open —
//  it used to put back whatever was there when it opened, and you could walk about in the middle of a scene at the fire)
{ let scene = !!G.lockMove; G.menuLock = false; Object.defineProperty(G, "lockMove", { configurable: true, get() { return scene || this.menuLock; }, set(v) { scene = !!v; } }); }
const OVERLAYS = {
  chest: { open: () => renderChest(), tick: () => {}, every: 1000 },
  craft: { open: () => renderCraft(), tick: () => renderCraft(), every: 700 },
  paper: { open: () => { renderNews($("paperBody"), G.town); $("paperBody").scrollTop = 0; }, tick: () => {}, every: 5000 },
  keysRef: { open: () => renderKeys(), tick: () => {}, every: 2000 },
  guideBook: { open: () => renderGuide(), tick: () => {}, every: 5000 },
  skills: { open: () => renderSkills(), tick: () => renderSkills(), every: 500 },
  inventory: { open: () => renderInventory(), tick: () => renderInventory(), every: 300, close: () => $("invTip").classList.add("hidden") },
  bigmap: { open: () => { G.mapView = { zoom: 1, ox: 0, oz: 0 }; G.mapOpen = true; if (G.mapUsed) G.mapUsed.opened = true; renderBigMap(); }, tick: () => renderBigMap(), every: 250, close: () => { G.mapOpen = false; growReset(); } },
  buildmenu: { open: () => renderPlans(), tick: () => renderPlans(), every: 500 },
  trade: { open: () => renderTrade(), tick: () => renderTrade(), every: 400 },
  gov: { open: () => renderGov(true), tick: () => renderGov(false), every: 500 },
  lord: { open: () => lordScreen(lordCamp), tick: () => lordTick(), every: 500 },
  inspect: { open: () => { inspArmed = false; renderInspect(); }, tick: () => renderInspect(), every: 400, close: () => { inspB = null; } },
};
function showOverlay(id, on) {
  if (on && overlay && overlay !== id) showOverlay(overlay, false);
  const open = overlay === id;
  if (on === open) return;
  const o = OVERLAYS[id];
  UI.show(id, on);
  clearInterval(overlayTimer);
  if (on) {
    overlay = id; UISFX.open();
    o.open(); overlayTimer = setInterval(o.tick, o.every);
    if (document.pointerLockElement) { freeMouse = true; document.exitPointerLock(); }
    setFreeLook(false);
    G.menuLock = true;
  } else {
    // (a chest's lid let fall as it's left; the rest, the menus' own close)
    if (overlay === "chest" && chestMode !== "stores") { const F = window.__foley; F && F.strike && F.strike("chestShut", null, 0.55); } else UISFX.close();
    overlay = null;
    o.close && o.close();
    G.menuLock = false;
    if (G.mode === "play") lock();
  }
}
// ---- a building up close (V): what it is, who works it, what it costs to keep; rebuild it, or pull it down ----
let inspB = null, inspArmed = false, inspSig = "";
function renderInspect() {
  const t = G.town, b = inspB;
  if (!t || !b || !t.S.buildings.includes(b)) { if (overlay === "inspect") showOverlay("inspect", false); return; }
  const def = TOWN_BUILDINGS[b.type], S = t.S;
  const style = b.type === "field" || b.type === "path" ? null : (b.tier || 1) > 1 ? UPGRADES[b.tier].style : "logs, as the forest gives them";
  const works = Object.entries(WORKS).filter(([, w]) => w.at === b.type).map(([j]) => j).concat(b.type === "bakery" ? ["baker"] : b.type === "field" ? ["farmer"] : []);
  const who = S.people.filter(p => works.includes(p.job)).map(p => p.name);
  const keep = t.upkeepOf(b);
  const rows = [
    ["What it is", esc(def.note || "")],
    b.done ? (style ? ["Built in", esc(style)] : null) : ["Building", `not finished — ${b.logs || 0} of ${def.cost} logs${Object.keys(def.mats || {}).length ? `, and ${esc(t.costText(def.mats))}` : ""}`],
    b.type === "field" ? ["The rye", b.sown ? ((b.growth ?? 1) >= 3 ? "ripe — reap it" : "growing") : `${b.dug || 0} of 3 strips dug`] : null,
    b.type === "cabin" && b.done ? ["Sleeps", `${t.sleeps(b)}${(b.tier || 1) < 2 ? " — three, rebuilt as a house" : ""}`] : null,
    def.wall ? ["Stands", b.broken ? '<span class="warn">broken through — a way in for anyone, until it is mended</span>' : `${b.hp ?? def.hp} of ${def.hp}${def.wall === "gate" ? (b.open ? " · open" : " · shut") : ""}`] : null,
    (b.type === "church" || b.type === "shrine") && b.done ? ["Dedicated to", esc(FAITHS[b.faith || "lutheran"].name) + ` — ${b.type === "church" ? FAITHS[b.faith || "lutheran"].house : FAITHS[b.faith || "lutheran"].shrine}`] : null,
    b.type === "woodshed" && b.done ? ["Holds", `${SHED_BAYS[b.bays || 1].holds} logs in ${(b.bays || 1) === 1 ? "one bay" : (b.bays === 2 ? "two bays" : "three bays")} (the store holds ${t.storeCap} in all)`] : null,
    works.length ? ["Who works here", who.length ? esc(who.join(", ")) : '<span class="warn">no one — set someone to it (F by them)</span>'] : null,
    ["Upkeep", keep ? `${keep === 0.5 ? "½" : keep} DM a day${t.untended ? ' <span class="warn">— unpaid today: it stands idle</span>' : ""}` : "nothing — once it stands, it stands"],
  ].filter(Boolean);
  // the two things to do with it
  const acts = [];
  if (t.canEnlarge && t.canEnlarge(b)) {
    const u = SHED_BAYS[(b.bays || 1) + 1], room = t.enlargeRoom(b), can = !room && t.afford(u.mats, true);
    acts.push(`<button data-act="bay"${can ? "" : " disabled"}>Build on ${esc(u.name)} — holds ${u.holds} logs<span class="sub">${esc(t.costText(u.mats))}${room ? ` — no room: ${esc(room)}` : !can ? ` — ${esc(t.short(u.mats, true))} short` : ""}</span></button>`);
  }
  if (t.canUpgrade(b)) {
    const u = UPGRADES[(b.tier || 1) + 1], need = u.needs && u.needs(t), can = !need && t.afford(u.mats, true);
    acts.push(`<button data-act="up"${can ? "" : " disabled"}>Rebuild in ${esc(u.style.split(",")[0])}<span class="sub">${esc(t.costText(u.mats))}${need ? ` — first, ${esc(need)}` : !can ? ` — ${esc(t.short(u.mats, true))} short` : ""}</span></button>`);
  } else if (def.wall) {
    if (b.broken || (b.hp ?? def.hp) < def.hp) { const c = t.repairCost(b), can = t.afford(c, true); acts.push(`<button data-act="mend"${can ? "" : " disabled"}>Mend it<span class="sub">${esc(t.costText(c))}${can ? "" : ` — ${esc(t.short(c, true))} short`}</span></button>`); }
  } else if (b.done && b.type !== "field" && b.type !== "path") acts.push(`<button disabled>Rebuild<span class="sub">${(b.tier || 1) >= 4 ? "built as well as it can be" : "this kind isn't rebuilt"}</span></button>`);
  const back = t.refundOf(b);
  acts.push(`<button data-act="down" class="danger${inspArmed ? " armed" : ""}">${inspArmed ? "Click again to pull it down" : b.done ? "Dismantle" : "Give up the site"}<span class="sub">${Object.keys(back).length ? `back in the stores: ${esc(t.costText(back))}` : "nothing comes back"}${b.type === "woodshed" && b.done ? " — logs past what the stack holds are lost" : ""}${b.type === "cabin" && b.done ? " — whoever sleeps there loses their bed" : ""}</span></button>`);
  const sig = JSON.stringify([rows, acts]);
  if (sig === inspSig) return;
  inspSig = sig;
  $("inspTitle").textContent = t.nameOf(b) + ((b.tier || 1) > 1 ? ` — ${UPGRADES[b.tier].style.split(",")[0]}` : "");
  $("inspBody").innerHTML = `<div class="insp-rows">${rows.map(([k, v]) => `<span class="k">${k}</span><span>${v}</span>`).join("")}</div>`;
  $("inspActs").innerHTML = acts.join("");
}
$("inspActs").addEventListener("click", e => {
  const bt = e.target.closest("button[data-act]"); if (!bt || bt.disabled) return;
  const t = G.town, b = inspB; if (!t || !b) return;
  if (bt.dataset.act === "mend") { const msg = t.repair(b); if (msg) UI.hint(msg, 3); inspSig = ""; renderInspect(); return; }
  if (bt.dataset.act === "up") { if (t.upgrade(b)) showOverlay("inspect", false); else renderInspect(); }
  if (bt.dataset.act === "bay") { if (t.enlarge(b)) showOverlay("inspect", false); else renderInspect(); }
  if (bt.dataset.act === "down") {
    if (!inspArmed) { inspArmed = true; inspSig = ""; renderInspect(); return; }
    t.dismantle(b); showOverlay("inspect", false);
  }
});
function showInventory(on) { showOverlay("inventory", on); }
G.showInventory = showInventory;

// ---- the plans (B): what the settlement can build, when there is a settlement ----
function renderPlans() {
  const t = G.town; if (!t) return;
  // inside the cabin, the plans are for what goes in it
  const w = G.world, pl = G.player;
  const inside = w && w.insideCabin && w.insideCabin(pl.pos.x, pl.pos.z);
  $("buildTitle").textContent = inside ? "Furnish the cabin" : "Plans";
  if (inside) {
    const cost = d => [d.logs ? d.logs + " logs" : "", d.rye ? d.rye + " rye" : ""].filter(Boolean).join(", ");
    const home = (t.S.homeTier || 1) < 2 ? (() => { const u = UPGRADES[2], can = t.afford(u.mats, true); return `<button class="plan${can ? "" : " short"}" data-home="1"><img src="${ICON.cabin}" alt=""><span><span class="pn">Rebuild it as a house</span><span class="pd">Timber and plaster inside, boards on the floor — and a kitchen, to cook proper dishes in. Settlers can sleep here then: one for every bed past your own two (three at most).${can ? "" : ` — ${esc(t.short(u.mats, true))} short`}</span></span><span class="pc">${esc(t.costText(u.mats))}</span></button>`; })() : "";
    $("buildList").innerHTML = home + Object.entries(FURNITURE).map(([k, d]) => `<button class="plan${t.canAfford(k) ? "" : " short"}" data-k="${k}"><img src="${d.rye ? ICON.seeds : ICON.logs}" alt=""><span><span class="pn">${esc(d.name)}</span><span class="pd">${esc(d.note)}</span></span><span class="pc">${cost(d)}</span></button>`).join("");
    for (const b of $("buildList").querySelectorAll(".plan")) b.onclick = () => {
      if (b.dataset.home) { if (t.upgradeHome()) showOverlay("buildmenu", false); return; }
      if (!t.canAfford(b.dataset.k)) return; showOverlay("buildmenu", false); t.furnish(b.dataset.k); };
    return;
  }
  // (what hasn't been researched isn't shown at all)
  const list = Object.entries(TOWN_BUILDINGS).filter(([k, d]) => !d.settlers && (!t.unlocked || t.unlocked.has(k)) && !t.gated(k));
  $("buildList").innerHTML = list.map(([k, d]) => t.gated(k) ? `<button class="plan short" data-k="${k}" data-gate="1"><img src="${ICON[d.icon] || ICON.logs}" alt=""><span><span class="pn">${esc(d.name)}</span><span class="pd">${esc(t.researchAdvice(t.gated(k).id, "it"))}.</span></span><span class="pc">locked</span></button>` : `<button class="plan" data-k="${k}"><img src="${ICON[d.icon] || ICON.logs}" alt=""><span><span class="pn">${esc(d.name)}</span><span class="pd">${esc(d.note)}</span></span><span class="pc">${d.path ? "free" : k === "field" ? `1 seed (${t.S.seed != null ? (Math.round(t.S.seed * 10) / 10) : 0})` : d.cost ? [d.cost + " logs", ...Object.entries(d.mats || {}).map(([k, n]) => `${n} ${k}`)].join(", ") : "a spade"}</span></button>`).join("") || `<div class="inv-empty">Nothing to build yet.</div>`;
  for (const b of $("buildList").querySelectorAll(".plan")) b.onclick = () => { if (b.dataset.gate) return; showOverlay("buildmenu", false); G.town.plan(b.dataset.k); };
}
// ---- trading: a list of offers from whoever you're dealing with ----
// Who pays: the treasury (the settlement's money; what's bought goes to the stores, what's sold comes out of them), or
// your own purse (your money; what's bought goes in your pack, what's sold comes out of it). The settlement's own
// purchases — a saw, axe heads for the woodcutters — are the treasury's alone; your own deals, your purse's alone.
let tradeNow = null, tradeMode = "treasury";
const packHas = icon => { const p = G.pack.find(i => i.icon === icon); return p ? p.n || 1 : 0; };
function packTake(icon, n) { const p = G.pack.find(i => i.icon === icon); if (!p) return; p.n = (p.n || 1) - n; if (p.n <= 0) G.pack.splice(G.pack.indexOf(p), 1); }
function asPurse(o) {
  if (tradeMode !== "purse" || o.own) return o;
  if (!o.swap) return { ...o, can: () => false, note: "The settlement's — paid from the treasury.", treasuryOnly: true };
  const { icon, n, price, sell } = o.swap, b = G.body, name = (ITEM[icon] || {}).name || icon;
  return sell
    ? { ...o, note: `Out of your pack — you have ${packHas(icon)} ${name.toLowerCase()}.`, get: `+${price} DM to you`, can: () => packHas(icon) >= n, do: () => { packTake(icon, n); b.purse = (b.purse || 0) + price; b.dirty = true; } }
    : { ...o, note: `${o.note ? o.note + " " : ""}Into your pack.`, get: `${price} DM of yours`, can: () => (b.purse || 0) >= price && roomFor(G.pack, b, icon) >= n,
        do: () => { b.purse -= price; b.dirty = true; G.packAdd(icon, n, name, (ITEM[icon] || {}).note); } };
}
G.openTrade = (title, purse, offers, after) => { tradeNow = { title, purse, offers, after }; showOverlay("trade", true); };
G.closeTrade = () => showOverlay("trade", false);
function renderTrade() {
  const t = tradeNow; if (!t) return;
  $("tradeTitle").textContent = t.title;
  $("tradePurse").textContent = typeof t.purse === "function" ? t.purse() : t.purse && !/DM/.test(t.purse) ? t.purse : G.town ? `${dm(G.town.S.coin)} DM` : "";
  // (the choice of who pays, where there's anything it could matter for)
  const both = t.offers.some(o => o.swap) && G.town;
  const pick = both ? `<div class="trade-pay">Pay from <button data-pay="treasury" class="${tradeMode === "treasury" ? "on" : ""}">the treasury · ${dm(G.town.S.coin)} DM<small>bought goes to the stores</small></button><button data-pay="purse" class="${tradeMode === "purse" ? "on" : ""}">your purse · ${dm(G.body.purse)} DM<small>bought goes in your pack</small></button></div>` : "";
  const offers = t.offers.map(o => both ? asPurse(o) : o);
  $("tradeList").innerHTML = pick + offers.map((o, i) => {
    const done = o.done && o.done(), ok = !done && o.can();
    return `<button class="plan${done ? " owned" : ok ? "" : " short"}" data-i="${i}"><img src="${ICON[o.icon] || (o.label.startsWith("Sell") ? ICON.coin : ICON.cart)}" alt=""><span><span class="pn">${esc(o.label)}${done ? esc(o.doneText ?? " — yours") : ""}</span><span class="pd">${esc(o.note || "")}</span></span><span class="pc">${esc(o.get)}</span></button>`;
  }).join("");
  for (const b of $("tradeList").querySelectorAll(".plan")) b.onclick = () => {
    const o = offers[+b.dataset.i];
    if ((o.done && o.done()) || !o.can()) return;
    o.do(); t.after && t.after(); renderTrade();
  };
  for (const b of $("tradeList").querySelectorAll("[data-pay]")) b.onclick = () => { tradeMode = b.dataset.pay; renderTrade(); };
}
// ---- government (G): the nation, the tech tree, the people ----
// ambitions: the long aims of free play, each with what it asks and what it brings
function govAmbitions(t) {
  const got = t.S.ambitions || {};
  const rows = AMBITIONS.map(a => {
    const d = got[a.id] != null;
    return `<div class="amb${d ? " done" : ""}${a.last ? " last" : ""}"><div class="amb-mark">${d ? "✓" : a.last ? "✠" : "◇"}</div><div><div class="amb-name">${a.name}</div><div class="amb-aim">${a.aim}</div>
      <div class="amb-prog">${d ? `Done, day ${got[a.id] + 1}` : a.progress(t)}</div><div class="amb-rew">${a.reward}</div></div></div>`;
  }).join("");
  return `<div class="gov-head"><span class="gov-name">Ambitions</span><span class="gov-rank">${ambitionsDone(t)} of ${AMBITIONS.length}</span></div>
    <p class="amb-intro">What the settlement might become. Each is looked at every morning; when it is met, it is rewarded. The last is why you came.</p>${rows}`;
}
let govTab = "nation", techTree = "growth", techQuery = "", techHover = null, govKey = "";
for (const b of document.querySelectorAll("#govTabs .gov-tab")) b.onclick = () => { govTab = b.dataset.tab; renderGov(true); };
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
// what a settlement is called, by how many live there and how it is built
function rankOf(t) {
  const pop = t.S.people.length + 2;
  if (t.tierLevel >= 4 && t.has("townhall")) return "City";
  if (t.tierLevel >= 3 && pop >= 8) return "Town";
  if (pop >= 7) return "Village";
  if (pop >= 4) return "Hamlet";
  return "Camp";
}
let govPeopleHtml = "";
// ---- taxes & trade: what you take, and what the settlers may do on their own account ----
function govLaws(t) {
  const S = t.S; S.laws ??= { business: true, approval: false }; S.tax ??= 0.1; S.bizTax ??= 0.1; S.companies ??= [];
  const today = S.taxToday;
  let h = `<div class="mc-sec">Taxes</div>
    <div class="law-row"><label>Tax on wages <b id="lawTaxV">${Math.round(S.tax * 100)}%</b></label><input type="range" id="lawTax" min="0" max="50" step="5" value="${Math.round(S.tax * 100)}">
      <div class="law-note">Everyone who works sells what they make to the pedlar, and pays this share of it. The higher it is, the unhappier they are — though the contented mind it less. A tenth of what the taxes bring in is yours.</div></div>
    <div class="law-row"><label>Business tax <b id="lawBizV">${Math.round(S.bizTax * 100)}%</b></label><input type="range" id="lawBiz" min="0" max="40" step="5" value="${Math.round(S.bizTax * 100)}">
      <div class="law-note">Paid by every company on what it sells. Past a quarter, the owners grumble.</div></div>
    <div class="law-note">${today ? `Yesterday: ${dm(today.taxed)} DM in taxes${today.clerk ? ` (${dm(today.clerk)} of it found by the town hall's clerk)` : ""}, ${dm(today.biz)} DM from the businesses — ${dm(today.yours)} DM of it to your own purse.` : "The first taxes come in at the end of the day."}${t.hallTier ? ` The town hall's clerk brings in ${t.hallTier * 15}% more in wage taxes.` : " A town hall's clerk would bring in more."}</div>
    <div class="mc-sec">Trade</div>
    <label class="law-tog"><input type="checkbox" id="lawBiz1"${S.laws.business ? " checked" : ""}> Settlers may start businesses of their own</label>
    <div class="law-note">Businesses bring in taxes and cheer the place up, and you can buy at their shops for less. But an owner gives part of their time to it, so less goes into the settlement's stores. They fell their own timber for the shop. Forbid it, and those with savings resent it.</div>
    <label class="law-tog"><input type="checkbox" id="lawAsk"${S.laws.approval ? " checked" : ""}> A shop may only be built with your leave</label>
    <div class="law-note">With this law, whoever wants to open a shop comes to you first and shows you where. Refuse them, and they take it hard.</div>
    <div class="law-note">The watch and its uniform have a tab of their own now: <b>Watch</b>.</div>
    <div class="mc-sec">Companies</div>`;
  const list = S.companies.filter(c => !c.refused);
  h += list.length ? `<table class="gov-people"><tr><th>Company</th><th>Owner</th><th>Trade</th><th>State</th><th>Stock</th><th>Taken</th></tr>${list.map(c => `<tr><td class="nm">${esc(c.name)}</td><td>${esc(c.owner)}</td><td>${esc(KINDS[c.kind].name)}</td><td>${c.waiting ? "asking your leave" : c.built ? "open" : `building (${Math.min(10, c.logs || 0)}/10 logs)`}</td><td>${c.stock || 0}</td><td>${dm(c.earned)} DM</td></tr>`).join("")}</table>` : `<div class="law-note">No one has started a business yet. Someone who has saved twelve DM, and is doing well, may.</div>`;
  return h;
}
// ---- the watch: how to have one, who is on it, and what they wear ----
const UNI = {
  coat: [["Hamburg red", 0x7a2a26], ["Navy", 0x2a3450], ["Forest green", 0x3a4a2a], ["Black", 0x1e1e22], ["Grey", 0x5a5a5e], ["Brown", 0x5a3e2a], ["Sky blue", 0x4a6a8a], ["Ochre", 0x9a7a2a], ["White", 0xe0d8c8]],
  legs: [["Charcoal", 0x2a2a30], ["Black", 0x1e1e22], ["Brown", 0x3a3028], ["Grey", 0x5a5a5e], ["Buff", 0xe0d8c8], ["Red", 0x7a2a26], ["Navy", 0x2a3450]],
  vest: [["Buff", 0xc8b890], ["White", 0xe0d8c8], ["Red", 0x7a2a26], ["Navy", 0x2a3450], ["Ochre", 0x9a7a2a], ["Black", 0x1e1e22]],
  sash: [["None", null], ["White", 0xe0d8c0], ["Red", 0x7a2a26], ["Blue", 0x2a3450], ["Gold", 0xc8a040], ["Green", 0x3a4a2a]],
  hatColor: [["Black", 0x1e1a18], ["Navy", 0x2a3450], ["Brown", 0x5a3e2a], ["Grey", 0x5a5a5e]],
};
const UNI_ROWS = [["hat", "Headgear"], ["coat", "Coat"], ["legs", "Breeches / skirt"], ["vest", "Waistcoat"], ["sash", "Sash"], ["hatColor", "Tricorn colour"]];
const hexOf = c => "#" + c.toString(16).padStart(6, "0");
// a picture of the uniform, a man and a woman of the watch side by side, drawn from what's chosen
function uniformPicture(u) {
  const C = hexOf(u.coat), L = hexOf(u.legs), V = hexOf(u.vest), S = u.sash == null ? null : hexOf(u.sash), H = hexOf(u.hatColor);
  const skin = "#e2b894", sock = "#e8e0d0", shoe = "#241a14", steel = "#a4a8ae", steelD = "#7a7e84";
  const hat = (cx, cy) => u.hat === "tricorn"
    ? `<path d="M${cx - 21} ${cy + 1} Q${cx} ${cy - 22} ${cx + 21} ${cy + 1} Q${cx} ${cy - 5} ${cx - 21} ${cy + 1}Z" fill="${H}"/><path d="M${cx - 21} ${cy + 1} Q${cx} ${cy + 6} ${cx + 21} ${cy + 1}" stroke="${H}" stroke-width="3" fill="none"/>`
    : `<path d="M${cx - 3} ${cy - 13} Q${cx} ${cy - 27} ${cx + 3} ${cy - 13}Z" fill="${steelD}"/><path d="M${cx - 12} ${cy} Q${cx - 12} ${cy - 16} ${cx} ${cy - 16} Q${cx + 12} ${cy - 16} ${cx + 12} ${cy}Z" fill="${steel}"/><path d="M${cx - 25} ${cy - 11} Q${cx - 14} ${cy + 3} ${cx} ${cy + 3} Q${cx + 14} ${cy + 3} ${cx + 25} ${cy - 11} Q${cx + 12} ${cy - 2} ${cx} ${cy - 1} Q${cx - 12} ${cy - 2} ${cx - 25} ${cy - 11}Z" fill="${steelD}"/>`;
  const sash = (x0, y0, x1, y1, bw) => S ? `<path d="M${x0} ${y0} L${x0 + 9} ${y0} L${x1 + 4} ${y1} L${x1 - 5} ${y1}Z" fill="${S}"/><rect x="${50 - bw}" y="${y1 - 3}" width="${bw * 2}" height="6" fill="${S}"/>` : "";
  const man = `<g>
    <rect x="39" y="150" width="9" height="34" fill="${sock}"/><rect x="52" y="150" width="9" height="34" fill="${sock}"/>
    <rect x="37" y="182" width="12" height="6" rx="2" fill="${shoe}"/><rect x="51" y="182" width="12" height="6" rx="2" fill="${shoe}"/>
    <rect x="38" y="126" width="24" height="28" rx="3" fill="${L}"/>
    <path d="M33 62 L67 62 L72 150 L28 150Z" fill="${C}"/>
    <path d="M44 64 L56 64 L58 128 L42 128Z" fill="${V}"/>
    ${sash(34, 62, 62, 112, 13)}
    <rect x="24" y="62" width="10" height="56" rx="4" fill="${C}"/><rect x="66" y="62" width="10" height="56" rx="4" fill="${C}"/>
    <circle cx="29" cy="121" r="4" fill="${skin}"/><circle cx="71" cy="121" r="4" fill="${skin}"/>
    <rect x="46" y="50" width="8" height="12" fill="${skin}"/><ellipse cx="50" cy="42" rx="11" ry="13" fill="${skin}"/>
    <path d="M42 50 Q50 60 58 50 Q50 54 42 50Z" fill="#3a2a1e"/>
    ${hat(50, 33)}</g>`;
  const woman = `<g>
    <path d="M35 108 L65 108 L76 186 L24 186Z" fill="${L}"/>
    <rect x="36" y="186" width="11" height="5" rx="2" fill="${shoe}"/><rect x="53" y="186" width="11" height="5" rx="2" fill="${shoe}"/>
    <path d="M35 62 L65 62 L63 110 L37 110Z" fill="${C}"/>
    ${sash(36, 62, 61, 106, 15)}
    <rect x="26" y="62" width="9" height="52" rx="4" fill="${C}"/><rect x="65" y="62" width="9" height="52" rx="4" fill="${C}"/>
    <circle cx="30" cy="117" r="4" fill="${skin}"/><circle cx="70" cy="117" r="4" fill="${skin}"/>
    <rect x="46" y="50" width="8" height="12" fill="${skin}"/><ellipse cx="50" cy="42" rx="10" ry="12" fill="${skin}"/>
    ${hat(50, 34)}</g>`;
  return `<svg class="uni-pic" viewBox="0 0 220 200" aria-label="The uniform"><g transform="translate(5 4)">${man}</g><g transform="translate(115 4)">${woman}</g></svg>`;
}
function govWatch(t) {
  const S = t.S, root = G.town.S, u = { ...UNIFORM_DEFAULT, ...(root.uniform || {}) };
  const knows = t.knows ? t.knows("policing") : true, jail = t.has && t.has("jail");
  const watch = S.people.filter(p => p.job === "watch" && !p.child), held = S.people.filter(p => p.jailedDay != null && p.jailedDay >= (t.day || 0) - 1);
  const step = (done, text) => `<div class="w-step${done ? " done" : ""}"><span>${done ? "✓" : "·"}</span>${text}</div>`;
  let h = `<div class="mc-sec">Having a watch</div>
    ${step(knows, "Research <b>Policing</b> (Tech tree → Military Philosophy). It's one of the first things you can learn.")}
    ${step(jail, "Build a <b>Jail</b> (B).")}
    ${step(watch.length > 0, `Put someone on the watch: walk up to them, press <b>F</b>, and choose <b>Watch</b>.${watch.length ? ` On the watch now: <b>${esc(watch.map(p => fullName(p)).join(", "))}</b>.` : ""}`)}
    <div class="law-note">The watch walk the settlement. At night they catch thieves and hold them in the jail for a day, and what was stolen comes back. They pull apart people fighting in the street. You can also ask one to follow you about (F by them).${held.length ? ` In the jail now: ${esc(held.map(p => p.name).join(", "))}.` : ""}</div>
    <div class="mc-sec">The uniform</div>
    <div class="law-note">Everyone on the watch, in every settlement, wears it, so you can tell them from everyone else at a glance. Click to change it: they change into it straight away, or as soon as they come outdoors.</div>
    <div class="uni-wrap"><div class="uni-opts">`;
  for (const [k, label] of UNI_ROWS) {
    if (k === "hat") { h += `<div class="uni-row"><span class="uni-k">${label}</span><button class="uni-hat${u.hat !== "tricorn" ? " on" : ""}" data-hat="helmet">Steel helmet</button><button class="uni-hat${u.hat === "tricorn" ? " on" : ""}" data-hat="tricorn">Tricorn hat</button></div>`; continue; }
    const off = k === "hatColor" && u.hat !== "tricorn";
    const name = (UNI[k].find(([, c]) => c === u[k]) || ["—"])[0];
    h += `<div class="uni-row${off ? " off" : ""}"><span class="uni-k">${label}</span><span class="uni-sws">${UNI[k].map(([nm, c]) => `<button class="uni-sw${u[k] === c ? " on" : ""}${c == null ? " none" : ""}" ${off ? "disabled" : ""} data-u="${k}" data-c="${c == null ? "" : c}" title="${esc(nm)}" style="${c == null ? "" : `--sw:${hexOf(c)}`}">${c == null ? "✕" : ""}</button>`).join("")}</span><span class="uni-name">${off ? "only with the tricorn" : esc(name)}${k === "vest" ? " <i>(men)</i>" : ""}</span></div>`;
  }
  h += `<button class="uni-reset">Back to the first uniform</button></div>${uniformPicture(u)}</div>`;
  return h;
}
function wireWatch(t) {
  const root = G.town.S;
  const setU = (k, v) => { root.uniform = { ...UNIFORM_DEFAULT, ...(root.uniform || {}), [k]: v }; G.town.persist(); G.town.refreshWatch(); renderGov(true); };
  for (const b of document.querySelectorAll("#govBody .uni-sw")) b.onclick = () => setU(b.dataset.u, b.dataset.c === "" ? null : +b.dataset.c);
  for (const b of document.querySelectorAll("#govBody .uni-hat")) b.onclick = () => setU("hat", b.dataset.hat);
  const r = document.querySelector("#govBody .uni-reset"); if (r) r.onclick = () => { root.uniform = { ...UNIFORM_DEFAULT }; G.town.persist(); G.town.refreshWatch(); renderGov(true); };
}
function wireLaws(t) {
  const S = t.S;
  $("lawTax").oninput = e => { S.tax = +e.target.value / 100; $("lawTaxV").textContent = e.target.value + "%"; t.persist(); };
  $("lawBiz").oninput = e => { S.bizTax = +e.target.value / 100; $("lawBizV").textContent = e.target.value + "%"; t.persist(); };
  $("lawBiz1").onchange = e => { S.laws.business = e.target.checked; t.persist(); };
  $("lawAsk").onchange = e => { S.laws.approval = e.target.checked; t.persist(); };
}
function renderGov(full) {
  const t0 = G.town; if (!t0) return;
  // the settlement you're standing in: its own people, stores and families; the treasury, research and laws are the
  // nation's, the same from any of them
  const here = t0.inColony && G.player ? t0.inColony(G.player.pos.x, G.player.pos.z) : null;
  const t = here || (t0.S.colonies || []).length ? t0.viewFor(here) : t0;
  // (a redraw every half second would steal the search box's focus and the tree's scroll: only what moves is redrawn)
  const key = govTab + "|" + techTree + "|" + (here ? here.name : "");
  for (const b of document.querySelectorAll("#govTabs .gov-tab")) b.classList.toggle("on", b.dataset.tab === (govTab === "council" ? "nation" : govTab));
  $("govTitle").textContent = `Government — ${here ? here.name : t0.S.name || "the clearing"}`;
  if (govTab === "nation") { const html = govNation(t); if (full || html !== govPeopleHtml || key !== govKey) { const top = $("govBody").scrollTop; $("govBody").innerHTML = html; govPeopleHtml = html; wireCouncil(t); $("govBody").scrollTop = top; } }
  else if (govTab === "council") { const html = govPicker(t); if (full || html !== govPeopleHtml || key !== govKey) { $("govBody").innerHTML = html; govPeopleHtml = html; wirePicker(t); } }
  else if (govTab === "ambitions") { const html = govAmbitions(t); if (full || html !== govPeopleHtml || key !== govKey) { $("govBody").innerHTML = html; govPeopleHtml = html; } }
  else if (govTab === "europe") {
    // the map is drawn once and redrawn when something moves; the side panel when its words change
    if (full || key !== govKey || !$("euMap")) { $("govBody").innerHTML = govEuropeFrame(); wireEurope(t); }
    drawEuropeTab(t);
  }
  else if (govTab === "laws") {
    const html = govLaws(t);
    // (not redrawn while a slider is being dragged)
    if ((full || html !== govPeopleHtml || key !== govKey) && !(document.activeElement && document.activeElement.type === "range")) { const top = $("govBody").scrollTop; $("govBody").innerHTML = html; govPeopleHtml = html; wireLaws(t); $("govBody").scrollTop = top; }
  }
  else if (govTab === "families") {
    const html = govFamilies(t);
    if (full || html !== govPeopleHtml || key !== govKey) { const top = $("govBody").scrollTop; $("govBody").innerHTML = html; govPeopleHtml = html; wireFamilies(t); $("govBody").scrollTop = top; }
  }
  else if (govTab === "watch") {
    const html = govWatch(t);
    if (full || html !== govPeopleHtml || key !== govKey) { const top = $("govBody").scrollTop; $("govBody").innerHTML = html; govPeopleHtml = html; wireWatch(t); $("govBody").scrollTop = top; }
  }
  else if (govTab === "faith") {
    const html = govFaith(t);
    if (full || html !== govPeopleHtml || key !== govKey) { const top = $("govBody").scrollTop; $("govBody").innerHTML = html; govPeopleHtml = html; wireFaith(t); $("govBody").scrollTop = top; }
  }
  else if (govTab === "people") {
    // (redrawn only when something in it changed, and the trade picked to send for is kept)
    const html = govPeople(t);
    if (full || html !== govPeopleHtml || key !== govKey) {
      const pick = $("recJob") && $("recJob").value, top = $("govBody").scrollTop;
      $("govBody").innerHTML = html; govPeopleHtml = html; wirePeople(t);
      if (pick && $("recJob")) $("recJob").value = pick;
      $("govBody").scrollTop = top;
    }
  }
  else if (full || key !== govKey || !$("techWrap")) { $("govBody").innerHTML = govTechFrame(t); wireTech(t); drawTech(t); }
  else drawTech(t, true);
  govKey = key;
}
function stat(k, v, n, bar, warn = true) {
  const b = bar == null ? "" : `<div class="gov-bar${warn && bar < 0.34 ? " low" : ""}"><i style="width:${Math.round(clamp(bar, 0, 1) * 100)}%"></i></div>`;
  return `<div class="gov-stat"><div class="k">${k}</div><div class="v">${v}</div>${n ? `<div class="n">${n}</div>` : ""}${b}</div>`;
}
function govNation(t) {
  const fam = t.colony ? 0 : 2, S = t.S, pop = S.people.filter(q => !q.merc).length + fam, hired = S.people.length - S.people.filter(q => !q.merc).length, beds = t.colony ? t.bedsIn(t.colony) : t.beds;
  const foodDays = Math.floor(t.foodDays());
  const fuelDays = Math.floor(S.store / Math.max(1, t.hearths));
  const c = t.contentment();
  const yearN = Math.floor(t.day / YEAR) + 1, dayN = (t.day % YEAR) + 1;
  const r = S.tech.research, rt = r && TECH[r.id];
  const known = S.tech.done.length, total = Object.keys(TECH).length;
  const workers = S.people.filter(p => !p.child).length;
  const why = c.why.map(([n, text]) => `<span class="${n < 0 ? "neg" : ""}">${n > 0 ? "+" : ""}${n} ${esc(text)}</span>`).join(" · ");
  let h = `<div class="gov-head"><span class="gov-name">${esc(t.colony ? t.colony.name : S.name || "The clearing")}</span><span class="gov-rank">${rankOf(t)}</span>
    <span class="gov-sub">${cap(t.season)}, day ${dayN} of year ${yearN} in the woods · built ${t.tierLevel > 1 ? UPGRADES[t.tierLevel].style.split(",")[0] : "in logs"}</span></div>`;
  h += govCouncil(t);
  h += `<div class="mc-sec">The nation</div><div class="gov-grid">`;
  h += stat("People", `${pop} <span class="dim" style="font-size:14px">of ${beds} beds</span>`, pop > beds ? `${pop - beds} without a bed — raise cabins (B)` : `${workers - hired} settlers at work${fam ? ", and your family" : ""}${hired ? `, and ${hired} hired m${hired > 1 ? "en" : "an"}` : ""}`, pop > beds ? 0.05 : 1 - pop / Math.max(1, beds) * 0.66);
  h += stat("Contentment", `${c.value} / 100`, c.value >= 60 ? "They are glad they came." : c.value >= 40 ? "They manage." : "Unhappy — nobody new will stay.", c.value / 100);
  const mouths = t.mouths ? t.mouths() : pop;
  h += stat("Food", `${foodDays} day${foodDays === 1 ? "" : "s"}`, `${Math.round(S.rye)} rye, ${S.bread || 0} bread, ${S.meat || 0} meat · ${Math.round(mouths * 10) / 10} mouths, each eating 5 rye, 3 loaves or 2 meat a day`, foodDays / 8);
  h += stat("Firewood", `${S.store} logs`, t.winter ? `${fuelDays} winter days at ${t.hearths} hearths` : `winter burns ${t.hearths} a day · store holds ${t.storeCap}`, t.winter ? fuelDays / 4 : S.store / Math.max(1, t.hearths * 4));
  // where DM comes from: the traders on the road, and a market
  const next = (every, on) => { for (let k = 0; k < every + 1; k++) if ((t.day + k) % every === on) return k; return 0; };
  const when = k => k === 0 ? "today" : k === 1 ? "tomorrow" : `in ${k} days`;
  h += stat("Treasury", `${dm(S.coin)} DM`, `${t.upkeepBill && t.techGates && t.upkeepBill() ? `Keeping the works costs ${String(t.upkeepBill()).replace(/\.5$/, "½").replace(/^0½/, "½")} DM a day${t.untended ? " — unpaid today, so they stand idle" : ""} (V at a building shows its share). ` : ""}Earn DM by selling logs, bread and rye to the traders on the road — Henning ${when(next(3, 1))}, Tobias the pedlar ${when(next(4, 3))}${t.has("market") ? ` · the market took ${S.soldToday || 0} DM yesterday` : " — or build a market (research Trading) to sell every day"}.`);
  h += stat("Knowledge", `${known} of ${total}`, rt ? `researching ${esc(rt.name)} — ${Math.min(99, Math.round(r.t / techTime(rt) * 100))}%` : "the scholars are idle — see the tech tree", rt ? r.t / techTime(rt) : known / total, false);
  h += `</div><div class="mc-sec">Why they feel as they do</div><div class="gov-why">${why || "—"}</div>`;
  // the stores
  const mats = [["store", "logs"], ["rye", "seeds"], ["bread", "bread"], ["stone", "stone"], ["planks", "planks"], ["bricks", "bricks"], ["ore", "ore"], ["copperore", "copperore"], ["tinore", "tinore"], ["copper", "copper"], ["tin", "tin"], ["bronze", "bronze"], ["iron", "iron"], ["tools", "tools"], ["spears", "weapon"], ["swords", "weapon"], ["battleaxes", "weapon"], ["coin", "coin"]];
  h += `<div class="mc-sec">The stores</div><div class="gov-chips">${mats.map(([k, ic]) => `<span class="gov-chip"><img src="${ICON[ic]}" alt="">${S[k] || 0} <span class="t">${k === "rye" ? "rye" : k === "bread" ? "bread" : MAT_NAME[k] || k}</span></span>`).join("")}</div>`;
  // the buildings, by kind and by style
  const TIER = ["", "log", "timber", "brick", "modern"];
  const byType = {};
  for (const b of S.buildings) { if (!b.done && b.type !== "field") { (byType[b.type] ??= { n: 0, going: 0, tiers: {} }).going++; continue; } const e = (byType[b.type] ??= { n: 0, going: 0, tiers: {} }); e.n++; e.tiers[b.tier || 1] = (e.tiers[b.tier || 1] || 0) + 1; }
  const rows = Object.entries(byType).map(([k, e]) => {
    const d = TOWN_BUILDINGS[k] || { name: k }, ts = Object.entries(e.tiers).filter(() => d.tiers || k === "cabin" || k === "well").map(([tr, n]) => `${n} ${TIER[tr]}`).join(", ");
    return `<span class="gov-chip"><img src="${ICON[d.icon] || ICON.cabin}" alt="">${e.n} ${esc(d.name.toLowerCase())}${e.n === 1 || /s$/.test(d.name) ? "" : "s"}${ts ? ` <span class="t">${ts}</span>` : ""}${e.going ? ` <span class="t">+${e.going} going up</span>` : ""}</span>`;
  });
  h += `<div class="mc-sec">Buildings</div><div class="gov-chips">${rows.join("") || '<span class="gov-why">Only the cabin, so far.</span>'}</div>`;
  return h;
}
// everyone in the nation, and what they have
function govPeople(t) {
  const S = t.S;
  const cabins = S.buildings.filter(b => b.done && b.type === "cabin");
  const adults = S.people.filter(p => !p.child);
  const packHas = (G.pack || []).map(i => `${i.n > 1 ? i.n + " " : ""}${i.name}`);
  const you = [G.player && G.player.axe ? "Old felling axe" : null, G.player && G.player.carryN ? `${G.player.carryN} logs in the arms` : null, ...packHas].filter(Boolean);
  const youName = G.who === "sister" ? "Sister" : "Brother", sibName = G.who === "sister" ? "Brother" : "Sister";
  const sibA = t.sibActor;
  const moodCell = m => `<div class="mood" title="${esc(m.why.map(([n, w]) => `${n > 0 ? "+" : ""}${n} ${w}`).join("\n"))}"><div class="mood-bar"><i style="width:${m.value}%;background:${m.value < 25 ? "#d0503a" : m.value < 45 ? "#d6a03a" : "var(--gold)"}"></i></div><span>${m.value}</span></div>`;
  let rows = t.colony ? "" : `<tr><td class="nm">${youName} <span class="dim">(you)</span></td><td>Head of the household</td><td class="dim">—</td><td class="dim">—</td><td class="dim">The cabin</td><td><div class="has">${you.map(x => `<span>${esc(x)}</span>`).join("") || '<span class="dim">nothing</span>'}</div></td><td></td></tr>`;
  if (!t.colony) rows += `<tr><td class="nm">${sibName}</td><td>Woodcutter · family</td><td class="dim">—</td><td class="dim">—</td><td class="dim">${esc(sibA ? cap(sibA.doing || "about the clearing") : "about the clearing")}</td><td><div class="has"><span>Axe</span></div></td><td></td></tr>`;
  S.people.forEach((p, i) => {
    const a = t.actors.find(x => x.settler === p);
    const home = t.bedFor(i);
    const tool = !p.child && adults.indexOf(p) < (S.tools || 0);
    const arm = t.armFor ? t.armFor(p) : null;
    const has = [p.job === "woodcutter" ? "Axe" : null, arm && arm !== "axe" && arm !== "fists" ? ARMS[arm].name : null, tool ? "Iron tools" : null, home ? "A bed" : null, p.wares ? `${p.waresOf || "wares"}${p.wares > 1 ? " ×" + p.wares : ""} to sell` : null, (p.purse || 0) >= 0.1 ? `${dm(p.purse)} DM of their own` : null].filter(Boolean);
    const gone = !a || a.gone;
    const m = t.mood ? t.mood(p) : { value: 50, why: [] };
    const tp = TEMPER[p.temper], mk = p.mark && MARKS[p.mark];
    const skills = topSkills(p, 3), main = JOB_SKILL[p.job || "hauler"], lvl = skillLvl(p, main);
    const open = pplOpen.has(p.name);
    rows += `<tr class="${open ? "open" : ""}"><td class="nm"><a data-open="${esc(p.name)}">${esc(p.name)}</a>${p.child ? ' <span class="dim">(child)</span>' : ""}${tp ? `<span class="tag" title="${esc(tp.blurb + " " + tp.does)}">${esc(tp.name)}</span>` : ""}${p.child ? "" : `<span class="tag faith" title="${esc(FAITHS[faithOf(p)].creed + " " + FAITHS[faithOf(p)].rule)}">${esc(FAITHS[faithOf(p)].name)}</span>`}${mk ? `<span class="tag mark" title="${esc(mk.blurb + " " + mk.does)}">${esc(mk.name)}</span>` : ""}</td>
      <td>${p.child ? "—" : cap(JOBS[p.job || "hauler"].name)}</td>
      <td>${p.child ? '<span class="dim">—</span>' : moodCell(m)}</td>
      <td class="dim">${skills.map(k => `${k.name} ${k.lvl}`).join(" · ") || "—"}</td>
      <td class="dim">${esc(gone ? "away" : cap(a.doing || "about the clearing"))}</td>
      <td><div class="has">${has.map(x => `<span>${esc(x)}</span>`).join("") || '<span class="dim">the clothes they came in</span>'}</div></td>
      <td class="acts">${p.child ? "" : `<button data-p="${i}">Set work</button>${lvl < 100 ? `<button data-train="${i}" title="One level of ${SKILL_NAME[main]}, out of the treasury">Train ${esc(SKILL_NAME[main])} ${lvl}→${lvl + 1} · ${trainCost(lvl)} DM</button>` : ""}`}</td></tr>`;
    if (open && !p.child) rows += `<tr class="sheet"><td colspan="7"><div class="sheet-grid">
      <div><div class="k">Skills</div>${SKILLS.map(k => `<div class="sk"><span>${k.name}</span><div class="sk-bar"><i style="width:${skillLvl(p, k.id)}%"></i></div><b>${skillLvl(p, k.id)}</b></div>`).join("")}</div>
      <div>${tp ? `<div class="k">${esc(tp.name)}</div><p>${esc(tp.blurb)} ${esc(tp.does)}</p>` : ""}${mk ? `<div class="k">${esc(mk.name)}</div><p>${esc(mk.blurb)} ${esc(mk.does)}</p>` : ""}
        <div class="k">Why they feel as they do — ${m.value}</div><p>${m.why.map(([n, w]) => `<span class="${n > 0 ? "up" : "down"}">${n > 0 ? "+" : ""}${n}</span> ${esc(w)}`).join("<br>")}</p></div></div></td></tr>`;
  });
  // sending for someone new
  const pop = S.people.filter(q => !q.merc).length + (t.colony ? 0 : 2), free = t.colony ? t.bedsIn(t.colony) - pop : t.beds - pop - (t.sentFor || 0);
  const trades = Object.keys(JOBS).filter(j => !(t.jobGated && t.jobGated(j)));
  const recruit = t.recruit ? `<div class="recruit"><span>Send for someone:</span><select id="recJob">${trades.map(j => `<option value="${j}">${cap(JOBS[j].name)} — ${SKILL_NAME[JOB_SKILL[j]]}</option>`).join("")}</select>${(S.colonies || []).length ? `<span>to</span><select id="recTo"><option value="">${esc(S.name || "the first settlement")}</option>${S.colonies.map(c => `<option value="${esc(c.name)}"${t.colony && t.colony.name === c.name ? " selected" : ""}>${esc(c.name)} — ${(n => `${n} bed${n === 1 ? "" : "s"} free`)(t.bedsIn(c) - S.people.filter(p => p.home === c.name).length)}</option>`).join("")}</select>` : ""}<button id="recGo"${free > 0 ? "" : " disabled"}>Send — ${t.recruitCost ? t.recruitCost() : 12} DM</button><span class="dim">${free > 0 ? `${free} bed${free > 1 ? "s" : ""} free. They come up the road with the trade already in their hands.` : "No bed free — raise a cabin first."}${t.sentFor ? ` ${t.sentFor} on the way.` : ""}</span></div>` : "";
  return `<div class="gov-why" style="margin-bottom:8px">${pop} souls${t.colony ? ` in ${esc(t.colony.name)}` : ""}. Everyone who is not family came up the road. Click a name for their whole sheet; the bar is how they feel (hover for why). Two miserable days and they leave.</div>${recruit}
    <table class="ppl"><thead><tr><th>Name</th><th>Work</th><th>Mood</th><th>Best at</th><th>Now</th><th>Has</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
}
const pplOpen = new Set();
// ---- the council: a governor and an ambassador, seated once a town hall stands ----
const OFFICE = {
  gov: { title: "Governor", empty: "Choose a governor", does: "Looks over every trade: each load and harvest brings in up to one more, as much of it as they're a master of that trade." },
  amb: { title: "Ambassador", empty: "Choose an ambassador", does: "Speaks for you to the tribes in the woods: their lords ask less for the men they hire out, the better the ambassador's diplomacy." },
};
const lookKey = (p, t) => "p:" + p.name + ":" + (p.seed || 0) + ":" + (t.dressOf ? t.dressOf(p) : "");
// the trades a governor would help most, best first: [what it brings in, bonus]
const TRADE_GOODS = { woodcutting: ["logs", "store"], quarrying: ["stone & ore", "stone"], farming: ["rye", "rye"], crafting: ["planks, bricks & bread", "planks"], hunting: ["meat & hides", "meat"], smithing: ["metal & tools", "iron"] };
function govTop(p, n = 4) {
  return Object.values(TRADE_GOODS).map(([name, r]) => [name, govBonus(p, r)]).filter(([, b]) => b >= 0.05).sort((a, b) => b[1] - a[1]).slice(0, n);
}
const bon = b => "+" + (Math.round(b * 100) / 100).toFixed(2).replace(/0$/, "");
function officeLine(k, p) {
  if (k === "gov") { const top = govTop(p, 4); return top.length ? top.map(([r, b]) => `<span class="eff">${bon(b)} ${esc(r)}</span>`).join("") : '<span class="eff dim">barely anything yet: no trade they know well</span>'; }
  const d = dipScore(p), base = skillLvl(p, "diplomacy");
  return `<span class="eff">Diplomacy ${base}${d !== base ? ` <i>(${d > base ? "+" : ""}${d - base} ${esc((TEMPER[p.temper] || {}).name || "")})</i>` : ""}</span><span class="eff">${Math.round(ambDiscount(p) * 100)}% off hired men</span>`;
}
function govCouncil(t) {
  if (!(t.hallTier > 0)) return `<div class="mc-sec">The council</div><div class="council-none">Raise a town hall (B) and it seats a council: a <b>governor</b> to raise what the settlement brings in, and an <b>ambassador</b> to talk the tribes' lords down when you hire their men.</div>`;
  const card = k => {
    const p = t.officer(k), O = OFFICE[k];
    if (!p) return `<div class="office empty"><div class="port empty" role="button" tabindex="0" data-pick="${k}" title="${O.empty}"><span>+</span></div><div class="of-body"><div class="of-title">${O.title}</div><div class="of-name dim">The seat is empty</div><div class="of-does">${O.does}</div><button class="btn" data-pick="${k}">${O.empty}</button></div></div>`;
    const tp = TEMPER[p.temper], got = k === "gov" && t.S.govYest ? Object.entries(t.S.govYest).map(([r, n]) => `${n} ${RES_NAME[r] || r}`).join(", ") : "";
    return `<div class="office"><div class="port" role="button" tabindex="0" data-pick="${k}" data-face="${k}" title="Choose someone else"></div><div class="of-body"><div class="of-title">${O.title}</div>
      <div class="of-name">${esc(p.name)}${tp ? ` <span class="tag" title="${esc(tp.blurb + " " + tp.does)}">${esc(tp.name)}</span>` : ""}</div>
      <div class="of-effs">${officeLine(k, p)}</div>${got ? `<div class="of-does">Yesterday their eye on the trades brought in ${esc(got)} more.</div>` : ""}
      <div class="of-acts"><button class="btn" data-pick="${k}">Replace</button><button class="btn" data-free="${k}">Dismiss</button></div></div></div>`;
  };
  return `<div class="mc-sec">The council, at the town hall</div><div class="council">${card("gov")}${card("amb")}</div>`;
}
function wireCouncil(t) {
  for (const b of $("govBody").querySelectorAll("[data-pick]")) b.onclick = () => { pickFor = b.dataset.pick; govTab = "council"; window.__foley && window.__foley.cmp && window.__foley.cmp("parchment", 0.4); renderGov(true); };
  for (const b of $("govBody").querySelectorAll("[data-free]")) b.onclick = () => { const p = t.officer(b.dataset.free); t.setOffice(b.dataset.free, null); if (p) UI.hint(`${p.name} goes back to ${JOBS[p.job || "hauler"].name}'s work.`, 4); renderGov(true); };
  for (const el of $("govBody").querySelectorAll("[data-face]")) { const p = t.officer(el.dataset.face); if (p) fillPortrait(el, settlerLook(p, t.S), lookKey(p, t)); }
}
let pickFor = "gov";
function govPicker(t) {
  const k = pickFor, O = OFFICE[k], other = k === "gov" ? "amb" : "gov";
  const ppl = t.S.people.filter(p => !p.child && !p.merc && p.jailedDay == null);
  const score = p => k === "gov" ? govTop(p, 3).reduce((a, [, b]) => a + b, 0) : dipScore(p);
  ppl.sort((a, b) => score(b) - score(a));
  const cards = ppl.map(p => {
    const i = t.S.people.indexOf(p), tp = TEMPER[p.temper], cur = p.office === k, busy = p.office === other;
    return `<button class="pick${cur ? " cur" : ""}" data-who="${i}"><div class="port" data-face="${i}"></div><div class="pk-body">
      <div class="pk-name">${esc(p.name)}${cur ? ` <span class="tag on">${O.title} now</span>` : busy ? ` <span class="tag">${OFFICE[other].title} now</span>` : ""}</div>
      <div class="pk-job">${esc(cap(JOBS[p.job || "hauler"].name))}${tp ? ` · <span title="${esc(tp.blurb + " " + tp.does)}">${esc(tp.name)}</span>` : ""}</div>
      <div class="pk-sk">${topSkills(p, 3).map(s => `${s.name} ${s.lvl}`).join(" · ") || "no skill of note yet"}</div>
      <div class="pk-temper">${tp ? esc(tp.blurb) : ""}</div>
      <div class="of-effs">${officeLine(k, p)}</div></div></button>`;
  }).join("");
  return `<div class="picker-head"><button class="btn" id="pickBack">← Back</button><div><div class="gov-name">Choose ${k === "gov" ? "a governor" : "an ambassador"}</div>
    <div class="gov-sub">${O.does} ${k === "gov" ? "A master of a trade (100) adds the whole of one more to each load of it." : `At a hundred, the lords ask ${Math.round(AMB_MAX_OFF * 100)}% less.`} Whoever you choose leaves their work to sit at the town hall.</div></div></div>
    <div class="picks">${cards || '<div class="gov-why">There is nobody grown here to choose.</div>'}</div>`;
}
function wirePicker(t) {
  $("pickBack").onclick = () => { govTab = "nation"; renderGov(true); };
  for (const el of $("govBody").querySelectorAll("[data-face]")) { const p = t.S.people[+el.dataset.face]; if (p) fillPortrait(el, settlerLook(p, t.S), lookKey(p, t)); }
  for (const b of $("govBody").querySelectorAll(".pick")) b.onclick = () => {
    const p = t.S.people[+b.dataset.who]; if (!p) return;
    t.setOffice(pickFor, p);
    window.__foley && window.__foley.cmp && window.__foley.cmp("seal", 0.5);
    UI.hint(`${p.name} is your ${OFFICE[pickFor].title.toLowerCase()} now, at the town hall.`, 4);
    govTab = "nation"; renderGov(true);
  };
}
// ---- families: who is kin to whom, and what each family makes of the others, and why ----
let famSel = null;
const opWord = v => v >= 50 ? "close friends" : v >= 20 ? "friendly" : v > -10 ? "neither here nor there" : v > -30 ? "cool" : v > -50 ? "resentful" : v > -70 ? "bitter" : "out for blood";
const opCol = v => v >= 20 ? "#9ac88a" : v > -10 ? "var(--ink-dim)" : v > -50 ? "#d6a03a" : "#d0503a";
const opBar = v => `<div class="op-bar"><i style="left:${v < 0 ? 50 + v / 2 : 50}%;width:${Math.abs(v) / 2}%;background:${opCol(v)}"></i></div>`;
function govFamilies(t) {
  const R = familyReport(t), names = Object.keys(R);
  if (!names.length) return `<div class="gov-why">Nobody has settled here yet: there are no families but your own.</div>`;
  if (famSel && !R[famSel]) famSel = null;
  const feuds = feudsOf(t.S).filter(f => !f.over);
  let h = `<div class="gov-why" style="margin-bottom:8px">Everyone here belongs to a family. What each family thinks of the others moves for reasons they could name — a quarrel, a creed, a generous neighbour — and grudges fade with time unless a feud keeps them up. Past <b>out for blood</b>, two families come to blows. Click a family to see its people and why they feel as they do.${feuds.length ? `<br><b style="color:#d0503a">At feud: ${feuds.map(f => f.a ? `the ${esc(f.a)}s and the ${esc(f.b)}s (${esc(f.why)})` : `${esc(f.pa)} and ${esc(f.pb)}`).join("; ")}</b> — F beside one of them to pay blood money.` : ""}</div><div class="fam-grid">`;
  for (const f of names) {
    const r = R[f], others = Object.entries(r.toward).filter(([, x]) => x.n);
    const avg = others.length ? Math.round(others.reduce((a, [, x]) => a + x.value, 0) / others.length) : 0;
    const worst = others.sort((a, b) => a[1].value - b[1].value)[0];
    h += `<button class="fam-card${famSel === f ? " on" : ""}${r.feud ? " feud" : ""}" data-fam="${esc(f)}"><div class="fam-name">The ${esc(f)}s</div><div class="dim">${r.people.length} ${r.people.length === 1 ? "soul" : "souls"} · ${esc(r.people.map(p => p.name).join(", "))}</div>
      <div class="fam-line">Toward the others: <span style="color:${opCol(avg)}">${opWord(avg)}</span></div>${worst && worst[1].value < -10 ? `<div class="fam-line dim">Least liked: the ${esc(worst[0])}s (${worst[1].value})</div>` : ""}${r.feud ? `<div class="fam-line" style="color:#d0503a">At feud</div>` : ""}</button>`;
  }
  h += `</div>`;
  if (famSel) {
    const r = R[famSel];
    h += `<div class="mc-sec">The ${esc(famSel)}s</div><table class="ppl"><thead><tr><th>Name</th><th>Work</th><th>Mood</th><th>Thinks least of</th><th>Thinks most of</th></tr></thead><tbody>`;
    for (const p of r.people) {
      const ops = Object.entries(p.op || {}).sort((a, b) => a[1] - b[1]);
      const lo = ops[0], hi = ops[ops.length - 1];
      const m = t.mood ? t.mood(p) : { value: 50 };
      h += `<tr><td class="nm">${esc(p.name)}${p.child ? ' <span class="dim">(child)</span>' : ""}</td><td>${p.child ? "—" : esc(cap(JOBS[p.job || "hauler"].name))}</td><td>${p.child ? "—" : m.value}</td>
        <td>${lo && lo[1] < 0 ? `${esc(lo[0])} <span style="color:${opCol(lo[1])}">${Math.round(lo[1])}</span>${whyOf(p, lo[0])}` : '<span class="dim">nobody</span>'}</td>
        <td>${hi && hi[1] > 0 ? `${esc(hi[0])} <span style="color:${opCol(hi[1])}">+${Math.round(hi[1])}</span>${whyOf(p, hi[0])}` : '<span class="dim">nobody</span>'}</td></tr>`;
    }
    h += `</tbody></table><div class="mc-sec">What the ${esc(famSel)}s think of the other families</div>`;
    for (const [g, x] of Object.entries(r.toward).sort((a, b) => a[1].value - b[1].value)) {
      if (!x.n) continue;
      h += `<div class="fam-op"><div class="fam-op-h"><b>The ${esc(g)}s</b> <span style="color:${opCol(x.value)}">${opWord(x.value)} (${x.value > 0 ? "+" : ""}${x.value})</span>${x.feud ? ' <b style="color:#d0503a">— at feud</b>' : ""}</div>${opBar(x.value)}
        <div class="fam-why">${x.why.length ? x.why.map(([d, w]) => `<span class="${d > 0 ? "up" : "down"}">${d > 0 ? "+" : ""}${d}</span> ${esc(w)}`).join("<br>") : '<span class="dim">Nothing much between them yet.</span>'}</div></div>`;
    }
  }
  return h;
}
const whyOf = (p, n) => { const w = ((p.opWhy || {})[n] || []).slice(0, 2); return w.length ? `<div class="dim" style="font-size:12px">${w.map(([d, x]) => esc(x)).join("; ")}</div>` : ""; };
function wireFamilies(t) {
  for (const b of document.querySelectorAll("#govBody .fam-card")) b.onclick = () => { famSel = famSel === b.dataset.fam ? null : b.dataset.fam; renderGov(true); };
}
// ---- Europe: the map, and each crown's view of you ----
let euSel = null, euHover = null, euPanelHtml = "", euCity = null, euHoverCity = null;
// the view of the map: zoom and where it looks (in the canvas's units at zoom 1); past ZOOM_3D it becomes the land itself
let euView = { z: 1, ox: 0, oy: 0 }, eu3d = null, eu3dOn = false, euRaf = 0;
const ZOOM_3D = 3.4, DIST_2D = 110;
function govEuropeFrame() {
  return `<div class="eu"><div class="eu-map"><canvas id="euMap" width="1300" height="${Math.round(1300 * MAP_ASPECT)}"></canvas><div class="eu-zoom"><button data-z="in">+</button><button data-z="out">−</button></div><div class="eu-mode" id="euMode"></div></div><div class="dim eu-key">Scroll to zoom, drag to move. Zoom far in and the map becomes the land itself. Your clearing is the red mark north-east of Hamburg. ⚔ a war (red: with you) · ☠ plague. Click a city to see who holds it, or a crown to deal with it.</div><div class="eu-side" id="euSide"></div></div>`;
}
function clampView(cv) {
  const W = cv.width, H = cv.height;
  euView.z = Math.max(1, Math.min(ZOOM_3D + 0.01, euView.z));
  euView.ox = Math.max(0, Math.min(W - W / euView.z, euView.ox)); euView.oy = Math.max(0, Math.min(H - H / euView.z, euView.oy));
}
function drawEuropeTab(t) {
  const cv = $("euMap"); if (!cv) return; useSheet("europe");
  const E = ensureEurope(t.S);
  const homeName = (t.S.isTown ? "the Town of " : "") + (t.S.name || "Forester's Clearing");
  if (eu3dOn && eu3d) { eu3d.setMap(E, t.S.people.length + 2, homeName); }
  else drawEurope(cv, E, { hover: euHover, selected: euSel, homePop: t.S.people.length + 2, city: euCity, hoverCity: euHoverCity, view: euView, homeName });
  $("euMode").textContent = eu3dOn ? "the land · scroll out for the map" : euView.z > 1.05 ? `×${euView.z.toFixed(1)} · scroll in for the land` : "";
  const html = euSide(t, E);
  if (html !== euPanelHtml) { $("euSide").innerHTML = html; euPanelHtml = html; wireEuSide(t); }
}
const ENVOY = 10, PACT = 15;
function euSide(t, E) {
  const S = t.S, news = (E.news || []).slice(0, 8).map(n => `<li><span class="dim">day ${n.day + 1}</span> ${esc(n.title)}</li>`).join("");
  const atWar = Object.keys(E.war).filter(id => E.war[id]);
  let h = `<div class="mc-sec">Your standing</div><div class="gov-why">${atWar.length ? `At war with ${atWar.map(id => esc(the(id))).join(", ")}.` : "At peace with every crown."} ${Object.keys(E.pact).filter(id => E.pact[id]).length ? `Trade pacts: ${Object.keys(E.pact).filter(id => E.pact[id]).map(id => esc(NATIONS[id].name)).join(", ")} (a DM a day each).` : "No trade pacts."}</div>`;
  // a city chosen: whose it is, and whose it was
  if (euCity) {
    const g = buildGrid(E), own = cityOwner(g, euCity), first = cityFirstOwner(euCity), rank = ["a town", "a town", "a great town", "a seat of the crown"][euCity[3]];
    h += `<div class="mc-sec">${esc(euCity[0])}</div><div class="eu-facts">
      <div><span class="k">Held by</span>${own ? `<b>${esc(NATIONS[own].name)}</b>` : "nobody"}</div>
      <div><span class="k">What it is</span>${rank}${euCity[3] === 3 && own === first ? ` — the seat of ${esc(the(own))}` : ""}</div>
      ${own && first && own !== first ? `<div class="warn">Taken from ${esc(the(first))}, who held it in 1683.</div>` : ""}
      ${own && E.war[own] ? `<div class="warn">Its masters are at war with you.</div>` : ""}</div>`;
  }
  if (euSel) {
    const id = euSel, n = NATIONS[id], rel = Math.round(E.rel[id]), near = NEAR.has(id), war = !!E.war[id];
    const wars = E.wars.filter(w => w.a === id || w.b === id).map(w => NATIONS[w.a === id ? w.b : w.a].name);
    h += `<div class="mc-sec">${esc(n.name)}</div><div class="eu-facts">
      <div><span class="k">Faith</span>${esc(FAITHS[NATION_FAITH[id]].name)}${t.S.stateFaith === NATION_FAITH[id] ? " — as yours" : ""}</div>
      <div><span class="k">Strength</span>${"■".repeat(strengthOf(E, id))}${E.plague[id] ? " · plague" : ""}${E.famine[id] ? " · famine" : ""}</div>
      <div><span class="k">Towards you</span>${relWord(rel)} (${rel > 0 ? "+" : ""}${rel})</div>
      <div><span class="k">Reach</span>${near ? "near enough to march on you, and you on it" : "too far to fight you"}</div>
      ${(() => { const cs = citiesOf(E, id); return cs.length ? `<div><span class="k">Cities</span>${cs.slice(0, 8).map(ct => ct[3] === 3 ? `<b>${esc(ct[0])}</b>` : esc(ct[0])).join(", ")}${cs.length > 8 ? ` and ${cs.length - 8} more` : ""}</div>` : ""; })()}
      ${wars.length ? `<div><span class="k">At war with</span>${esc(wars.join(", "))}</div>` : ""}
      ${war ? `<div class="warn">At war with you${E.beaten[id] ? ` — beaten at your gate ${E.beaten[id]} time${E.beaten[id] > 1 ? "s" : ""}` : ""}.</div>` : ""}</div>
      <div class="eu-acts">
        ${war ? `<button data-eu="peace">Sue for peace — ${10 * strengthOf(E, id)} DM</button>`
              : `<button data-eu="envoy"${rel >= 60 ? " disabled" : ""}>Send an envoy — ${ENVOY} DM<span class="sub">they think better of you (+12)</span></button>
                 <button data-eu="pact"${E.pact[id] || rel < 40 ? " disabled" : ""}>${E.pact[id] ? "A trade pact stands" : `A trade pact — ${PACT} DM`}<span class="sub">${E.pact[id] ? "a DM a day in customs" : rel < 40 ? "they must be friendly first (40)" : "a DM a day in customs, for as long as it lasts"}</span></button>
                 ${near ? `<button data-eu="war" class="danger">Declare war<span class="sub">its soldiers will come up your road, every few days, until one of you gives in</span></button>` : ""}`}
      </div>`;
  } else h += `<div class="gov-why" style="margin-top:10px">Click a crown on the map to see how it stands with you.</div>`;
  return `<div class="eu-col">${h}</div><div class="eu-col"><div class="mc-sec">Word from afar</div><ul class="eu-news">${news || '<li class="dim">Nothing yet.</li>'}</ul></div>`;
}
function wireEurope(t) {
  const cv = $("euMap"), wrap = cv.parentElement;
  // canvas pixels to the sheet's own units (at zoom 1)
  const pos = e => { useSheet("europe"); const r = cv.getBoundingClientRect(); const px = (e.clientX - r.left) * cv.width / r.width, py = (e.clientY - r.top) * cv.height / r.height; return [euView.ox + px / euView.z, euView.oy + py / euView.z]; };
  const choose = (ct, id) => { euCity = ct || null; euSel = ct ? cityOwner(buildGrid(ensureEurope(t.S)), ct) : id; euPanelHtml = ""; drawEuropeTab(t); };
  // ---- into the land, and back out to the map ----
  const enter3d = () => {
    useSheet("europe");
    if (!eu3d) {
      eu3d = new EuropeView3D(wrap);
      eu3d.el.addEventListener("wheel", e => { e.preventDefault(); eu3d.dist *= Math.exp(e.deltaY * 0.0015); eu3d.dist = Math.max(2.2, eu3d.dist); if (eu3d.dist > DIST_2D) leave3d(); }, { passive: false });
      let drag = null;
      eu3d.el.addEventListener("mousedown", e => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; });
      addEventListener("mousemove", e => { if (!drag || !eu3dOn) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; eu3d.pan(dx, dy); });
      addEventListener("mouseup", e => {
        if (!drag || !eu3dOn) { drag = null; return; }
        const moved = drag.moved; drag = null;
        if (moved > 5) return;
        const r = eu3d.el.getBoundingClientRect(), hit = eu3d.pick(e.clientX - r.left, e.clientY - r.top);
        if (!hit) return;
        if (hit.city) choose(CITIES.find(c => c[0] === hit.city), null);
        else { const [gx, gy] = gridOf(...hit.ll), g = buildGrid(ensureEurope(t.S)), id = g[Math.floor(gy)] && g[Math.floor(gy)][Math.floor(gx)]; choose(null, id && NATIONS[id] ? id : null); }
      });
    }
    // the centre of the map's view, as a place
    const S = cv.width / MG_W, cx = euView.ox + cv.width / euView.z / 2, cy = euView.oy + cv.height / euView.z / 2;
    const [lon, lat] = llOf(cx / S, cy / S);
    eu3d.look(lon, lat, DIST_2D - 12);
    eu3dOn = true; eu3d.visible = true; eu3d.el.style.display = "block"; cv.style.visibility = "hidden";
    const r = cv.getBoundingClientRect(); eu3d.size(Math.round(r.width), Math.round(r.height));
    drawEuropeTab(t);
    cancelAnimationFrame(euRaf);
    // (drawn only while the map is in front of you: the government closed, or another tab, and it rests)
    const loop = () => { if (!eu3dOn || !$("euMap") || $("gov").classList.contains("hidden")) { if (eu3d) eu3d.visible = false; euRaf = 0; return; } eu3d.visible = true; const rr = $("euMap").getBoundingClientRect(); if (Math.round(rr.width) !== eu3d.w) eu3d.size(Math.round(rr.width), Math.round(rr.height)); eu3d.frame(); euRaf = requestAnimationFrame(loop); };
    loop();
  };
  const leave3d = () => {
    useSheet("europe");
    const [lon, lat] = eu3d.centreLL(), [gx, gy] = gridOf(lon, lat), S = cv.width / MG_W;
    eu3dOn = false; eu3d.visible = false; eu3d.el.style.display = "none"; cv.style.visibility = "visible";
    euView.z = ZOOM_3D - 0.4; euView.ox = gx * S - cv.width / euView.z / 2; euView.oy = gy * S - cv.height / euView.z / 2; clampView(cv);
    drawEuropeTab(t);
  };
  // (a view left open in the land stays there when the tab is shown again)
  if (eu3d && eu3dOn) { wrap.appendChild(eu3d.el); enter3d(); }
  // ---- the map: zoom about the pointer, drag to move ----
  const zoomAt = (px, py, f) => {
    useSheet("europe");
    const [bx, by] = [euView.ox + px / euView.z, euView.oy + py / euView.z];
    euView.z *= f;
    if (euView.z > ZOOM_3D) { euView.z = ZOOM_3D; clampView(cv); euView.ox = bx - px / euView.z; euView.oy = by - py / euView.z; clampView(cv); return enter3d(); }
    clampView(cv); euView.ox = bx - px / euView.z; euView.oy = by - py / euView.z; clampView(cv); drawEuropeTab(t);
  };
  cv.addEventListener("wheel", e => { e.preventDefault(); const r = cv.getBoundingClientRect(); zoomAt((e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  for (const b of wrap.querySelectorAll(".eu-zoom button")) b.onclick = () => {
    if (eu3dOn) { eu3d.dist = Math.max(2.2, eu3d.dist * (b.dataset.z === "in" ? 0.6 : 1.6)); if (eu3d.dist > DIST_2D) leave3d(); return; }
    zoomAt(cv.width / 2, cv.height / 2, b.dataset.z === "in" ? 1.5 : 1 / 1.5);
  };
  let drag = null;
  cv.onmousedown = e => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; };
  cv.onmousemove = e => {
    if (drag && e.buttons & 1) {
      const r = cv.getBoundingClientRect(), dx = (e.clientX - drag.x) * cv.width / r.width, dy = (e.clientY - drag.y) * cv.height / r.height;
      drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
      if (drag.moved > 5) { euView.ox -= dx / euView.z; euView.oy -= dy / euView.z; clampView(cv); cv.style.cursor = "grabbing"; drawEuropeTab(t); return; }
    }
    const p = pos(e), E = ensureEurope(t.S), ct = cityAt(cv, ...p, euView.z), id = nationAt(E, cv, ...p);
    cv.style.cursor = ct || id ? "pointer" : "grab";
    if (id !== euHover || ct !== euHoverCity) { euHover = id; euHoverCity = ct; drawEuropeTab(t); }
  };
  cv.onmouseleave = () => { drag = null; euHover = null; euHoverCity = null; drawEuropeTab(t); };
  // a click (not a drag) on a city's dot chooses the city (and its crown); anywhere else, the crown there
  cv.onmouseup = e => {
    const moved = drag ? drag.moved : 0; drag = null;
    if (moved > 5) return;
    const p = pos(e), ct = cityAt(cv, ...p, euView.z);
    choose(ct, ct ? null : nationAt(ensureEurope(t.S), cv, ...p));
  };
}
function wireEuSide(t) {
  for (const b of $("euSide").querySelectorAll("button[data-eu]")) b.onclick = () => {
    const S = t.S, E = ensureEurope(S), id = euSel, act = b.dataset.eu, n = NATIONS[id];
    const pay = c => { if ((S.coin || 0) < c) { UI.hint(`That costs ${c} DM.`, 3); return false; } S.coin -= c; return true; };
    if (act === "envoy" && pay(ENVOY)) { E.rel[id] = Math.min(100, E.rel[id] + 12); UI.hint(`Your envoy is received at the court of ${the(id)}.`, 4); }
    if (act === "pact" && pay(PACT)) { E.pact[id] = true; UI.news({ title: `A trade pact with ${the(id)}.`, sub: "A DM a day in customs", img: "event_caravan" }); }
    if (act === "war") { E.war[id] = true; E.pact[id] = false; E.rel[id] = -80; S.raid.next = Math.min(S.raid.next, t.day + 1); UI.news({ title: `${S.name || "The settlement"} declares war on ${the(id)}!`, sub: "Its soldiers will come up the road", img: "event_warparty" }); }
    if (act === "peace" && pay(10 * strengthOf(E, id))) t.makePeace(id, "Bought, and signed");
    t.persist(); euPanelHtml = ""; drawEuropeTab(t);
  };
}
// ---- faith and law: the state creed, who believes what and what stands for them; the jail; the edict ----
let edictArmed = false;
function govFaith(t) {
  const S = t.S, c = census(t), st = S.stateFaith;
  const opts = `<option value="">None — no state creed</option>` + FAITH_IDS.map(id => `<option value="${id}"${st === id ? " selected" : ""}>${esc(FAITHS[id].name)}</option>`).join("");
  const rows = FAITH_IDS.filter(id => c.flock[id] || c.house[id] || c.shrine[id] || id === st).map(id => {
    const F = FAITHS[id], who = S.people.filter(p => !p.child && faithOf(p) === id).map(p => p.name);
    if (id === "lutheran") who.unshift("your family");
    return `<tr><td class="nm">${esc(F.name)}${st === id ? ' <span class="tag mark">state creed</span>' : ""}</td><td>${c.flock[id]}</td><td class="dim">${esc(who.join(", "))}</td><td>${c.house[id] ? `${c.house[id]} ${esc(F.house)}` : c.shrine[id] ? `${c.shrine[id]} ${esc(F.shrine)}` : '<span class="dim">nowhere of their own</span>'}</td><td class="dim" title="${esc(F.creed)}">${esc(F.rule)}</td></tr>`;
  }).join("");
  const next = dedication(t), dissent = S.people.filter(p => !p.child && st && faithOf(p) !== st);
  const jail = t.has("jail"), watch = S.people.some(p => p.job === "watch"), held = S.people.filter(p => p.jailedDay === t.day);
  return `<div class="gov-why" style="margin-bottom:8px">A church or a shrine is raised to one faith, not to faith in general — the state creed, or else the biggest congregation. The next will be <b>${esc(FAITHS[next].name)}</b>.</div>
    <div class="recruit"><span>State creed:</span><select id="stateFaith">${opts}</select><button id="stateGo">Proclaim</button><span class="dim">${st ? `Those of the ${esc(FAITHS[st].name)} creed are glad of it (+11); everyone else resents a state church not their own (−13). With its church standing, dissenters may slowly come over.` : "Proclaiming a creed lifts its own and weighs on everyone else."}</span></div>
    <table class="ppl"><thead><tr><th>Faith</th><th>Souls</th><th>Who</th><th>Their house</th><th>What it means</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="mc-sec" style="margin-top:14px">The law</div>
    <div class="gov-why">${jail ? `A jail stands.` : "No jail."} ${watch ? "A watchman keeps the night." : "No watchman."} ${jail && watch ? "A thief is likely caught, held a day and disgraced, and what they took comes back." : "A miserable settler may steal from the stores in the night, and get away with it."} Lutherans and Mennonites never steal. Thefts so far: ${S.thefts || 0}${S.caught ? `, ${S.caught} caught` : ""}.${held.length ? ` In the jail today: ${esc(held.map(p => p.name).join(", "))}.` : ""}</div>
    ${st ? `<div class="recruit"><button id="edictGo" class="${edictArmed ? "armed" : ""}"${dissent.length ? "" : " disabled"}>${edictArmed ? `Click again — ${dissent.length} put out on the road` : "The Edict of Expulsion"}</button><span class="dim">${dissent.length ? `Every dissenter from the ${esc(FAITHS[st].name)} creed out of the settlement at once: ${esc(dissent.map(p => p.name).join(", "))}. It does not spare the useful, and everyone left who shares their faith draws the obvious conclusion.` : "Not a dissenter left."}</span></div>` : ""}`;
}
function wireFaith(t) {
  const go = $("stateGo");
  if (go) go.onclick = () => {
    const v = $("stateFaith").value || null;
    if (v === (t.S.stateFaith || null)) return;
    t.S.stateFaith = v; t.persist();
    UI.hint(v ? `The ${FAITHS[v].name} creed is proclaimed the faith of ${t.S.name || "the settlement"}.` : "No creed is the state's any more.", 5);
    edictArmed = false; renderGov(true);
  };
  const ed = $("edictGo");
  if (ed) ed.onclick = () => {
    if (!edictArmed) { edictArmed = true; renderGov(true); return; }
    edictArmed = false;
    const st = t.S.stateFaith, out = t.S.people.filter(p => !p.child && faithOf(p) !== st);
    for (const p of out) t.leave("expelled", p);
    UI.hint(`THE EDICT OF EXPULSION: ${out.length} put out of the settlement for refusing the ${FAITHS[st].name} creed.`, 7);
    renderGov(true);
  };
}
function wirePeople(t) {
  for (const b of $("govBody").querySelectorAll("button[data-p]")) b.onclick = () => { const p = t.S.people[+b.dataset.p]; showOverlay("gov", false); t.chooseJob(p); };
  for (const b of $("govBody").querySelectorAll("button[data-train]")) b.onclick = () => { const msg = t.train(t.S.people[+b.dataset.train]); if (msg) UI.hint(msg, 3); renderGov(true); };
  for (const b of $("govBody").querySelectorAll("a[data-open]")) b.onclick = () => { const n = b.dataset.open; pplOpen.has(n) ? pplOpen.delete(n) : pplOpen.add(n); renderGov(true); };
  const go = $("recGo"); if (go) go.onclick = () => { const msg = t.recruit($("recJob").value, $("recTo") ? $("recTo").value : ""); UI.hint(msg || "Word is sent down the road. Someone will come.", 4); renderGov(true); };
}
// the tech tree, laid out and drawn exactly as Forester lays it out
function govTechFrame(t) {
  return `<div class="tech-trees">${TECH_TREES.map(([id, name]) => `<button class="tech-tree${id === techTree ? " on" : ""}" data-tree="${id}">${name}</button>`).join("")}</div>
    <div class="tech-top"><input id="techSearch" placeholder="Search technologies…" value="${esc(techQuery)}" autocomplete="off" spellcheck="false"><span class="tech-purse" id="techPurse"></span></div>
    <div class="tech-now" id="techNow"></div>
    <div id="techWrap"><div id="techList"></div></div>
    <div id="techDesc">Click a lit node to research it. Hover for details.</div>`;
}
function wireTech(t) {
  for (const b of $("govBody").querySelectorAll(".tech-tree")) b.onclick = () => { techTree = b.dataset.tree; renderGov(true); };
  const q = $("techSearch");
  q.oninput = () => { techQuery = q.value; drawTech(t); };
  // (typing a T or a G or a J in the box must not open the inventory, or close this)
  q.onkeydown = e => { e.stopPropagation(); if (e.key === "Escape") q.blur(); };
  q.onkeyup = e => e.stopPropagation();
}
const NODE_W = 118, NODE_H = 42, COL_W = 148, ROW_H = 62;
function drawTech(t, quiet) {
  const S = t.S, r = S.tech.research;
  $("techPurse").textContent = `${dm(S.coin)} DM`;
  $("techNow").innerHTML = r ? `Researching <b>${esc(TECH[r.id].name)}</b> — ${Math.min(99, Math.round(r.t / techTime(TECH[r.id]) * 100))}%, ${Math.max(0, Math.ceil(techTime(TECH[r.id]) - r.t))} s left` : `The scholars are idle. ${S.tech.done.length} of ${Object.keys(TECH).length} known.`;
  if (quiet && !r) return;
  const q = techQuery.trim().toLowerCase();
  const known = id => t.knows(id);
  // the tree stays lean: only what is researched or ready to be taken up next is drawn (or what a search finds)
  const frontier = x => !known(x.id) && x.req.every(k => known(k));
  const nodes = Object.values(TECH).filter(x => x.tree === techTree)
    .filter(x => q ? (x.name.toLowerCase().includes(q) || x.desc.toLowerCase().includes(q)) : (known(x.id) || frontier(x)));
  const list = $("techList");
  if (!nodes.length) { list.innerHTML = '<div class="gov-why" style="padding:10px">Nothing here matches.</div>'; return; }
  const byDepth = new Map();
  for (const x of nodes) { if (!byDepth.has(x.depth)) byDepth.set(x.depth, []); byDepth.get(x.depth).push(x); }
  const pos = new Map();
  const depths = [...byDepth.keys()].sort((a, b) => a - b);
  const colOf = new Map(depths.map((d, i) => [d, i]));
  for (const d of depths) {
    const col = byDepth.get(d);
    col.sort((a, b) => { const key = x => { const ps = x.req.map(k => pos.get(k)).filter(Boolean); return ps.length ? ps.reduce((s2, p) => s2 + p.row, 0) / ps.length : 99; }; return key(a) - key(b); });
    col.forEach((x, i) => pos.set(x.id, { col: colOf.get(d), row: i }));
  }
  const maxRow = Math.max(...[...pos.values()].map(p => p.row));
  const W = depths.length * COL_W + 30, H = (maxRow + 1) * ROW_H + 30;
  const cx = x => 20 + pos.get(x.id).col * COL_W, cy = x => 20 + pos.get(x.id).row * ROW_H;
  let svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">`;
  for (const x of nodes) for (const k of x.req) {
    if (!pos.has(k)) continue;
    const p = TECH[k], x1 = cx(p) + NODE_W, y1 = cy(p) + NODE_H / 2, x2 = cx(x), y2 = cy(x) + NODE_H / 2;
    svg += `<path class="tlink" d="M${x1},${y1} C${x1 + 24},${y1} ${x2 - 24},${y2} ${x2},${y2}"/>`;
  }
  for (const x of nodes) {
    const researching = r && r.id === x.id;
    const cls = known(x.id) ? "done" : researching ? "researching" : t.canResearch(x.id) ? "avail" : "locked";
    const sub = known(x.id) ? "researched" : researching ? Math.round(r.t / techTime(x) * 100) + "%" : `${techCost(x)} DM · ${Math.round(techTime(x) / 6) / 10} min`;
    svg += `<g class="tnode ${cls}" data-tech="${x.id}"><rect x="${cx(x)}" y="${cy(x)}" width="${NODE_W}" height="${NODE_H}" rx="9"/>
      <text x="${cx(x) + NODE_W / 2}" y="${cy(x) + 17}" text-anchor="middle">${esc(x.name)}${known(x.id) ? " ✓" : ""}</text>
      <text class="sub" x="${cx(x) + NODE_W / 2}" y="${cy(x) + 31}" text-anchor="middle">${sub}</text></g>`;
  }
  list.innerHTML = svg + "</svg>";
  const describe = x => { const req = x.req.length ? ` — needs ${x.req.map(k => TECH[k].name + (known(k) ? " ✓" : "")).join(", ")}` : ""; $("techDesc").textContent = `${x.name}: ${x.desc}${req}`; };
  if (techHover && TECH[techHover]) describe(TECH[techHover]);
  list.querySelectorAll(".tnode").forEach(g => {
    const x = TECH[g.dataset.tech];
    g.addEventListener("click", () => { if (t.canResearch(x.id)) { t.research(x.id); drawTech(t); } else describe(x); });
    g.addEventListener("mouseenter", () => { techHover = x.id; describe(x); });
  });
}
let lordCamp = null;
G.showLord = c => { if (c) { lordCamp = c; showOverlay("lord", true); } else if (overlay === "lord") showOverlay("lord", false); };
G.showGov = (on, tab) => { if (tab) govTab = tab; showOverlay("gov", on); if (on) renderGov(true); };

// the settlement at a glance
setInterval(() => {
  const tb = $("townbar"), t = G.town;
  if (!tb) return;
  const on = !!t && G.mode === "play";
  tb.classList.toggle("hidden", !on);
  if (!on) return;
  // just under the objective, however many lines it runs to
  const ob = $("objective"), obOn = ob && !ob.classList.contains("hidden");
  tb.style.top = (obOn ? ob.offsetTop + ob.offsetHeight + 8 : 24) + "px";
  // (out in a settlement of the forest, its own name and stores)
  const here = t.inColony && G.player && t.inColony(G.player.pos.x, G.player.pos.z), S = here ? t.viewFor(here).S : t.S;
  tb.innerHTML = `${here ? `<span class="tname">${esc(here.name)}</span>` : ""}${!here && S.name ? `<span class="tname">${esc(S.name)}</span>` : ""}<span class="tb" title="logs in the stores, and room for"><img src="${ICON.logs}" alt="">${S.store} / ${t.storeCap}<small>logs</small></span><span class="tb" title="rye"><img src="${ICON.rye}" alt="">${S.rye}<small>rye</small></span><span class="tb" title="bread"><img src="${ICON.bread}" alt="">${S.bread || 0}<small>bread</small></span>${S.meat > 0 ? `<span class="tb" title="meat"><img src="${ICON.meat}" alt="">${S.meat}<small>meat</small></span>` : ""}<span class="tb tseed" title="rye seed: a new field takes one"><img src="${ICON.seeds}" alt="">${+(S.seed || 0).toFixed(1)}<small>seed</small></span>${t.foodDays ? (fd => `<span class="tb tfood${fd < 2 ? " low" : ""}" title="how long the food in the stores lasts everyone">${fd < 10 ? fd.toFixed(1) : Math.round(fd)} days' food</span>`)((here ? t.viewFor(here) : t).foodDays()) : ""}<span class="tb" title="the settlement's money, in marks"><img src="${ICON.coin}" alt="">${dm(S.coin)}<small>DM</small></span>${(S.stone > 0 ? `<span class="tb" title="stone: the stores hold ${(here ? t.viewFor(here) : t).stoneCap}"><img src="${ICON.stone}" alt="">${S.stone} / ${(here ? t.viewFor(here) : t).stoneCap}<small>stone</small></span>` : "")}${[["planks", "planks"], ["bricks", "bricks"], ["ore", "ore"], ["iron", "iron"], ["tools", "tools"], ["spears", "weapon"], ["swords", "weapon"], ["battleaxes", "weapon"], ["muskets", "musket"]].filter(([k]) => S[k] > 0).map(([k, ic]) => `<span class="tb" title="${k}"><img src="${ICON[ic]}" alt="">${S[k]}<small>${k}</small></span>`).join("")}<span class="tb tseason" title="the season">${G.town.season || ""}</span><span class="tb tbeds${S.people.length + 2 > t.beds ? " low" : ""}" title="${S.people.length + 2 > t.beds ? "more people than beds: build a cabin or make beds, or some will leave" : "people, and beds for them"}"><img src="${ICON.cabin}" alt="">${S.people.filter(q => !q.merc).length + 2} / ${t.beds}<small>people / beds</small></span>`;
}, 300);
// a question with set answers; resolves with the index of the one chosen
G.choose = (title, options) => new Promise(res => {
  $("askTitle").textContent = title;
  $("askInput").style.display = "none"; $("askOk").style.display = "none";
  $("askChoices").innerHTML = options.map((o, i) => `<button class="btn" data-i="${i}">${esc(o)}</button>`).join("");
  UI.show("ask", true);
  if (document.pointerLockElement) { freeMouse = true; document.exitPointerLock(); }
  setFreeLook(false);
  for (const b of $("askChoices").querySelectorAll("button")) b.onclick = () => {
    UI.show("ask", false); $("askChoices").innerHTML = ""; $("askInput").style.display = ""; $("askOk").style.display = "";
    if (G.mode === "play") lock();
    res(+b.dataset.i);
  };
});
// a question with a written answer; resolves with the text
G.ask = (title, value = "") => new Promise(res => {
  $("askTitle").textContent = title; $("askInput").value = value;
  UI.show("ask", true);
  if (document.pointerLockElement) { freeMouse = true; document.exitPointerLock(); }
  setFreeLook(false);
  setTimeout(() => { $("askInput").focus(); $("askInput").select(); }, 50);
  const done = () => { const v = $("askInput").value.trim() || value; UI.show("ask", false); $("askOk").onclick = null; $("askInput").onkeydown = null; if (G.mode === "play") lock(); res(v); };
  $("askOk").onclick = done;
  $("askInput").onkeydown = e => { e.stopPropagation(); if (e.key === "Enter") done(); };
});

// ---- the hotbar: nine slots along the bottom; 1-9 picks one; the axe's slot takes it out or puts it away ----
function hotbarItems() {
  if (G.arena) return G.arena.hotbar();
  const pl = G.player, out = [];
  const tl = G.body && G.body.tools;
  if (pl.hasAxe) out.push({ icon: "axe", name: tl && tl.axe >= 3 && G.town ? `${cap(TIER_NAME[tl.axe])} axe` : "Old felling axe", tool: "axe" });
  if (tl && tl.pick > 0 && (G.town || G.onMine)) out.push({ icon: "pick" + tl.pick, name: `${cap(TIER_NAME[tl.pick])} pickaxe`, tool: "pick" });
  // the best weapon the smith has made, if there is one: yours to take up
  const arm = G.town && G.town.playerArm && G.town.playerArm();
  // a sword of your own making, when it is the better blade (or there is no other)
  const own = G.town && tl && tl.sword > 0 && (!arm || arm !== "sword" || tl.sword >= 3) ? tl.sword : 0;
  if (arm && !(own && arm === "sword")) out.push({ icon: "weapon", name: ARMS[arm].name, tool: "arm", kind: arm });
  if (own) out.push({ icon: "sword" + own, name: `${cap(TIER_NAME[own])} sword, your own`, tool: "arm", kind: "sword" });
  if (pl.hasBow) { out.push({ icon: "bow", name: pl.bowMade ? "Your hunting bow" : "Henning's old bow", tool: "bow" }); out.push({ icon: "arrows", name: "Arrows", n: pl.arrows || 0 }); }
  if (tl && tl.musket) out.push({ icon: "musket", name: "Your musket", tool: "gun" });
  if (tl && tl.crossbow) { out.push({ icon: "crossbow", name: "Your crossbow", tool: "xbow" }); out.push({ icon: "bolts", name: "Bolts", n: tl.bolts || 0 }); }
  if (tl && tl.rod && G.world && G.world.fishing) out.push({ icon: "rod", name: "Fishing rod", tool: "rod" });
  if (pl.carryN > 0) out.push({ icon: "logs", name: "Spruce logs", n: pl.carryN });
  else if (UI.carrying && /ledger/i.test(UI.carrying)) out.push({ icon: "ledger", name: UI.carrying });
  for (const i of G.pack) out.push(i.icon === "spade" && tl && tl.spade >= 3 && G.town ? { ...i, name: `${cap(TIER_NAME[tl.spade])} spade` } : i);
  // (only what you carry: the settlement's stores are in the store chest — take bread from there to eat it)
  // what's left of each tool, for the bar under it
  if (tl) for (const i of out) { const k = i.tool === "axe" ? "axe" : i.tool === "pick" ? "pick" : i.icon && i.icon.startsWith("sword") ? "sword" : i.icon === "spade" ? "spade" : null; if (k) i.wear = toolLeft(G.body, k); }
  return out.slice(0, 9);
}
let hbSig = "";
function renderHotbar() {
  const hb = $("hotbar"); if (!hb) return;
  const show = G.mode === "play";
  hb.style.display = show ? "flex" : "none";
  if (!show) return;
  hb.classList.toggle("hidden-by-talk", !!UI.dialogOpen);
  document.body.classList.toggle("talking", !!UI.dialogOpen);
  const items = hotbarItems(), pl = G.player;
  // (food in the hand that's no longer on you — eaten up, or put away — leaves the hand empty)
  if (G.heldFood && !heldFood()) putFoodAway();
  const sel = selIndex(items);
  const sig = items.map(i => i.icon + (i.n ?? "") + (i.wear != null ? "w" + Math.round(i.wear * 40) : "")).join("|") + "#" + sel;
  if (sig === hbSig) return;
  hbSig = sig;
  hb.innerHTML = Array.from({ length: 9 }, (_, k) => {
    const it = items[k];
    return `<div class="hb${k === sel ? " sel" : ""}"><span class="k">${k + 1}</span>${it ? `<img src="${ICON[it.icon]}" alt="${esc(it.name)}" title="${esc(it.name)}">${it.n != null && it.n !== 1 ? `<span class="n">${esc(it.n)}</span>` : ""}${it.wear != null && it.wear < 1 ? `<span class="dur${it.wear < 0.15 ? " low" : ""}"><i style="width:${Math.round(it.wear * 100)}%"></i></span>` : ""}` : ""}</div>`;
  }).join("");
}
setInterval(renderHotbar, 200);
// the name of what's in your hand, for a moment, right below its slot — whenever it changes (the wheel or 1-9)
let hbLastSel = -2, hbNameT = 0;
function showHbName() {
  const hb = $("hotbar"); if (!hb || hb.style.display === "none") return;
  const items = hotbarItems(), sel = selIndex(items);
  if (sel === hbLastSel) return;
  const first = hbLastSel === -2; hbLastSel = sel;
  if (first || sel < 0 || !items[sel]) return;
  let el = $("hbName");
  if (!el) { el = document.createElement("div"); el.id = "hbName"; document.body.appendChild(el); }
  const slotEl = hb.children[sel]; if (!slotEl) return;
  const r = slotEl.getBoundingClientRect(), hr = hb.getBoundingClientRect();
  el.textContent = items[sel].name;
  el.style.left = (r.left + r.width / 2) + "px"; el.style.top = (hr.bottom + 2) + "px";
  el.classList.add("on"); clearTimeout(hbNameT); hbNameT = setTimeout(() => el.classList.remove("on"), 1600);
}
setInterval(showHbName, 60);
// what a thing is, right below it, when the pointer is over it: the bar, the inventory, the chests
{
  let tip = null;
  addEventListener("mouseover", e => {
    const t = e.target.closest && e.target.closest(".mc-slot[data-i], #hotbar .hb, .mc-slot[data-tip]");
    if (!t) { if (tip) tip.classList.remove("on"); return; }
    const it = t.dataset.i != null ? invItems[+t.dataset.i] : null;
    const img = t.querySelector("img");
    const name = (it && it.name) || t.dataset.tip || (img && (img.title || img.alt));
    if (!name) { if (tip) tip.classList.remove("on"); return; }
    if (!tip) { tip = document.createElement("div"); tip.id = "tipBelow"; document.body.appendChild(tip); }
    const r = t.getBoundingClientRect();
    tip.textContent = name + (it && it.n != null && it.n !== 1 ? ` · ${it.n}` : "");
    tip.style.left = (r.left + r.width / 2) + "px"; tip.style.top = (r.bottom + 3) + "px";
    tip.classList.add("on");
  });
}
addEventListener("keydown", e => {
  if (G.mode !== "play" || overlay || !/^Digit[1-9]$/.test(e.code)) return;
  // (in a fight of companies the numbers are your orders; only the wheel's turns change your weapon)
  if (G.arena && G.arena.takesNumbers && G.arena.takesNumbers(e)) return;
  const it = hotbarItems()[+e.code.slice(5) - 1];
  const pl = G.player, blade = pl.blade || "axe";
  // food in the hand: put away first. If what you picked is already out behind it (the axe, a blade, the bow), that's
  // all — it's in your hand again, not put away by the same press
  const holding = heldFood(), same = holding && it && it.icon === holding.icon && !!it.fromStore === !!holding.fromStore;
  if (holding) {
    putFoodAway();
    if (it && ((it.tool === "axe" && pl.axe && blade === "axe") || (it.tool === "arm" && pl.axe && blade === it.kind) || (it.tool === "pick" && pl.axe && blade === "pick") || (it.tool === "bow" && pl.bow) || (it.tool === "gun" && pl.gun && (pl.gunIs || "musket") === (it.kind || "musket")))) return;
  }
  // the rod: out, or away (anything else taken up puts it away first)
  if (it && it.tool === "rod") { G.toggleRod && G.toggleRod(!G.rodOut); return; }
  if (it && G.rodOut && (it.tool || FOOD[it.icon])) { G.toggleRod && G.toggleRod(false); if (it.tool === "axe") { pl.blade = "axe"; pl.holsterAxe(false); return; } }
  if (it && it.tool === "axe") { if (pl.axe && blade !== "axe") pl.wield("axe"); else { pl.blade = "axe"; pl.holsterAxe(!!pl.axe); } }
  if (it && it.tool === "arm") { if (pl.axe && blade === it.kind) { pl.giveAxe(false); pl.hasAxe = true; pl.blade = "axe"; } else pl.wield(it.kind); }
  if (it && it.tool === "pick") { if (pl.axe && blade === "pick") { pl.giveAxe(false); pl.hasAxe = true; pl.blade = "axe"; } else pl.wield("pick"); }
  if (it && it.tool === "bow") G.player.showBow(!G.player.bow);
  // (the musket or the pistol: the one asked for, in place of the other)
  if (it && it.tool === "gun") { const k = it.kind || "musket"; if (pl.gun && (pl.gunIs || "musket") === k) pl.showGun(false); else { if (pl.gun) pl.showGun(false); pl.gunKind = k; pl.showGun(true); } }
  if (it && it.tool === "xbow") G.player.showXbow(!G.player.xbow);
  else if (it && G.player.xbow && (it.tool || FOOD[it.icon])) G.player.showXbow(false);
  // food: taken in the hand (the number again puts it away); a click eats it
  if (it && FOOD[it.icon] && !same) holdFood(it);
});
// which slot is in your hand now (-1: none)
function selIndex(items) {
  const pl = G.player, hf = G.heldFood;
  return items.findIndex(i => hf ? i.icon === hf.icon && !!i.fromStore === hf.fromStore : (i.tool === "axe" && pl.axe && (pl.blade || "axe") === "axe") || (i.tool === "arm" && pl.axe && pl.blade === i.kind) || (i.tool === "pick" && pl.axe && pl.blade === "pick") || (i.tool === "bow" && pl.bow) || (i.tool === "gun" && pl.gun && (pl.gunIs || "musket") === (i.kind || "musket")) || (i.tool === "xbow" && pl.xbow) || (i.tool === "rod" && G.rodOut));
}
// the wheel: the next thing along the bar (or the one before) into your hand — tools, weapons, the bow and food; logs,
// arrows and the like are passed over. A notch a step (a trackpad's run of little nudges is gathered into notches)
let wheelAcc = 0, wheelAt = 0;
addEventListener("wheel", e => {
  // in the free camera the wheel is its pace: up quicker, down slower, a step a notch, from a crawl to twenty times as fast
  if (G.freecam && G.mode === "play") {
    wheelAcc += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    const now = performance.now();
    if (Math.abs(wheelAcc) < 40 || now - wheelAt < 60) return;
    const f = G.freecam, up = wheelAcc < 0; wheelAcc = 0; wheelAt = now;
    f.mul = Math.min(20, Math.max(0.25, (f.mul || 1) * (up ? 1.4 : 1 / 1.4)));
    UI.hint(`Free camera pace: ×${f.mul < 1 ? f.mul.toFixed(2) : f.mul < 10 ? f.mul.toFixed(1) : Math.round(f.mul)}`, 1.2);
    return;
  }
  if (G.mode !== "play" || overlay || UI.dialogOpen || (G.town && G.town.planning)) return;
  // (a window open over the game — the plans, who's here, the news — has the wheel to itself, to scroll; and a plan
  //  being laid out keeps what's in your hand)
  const M = G.mp; if (M && (M.menuOpen || M.listOpen || M.newsOpen || M.build)) return;
  if (e.target && e.target.closest && e.target.closest("#buildmenu, .panel, .mc-panel, #mpPlayers, #mpNews")) return;
  wheelAcc += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
  const now = performance.now();
  if (Math.abs(wheelAcc) < 40 || now - wheelAt < 110) return;
  const dir = Math.sign(wheelAcc); wheelAcc = 0; wheelAt = now;
  const items = hotbarItems(), can = i => i && (i.tool || FOOD[i.icon]);
  if (!items.some(can)) return;
  let k = selIndex(items);
  for (let n = 0; n < items.length; n++) {
    k = ((k < 0 && dir < 0 ? items.length : k) + dir + items.length) % items.length;
    if (can(items[k])) break;
  }
  if (k === selIndex(items)) return;
  const ev = new KeyboardEvent("keydown", { code: "Digit" + (k + 1), key: String(k + 1) }); ev.fromWheel = true; dispatchEvent(ev);
}, { passive: true });
// the food in your hand, if any (found again among what you carry, as the bar is rebuilt)
function heldFood() { const h = G.heldFood; if (!h) return null; return hotbarItems().find(i => i.icon === h.icon && !!i.fromStore === h.fromStore) || null; }
function holdFood(it) {
  if (G.working && G.time < G.working.until && G.working.kind !== "food") return;
  G.heldFood = { icon: it.icon, fromStore: !!it.fromStore }; FOLEY.packOut(0.3);
  G.working = { kind: "food", food: it.icon, until: Infinity, quiet: true };
  if (!holdFood.told) { holdFood.told = true; UI.hint(`${it.name} in your hand — click to eat. Press ${hotbarItems().indexOf(it) + 1} again to put it away.`, 4); }
}
function putFoodAway() { G.heldFood = null; if (G.working && (G.working.kind === "food" || G.working.kind === "eat")) G.working = null; }
// a click with food in the hand: a bite (and the food stays in the hand while there's more of it)
G.eatHeld = () => { const it = heldFood(); if (!it) { putFoodAway(); return; } eat(it); };
G.foodInHand = () => !!G.heldFood;
// eating: the number of something you can eat puts it to your mouth
function eat(it) {
  const f = it.icon === "dish" ? { ...FOOD.dish, fill: it.fill || FOOD.dish.fill, raw: false, half: !!it.raw } : FOOD[it.icon], b = G.body;
  if (!f || !b || (G.working && G.time < G.working.until && G.working.kind !== "food")) return;
  if (b.hunger > 0.97) { UI.hint("You're not hungry.", 1.6); return; }
  // raw meat: a warning first; press again and you eat it anyway, and take the plague with it
  if (f.raw && !(eat.armed && eat.armed > performance.now())) { eat.armed = performance.now() + 3000; UI.hint("That's raw. Cook it at the fire first (hold F there) — raw meat brings the plague. Press again to eat it anyway.", 4); return; }
  eat.armed = 0;
  G.working = { kind: "eat", food: it.icon, until: G.time + f.secs };
  const g0 = G.time;
  const done = setInterval(() => {
    if (!G.working || G.working.kind !== "eat") { clearInterval(done); return; }
    if (G.time < g0 + f.secs - 0.05) return;
    clearInterval(done);
    b.hunger = Math.min(1, b.hunger + f.fill); b.dirty = true;
    if (it.icon === "dish" && it.stars >= 4) { G.health = Math.min(1, (G.health ?? 1) + 0.12 * (it.stars - 3)); UI.hint(it.stars >= 5 ? "That was a meal fit for a burgher. You feel it in your bones." : "A good meal. It puts heart in you.", 3); }
    if (f.half && Math.random() < 0.5 && !(b.plague > 0)) { b.plague = PLAGUE_SECS; UI.hint("It was raw in the middle. By evening you're shaking with fever — the plague.", 6); }
    if (f.raw && !(b.plague > 0)) { b.plague = PLAGUE_SECS; UI.hint("You ate it raw. By evening you're shaking with fever — the plague. Nothing mends while you have it; a hospital could cure it.", 7); }
    if (it.fromStore) { if (G.town.S.bread > 0) { G.town.S.bread--; G.town.persist && G.town.persist(); } }
    // (in Frontier, what's in your pack is the server's: it takes the one eaten, and mends you for it)
    else if (it.mp && G.mp && G.mp.net) G.mp.net.send({ t: "eat", k: { fish: "food", meat: "meat", cookedmeat: "roast" }[it.icon] });
    else { it.n = (it.n || 1) - 1; if (it.n <= 0) G.pack.splice(G.pack.indexOf(it), 1); }
    // back to holding what's left of it, or the hand empty
    if (G.heldFood) { if (heldFood()) G.working = { kind: "food", food: it.icon, until: Infinity, quiet: true }; else putFoodAway(); }
  }, 60);
}

// ---- the full map (J) ----
// the wheel zooms about the point under the cursor; dragging moves the sheet
// ---- marking out new ground on the map: a line dragged through the trees, and the ground behind it claimed ----
const grow = { mode: false, pts: null, drawing: false, check: null };
function mapWorldAt(e) {
  const mv = G.mapView; if (!mv || !mv.S) return null;
  const r = $("bigmapCanvas").getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  return [mv.cx + (mx - mv.W / 2) / mv.S, mv.cz + (my - mv.H / 2) / mv.S];
}
function growReset() { grow.mode = false; grow.pts = null; grow.drawing = false; grow.check = null; $("bigmap").classList.remove("drawing"); }
function growBar() {
  const t = G.town, bar = $("bmGrow");
  const due = t && t.roomDue && t.S.lobes ? t.roomDue() : 0;
  if (!t || !t.S.lobes || (!due && !grow.mode)) { bar.classList.add("hidden"); return; }
  bar.classList.remove("hidden");
  const btn = $("bmGrowBtn"), txt = $("bmGrowText"), cancel = $("bmGrowCancel");
  cancel.classList.toggle("hidden", !grow.mode);
  if (!grow.mode) { txt.textContent = `Room to grow (${t.pop} of you) — ${due > 1 ? `${due} claims` : "one claim"} to make.`; btn.textContent = "Mark out new ground"; btn.disabled = false; return; }
  const c = grow.check;
  if (!c || !grow.pts || grow.pts.length < 2) { txt.textContent = "Hold the left button and draw from the settlement's edge out round the ground you want, and back to the edge."; btn.textContent = "Claim it"; btn.disabled = true; return; }
  txt.innerHTML = grow.drawing ? `Drawing… ${c.area} square paces so far — bring it back to the edge` : c.ok ? `${c.trees} trees to fell · ${c.area} square paces of new ground` : `<span class="bad">${esc(c.why)}</span>`;
  btn.textContent = "Claim it"; btn.disabled = !c.ok || grow.drawing;
}
$("bmGrowBtn").onclick = () => {
  const t = G.town; if (!t) return;
  if (!grow.mode) { grow.mode = true; $("bigmap").classList.add("drawing"); bigMapSoon(); return; }
  if (grow.check && grow.check.ok && t.claim(grow.pts)) { growReset(); showOverlay("bigmap", false); }
};
$("bmGrowCancel").onclick = () => { growReset(); bigMapSoon(); };
// (a drag or a turn of the wheel asks for a redraw; it is drawn once, on the next frame, however many came)
let bigMapQueued = false;
G.mapRedraw = () => bigMapSoon();
function bigMapSoon() { if (bigMapQueued) return; bigMapQueued = true; requestAnimationFrame(() => { bigMapQueued = false; if (overlay === "bigmap") renderBigMap(); }); }
$("bigmap").addEventListener("wheel", e => {
  const mv = G.mapView; if (!mv || !mv.S) return;
  e.preventDefault();
  const r = $("bigmapCanvas").getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  const wx = mv.cx + (mx - mv.W / 2) / mv.S, wz = mv.cz + (my - mv.H / 2) / mv.S;
  const z0 = mv.zoom;
  // (as close as a few pixels to the metre, however big the land: on the Earth that's a long way in)
  mv.zoom = clamp(mv.zoom * Math.exp(-e.deltaY * 0.0015), 1, Math.max(8, 4 / (mv.S / z0)));
  const S1 = mv.S * mv.zoom / z0;
  mv.ox += (wx - (mx - mv.W / 2) / S1) - mv.cx; mv.oz += (wz - (my - mv.H / 2) / S1) - mv.cz;
  if (mv.zoom === 1) { mv.ox = 0; mv.oz = 0; }
  if (G.mapUsed && mv.zoom > 1.6) G.mapUsed.zoomed = true;
  bigMapSoon();
}, { passive: false });
{
  let drag = null;
  $("bigmap").addEventListener("mousedown", e => {
    if (e.target.closest && e.target.closest(".bm-grow")) return;
    // marking out ground: a drag draws the line instead of moving the sheet
    if (grow.mode) { const p = mapWorldAt(e); if (p) { grow.pts = [p]; grow.drawing = true; bigMapSoon(); } return; }
    drag = { x: e.clientX, y: e.clientY }; $("bigmap").classList.add("dragging");
  });
  addEventListener("mouseup", () => { drag = null; $("bigmap").classList.remove("dragging"); if (grow.drawing) { grow.drawing = false; bigMapSoon(); } });
  addEventListener("mousemove", e => {
    // (a point every pace or so, as the pen goes)
    if (grow.drawing && overlay === "bigmap") { const p = mapWorldAt(e), l = grow.pts[grow.pts.length - 1]; if (p && Math.hypot(p[0] - l[0], p[1] - l[1]) > 1.2) { grow.pts.push(p); bigMapSoon(); } return; }
    const mv = G.mapView; if (!drag || !mv || !mv.S || overlay !== "bigmap") return;
    mv.ox -= (e.clientX - drag.x) / mv.S; mv.oz -= (e.clientY - drag.y) / mv.S;
    drag = { x: e.clientX, y: e.clientY };
    bigMapSoon();
  });
}
// a right-click on the map: a waypoint there (or, on the one you have, taken away)
$("bigmap").addEventListener("mousemove", e => { const p = mapWorldAt(e); G.mapHover = p; if (G.world && G.world.land) bigMapSoon(); });
$("bigmap").addEventListener("mouseleave", () => { G.mapHover = null; bigMapSoon(); });
$("bigmap").addEventListener("contextmenu", e => {
  e.preventDefault();
  if (grow.mode) return;
  const p = mapWorldAt(e); if (!p) return;
  const wp = G.waypoint, mv = G.mapView;
  if (wp && wp.w === G.world && Math.hypot(wp.x - p[0], wp.z - p[1]) * mv.S < 14) { G.waypoint = null; UI.hint("Waypoint taken away.", 1.6); }
  else { G.waypoint = { x: p[0], z: p[1], w: G.world }; UI.hint("Waypoint set — follow the beam of light. Right-click it on the map to take it away.", 3); }
  UISFX.click(); bigMapSoon();
});
// the context, but reporting the size the map is drawn at (its methods bound once, not on every call)
let _bigProxy = null;
function bigProxy(c, sub) {
  if (_bigProxy && _bigProxy.c === c) { _bigProxy.box.sub = sub; return _bigProxy.p; }
  const bound = new Map(), box = { sub };
  const p = new Proxy(c, {
    get: (t, k) => { if (k === "canvas") return box.sub.canvas; const v = t[k]; if (typeof v !== "function") return v; let f = bound.get(k); if (!f) bound.set(k, f = v.bind(t)); return f; },
    set: (t, k, v) => { t[k] = v; return true; },
  });
  _bigProxy = { c, p, box };
  return p;
}
function renderBigMap() {
  const cv = $("bigmapCanvas"), w = G.world;
  const dpr = Math.min(2, devicePixelRatio || 1);
  const cssW = Math.min(innerWidth - 40, (innerHeight - 40) * 1.45), cssH = Math.min(innerHeight - 40, cssW / 1.45);
  if (cv.width !== Math.round(cssW * dpr)) { cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr); cv.style.width = cssW + "px"; cv.style.height = cssH + "px"; }
  // (the key and "J close" beside the sheet where there's room for them, or else in its corners, inside the frame:
  //  in a narrow window, set by the window's corners, they hung half over its edge)
  { const gx = (innerWidth - cssW) / 2, gy = (innerHeight - cssH) / 2, key = document.querySelector("#bigmap .bigmap-key"), cl = document.querySelector("#bigmap .bm-close");
    if (key) { const out = gx >= key.offsetWidth + 28; key.style.left = (out ? 16 : gx + 14) + "px"; key.style.bottom = (out ? 16 : gy + 14) + "px"; }
    if (cl) { const out = gx >= 90; cl.style.right = (out ? 22 : gx + 24) + "px"; cl.style.top = (out ? 44 : gy + 128) + "px"; cl.classList.toggle("in", !out); }
    // (and the bar for marking out new ground kept clear of the key, beside it rather than over it)
    const gb = $("bmGrow"); if (gb && key) { gb.style.left = ""; gb.style.transform = ""; const kr = key.getBoundingClientRect(), br = gb.getBoundingClientRect(); if (!gb.classList.contains("hidden") && kr.width && br.left < kr.right + 12 && br.top < kr.bottom) { gb.style.left = (kr.right + 12) + "px"; gb.style.transform = "none"; } } }
  const c = cv.getContext("2d");
  c.setTransform(1, 0, 0, 1, 0, 0);
  const W = cv.width / dpr, H = cv.height / dpr;
  const b = w.mapBounds || { x0: -100, x1: 100, z0: -100, z1: 100 };
  // the whole sheet at zoom 1; the wheel looks closer, a drag moves the sheet
  const mv = G.mapView || (G.mapView = { zoom: 1, ox: 0, oz: 0 });
  const S0 = Math.min((W - 60) / (b.x1 - b.x0), (H - 60) / (b.z1 - b.z0)), S = S0 * mv.zoom;
  const span = Math.max(b.x1 - b.x0, b.z1 - b.z0) / 2;
  mv.ox = clamp(mv.ox, -span, span); mv.oz = clamp(mv.oz, -span, span);
  const cx = (b.x0 + b.x1) / 2 + mv.ox, cz = (b.z0 + b.z1) / 2 + mv.oz;
  mv.S = S; mv.W = W; mv.H = H; mv.cx = cx; mv.cz = cz;
  const X = x => W / 2 + (x - cx) * S, Z = z => H / 2 + (z - cz) * S;
  // draw at CSS size into a scaled context; the map code reads the canvas size, so give it one that matches
  const sub = { canvas: { width: W, height: H } };
  c.save(); c.scale(dpr, dpr);
  const proxy = bigProxy(c, sub);
  drawMap(proxy, X, Z, S, true, cx, cz, Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / mv.zoom);
  // the ground being marked out: shaded, the line staked, green if it will do and red if not
  grow.check = grow.mode && grow.pts && G.town ? G.town.claimFor(grow.pts) : null;
  if (grow.check && grow.pts.length >= 2) {
    const q = grow.check, col = grow.drawing ? "120,90,40" : q.ok ? "46,120,60" : "170,50,35";
    c.fillStyle = `rgba(${col},0.25)`; c.beginPath(); q.poly.forEach(([x, z], i) => i ? c.lineTo(X(x), Z(z)) : c.moveTo(X(x), Z(z))); c.closePath(); c.fill();
    // the line as drawn, in ink; the join back to the start (through the settlement) dotted
    c.strokeStyle = MAPINK; c.lineWidth = 2.5; c.lineJoin = "round"; c.beginPath(); grow.pts.forEach(([x, z], i) => i ? c.lineTo(X(x), Z(z)) : c.moveTo(X(x), Z(z))); c.stroke();
    const a = grow.pts[0], b = grow.pts[grow.pts.length - 1];
    c.strokeStyle = `rgba(${col},0.9)`; c.lineWidth = 1.5; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(X(b[0]), Z(b[1])); c.lineTo(X(a[0]), Z(a[1])); c.stroke(); c.setLineDash([]);
    for (const [x, z] of [a, b]) { c.fillStyle = `rgb(${col})`; c.beginPath(); c.arc(X(x), Z(z), 4, 0, Math.PI * 2); c.fill(); c.strokeStyle = MAPINK; c.lineWidth = 1.2; c.stroke(); }
  }
  growBar();
  // burnt, darkened edges
  const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72);
  g.addColorStop(0, "rgba(90,55,20,0)"); g.addColorStop(1, "rgba(70,40,15,0.55)");
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // a double ruled border
  c.strokeStyle = MAPINK; c.lineWidth = 2; c.strokeRect(10, 10, W - 20, H - 20); c.lineWidth = 0.8; c.strokeRect(15, 15, W - 30, H - 30);
  // the cartouche: the map's title in a scroll
  const t = w.mapTitle || "";
  c.font = `italic 26px ${MAPSERIF}`; const tw = c.measureText(t).width;
  c.fillStyle = "rgba(236,222,186,0.95)"; c.strokeStyle = MAPINK; c.lineWidth = 1.5;
  c.beginPath(); c.roundRect(30, 28, tw + 56, 50, 8); c.fill(); c.stroke();
  c.beginPath(); c.roundRect(35, 33, tw + 46, 40, 5); c.stroke();
  c.fillStyle = MAPINK; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText(t, 58, 54);
  mapCompass(c, W - 70, 80, 42);
  // a scale bar, in the measures of the day: as long as suits the view, from fifty paces to a hundred leagues
  const SCALES = [[37.5, "fifty paces"], [150, "two hundred paces"], [750, "a thousand paces"], [4800, "a league"], [24000, "five leagues"], [96000, "twenty leagues"], [480000, "a hundred leagues"]];
  const [m, word] = SCALES.find(([m]) => m * S >= 40) || SCALES[SCALES.length - 1], px = m * S;
  c.fillStyle = MAPINK; c.fillRect(34, H - 42, px, 4); c.fillStyle = "#e9dcb8"; c.fillRect(34 + px / 2, H - 41, px / 2 - 1, 2);
  c.font = `italic 12px ${MAPSERIF}`; c.fillStyle = MAPINK; c.textAlign = "left"; c.fillText(word, 34, H - 52);
  c.textAlign = "right"; c.fillText("right-click: set a waypoint", W - 30, H - 28);
  // under the pointer: where in the world, and what kind of country (on a land that knows)
  const hv = G.mapHover, L = w.land;
  if (hv && L && L.biomeAt && !(w.cave && w.cave.inside)) {
    const h = L.heightAt(hv[0], hv[1]); let t = h < 0 ? "the sea" : (L.biomeAt(hv[0], hv[1]) && (window.__BIOMES || {})[L.biomeAt(hv[0], hv[1])] || {}).name || "";
    if (L.kind === "earth") { const lon = L.lonOf(hv[0]), lat = L.latOf(hv[1]), dg = (v, p, n) => `${Math.abs(Math.round(v))}°${v >= 0 ? p : n}`; t = `${dg(lat, "N", "S")} ${dg(lon, "E", "W")}${t ? " · " + t : ""}`; }
    if (t) { c.textAlign = "center"; c.font = `italic 14px ${MAPSERIF}`; c.fillText(t, W / 2, H - 28); }
  }
  c.restore();
}
G.showMap = on => showOverlay("bigmap", on);

// ---- the guide: the first time you meet a thing, a card that says how it works; H, the book of them all ----
const guideSeen = () => { const s = loadSave() || {}; return s.tips || []; };
const guideQ = [];
let guidePage = null, guideShowing = false;
G.guide = id => {
  if (G.arena) return;            // (not in the middle of a duel)
  if (!GUIDE[id] || guideQ.includes(id) || window.__noGuide) return;
  if (guideSeen().includes("guide:" + id)) return;
  guideQ.push(id);
};
// (shown only when nothing else has the screen: no talk, no menu, no cutscene)
setInterval(() => {
  if (window.__manual && !window.__guideOn) return;     // (tests step the game themselves, and a card would stop them)
  if (!guideQ.length || guideShowing || G.mode !== "play" || overlay || UI.dialogOpen || G.cine || G.lockMove) return;
  const id = guideQ.shift();
  if (guideSeen().includes("guide:" + id)) return;
  writeSave({ tips: [...guideSeen(), "guide:" + id] });
  showGuideCard(id);
}, 400);
// (a key you've moved shown as the key you gave it)
function guideSteps(g) { return g.steps.map(t => `<li>${t.replace(/<kbd>([^<]+)<\/kbd>/g, (m, k) => `<kbd>${shownAs(k) || k}</kbd>`)}</li>`).join(""); }
function showGuideCard(id) {
  const g = GUIDE[id]; guideShowing = true; guidePage = id;
  $("gdKicker").textContent = g.kicker; $("gdTitle").textContent = g.title; $("gdSteps").innerHTML = guideSteps(g);
  const was = G.mode; G.mode = "lesson";
  if (document.pointerLockElement) { freeMouse = true; document.exitPointerLock(); }
  setFreeLook(false);
  SFX.pauseAll && SFX.pauseAll(true);
  const el = $("guideCard"); el.classList.remove("hidden");
  const done = () => {
    if (closed) return; closed = true;
    removeEventListener("keydown", key, true); $("guideOk").onclick = null;
    el.classList.add("hidden"); guideShowing = false;
    G.mode = was === "lesson" ? "play" : was; SFX.pauseAll && SFX.pauseAll(false);
    if (G.mode === "play") lock();
  };
  const key = e => { if (e.code === "Space" || e.code === "Enter" || e.code === "Escape" || e.code === "KeyF") { e.preventDefault(); e.stopImmediatePropagation(); G.holdLatch = true; done(); } };
  let closed = false;
  setTimeout(() => { if (!closed) addEventListener("keydown", key, true); }, 350);
  $("guideOk").onclick = done;
}
function renderGuide() {
  // (what you've met first; then the rest, paler, under "not met yet" — still there to read: a story begun from the
  //  chapters, or a question about what's ahead, found the book empty)
  const seen = guideSeen(), known = GUIDE_ORDER.filter(id => seen.includes("guide:" + id)), later = GUIDE_ORDER.filter(id => !known.includes(id));
  if (!GUIDE[guidePage]) guidePage = known[known.length - 1] || GUIDE_ORDER[0];
  const g = GUIDE[guidePage], btn = (id, cls) => `<button data-gd="${id}" class="${cls}${id === guidePage ? " on" : ""}">${esc(GUIDE[id].title)}</button>`;
  $("guideBody").innerHTML = `<div class="gd-grid"><div class="gd-list">${known.map(id => btn(id, "")).join("")}${later.length ? `<div class="gd-sub">${known.length ? "Not met yet" : "Nothing met yet — all of it, to read ahead"}</div>${later.map(id => btn(id, "later")).join("")}` : ""}</div>
    <div class="gd-page"><div class="ls-kicker">${esc(g.kicker)}</div><h4>${esc(g.title)}</h4><ol>${guideSteps(g)}</ol></div></div>`;
  for (const b of $("guideBody").querySelectorAll("[data-gd]")) b.onclick = () => { guidePage = b.dataset.gd; renderGuide(); };
}

// ---- pause ----
// a lesson: everything stops, the world goes grey behind a card, and on it goes when you have read it
G.lesson = () => new Promise(res => {
  if (overlay) showOverlay(overlay, false);
  const was = G.mode; G.mode = "lesson";
  if (document.pointerLockElement) { freeMouse = true; document.exitPointerLock(); }
  setFreeLook(false);
  SFX.pauseAll && SFX.pauseAll(true);
  const el = $("lesson"); el.classList.remove("hidden");
  const done = () => {
    if (closed) return; closed = true;
    removeEventListener("keydown", key); $("lessonOk").onclick = null;
    el.classList.add("hidden");
    G.mode = was === "lesson" ? "play" : was; SFX.pauseAll && SFX.pauseAll(false);
    if (G.mode === "play") lock();
    res();
  };
  const key = e => { if (e.code === "Space" || e.code === "Enter" || e.code === "Escape" || e.code === "KeyF") { e.preventDefault(); done(); } };
  let closed = false;
  setTimeout(() => { if (!closed) addEventListener("keydown", key); }, 300);
  $("lessonOk").onclick = done;
});
function pause() {
  if (G.mode !== "play") return;
  G.mode = "pause";
  // (in a game with others: no chapter to restart, and the game goes on without you while you're here)
  // (a fight: the duel or the battle begun again — never one with someone online)
  UI.show("btnRestart", G.arena ? !G.arena.net : !G.mp);
  $("btnRestart").textContent = restartWord();
  UI.show("btnPausePeople", !!G.mp);
  $("pause").querySelector(".sub").textContent = G.arena && !G.arena.net ? "The fight waits for you." : G.mp ? "The others play on while you're in here — your body stands where you left it." : "Your progress is kept at the start of every chapter, and as you work.";
  $("btnQuit").textContent = G.arena ? `Leave the ${G.arena.multi ? "battle" : "duel"} (counts as a loss)` : G.mp ? "Leave the game" : "Quit to title";
  setFreeLook(false);
  if (overlay) showOverlay(overlay, false);
  SFX.pauseAll && SFX.pauseAll(true);
  AUDIO.pauseBoom && AUDIO.pauseBoom();
  back = "pause";
  screen("pause");
}
function resume() {
  G.mode = "play";
  SFX.pauseAll && SFX.pauseAll(false);
  screen(null);
  lock();
}
$("btnResume").onclick = resume;
$("btnPauseSettings").onclick = () => { back = "pause"; screen("settings"); };
$("btnPauseControls").onclick = () => { back = "pause"; relabelControls(); screen("controls"); };
// (restarting throws away what you've done since the chapter began: the first click asks, a second within a few seconds does it)
let restartArmed = 0;
const restartWord = () => G.arena ? (G.arena.multi ? "Restart battle" : "Restart duel") : "Restart chapter";
$("btnRestart").onclick = () => {
  const b = $("btnRestart");
  if (Date.now() - restartArmed > 4000) {
    restartArmed = Date.now(); b.textContent = "Restart? Click again"; b.classList.add("armed");
    setTimeout(() => { if (Date.now() - restartArmed >= 3900) { b.textContent = restartWord(); b.classList.remove("armed"); } }, 4000);
    return;
  }
  restartArmed = 0; b.textContent = restartWord(); b.classList.remove("armed");
  SFX.pauseAll && SFX.pauseAll(false); screen(null); G.mode = "play"; lock();
  if (G.arena) { G.arena.restart(); return; }
  startChapter(G.chapter || 1);
};
$("btnQuit").onclick = () => { SFX.pauseAll && SFX.pauseAll(false); AUDIO.music(null); if (G.arena) { G.arena.fled = true; G.arena.finish(false, false); return; } if (G.mp) { G.mp.leave(); if (G.town && G.town.persist && !G.town.replica) G.town.persist(); mpDone(); toTitle(); openLobby(); return; } toTitle(); };
// (only a lock that was had and then lost pauses: a refused request can fire this too, and that's no reason to stop)
let hadLock = false;
document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement) { freeMouse = false; hadLock = true; return; }
  if (hadLock && G.mode === "play" && !freeMouse) pause();
  hadLock = false;
});
addEventListener("keydown", e => {
  // (a battle's letters pick out the arms of your company: theirs, not the books')
  if (G.arena && G.arena.takesKey && G.arena.takesKey(e)) return;
  // (a game with others has keys of its own: talking, the people here, building)
  if (G.mp && G.mp.key(e)) return;
  if (e.code === "Escape" && G.mode === "pause" && !document.pointerLockElement) { /* the browser ate the first Escape */ }
  // with no lock to lose, Escape has to pause by hand
  if (e.code === "Escape" && G.mode === "play" && input.freeLook) pause();
  if (e.code === "KeyT" && !e.repeat && G.mode === "play") showOverlay("inventory", overlay !== "inventory");
  if (e.code === "KeyP" && !e.repeat && G.mode === "play") showOverlay("skills", overlay !== "skills");
  if (e.code === "Tab" && !e.repeat && G.mode === "play") { e.preventDefault(); showOverlay("keysRef", overlay !== "keysRef"); }
  if (e.code === "KeyH" && !e.repeat && G.mode === "play") showOverlay("guideBook", overlay !== "guideBook");
  // X: down off the horse, wherever you are; it goes home to the stable by itself
  if (e.code === "KeyX" && !e.repeat && G.mode === "play" && G.player && G.player.horse) {
    if (G.mp && G.mp.dismount) G.mp.dismount(); else G.player.dismount();
    const st = G.town && G.town.S.buildings.find(b => b.type === "stable" && b.done); if (st) G.town.show(st);
    UI.hint("You get down. The horse trots home to the stable.", 3);
  }
  // ; : the free camera — the view flies loose of you (WASD, Space up, C down, Shift quicker); ; again to come back
  // (and ; always brings you back, whatever is open)
  if (e.code === "Semicolon" && !e.repeat && G.mode === "play" && (!overlay || G.freecam)) { const on = G.toggleFreecam(); UI.hint(on ? "Free camera: WASD to fly, Space up, C down, Shift quicker, the mouse wheel for its pace. ; to come back." : "Back in yourself.", on ? 4 : 1.5); }
  if (e.code === "KeyJ" && !e.repeat && G.mode === "play") {
    if (!G.hasMap && overlay !== "bigmap") UI.hint("You haven't a map.", 2.5);
    else showOverlay("bigmap", overlay !== "bigmap");
  }
  if (e.code === "KeyB" && !e.repeat && G.mode === "play" && G.town && !G.town.planning) showOverlay("buildmenu", overlay !== "buildmenu");   // (while a plan is out, B puts it away instead: the town sees that itself)
  if (e.code === "KeyV" && !e.repeat && G.mode === "play") {
    if (overlay === "inspect") showOverlay("inspect", false);
    else if (G.town && !G.town.planning && !overlay) {
      const b = G.town.buildingAt();
      if (!b) UI.hint("Look at a building and press V to see it up close.", 2.5);
      else { inspB = b; inspSig = ""; showOverlay("inspect", true); }
    }
  }
  if (e.code === "KeyG" && !e.repeat && G.mode === "play") {
    if (!G.town && overlay !== "gov") UI.hint("There is no settlement to govern yet.", 2.5);
    else showOverlay("gov", overlay !== "gov");
  }
  if (e.code === "Escape" && overlay) { showOverlay(overlay, false); return; }
  // F closes whatever menu is open, as Escape does (not while typing in a box); held F doesn't then reopen it
  if (e.code === "KeyF" && !e.repeat && overlay && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || "")) { showOverlay(overlay, false); G.holdLatch = true; return; }
  // M takes the mouse into the game, or gives it back
  if (e.code === "KeyM" && !e.repeat) {
    if (G.mode === "pause") resume();
    else if (G.mode === "play") toggleMouse();
  }
});
// (on the free cursor, any click asks for the lock again: the moment it comes, turning has no edge)
addEventListener("mousedown", e => { if (G.mode === "play" && input.freeLook && !G.deploying && !document.pointerLockElement && !overlay && e.target === renderer.domElement && !(G.mp && (G.mp.menuOpen || G.mp.listOpen || G.mp.newsOpen))) { try { const p = renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} } }, true);
// a click on the world while playing re-takes the mouse
renderer.domElement.addEventListener("click", () => { if (G.mode === "play" && !document.pointerLockElement && !overlay) lock(); });

// ---- the loop ----
const URL_SPEED = +(new URLSearchParams(location.search).get("speed") || 0);
let last = performance.now();
let lastDrawn = 0;
let menusEl = null, stillDrawn = 0;
addEventListener("resize", () => { G.redraw = true; });
function loop(now) {
  // (a frame cap skips frames that come too soon, and the time they would have had goes to the next)
  const cap = G.settings.cap || 0;
  if (cap && now - lastDrawn < 1000 / cap - 1.5) { requestAnimationFrame(loop); return; }
  meterFps((now - (lastDrawn || now)) / 1000);
  lastDrawn = now;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  // (tests step the game themselves; the developer's panel, or ?speed=N on the address, hurries it — as so many
  //  ordinary steps one after another, only the last of them drawn, so a hurried world moves as the real one does)
  // (and nothing drawn behind the menu's painted backdrop, which covers the whole window: the title drew the empty
  //  scene and its finishing passes a hundred times a second, unseen, warming the computer while you chose)
  // (paused on your own, or reading a lesson's card, the world holds still: drawn a couple of times and then left as it
  //  is under the menu or the card, until a setting changes or the window does — the same picture had been drawn over
  //  again every frame)
  const still = (G.mode === "pause" || G.mode === "lesson") && !G.mp && !(G.arena && G.arena.net);
  if (!still) stillDrawn = 0;
  const held = still && stillDrawn >= 2 && !G.redraw;
  if (still && !held) { stillDrawn++; G.redraw = false; }
  const M = menusEl || (menusEl = document.getElementById("menus")), covered = held || (!!M && M.classList.contains("backdrop") && !M.classList.contains("hidden"));
  if (!window.__manual) { const k = Math.max(1, Math.min(8, Math.round(G.devSpeed || URL_SPEED || 1))); for (let i = 1; i < k; i++) frame(dt, true); frame(dt, covered); }
  requestAnimationFrame(loop);
}

// the title screen stands over a slow view of nothing in particular
setAtmo("evening");
applySettings();
toTitle();
try { FOLEY.install(SFX); } catch (e) {}
addEventListener("pointerdown", () => { AUDIO.init(); applySettings(); FOLEY.warm(); if (G.mode === "title") AUDIO.music("title"); }, { once: true });
requestAnimationFrame(loop);
// models from Blender, if any are listed, are loaded before the first chapter can start
loadModels().finally(() => $("loading").remove());
// the graphics lost (a driver that gives up, on some Windows machines): what you have is saved, the page starts again,
// and you're put straight back into your game, rather than left looking at a frozen picture
renderer.domElement.addEventListener("webglcontextlost", e => {
  e.preventDefault();
  console.error("Reckoning: the graphics were lost — saving and starting again");
  // (lost again within a few minutes: the card's struggling — the lightest graphics from now on, rather than going round
  //  and round)
  try {
    const t = Date.now(), last = +(sessionStorage.getItem("reckoning.lost") || 0); sessionStorage.setItem("reckoning.lost", String(t));
    if (t - last < 180000 && G.settings.quality !== "performance") { G.settings.quality = "performance"; G.settings.autoEased = true; G.saveSettings(); }
  } catch (e2) {}
  G.flushSave && G.flushSave();
  try { if (G.mode === "play") sessionStorage.setItem("reckoning.resume", "1"); } catch (e2) {}
  setTimeout(() => location.reload(), 400);
});
setTimeout(() => {
  let again = false; try { again = sessionStorage.getItem("reckoning.resume") === "1"; sessionStorage.removeItem("reckoning.resume"); } catch (e) {}
  if (again && loadSave()) { $("btnContinue").click(); setTimeout(() => UI.hint("The graphics stopped for a moment — you're back where you were.", 4), 2500); }
}, 600);
// for testing from the console: __play(3) starts the third chapter
window.__play = (n, who = "brother", opts) => { G.who = who; play(n, opts); };
// ?raid: straight into free play with the bow, and a band of raiders on the road in a few seconds
if (/[?&]raid\b/.test(location.search)) loadModels().finally(() => {
  G.who = "brother"; play(14);
  const iv = setInterval(() => {
    const t = G.town, pl = G.player;
    if (!t || !t.raids || !pl || G.lockMove) return;
    clearInterval(iv);
    pl.hasBow = true; pl.arrows = Math.max(pl.arrows || 0, 24); G.world.huntOpen = true;
    t.S.raid.next = t.day; t.t = (Math.floor(t.t / t.dayLen) + 0.595) * t.dayLen;
  }, 500);
});

// ---- the key to the map: beside the minimap (K), and always in the corner of the big map ----
import { drawLegend, LEGEND } from "./map.js";
import "./dev.js";
import { crashChoice, setCrashChoice } from "./crash.js";
// (error reports: sent only if the player said so, here or when first asked)
$("setCrash").checked = crashChoice() === "yes";
$("setCrash").addEventListener("change", e => setCrashChoice(e.target.checked ? "yes" : "no"));
$("btnSettings").addEventListener("click", () => { $("setCrash").checked = crashChoice() === "yes"; });
import { startMenuArt } from "./menuart.js";
startMenuArt();
function legendCanvas(rows) {
  const cv = document.createElement("canvas"), d = Math.min(2, devicePixelRatio || 1), w = 228, h = 28 + rows.length * 17;
  cv.width = w * d; cv.height = h * d; cv.style.width = w + "px"; cv.style.height = h + "px";
  const c = cv.getContext("2d"); c.scale(d, d); drawLegend(c, 0, 0, rows);
  return cv;
}
// what this map has, for its key
function legendRows() {
  const w = G.world; if (!w) return LEGEND;
  const A = w.actors || [], rocks = [...(w.rocks || []), ...((w.cave && w.cave.rocks) || [])];
  const has = {
    you: 1, goal: 1, build: 1,
    waypoint: G.waypoint && G.waypoint.w === w,
    sib: A.some(a => a.isSibling), watch: A.some(a => a.name === "Watchman"), folk: A.some(a => !a.isSibling && a.name !== "Watchman"),
    trees: (w.mapTrees && w.mapTrees.length) || (w.forest && w.forest.length), roads: w.road || w.roads || w.branches,
    land: G.town && G.town.w === w, cave: w.cave && w.cave.found, pond: typeof w.brookAt === "function",
  };
  for (const k of ["stone", "copper", "tin", "iron"]) has[k] = rocks.some(r => !r.gone && r.kind === k);
  return LEGEND.filter(r => has[r[2]]);
}
let legendKey = null;
function refreshLegend() {
  const rows = legendRows(), key = rows.map(r => r[2]).join();
  if (key === legendKey) return;
  legendKey = key;
  for (const el of [$("mmLegend"), document.querySelector("#bigmap .bigmap-key")]) if (el) el.replaceChildren(legendCanvas(rows));
}
// (drawn when the fonts are in, so the words are in the map's own hand)
(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
  const big = document.createElement("div"); big.className = "bigmap-key";
  $("bigmap").appendChild(big);
  refreshLegend();
});
let legendOn = false;
addEventListener("keydown", e => {
  if (G.arena && G.arena.takesKey && G.arena.takesKey(e)) return;
  if (e.code !== "KeyK" || e.repeat || G.mode !== "play" || (overlay && overlay !== "bigmap")) return;
  legendOn = !legendOn; $("mmLegend").classList.toggle("hidden", !legendOn);
});
setInterval(() => { if (legendKey !== null) refreshLegend(); const on = G.mode === "play" && !!G.hasMap; $("mmKeyTab").classList.toggle("hidden", !on || legendOn); if (!on) $("mmLegend").classList.add("hidden"); else $("mmLegend").classList.toggle("hidden", !legendOn); }, 400);
