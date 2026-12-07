/* SurPath: music data. Sources: Bhatkhande's thaat system (Hindustani Sangeet Paddhati),
   NIOS Hindustani Music course (242), standard tabla thekas as taught in most gurukuls/schools. */
'use strict';

// 12 swaras of one saptak. Tokens: S r R g G M m P d D n N (lowercase = komal, m = tivra Ma)
const SWARS = [
  {t:'S', i:0, lat:'Sa',  dev:'सा', kind:'achal',   full:'Shadja (Sa)'},
  {t:'r', i:1, lat:'Re',  dev:'रे', kind:'komal',   full:'komal Rishabh (Re)'},
  {t:'R', i:2, lat:'Re',  dev:'रे', kind:'shuddha', full:'shuddha Rishabh (Re)'},
  {t:'g', i:3, lat:'Ga',  dev:'ग',  kind:'komal',   full:'komal Gandhar (Ga)'},
  {t:'G', i:4, lat:'Ga',  dev:'ग',  kind:'shuddha', full:'shuddha Gandhar (Ga)'},
  {t:'M', i:5, lat:'Ma',  dev:'म',  kind:'shuddha', full:'shuddha Madhyam (Ma)'},
  {t:'m', i:6, lat:'Ma',  dev:'म',  kind:'tivra',   full:'tivra Madhyam (Ma)'},
  {t:'P', i:7, lat:'Pa',  dev:'प',  kind:'achal',   full:'Pancham (Pa)'},
  {t:'d', i:8, lat:'Dha', dev:'ध',  kind:'komal',   full:'komal Dhaivat (Dha)'},
  {t:'D', i:9, lat:'Dha', dev:'ध',  kind:'shuddha', full:'shuddha Dhaivat (Dha)'},
  {t:'n', i:10,lat:'Ni',  dev:'नि', kind:'komal',   full:'komal Nishad (Ni)'},
  {t:'N', i:11,lat:'Ni',  dev:'नि', kind:'shuddha', full:'shuddha Nishad (Ni)'}
];
const SW = Object.fromEntries(SWARS.map(s => [s.t, s]));
// Just-intonation ratios from Sa: closer to how Hindustani musicians tune to the tanpura than equal temperament.
const RATIOS = [1, 16/15, 9/8, 6/5, 5/4, 4/3, 45/32, 3/2, 8/5, 5/3, 9/5, 15/8];

// Bhatkhande's 10 thaats (parent scales)
const THAATS = [
  {id:'bilawal', name:'Bilawal', notes:'S R G M P D N', raga:'Alhaiya Bilawal', west:'Major scale (Ionian)', hint:'All seven notes shuddha.'},
  {id:'kalyan',  name:'Kalyan',  notes:'S R G m P D N', raga:'Yaman',           west:'Lydian mode',          hint:'Only Ma is tivra.'},
  {id:'khamaj',  name:'Khamaj',  notes:'S R G M P D n', raga:'Khamaj',          west:'Mixolydian mode',      hint:'Only Ni is komal.'},
  {id:'kafi',    name:'Kafi',    notes:'S R g M P D n', raga:'Kafi',            west:'Dorian mode',          hint:'Ga and Ni komal.'},
  {id:'asavari', name:'Asavari', notes:'S R g M P d n', raga:'Asavari, Jaunpuri', west:'Natural minor (Aeolian)', hint:'Ga, Dha and Ni komal.'},
  {id:'bhairavi',name:'Bhairavi',notes:'S r g M P d n', raga:'Bhairavi',        west:'Phrygian mode',        hint:'Re, Ga, Dha and Ni komal.'},
  {id:'bhairav', name:'Bhairav', notes:'S r G M P d N', raga:'Bhairav',         west:'No common Western name (double harmonic)', hint:'Re and Dha komal.'},
  {id:'poorvi',  name:'Poorvi',  notes:'S r G m P d N', raga:'Puriya Dhanashree', west:'No common Western name', hint:'Re, Dha komal; Ma tivra.'},
  {id:'marwa',   name:'Marwa',   notes:'S r G m P D N', raga:'Marwa',           west:'No common Western name', hint:'Re komal; Ma tivra.'},
  {id:'todi',    name:'Todi',    notes:'S r g m P d N', raga:'Miyan ki Todi',   west:'No common Western name', hint:'Re, Ga, Dha komal; Ma tivra.'}
];

