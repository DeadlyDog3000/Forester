// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================
// PORTRAITS OF THE LIVING: a settler's (or a tribe's lord's) head and shoulders, made from the very body they walk about
// in — the same face, the same coat, the same hat — lit as a painter would, three-quarters on, and kept as a picture for
// the council's slots, the picker and the lord's tent. One small renderer of its own, used a portrait at a time.
import { THREE } from "./core.js";
import { makePerson, ensureModel, FACE } from "./models.js";

let V = null;
const cache = new Map();
let queue = Promise.resolve();
function view() {
  if (V) return V;
  const cv = document.createElement("canvas"); cv.width = 240; cv.height = 300;
  let R; try { R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch (e) { return null; }
  R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;
  R.setPixelRatio(1); R.setSize(240, 300, false);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 240 / 300, 0.05, 20);
  // (a north window on the left, warm; the room's dark fill; and a cool rim to lift the head off the ground behind)
  scene.add(new THREE.HemisphereLight(0xf2e6cc, 0x2a2018, 0.9));
  const key = new THREE.DirectionalLight(0xffe6c4, 2.6); key.position.set(-1.6, 2.2, 2.2); scene.add(key);
  const fill = new THREE.DirectionalLight(0xc8b49a, 0.5); fill.position.set(2, 1, 1.5); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xbcd0ff, 1.1); rim.position.set(1.5, 2.5, -2.5); scene.add(rim);
  V = { cv, R, scene, cam };
  return V;
}
// a picture (a data URL) of someone made from `look` (the options their body is made from); `key` keeps it, so the
// same person is drawn once. Resolves null where there's no 3D to be had.
export function portrait(look, key = JSON.stringify(look)) {
  if (cache.has(key)) return cache.get(key);
  const job = queue.then(() => draw(look)).catch(() => null);
  queue = job.then(() => {}, () => {});
  cache.set(key, job);
  return job;
}
export function forgetPortrait(key) { cache.delete(key); }
async function draw(look) {
  const v = view(); if (!v) return null;
  if (look.model) { try { await ensureModel(look.model); } catch (e) {} }
  const P = makePerson({ ...look, scale: look.scale ?? 1, build: look.build ?? 1 }); P.offWorld = true;
  P.setPose && P.setPose("idle");
  // (their real face, as up close in the world: put on at once, and waited for while its head loads — a few seconds at most)
  if (FACE.show && P.crowd) {
    FACE.show(P);
    for (let i = 0; i < 40 && P.crowd && !P.crowd.st && !P.crowd.none; i++) await new Promise(r => setTimeout(r, 100));
  }
  // (settled into their stance: the body's own clip run on a moment)
  for (let i = 0; i < 6; i++) { try { P.update(0.05, 0); } catch (e) {} }
  v.scene.add(P.root);
  P.root.rotation.y = 0.42;
  P.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(P.root), h = box.max.y;
  // (the head's middle, from the head bone where the body has one, else a hand's breadth under the crown)
  let hy = h - 0.13; const hb = P.headBone; if (hb) { const p = new THREE.Vector3(); hb.getWorldPosition(p); if (p.y > h * 0.6) hy = p.y + 0.07; }
  v.cam.position.set(0.08, hy + 0.02, 1.25); v.cam.lookAt(0, hy - 0.08, 0);
  v.R.setClearColor(0x000000, 0); v.R.clear();
  v.R.render(v.scene, v.cam);
  const url = v.cv.toDataURL("image/png");
  v.scene.remove(P.root);
  return url;
}
// an <img> for `look` into `el` (an element), once it's made; a quiet blank until then
export function fillPortrait(el, look, key) {
  if (!el) return;
  portrait(look, key).then(u => { if (u && el.isConnected !== false) { el.style.backgroundImage = `url(${u})`; el.classList.add("drawn"); } });
}
