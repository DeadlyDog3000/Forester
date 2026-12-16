// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// A KINGDOM'S OWN TROOP, STOOD ON THE CARD — when a crown's colours are looked at in the muster, the soldier only it
// raises (the Janissary, the winged hussar, the Carolean…) stands there in its own coat with its own arms, made as he
// is in battle: the same body, dress, arms and horse. Turned slowly; drag to turn him yourself.
import { THREE } from "./core.js";
import { makePerson, FACE, makeArm, makeBow, shoulderArm, pikeHold, bowHold, makeHorse, ensureModel } from "./models.js";
import { lookOpts } from "./mp/look.js";
import { UNIFORMS, soldierLook, armDress } from "./battle.js";

const SADDLE = 0.68, COATS = [0x6a4428, 0x2a2420, 0x8a6a48, 0x9a9a98, 0x4a3426];
let V = null;
function view() {
  if (V) return V;
  const cv = document.createElement("canvas"); cv.className = "tv-cv";
  let R; try { R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); } catch (e) { return null; }
  R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 40);
  scene.add(new THREE.HemisphereLight(0xfff2dc, 0x3a2c20, 1.3));
  const sun = new THREE.DirectionalLight(0xffe8c8, 2.6); sun.position.set(2.5, 5, 3); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 3.5, bottom: -1, near: 0.5, far: 15 }); scene.add(sun);
  const rim = new THREE.DirectionalLight(0xc8d8ff, 0.9); rim.position.set(-3, 2, -3); scene.add(rim);
  // (a patch of trodden ground to stand on, fading at its edge into the card)
  const gc = document.createElement("canvas"); gc.width = gc.height = 128; const x = gc.getContext("2d"), gr = x.createRadialGradient(64, 64, 8, 64, 64, 64);
  gr.addColorStop(0, "rgba(92,78,56,1)"); gr.addColorStop(0.7, "rgba(84,72,52,0.8)"); gr.addColorStop(1, "rgba(84,72,52,0)"); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const gt = new THREE.CanvasTexture(gc); gt.colorSpace = THREE.SRGBColorSpace;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1.9, 40), new THREE.MeshStandardMaterial({ map: gt, transparent: true, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  V = { cv, R, scene, cam, stage: new THREE.Group(), spin: 0.6, drag: null, idle: 0, on: false, last: 0, P: null, H: null, horse: false };
  scene.add(V.stage);
  cv.style.touchAction = "none"; cv.style.cursor = "grab";
  cv.addEventListener("pointerdown", e => { V.drag = e.clientX; cv.setPointerCapture(e.pointerId); cv.style.cursor = "grabbing"; });
  cv.addEventListener("pointermove", e => { if (V.drag == null) return; V.spin += (e.clientX - V.drag) * 0.012; V.drag = e.clientX; V.idle = 0; });
  const up = () => { V.drag = null; cv.style.cursor = "grab"; };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  const loop = t => {
    if (!V.on) return; requestAnimationFrame(loop);
    if (!cv.isConnected) { V.on = false; return; }
    const dt = Math.min(0.05, V.last ? (t - V.last) / 1000 : 0.016); V.last = t;
    const w = cv.clientWidth | 0, h = cv.clientHeight | 0; if (!w || !h) return;
    const pr = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * pr) || cv.height !== Math.round(h * pr)) { R.setPixelRatio(pr); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    if (V.drag == null && (V.idle += dt) > 2) V.spin += dt * 0.35;
    V.stage.rotation.y = V.spin;
    try { if (V.P) V.P.update(dt, 0); if (V.H && V.H.gait) V.H.gait(dt, 0); } catch (e) {}
    // (a man on foot close, filling the card; a horseman further off, horse and all)
    const far = V.horse ? 6.6 : 4.1, mid = V.horse ? 1.45 : 0.95;
    cam.position.set(0, mid + 0.35, far); cam.lookAt(0, mid, 0);
    R.render(scene, cam);
  };
  V.loop = loop;
  return V;
}
// what's in his hands, as Fighter.hold has it in battle
function arm(P, k) {
  if (!k || k === "none") return;
  if (k === "bow") { const b = makeBow(); if (!bowHold(P, b)) { b.rotation.set(0, Math.PI / 2, 0); P.heldL.add(b); } return; }
  if (k === "crossbow" || k === "musket" || k === "pistol") { shoulderArm(P, k); return; }
  const a = makeArm(k); if (!a) return; a.traverse(o => { if (o.isMesh) o.castShadow = true; });
  if (k === "spear" && pikeHold(P, a, k)) return;
  P.held.add(a);
}
let want = 0;
// stand `kind` of `team` in `host` (an element on the card); returns false if there's no 3D to be had
export async function standTroop(host, team, kind, T) {
  const v = view(); if (!v || !host) return false;
  const my = ++want;
  host.appendChild(v.cv);
  const U = UNIFORMS[team]; if (!U || !T) return false;
  // (his long arm if he has one; a horseman otherwise his lance or sword, as he charges with it)
  const lo = T.lo || {}, k = lo.long && lo.long !== "none" ? lo.long : lo.blade && lo.blade !== "none" ? lo.blade : lo.side;
  await Promise.all(["horse", k === "bow" ? "bow" : k].filter(Boolean).map(m => ensureModel(m).catch(() => {})));
  if (my !== want) return true;
  // (him again only if it's someone else: the card is drawn afresh on every click)
  const key = `${team}:${kind}`;
  if (v.key !== key) {
    v.key = key; v.stage.clear(); v.P = v.H = null;
    let look = soldierLook(U, 1683 + kind.length * 31 + team.length * 7); look = armDress(look, kind, U);
    const P = makePerson({ ...lookOpts(look, ""), name: "" }); v.P = P;
    if (FACE.show) FACE.show(P);
    P.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    try { arm(P, k); } catch (e) {}
    v.horse = !!T.horse;
    if (T.horse) {
      const H = makeHorse(COATS[(kind.length + team.length) % COATS.length], 3); v.H = H;
      H.root.position.set(0, 0, -0.31); H.root.traverse(o => { if (o.isMesh) o.castShadow = true; }); v.stage.add(H.root);
      P.sitting = 1; P.root.position.y = SADDLE;
    }
    // (turned a little toward you, as a plate stands him)
    P.root.rotation.y = 0; v.stage.add(P.root);
  }
  if (!v.on) { v.on = true; v.last = 0; requestAnimationFrame(v.loop); }
  return true;
}