// Introductory ragas. "," in a phrase is a short pause.
const RAGAS = [
  {id:'bhupali', name:'Bhupali', thaat:'Kalyan', jati:'Audav–audav (5 notes up, 5 down)', omit:'Ma and Ni are not used',
   aroha:"S R G P D S'", avaroha:"S' D P G R S", phrase:"G R , S .D , S R G , P G , D P G , R S",
   vadi:'Ga', samvadi:'Dha', time:'Evening, first part of the night',
   mood:'Calm, devotional and open. A pentatonic raga: the ideal first raga.'},
  {id:'yaman', name:'Yaman', thaat:'Kalyan', jati:'Sampurna (all 7 notes)', omit:'Uses tivra Ma; Sa and Pa are often skipped going up',
   aroha:".N R G m P D N S'", avaroha:"S' N D P m G R S", phrase:".N R G R S , P m G R S",
   vadi:'Ga', samvadi:'Ni', time:'Evening, just after sunset',
   mood:'Serene and romantic. Traditionally the first full raga taught to students.'},
  {id:'bhairav', name:'Bhairav', thaat:'Bhairav', jati:'Sampurna', omit:'komal Re and komal Dha, sung with a slow oscillation (andolan)',
   aroha:"S r G M P d N S'", avaroha:"S' N d P M G r S", phrase:"S G M d , d P , G M r , r S",
   vadi:'komal Dha', samvadi:'komal Re', time:'Dawn',
   mood:'Grave, meditative, the sound of early morning.'},
  {id:'kafi', name:'Kafi', thaat:'Kafi', jati:'Sampurna', omit:'komal Ga and komal Ni',
   aroha:"S R g M P D n S'", avaroha:"S' n D P M g R S", phrase:"S R g M P , M g R , S R .n S",
   vadi:'Pa', samvadi:'Sa', time:'Night (sung freely, also in Holi songs)',
   mood:'Light, folk-like and playful.'},
  {id:'khamaj', name:'Khamaj', thaat:'Khamaj', jati:'Shadav–sampurna (Re skipped going up)', omit:'shuddha Ni going up, komal Ni coming down',
   aroha:"S G M P D N S'", avaroha:"S' n D P M G R S", phrase:"n D M P D , M G , R S",
   vadi:'Ga', samvadi:'Ni', time:'Night, second part',
   mood:'Romantic and graceful; common in thumri.'},
  {id:'bhairavi', name:'Bhairavi', thaat:'Bhairavi', jati:'Sampurna', omit:'komal Re, Ga, Dha and Ni',
   aroha:"S r g M P d n S'", avaroha:"S' n d P M g r S", phrase:"M g , S r g , M P d P , M g r S",
   vadi:'Ma', samvadi:'Sa', time:'Morning; also sung to close a concert',
   mood:'Tender, devotional, full of pathos.'}
];

