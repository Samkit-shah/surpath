/* SurPath audio engine: everything is synthesized with the Web Audio API (no samples). */
'use strict';

const SND = (() => {
  let ctx = null, master = null, droneBus = null, comp = null;
  const state = {sa: 138.59, volume: 0.8, droneVol: 0.5, droneString: 'P'};
  let wave = null; // tanpura periodic wave

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      master = ctx.createGain(); master.gain.value = state.volume;
      master.connect(comp); comp.connect(ctx.destination);
      droneBus = ctx.createGain(); droneBus.gain.value = state.droneVol; droneBus.connect(master);
      // bright, buzzy spectrum for the tanpura's jawari
      const n = 40, re = new Float32Array(n), im = new Float32Array(n);
      for (let k = 1; k < n; k++) im[k] = (1 / Math.pow(k, 0.85)) * (k % 7 === 0 ? 0.5 : 1);
      wave = ctx.createPeriodicWave(re, im);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const now = () => (ctx ? ctx.currentTime : 0);

  // Buses let us stop everything a sequence scheduled.
  function bus() { ensure(); const g = ctx.createGain(); g.connect(master); return g; }
  function killBus(g) {
    if (!g || !ctx) return;
    try { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      setTimeout(() => { try { g.disconnect(); } catch (e) {} }, 300); } catch (e) {}
  }

  // ---- pitch
  function parse(tok) {
    let o = 0, t = tok;
    while (t[0] === '.') { o--; t = t.slice(1); }
    while (t.endsWith("'")) { o++; t = t.slice(0, -1); }
    return {s: SW[t], o};
  }
  function freq(tok) { const {s, o} = parse(tok); return state.sa * RATIOS[s.i] * Math.pow(2, o); }

  // ---- harmonium-like swar voice
  function note(f, t, dur, out, vol = 0.32) {
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), o3 = ctx.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'square'; o3.type = 'sawtooth';
    o1.frequency.value = f; o2.frequency.value = f * 1.0025; o3.frequency.value = f * 2;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(3200, f * 7); lp.Q.value = 0.7;
    const g = ctx.createGain(), g3 = ctx.createGain(); g3.gain.value = 0.25;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.04);
    g.gain.setValueAtTime(vol * 0.9, t + Math.max(0.05, dur - 0.08));
    g.gain.linearRampToValueAtTime(0, t + dur + 0.12);
    o1.connect(lp); o2.connect(lp); o3.connect(g3); g3.connect(lp); lp.connect(g); g.connect(out);
    [o1, o2, o3].forEach(o => { o.start(t); o.stop(t + dur + 0.2); });
  }
  // Play tokens like "S R G , P"; returns end time. gap per note in seconds.
  function seq(tokens, opts = {}) {
    ensure();
    const out = opts.bus || bus(), step = opts.step || 0.5;
    let t = (opts.at || now()) + 0.05;
    const list = Array.isArray(tokens) ? tokens : tokens.trim().split(/\s+/);
    const times = [];
    list.forEach(tok => {
      if (tok === ',') { t += step * 0.6; times.push(null); return; }
      note(freq(tok), t, (opts.len || step * 0.92), out);
      times.push(t);
      t += step;
    });
    return {end: t, bus: out, times};
  }

  // ---- tanpura drone
  let droneTimer = null, droneNext = 0, droneIdx = 0;
  function pluck(f, t) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator();
    o.setPeriodicWave(wave); o2.setPeriodicWave(wave);
    o.frequency.value = f; o2.frequency.value = f * 1.0012;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2.5;
    // jawari "bloom": brightness opens up after the pluck, then fades
    lp.frequency.setValueAtTime(f * 3, t);
    lp.frequency.linearRampToValueAtTime(f * 16, t + 0.9);
    lp.frequency.exponentialRampToValueAtTime(f * 4, t + 4.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.05, t + 1.2);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 5);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(droneBus);
    o.start(t); o2.start(t); o.stop(t + 5.1); o2.stop(t + 5.1);
  }
  function droneStrings() {
    const sa = state.sa, first = {P: 3 / 2, M: 4 / 3, N: 15 / 8}[state.droneString] / 2;
    return [[sa * first, 0.85], [sa, 0.85], [sa, 0.85], [sa / 2, 1.6]]; // Pa(mandra) Sa Sa Sa(kharaj)
  }
  function droneTick() {
    const strs = droneStrings();
    while (droneNext < ctx.currentTime + 0.3) {
      const [f, gap] = strs[droneIdx % 4];
      pluck(f, droneNext); droneNext += gap; droneIdx++;
    }
  }
  function droneOn() {
    ensure(); if (!ctx || droneTimer) return;
    droneBus.gain.cancelScheduledValues(ctx.currentTime);
    droneBus.gain.setTargetAtTime(state.droneVol, ctx.currentTime, 0.05);
    droneNext = ctx.currentTime + 0.05; droneIdx = 0;
    droneTick(); droneTimer = setInterval(droneTick, 100);
  }
  function droneOff() {
    if (!droneTimer) return; clearInterval(droneTimer); droneTimer = null;
    droneBus.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
  }
  const droneIsOn = () => !!droneTimer;

  // ---- tabla synthesis
  function noise(t, dur, out, type, f, q, vol) {
    const len = Math.ceil(ctx.sampleRate * dur), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const s = ctx.createBufferSource(); s.buffer = b;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); g.gain.value = vol;
    s.connect(fl); fl.connect(g); g.connect(out); s.start(t);
  }
  function partials(t, f, list, out, vol) {
    list.forEach(([mul, amp, dec]) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * mul;
      o.frequency.setValueAtTime(f * mul * 1.015, t); o.frequency.exponentialRampToValueAtTime(f * mul, t + 0.03);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp * vol, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0005, t + dec);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + dec + 0.05);
    });
  }
  const dayanF = () => state.sa * 2; // right drum tuned to Sa
  const STROKES = {
    na(t, out, v) { const f = dayanF(); partials(t, f, [[1, .45, .45], [2, .9, .4], [3, .55, .3], [4.1, .35, .2], [5.2, .2, .12]], out, v);
      noise(t, .02, out, 'bandpass', 3500, 1, .5 * v); },
    tin(t, out, v) { const f = dayanF(); partials(t, f, [[1, 1, .9], [2, .45, .55], [3, .2, .35]], out, v * .85);
      noise(t, .015, out, 'bandpass', 2500, 1, .25 * v); },
    tu(t, out, v) { const f = dayanF(); partials(t, f, [[1, 1.1, 1.1], [2, .15, .3]], out, v);
      noise(t, .02, out, 'lowpass', 1500, 1, .2 * v); },
    te(t, out, v) { const f = dayanF(); partials(t, f * 1.5, [[1, .35, .06], [2.3, .2, .04]], out, v);
      noise(t, .05, out, 'bandpass', 1800, .8, .7 * v); },
    ge(t, out, v) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(82, t); o.frequency.linearRampToValueAtTime(104, t + 0.18); o.frequency.linearRampToValueAtTime(100, t + 0.8);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.0 * v, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
      const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.setValueAtTime(170, t); o2.frequency.linearRampToValueAtTime(210, t + .18);
      const g2 = ctx.createGain(); g2.gain.setValueAtTime(.25 * v, t); g2.gain.exponentialRampToValueAtTime(.001, t + .4);
      o.connect(g); g.connect(out); o2.connect(g2); g2.connect(out);
      o.start(t); o.stop(t + .9); o2.start(t); o2.stop(t + .45);
      noise(t, .03, out, 'lowpass', 300, 1, .5 * v); },
    ka(t, out, v) { noise(t, .08, out, 'lowpass', 900, .7, 1.1 * v);
      partials(t, 140, [[1, .5, .05]], out, v); }
  };
  const BOLMAP = {dha: ['na', 'ge'], dhin: ['tin', 'ge'], dhi: ['tin', 'ge'], na: ['na'], ta: ['na'], tin: ['tin'], ti: ['tin'],
    tu: ['tu'], tun: ['tu'], ge: ['ge'], ghe: ['ge'], ka: ['ka'], ke: ['ka'], kat: ['ka'], te: ['te'], ra: ['te'], ki: ['ka']};
  // One matra's bol can contain several strokes; return [subStrokes[]] per subdivision
  function subdiv(bol) {
    const b = bol.toLowerCase();
    if (b === 'tirakita') return [['te'], ['te'], ['ka'], ['te']];
    if (b === 'dhage') return [BOLMAP.dha, BOLMAP.ge];
    return [BOLMAP[b] || ['na']];
  }
  function bol(name, t, out, v = 1) {
    ensure(); out = out || bus(); t = t || now() + 0.03;
    matra(name, t, 0.5, out, v);
    return out;
  }
  // play a matra's bol across its duration
  function matra(name, t, dur, out, v = 1) {
    const subs = subdiv(name), d = dur / subs.length;
    subs.forEach((s, i) => s.forEach(k => STROKES[k](t + i * d, out, v * (i ? .85 : 1))));
  }
  function clap(t, out, strong) { noise(t, .06, out, 'bandpass', 1400, 1.2, strong ? 1.6 : 1.1); noise(t + .012, .05, out, 'bandpass', 2200, 1.5, .8); }
  function tick(t, out, vol = .25) { partials(t, 1600, [[1, vol, .05]], out, 1); }

  // ---- taal player (lookahead scheduler)
  function TaalPlayer() {
    let timer = null, b = null, nextT = 0, idx = 0, taal = null, beats = [], opts = {}, spb = .5, ended = null, endAt = Infinity;
    function schedule() {
      while (nextT < ctx.currentTime + 0.15) {
        if (nextT >= endAt - 1e-6) { finish(); return; }
        const i = idx % taal.matras, m = beats[i], t = nextT;
        if (opts.mode === 'clap') {
          if (m.vStart) { if (m.khali) tick(t, b, .5); else clap(t, b, m.sam); } else tick(t, b, .18);
          if (m.sam) partials(t, state.sa / 2, [[1, .5, .6]], b, 1);
        } else {
          matra(m.bol, t, spb, b, m.sam ? 1.15 : 1);
        }
        if (opts.onBeat) { const delay = Math.max(0, (t - ctx.currentTime) * 1000); setTimeout(() => timer && opts.onBeat(i, t), delay); }
        if (i === 0 && opts.onSam) opts.onSam(t);
        nextT += spb; idx++;
      }
    }
    function finish() { stop(); }
    function start(tl, bpm, o = {}) {
      ensure(); stop(); taal = tl; opts = o; spb = 60 / bpm; beats = beatInfo(tl);
      b = bus(); idx = o.startMatra || 0; nextT = ctx.currentTime + 0.08;
      endAt = o.cycles ? nextT + spb * (o.cycles * tl.matras - (o.startMatra || 0) + (o.extra || 0)) : Infinity;
      timer = setInterval(schedule, 25); schedule();
      return new Promise(r => { ended = r; });
    }
    function setTempo(bpm) { spb = 60 / bpm; }
    function stop() { if (timer) clearInterval(timer); timer = null; killBus(b); b = null; const cb = ended; ended = null; if (cb) cb(); }
    return {start, stop, setTempo, get playing() { return !!timer; }, get spb() { return spb; }};
  }

  return {state, ensure, now, latency: () => (ctx ? (ctx.outputLatency || ctx.baseLatency || 0) : 0), bus, killBus, parse, freq, note: (tok, dur = 1, at) => { ensure(); const b = bus(); note(freq(tok), (at || now()) + .03, dur, b); return b; },
    seq, droneOn, droneOff, droneIsOn, bol, TaalPlayer,
    setVolume(v) { state.volume = v; if (master) master.gain.value = v; },
    setDroneVol(v) { state.droneVol = v; if (droneBus && droneTimer) droneBus.gain.setTargetAtTime(v, ctx.currentTime, .05); },
    setSa(f) { state.sa = f; }, setDroneString(s) { state.droneString = s; }};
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
