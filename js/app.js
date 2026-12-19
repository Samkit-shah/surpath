/* SurPath app: views, drills and local progress. */
'use strict';
{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const view = $('#view');
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z" fill="currentColor"/></svg>',
  stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>',
  replay: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z" fill="currentColor"/></svg>'
};

// ---------- storage (local only; app works without it)
const store = {
  get(k, d) { try { const v = localStorage.getItem('surpath.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('surpath.' + k, JSON.stringify(v)); } catch (e) {} }
};
const settings = Object.assign({midi: 49, script: 'lat', vol: 0.8, dvol: 0.5, dstr: 'P', tuning: 'just', engine: 'synth', cents: 0}, store.get('settings', {}));
let P = Object.assign({drills: {}, days: []}, store.get('progress', {}));
const saveSettings = () => store.set('settings', settings);
const saveP = () => store.set('progress', P);
const midiF = m => 440 * Math.pow(2, (m - 69) / 12);
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const saFreq = () => midiF(settings.midi) * Math.pow(2, (settings.cents || 0) / 1200);
function applySettings() {
  SND.setSa(saFreq()); SND.setVolume(settings.vol); SND.setDroneVol(settings.dvol); SND.setDroneString(settings.dstr); SND.setTuning(settings.tuning);
}
applySettings();

// ---------- notation
function sw(tok, script = settings.script) {
  const {s, o} = SND.parse(tok);
  const c = ['sw']; if (s.kind === 'komal') c.push('k'); if (s.kind === 'tivra') c.push('t'); if (o < 0) c.push('lo'); if (o > 0) c.push('hi');
  return `<span class="${c.join(' ')}" data-tok="${tok}">${script === 'dev' ? s.dev : s.lat}</span>`;
}
const seqHTML = str => `<div class="seqline">${str.trim().split(/\s+/).map(t => t === ',' ? '<span class="mute">,</span>' : sw(t)).join('')}</div>`;
function swName(tok) {
  const {s, o} = SND.parse(tok);
  const oct = o < 0 ? 'mandra ' : o > 0 ? 'taar ' : '';
  return oct + (s.kind === 'achal' ? '' : s.kind + ' ') + s.lat;
}

// ---------- shared audio control
let curBus = null, seqTimers = [];
const player = SND.TaalPlayer();
function stopAll() {
  SND.killBus(curBus); curBus = null; player.stop();
  seqTimers.forEach(clearTimeout); seqTimers = [];
  $$('.seqline .sw.on, .kb .on').forEach(e => e.classList.remove('on'));
}
// play a sequence of swar tokens, optionally lighting them up in a .seqline
function playSeq(str, step = 0.5, line) {
  stopAll(); SND.ensure();
  const r = SND.seq(str, {step}); curBus = r.bus;
  if (line) {
    const spans = $$('.sw, .mute', line), t0 = SND.now();
    r.times.forEach((t, i) => {
      if (t == null || !spans[i]) return;
      seqTimers.push(setTimeout(() => { spans.forEach(s => s.classList.remove('on')); spans[i].classList.add('on'); }, (t - t0) * 1000));
    });
    seqTimers.push(setTimeout(() => spans.forEach(s => s.classList.remove('on')), (r.end - t0) * 1000));
  }
  return new Promise(res => seqTimers.push(setTimeout(res, (r.end - SND.now()) * 1000)));
}

// ---------- toast & confirm
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2200); }
function confirmBox(text, yes) {
  const d = $('#confirmDlg'); $('#confirmText').textContent = text; d.classList.add('open');
  $('#confirmYes').onclick = () => { d.classList.remove('open'); yes(); };
  $('#confirmNo').onclick = () => d.classList.remove('open');
}

// ---------- taal chakra (SVG circle of matras)
function chakra(tl, label = true) {
  const N = tl.matras, beats = beatInfo(tl), C = 200, R = 150, a = i => (-90 + i * 360 / N) * Math.PI / 180;
  const pt = (i, r) => [C + r * Math.cos(a(i)), C + r * Math.sin(a(i))];
  let arcs = '', step = 360 / N;
  tl.div.reduce((st, n, vi) => {
    const a0 = (-90 + (st - .42) * step) * Math.PI / 180, a1 = (-90 + (st + n - .58) * step) * Math.PI / 180;
    const [x0, y0] = [C + R * Math.cos(a0), C + R * Math.sin(a0)], [x1, y1] = [C + R * Math.cos(a1), C + R * Math.sin(a1)];
    const large = (a1 - a0) > Math.PI ? 1 : 0, kh = tl.marks[vi] === '0';
    arcs += `<path class="arc" d="M${x0.toFixed(1)} ${y0.toFixed(1)} A${R} ${R} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}" stroke="${kh ? 'var(--c-kh)' : 'var(--c-arc)'}" ${kh ? 'stroke-dasharray="6 5"' : ''}/>`;
    return st + n;
  }, 0);
  const fs = N > 12 ? 14 : 16;
  const dots = beats.map(b => {
    const [x, y] = pt(b.i, R), [bx, by] = pt(b.i, R + 34), [mx, my] = pt(b.i, R - 34);
    const bol = b.bol.length > 6 ? b.bol.replace('TiRaKiTa', 'TiRaKiTa') : b.bol;
    return `<circle class="dot" data-i="${b.i}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${b.sam ? 11 : 7}" fill="var(--c-dot)"/>` +
      `<text class="bolT" x="${bx.toFixed(1)}" y="${by.toFixed(1)}" fill="currentColor" style="font-size:${b.bol.length > 6 ? 11 : fs}px">${bol}</text>` +
      (b.mark ? `<text class="markT" x="${mx.toFixed(1)}" y="${my.toFixed(1)}" fill="var(--c-mark)">${b.sam && tl.samKhali ? 'X/0' : b.mark}</text>`
              : `<text class="numT" x="${mx.toFixed(1)}" y="${my.toFixed(1)}" fill="currentColor">${b.i + 1}</text>`);
  }).join('');
  return `<svg class="chakra" viewBox="-28 -28 456 456" role="img" aria-label="${tl.name}: ${N} matras in vibhags of ${tl.div.join('+')}">${arcs}${dots}</svg>`;
}
function lightBeat(root, i) {
  $$('.chakra .dot', root).forEach(d => { const on = +d.dataset.i === i; d.setAttribute('fill', on ? 'var(--c-on)' : 'var(--c-dot)'); d.setAttribute('r', on ? 15 : (+d.dataset.i === 0 ? 11 : 7)); });
  $$('.mt', root).forEach(m => m.classList.toggle('on', +m.dataset.i === i));
}
function clearBeat(root) { lightBeat(root, -1); }

// ---------- progress helpers
const dp = id => (P.drills[id] = P.drills[id] || {level: 0, answered: 0, correct: 0, items: {}});
function markDay() { const d = today(); if (!P.days.includes(d)) { P.days.push(d); P.days = P.days.slice(-400); } }
function streak() {
  const set = new Set(P.days); let n = 0; const d = new Date();
  if (!set.has(today())) d.setDate(d.getDate() - 1);
  for (;;) { const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; if (!set.has(k)) break; n++; d.setDate(d.getDate() - 1); }
  return n;
}
const acc = d => d && d.answered ? Math.round(100 * d.correct / d.answered) : null;

// =====================================================================
// VIEWS
// =====================================================================
const views = {};

views.home = () => {
  const tl = TAALS[0];
  view.innerHTML = `
  <section class="hero"><div class="wrap band">
    <div>
      <h1>Learn Hindustani music by ear</h1>
      <p>Swar, saptak, thaat, raga, taal and tabla bols, explained simply and practised with short ear-training drills. A tanpura drone and tabla play right in your browser. Free, open, no sign-up.</p>
      <div class="row"><a class="btn pri big" href="#swar">Start with Sa</a><a class="btn big" href="#practice">Practise</a></div>
      <p class="small" style="margin-top:14px">Tip: use headphones, set your Sa in settings, and turn on the tanpura while you learn.</p>
    </div>
    <div>
      <div class="chakraBox" id="heroChakra" style="--c-dot:#fff4ef;--c-on:var(--tur);--c-arc:var(--tur);--c-kh:#f2c4b8;--c-mark:var(--tur)">${chakra(tl)}
        <button class="play" id="heroPlay" aria-label="Play Teentaal">${ICON.play}</button></div>
      <p class="small" style="text-align:center;margin:10px auto 0">Teentaal, 16 matras: clap on X, 2 and 3, wave on 0.</p>
    </div>
  </div></section>
  <section class="wrap band">
    <div class="row" style="justify-content:space-between;align-items:flex-end"><h2 style="margin:0">Your path</h2>${statLine()}</div>
    <div class="grid" style="margin-top:18px">
      ${pathCard(1, 'Swar and saptak', 'The 12 notes, Sa as home, komal and tivra, and the three registers.', '#swar', ['swar-id', 'saptak', 'komal'])}
      ${pathCard(2, 'Thaat and raga', 'Bhatkhande\'s ten parent scales and six first ragas, with aroha, avaroha and key phrases.', '#raga', ['thaat-id', 'raga-id'])}
      ${pathCard(3, 'Taal and theka', 'Matra, vibhag, sam, tali and khali in six common taals. Clap along at any tempo.', '#taal', ['taal-id', 'sam', 'taal-facts'])}
      ${pathCard(4, 'Tabla bols', 'What Dha, Dhin, Na, Tin, Ge and Ka sound like and how they are struck.', '#bols', ['bol-id'])}
    </div>
  </section>
  ${footer()}`;
  const box = $('#heroChakra'), btn = $('#heroPlay');
  btn.onclick = () => {
    if (player.playing) { stopAll(); clearBeat(box); btn.innerHTML = ICON.play; return; }
    stopAll(); btn.innerHTML = ICON.stop;
    player.start(tl, 110, {onBeat: i => lightBeat(box, i)}).then(() => { clearBeat(box); btn.innerHTML = ICON.play; });
  };
};
function statLine() {
  const all = Object.values(P.drills), ans = all.reduce((s, d) => s + d.answered, 0), cor = all.reduce((s, d) => s + d.correct, 0);
  return `<div class="statline"><span><b>${streak()}</b> day streak</span><span><b>${ans}</b> answers</span><span><b>${ans ? Math.round(100 * cor / ans) + '%' : '–'}</b> accuracy</span></div>`;
}
function pathCard(n, title, text, href, drills) {
  const ds = drills.map(id => P.drills[id]).filter(Boolean), ans = ds.reduce((s, d) => s + d.answered, 0), cor = ds.reduce((s, d) => s + d.correct, 0);
  const pct = ans ? Math.round(100 * cor / ans) : 0;
  return `<div class="card step"><div class="num">${n}</div><h3>${title}</h3><p class="mute" style="margin:0">${text}</p>
    <div class="meter" title="Accuracy ${pct}%"><i style="width:${pct}%"></i></div>
    <span class="small mute">${ans ? `${ans} answers · ${pct}% correct` : 'Not practised yet'}</span>
    <div class="row"><a class="btn pri" href="${href}">Learn</a><a class="btn" href="#drill-${drills[0]}">Practise</a></div></div>`;
}
function footer() {
  return `<footer><div class="wrap band small mute">
    <p><b>About SurPath.</b> A free, open learning tool for the basics of Hindustani (North Indian) classical music. No account and no tracking: your progress is stored only in this browser. All sounds are synthesized, so they are a guide, not a substitute for a real tanpura, tabla or teacher.</p>
    <p>Music content follows V. N. Bhatkhande's thaat system and standard thekas as taught in the NIOS Hindustani Music course and common tabla pedagogy. Where traditions differ (for example the khali bols of Teentaal, or vadi/samvadi in some ragas), the app notes the most widely taught form.</p></div></footer>`;
}

// ---------- SWAR
let saptak = 0;
views.swar = () => {
  view.innerHTML = `
  <section class="wrap band">
    <h1>Swar: the notes</h1>
    <p>Indian music has seven basic swaras, <b>Sa Re Ga Ma Pa Dha Ni</b>, always heard against a home note, <b>Sa</b>. Turn on the tanpura (top right) and play the keys. Sing each note after you hear it: that is how ears are trained.</p>
    <div class="kbWrap">
      <div class="row" style="justify-content:space-between;margin-bottom:12px">
        <div class="seg" id="sapSeg" role="group" aria-label="Saptak" style="border-color:rgba(255,255,255,.3)">
          <button data-v="-1">Mandra</button><button data-v="0">Madhya</button><button data-v="1">Taar</button></div>
        <span class="small">White keys: shuddha. Dark keys: komal and tivra.</span>
      </div>
      <div class="kb" id="kb"></div>
      <div class="readout" id="readout" aria-live="polite">Tap a key to see its frequency. Your Sa is <b>${hz(SND.state.sa)}</b> (${west(SND.state.sa)}).</div>
    </div>
    <div class="row" style="margin-top:16px">
      <button class="btn acc" data-seq="S R G M P D N S'">${ICON.play} Aroha (up)</button>
      <button class="btn" data-seq="S' N D P M G R S">${ICON.play} Avaroha (down)</button>
      <button class="btn" data-seq="S r R g G M m P d D n N S'">${ICON.play} All 12 swaras</button>
      <button class="btn" data-seq=".P .D .N S R G M P D N S' R' G'">${ICON.play} Across the saptaks</button>
    </div>
    <div class="card" style="margin-top:12px" id="swLine">${seqHTML("S R G M P D N S'")}</div>
  </section>
  <section class="wrap band" style="padding-top:0">
    <h2>The twelve swaras</h2>
    <p>Sa and Pa never change. Re, Ga, Dha and Ni can be <b>komal</b> (flat). Ma can be <b>tivra</b> (sharp). That makes 7 shuddha + 4 komal + 1 tivra = 12 swaras in each saptak.</p>
    <div class="scroll"><table class="stack"><thead><tr><th>Swar</th><th>Full name</th><th>Forms</th><th>Hear</th></tr></thead><tbody>
    ${[['S', 'Shadja', 'Achal (fixed)'], ['R', 'Rishabh', 'komal, shuddha'], ['G', 'Gandhar', 'komal, shuddha'], ['M', 'Madhyam', 'shuddha, tivra'], ['P', 'Pancham', 'Achal (fixed)'], ['D', 'Dhaivat', 'komal, shuddha'], ['N', 'Nishad', 'komal, shuddha']].map(([t, f, forms]) => {
      const vs = t === 'S' || t === 'P' ? [t] : t === 'M' ? ['M', 'm'] : [t.toLowerCase(), t];
      return `<tr><td style="font-size:20px">${sw(t, 'lat')} <span class="mute">${SW[t].dev}</span></td><td>${f}</td><td>${forms}</td><td><div class="row">${vs.map(v => `<button class="btn" data-note="${v}">${sw(v)} <span class="small mute">${SW[v].kind === 'achal' ? '' : SW[v].kind}</span></button>`).join('')}</div></td></tr>`;
    }).join('')}</tbody></table></div>
  </section>
${freqHTML()}
  <section class="wrap band" style="padding-top:0">
    <div class="grid">
      <div class="card"><h3>Reading the notation</h3>
        <p>This app uses the Bhatkhande style taught in most Indian schools:</p>
        <table><tbody>
          <tr><td style="font-size:22px">${sw('r')}</td><td>Line below: <b>komal</b></td></tr>
          <tr><td style="font-size:22px">${sw('m')}</td><td>Line above: <b>tivra</b> Ma</td></tr>
          <tr><td style="font-size:22px">${sw('.N')}</td><td>Dot below: <b>mandra</b> (lower) saptak</td></tr>
          <tr><td style="font-size:22px">${sw("S'")}</td><td>Dot above: <b>taar</b> (upper) saptak</td></tr>
        </tbody></table></div>
      <div class="card"><h3>Words to know</h3><dl class="gl">${GLOSSARY_SWAR.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></div>
    </div>
    <div class="card" style="margin-top:16px"><h3>Practise your ear</h3>
      <p>Start by telling Sa, Re and Ga apart. New swaras unlock as you get them right.</p>
      <div class="row"><a class="btn pri" href="#drill-swar-id">Name the swar</a><a class="btn" href="#drill-saptak">Which saptak?</a><a class="btn" href="#drill-komal">Shuddha or komal?</a></div></div>
  </section>${footer()}`;
  drawKb();
  $$('#sapSeg button').forEach(b => { b.classList.toggle('on', +b.dataset.v === saptak); b.onclick = () => { saptak = +b.dataset.v; $$('#sapSeg button').forEach(x => x.classList.toggle('on', x === b)); drawKb(); }; });
  $$('[data-seq]').forEach(b => b.onclick = () => { $('#swLine').innerHTML = seqHTML(b.dataset.seq); playSeq(b.dataset.seq, 0.55, $('#swLine .seqline')); });
  $$('[data-note]').forEach(b => b.onclick = () => { stopAll(); curBus = SND.note(b.dataset.note, 1.1); });
  bindFreq();
};
// ---------- frequency detail
const cents = r => 1200 * Math.log2(r);
const evalR = s => { const [a, b] = s.split('/').map(Number); return a / b; };
const hz = f => f.toFixed(f < 100 ? 2 : 1) + ' Hz';
const sgn = (x, d = 1) => (x > 0 ? '+' : x < 0 ? '−' : '±') + Math.abs(x).toFixed(d);
function west(f) { const m = 69 + 12 * Math.log2(f / 440), n = Math.round(m), off = (m - n) * 100;
  return `${NOTE_NAMES[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 1}${Math.abs(off) >= 0.5 ? ' ' + sgn(off, 0) + '¢' : ''}`; }
function showReadout(tok) {
  const {s, o} = SND.parse(tok), f = SND.freq(tok), rJ = RATIOS[s.i], cJ = cents(rJ), cE = s.i * 100;
  const sap = o < 0 ? 'mandra' : o > 0 ? 'taar' : 'madhya';
  $('#readout').innerHTML = `<b style="font-size:20px">${swName(tok).replace(/^(mandra|taar) /, '')}</b> · ${sap} saptak · <b>${hz(f)}</b> <span class="mute">(${SND.state.tuning === 'equal' ? 'equal temperament' : 'just intonation'})</span><br>
    <span class="small">Ratio to Sa <b>${RATIO_TXT[s.i]}</b> = ${cJ.toFixed(1)} cents · piano/equal temperament ${cE} cents (${sgn(cJ - cE)}¢) · nearest Western note ${west(f)}</span>`;
}
function freqHTML() {
  const sa = SND.state.sa;
  return `<section class="wrap band" style="padding-top:0" id="freq">
    <h2>Frequencies in detail</h2>
    <p>Every swar is a fixed <b>ratio</b> above your Sa, so its frequency is <b>Sa × ratio</b>, halved for mandra and doubled for taar. With your Sa at <b>${hz(sa)}</b> (${west(sa)}), Pa = ${hz(sa)} × 3/2 = <b>${hz(sa * 1.5)}</b>. Change Sa in settings and every number below updates.</p>
    <div class="grid" style="margin-bottom:16px">
      <div class="card"><h3>Why these ratios?</h3><p class="small" style="margin:0">A plucked tanpura string contains its own harmonics: the 3rd harmonic is Pa (3/2 after folding to one octave) and the 5th is Ga (5/4). Singers tune to those overtones, so Hindustani swaras sit close to these simple <b>just intonation</b> ratios rather than the evenly spaced notes of a piano or harmonium.</p></div>
      <div class="card"><h3>Cents</h3><p class="small" style="margin:0">A <b>cent</b> is 1/100 of a piano semitone, so an octave is 1200 cents: cents = 1200 × log₂(ratio). Differences of about 5–10 cents are audible to a trained ear; shuddha Ga in just intonation is about 14 cents lower than the same note on a piano.</p></div>
      <div class="card"><h3>Hear the difference</h3><p class="small">Choose the tuning used everywhere in the app:</p>
        <div class="seg" id="tuneSeg"><button data-v="just">Just intonation</button><button data-v="equal">Equal temperament</button></div>
        <p class="small mute" style="margin:8px 0 0">Use the <b>A/B</b> buttons in the table to hear both, one after the other.</p></div>
    </div>
    <div class="card scroll"><table class="freqT"><thead><tr><th>Swar</th><th>Ratio</th><th class="num">Cents</th><th class="num">Equal temp.</th><th class="num">Diff.</th><th class="num">Mandra</th><th class="num">Madhya</th><th class="num">Taar</th><th class="num">Madhya (equal)</th><th>Hear</th></tr></thead><tbody>
    ${SWARS.map(s => { const r = RATIOS[s.i], c = cents(r);
      return `<tr><td style="white-space:nowrap">${sw(s.t)} <span class="small mute">${s.kind === 'achal' ? '' : s.kind}</span></td><td>${RATIO_TXT[s.i]}</td><td class="num">${c.toFixed(1)}</td><td class="num">${s.i * 100}</td><td class="num">${sgn(c - s.i * 100)}</td>
        <td class="num">${(sa * r / 2).toFixed(2)}</td><td class="num"><b>${(sa * r).toFixed(2)}</b></td><td class="num">${(sa * r * 2).toFixed(2)}</td><td class="num">${(sa * Math.pow(2, s.i / 12)).toFixed(2)}</td>
        <td><div class="row" style="flex-wrap:nowrap;gap:6px"><button class="btn" data-fq="${s.i}" aria-label="Play ${swName(s.t)}">${ICON.play}</button><button class="btn" data-ab="${s.i}" title="Just, then equal temperament">A/B</button></div></td></tr>`; }).join('')}
    <tr><td>${sw("S'")} <span class="small mute">taar Sa</span></td><td>2/1</td><td class="num">1200.0</td><td class="num">1200</td><td class="num">±0.0</td><td class="num">${sa.toFixed(2)}</td><td class="num"><b>${(sa * 2).toFixed(2)}</b></td><td class="num">${(sa * 4).toFixed(2)}</td><td class="num">${(sa * 2).toFixed(2)}</td><td></td></tr>
    </tbody></table><p class="small mute" style="margin:8px 0 0">All frequencies in Hz. Diff. is how far the just ratio sits from the equal-tempered note, in cents.</p></div>
  </section>
  <section class="wrap band" style="padding-top:0" id="shrutis">
    <h2>The 22 shrutis</h2>
    <p>Indian theory divides the octave into <b>22 shrutis</b>, the finest pitch steps the ear can use. The 12 swaras sit on some of them; the others are the subtle "in-between" shades singers use in particular ragas, such as the very low (ati-komal) Ga of Darbari or the high Re of some Kalyan ragas. Below are the 22 positions as most modern Hindustani texts tabulate them.</p>
    <div class="row" style="margin-bottom:12px"><button class="btn acc" id="shrutiAll">${ICON.play} Play all 22 upward</button><span class="small mute">Turn on the tanpura to hear each shade against Sa.</span></div>
    <div class="card scroll"><table id="shrutiT"><thead><tr><th class="num">#</th><th>Position</th><th>Ratio</th><th class="num">Cents</th><th class="num">Hz (madhya)</th><th class="num">Gap</th><th>Hear</th></tr></thead><tbody>
    ${SHRUTIS.map(([r, name, tok], i) => { const v = evalR(r), c = cents(v), prev = i ? cents(evalR(SHRUTIS[i - 1][0])) : 0;
      return `<tr data-i="${i}"><td class="num">${i + 1}</td><td style="white-space:nowrap">${name}</td><td>${r}</td><td class="num">${c.toFixed(1)}</td><td class="num">${(sa * v).toFixed(2)}</td><td class="num">${i ? (c - prev).toFixed(1) : ''}</td><td><button class="btn" data-sh="${i}" aria-label="Play shruti ${i + 1}">${ICON.play}</button></td></tr>`; }).join('')}
    </tbody></table>
    <p class="small mute" style="margin:8px 0 0">The steps are not equal: they come in three sizes of about 22, 70 and 90 cents. Treat this as a reference, not a rule. Older treatises (Bharata, Sarangadeva) count shrutis as intervals and place the swaras on the 4th, 7th, 9th, 13th, 17th, 20th and 22nd shruti; performers do not use exactly 22 fixed pitches, and studies show the same swar is sung at slightly different pitches by different artists and ragas.</p></div>
  </section>`;
}
function bindFreq() {
  const sa = () => SND.state.sa;
  $$('#tuneSeg button').forEach(b => { b.classList.toggle('on', b.dataset.v === settings.tuning); b.onclick = () => { settings.tuning = b.dataset.v; saveSettings(); applySettings(); $$('#tuneSeg button').forEach(x => x.classList.toggle('on', x === b)); drawKb(); toast(b.dataset.v === 'just' ? 'Just intonation on' : 'Equal temperament on'); }; });
  $$('[data-fq]').forEach(b => b.onclick = () => { stopAll(); curBus = SND.note(SWARS[+b.dataset.fq].t, 1.1); showReadout(SWARS[+b.dataset.fq].t); });
  $$('[data-ab]').forEach(b => b.onclick = () => { stopAll(); const i = +b.dataset.ab, t = SND.now(); SND.tone(sa() * RATIOS[i], 1.0, t + 0.02); SND.tone(sa() * Math.pow(2, i / 12), 1.0, t + 1.35); toast('A: just intonation, then B: equal temperament'); });
  const rows = $$('#shrutiT tbody tr');
  const lightRow = i => rows.forEach((r, k) => r.classList.toggle('on', k === i));
  $$('[data-sh]').forEach(b => b.onclick = () => { stopAll(); const i = +b.dataset.sh; curBus = SND.tone(sa() * evalR(SHRUTIS[i][0]), 1.1); lightRow(i); seqTimers.push(setTimeout(() => lightRow(-1), 1200)); });
  $('#shrutiAll').onclick = () => { stopAll(); const t0 = SND.now() + 0.05, st = 0.6;
    SHRUTIS.forEach(([r], i) => { SND.tone(sa() * evalR(r), st * 0.95, t0 + i * st); seqTimers.push(setTimeout(() => lightRow(i), (i * st + 0.05) * 1000)); });
    seqTimers.push(setTimeout(() => lightRow(-1), (SHRUTIS.length * st + 0.3) * 1000)); };
}
function drawKb() {
  const oct = t => saptak < 0 ? '.' + t : saptak > 0 ? t + "'" : t;
  const whites = ['S', 'R', 'G', 'M', 'P', 'D', 'N'].map(oct).concat([saptak < 0 ? 'S' : saptak > 0 ? "S''" : "S'"]);
  const blacks = [['r', 1], ['g', 2], ['m', 4], ['d', 5], ['n', 6]];
  const kb = $('#kb');
  kb.innerHTML = whites.map((t, i) => `<button class="w" data-k="${t}" aria-label="${swName(t)}">${sw(t)}<span class="dev">${SND.parse(t).s.dev}</span><span class="hz">${SND.freq(t).toFixed(1)}</span></button>`).join('') +
    blacks.map(([t, pos]) => { const tok = oct(t); return `<button class="b" data-k="${tok}" style="left:${(pos / 8 * 100).toFixed(2)}%" aria-label="${swName(tok)}">${sw(tok)}<span class="hz">${SND.freq(tok).toFixed(0)}</span></button>`; }).join('');
  $$('button', kb).forEach(k => {
    k.addEventListener('pointerdown', e => { e.preventDefault(); stopAll(); curBus = SND.note(k.dataset.k, 1.0); showReadout(k.dataset.k); k.classList.add('on'); setTimeout(() => k.classList.remove('on'), 350); });
    k.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); k.dispatchEvent(new Event('pointerdown')); } });
  });
}

