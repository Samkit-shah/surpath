# SurPath

A free, open, no-login web app for learning the basics of Hindustani (North Indian) classical music by ear.

- **Learn**: swar (12 swaras, Sa as home, komal/tivra, mandra/madhya/taar saptak, Bhatkhande notation), the 10 thaats, 6 introductory ragas (aroha, avaroha, key phrase, vadi/samvadi, time), 6 taals (Teentaal, Keherwa, Dadra, Rupak, Jhaptaal, Ektaal) with a live taal chakra, theka, clap-and-wave mode and tempo control, and tabla bols.
- **Practise**: 9 ear-training drills with adaptive levels (9 of the last 10 right unlocks the next level), compare-after-answer, keyboard shortcuts and per-item results: name the swar, which saptak, shuddha or komal, name the thaat, recognise the raga, name the taal, tap the sam, name the tabla bol, taal facts.
- **Audio**: everything is synthesized with the Web Audio API: tanpura drone (Pa/Ma/Ni + Sa), harmonium-like swar voice in just intonation from your chosen Sa, and tabla strokes (dayan tuned to Sa, bayan with pitch bend).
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
