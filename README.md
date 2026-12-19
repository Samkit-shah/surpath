# SurPath

A free, open, no-login web app for learning the basics of Hindustani (North Indian) classical music by ear.

- **Learn**: swar (12 swaras, Sa as home, komal/tivra, mandra/madhya/taar saptak, Bhatkhande notation), the 10 thaats, 6 introductory ragas (aroha, avaroha, key phrase, vadi/samvadi, time), 6 taals (Teentaal, Keherwa, Dadra, Rupak, Jhaptaal, Ektaal) with a live taal chakra, theka, clap-and-wave mode and tempo control, and tabla bols.
- **Practise**: 9 ear-training drills with adaptive levels (9 of the last 10 right unlocks the next level), compare-after-answer, keyboard shortcuts and per-item results: name the swar, which saptak, shuddha or komal, name the thaat, recognise the raga, name the taal, tap the sam, name the tabla bol, taal facts.
- **Audio**: everything is synthesized live with the Web Audio API: tanpura with a sweeping jawari formant, string beating and stereo spread; a three-reed harmonium voice with bellows breath and tremor; modal tabla synthesis (harmonic dayan tuned to Sa, pitch-bending bayan) with humanized timing; generated room reverb, compressor and limiter.
- **Frequencies**: live Hz, ratio, cents and nearest Western note for every key; a full table of the 12 swaras in three saptaks (just intonation vs equal temperament, with A/B playback); and the 22 shrutis, each playable.
- **Privacy**: settings and progress live in `localStorage` only. No accounts, no analytics, no network calls besides Google Fonts.

## Run

It is a static site with no build step:

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```

Any static host works (GitHub Pages, Netlify, Cloudflare Pages).

## Files

- `index.html`: shell, header, settings dialog
- `css/app.css`: styles (light and dark)
- `js/data.js`: swaras, thaats, ragas, taals, bols, glossary
- `js/audio.js`: Web Audio engine (drone, notes, tabla, taal scheduler)
- `js/app.js`: views, drills, progress, router

## Sources and conventions

Thaats follow V. N. Bhatkhande's system. Thekas follow the forms most commonly taught (cross-checked against the NIOS Hindustani Music course and published theka references). Where traditions differ, the app notes it: Teentaal's khali vibhag is also written "Na Tin Tin Ta"; Rupak's sam falls on khali; vadi/samvadi follow Bhatkhande.

## Synth or Real sound

The switch at the top (also in Settings) picks how the tanpura and tabla sound:

- **Synth** (default): generated live by your device with the Web Audio API. Tiny, works offline.
- **Real**: recordings of a real tanpura and tabla, streamed once (about 3.7 MB) from Freesound's CDN and re-pitched to your Sa. If they can't load (offline), the app falls back to Synth. There is no recording tuned to Ni, so a Ni tanpura stays synth.

Recordings used (thanks to the authors):

- Tanpura, Pa tuning: ["Tanpura 10" by sankalp](https://freesound.org/people/sankalp/sounds/153262/), CC0
- Tanpura, Ma tuning: ["Acoustic Tanpura 7" by sankalp](https://freesound.org/people/sankalp/sounds/153267/), CC BY 4.0
- Tabla bols Dha, Dhin, Ge, Ke, Na, Ta, Te, Tin, Tu: [the "Tabla" pack by msarkar](https://freesound.org/people/msarkar/packs/3571/), Sampling+