// ---------- THAAT & RAGA
views.raga = () => {
  view.innerHTML = `
  <section class="wrap band">
    <h1>Thaat and raga</h1>
    <p>A <b>raga</b> is much more than a scale: it has rules for going up (aroha) and down (avaroha), important notes (vadi and samvadi), characteristic phrases, a mood and a time of day. To organise hundreds of ragas, V. N. Bhatkhande grouped them under ten parent scales called <b>thaats</b>. A thaat always has seven notes in order, and is not performed by itself.</p>
    <div class="sec-links"><a class="btn" href="#thaats" onclick="event.preventDefault();document.getElementById('thaats').scrollIntoView()">10 thaats</a><a class="btn" href="#ragas" onclick="event.preventDefault();document.getElementById('ragas').scrollIntoView()">6 first ragas</a><a class="btn pri" href="#drill-thaat-id">Name the thaat</a><a class="btn" href="#drill-raga-id">Recognise the raga</a></div>
  </section>
  <section class="wrap band" style="padding-top:0" id="thaats">
    <h2>The ten thaats</h2>
    <div class="grid">${THAATS.map(t => `<div class="card"><h3>${t.name}</h3><div id="th-${t.id}">${seqHTML(t.notes + " S'")}</div>
      <p class="small" style="margin:6px 0 4px">${t.hint} ${t.west.startsWith('No') ? 'No common Western equivalent.' : 'Western cousin: ' + t.west + '.'}</p>
      <p class="small mute">Example raga: ${t.raga}</p>
      <button class="btn acc" data-thaat="${t.id}">${ICON.play} Up and down</button></div>`).join('')}</div>
  </section>
  <section class="wrap band" style="padding-top:0" id="ragas">
    <h2>Six first ragas</h2>
    <p>Turn the tanpura on, listen, then sing along. Vadi and samvadi follow Bhatkhande; some gharanas teach them differently.</p>
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr))">${RAGAS.map(r => `<div class="card" id="rg-${r.id}"><h3>${r.name}</h3><p class="small">${r.mood}</p>
      <table class="small"><tbody>
        <tr><td class="mute">Thaat</td><td>${r.thaat}</td></tr><tr><td class="mute">Jati</td><td>${r.jati}</td></tr>
        <tr><td class="mute">Notes</td><td>${r.omit}</td></tr><tr><td class="mute">Vadi / samvadi</td><td>${r.vadi} / ${r.samvadi}</td></tr>
        <tr><td class="mute">Time</td><td>${r.time}</td></tr></tbody></table>
      <p class="small mute" style="margin:10px 0 0">Aroha</p><div class="line" data-k="aroha">${seqHTML(r.aroha)}</div>
      <p class="small mute" style="margin:0">Avaroha</p><div class="line" data-k="avaroha">${seqHTML(r.avaroha)}</div>
      <p class="small mute" style="margin:0">Key phrase</p><div class="line" data-k="phrase">${seqHTML(r.phrase)}</div>
      <div class="row" style="margin-top:8px"><button class="btn acc" data-r="aroha">${ICON.play} Aroha</button><button class="btn" data-r="avaroha">Avaroha</button><button class="btn" data-r="phrase">Phrase</button></div></div>`).join('')}</div>
  </section>${footer()}`;
  $$('[data-thaat]').forEach(b => b.onclick = () => { const t = THAATS.find(x => x.id === b.dataset.thaat); $(`#th-${t.id}`).innerHTML = seqHTML(thaatSeq(t)); playSeq(thaatSeq(t), 0.42, $(`#th-${t.id} .seqline`)); });
  $$('[data-r]').forEach(b => b.onclick = () => { const card = b.closest('.card'), r = RAGAS.find(x => 'rg-' + x.id === card.id), k = b.dataset.r; playSeq(r[k], k === 'phrase' ? 0.5 : 0.45, $(`.line[data-k=${k}] .seqline`, card)); });
};
const thaatSeq = t => t.notes + " S' " + t.notes.split(' ').reverse().join(' ');