// Taals. Bols separated by spaces, vibhags by "|". marks: X = sam, 0 = khali, numbers = tali.
const TAALS = [
  {id:'teentaal', name:'Teentaal', alt:'Tintal, Trital', matras:16, div:[4,4,4,4], marks:['X','2','0','3'], bpm:120,
   theka:'Dha Dhin Dhin Dha | Dha Dhin Dhin Dha | Dha Tin Tin Ta | Ta Dhin Dhin Dha',
   note:'The most common taal in Hindustani music. Notice how the third vibhag (khali) drops the bass (Tin Tin Ta) and the bass returns to lead you back to sam. Many teachers write the khali vibhag as "Na Tin Tin Ta".'},
  {id:'keherwa', name:'Keherwa', alt:'Kaharva', matras:8, div:[4,4], marks:['X','0'], bpm:140,
   theka:'Dha Ge Na Ti | Na Ka Dhi Na',
   note:'An 8-beat taal heard in bhajans, folk, ghazals and film music. Its bounce comes from the bass "Ge" and the closed "Ka" on the khali side.'},
  {id:'dadra', name:'Dadra', alt:'', matras:6, div:[3,3], marks:['X','0'], bpm:140,
   theka:'Dha Dhi Na | Dha Ti Na',
   note:'A lilting 6-beat taal (felt as two groups of three), used in dadra, bhajan, ghazal and light classical songs.'},
  {id:'rupak', name:'Rupak', alt:'Roopak', matras:7, div:[3,2,2], marks:['0','1','2'], samKhali:true, bpm:120,
   theka:'Tin Tin Na | Dhi Na | Dhi Na',
   note:'Unusual: sam falls on a khali (open, no-bass) beat, so the cycle starts with a wave instead of a clap. The 3+2+2 grouping gives it a gentle limp.'},
  {id:'jhaptaal', name:'Jhaptaal', alt:'Jhaptal', matras:10, div:[2,3,2,3], marks:['X','2','0','3'], bpm:110,
   theka:'Dhi Na | Dhi Dhi Na | Ti Na | Dhi Dhi Na',
   note:'A 10-beat taal with uneven 2+3+2+3 vibhags, common in khayal and instrumental music. Count it as "1 2, 1 2 3".'},
  {id:'ektaal', name:'Ektaal', alt:'Ektal', matras:12, div:[2,2,2,2,2,2], marks:['X','0','2','0','3','4'], bpm:90,
   theka:'Dhin Dhin | DhaGe TiRaKiTa | Tu Na | Kat Ta | DhaGe TiRaKiTa | Dhi Na',
   note:'A 12-beat taal with six vibhags of two and two khalis. Used for slow (vilambit) khayal, where one cycle can last almost a minute, and for fast drut compositions.'}
];

// Tabla bols for the bol guide
const BOLS = [
  {b:'Na', drum:'Dayan (right, tuned drum)', how:'Index finger strikes the rim (kinar) while the ring finger rests lightly on the drum. A bright, ringing "ting".'},
  {b:'Ta', drum:'Dayan', how:'Very close to Na; in most thekas Ta and Na are played the same way.'},
  {b:'Tin', drum:'Dayan', how:'Index finger strikes the open area between rim and black spot (sur). A softer, rounder ring than Na.'},
  {b:'Tu', drum:'Dayan', how:'Index finger hits the edge of the black spot (syahi) and bounces off, letting the drum boom at its tuned pitch.'},
  {b:'Ti', drum:'Dayan', how:'Middle fingers strike the centre of the black spot and stay down: a short, dry, closed sound. Starts TiRaKiTa.'},
  {b:'Ge', drum:'Bayan (left, bass drum)', how:'Middle/index finger strikes the bayan while the wrist rests on the head. A deep, resonant boom. Slide the wrist to bend its pitch.'},
  {b:'Ka', drum:'Bayan', how:'Flat palm slaps the bayan and stays down: a short, muted knock. Also written Ke or Kat.'},
  {b:'Dha', drum:'Both', how:'Na (right) + Ge (left) played together. The strongest, most common bol; sam is usually Dha.'},
  {b:'Dhin', drum:'Both', how:'Tin (right) + Ge (left) together. Dhi is the same stroke in most thekas.'},
  {b:'TiRaKiTa', drum:'Both', how:'A fast four-stroke phrase fitted into one matra: Ti (right), Ra (right), Ki (left, Ka), Ta (right).'},
  {b:'DhaGe', drum:'Both', how:'Dha followed by Ge, two strokes in one matra.'}
];

