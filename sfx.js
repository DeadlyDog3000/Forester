"use strict";

// ===========================================================================
//  FORESTER — https://deadlydog3000.github.io/Forester/
//  Copyright (c) 2026 Roan Fraese, trading as DeadlyDog Productions.
//  All rights reserved. Free to play and free to read; NOT free to republish,
//  reskin, rehost or sell. See LICENSE. Permission is not hard to get — ask.
// ===========================================================================

// ===== Forester SFX — all sounds synthesized with Web Audio, no samples =====

const SFX = (() => {
  let ac = null, master = null, sfxBus = null, sfxLimit = null, sfxClip = null, noiseBuf = null, fireNode = null;
  let room = null, roomSend = null;
  // The master fader used to be the only volume in the game, so wanting the
  // music quieter and the axes loud was not a thing you could ask for. The
  // effects bus carries its own level now, kept as a number rather than read
  // back off the node, because the pause menu ducks that same gain to nothing
  // and the two must not overwrite one another.
  let sfxVol = 1;

  // A tail built rather than loaded: decaying noise, decorrelated per channel so
  // it has width, and low-passed as it is generated because trees and earth eat
  // the top end long before they eat the bottom.
  function makeRoom(a, seconds, decay) {
    const rate = a.sampleRate, len = Math.max(1, Math.floor(rate * seconds));
    const buf = a.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        lp += 0.19 * ((Math.random() * 2 - 1) - lp);
        d[i] = lp * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  function ctx() {
    if (!ac) {
      // (a bigger buffer than the browser's own, which is barely five milliseconds: with the computer busy — a battle
      //  drawing, something else running — the audio thread missed it and the sound cut out in stutters and gaps. Eighty
      //  milliseconds rides that out — forty wasn't always enough in a great battle with the computer busy besides — and
      //  is still sooner than a shot's sound would reach you from twenty-five paces.)
      const AC = window.AudioContext || window.webkitAudioContext;
      try { ac = new AC({ latencyHint: 0.08 }); } catch (e) { ac = new AC(); }
      master = ac.createGain();
      master.gain.value = 0.5;
      master.connect(ac.destination);
      sfxBus = ac.createGain();      // game SFX only — ducked while the pause menu is open; music bypasses it
      sfxBus.gain.value = 1;
      // ===== the limiter on the game's sounds =====
      // A musket is deliberately hot: saturated, bursts up to 1.15, and a
      // sub-bass thump under it, because one shot ought to make you jump. A
      // volley is ten of them inside a second, and ten of them summed went
      // straight through full scale and clipped — measured at 0.0 dBFS with a
      // hundred samples pinned there, fifteen decibels above the rest of the
      // game. It was not that the muskets were wrong; it was that nothing
      // stood between them and the ceiling.
      //
      // The limiter catches the stack without touching a single shot, which
      // never comes near the threshold. Music bypasses sfxBus and so is not
      // squashed when the shooting starts.
      sfxLimit = ac.createDynamicsCompressor();
      sfxLimit.threshold.value = -10;
      sfxLimit.knee.value = 4;
      sfxLimit.ratio.value = 12;
      sfxLimit.attack.value = 0.001;
      sfxLimit.release.value = 0.18;
      // A compressor cannot catch a crack faster than its own attack, and a
      // musket's is. Behind it sits a tanh curve, which is not a setting that
      // can be overshot but a shape that cannot output more than ±1 — the
      // difference between a peak that rounds over and one that clips square.
      sfxClip = ac.createWaveShaper();
      const cc = new Float32Array(2048);
      // NOT normalised back to unity: tanh(1.32) is 0.867, so the loudest thing
      // the game can emit sits about a decibel and a quarter below full scale,
      // and anything driven past that rounds over instead of squaring off.
      for (let i = 0; i < 2048; i++) { const x = (i / 1024) - 1; cc[i] = Math.tanh(x * 1.32); }
      sfxClip.curve = cc;
      sfxClip.oversample = "4x";            // no aliasing on the rounded peaks
      sfxBus.connect(sfxLimit);
      sfxLimit.connect(sfxClip);
      sfxClip.connect(master);
      // ===== the room =====
      // Every sound went from its oscillator straight to the master, and dry
      // sound is the whole difference between a game that sounds like a place
      // and one that sounds like a beeper. An axe in a forest clearing has a
      // tail; so does a hammer, a musket, a bell. One convolver puts all of
      // them in the same clearing, and none of them has to know about it.
      //
      // Hung off the clipper rather than the bus, so whatever the room hears
      // has already been limited and rounded — a volley cannot flood the tail.
      // Dark and short: a clearing among trees, not a cathedral. The high-pass
      // keeps the low end out of it, which is what turns a tail into mud.
      room = ac.createConvolver();
      room.buffer = makeRoom(ac, 1.35, 3.1);
      roomSend = ac.createGain();
      roomSend.gain.value = 0.17;
      const roomHP = ac.createBiquadFilter();
      roomHP.type = "highpass"; roomHP.frequency.value = 260;
      sfxClip.connect(roomSend); roomSend.connect(roomHP); roomHP.connect(room); room.connect(master);
      const len = ac.sampleRate * 2;
      noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // handles for measuring the mix from the console: the bus carries every
      // game sound BEFORE the master gain, so it can be metered while muted
      window.__foresterAC = ac; window.__foresterMaster = master;
      window.__foresterNoise = noiseBuf; window.__foresterBus = sfxBus;
    }
    if (ac.state === "suspended") ac.resume();
    return ac;
  }
  // unlock on first user gesture (autoplay policy)
  addEventListener("pointerdown", ctx, { once: true });
  addEventListener("keydown", ctx, { once: true });

  const FSET = () => window.FSET || {};
  function tone(type, f0, f1, dur, vol, delay = 0) {
    if (FSET().sfx === false) return;
    const a = ctx(), t = a.currentTime + delay;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(sfxBus);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(dur, vol, f0, f1, q = 1, type = "bandpass", delay = 0) {
    if (FSET().sfx === false) return;
    const a = ctx(), t = a.currentTime + delay;
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = noiseBuf; s.loop = true;
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(sfxBus);
    s.start(t); s.stop(t + dur + 0.02);
  }

  // ===== no two swings the same =====
  // A colony is one axe, over and over, for an hour. Played from the identical
  // numbers every time it becomes a machine: the ear locks onto the repetition
  // and stops hearing a forest at all. A few percent of wander in pitch and
  // level is the whole difference, and it costs nothing.
  //
  // Deliberately NOT applied to everything. A bell, a war horn and a musket are
  // meant to sound the same every time they are heard — that is what makes them
  // signals rather than texture.
  const rnd = (a, b) => a + Math.random() * (b - a);

  let bugNode = null;
  return {
    setMaster: (v) => { ctx(); master.gain.value = v; },
    // The room, offered to the music as well. Menu and battle music bypass the
    // SFX bus on purpose — they must not be squashed when the shooting starts —
    // but bypassing the bus also left them as dry as everything else was, which
    // on a square-wave lead is the difference between a theme and a ringtone.
    // Each caller sets its own send, because a drum wants far less of it than a
    // melody does. Returns null before the first gesture unlocks the context.
    roomIn: () => (ctx(), room),
    pauseAll: (on) => { if (!ac) return; sfxBus.gain.setTargetAtTime(on ? 0.0001 : sfxVol, ac.currentTime, 0.04); },
    // 0..1, and it survives the duck: pausing and unpausing comes back to this
    setSfxVolume: (v) => { sfxVol = Math.max(0, Math.min(1, v));
                           if (ac && sfxBus) sfxBus.gain.setTargetAtTime(sfxVol, ac.currentTime, 0.04); },
    // The wind is gone. It was a filtered noise bed under everything, always
    // on, and it sat too loud under the whole game — a constant hiss is the
    // one ambience you cannot stop hearing once you have heard it. The woods
    // speak through crows, owls, insects and the crack of falling timber now,
    // which are sounds with edges and silence between them.
    //
    // The two entry points are kept as no-ops rather than deleted: they are
    // called from the ambience tick, from silence(), and from the settings
    // panel, and a colony saved by an older build should not meet a missing
    // function on the way in.
    windLoop: () => {},
    windWeight: () => {},
    click:    () => { tone("square", 900, 700, 0.05, 0.12); },
    swing:    () => { noise(rnd(0.12, 0.16), rnd(0.19, 0.25), rnd(2100, 2700), 500, 2); },   // sword whoosh
    swingFist:() => { noise(rnd(0.09, 0.13), rnd(0.14, 0.19), rnd(800, 1000), 250, 1.5); },  // duller fist whoosh
    hit:      () => { tone("triangle", rnd(146, 176), 55, rnd(0.12, 0.16), rnd(0.30, 0.39));
                      noise(0.08, rnd(0.17, 0.23), rnd(270, 330), 120, 1, "lowpass"); },
    dodge:    () => { noise(0.16, 0.18, 700, 2600, 2); },                              // rising whoosh
    // Black powder at close quarters: the flint, the crack that hurts, the boom
    // that follows it into your chest, and the report coming back off the trees.
    musket:   () => {
      if (FSET().sfx === false) return;
      const a = ctx(), t = a.currentTime;
      // a touch of saturation so the crack has teeth instead of politely fading
      const shaper = a.createWaveShaper();
      const curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) {
        const x = (i / 512) - 1;
        curve[i] = Math.tanh(x * 3.2);
      }
      shaper.curve = curve;
      shaper.oversample = "2x";
      const out = a.createGain();
      out.gain.value = 0.5;         // saturated hot, then trimmed: loud, with room for a volley
      shaper.connect(out); out.connect(sfxBus);
      const burst = (dur, vol, f0, f1, q, type, delay) => {
        const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
        s.buffer = noiseBuf; s.loop = true;
        f.type = type; f.Q.value = q;
        f.frequency.setValueAtTime(f0, t + delay);
        f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + delay + dur);
        g.gain.setValueAtTime(vol, t + delay);
        g.gain.exponentialRampToValueAtTime(0.001, t + delay + dur);
        s.connect(f); f.connect(g); g.connect(shaper);
        s.start(t + delay); s.stop(t + delay + dur + 0.02);
      };
      burst(0.012, 1.0, 7000, 4000, 0.6, "highpass", 0);      // the flint and the pan
      burst(0.07, 1.15, 4200, 1100, 0.7, "bandpass", 0.004);  // the crack itself
      burst(0.5, 0.95, 1400, 70, 0.9, "lowpass", 0.008);      // the powder's roar
      // the low punch you feel rather than hear
      const o = a.createOscillator(), og = a.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(210, t);
      o.frequency.exponentialRampToValueAtTime(34, t + 0.34);
      og.gain.setValueAtTime(0.75, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      o.connect(og); og.connect(shaper);
      o.start(t); o.stop(t + 0.4);
      // and the report rolling back out of the woods, twice
      burst(0.3, 0.3, 1500, 200, 0.8, "lowpass", 0.11);
      burst(0.55, 0.16, 900, 90, 0.7, "lowpass", 0.27);
    },
    ramrod:   () => { tone("square", 420, 300, 0.05, 0.08); noise(0.07, 0.1, 2200, 800, 2, "bandpass", 0.05); },
    // ===== loading a musket, in the order a man actually does it =====
    // The cartridge torn open in the teeth, then the charge tipped down the barrel:
    // a papery rip and a dry granular hiss, both quiet — this is work, not spectacle.
    powder:   () => {
      noise(0.09, 0.075, 3400, 1500, 1.1, "bandpass");            // the paper torn
      noise(0.17, 0.045, 5200, 2600, 0.7, "highpass", 0.10);      // grains down the muzzle
      tone("triangle", 300, 210, 0.05, 0.035, 0.24);              // the flask knocked shut
    },
    // The ball and wad seated, then the rod drawn and driven home twice — the
    // scrape of steel in a steel barrel, ringing a little at the bottom.
    seat:     () => {
      noise(0.05, 0.06, 1800, 900, 1.6, "bandpass");              // the wad thumbed in
      tone("square", 240, 190, 0.045, 0.05, 0.05);
    },
    // The lock drawn back to full cock: two hard mechanical clicks, and done.
    cock:     () => {
      tone("square", 900, 620, 0.028, 0.075);
      noise(0.03, 0.07, 4200, 2200, 3, "bandpass", 0.005);
      tone("square", 1050, 700, 0.03, 0.085, 0.10);
      noise(0.032, 0.08, 4800, 2400, 3, "bandpass", 0.105);
    },
    // a soft two-note chime when word arrives — enough to look up, not to startle
    popup:    () => { tone("sine", 784, 784, 0.16, 0.10); tone("sine", 1175, 1175, 0.26, 0.085, 0.11); },
    // the war horn: brazen blasts from the treeline — raiders are coming
    warHorn:  () => {
      if (FSET().sfx === false) return;
      const a = ctx();
      const blast = (t0, f0, dur, vol) => {
        const lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1100; lp.Q.value = 1.2;
        const g = a.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(vol, t0 + 0.14);        // the swell of breath
        g.gain.setValueAtTime(vol, t0 + Math.max(0.15, dur - 0.18));
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        const vib = a.createOscillator(), vg = a.createGain();
        vib.type = "sine"; vib.frequency.value = 5.2; vg.gain.value = 3.5;
        vib.connect(vg);
        for (const ratio of [1, 1.007, 0.5]) {                      // unison pair + an octave-down growl
          const o = a.createOscillator();
          o.type = "sawtooth";
          o.frequency.setValueAtTime(f0 * ratio * 0.94, t0);
          o.frequency.exponentialRampToValueAtTime(f0 * ratio, t0 + 0.12);   // scooping up into the note
          vg.connect(o.frequency);
          o.connect(lp);
          o.start(t0); o.stop(t0 + dur + 0.05);
        }
        lp.connect(g); g.connect(sfxBus);
        vib.start(t0); vib.stop(t0 + dur + 0.05);
      };
      const t = a.currentTime;
      blast(t, 175, 0.75, 0.30);          // the call
      blast(t + 0.85, 175, 0.45, 0.28);   // the short repeat
      blast(t + 1.4, 233, 1.15, 0.32);    // up a fourth and held — the warning
      noise(0.12, 0.08, 1800, 700, 1, "bandpass", 0);      // breath chiff on each onset
      noise(0.10, 0.07, 1800, 700, 1, "bandpass", 0.85);
      noise(0.12, 0.08, 1900, 800, 1, "bandpass", 1.4);
    },
    chop:     () => { noise(rnd(0.05, 0.075), rnd(0.25, 0.35), rnd(600, 810), 250, 1, "lowpass");
                      tone("triangle", rnd(196, 248), 90, rnd(0.06, 0.085), rnd(0.17, 0.24)); },
    treeFall: () => { noise(0.5, 0.3, 500, 80, 1, "lowpass"); tone("triangle", 110, 40, 0.5, 0.25); },
    quarry:   () => { tone("square", rnd(1700, 2100), 1500, 0.04, rnd(0.085, 0.115));
                      noise(rnd(0.05, 0.075), rnd(0.24, 0.32), rnd(2300, 2900), 900, 3); },
    rustle:   () => { noise(rnd(0.08, 0.12), rnd(0.10, 0.14), rnd(3900, 5100), 2000, 1); },   // wheat/seed rustle
    pickup:   () => { tone("square", rnd(620, 700), 990, 0.07, rnd(0.12, 0.16)); },
    hammer:   () => { tone("triangle", rnd(232, 292), 130, rnd(0.05, 0.075), rnd(0.19, 0.26));
                      noise(0.05, rnd(0.13, 0.19), rnd(1600, 2050), 700, 2); },
    build:    () => { tone("triangle", 200, 100, 0.1, 0.25); tone("triangle", 300, 150, 0.1, 0.22, 0.12); tone("square", 520, 780, 0.12, 0.14, 0.26); },
    coin:     () => { tone("square", 990, 990, 0.06, 0.16); tone("square", 1320, 1320, 0.09, 0.16, 0.06); },
    coinLoss: () => { tone("square", 660, 660, 0.06, 0.16); tone("square", 440, 330, 0.12, 0.16, 0.07); },
    death:    () => { tone("sawtooth", 320, 40, 0.6, 0.3); noise(0.3, 0.14, 500, 100, 1, "lowpass", 0.1); },
    eat:      () => { noise(0.05, rnd(0.19, 0.25), rnd(1250, 1550), 600, 2);
                      noise(0.05, rnd(0.17, 0.23), rnd(1080, 1320), 500, 2, "bandpass", rnd(0.09, 0.13));
                      noise(0.06, rnd(0.14, 0.19), rnd(900, 1100), 400, 2, "bandpass", rnd(0.20, 0.25)); },
    // a footfall lands on different ground every time, and never twice the same
    step:     (fast) => { if (FSET().ambient === false) return;
                          noise(rnd(0.03, 0.045), (fast ? 0.09 : 0.06) * rnd(0.78, 1.22),
                                rnd(760, 1080), 300, 1, "lowpass"); },
    crackle:  () => { noise(rnd(0.075, 0.105), rnd(0.17, 0.23), rnd(2300, 2900), 700, 3);
                      noise(0.06, rnd(0.13, 0.19), rnd(1600, 2000), 500, 3, "bandpass", rnd(0.03, 0.08)); },
    research: () => {
      // a little eureka: rising fourth, fifth, octave with a shimmer on top
      tone("square", 523, 523, 0.09, 0.14);
      tone("square", 659, 659, 0.09, 0.14, 0.1);
      tone("square", 784, 784, 0.1, 0.15, 0.2);
      tone("square", 1046, 1046, 0.22, 0.16, 0.3);
      tone("triangle", 2093, 2093, 0.18, 0.07, 0.34);
    },
    bird: () => {
      if (FSET().ambient === false || FSET().sfx === false) return;
      const a = ctx(), t0 = a.currentTime;
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const t = t0 + i * (0.09 + Math.random() * 0.07);
        const f = 2400 + Math.random() * 1800;
        const o = a.createOscillator(), g = a.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(f, t);
        o.frequency.exponentialRampToValueAtTime(f * (0.7 + Math.random() * 0.6), t + 0.07);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.05, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
        o.connect(g); g.connect(sfxBus);
        o.start(t); o.stop(t + 0.1);
      }
    },
    gameOver: () => {
      // slow minor descent
      tone("triangle", 440, 440, 0.55, 0.22);
      tone("triangle", 349.2, 349.2, 0.55, 0.22, 0.5);
      tone("triangle", 293.7, 293.7, 0.6, 0.22, 1.0);
      tone("triangle", 220, 218, 1.6, 0.24, 1.5);
      tone("sawtooth", 110, 108, 1.8, 0.12, 1.5);
    },
    fireLoop: (on) => {
      if (FSET().ambient === false) on = false;
      if (on && !fireNode) {
        const a = ctx(), t = a.currentTime;
        const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
        s.buffer = noiseBuf; s.loop = true;
        f.type = "lowpass"; f.frequency.value = 480; f.Q.value = 0.8;
        g.gain.value = 0.11;
        lfo.type = "sawtooth"; lfo.frequency.value = 9;   // flicker
        lg.gain.value = 0.05;
        lfo.connect(lg); lg.connect(g.gain);
        s.connect(f); f.connect(g); g.connect(sfxBus);
        s.start(t); lfo.start(t);
        fireNode = { s, lfo, g };
      } else if (!on && fireNode) {
        const a = ctx(), t = a.currentTime;
        fireNode.g.gain.setTargetAtTime(0.0001, t, 0.3);
        const fn = fireNode; fireNode = null;
        setTimeout(() => { try { fn.s.stop(); fn.lfo.stop(); } catch (e) {} }, 900);
      }
    },

    // ===== the voices of the woods =====
    // Wind was the only thing you could hear standing in a forest, and only when
    // the camera was high enough to be looking at the whole valley. Down among
    // the cabins it was silent — no birds by day, nothing at night, nothing to
    // tell you it was winter but the colour of the ground. These are the sounds
    // that fill that silence, and they answer to the season and the hour.

    // A rook, harsh and unmusical: bandpassed noise, two or three caws.
    crow: () => {
      if (FSET().ambient === false) return;
      const a = ctx(), t0 = a.currentTime;
      const n = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < n; i++) {
        const t = t0 + i * (0.22 + Math.random() * 0.12);
        const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
        s.buffer = noiseBuf; s.playbackRate.value = 0.7 + Math.random() * 0.3;
        f.type = "bandpass"; f.frequency.setValueAtTime(1500 + Math.random() * 400, t);
        f.frequency.exponentialRampToValueAtTime(700, t + 0.16); f.Q.value = 5;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.07, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
        s.connect(f); f.connect(g); g.connect(sfxBus);
        s.start(t, Math.random()); s.stop(t + 0.22);
      }
    },
    // Two low hoots, a pause, and one more. Sine with a slow vibrato.
    owl: () => {
      if (FSET().ambient === false) return;
      const a = ctx(), t0 = a.currentTime;
      const hoot = (t, f, dur, vol) => {
        const o = a.createOscillator(), g = a.createGain(), vib = a.createOscillator(), vg = a.createGain();
        o.type = "sine"; o.frequency.setValueAtTime(f, t);
        o.frequency.exponentialRampToValueAtTime(f * 0.94, t + dur);
        vib.type = "sine"; vib.frequency.value = 11; vg.gain.value = f * 0.012;
        vib.connect(vg); vg.connect(o.frequency);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(sfxBus);
        o.start(t); o.stop(t + dur + 0.05); vib.start(t); vib.stop(t + dur + 0.05);
      };
      hoot(t0, 392, 0.34, 0.055);
      hoot(t0 + 0.46, 349, 0.30, 0.05);
      hoot(t0 + 1.25, 330, 0.42, 0.04);
    },
    // Frost in a trunk: a dry crack and the low thump that follows it.
    timberCrack: () => {
      if (FSET().ambient === false) return;
      noise(0.05, 0.10, 2600, 900, 3);
      tone("triangle", 90, 52, 0.30, 0.06, 0.03);
    },
    // A bell over the trees: bells are inharmonic, so the partials are not
    // multiples — that ratio set is what stops it sounding like an organ.
    bell: (strikes = 1) => {
      if (FSET().ambient === false) return;
      const a = ctx(), t0 = a.currentTime;
      const PARTIALS = [[1, 0.16], [2.0, 0.10], [2.42, 0.07], [3.0, 0.05], [4.5, 0.03]];
      for (let s = 0; s < strikes; s++) {
        const t = t0 + s * 2.4, f0 = 262;
        for (const [mul, vol] of PARTIALS) {
          const o = a.createOscillator(), g = a.createGain();
          o.type = "sine"; o.frequency.value = f0 * mul * (1 + (Math.random() - 0.5) * 0.004);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6 / Math.sqrt(mul));
          o.connect(g); g.connect(sfxBus);
          o.start(t); o.stop(t + 2.8);
        }
      }
    },
    // A summer night's insects: a high band of noise, breathing.
    insectLoop: (on) => {
      if (FSET().ambient === false) on = false;
      if (on && !bugNode) {
        const a = ctx(), t = a.currentTime;
        const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
        const lfo = a.createOscillator(), lg = a.createGain();
        s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = 1.4;
        f.type = "bandpass"; f.frequency.value = 4600; f.Q.value = 9;
        g.gain.value = 0.0001;
        g.gain.setTargetAtTime(0.022, t, 1.4);
        lfo.type = "sine"; lfo.frequency.value = 6.4;      // the chorus pulses
        lg.gain.value = 0.012;
        lfo.connect(lg); lg.connect(g.gain);
        s.connect(f); f.connect(g); g.connect(sfxBus);
        s.start(t, Math.random() * 1.5); lfo.start(t);
        bugNode = { s, lfo, g };
      } else if (!on && bugNode) {
        const a = ctx(), t = a.currentTime;
        bugNode.g.gain.setTargetAtTime(0.0001, t, 0.9);
        const bn = bugNode; bugNode = null;
        setTimeout(() => { try { bn.s.stop(); bn.lfo.stop(); } catch (e) {} }, 2600);
      }
    },
  };
})();