// ---------- TAAL
let taalSel = 'teentaal', taalMode = 'tabla', taalBpm = null;
views.taal = (sub) => {
  if (sub && TAALS.some(t => t.id === sub)) taalSel = sub;
  const tl = TAALS.find(t => t.id === taalSel); const beats = beatInfo(tl);
  if (!taalBpm || views.taal.last !== tl.id) taalBpm = tl.bpm; views.taal.last = tl.id;
  let m = 0;
  view.innerHTML = `
  <section class="wrap band">
    <h1>Taal: the rhythm cycle</h1>
    <p>A taal is a cycle of beats (<b>matras</b>) grouped into sections (<b>vibhags</b>). You keep it with your hand: <b>clap</b> on a tali, <b>wave</b> on a khali, and tap fingers for the other matras. The cycle always comes home to <b>sam</b> (X).</p>
    <div class="seg" id="taalSeg" role="group" aria-label="Taal">${TAALS.map(t => `<button data-v="${t.id}" class="${t.id === tl.id ? 'on' : ''}">${t.name} <span class="small" style="opacity:.7">${t.matras}</span></button>`).join('')}</div>
  </section>
  <section class="wrap" style="display:grid;grid-template-columns:minmax(0,420px) minmax(0,1fr);gap:clamp(16px,4vw,48px);align-items:start" id="taalMain">
    <div><div class="chakraBox" id="tChakra" style="--c-dot:var(--ink);--c-on:var(--mad);--c-arc:var(--pea);--c-kh:var(--khali);--c-mark:var(--mad)">${chakra(tl)}
      <button class="play" id="tPlay" aria-label="Play ${tl.name}">${ICON.play}</button></div>
      <p class="small mute" style="text-align:center">Solid arcs: tali (clap). Dashed: khali (wave).</p></div>
    <div>
      <h2>${tl.name} <span class="mute" style="font-size:.6em">${tl.matras} matras · ${tl.div.join('+')}</span></h2>
      <p>${tl.note}</p>
      <div class="theka" id="theka">${tl.div.map((n, vi) => `<div class="vib ${tl.marks[vi] === '0' ? 'kh' : ''}">${Array.from({length: n}, () => { const b = beats[m++]; return `<div class="mt" data-i="${b.i}"><span class="m">${b.mark ? (b.sam && tl.samKhali ? 'X/0' : b.mark) : ''}</span><span class="b">${b.bol}</span><span class="n">${b.i + 1}</span></div>`; }).join('')}</div>`).join('')}</div>
      <p id="beatSay" style="font-size:22px;min-height:36px;margin:14px 0 6px" aria-live="off">Press play and keep taal with your hand.</p>
      <div class="row"><div class="seg" id="modeSeg"><button data-v="tabla">Tabla theka</button><button data-v="clap">Clap and wave</button></div></div>
      <div class="range" style="margin-top:8px"><label for="bpm" class="small" style="width:7.5em">Laya <b id="bpmV"></b></label><input type="range" id="bpm" min="40" max="260" step="2" value="${taalBpm}"></div>
    </div>
  </section>
  <section class="wrap band">
    <div class="grid">
      <div class="card"><h3>Words to know</h3><dl class="gl">${GLOSSARY_TAAL.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></div>
      <div class="card"><h3>All six at a glance</h3><div class="scroll"><table><thead><tr><th>Taal</th><th class="num">Matras</th><th>Vibhags</th><th>Khali on</th></tr></thead><tbody>
        ${TAALS.map(t => `<tr><td><a href="#taal-${t.id}">${t.name}</a></td><td class="num">${t.matras}</td><td>${t.div.join('+')}</td><td>${khaliText(t)}</td></tr>`).join('')}</tbody></table></div>
        <p class="small mute" style="margin-top:10px">Learn the strokes on the <a href="#bols">tabla bols</a> page.</p></div>
    </div>
    <div class="card" style="margin-top:16px"><h3>Practise</h3><div class="row"><a class="btn pri" href="#drill-taal-id">Name the taal</a><a class="btn" href="#drill-sam">Tap the sam</a><a class="btn" href="#drill-taal-facts">Taal facts quiz</a><a class="btn" href="#drill-bol-id">Name the bol</a></div></div>
  </section>${footer()}`;
  if (innerWidth < 760) { const tm = $('#taalMain'); tm.style.gridTemplateColumns = 'minmax(0,1fr)'; $('#tChakra').style.maxWidth = '340px'; $('#tChakra').style.margin = '0 auto'; }
  const box = $('#taalMain'), btn = $('#tPlay'), say = $('#beatSay');
  const layaName = b => b < 70 ? 'vilambit (slow)' : b <= 150 ? 'madhya (medium)' : 'drut (fast)';
  const upd = () => { $('#bpmV').textContent = taalBpm; $('#bpm').setAttribute('aria-valuetext', `${taalBpm} matras per minute, ${layaName(taalBpm)}`); $('#bpm').title = layaName(taalBpm); $('#bpmV').textContent = `${taalBpm}/min · ${layaName(taalBpm)}`; };
  upd();
  $('#bpm').oninput = e => { taalBpm = +e.target.value; upd(); player.setTempo(taalBpm); };
  $$('#taalSeg button').forEach(b => b.onclick = () => { stopAll(); location.hash = 'taal-' + b.dataset.v; });
  $$('#modeSeg button').forEach(b => { b.classList.toggle('on', b.dataset.v === taalMode); b.onclick = () => { taalMode = b.dataset.v; $$('#modeSeg button').forEach(x => x.classList.toggle('on', x === b)); if (player.playing) { btn.click(); btn.click(); } }; });
  const handFor = b => { const vib = beats.filter(x => x.vib === b.vib)[0]; const kh = tl.marks[b.vib] === '0';
    if (b.vStart) return b.sam ? (tl.samKhali ? 'Sam on khali: wave' : 'Sam: clap!') : kh ? 'Khali: wave' : `Tali ${tl.marks[b.vib]}: clap`;
    return `finger ${b.i - vib.i}`; };
  btn.onclick = () => {
    if (player.playing) { stopAll(); clearBeat(box); btn.innerHTML = ICON.play; say.textContent = 'Press play and keep taal with your hand.'; return; }
    stopAll(); btn.innerHTML = ICON.stop;
    player.start(tl, taalBpm, {mode: taalMode, onBeat: i => { lightBeat(box, i); const b = beats[i]; say.innerHTML = `<b>${i + 1}</b> · ${b.bol} · <span class="mute">${handFor(b)}</span>`; }});
  };
};
function khaliText(t) {
  const beats = beatInfo(t), kh = beats.filter(b => b.vStart && b.khali).map(b => b.i + 1);
  return t.samKhali ? 'Matra 1 (sam itself)' : (kh.length > 1 ? 'Matras ' : 'Matra ') + kh.join(' and ');
}

