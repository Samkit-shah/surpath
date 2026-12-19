/* SurPath audio engine. Everything is synthesized live with the Web Audio API (no samples):
   - tanpura: rich harmonic strings with a moving "jawari" formant sweep, string beating and stereo spread
   - harmonium: three free reeds (two slightly detuned for the classic beating, one an octave below), bellows breath and tremor
   - tabla: modal synthesis. Dayan partials are harmonic (the syahi makes them so); bayan has a pitch-bending boom
   - a generated stereo room reverb and a gentle master compressor glue it together */
'use strict';

const SND = (() => {
  let ctx = null, master = null, dry = null, verbIn = null, droneBus = null;
  const state = {sa: 138.59, volume: 0.8, droneVol: 0.5, droneString: 'P', tuning: 'just', engine: 'synth'};
  let tanWave = null, reedWave = null, reedWave16 = null;

  function makeIR(sec, decay) {
    const rate = ctx.sampleRate, len = Math.floor(rate * sec), ir = ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c); let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len, env = Math.pow(1 - t, decay);
        lp += 0.35 * ((Math.random() * 2 - 1) - lp); // darken the tail like a wooden room
        d[i] = lp * env * (i < rate * 0.012 ? i / (rate * 0.012) : 1);
      }
    }
    return ir;
  }
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC({latencyHint: 'interactive'});
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.2;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 28;
      master = ctx.createGain(); master.gain.value = state.volume;
      dry = ctx.createGain();
      verbIn = ctx.createGain(); verbIn.gain.value = 0.22;
      const conv = ctx.createConvolver(); conv.buffer = makeIR(2.4, 3.2);
      const verbOut = ctx.createGain(); verbOut.gain.value = 0.9;
      dry.connect(hp); verbIn.connect(conv); conv.connect(verbOut); verbOut.connect(hp);
      const trim = ctx.createGain(); trim.gain.value = 0.5;
      const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
      hp.connect(master); master.connect(trim); trim.connect(comp); comp.connect(lim); lim.connect(ctx.destination);
      droneBus = ctx.createGain(); droneBus.gain.value = 0; droneBus.connect(dry); droneBus.connect(verbIn);
      // tanpura: dense, slowly falling harmonic spectrum (jawari makes high partials strong)
      const n = 64, re = new Float32Array(n), im = new Float32Array(n);
      for (let k = 1; k < n; k++) im[k] = (1 / Math.pow(k, 0.7)) * (1 + 0.25 * Math.sin(k * 1.7));
      tanWave = ctx.createPeriodicWave(re, im);
      // reed: buzzy, odd-and-even harmonics with a hollow notch, like a free reed
      const m = 48, r2 = new Float32Array(m), i2 = new Float32Array(m), r3 = new Float32Array(m), i3 = new Float32Array(m);
      for (let k = 1; k < m; k++) { i2[k] = (1 / k) * (k % 2 ? 1 : 0.62) * (k === 4 ? 0.4 : 1); i3[k] = 1 / Math.pow(k, 1.4); }
      reedWave = ctx.createPeriodicWave(r2, i2); reedWave16 = ctx.createPeriodicWave(r3, i3);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const now = () => (ctx ? ctx.currentTime : 0);

  // Each sequence gets its own bus (dry + reverb send) so it can be silenced at once.
  function bus(wet = 1) {
    ensure(); const g = ctx.createGain(); g.connect(dry);
    const s = ctx.createGain(); s.gain.value = wet; g.connect(s); s.connect(verbIn); return g;
  }
  function killBus(g) {
    if (!g || !ctx) return;
    try { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      setTimeout(() => { try { g.disconnect(); } catch (e) {} }, 400); } catch (e) {}
  }
  function pan(out, p) { if (!ctx.createStereoPanner) return out; const s = ctx.createStereoPanner(); s.pan.value = p; s.connect(out); return s; }

  // ---- pitch
  const ET = i => Math.pow(2, i / 12);
  function parse(tok) {
    let o = 0, t = tok;
    while (t[0] === '.') { o--; t = t.slice(1); }
    while (t.endsWith("'")) { o++; t = t.slice(0, -1); }
    return {s: SW[t], o};
  }
  function ratioOf(i, tuning = state.tuning) { return tuning === 'equal' ? ET(i) : RATIOS[i]; }
  function freq(tok, tuning) { const {s, o} = parse(tok); return state.sa * ratioOf(s.i, tuning) * Math.pow(2, o); }

  // ---- harmonium voice: 2 detuned 8' reeds + one 16' reed, bellows breath, slight tremor
  function note(f, t, dur, out, vol = 0.26) {
    const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 1150; body.Q.value = 0.9; body.gain.value = 4;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(6500, f * 14); lp.Q.value = 0.5;
    const g = ctx.createGain();
    const atk = 0.045, rel = 0.18, hold = Math.max(atk + 0.02, dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + atk);
    g.gain.setValueAtTime(vol, t + hold - 0.02);
    g.gain.setTargetAtTime(0.0001, t + hold, rel / 3);
    // bellows tremor
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 4.6 + Math.random(); lg.gain.value = vol * 0.035;
    lfo.connect(lg); lg.connect(g.gain);
    const end = t + hold + rel + 0.1;
    [[f * Math.pow(2, -2.5 / 1200), reedWave, 0.55, -0.15], [f * Math.pow(2, 2.5 / 1200), reedWave, 0.55, 0.15], [f / 2, reedWave16, 0.35, 0]].forEach(([fr, w, a, p]) => {
      const o = ctx.createOscillator(); o.setPeriodicWave(w); o.frequency.value = fr;
      o.frequency.setValueAtTime(fr * 0.994, t); o.frequency.exponentialRampToValueAtTime(fr, t + 0.06); // reed speaks slightly flat
      const og = ctx.createGain(); og.gain.value = a; o.connect(og); og.connect(pan(body, p)); o.start(t); o.stop(end);
    });
    // breath of the bellows
    noise(t, hold + 0.05, body, 'bandpass', Math.min(4000, f * 6), 0.8, vol * 0.05, true);
    body.connect(lp); lp.connect(g); g.connect(out);
    lfo.start(t); lfo.stop(end);
  }
  function seq(tokens, opts = {}) {
    ensure();
    const out = opts.bus || bus(), step = opts.step || 0.5;
    let t = (opts.at || now()) + 0.05;
    const list = Array.isArray(tokens) ? tokens : tokens.trim().split(/\s+/);
    const times = [];
    list.forEach(tok => {
      if (tok === ',') { t += step * 0.6; times.push(null); return; }
      note(freq(tok), t, (opts.len || step * 0.96), out);
      times.push(t); t += step;
    });
    return {end: t, bus: out, times};
  }
  // play an arbitrary frequency (used by the shruti and tuning comparisons)
  function tone(f, dur = 1, at) { ensure(); const b = bus(); note(f, (at || now()) + 0.03, dur, b); return b; }


  // ---- recorded instruments ("Real" sound). Streamed from Freesound's CDN the first time they are
  // needed, then kept in memory. Tanpura: sankalp (CC0 / CC BY 4.0); tabla: msarkar (Sampling+). See README.
  const CDN = 'https://cdn.freesound.org/previews/';
  const REC = {
    tanP: {id: '153/153262_1859932', sa: 138.6, loop: [14, 126]}, // tuned Pa Sa Sa sa, Sa measured at 138.6 Hz
    tanM: {id: '153/153267_1859932', sa: 138.6, loop: [0.4, 9.6]}, // tuned Ma Sa Sa sa
    dha: {id: '56/56144_693224'}, dhin: {id: '56/56145_693224'}, ge: {id: '56/56146_693224'}, ke: {id: '56/56147_693224'},
    na: {id: '56/56148_693224'}, ta: {id: '56/56150_693224'}, te: {id: '56/56151_693224'}, tin: {id: '56/56152_693224'}, tu: {id: '56/56153_693224'}
  };
  const DAYAN_REC = 285; // the recorded dayan's open "Tu" pitch, Hz
  const bufs = {}; let realLoad = null;
  function decode(ab) { return new Promise((res, rej) => { const p = ctx.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(rej); }); }
  function normalise(b, key) {
    // tabla strokes to a common peak, tanpura loops to a common loudness, so Real and Synth sit at similar levels
    const chans = Array.from({length: b.numberOfChannels}, (_, c) => b.getChannelData(c));
    let g;
    if (key.startsWith('tan')) { const d = chans[0], sr = b.sampleRate, a = Math.floor(REC[key].loop[0] * sr), e = Math.min(d.length, Math.floor(REC[key].loop[1] * sr)); let s = 0; for (let i = a; i < e; i++) s += d[i] * d[i]; g = 0.085 / Math.sqrt(s / Math.max(1, e - a)); }
    else { let pk = 0; chans.forEach(d => { for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i])); }); g = 0.8 / (pk || 1); }
    chans.forEach(d => { for (let i = 0; i < d.length; i++) d[i] *= g; });
    return b;
  }
  function loadReal(onProgress) {
    if (!ensure()) return Promise.reject(new Error('no audio'));
    if (!realLoad) {
      const keys = Object.keys(REC); let done = 0;
      realLoad = Promise.all(keys.map(k => bufs[k] ? Promise.resolve() :
        fetch(CDN + REC[k].id + '-hq.mp3').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
          .then(decode).then(b => { bufs[k] = normalise(b, k); if (onProgress) onProgress(++done / keys.length); })))
        .catch(e => { realLoad = null; throw e; });
    }
    return realLoad;
  }
  const realReady = () => Object.keys(REC).every(k => bufs[k]);
  const useReal = () => state.engine === 'real' && realReady();

  // recorded drone: overlapping, cross-faded passes over a steady part of the recording, re-pitched to your Sa
  let recTimer = null, recNext = 0, recVoices = [], recKey = null;
  const recRate = () => state.sa / REC[recKey].sa;
  function recTick() {
    const XF = 1.6, [a, b] = REC[recKey].loop;
    while (recNext < ctx.currentTime + 1) {
      const r = recRate(), len = (b - a) / r, t = recNext;
      const src = ctx.createBufferSource(); src.buffer = bufs[recKey]; src.playbackRate.value = r;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + XF);
      g.gain.setValueAtTime(1, t + len - XF); g.gain.linearRampToValueAtTime(0, t + len);
      src.connect(g); g.connect(droneBus); src.start(t, a); src.stop(t + len + 0.05);
      const v = {src, g}; recVoices.push(v); src.onended = () => { recVoices = recVoices.filter(x => x !== v); };
      recNext = t + len - XF;
    }
  }
  function recOn() {
    recKey = state.droneString === 'M' ? 'tanM' : 'tanP';
    recNext = ctx.currentTime + 0.05; recTick(); recTimer = setInterval(recTick, 400);
  }
  function recOff() {
    clearInterval(recTimer); recTimer = null; const t = ctx.currentTime;
    recVoices.forEach(v => { try { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, 0.25); v.src.stop(t + 1.5); } catch (e) {} });
    recVoices = [];
  }
  function recRetune() { if (!recTimer) return; const r = recRate(), t = ctx.currentTime; recVoices.forEach(v => v.src.playbackRate.setTargetAtTime(r, t, 0.08)); }

  // recorded tabla: one sample per bol; the dayan follows your Sa (within a real tabla's range)
  const RBOL = {dha: 'dha', dhin: 'dhin', dhi: 'dhin', na: 'na', ta: 'ta', tin: 'tin', ti: 'tin', tu: 'tu', tun: 'tu',
    ge: 'ge', ghe: 'ge', ka: 'ke', ke: 'ke', kat: 'ke', ki: 'ke', te: 'te', ra: 'te'};
  const RSIDE = {ge: 'L', ke: 'L', dha: 'LR', dhin: 'LR'};
  function rsubdiv(bol) {
    const b = bol.toLowerCase();
    if (b === 'tirakita') return ['te', 'te', 'ke', 'te'];
    if (b === 'dhage') return ['dha', 'ge'];
    return [RBOL[b] || 'na'];
  }
  const ringing = {L: null, R: null};
  function rstrike(k, t, out, v) {
    const side = RSIDE[k] || 'R';
    // a new stroke damps the ring of the previous one on the same drum, as the hand does
    for (const s of side) { const o = ringing[s]; if (o && o.end > t) { try { o.g.gain.setTargetAtTime(0, t, 0.03); } catch (e) {} } }
    const src = ctx.createBufferSource(); src.buffer = bufs[k];
    if (side !== 'L') src.playbackRate.value = Math.min(1.6, Math.max(0.75, state.sa * 2 / DAYAN_REC));
    const g = ctx.createGain(); g.gain.value = v;
    src.connect(g); g.connect(pan(out, side === 'L' ? -0.18 : side === 'R' ? 0.18 : 0));
    t += (Math.random() - 0.5) * 0.004; src.start(t);
    const o = {g, end: t + src.buffer.duration}; for (const s of side) ringing[s] = o;
  }
  function rmatra(name, t, dur, out, v) {
    const subs = rsubdiv(name), d = dur / subs.length;
    subs.forEach((k, i) => rstrike(k, t + i * d, out, v * (i ? .82 : 1) * (0.94 + Math.random() * 0.1)));
  }

  // ---- tanpura
  let droneTimer = null, droneNext = 0, droneIdx = 0;
  function pluck(f, t, p) {
    const out = pan(droneBus, p);
    const o = ctx.createOscillator(), o2 = ctx.createOscillator();
    o.setPeriodicWave(tanWave); o2.setPeriodicWave(tanWave);
    o.frequency.value = f; o2.frequency.value = f * Math.pow(2, 1.1 / 1200); // two "strings" of the course beat gently
    const mix = ctx.createGain(); mix.gain.value = 0.5; o.connect(mix); o2.connect(mix);
    // warm base tone
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.6;
    lp.frequency.setValueAtTime(f * 5, t); lp.frequency.exponentialRampToValueAtTime(f * 2.5, t + 6);
    // jawari: a resonant band that sweeps up through the harmonics then settles, the tanpura's shimmer
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 7;
    bp.frequency.setValueAtTime(f * 3, t); bp.frequency.exponentialRampToValueAtTime(f * 22, t + 1.6);
    bp.frequency.exponentialRampToValueAtTime(f * 9, t + 5.5);
    const bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass'; bp2.Q.value = 5;
    bp2.frequency.setValueAtTime(f * 6, t); bp2.frequency.exponentialRampToValueAtTime(f * 30, t + 2.8);
    const gB = ctx.createGain(); gB.gain.value = 0.9; const gJ = ctx.createGain(); gJ.gain.value = 1.4; const gJ2 = ctx.createGain(); gJ2.gain.value = 0.7;
    mix.connect(lp); lp.connect(gB); mix.connect(bp); bp.connect(gJ); mix.connect(bp2); bp2.connect(gJ2);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(0.09, t + 0.02);
    env.gain.exponentialRampToValueAtTime(0.045, t + 1.5); env.gain.exponentialRampToValueAtTime(0.0006, t + 7);
    gB.connect(env); gJ.connect(env); gJ2.connect(env); env.connect(out);
    noise(t, 0.03, out, 'bandpass', f * 8, 1, 0.03); // finger on string
    o.start(t); o2.start(t); o.stop(t + 7.2); o2.stop(t + 7.2);
  }
  function droneStrings() {
    const sa = state.sa, first = {P: 3 / 2, M: 4 / 3, N: 15 / 8}[state.droneString] / 2;
    return [[sa * first, 0.9, -0.35], [sa, 0.9, -0.1], [sa, 0.9, 0.12], [sa / 2, 1.7, 0.35]]; // Pa(mandra) Sa Sa Sa(kharaj)
  }
  function droneTick() {
    const strs = droneStrings();
    while (droneNext < ctx.currentTime + 0.3) {
      const [f, gap, p] = strs[droneIdx % 4];
      pluck(f, droneNext, p); droneNext += gap * (0.98 + Math.random() * 0.04); droneIdx++;
    }
  }
  function droneOn() {
    ensure(); if (!ctx || droneTimer) return;
    droneBus.gain.cancelScheduledValues(ctx.currentTime);
    droneBus.gain.setTargetAtTime(state.droneVol, ctx.currentTime, 0.05);
    if (useReal() && state.droneString !== 'N') { droneTimer = 'rec'; recOn(); return; } // no recording tuned to Ni: Ni stays synthesised
    droneNext = ctx.currentTime + 0.05; droneIdx = 0;
    droneTick(); droneTimer = setInterval(droneTick, 100);
  }
  function droneOff() {
    if (!droneTimer) return; if (droneTimer === 'rec') recOff(); else clearInterval(droneTimer); droneTimer = null;
    droneBus.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
  }
  const droneIsOn = () => !!droneTimer;

  // ---- tabla (modal synthesis)
  const noiseBufs = {};
  function noiseBuf(dur) {
    const k = Math.round(dur * 100); if (noiseBufs[k]) return noiseBufs[k];
    const len = Math.max(1, Math.ceil(ctx.sampleRate * dur)), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return (noiseBufs[k] = b);
  }
  function noise(t, dur, out, type, f, q, vol, flat) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf(dur);
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain();
    if (flat) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.05); g.gain.setValueAtTime(vol, t + dur - 0.05); g.gain.linearRampToValueAtTime(0, t + dur); }
    else { g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur); }
    s.connect(fl); fl.connect(g); g.connect(out); s.start(t); s.stop(t + dur + 0.01);
  }
  // modes: [ratio, amp, decay]; pitch starts a touch sharp (head tension at impact) and settles
  function modes(t, f, list, out, vol, bend = 1.012) {
    list.forEach(([mul, amp, dec]) => {
      const o = ctx.createOscillator(); o.type = 'sine';
      const fr = f * mul;
      o.frequency.setValueAtTime(fr * bend, t); o.frequency.exponentialRampToValueAtTime(fr, t + 0.04);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(amp * vol, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + dec + 0.05);
    });
  }
  const dayanF = () => state.sa * 2; // right drum tuned to Sa
  let dayanOut = null, bayanOut = null;
  const STROKES = {
    // rim stroke: bright, ringing 2nd-3rd harmonics, sharp click
    na(t, out, v) { const f = dayanF(); modes(t, f, [[1, .35, .5], [2, .8, .55], [3, .6, .42], [4, .32, .25], [5, .2, .16], [6.1, .1, .08]], out, v);
      noise(t, .018, out, 'highpass', 4000, .7, .35 * v); noise(t, .03, out, 'bandpass', f * 3, 4, .25 * v); },
    // open sur stroke: round fundamental, long ring
    tin(t, out, v) { const f = dayanF(); modes(t, f, [[1, .9, 1.1], [2, .45, .7], [3, .25, .45], [4, .1, .2]], out, v * .85);
      noise(t, .012, out, 'bandpass', 3000, .8, .18 * v); },
    // syahi edge bounce: big fundamental boom of the dayan
    tu(t, out, v) { const f = dayanF(); modes(t, f, [[1, 1.1, 1.4], [2, .18, .35], [3, .08, .2]], out, v, 1.02);
      noise(t, .02, out, 'lowpass', 1200, .7, .2 * v); },
    // closed centre stroke
    te(t, out, v) { const f = dayanF(); modes(t, f, [[1.4, .3, .05], [2.6, .2, .035], [3.9, .12, .025]], out, v);
      noise(t, .045, out, 'bandpass', 1900, .9, .55 * v); },
    // bayan open: low boom with the characteristic upward pitch glide (wrist pressure)
    ge(t, out, v) {
      const f0 = state.sa / 2 * 1.06;
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f0 * 0.9, t); o.frequency.exponentialRampToValueAtTime(f0 * 1.22, t + 0.16); o.frequency.exponentialRampToValueAtTime(f0 * 1.18, t + 0.9);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1.05 * v, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
      // inharmonic membrane overtones
      const sh = ctx.createWaveShaper(); const c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(1.6 * x); } sh.curve = c;
      o.connect(sh); sh.connect(g); g.connect(out); o.start(t); o.stop(t + 1.05);
      modes(t, f0 * 1.15, [[1.59, .22, .35], [2.14, .14, .22], [2.65, .07, .14]], out, v, 1.06);
      noise(t, .035, out, 'lowpass', 380, .8, .45 * v); },
    // bayan closed slap
    ka(t, out, v) { noise(t, .09, out, 'bandpass', 520, .9, 1.0 * v); noise(t, .02, out, 'highpass', 2500, .7, .3 * v);
      modes(t, 120, [[1, .4, .06], [1.8, .2, .04]], out, v); }
  };
  const LEFT = new Set(['ge', 'ka']);
  const BOLMAP = {dha: ['na', 'ge'], dhin: ['tin', 'ge'], dhi: ['tin', 'ge'], na: ['na'], ta: ['na'], tin: ['tin'], ti: ['tin'],
    tu: ['tu'], tun: ['tu'], ge: ['ge'], ghe: ['ge'], ka: ['ka'], ke: ['ka'], kat: ['ka'], te: ['te'], ra: ['te'], ki: ['ka']};
  function subdiv(bol) {
    const b = bol.toLowerCase();
    if (b === 'tirakita') return [['te'], ['te'], ['ka'], ['te']];
    if (b === 'dhage') return [BOLMAP.dha, BOLMAP.ge];
    return [BOLMAP[b] || ['na']];
  }
  function strike(k, t, out, v) {
    const p = pan(out, LEFT.has(k) ? -0.18 : 0.18);
    STROKES[k](t + (Math.random() - 0.5) * 0.006, p, v * (0.94 + Math.random() * 0.12)); // human touch
  }
  function matra(name, t, dur, out, v = 1) {
    if (useReal()) return rmatra(name, t, dur, out, v);
    const subs = subdiv(name), d = dur / subs.length;
    subs.forEach((s, i) => s.forEach(k => strike(k, t + i * d, out, v * (i ? .82 : 1))));
  }
  function bol(name, t, out, v = 1) { ensure(); out = out || bus(); t = t || now() + 0.03; matra(name, t, 0.5, out, v); return out; }
  function clap(t, out, strong) { noise(t, .07, out, 'bandpass', 1300, 1.1, strong ? 1.5 : 1.05); noise(t + .011, .06, out, 'bandpass', 2100, 1.4, .7); noise(t + .02, .05, out, 'bandpass', 900, 1, .4); }
  function tick(t, out, vol = .25) { modes(t, 1700, [[1, vol, .05], [2.3, vol * .3, .03]], out, 1, 1); }

  // ---- taal player (lookahead scheduler)
  function TaalPlayer() {
    let timer = null, b = null, nextT = 0, idx = 0, taal = null, beats = [], opts = {}, spb = .5, ended = null, endAt = Infinity, gen = 0;
    function schedule() {
      while (nextT < ctx.currentTime + 0.15) {
        if (nextT >= endAt - 1e-6) { stop(); return; }
        const i = idx % taal.matras, m = beats[i], t = nextT;
        if (opts.mode === 'clap') {
          if (m.vStart) { if (m.khali) tick(t, b, .5); else clap(t, b, m.sam); } else tick(t, b, .18);
          if (m.sam) modes(t, state.sa / 2, [[1, .5, .6]], b, 1, 1);
        } else {
          matra(m.bol, t, spb, b, m.sam ? 1.12 : m.vStart ? 1.04 : 0.96);
        }
        if (opts.onBeat) { const my = gen, cb = opts.onBeat, delay = Math.max(0, (t - ctx.currentTime) * 1000); setTimeout(() => timer && my === gen && cb(i, t), delay); }
        if (i === 0 && opts.onSam) opts.onSam(t);
        nextT += spb; idx++;
      }
    }
    function start(tl, bpm, o = {}) {
      ensure(); stop(); gen++; taal = tl; opts = o; spb = 60 / bpm; beats = beatInfo(tl);
      b = bus(0.8); idx = o.startMatra || 0; nextT = ctx.currentTime + 0.08;
      endAt = o.cycles ? nextT + spb * (o.cycles * tl.matras - (o.startMatra || 0) + (o.extra || 0)) : Infinity;
      timer = setInterval(schedule, 25); schedule();
      return new Promise(r => { ended = r; });
    }
    function setTempo(bpm) { spb = 60 / bpm; }
    function stop() { if (timer) clearInterval(timer); timer = null; killBus(b); b = null; const cb = ended; ended = null; if (cb) cb(); }
    return {start, stop, setTempo, get playing() { return !!timer; }, get spb() { return spb; }};
  }

  return {state, ensure, now, latency: () => (ctx ? (ctx.outputLatency || ctx.baseLatency || 0) : 0), bus, killBus, parse, freq, ratioOf, tone,
    note: (tok, dur = 1, at) => { ensure(); const b = bus(); note(freq(tok), (at || now()) + .03, dur, b); return b; },
    seq, droneOn, droneOff, droneIsOn, bol, TaalPlayer,
    setVolume(v) { state.volume = v; if (master) master.gain.value = v; },
    setDroneVol(v) { state.droneVol = v; if (droneBus && droneTimer) droneBus.gain.setTargetAtTime(v, ctx.currentTime, .05); },
    setSa(f) { state.sa = f; recRetune(); }, setDroneString(s) { const ch = s !== state.droneString; state.droneString = s; if (ch && droneTimer && state.engine === 'real') { droneOff(); droneOn(); } }, setTuning(t) { state.tuning = t; },
    loadReal, realReady, droneIsRecorded: () => droneTimer === 'rec',
    // 'synth' or 'real'. Real needs its recordings: call loadReal() first (setEngine falls back to synth until loaded).
    setEngine(e) { const was = droneTimer; state.engine = e; if (was) { droneOff(); droneOn(); } }};
})();

// Expand a taal into per-matra info
function beatInfo(tl) {
  const bols = tl.theka.split('|').map(v => v.trim().split(/\s+/)).flat();
  const out = []; let m = 0;
  tl.div.forEach((n, vi) => {
    for (let k = 0; k < n; k++) {
      const mark = tl.marks[vi];
      out.push({i: m, bol: bols[m], vib: vi, vStart: k === 0, mark: k === 0 ? mark : '', khali: mark === '0', sam: m === 0});
      m++;
    }
  });
  return out;
}