// every UI button clicks
document.addEventListener("click", e => {
  if (e.target.closest && e.target.closest(".btn")) SFX.click();
}, true);

// ===== AMBIENCE — the sound of standing where you are standing =====
// The game knows the season, the hour, whether the woods are on fire and whether
// plague is in the streets. All of that was on screen and none of it was audible.
// This is one bed that answers to it: wind under everything, birds in a summer
// day, insects on a summer night, an owl, crows when the sickness is about, and
// in winter nothing alive at all — only the wind gone heavy and the frost
// cracking a trunk somewhere out in the dark.
//
// It is still synthesis. If recorded loops are ever dropped in, this is the shape
// they slot into: one update() a frame, told what the world is doing.
const AMBIENCE = (() => {
  let t = 0, nextBird = 4, nextOwl = 30, nextCrack = 25, nextCrow = 40, lastBellHour = -1;
  return {
    update(dt, w) {
      if (!w || !w.playing) { SFX.windLoop(false); SFX.insectLoop(false); return; }
      t += dt;
      const winter = w.season === "winter", night = w.night > 0.55;
      // wind: always there, heavier in winter, and stronger the higher you stand
      SFX.windLoop(true);
      SFX.windWeight(winter ? 0.10 : 0.03 + (w.high ? 0.02 : 0), winter);
      // a summer night has a chorus in it; a winter one has nothing
      SFX.insectLoop(!winter && night);

      if (!winter && !night && (nextBird -= dt) <= 0) {
        nextBird = 5 + Math.random() * 11;
        SFX.bird();
      }
      if (!winter && night && (nextOwl -= dt) <= 0) {
        nextOwl = 34 + Math.random() * 50;
        SFX.owl();
      }
      if (winter && (nextCrack -= dt) <= 0) {
        nextCrack = 26 + Math.random() * 44;
        SFX.timberCrack();
      }
      // rooks gather where there is dying — the sickness, or a burning roof
      if ((w.plague || w.fire) && (nextCrow -= dt) <= 0) {
        nextCrow = 18 + Math.random() * 26;
        SFX.crow();
      }
      // the bell marks the two hours that matter: first light and the sun going down
      const h = Math.floor(w.hour);
      if (h !== lastBellHour) {
        if (lastBellHour !== -1 && (h === 5 || h === 18)) SFX.bell(h === 18 ? 2 : 1);
        lastBellHour = h;
      }
    },
    silence() { SFX.windLoop(false); SFX.insectLoop(false); },
  };
})();