// ---------- BOLS
views.bols = () => {
  view.innerHTML = `<section class="wrap band"><h1>Tabla bols</h1>
    <p>The tabla is a pair of drums. The <b>dayan</b> (right) is tuned to Sa and rings; the <b>bayan</b> (left) is the bass drum whose pitch can be bent with the wrist. Every stroke has a spoken name, a <b>bol</b>, so rhythms can be recited before they are played. A theka is simply a sentence of bols.</p>
    <p class="small mute">Sounds here are synthesized approximations of real strokes.</p>
    <div class="grid">${BOLS.map(b => `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${b.b}</h3><button class="btn acc" data-bol="${b.b}" aria-label="Play ${b.b}">${ICON.play}</button></div>
      <p class="small mute" style="margin:6px 0">${b.drum}</p><p class="small" style="margin:0">${b.how}</p></div>`).join('')}</div>
    <div class="card" style="margin-top:16px"><h3>Hear the difference</h3><p>The key to taal is hearing <b>bass versus no bass</b>. Dha and Dhin have the bayan's boom; Na, Ta and Tin don't. That is exactly what happens at the khali.</p>
      <div class="row"><button class="btn" data-phr="Dha Dhin Dhin Dha">Dha Dhin Dhin Dha (tali)</button><button class="btn" data-phr="Ta Tin Tin Ta">Ta Tin Tin Ta (khali)</button><a class="btn pri" href="#drill-bol-id">Practise: name the bol</a></div></div>
  </section>${footer()}`;
  $$('[data-bol]').forEach(b => b.onclick = () => { stopAll(); curBus = SND.bol(b.dataset.bol); });
  $$('[data-phr]').forEach(b => b.onclick = () => { stopAll(); SND.ensure(); const bus = SND.bus(); curBus = bus; b.dataset.phr.split(' ').forEach((x, i) => SND.bol(x, SND.now() + .05 + i * .45, bus)); });
};

