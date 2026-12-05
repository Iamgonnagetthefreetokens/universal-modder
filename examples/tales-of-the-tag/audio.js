// ============================================================
//  audio.js — everything you hear is synthesized here.
//  Positional (HRTF) ghost songs, TTS ghost voices, hand taps,
//  forest ambience, hunt siren, jumpscare screams.
// ============================================================

export let ctx = null;
let master = null, ambBus = null, sfxBus = null, volume = 1;
let muted = false;
let noiseBuf = null;

export function initAudio(){
  if(ctx){ if(ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if(!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9*volume;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 5;
  master.connect(comp); comp.connect(ctx.destination);
  ambBus = ctx.createGain(); ambBus.gain.value = 1; ambBus.connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate*2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for(let i = 0; i < d.length; i++) d[i] = Math.random()*2-1;
  startWind();
}

export function setMuted(m){
  muted = m;
  if(master) master.gain.setTargetAtTime(m ? 0 : 0.9*volume, ctx.currentTime, 0.05);
  if(m && 'speechSynthesis' in window) speechSynthesis.cancel();
}
export function isMuted(){ return muted; }
export function setVolume(v){ volume = v; if(master && !muted) master.gain.setTargetAtTime(0.9*v, ctx.currentTime, 0.05); }

export function setListener(px, py, pz, fx, fy, fz){
  if(!ctx) return;
  const L = ctx.listener, t = ctx.currentTime;
  if(L.positionX){
    L.positionX.setTargetAtTime(px, t, 0.02); L.positionY.setTargetAtTime(py, t, 0.02); L.positionZ.setTargetAtTime(pz, t, 0.02);
    L.forwardX.setTargetAtTime(fx, t, 0.02); L.forwardY.setTargetAtTime(fy, t, 0.02); L.forwardZ.setTargetAtTime(fz, t, 0.02);
    L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
  } else {
    L.setPosition(px, py, pz); L.setOrientation(fx, fy, fz, 0, 1, 0);
  }
}

// A 3D emitter you can move around.
export function makeEmitter(refDist=4, rolloff=1.1){
  if(!ctx) return null;
  const p = ctx.createPanner();
  p.panningModel = 'HRTF'; p.distanceModel = 'inverse';
  p.refDistance = refDist; p.maxDistance = 200; p.rolloffFactor = rolloff;
  const g = ctx.createGain(); g.gain.value = 1;
  g.connect(p); p.connect(sfxBus);
  return {
    input: g, panner: p,
    setPos(x, y, z){
      const t = ctx.currentTime;
      if(p.positionX){ p.positionX.setTargetAtTime(x, t, 0.03); p.positionY.setTargetAtTime(y, t, 0.03); p.positionZ.setTargetAtTime(z, t, 0.03); }
      else p.setPosition(x, y, z);
    },
    fade(v, tc=0.2){ g.gain.setTargetAtTime(v, ctx.currentTime, tc); },
    dispose(){ try{ g.disconnect(); p.disconnect(); }catch(e){} },
  };
}

function dest(em){ return em ? em.input : sfxBus; }

function makeShaper(amount){
  const s = ctx.createWaveShaper(), n = 1024, curve = new Float32Array(n);
  for(let i = 0; i < n; i++){ const x = i/n*2-1; curve[i] = (1+amount)*x/(1+amount*Math.abs(x)); }
  s.curve = curve; return s;
}

export function tone(freq, dur, { type='sine', vol=0.2, slide=null, em=null, delay=0 }={}){
  if(!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t+dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t+0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
  o.connect(g); g.connect(dest(em));
  o.start(t); o.stop(t+dur+0.05);
}

export function noise(dur, { vol=0.3, freq=1200, q=0.8, type='bandpass', em=null, delay=0, attack=0.005 }={}){
  if(!ctx) return;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  s.playbackRate.value = 0.7 + Math.random()*0.6;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t+attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
  s.connect(f); f.connect(g); g.connect(dest(em));
  s.start(t, Math.random()); s.stop(t+dur+0.05);
}

// ---------- the Gorilla Tag hand tap ----------
export function tap(mat='grass', vol=0.5){
  if(!ctx) return;
  vol = Math.min(1, vol);
  if(mat === 'wood'){
    tone(180+Math.random()*40, 0.09, { type:'triangle', vol:0.35*vol });
    noise(0.07, { vol:0.4*vol, freq:1400, q:2 });
  } else if(mat === 'bark'){
    tone(120+Math.random()*30, 0.1, { type:'triangle', vol:0.3*vol });
    noise(0.08, { vol:0.35*vol, freq:700, q:1.5 });
  } else if(mat === 'stone'){
    tone(300, 0.05, { type:'square', vol:0.08*vol });
    noise(0.06, { vol:0.45*vol, freq:2600, q:2.5 });
  } else { // grass / leaves
    noise(0.12, { vol:0.45*vol, freq:500, q:0.7, type:'lowpass' });
    noise(0.09, { vol:0.18*vol, freq:3200, q:1.2 });
  }
}

// ---------- ambient forest ----------
let windSrc = null, windGain = null, windFilter = null;
function startWind(){
  windSrc = ctx.createBufferSource(); windSrc.buffer = noiseBuf; windSrc.loop = true;
  windFilter = ctx.createBiquadFilter(); windFilter.type = 'lowpass'; windFilter.frequency.value = 380;
  windGain = ctx.createGain(); windGain.gain.value = 0.05;
  windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(ambBus);
  windSrc.start();
}
let birdT = 2, ambMode = 'forest', ringOsc = null, ringGain = null, whistleOsc = null, whistleGain = null;
export function setAmbienceMode(m){ ambMode = m; }
// hush: 0..1 — when a ghost is close the world goes dead silent
export function ambience(dt, dread, px, pz, hush=0){
  if(!ctx) return;
  const t = ctx.currentTime;
  const canyon = ambMode === 'canyon';
  if(windFilter){
    windFilter.frequency.setTargetAtTime((canyon ? 520 : 300) + Math.sin(t*(canyon ? 0.45 : 0.3))*(canyon ? 260 : 120) + dread*400, t, 0.5);
    const base = canyon ? 0.075 + Math.max(0, Math.sin(t*0.21))*0.05 : 0.04;
    windGain.gain.setTargetAtTime((base + dread*0.06)*(1 - hush*0.92), t, 0.35);
  }
  // the canyon whistles through the slot
  if(canyon && !whistleOsc){
    whistleOsc = ctx.createOscillator(); whistleOsc.type = 'sine'; whistleOsc.frequency.value = 610;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 610; bp.Q.value = 18;
    whistleGain = ctx.createGain(); whistleGain.gain.value = 0;
    whistleOsc.connect(bp); bp.connect(whistleGain); whistleGain.connect(ambBus); whistleOsc.start();
  }
  if(whistleOsc){
    whistleOsc.frequency.setTargetAtTime(560 + Math.sin(t*0.13)*90, t, 0.8);
    whistleGain.gain.setTargetAtTime(Math.max(0, Math.sin(t*0.21) - 0.55)*0.05*(1 - hush), t, 0.6);
  }
  // dead-silence ringing (tinnitus) when something is right there
  if(!ringOsc){
    ringOsc = ctx.createOscillator(); ringOsc.type = 'sine'; ringOsc.frequency.value = 7400;
    ringGain = ctx.createGain(); ringGain.gain.value = 0;
    ringOsc.connect(ringGain); ringGain.connect(ambBus); ringOsc.start();
  }
  ringGain.gain.setTargetAtTime(hush > 0.5 ? (hush-0.5)*0.012 : 0, t, 0.8);
  birdT -= dt;
  if(birdT <= 0){
    birdT = 1.2 + Math.random()*3.5;
    if(dread < 0.25 && hush < 0.2){
      if(!canyon) bird(px, pz);
      else if(Math.random() < 0.35) pebbles(px, pz);
      else if(Math.random() < 0.08) hawk(px, pz);
    }
  }
}
function pebbles(px, pz){
  const em = makeEmitter(5, 1);
  const a = Math.random()*Math.PI*2; em.setPos(px+Math.cos(a)*14, 6+Math.random()*10, pz+Math.sin(a)*14);
  for(let i = 0; i < 4 + Math.random()*5; i++) tone(1800+Math.random()*2200, 0.03, { type:'triangle', vol:0.05, em, delay:i*0.07 + Math.random()*0.05 });
  setTimeout(() => em.dispose(), 2000);
}
function hawk(px, pz){
  const em = makeEmitter(10, 0.6); em.setPos(px+20, 30, pz-10);
  tone(2600, 0.9, { vol:0.035, slide:1700, em }); noise(0.9, { vol:0.03, freq:2600, q:6, em });
  setTimeout(() => em.dispose(), 2500);
}
function bird(px, pz){
  const em = makeEmitter(6, 1);
  const a = Math.random()*Math.PI*2, r = 12+Math.random()*25;
  em.setPos(px+Math.cos(a)*r, 12+Math.random()*12, pz+Math.sin(a)*r);
  const base = 2200 + Math.random()*1800, n = 2 + Math.floor(Math.random()*4);
  const kind = Math.random();
  for(let i = 0; i < n; i++){
    if(kind < 0.5) tone(base, 0.08, { vol:0.06, slide:base*1.4, em, delay:i*0.12 });
    else tone(base*1.2, 0.14, { vol:0.05, slide:base*0.8, em, delay:i*0.18 });
  }
  setTimeout(() => em.dispose(), 2500);
}

// ---------- melodies ----------
// [midi note or null for rest, beats]
export const SONGS = {
  daisy: { bpm:118, notes:[
    [79,3],[76,3],[72,3],[67,3],[69,1],[71,1],[72,1],[69,2],[72,1],[67,6],
    [74,3],[79,3],[76,3],[72,3],[69,1],[71,1],[72,1],[74,2],[76,1],[74,6],
    [76,1],[77,1],[76,1],[74,1],[79,2],[76,1],[74,1],[72,4],[74,1],[76,2],[72,1],[69,2],[72,1],[69,1],[67,4],
    [67,1],[72,2],[76,1],[74,2],[67,1],[72,2],[76,1],[74,1],[76,1],[77,1],[79,1],[76,1],[72,1],[74,2],[67,1],[72,5],[null,3],
  ]},
  tiptoe: { bpm:132, notes:[
    [76,1],[76,1],[77,0.5],[76,0.5],[74,1],[72,2],[null,1],
    [79,1],[79,1],[81,0.5],[79,0.5],[77,1],[76,2],[null,1],
    [72,0.5],[74,0.5],[76,1],[79,1],[84,2],[83,0.5],[81,0.5],[79,2],
    [77,1],[76,1],[74,1],[72,3],[null,2],
  ]},
  // original creepy "chase" nursery tune (the ghosts' rabbit song in this game)
  rabbit: { bpm:150, notes:[
    [69,1],[72,0.5],[71,0.5],[69,1],[64,1],[65,0.5],[64,0.5],[62,1],[64,2],
    [69,1],[72,0.5],[74,0.5],[76,1],[72,1],[71,0.5],[69,0.5],[68,1],[69,2],
    [76,0.5],[74,0.5],[72,0.5],[71,0.5],[72,1],[69,1],[65,1],[64,1],[60,2],
    [62,0.5],[64,0.5],[65,1],[64,1],[59,1],[68,1],[69,2],[null,2],
  ]},
};

const mtof = m => 440*Math.pow(2, (m-69)/12);

// "IBM 7094" singing voice: saw through vowel formants + vibrato.
// Returns a player you tick() each frame; stop() to end.
export function makeSong(name, em, { pitch=1, vol=0.35, timbre='voice', warble=0.3, loop=true }={}){
  if(!ctx || !em) return null;
  const song = SONGS[name];
  const beat = 60/song.bpm/(pitch < 0.8 ? 0.85 : 1);
  const osc = ctx.createOscillator();
  osc.type = timbre === 'box' ? 'square' : 'sawtooth';
  const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
  lfo.frequency.value = 5.2; lfoG.gain.value = timbre === 'box' ? 0 : 7;
  lfo.connect(lfoG); lfoG.connect(osc.frequency);
  const env = ctx.createGain(); env.gain.value = 0;
  const out = ctx.createGain(); out.gain.value = vol;
  osc.connect(env);
  if(timbre === 'box'){
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    env.connect(lp); lp.connect(out);
  } else {
    // vowel "ahh/ooh" formants
    for(const [f, q, g] of [[750, 7, 1.0], [1150, 9, 0.7], [2500, 12, 0.35]]){
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f*(pitch < 0.8 ? 0.85 : 1); bp.Q.value = q;
      const gg = ctx.createGain(); gg.gain.value = g*2.2;
      env.connect(bp); bp.connect(gg); gg.connect(out);
    }
  }
  const crunch = makeShaper(warble > 0.5 ? 25 : 6);
  out.connect(crunch); crunch.connect(em.input);
  osc.start(); lfo.start();
  let idx = 0, next = ctx.currentTime + 0.1, alive = true;
  const p = {
    name,
    tick(){
      if(!alive) return;
      while(next < ctx.currentTime + 0.4){
        if(idx >= song.notes.length){ if(!loop){ p.stop(); return; } idx = 0; }
        const [m, b] = song.notes[idx++];
        const dur = b*beat;
        if(m !== null && Math.random() > warble*0.08){
          const drift = (Math.random()-0.5)*warble*60; // cents of "broken tape" drift
          const f = mtof(m)*pitch*Math.pow(2, drift/1200);
          osc.frequency.setTargetAtTime(f, next, 0.015);
          env.gain.setTargetAtTime(1, next, 0.02);
          env.gain.setTargetAtTime(0.55, next+0.08, 0.1);
          env.gain.setTargetAtTime(0, next+dur*0.88, 0.03);
        }
        next += dur;
      }
    },
    stop(){
      if(!alive) return; alive = false;
      const t = ctx.currentTime;
      env.gain.cancelScheduledValues(t); env.gain.setTargetAtTime(0, t, 0.08);
      osc.stop(t+0.4); lfo.stop(t+0.4);
      setTimeout(() => { try{ out.disconnect(); crunch.disconnect(); }catch(e){} }, 600);
    },
    get alive(){ return alive; },
  };
  return p;
}

// ---------- voices ----------
let voices = [];
function loadVoices(){ if('speechSynthesis' in window) voices = speechSynthesis.getVoices(); }
if(typeof window !== 'undefined' && 'speechSynthesis' in window){
  loadVoices(); speechSynthesis.onvoiceschanged = loadVoices;
}
// Browser text-to-speech for the ghosts' lines. Returns false if unavailable.
export function speak(text, { pitch=0.2, rate=0.75, volume=1 }={}){
  if(muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try{
    const u = new SpeechSynthesisUtterance(text);
    u.pitch = pitch; u.rate = rate; u.volume = Math.max(0, Math.min(1, volume));
    const v = voices.find(v => /en[-_]US/i.test(v.lang) && /male|david|daniel|fred|alex/i.test(v.name))
           || voices.find(v => /^en/i.test(v.lang));
    if(v) u.voice = v;
    speechSynthesis.speak(u);
    return true;
  }catch(e){ return false; }
}
export function stopSpeech(){ if(typeof window !== 'undefined' && 'speechSynthesis' in window) speechSynthesis.cancel(); }

// Positional robotic syllables (always plays, so ghosts have a 3D location even without TTS)
export function robotSyllables(count, em, { base=95, vol=0.4, gap=0.42, rasp=true }={}){
  if(!ctx) return;
  for(let i = 0; i < count; i++){
    const d = i*gap;
    tone(base*(0.9+Math.random()*0.3), 0.26, { type:'sawtooth', vol:vol*0.5, slide:base*0.7, em, delay:d });
    if(rasp) noise(0.28, { vol:vol*0.6, freq:900+Math.random()*900, q:3, em, delay:d });
  }
}

export function staticBurst(dur=0.6, vol=0.35, em=null){
  noise(dur, { vol, freq:2500, q:0.4, em, attack:0.01 });
  noise(dur*0.8, { vol:vol*0.5, freq:300, q:0.6, em });
}

export function glitch(em=null){
  for(let i = 0; i < 5; i++){
    tone(200+Math.random()*1800, 0.04, { type:'square', vol:0.12, em, delay:i*0.045 });
  }
  noise(0.2, { vol:0.25, freq:4000, q:1, em });
}

// ---------- events ----------
// ---------- Emergency Alert System (the Warning Bot) ----------
// SAME header: three bursts of AFSK data, then the 853 + 960 Hz attention tone.
export function eas(em=null, attentionSecs=3){
  if(!ctx) return 0;
  const t0 = ctx.currentTime + 0.05, baud = 520.83, bit = 1/baud;
  const out = ctx.createGain(); out.gain.value = 0.16; out.connect(dest(em));
  for(let burst = 0; burst < 3; burst++){
    const o = ctx.createOscillator(); o.type = 'square';
    const bs = t0 + burst*1.25, bits = 360;
    for(let i = 0; i < bits; i++) o.frequency.setValueAtTime(Math.random() < 0.5 ? 2083.3 : 1562.5, bs + i*bit);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.setValueAtTime(1, bs); g.gain.setValueAtTime(0, bs + bits*bit);
    o.connect(g); g.connect(out); o.start(bs); o.stop(bs + bits*bit + 0.02);
  }
  const at = t0 + 3.9;
  for(const f of [853, 960]){
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(1.6, at+0.02);
    g.gain.setValueAtTime(1.6, at+attentionSecs); g.gain.linearRampToValueAtTime(0, at+attentionSecs+0.05);
    o.connect(g); g.connect(out); o.start(at); o.stop(at+attentionSecs+0.1);
  }
  setTimeout(() => { try{ out.disconnect(); }catch(e){} }, (4 + attentionSecs + 1)*1000);
  return 3.9 + attentionSecs;
}

// ear-piercing, escalating Banshee scream
export function shriek(em=null, intensity=1){
  if(!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(), o2 = ctx.createOscillator(), trem = ctx.createOscillator(), tg = ctx.createGain(), g = ctx.createGain();
  o.type = 'sine'; o2.type = 'sawtooth';
  o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(2600 + intensity*600, t+1.4);
  o2.frequency.setValueAtTime(905, t); o2.frequency.exponentialRampToValueAtTime(2620 + intensity*600, t+1.4);
  trem.frequency.value = 11; tg.gain.value = 0.35;
  trem.connect(tg); tg.connect(g.gain);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12 + intensity*0.18, t+0.5);
  g.gain.exponentialRampToValueAtTime(0.0001, t+1.6);
  const sh = makeShaper(15);
  o.connect(g); o2.connect(g); g.connect(sh); sh.connect(dest(em));
  for(const x of [o, o2, trem]){ x.start(t); x.stop(t+1.7); }
}

// stone grinding (Statue)
export function grind(em=null){
  noise(0.5, { vol:0.5, freq:180, q:0.9, type:'lowpass', em, attack:0.04 });
  tone(42, 0.5, { type:'sawtooth', vol:0.18, slide:36, em });
}

// spirit box sweep static
export function spiritSweep(dur=1.6){
  if(!ctx) return;
  for(let i = 0; i < 10; i++){
    noise(0.12, { vol:0.18, freq:600 + Math.random()*2400, q:4, delay:i*dur/10 });
    if(Math.random() < 0.3) tone(300 + Math.random()*900, 0.06, { type:'square', vol:0.03, delay:i*dur/10 });
  }
}

// a frozen game's audio: one tiny buffer stuck on repeat
export function stuckBuzz(dur=1){
  if(!ctx) return;
  const t = ctx.currentTime, len = Math.floor(ctx.sampleRate*0.045);
  const b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
  const f = 140 + Math.random()*120;
  for(let i = 0; i < len; i++) d[i] = (Math.sin(i/ctx.sampleRate*f*Math.PI*2) > 0 ? 0.5 : -0.5)*0.6 + (Math.random()-0.5)*0.3;
  const src = ctx.createBufferSource(); src.buffer = b; src.loop = true;
  const g = ctx.createGain(); g.gain.value = 0.12;
  src.connect(g); g.connect(master); src.start(t); src.stop(t+dur);
}

export const sfx = {
  lobbyJoin(em=null){ tone(660, 0.08, { type:'triangle', vol:0.18, em }); tone(990, 0.14, { type:'triangle', vol:0.16, em, delay:0.08 }); },
  lobbyLeave(em=null){ tone(880, 0.08, { type:'triangle', vol:0.16, em }); tone(520, 0.18, { type:'triangle', vol:0.15, em, delay:0.08 }); },
  ghostTap(em, mat='grass'){ if(mat === 'wood') tone(160, 0.08, { type:'triangle', vol:0.35, em }); noise(0.08, { vol:0.45, freq: mat === 'stone' ? 2200 : 520, q:1, type: mat === 'stone' ? 'bandpass' : 'lowpass', em }); },
  pickup(){ tone(660, 0.12, { type:'triangle', vol:0.25 }); tone(990, 0.2, { type:'triangle', vol:0.22, delay:0.1 }); tone(1320, 0.35, { type:'sine', vol:0.18, delay:0.2 }); },
  banana(){ noise(0.12, { vol:0.3, freq:1800, q:1 }); noise(0.1, { vol:0.25, freq:1500, q:1, delay:0.15 }); tone(520, 0.2, { type:'triangle', vol:0.12, slide:780, delay:0.3 }); },
  whoosh(v=1){ noise(0.35, { vol:0.25*v, freq:900, q:0.6, attack:0.05 }); },
  click(){ tone(1200, 0.03, { type:'square', vol:0.08 }); },
  beepUI(){ tone(880, 0.06, { type:'square', vol:0.06 }); },
  heartbeat(intensity){
    if(!ctx) return;
    tone(55, 0.12, { type:'sine', vol:0.35*intensity });
    tone(48, 0.14, { type:'sine', vol:0.28*intensity, delay:0.18 });
  },
  sirenWarn(em=null){
    if(!ctx) return;
    // distorted forest siren wail
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sawtooth'; o2.type = 'square';
    o.frequency.setValueAtTime(300, t); o2.frequency.setValueAtTime(303, t);
    for(let i = 0; i < 3; i++){
      o.frequency.linearRampToValueAtTime(820, t+i*1.2+0.6); o.frequency.linearRampToValueAtTime(300, t+i*1.2+1.2);
      o2.frequency.linearRampToValueAtTime(826, t+i*1.2+0.6); o2.frequency.linearRampToValueAtTime(303, t+i*1.2+1.2);
    }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t+0.2);
    g.gain.setValueAtTime(0.18, t+3.3); g.gain.exponentialRampToValueAtTime(0.0001, t+3.7);
    const sh = makeShaper(40);
    o.connect(g); o2.connect(g); g.connect(sh); sh.connect(dest(em));
    o.start(t); o2.start(t); o.stop(t+3.8); o2.stop(t+3.8);
    staticBurst(1.2, 0.2, em);
  },
  scream(){
    if(!ctx) return;
    for(let i = 0; i < 4; i++) tone(300+i*137, 0.9, { type:'sawtooth', vol:0.22, slide:120+i*40 });
    noise(1.0, { vol:0.7, freq:1800, q:0.5 });
    noise(0.6, { vol:0.5, freq:300, q:0.5 });
  },
  sting(){ tone(110, 1.2, { type:'sawtooth', vol:0.3, slide:55 }); noise(0.5, { vol:0.4, freq:3000, q:0.6 }); },
  bones(em){ for(let i = 0; i < 6; i++) tone(700+Math.random()*900, 0.04, { type:'triangle', vol:0.18, em, delay:i*0.07 }); },
  mirror(){ for(let i = 0; i < 6; i++) tone(440*Math.pow(1.26, i), 0.6, { type:'sine', vol:0.12, delay:i*0.08 }); },
  drone(em, dur=4){ tone(46, dur, { type:'sawtooth', vol:0.18, slide:40, em }); tone(69, dur, { type:'sine', vol:0.12, em }); },
};