// ===== MUSIC — original looping chiptune, synthesized like everything else =====
// Hang a music bed into the same clearing the sound effects stand in, at
// whatever depth suits it. Silently does nothing if the room is not up yet.
function sendToRoom(a, node, amount) {
  try {
    const room = SFX.roomIn();
    if (!room) return;
    const send = a.createGain();
    send.gain.value = amount;
    node.connect(send); send.connect(room);
  } catch (e) {}
}

// ===== the music: real recordings, every one in its turn =====
// The tunes used to be written out as note numbers and played on square waves:
// one menu theme, one battle riff and four marches. They are recordings now,
// sixty-odd pieces of the colony's century and the one after it, played by real
// players on real instruments and given away under the licences in
// music/CREDITS.md (tools/music_list.cjs writes this list from that library).
//
// Each row: file, name, performers, licence, which beds it plays in, and the
// gain in dB that brings it to one loudness with the rest.
const MUSIC_TRACKS = [
  // (written by tools/music_list.cjs)
  ["w_presidents", "The President's March (fifes and drums)", "The United States Army Old Guard Fife and Drum Corps", "CC0", "battle march", -0.5],
  ["w_soldiers", "Soldier's Farewell, Montezuma, Windsor Park (fifes and drums)", "The United States Army Old Guard Fife and Drum Corps", "CC0", "battle march", -0.6],
  ["w_reveille", "Reveille, the Scotch Duty (fifes and drums)", "The United States Army Old Guard Fife and Drum Corps", "CC0", "battle march", -1],
  ["w_cornwallis", "The Rage of Cornwallis (drums)", "The United States Army Old Guard Fife and Drum Corps", "CC0", "battle march", 0],
  ["w_brandywine", "Brandywine Quickstep (fifes and drums)", "The United States Army Old Guard Fife and Drum Corps", "CC0", "battle march", 0],
  ["w_bachmarch", "Bach, March (fifes and drums)", "The United States Army Old Guard Fife and Drum Corps", "CC0", "battle march", 0],
  ["w_grenadiers", "The British Grenadiers", "United States Army Strings", "Public domain", "battle march", -1.2],
  ["w_cockade", "The White Cockade", "Fifes and drums of the United States Marine Band", "Public domain", "battle march", -1.3],
  ["w_boru", "Brian Boru's March", "Fifes and drums of the United States Marine Band", "Public domain", "battle march", -1.7],
  ["w_haydn100", "Haydn, the \"Military\" Symphony, Allegretto", "Salzburg Mozarteum Orchestra, Fritz Weidlich", "Public domain", "battle", -0.3],
  ["winter_allegro", "Vivaldi, Winter, I. Allegro non molto", "John Harrison (violin)", "CC BY-SA 4.0", "battle", -1.3],
  ["summer_presto", "Vivaldi, Summer, III. Presto", "John Harrison (violin)", "CC BY-SA 4.0", "battle", 0.8],
  ["s_fishers", "Fisher's Hornpipe (fifes)", "The United States Army Old Guard Fife and Drum Corps", "CC0", "march menu", -0.7],
  ["l_queenmary", "Purcell, March for the Funeral of Queen Mary", "Bablung Music", "CC BY 3.0", "over", -2.3],
  ["l_letmeweep", "Purcell, The Fairy Queen, O Let Me Weep", "Escola Superior de Música de Catalunya (ESMUC)", "CC BY-SA 4.0", "over", -0.1],
  ["l_paix", "Handel, Royal Fireworks, La Paix", "Paul Ayres", "CC0", "over", -0.3],
  ["winter_largo", "Vivaldi, Winter, II. Largo", "John Harrison (violin)", "CC BY-SA 4.0", "over", 0.7],
  ["spring_largo", "Vivaldi, Spring, II. Largo", "John Harrison (violin)", "CC BY-SA 4.0", "over", -0.4],
  ["goldberg_capo", "Bach, Goldberg Variations, Aria da capo", "Kimiko Ishizaka", "CC0", "over", -0.3],
  ["air", "Bach, Air, from the Orchestral Suite No. 3, BWV 1068", "United States Air Force Band, Air Force Strings", "Public domain", "over", -0.6],
  ["innomine6", "Purcell, In Nomine à 6, Z. 746", "Phillip W", "Serna. CC BY-SA 4.0", "over", -1],
  ["c_gavotte", "Rameau, Gavotte and Variations", "From the Al Goldstein collection", "CC BY-SA 2.0", "menu", 0.2],
  ["c_gavotte4", "Rameau, Gavotte, a variation", "From the Al Goldstein collection", "CC BY-SA 2.0", "menu", -0.2],
  ["c_romance", "Mozart, Eine kleine Nachtmusik, Romance", "Via Musopen", "Public domain", "menu", -0.1],
  ["c_minuet525", "Mozart, Eine kleine Nachtmusik, Minuet", "Via Musopen", "Public domain", "menu", 1.4],
  ["c_rondeau", "Purcell, The Fairy Queen, Rondeau", "Escola Superior de Música de Catalunya (ESMUC)", "CC BY-SA 4.0", "menu", -0.4],
  ["c_aire", "Purcell, The Fairy Queen, Air", "Escola Superior de Música de Catalunya (ESMUC)", "CC BY-SA 4.0", "menu", -0.5],
  ["c_barricades", "Couperin, Les Barricades Mysterieuses", "Pracchia-78", "Public domain", "menu", 0.1],
  ["c_scarlatti", "Scarlatti, Sonata K. 159", "Veronica van der Knaap", "Public domain", "menu", -0.7],
  ["c_telemann", "Telemann, Minuet", "Hannes Grobe", "CC BY-SA 3.0", "menu", 0.5],
  ["c_fwminuet", "Handel, Royal Fireworks, Minuet", "Paul Ayres", "CC0", "menu", -0.1],
  ["c_boismortier", "Boismortier, Concerto for Five Flutes", "The United States Army Old Guard Fife and Drum Corps", "CC0", "menu", -0.1],
  ["f_peascods", "Gathering Peascods (Playford, 1651)", "Valéry Sauvage (lute)", "CC BY 4.0", "menu", 0.1],
  ["f_begger", "The Begger Boy (Playford, 1651)", "Milena Cord-to-Krax, Elena Escartín, Gonzalo Llao (recorders), David Ruiz (percussion)", "CC BY 4.0", "menu", -1],
  ["f_greensleeves", "Greensleeves", "Emilio Villalba (La Juglaresa)", "CC BY 3.0", "menu", -1.1],
  ["f_aston", "Aston, Hornpipe", "Steamboat Electric (Zwergelstern)", "Public domain", "menu", 0],
  ["f_haymakers", "Purcell, Dance of the Haymakers", "Escola Superior de Música de Catalunya (ESMUC)", "CC BY-SA 4.0", "menu", 0.2],
  ["f_jig", "Purcell, The Fairy Queen, Jig", "Escola Superior de Música de Catalunya (ESMUC)", "CC BY-SA 4.0", "menu", -0.5],
  ["s_hornpipe", "Handel, Water Music, Bourree and Hornpipe", "An orchestra, from a 78 rpm record", "CC BY-SA 3.0", "menu", -3.1],
  ["s_overture", "Handel, Water Music, Overture", "An orchestra, from a 78 rpm record", "CC BY-SA 3.0", "menu", 0.5],
  ["s_air", "Handel, Water Music, Air", "An orchestra, from a 78 rpm record", "CC BY-SA 3.0", "menu", -0.8],
  ["s_allegro", "Handel, Water Music, Allegro", "An orchestra, from a 78 rpm record", "CC BY-SA 3.0", "menu", -2],
  ["s_fqhornpipe", "Purcell, The Fairy Queen, Hornpipe", "Escola Superior de Música de Catalunya (ESMUC)", "CC BY-SA 4.0", "menu", 0.8],
  ["s_lowlands", "Lowlands Away (fifes)", "The United States Army Old Guard Fife and Drum Corps", "CC0", "menu", -1.5],
  ["t_fwoverture", "Handel, Royal Fireworks, Overture", "Paul Ayres", "CC0", "menu", -0.8],
  ["t_rejouissance", "Handel, Royal Fireworks, La Rejouissance", "Paul Ayres", "CC0", "menu", -0.5],
  ["t_zadok", "Handel, Zadok the Priest", "St Matthew's Concert Choir, Damien Giromella", "Public domain", "menu", -0.6],
  ["t_trumpet", "Clarke, The Prince of Denmark's March", "Orgelputzer (organ)", "CC BY-SA 4.0", "menu", 0],
  ["t_bourree", "Handel, Royal Fireworks, Bourree", "Paul Ayres", "CC0", "menu", 0],
  ["r_flute1", "A cedar flute of the Americas", "Guy Simard (flute), music by Marc Lautenbacher", "CC BY-SA 4.0", "menu", -1.6],
  ["r_flute2", "A flute of the Americas", "Jossi Fresco", "CC BY 2.5", "menu", -0.7],
  ["brandenburg3", "Bach, Brandenburg Concerto No. 3, I. Allegro", "Advent Chamber Orchestra", "CC BY-SA 2.0", "menu", 0],
  ["canon_guitar", "Pachelbel, Canon in D (guitar)", "Aitua", "CC BY-SA 4.0", "menu", -0.2],
  ["cello_prelude", "Bach, Prelude, Cello Suite No. 1, BWV 1007", "Chris (Fopseh)", "CC0", "menu", -0.3],
  ["corelli_1", "Corelli, Concerto Grosso Op. 6 No. 8, \"Christmas\" (part 1)", "Advent Chamber Orchestra", "CC BY-SA 2.0", "menu", -0.7],
  ["goldberg_aria", "Bach, Goldberg Variations, Aria", "Kimiko Ishizaka", "CC0", "menu", 0.5],
  ["innomine7", "Purcell, In Nomine à 7, Z. 747", "Phillip W", "Serna. CC BY-SA 4.0", "menu", -0.8],
  ["lully_turcs", "Lully, Marche pour la cérémonie des Turcs", "Advent Chamber Orchestra", "CC BY-SA 2.0", "menu", 1],
  ["spring_allegro", "Vivaldi, Spring, I. Allegro", "John Harrison (violin)", "CC BY-SA 4.0", "menu", 1.1],
  ["te_deum", "Charpentier, Te Deum, Prelude", "Ian Dollins (via Musopen)", "CC0", "menu", -0.1],
  ["toccata", "Bach, Toccata and Fugue in D minor, BWV 565", "Norbert Schenk", "CC BY 4.0", "menu", 1.6],
];