// =====================================================================
// DRILLS
// =====================================================================
const toks = s => s.split(' ');
function playRef(o, list, step = 0.75) { return playSeq((o.saFirst ? ['S', ','].concat(list) : list).join(' '), step); }
const optChoice = (t, sub) => ({id: t, label: sw(t), sub});
const kindSub = t => { const {s, o} = SND.parse(t); return o > 0 ? 'taar' : s.kind === 'achal' || s.kind === 'shuddha' ? (s.t === 'S' || s.t === 'P' ? '' : 'shuddha') : s.kind; };
const playTaal = (tl, cycles, o = {}) => { stopAll(); return player.start(tl, o.bpm || tl.bpm, Object.assign({cycles}, o)); };

const DRILLS = [
  {id: 'swar-id', group: 'Swar', title: 'Name the swar', desc: 'Hear Sa, then a note. Which swar is it?', saFirst: true,
   levels: [{name: 'Sa Re Ga', set: 'S R G'}, {name: 'Sa to Pa', set: 'S R G M P'}, {name: 'All shuddha', set: "S R G M P D N S'"}, {name: '+ komal Re, Dha', set: "S r R G M P d D N S'"}, {name: '+ komal Ga, Ni', set: "S r R g G M P d D n N S'"}, {name: 'All 12', set: "S r R g G M m P d D n N S'"}],
   make(lv, prev, o) { const set = toks(lv.set), ans = pick(set.filter(t => t !== prev)) || set[0];
     return {key: ans, prompt: 'Which swar came after Sa?', answer: ans, choices: set.map(t => optChoice(t, kindSub(t))), play: () => playRef(o, [ans]), hear: id => playRef(o, [id]), name: swName(ans)}; }},
  {id: 'saptak', group: 'Swar', title: 'Which saptak?', desc: 'Hear madhya Sa, then a note. Is it in the lower (mandra), middle (madhya) or upper (taar) register?',
   levels: [{name: 'Only Sa', set: 'S'}, {name: 'Shuddha swaras', set: 'S R G M P D N'}, {name: 'All 12', set: 'S r R g G M m P d D n N'}],
   make(lv) { const n = pick(toks(lv.set)), oct = pick(['mandra', 'madhya', 'taar']), mk = (n, oc) => oc === 'mandra' ? '.' + n : oc === 'taar' ? n + "'" : n;
     const ch = [['mandra', 'lower, dot below'], ['madhya', 'middle'], ['taar', 'upper, dot above']].map(([id, sub]) => ({id, label: id[0].toUpperCase() + id.slice(1), sub}));
     return {key: oct, prompt: 'Which saptak was the second note in?', answer: oct, choices: ch, play: () => playSeq('S , ' + mk(n, oct), 0.8), hear: id => playSeq('S , ' + mk(n, id), 0.8), name: swName(mk(n, oct))}; }},
  {id: 'komal', group: 'Swar', title: 'Shuddha or komal?', desc: 'You are told which swar it is. Hear Sa, then that swar: is it shuddha, komal, or (for Ma) tivra?',
   levels: [{name: 'Re and Dha', set: 'R D'}, {name: 'Re Ga Dha Ni', set: 'R G D N'}, {name: '+ Ma (tivra)', set: 'R G M D N'}],
   make(lv) { const base = pick(toks(lv.set)), isM = base === 'M', vs = isM ? ['M', 'm'] : [base, base.toLowerCase()], ans = pick(vs);
     const ch = vs.map(v => ({id: v, label: SW[v].kind === 'shuddha' ? 'Shuddha' : SW[v].kind === 'tivra' ? 'Tivra' : 'Komal', sub: sw(v)}));
     return {key: ans, prompt: `This is <b>${SW[base].lat}</b>. Shuddha or ${isM ? 'tivra' : 'komal'}?`, answer: ans, choices: ch, play: () => playSeq('S , ' + ans, 0.8), hear: id => playSeq('S , ' + id, 0.8), name: swName(ans)}; }},
  {id: 'thaat-id', group: 'Raga', title: 'Name the thaat', desc: 'Hear a scale go up and come down. Which of the ten thaats is it? Listen for which notes are komal or tivra.',
   levels: [{name: 'Bilawal, Kalyan, Khamaj', set: 'bilawal kalyan khamaj'}, {name: '+ Kafi, Asavari', set: 'bilawal kalyan khamaj kafi asavari'}, {name: '+ Bhairav, Bhairavi', set: 'bilawal kalyan khamaj kafi asavari bhairav bhairavi'}, {name: 'All 10', set: THAATS.map(t => t.id).join(' ')}],
   make(lv, prev) { const ids = toks(lv.set), ans = pick(ids.filter(x => x !== prev)) || ids[0], T = id => THAATS.find(t => t.id === id);
     return {key: ans, prompt: 'Which thaat is this?', answer: ans, choices: ids.map(id => ({id, label: T(id).name, sub: T(id).hint})), play: () => playSeq(thaatSeq(T(ans)), 0.38), hear: id => playSeq(thaatSeq(T(id)), 0.38), name: T(ans).name}; }},
  {id: 'raga-id', group: 'Raga', title: 'Recognise the raga', desc: 'Hear a raga\'s aroha, avaroha and key phrase. Which raga is it? Tip: turn the tanpura on.',
   levels: [{name: 'Bhupali, Yaman, Bhairav', set: 'bhupali yaman bhairav'}, {name: 'All 6 ragas', set: RAGAS.map(r => r.id).join(' ')}],
   make(lv, prev) { const ids = toks(lv.set), ans = pick(ids.filter(x => x !== prev)) || ids[0], R = id => RAGAS.find(r => r.id === id), s = r => `${r.aroha} , ${r.avaroha} , , ${r.phrase}`;
     return {key: ans, prompt: 'Which raga is this?', answer: ans, choices: ids.map(id => ({id, label: R(id).name, sub: R(id).thaat + ' thaat'})), play: () => playSeq(s(R(ans)), 0.4), hear: id => playSeq(s(R(id)), 0.4), name: R(ans).name}; }},
  {id: 'taal-id', group: 'Taal', title: 'Name the taal', desc: 'Hear two cycles of a theka. Which taal is it? Count the matras and listen for where the bass drops out (khali).',
   levels: [{name: 'Teentaal, Keherwa, Dadra', set: 'teentaal keherwa dadra'}, {name: '+ Rupak, Jhaptaal', set: 'teentaal keherwa dadra rupak jhaptaal'}, {name: 'All 6', set: TAALS.map(t => t.id).join(' ')}],
   make(lv, prev) { const ids = toks(lv.set), ans = pick(ids.filter(x => x !== prev)) || ids[0], T = id => TAALS.find(t => t.id === id);
     return {key: ans, prompt: 'Which taal is this?', answer: ans, choices: ids.map(id => ({id, label: T(id).name, sub: `${T(id).matras} matras`})), play: () => playTaal(T(ans), 2), hear: id => playTaal(T(id), 1), name: T(ans).name}; }},
  {id: 'sam', group: 'Taal', type: 'tap', title: 'Tap the sam', desc: 'A theka starts somewhere in the middle of its cycle. Find sam and tap exactly on it each time it comes round (Space bar works too).',
   levels: [{name: 'Teentaal, Keherwa', set: 'teentaal keherwa'}, {name: '+ Dadra, Rupak', set: 'teentaal keherwa dadra rupak'}, {name: 'All 6', set: TAALS.map(t => t.id).join(' ')}],
   make(lv, prev) { const ids = toks(lv.set), id = pick(ids.filter(x => x !== prev)) || ids[0], tl = TAALS.find(t => t.id === id);
     return {key: id, tl, start: 1 + Math.floor(Math.random() * (tl.matras - 1)), name: tl.name}; }},
  {id: 'bol-id', group: 'Taal', title: 'Name the tabla bol', desc: 'Hear one tabla stroke. Which bol is it? Listen for the bass (bayan) and how long the right drum rings.',
   levels: [{name: 'Dha or Na', set: 'Dha Na'}, {name: '+ Dhin, Tin', set: 'Dha Na Dhin Tin'}, {name: '+ Ge, Ka', set: 'Dha Na Dhin Tin Ge Ka'}, {name: '+ Tu, TiRaKiTa', set: 'Dha Na Dhin Tin Ge Ka Tu TiRaKiTa'}],
   make(lv, prev) { const ids = toks(lv.set), ans = pick(ids.filter(x => x !== prev)) || ids[0], one = id => { stopAll(); curBus = SND.bol(id); return new Promise(r => setTimeout(r, 900)); };
     return {key: ans, prompt: 'Which bol was that?', answer: ans, choices: ids.map(id => ({id, label: id, sub: BOLS.find(b => b.b === id).drum.split(' (')[0]})), play: () => one(ans), hear: one, name: ans}; }},
  {id: 'taal-facts', group: 'Taal', title: 'Taal facts quiz', desc: 'No audio. Quick questions on matras, vibhags, khali and thekas of the six taals.', silent: true,
   levels: [{name: 'All six taals'}],
   make(lv, prev) {
     const tl = pick(TAALS), type = pick(['matras', 'khali', 'div', 'theka', 'sam']);
     const others = (f) => { const right = f(tl); const pool = shuffle([...new Set(TAALS.map(f))].filter(v => v !== right)).slice(0, 3); return shuffle([right, ...pool]).map(v => ({id: String(v), label: String(v)})); };
     if (type === 'matras') return {key: 'matras', prompt: `How many matras are in one cycle of <b>${tl.name}</b>?`, answer: String(tl.matras), choices: others(t => t.matras), name: tl.matras + ' matras'};
     if (type === 'khali') return {key: 'khali', prompt: `Where is the khali in <b>${tl.name}</b>?`, answer: khaliText(tl), choices: others(khaliText), name: khaliText(tl)};
     if (type === 'div') return {key: 'vibhag', prompt: `How are the vibhags of <b>${tl.name}</b> divided?`, answer: tl.div.join('+'), choices: others(t => t.div.join('+')), name: tl.div.join('+')};
     if (type === 'sam') return {key: 'sam', prompt: 'Which taal begins on a khali (its sam is shown as 0)?', answer: 'Rupak', choices: shuffle(['Rupak', ...shuffle(TAALS.filter(t => !t.samKhali).map(t => t.name)).slice(0, 3)]).map(v => ({id: v, label: v})), name: 'Rupak'};
     return {key: 'theka', prompt: `Which taal has this theka?<br><span style="font-size:22px">${tl.theka}</span>`, answer: tl.name, choices: others(t => t.name), name: tl.name};
   }}
];
const DR = Object.fromEntries(DRILLS.map(d => [d.id, d]));