const GLOSSARY_SWAR = [
  ['Swar', 'A musical note. There are 7 basic swaras: Sa Re Ga Ma Pa Dha Ni (short for Shadja, Rishabh, Gandhar, Madhyam, Pancham, Dhaivat, Nishad).'],
  ['Sa', 'The tonic, your home note. Everything is heard against Sa, which is why the tanpura keeps sounding it.'],
  ['Achal swar', 'Sa and Pa are fixed (achal): they never change.'],
  ['Shuddha', 'The natural form of a note. All seven have one.'],
  ['Komal', 'Flat. Re, Ga, Dha and Ni can be komal. Written with a line under the note.'],
  ['Tivra', 'Sharp. Only Ma can be tivra. Written with a short vertical line above the note.'],
  ['Saptak', 'A register of seven notes (an octave). Mandra is the lower one (dot below), madhya the middle, taar the upper (dot above).'],
  ['Aroha / avaroha', 'The ascending and descending order of notes in a raga or thaat.'],
  ['Shruti', 'The tradition recognises 22 finer pitch positions. This app uses just intonation, tuned to Sa, as an approximation.']
];
const GLOSSARY_TAAL = [
  ['Taal', 'A rhythmic cycle that repeats, like a clock face.'],
  ['Matra', 'One beat of the cycle. Teentaal has 16 matras.'],
  ['Vibhag', 'A section of the cycle. Teentaal is 4+4+4+4; Jhaptaal is 2+3+2+3.'],
  ['Sam', 'Matra 1, marked X. The most important beat: phrases and tihais resolve here, and musicians often nod together on it.'],
  ['Tali', 'A clapped vibhag, numbered 2, 3, 4… (sam is the first tali).'],
  ['Khali', 'An "empty" vibhag, marked 0. You wave your hand instead of clapping, and the tabla usually drops its bass.'],
  ['Avartan', 'One full cycle, from sam back to sam.'],
  ['Theka', 'The basic pattern of bols that defines a taal and keeps time behind the music.'],
  ['Bol', 'A spoken syllable that names a tabla stroke (Dha, Dhin, Na, Tin…).'],
  ['Laya', 'Tempo. Vilambit is slow, madhya medium, drut fast.']
];

// Ratio labels for the 12 swaras (just intonation, 5-limit)
const RATIO_TXT = ['1/1', '16/15', '9/8', '6/5', '5/4', '4/3', '45/32', '3/2', '8/5', '5/3', '9/5', '15/8'];

// The 22 shrutis as most modern Hindustani texts tabulate them (5-limit / Pythagorean ratios).
// Older treatises (Bharata, Sarangadeva) count shrutis as intervals and place the swaras differently,
// and performers do not literally use 22 fixed pitches; this table is a reference, not a rule.
const SHRUTIS = [
  ['1/1', 'Sa', 'S'], ['256/243', 'ati-komal Re', 'r'], ['16/15', 'komal Re', 'r'], ['10/9', 'shuddha Re (low)', 'R'], ['9/8', 'shuddha Re', 'R'],
  ['32/27', 'ati-komal Ga', 'g'], ['6/5', 'komal Ga', 'g'], ['5/4', 'shuddha Ga', 'G'], ['81/64', 'tivra Ga (high)', 'G'],
  ['4/3', 'shuddha Ma', 'M'], ['27/20', 'ekashruti Ma (high)', 'M'], ['45/32', 'tivra Ma', 'm'], ['729/512', 'tivratar Ma', 'm'],
  ['3/2', 'Pa', 'P'], ['128/81', 'ati-komal Dha', 'd'], ['8/5', 'komal Dha', 'd'], ['5/3', 'shuddha Dha', 'D'], ['27/16', 'tivra Dha (high)', 'D'],
  ['16/9', 'ati-komal Ni', 'n'], ['9/5', 'komal Ni', 'n'], ['15/8', 'shuddha Ni', 'N'], ['243/128', 'tivra Ni (high)', 'N']
];