// The beds' resting levels, scaled by the Music slider rather than replaced by
// it. Set by metering against the synthesised tunes they replace (menu -23,
// raid -29, march -29 dB RMS before the master), a little under the menu one,
// since a recording carries further than a square wave at the same reading.
const MUSIC_BASE = { menu: 0.8, battle: 0.6, march: 0.4 };
let musicVol = 1;

const MUSIC = (() => {
  // ===== evenly, not at random =====
  // A shuffle that picks at random plays some pieces three times before others
  // once. So every piece keeps a count of how often it has been played on this
  // browser, and the next is always one of the least played (a random one of
  // those, and never the one just heard). Over an evening everything comes
  // round once before anything comes round twice, and the counts carry over to
  // the next evening instead of starting the same few pieces again.
  const PLAYS_KEY = "forester.musicPlays";
  let plays = {};
  try { plays = JSON.parse(localStorage.getItem(PLAYS_KEY) || "{}") || {}; } catch (e) { plays = {}; }
  const savePlays = () => { try { localStorage.setItem(PLAYS_KEY, JSON.stringify(plays)); } catch (e) {} };
  const BY = {};
  for (const t of MUSIC_TRACKS) BY[t[0]] = t;
  // (the game asks for the raid and march beds every frame, so the lists are made once)
  const POOLS = {};
  const pool = name => POOLS[name] || (POOLS[name] = MUSIC_TRACKS.filter(t => t[4].split(" ").includes(name)).map(t => t[0]));
  let lastHeard = null;
  function pick(list) {
    if (!list.length) return null;
    let cand = list.length > 1 ? list.filter(k => k !== lastHeard) : list;
    const least = Math.min(...cand.map(k => plays[k] || 0));
    cand = cand.filter(k => (plays[k] || 0) === least);
    return cand[Math.floor(Math.random() * cand.length)];
  }

  // ===== a bed: one <audio> playing a list, through its own gain =====
  // The element goes through the game's own audio graph, so the master and
  // Music sliders, the mute and the room all apply to it as they did to the
  // synthesised tunes.
  function makeBed(base, room) {
    const bed = { on: false, list: [], key: null, el: null, gain: null, trim: null, retry: null };
    function wire() {
      const a = window.__foresterAC;
      if (!a || a.state !== "running") return false;
      if (!bed.el) {
        bed.el = new Audio();
        bed.el.preload = "auto";
        bed.el.addEventListener("ended", () => { if (bed.on) next(); });
        bed.el.addEventListener("error", () => { if (bed.on) setTimeout(() => bed.on && next(), 1500); });
        bed.trim = a.createGain();
        a.createMediaElementSource(bed.el).connect(bed.trim);
      }
      if (!bed.gain) {
        bed.gain = a.createGain();
        bed.gain.gain.value = 0.0001;
        bed.trim.connect(bed.gain);
        bed.gain.connect(window.__foresterMaster);
        sendToRoom(a, bed.gain, room);
      }
      return true;
    }
    function next(force) {
      if (!wire()) { clearTimeout(bed.retry); bed.retry = setTimeout(() => bed.on && next(force), 300); return; }
      const k = force && BY[force] ? force : pick(bed.list);
      if (!k) return;
      const t = BY[k], a = window.__foresterAC;
      bed.key = k; lastHeard = k;
      bed.trim.gain.value = Math.pow(10, t[5] / 20);
      bed.el.src = "music/" + k + ".m4a";
      bed.el.currentTime = 0;
      const p = bed.el.play();
      const counted = () => { plays[k] = (plays[k] || 0) + 1; savePlays(); };
      if (p && p.then) p.then(counted, () => { clearTimeout(bed.retry); bed.retry = setTimeout(() => bed.on && next(k), 800); });
      else counted();
      bed.gain.gain.cancelScheduledValues(a.currentTime);
      bed.gain.gain.setTargetAtTime(base() * musicVol, a.currentTime, 0.6);
    }
    bed.start = (list, force) => {
      bed.list = list;
      if (bed.on && !force) return;
      bed.on = true;
      next(force);
    };
    bed.stop = (fade = 0.4) => {
      if (!bed.on) return;
      bed.on = false;
      clearTimeout(bed.retry);
      const a = window.__foresterAC;
      if (bed.gain && a) bed.gain.gain.setTargetAtTime(0.0001, a.currentTime, fade);
      const g = bed.gain;
      setTimeout(() => {
        if (bed.on) return;
        if (bed.el) bed.el.pause();
        if (g === bed.gain && g) { try { g.disconnect(); bed.trim.disconnect(); } catch (e) {} bed.gain = null; }
      }, fade * 4000);
    };
    bed.level = () => { const a = window.__foresterAC; if (bed.gain && a && bed.on) bed.gain.gain.setTargetAtTime(base() * musicVol, a.currentTime, 0.05); };
    return bed;
  }
  // the menu and the end of a colony share a bed, so one never plays over the other
  const menu = makeBed(() => MUSIC_BASE.menu, 0.08);
  const battle = makeBed(() => MUSIC_BASE.battle, 0.05);
  const march = makeBed(() => MUSIC_BASE.march, 0.04);
  // handles for metering the beds from the console with the master silenced
  window.__foresterBeds = { menu, battle, march };
  const MARCH_ANY = "any";
  let mTune = MARCH_ANY;

  return {
    // 0..1, applied live to whichever beds are currently playing
    setVolume: (v) => {
      musicVol = Math.max(0, Math.min(1, v));
      menu.level(); battle.level(); march.level();
    },
    marches: () => [{ id: MARCH_ANY, name: "Every march in turn" }]
      .concat(pool("march").map(k => ({ id: k, name: BY[k][1] }))),
    setMarch(id) { if (id === MARCH_ANY || pool("march").includes(id)) mTune = id; },
    currentMarch: () => mTune,
    // what is playing now, for the Settings line and the tests
    nowPlaying: () => [battle, march, menu].filter(b => b.on && b.key).map(b => BY[b.key][1] + " — " + BY[b.key][2])[0] || "",
    tracks: () => MUSIC_TRACKS.map(t => ({ file: t[0], name: t[1], by: t[2], licence: t[3], beds: t[4], plays: plays[t[0]] || 0 })),
    march(on) {
      if ((window.FSET || {}).march === false) on = false;
      if (on) {
        if (march.on && march.tune === mTune) return;
        march.tune = mTune;
        const list = mTune === MARCH_ANY ? pool("march") : [mTune];
        // choosing a different march while the band plays starts that one
        march.start(list, march.on && mTune !== MARCH_ANY && march.key !== mTune ? mTune : undefined);
        window.__foresterMusic = march.gain;
      } else { march.tune = null; march.stop(0.4); }
    },
    battle(on) {
      if ((window.FSET || {}).battle === false) on = false;
      if (on) { if (!battle.on) battle.start(pool("battle")); } else battle.stop(0.5);
    },
    // mood: "menu" by default, "over" for the end of a colony
    play(mood) {
      if ((window.FSET || {}).music === false) return;
      mood = mood === "over" ? "over" : "menu";
      const list = pool(mood);
      if (menu.on && menu.mood === mood) return;
      const switching = menu.on;
      menu.mood = mood;
      menu.start(list, switching ? pick(list) : undefined);
    },
    stop() { menu.stop(0.4); },
  };
})();