views.practice = () => {
  const groups = ['Swar', 'Raga', 'Taal'];
  view.innerHTML = `<section class="wrap band"><h1>Practice</h1>
    <p>Short ear-training drills. Each one starts easy and adds new choices as you get answers right. Your scores are saved on this device only.</p>
    <div class="row" style="margin-bottom:8px">${statLine()}<a class="btn" href="#progress">See progress</a></div>
    ${groups.map(g => `<h2 style="margin-top:28px">${g}</h2><div class="grid">${DRILLS.filter(d => d.group === g).map(d => { const p = P.drills[d.id], a = acc(p);
      return `<a class="card step" href="#drill-${d.id}" style="text-decoration:none;color:inherit"><h3>${d.title}</h3><p class="small mute" style="margin:0">${d.desc}</p>
        <div class="meter"><i style="width:${a || 0}%"></i></div><span class="small mute">${p ? `Level ${p.level + 1} of ${d.levels.length} · ${a}% of ${p.answered}` : 'New'}</span></a>`; }).join('')}</div>`).join('')}
  </section>${footer()}`;
};

// ----- drill runner
let Q = null; // live quiz state
views.drill = (id) => {
  const d = DR[id]; if (!d) return views.practice();
  const p = dp(id), lv = Math.min(p.level, d.levels.length - 1);
  const o = Object.assign({total: 10, saFirst: true, auto: true, adaptive: true}, store.get('drillOpts', {}));
  view.innerHTML = `<section class="wrap band"><div class="quiz" id="quiz">
    <a href="#practice" class="small">← All drills</a>
    <h1 style="margin-top:8px">${d.title}</h1><p>${d.desc}</p>
    <div class="card">
      <p style="margin-bottom:6px"><b>Level</b></p><div class="seg" id="lvSeg">${d.levels.map((l, i) => `<button data-v="${i}" class="${i === lv ? 'on' : ''}">${i + 1}. ${l.name}</button>`).join('')}</div>
      <p style="margin:14px 0 6px"><b>Questions</b></p><div class="seg" id="totSeg">${[10, 20, 0].map(n => `<button data-v="${n}" class="${n === o.total ? 'on' : ''}">${n || 'Endless'}</button>`).join('')}</div>
      ${d.saFirst ? `<label class="chk"><input type="checkbox" id="oSa" ${o.saFirst ? 'checked' : ''}> Play Sa before each note</label>` : ''}
      ${d.type === 'tap' || d.silent ? '' : `<label class="chk"><input type="checkbox" id="oAuto" ${o.auto ? 'checked' : ''}> Go to the next question after a right answer</label>`}
      ${d.levels.length > 1 ? `<label class="chk"><input type="checkbox" id="oAd" ${o.adaptive ? 'checked' : ''}> Level up automatically (9 of the last 10 right)</label>` : ''}
      <div class="row" style="margin-top:10px"><button class="btn pri big" id="go">${ICON.play} Start</button></div>
      <p class="small mute" style="margin:12px 0 0">Keys: <b>1–9</b> answer, <b>Space</b> replay or next, <b>T</b> tanpura.</p>
    </div></div></section>`;
  let level = lv;
  $$('#lvSeg button').forEach(b => b.onclick = () => { level = +b.dataset.v; $$('#lvSeg button').forEach(x => x.classList.toggle('on', x === b)); });
  $$('#totSeg button').forEach(b => b.onclick = () => { o.total = +b.dataset.v; $$('#totSeg button').forEach(x => x.classList.toggle('on', x === b)); });
  $('#go').onclick = () => {
    if ($('#oSa')) o.saFirst = $('#oSa').checked; if ($('#oAuto')) o.auto = $('#oAuto').checked; if ($('#oAd')) o.adaptive = $('#oAd').checked;
    store.set('drillOpts', {total: o.total, saFirst: o.saFirst, auto: o.auto, adaptive: o.adaptive});
    SND.ensure();
    Q = {d, o, level, n: 0, correct: 0, recent: [], items: {}, q: null, answered: false, prev: null, banner: ''};
    nextQ();
  };
};
function quizHead() {
  const {d, o, n, correct, level} = Q;
  return `<div class="qhead"><a href="#drill-${d.id}" class="small" id="qEnd">End</a><span class="small mute">Level ${level + 1}: ${d.levels[level].name}</span>
    <span class="statline"><span><b>${correct}</b> / ${n} right</span>${o.total ? `<span>Question <b>${Math.min(n + 1, o.total)}</b> of ${o.total}</span>` : ''}</span></div>`;
}
function nextQ() {
  if (!Q) return; stopAll(); clearTimeout(Q.timer);
  const {d, o} = Q;
  if (o.total && Q.n >= o.total) return summary();
  const q = Q.q = d.make(d.levels[Q.level], Q.prev, o); Q.prev = q.key; Q.answered = false;
  const box = $('#quiz'); if (!box) return;
  if (d.type === 'tap') return tapQ(box, q);
  box.innerHTML = `${quizHead()}
    ${Q.banner ? `<div class="levelup">${Q.banner}</div>` : ''}
    <p class="qprompt">${q.prompt}</p>
    ${d.silent ? '' : `<button class="btn acc bigplay" id="qPlay">${ICON.replay} Hear again</button>`}
    <div class="choices">${q.choices.map((c, i) => `<button class="choice" data-id="${c.id}"><span class="hk">${i < 9 ? i + 1 : ''}</span><span>${c.label}</span>${c.sub ? `<span class="sub">${c.sub}</span>` : ''}</button>`).join('')}</div>
    <div class="feedback" id="fb" aria-live="polite"></div>
    <div class="row"><button class="btn pri" id="qNext" style="display:none">Next question →</button></div>`;
  Q.banner = '';
  if (!d.silent) { $('#qPlay').onclick = () => q.play(); Q.timer = setTimeout(() => q.play(), 250); }
  $$('.choice', box).forEach(c => c.onclick = () => answer(c.dataset.id));
  $('#qNext').onclick = nextQ;
  $('#qEnd').onclick = e => { e.preventDefault(); Q.n ? summary() : (Q = null, route()); };
}
function record(key, ok) {
  const p = dp(Q.d.id); p.answered++; if (ok) p.correct++;
  const it = p.items[key] = p.items[key] || [0, 0]; it[0]++; if (!ok) it[1]++;
  const si = Q.items[key] = Q.items[key] || {n: 0, w: 0, name: Q.q.name}; si.n++; if (!ok) si.w++;
  markDay(); saveP();
}
function answer(id) {
  const q = Q.q;
  if (Q.answered) { if (q.hear) q.hear(id); return; } // after answering, tap any choice to compare
  Q.answered = true; Q.n++;
  const ok = id === q.answer; if (ok) Q.correct++;
  record(q.key, ok);
  $$('.choice').forEach(c => { if (c.dataset.id === q.answer) c.classList.add('ok'); else if (c.dataset.id === id) c.classList.add('bad'); });
  const fb = $('#fb'); fb.className = 'feedback ' + (ok ? 'ok' : 'bad');
  fb.innerHTML = ok ? `<b>Right!</b> ${q.name}.` : `<span>Not quite: it was <b>${q.name}</b>. ${q.hear ? 'Tap any choice to hear and compare.' : ''}</span>`;
  // adaptive level-up
  Q.recent.push(ok ? 1 : 0); if (Q.recent.length > 10) Q.recent.shift();
  const p = dp(Q.d.id);
  if (Q.o.adaptive && Q.recent.length >= 10 && Q.recent.reduce((a, b) => a + b, 0) >= 9 && Q.level < Q.d.levels.length - 1) {
    Q.level++; Q.recent = []; Q.banner = `Level up! Now: ${Q.d.levels[Q.level].name}`; toast(Q.banner);
  }
  p.level = Math.max(p.level, Q.level); saveP();
  const last = Q.o.total && Q.n >= Q.o.total;
  $('#qNext').style.display = ''; $('#qNext').textContent = last ? 'See results' : 'Next question →';
  if (ok && (Q.o.auto || Q.d.silent)) Q.timer = setTimeout(nextQ, Q.d.silent ? 1100 : 1000);
  else $('#qNext').focus({preventScroll: true});
}
// tap-the-sam question
function tapQ(box, q) {
  box.innerHTML = `${quizHead()}${Q.banner ? `<div class="levelup">${Q.banner}</div>` : ''}
    <p class="qprompt">Listen to <b>${q.tl.name}</b> (${q.tl.matras} matras). It starts in the middle of the cycle: tap on every <b>sam</b> you hear.</p>
    <button class="tapBtn" id="tapB" disabled>Get ready…</button>
    <div class="feedback" id="fb" aria-live="polite"></div>
    <div class="row"><button class="btn" id="tapAgain">${ICON.replay} Try this one again</button><button class="btn pri" id="qNext" style="display:none">Next →</button></div>`;
  Q.banner = '';
  const tb = $('#tapB'); let taps = [], sams = [], runId = 0;
  const run = () => { const my = ++runId;
    taps = []; sams = []; $('#fb').textContent = ''; $('#fb').className = 'feedback'; tb.disabled = false; tb.textContent = 'Tap on sam';
    const bpm = q.tl.bpm;
    playTaal(q.tl, 2, {bpm, startMatra: q.start, extra: 1, onSam: t => sams.push(t)}).then(() => { if (my === runId && Q && Q.q === q && $('#tapB') === tb && !tb.disabled) judge(bpm); });
  };
  Q.tap = () => { if (tb.disabled) return; taps.push(SND.now() - SND.latency()); tb.animate && tb.animate([{transform: 'scale(.97)'}, {transform: 'scale(1)'}], 120); };
  tb.onpointerdown = e => { e.preventDefault(); Q.tap(); };
  const judge = (bpm) => {
    tb.disabled = true; tb.textContent = 'Done';
    const spb = 60 / bpm, tol = 0.25 * spb + 0.05;
    const hit = sams.map(s => taps.some(t => Math.abs(t - s) <= tol)), errs = [];
    taps.forEach(t => { const near = sams.reduce((b, s) => Math.abs(t - s) < Math.abs(t - b) ? s : b, Infinity); if (Math.abs(t - near) <= tol) errs.push(t - near); });
    const stray = taps.length - errs.length, later = hit.slice(1).filter(Boolean).length;
    const ok = later === sams.length - 1 && stray <= 1;
    if (Q.answered) return; Q.answered = true; Q.n++; if (ok) Q.correct++; record(q.key, ok);
    const avg = errs.length ? Math.round(1000 * errs.reduce((a, b) => a + b, 0) / errs.length) : null;
    const fb = $('#fb'); fb.className = 'feedback ' + (ok ? 'ok' : 'bad');
    fb.innerHTML = `${ok ? '<b>Right on sam!</b>' : '<b>Keep listening.</b>'} You caught ${hit.filter(Boolean).length} of ${sams.length} sams${stray ? `, with ${stray} tap${stray > 1 ? 's' : ''} off the sam` : ''}.${avg != null ? ` Timing: ${Math.abs(avg)} ms ${avg < 0 ? 'early' : 'late'}.` : ''}`;
    Q.recent.push(ok ? 1 : 0); if (Q.recent.length > 10) Q.recent.shift();
    if (Q.o.adaptive && Q.recent.length >= 10 && Q.recent.reduce((a, b) => a + b, 0) >= 9 && Q.level < Q.d.levels.length - 1) { Q.level++; Q.recent = []; Q.banner = `Level up! Now: ${Q.d.levels[Q.level].name}`; toast(Q.banner); }
    const p = dp(Q.d.id); p.level = Math.max(p.level, Q.level); saveP();
    $('#qNext').style.display = ''; $('#qNext').textContent = Q.o.total && Q.n >= Q.o.total ? 'See results' : 'Next →';
  };
  $('#tapAgain').onclick = () => { if (Q.answered) { Q.answered = false; Q.n--; } run(); };
  $('#qNext').onclick = nextQ;
  $('#qEnd').onclick = e => { e.preventDefault(); stopAll(); Q.n ? summary() : (Q = null, route()); };
  Q.timer = setTimeout(run, 600);
}
function summary() {
  stopAll(); const {d, n, correct, items} = Q, box = $('#quiz');
  const rows = Object.entries(items).sort((a, b) => b[1].w / b[1].n - a[1].w / a[1].n);
  box.innerHTML = `<a href="#practice" class="small">← All drills</a><h1 style="margin-top:8px">${d.title}: ${n ? Math.round(100 * correct / n) : 0}%</h1>
    <p>You got <b>${correct} of ${n}</b> right${Q.level > 0 ? ` and reached level ${Q.level + 1} (${d.levels[Q.level].name})` : ''}.</p>
    <div class="card scroll"><table><thead><tr><th>${d.group === 'Swar' && d.id !== 'saptak' ? 'Swar' : 'Item'}</th><th class="num">Heard</th><th class="num">Missed</th><th class="num">Accuracy</th></tr></thead>
      <tbody>${rows.map(([k, v]) => `<tr><td>${d.id === 'swar-id' ? swName(k) : v.name || k}</td><td class="num">${v.n}</td><td class="num">${v.w}</td><td class="num">${Math.round(100 * (v.n - v.w) / v.n)}%</td></tr>`).join('')}</tbody></table></div>
    <div class="row" style="margin-top:16px"><button class="btn pri big" id="again">Practise again</button><a class="btn big" href="#practice">Other drills</a></div>`;
  $('#again').onclick = () => { Q = Object.assign(Q, {n: 0, correct: 0, recent: [], items: {}, banner: ''}); nextQ(); };
}

// ---------- PROGRESS
views.progress = () => {
  view.innerHTML = `<section class="wrap band"><h1>Your progress</h1><p>Stored only in this browser. Clearing site data or switching device starts fresh.</p>
    ${statLine()}
    <div class="grid" style="margin-top:20px">${DRILLS.map(d => { const p = P.drills[d.id], a = acc(p);
      const weak = p ? Object.entries(p.items).filter(([, v]) => v[0] >= 3).sort((x, y) => y[1][1] / y[1][0] - x[1][1] / x[1][0]).slice(0, 3).filter(([, v]) => v[1] > 0) : [];
      return `<div class="card step"><h3>${d.title}</h3><div class="meter"><i style="width:${a || 0}%"></i></div>
        <span class="small">${p ? `Level ${p.level + 1} of ${d.levels.length} · ${p.answered} answers · ${a}% right` : 'Not started'}</span>
        ${weak.length ? `<span class="small mute">Most missed: ${weak.map(([k]) => d.id === 'swar-id' ? swName(k) : k).join(', ')}</span>` : ''}
        <a class="btn" href="#drill-${d.id}">Practise</a></div>`; }).join('')}</div>
    <div class="row" style="margin-top:24px"><button class="btn" id="reset">Reset all progress</button></div></section>${footer()}`;
  $('#reset').onclick = () => confirmBox('Reset all progress on this device?', () => { P = {drills: {}, days: []}; saveP(); views.progress(); toast('Progress reset'); });
};

// =====================================================================
// ROUTER, SETTINGS, KEYS
// =====================================================================
function route() {
  stopAll(); if (Q) { clearTimeout(Q.timer); }
  const h = (location.hash || '#home').slice(1);
  let [name, ...rest] = h.split('-'); const sub = rest.join('-');
  if (name !== 'drill') Q = null;
  if (!views[name]) name = 'home';
  views[name](sub);
  const navKey = name === 'drill' ? 'practice' : name;
  $$('nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + navKey));
  window.scrollTo(0, 0);
}
addEventListener('hashchange', route);

const droneBtn = $('#droneBtn');
function toggleDrone() {
  if (SND.droneIsOn()) SND.droneOff(); else SND.droneOn();
  const on = SND.droneIsOn(); droneBtn.classList.toggle('on', on); droneBtn.setAttribute('aria-pressed', on);
  droneLabel();
}
function droneLabel() {
  $('.lbl', droneBtn).textContent = SND.droneIsOn() ? `Tanpura · ${SND.state.sa.toFixed(1)} Hz` : 'Tanpura';
}
droneBtn.onclick = toggleDrone;

// ---------- instrument sound: Synth (generated) or Real (recorded)
function syncEng(busy) {
  $$('#engSeg button, #engSeg2 button').forEach(b => { b.classList.toggle('on', b.dataset.v === settings.engine); b.classList.toggle('busy', !!busy && b.dataset.v === 'real'); b.setAttribute('aria-pressed', b.dataset.v === settings.engine); });
}
function setEngine(v, quiet) {
  settings.engine = v; saveSettings(); syncEng(v === 'real' && !SND.realReady());
  if (v === 'synth') { SND.setEngine('synth'); if (!quiet) toast('Synth sound: generated on your device'); return; }
  if (!quiet && !SND.realReady()) toast('Loading real tanpura and tabla…');
  SND.loadReal().then(() => {
    if (settings.engine !== 'real') return;
    SND.setEngine('real'); syncEng();
    if (!quiet) toast(settings.dstr === 'N' ? 'Real tabla on. The Ni tanpura stays synth (no recording tuned to Ni).' : 'Real tanpura and tabla on');
  }).catch(() => {
    settings.engine = 'synth'; saveSettings(); SND.setEngine('synth'); syncEng();
    toast('Could not load the recordings (are you offline?). Using synth sound.');
  });
}
$$('#engSeg button, #engSeg2 button').forEach(b => b.onclick = () => { if (b.dataset.v !== settings.engine || !SND.realReady()) setEngine(b.dataset.v); });
syncEng();
// recordings can only be decoded once audio is allowed, so a saved "Real" choice loads on the first tap
if (settings.engine === 'real') addEventListener('pointerdown', () => setEngine('real', true), {once: true, capture: true});

const dlg = $('#settings');
$('#saSel').innerHTML = Array.from({length: 13}, (_, i) => 45 + i).map(m => `<option value="${m}">${NOTE_NAMES[m % 12]}${Math.floor(m / 12) - 1} (${midiF(m).toFixed(1)} Hz)${m === 48 || m === 49 ? ', common for men' : m === 56 || m === 57 ? ', common for women' : ''}</option>`).join('');
function syncSet() {
  $('#saSel').value = settings.midi; $('#volR').value = settings.vol; $('#dvolR').value = settings.dvol;
  $$('#droneStr button').forEach(b => b.classList.toggle('on', b.dataset.v === settings.dstr));
  $$('#scriptSeg button').forEach(b => b.classList.toggle('on', b.dataset.v === settings.script));
  syncEng();
  syncHz();
}
function syncHz() {
  const f = saFreq(), c = settings.cents || 0, nn = NOTE_NAMES[settings.midi % 12] + (Math.floor(settings.midi / 12) - 1);
  if (document.activeElement !== $('#saHz')) $('#saHz').value = f.toFixed(2);
  $('#centsR').value = Math.max(-50, Math.min(50, c));
  $('#saHzInfo').textContent = c ? `${nn} ${c > 0 ? '+' : '−'}${Math.abs(c).toFixed(1)} cents (plain ${nn} is ${midiF(settings.midi).toFixed(2)} Hz)` : `Exactly ${nn}, tuned to A = 440 Hz`;
  droneLabel();
}
// Retune Sa to any frequency. The tanpura keeps playing: its next plucks use the new Sa.
let rerouteT = null;
const rerender = () => { clearTimeout(rerouteT); rerouteT = setTimeout(() => { if (!Q) { const y = scrollY; route(); scrollTo(0, y); } }, 300); };
function setSaHz(f) {
  if (!isFinite(f)) return syncHz();
  f = Math.max(100, Math.min(240, f));
  const m = 69 + 12 * Math.log2(f / 440), n = Math.max(45, Math.min(57, Math.round(m)));
  settings.midi = n; settings.cents = Math.round((m - n) * 1000) / 10;
  saveSettings(); applySettings(); $('#saSel').value = n; syncHz(); rerender();
}
$('#setBtn').onclick = () => { syncSet(); dlg.classList.add('open'); $('#setClose').focus(); };
$('#setClose').onclick = () => dlg.classList.remove('open');
dlg.onclick = e => { if (e.target === dlg) dlg.classList.remove('open'); };
$('#saSel').onchange = e => { settings.midi = +e.target.value; settings.cents = 0; saveSettings(); applySettings(); syncHz(); if (SND.droneIsOn()) { SND.droneOff(); setTimeout(SND.droneOn, 250); } if (!Q) { const y = scrollY; route(); scrollTo(0, y); } };
$$('.tune [data-hz]').forEach(b => b.onclick = () => setSaHz(Math.round((saFreq() + +b.dataset.hz) * 10) / 10));
$('#saHz').onchange = e => setSaHz(parseFloat(e.target.value));
$('#saHz').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
$('#saHz').onblur = syncHz;
$('#centsR').oninput = e => setSaHz(midiF(settings.midi) * Math.pow(2, +e.target.value / 1200));
$('#saReset').onclick = () => { settings.cents = 0; saveSettings(); applySettings(); syncHz(); rerender(); };
$('#saTest').onclick = () => { stopAll(); curBus = SND.note('S', 1.2); };
$('#volR').oninput = e => { settings.vol = +e.target.value; SND.setVolume(settings.vol); saveSettings(); };
$('#dvolR').oninput = e => { settings.dvol = +e.target.value; SND.setDroneVol(settings.dvol); saveSettings(); };
$$('#droneStr button').forEach(b => b.onclick = () => { settings.dstr = b.dataset.v; SND.setDroneString(b.dataset.v); saveSettings(); syncSet(); });
$$('#scriptSeg button').forEach(b => b.onclick = () => { settings.script = b.dataset.v; saveSettings(); syncSet(); if (!Q) route(); });

addEventListener('keydown', e => {
  if (e.target.closest('input,select,textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'Escape') { $$('.dlg.open').forEach(d => d.classList.remove('open')); return; }
  if (e.key === 't' || e.key === 'T') { toggleDrone(); return; }
  if (!Q || !$('#quiz') || !Q.q) return;
  if (Q.d.type === 'tap') { if (e.key === ' ' || e.key === 'Enter') { if (!$('#tapB') || $('#tapB').disabled) { if (Q.answered && e.key === ' ') { e.preventDefault(); nextQ(); } return; } e.preventDefault(); Q.tap(); } return; }
  if (/^[1-9]$/.test(e.key)) { const c = $$('.choice')[+e.key - 1]; if (c) { e.preventDefault(); c.click(); } }
  else if (e.key === ' ') { e.preventDefault(); if (Q.answered) nextQ(); else if (Q.q.play) Q.q.play(); }
  else if (e.key === 'a' || e.key === 'A') { if (Q.q.play) Q.q.play(); }
});
route();
}
