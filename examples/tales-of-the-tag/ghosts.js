// ============================================================
//  ghosts.js — Phasmophobia-style investigation director.
//
//  Each round ONE ghost type haunts the forest. It has a favorite
//  room, three evidences, and its own folklore "tells". It wanders,
//  touches things (EMF / handprints), manifests as a shadow figure,
//  glitches the leaderboard, broadcasts through the siren, answers
//  the spirit box — and learns who you are. Low sanity → hunts.
//  Awareness 100% → the final hunt.
// ============================================================
import * as THREE from 'three';
import * as PH from './physics.js';
import * as A from './audio.js';
import { makeMonke } from './monke.js';
import { GHOST_TYPES, GHOST_IDS } from './ghostdata.js';

const rand = (a, b) => a + Math.random()*(b-a);
const pick = arr => arr[Math.floor(Math.random()*arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TAU = Math.PI*2;
const _v = new THREE.Vector3();

export function createDirector(C){
  const L = C.landmarks;
  const D = {
    typeId:null, type:null, room:null, g:null,
    emfSpots:[], awareness:0, final:false,
    hunting:false, warning:0, huntCooldown:45, huntCheckT:1,
    interactT:6, manifestT:30, leaderT:40, sirenT:50, eventT:50,
    leaderGlitch:0, sirenActive:false, sirenBroadcast:0, sirenSong:null, sirenEm:null,
    dreadTarget:0, nearest:99, heartT:0, milestones:new Set(),
    lucy:null, lucyAnchor:null, lucyIdle:0,
  };

  // ---------- Lucy (the one "real" ghost) ----------
  {
    const m = makeMonke({ color:0xe8e2cf, name:'LUCY', skeleton:true, face:'skull' });
    m.group.visible = false; C.scene.add(m.group);
    D.lucy = { id:'lucy', monke:m, x:0, y:0.95, z:0, yaw:0, state:'off', em:null, data:{}, def:{ name:'LUCY', ui:'#f3ead2' } };
  }

  const P = () => C.player;
  const dist3 = (g) => { const p = P(); return Math.hypot(g.x-p.x, g.y-p.y, g.z-p.z); };
  const has = (ev) => D.type.evidence.includes(ev);
  const diff = () => C.difficulty();

  function place(g){
    g.monke.group.position.set(g.x, g.y, g.z);
    g.monke.group.rotation.y = g.yaw;
    if(g.em) g.em.setPos(g.x, g.y, g.z);
  }
  function facePlayer(g, k=1){
    const p = P();
    const target = Math.atan2(p.x-g.x, p.z-g.z);
    let d = target - g.yaw; while(d > Math.PI) d -= TAU; while(d < -Math.PI) d += TAU;
    g.yaw += d*Math.min(1, k);
  }
  function ensureEm(g, ref=4){ if(!g.em) g.em = A.makeEmitter(ref, 1.0); return g.em; }
  function stopSong(g){ if(g.song){ g.song.stop(); g.song = null; } }
  function moveToward(g, tx, ty, tz, speed, dt){
    const dx = tx-g.x, dy = ty-g.y, dz = tz-g.z, d = Math.hypot(dx, dy, dz);
    if(d < 1e-3) return 0;
    const s = Math.min(d, speed*dt);
    g.x += dx/d*s; g.y += dy/d*s; g.z += dz/d*s;
    g.y = Math.max(0.95, g.y);
    return d;
  }
  // a spot around the player, behind the camera
  function spotBehind(dist, spread=1.2){
    const p = P(), b = C.camYaw() + rand(-spread, spread);
    return { x:p.x + Math.sin(b)*dist, z:p.z + Math.cos(b)*dist };
  }
  function roomPoint(){
    const a = rand(0, TAU), r = Math.sqrt(Math.random())*D.room.r*0.7;
    return { x:D.room.x + Math.cos(a)*r, y:D.room.y + 0.45, z:D.room.z + Math.sin(a)*r };
  }
  function inStump(x, z){ return Math.hypot(x-L.stump.x, z-L.stump.z) < L.stump.rOut + 0.8; }
  function show(g, on){ g.monke.group.visible = on; }

  // ============================================================
  //  reset / new contract
  // ============================================================
  D.reset = (typeId=null) => {
    if(D.g){ stopSong(D.g); C.scene.remove(D.g.monke.group); if(D.g.em) D.g.em.dispose(); }
    if(D.sirenSong){ D.sirenSong.stop(); D.sirenSong = null; }
    lucyOff();
    D.typeId = typeId || pick(GHOST_IDS);
    D.type = GHOST_TYPES[D.typeId];
    // favorite room (with folklore preferences)
    const prefs = { banshee:'treehouse', pbbv:'bridge', daisy:'gazebo', j3vu:'tutorial' };
    const pref = prefs[D.typeId];
    D.room = (pref && Math.random() < 0.55) ? L.areas.find(a => a.id === pref) : pick(L.areas);
    const t = D.type;
    const m = makeMonke({ color:t.color, name:'??????', longArms:!!t.longArms, face:t.face || 'normal', tall:!!t.tall });
    m.setSilhouette(true);
    m.group.visible = false;
    C.scene.add(m.group);
    const rp = roomPoint();
    D.g = { id:D.typeId, def:t, monke:m, x:rp.x, y:rp.y, z:rp.z, yaw:0, mode:'roam', t:0, data:{}, em:null, song:null, wander:rp, wanderT:0 };
    Object.assign(D, {
      emfSpots:[], awareness:0, final:false, hunting:false, warning:0, huntCooldown:45, huntCheckT:1,
      interactT:5, manifestT:rand(25, 40), leaderT:rand(25, 45), sirenT:rand(30, 55), eventT:rand(40, 70),
      leaderGlitch:0, sirenActive:false, sirenBroadcast:0, lucyAnchor:null, lucyIdle:0,
    });
    D.milestones = new Set();
    C.setOrbs(has('orbs') ? D.room : null);
    C.onLeaderGlitch(false, false);
  };

  // ============================================================
  //  investigation readings (used by the equipment)
  // ============================================================
  D.tempAt = (x, y, z) => {
    if(inStump(x, z) && y < L.stump.h) return 18 + Math.sin(performance.now()*0.0003)*0.3;
    const r = D.room;
    const d = Math.hypot(x-r.x, z-r.z) + Math.abs(y-r.y)*1.6;
    let t = 14.5 + Math.sin(x*0.1 + z*0.13)*0.8;
    const R = r.r*1.25;
    if(d < R){
      const k = Math.pow(1 - d/R, 0.65);
      t += ((has('freezing') ? -5.5 : 5.5) - t)*k;
    }
    if(D.g){ const gd = Math.hypot(x-D.g.x, y-D.g.y, z-D.g.z); if(gd < 4) t -= (1 - gd/4)*2.5; }
    return t;
  };
  D.emfAt = (x, y, z) => {
    let lvl = 1;
    for(const s of D.emfSpots) if(Math.hypot(x-s.x, y-s.y, z-s.z) < 2.3) lvl = Math.max(lvl, s.level);
    return lvl;
  };
  D.inGhostRoom = (x, y, z) => L.inArea(D.room, x, y, z);

  const GENERIC_SB = ['Here.', 'Close.', 'Behind you.', 'Kid.', 'Leave.', 'Away.', 'Death.'];
  D.askSpiritBox = (question) => {
    const p = P();
    awarenessBump(1.5);
    if(D.hunting) return { text:null, reason:'static' };
    const near = D.inGhostRoom(p.x, p.y, p.z) || Math.hypot(p.x-D.g.x, p.z-D.g.z) < 7;
    if(!near) return { text:null, reason:'far' };
    if(!has('spirit') || Math.random() > 0.5) return { text:null, reason:'none' };
    const id = D.typeId, nm = C.playerName();
    let text;
    const tell = Math.random() < 0.55;
    if(tell && id === 'pbbv') text = pick(['P. B. B. V.', 'Watching.', 'P B B V is here.']);
    else if(tell && id === 'j3vu') text = pick(['I just want to be heard.', 'Not P B B V.', 'J 3 V U.']);
    else if(tell && id === 'echo') text = question;                       // it echoes you
    else if(tell && id === 'run') text = pick(['Run.', 'I see you.', 'Faster.']);
    else text = Math.random() < 0.15 ? nm + '.' : pick(GENERIC_SB);
    return { text, reason:'answer' };
  };

  function awarenessBump(n){ D.awareness = Math.min(100, D.awareness + n); }

  // ============================================================
  //  interactions: EMF + handprints + sounds
  // ============================================================
  function interact(){
    const g = D.g;
    const ox = g.x + rand(-1.5, 1.5), oy = g.y + rand(-0.6, 0.6), oz = g.z + rand(-1.5, 1.5);
    const hit = PH.nearestSurface(ox, oy, oz, 3);
    if(!hit) return;
    let level = 2 + Math.floor(Math.random()*3);
    if(has('emf') && Math.random() < 0.3) level = 5;
    D.emfSpots.push({ x:hit.x, y:hit.y, z:hit.z, level, t:22 });
    if(D.emfSpots.length > 14) D.emfSpots.shift();
    if(has('uv') && Math.random() < 0.55) C.addPrint(hit);
    // a sound where it touched
    const em = A.makeEmitter(3, 1.2); em.setPos(hit.x, hit.y, hit.z);
    const mat = hit.mat;
    for(let i = 0; i < (Math.random() < 0.5 ? 1 : 3); i++){
      if(mat === 'wood' || mat === 'bark'){ A.tone(150 + Math.random()*60, 0.1, { type:'triangle', vol:0.4, em, delay:i*0.22 }); A.noise(0.08, { vol:0.4, freq:900, q:1.5, em, delay:i*0.22 }); }
      else A.noise(0.14, { vol:0.5, freq:500, q:0.7, type:'lowpass', em, delay:i*0.22 });
    }
    setTimeout(() => em.dispose(), 2000);
    const p = P();
    if(Math.hypot(p.x-hit.x, p.z-hit.z) < 14) C.caption(pick(['*knock*', '*hand taps*', '*something rustles nearby*', '*a branch creaks*']), '#ccc', 1.5);
  }

  // ============================================================
  //  manifestations (shadow figure + folklore tells)
  // ============================================================
  function startManifest(){
    const g = D.g, p = P(), id = D.typeId;
    const d = Math.hypot(g.x-p.x, g.z-p.z);
    g.mode = 'manifest'; g.t = 0; g.data = { dur:3.2, looked:0 };
    ensureEm(g);
    if(id === 'statue'){
      const s = spotBehind(rand(4, 7), 0.6);
      g.x = s.x; g.z = s.z; g.y = 0.95; g.data.dur = 9;
      A.grind(g.em);
    } else if(id === 'echo' && C.nearMirror()){
      const s = spotBehind(1.6, 0.05);
      g.x = s.x; g.z = s.z; g.y = 0.95; g.data.dur = 7; g.data.mirror = true;
      g.monke.group.traverse(o => o.layers.set(2));
      g.song = A.makeSong('rabbit', g.em, { pitch:1.5, vol:0.2, timbre:'box', warble:0.1 });
    } else if(id === 'run'){
      const a = C.camYaw() + rand(-0.4, 0.4), dd = rand(18, 26);
      const fx = -Math.sin(a), fz = -Math.cos(a);
      g.x = p.x + fx*dd - fz*12; g.z = p.z + fz*dd + fx*12; g.y = 0.95;
      g.data.vx = fz*9; g.data.vz = -fx*9; g.data.dur = 2.8;
      g.song = A.makeSong('rabbit', g.em, { pitch:1, vol:0.3, warble:0.4 });
    } else if(d > 30){
      // too far to be seen: move to the edge of its room nearest you
      const k = (d - 22)/d; g.x += (p.x-g.x)*k; g.z += (p.z-g.z)*k;
    }
    show(g, true); place(g);
    A.glitch(g.em);
    if(id === 'pbbv'){ A.robotSyllables(4, g.em, { base:80, vol:0.5, gap:0.5 }); A.staticBurst(1.6, 0.2, g.em); }
    if(id === 'warning'){ g.data.dur = 6; A.eas(g.em, 1.2); }
    if(id === 'tiptoe') g.song = A.makeSong('tiptoe', g.em, { pitch:2, vol:0.12, timbre:'box', warble:0.2, loop:false });
    if(id === 'daisy') g.song = A.makeSong('daisy', g.em, { pitch:1, vol:0.25, warble:0.9, loop:false });
    if(id === 'j3vu') g.data.dur = 4;
  }
  function updateManifest(dt, t){
    const g = D.g, p = P(), id = D.typeId, d = g.data;
    g.t += dt;
    const looking = !d.mirror && C.isLooking(g.x, g.y, g.z, 0.55);
    if(looking){ d.looked += dt; p.sanity -= 2.2*dt; }
    // shadow figure, flickering; true colors bleed through now and then
    const flick = Math.random() < (id === 'daisy' ? 0.3 : 0.14);
    g.monke.setSilhouette(true, flick);
    g.monke.group.visible = d.mirror ? true : Math.random() > 0.12;
    if(id === 'statue'){
      // never moves while seen; vanishes after you've stared at it
      if(!looking && Math.random() < dt*0.8){ const k = 0.3; g.x += (p.x-g.x)*k; g.z += (p.z-g.z)*k; A.grind(g.em); }
      if(d.looked > 1.6){ endManifest(); return; }
      facePlayer(g, 1);
    } else if(id === 'run'){
      g.x += d.vx*dt; g.z += d.vz*dt; g.yaw = Math.atan2(d.vx, d.vz);
      g.monke.walkCycle(t*14, 1.1);
    } else if(id === 'daisy'){
      d.step = (d.step || 0) + dt;
      if(d.step > 0.18){ moveToward(g, p.x, g.y, p.z, 1.6, d.step); d.step = 0; }
      facePlayer(g, 1); g.monke.walkCycle(Math.floor(t*6)*1.2, 0.6);
      g.monke.setTrueColor(new THREE.Color().setHSL((t*0.3)%1, 0.7, 0.75));
    } else if(id === 'pbbv'){
      facePlayer(g, dt*3);
      const fx = Math.sin(g.yaw), fz = Math.cos(g.yaw);
      _v.set(g.x + fx*0.9, g.y - 0.2, g.z + fz*0.9);
      g.monke.aimArm(-1, _v); g.monke.aimArm(1, _v);
    } else if(id === 'j3vu'){
      facePlayer(g, 1);
      _v.set(p.x, p.y, p.z); g.monke.aimArm(1, _v);
      if(!d.blinked && g.t > 2.2){ d.blinked = true; const k = 0.3; g.x += (p.x-g.x)*k; g.z += (p.z-g.z)*k; A.glitch(g.em); C.glitchScreen(0.2); }
    } else if(id === 'banshee'){
      facePlayer(g, 1);
      if(looking && !d.screamed){
        d.screamed = true; d.dur = Math.max(d.dur, g.t + 1.8);
        A.shriek(g.em, 1); C.glitchScreen(0.5); p.sanity -= 12;
        C.caption('An ear-piercing scream!', '#fff', 2.5);
      }
    } else if(id === 'echo' && d.mirror){
      const yaw = C.camYaw();
      g.x += (p.x + Math.sin(yaw)*1.6 - g.x)*Math.min(1, dt*3);
      g.z += (p.z + Math.cos(yaw)*1.6 - g.z)*Math.min(1, dt*3);
      facePlayer(g, 1);
      g.monke.poseArm(1, -2.4 + Math.sin(t*6)*0.4, 0.4);
      if(!C.nearMirror()) { endManifest(); return; }
    } else {
      facePlayer(g, dt*4);
    }
    if(g.song) g.song.tick();
    place(g);
    if(g.t > d.dur) endManifest();
  }
  function endManifest(){
    const g = D.g;
    A.glitch(g.em);
    stopSong(g);
    g.monke.group.traverse(o => o.layers.set(0));
    show(g, false);
    g.monke.setTrueColor(D.type.color);
    g.mode = 'roam';
    // back to its room
    const rp = roomPoint(); g.x = rp.x; g.y = rp.y; g.z = rp.z;
  }

  // ============================================================
  //  leaderboard glitch / siren broadcast
  // ============================================================
  function sirenEm(){
    if(!D.sirenEm){ D.sirenEm = A.makeEmitter(9, 0.7); D.sirenEm.setPos(L.siren.x, 7.8, L.siren.z); }
    return D.sirenEm;
  }
  function sirenBroadcast(){
    D.sirenActive = true; D.sirenBroadcast = 11;
    const p = P();
    const near = Math.hypot(p.x-L.siren.x, p.z-L.siren.z) < 48;
    if(C.sirenMuted()){ if(near) C.caption('The siren lamp is blinking... (siren is muted)', '#aaa', 3); return; }
    const em = sirenEm();
    if(D.typeId === 'daisy') D.sirenSong = A.makeSong('daisy', em, { pitch:0.97, vol:0.4, warble:0.9 });
    else if(D.typeId === 'j3vu') D.sirenSong = A.makeSong('rabbit', em, { pitch:0.6, vol:0.45, warble:0.7 });
    else if(D.typeId === 'warning'){ A.eas(em, 2.5); }
    else { A.staticBurst(3, 0.3, em); A.robotSyllables(5, em, { base:70, vol:0.5, gap:0.55 }); }
    if(near) C.caption('The siren is broadcasting something...', '#ffb0b0', 3.5);
  }

  // ============================================================
  //  hunts
  // ============================================================
  function beginWarning(){
    D.warning = D.typeId === 'warning' ? 5 : 3.6;
    D.sirenActive = true; D.sirenBroadcast = D.warning + 0.5;
    if(D.typeId === 'warning'){
      A.eas(sirenEm(), 1);
      C.caption('EMERGENCY ALERT. THIS IS NOT A TEST. HIDE.', '#ffb347', 4);
      A.speak('Warning. This lobby contains a virus. Leave immediately.', { pitch:0.6, rate:0.9, volume:0.8 });
    } else {
      if(!C.sirenMuted()) A.sfx.sirenWarn(sirenEm());
      C.caption(C.sirenMuted() ? 'The siren lamp is flashing red. The birds went quiet...' : 'THE SIREN IS SCREAMING. THE BIRDS WENT QUIET. HIDE.', '#ff5050', 4);
    }
  }
  function startHunt(){
    const g = D.g, p = P();
    stopSong(g);
    if(g.mode === 'manifest') endManifest();
    g.mode = 'hunt'; g.t = 0;
    // spawn in its room (outside the stump)
    const rp = roomPoint(); g.x = rp.x; g.y = rp.y; g.z = rp.z;
    if(D.final){ const s = spotBehind(rand(18, 25)); g.x = s.x; g.z = s.z; g.y = 0.95; }
    ensureEm(g, 5);
    D.hunting = true;
    const mimic = pick(['daisy', 'j3vu', 'run']);
    g.data = { dur:D.final ? 1e9 : 22 + D.awareness*0.12, lastX:p.x, lastY:p.y, lastZ:p.z, losT:0, blinkT:2.5, sayT:1, stepAcc:0, shriekT:0, mimic };
    const id = D.typeId;
    if(id === 'daisy') g.song = A.makeSong('daisy', g.em, { pitch:0.92, vol:0.7, warble:0.95 });
    if(id === 'j3vu')  g.song = A.makeSong('rabbit', g.em, { pitch:0.55, vol:0.7, warble:0.8 });
    if(id === 'run')   g.song = A.makeSong('rabbit', g.em, { pitch:1.0, vol:0.6, warble:0.5 });
    if(id === 'echo')  g.song = A.makeSong('rabbit', g.em, { pitch:1.5, vol:0.35, timbre:'box', warble:0.1 });
    if(id === 'tiptoe'){ g.em.panner.refDistance = 1.2; g.em.panner.rolloffFactor = 2.2; g.song = A.makeSong('tiptoe', g.em, { pitch:2, vol:0.3, timbre:'box', warble:0.3 }); }
    if(id === 'warning') g.data.easT = 0.5;
    show(g, true); place(g);
    A.glitch(g.em);
  }
  function endHunt(){
    const g = D.g;
    stopSong(g); A.glitch(g.em);
    show(g, false);
    g.mode = 'roam'; D.hunting = false;
    D.huntCooldown = D.final ? 5 : 25;
    g.monke.setSilhouette(true);
    if(g.em){ g.em.panner.refDistance = 4; g.em.panner.rolloffFactor = 1; }
    const rp = roomPoint(); g.x = rp.x; g.y = rp.y; g.z = rp.z;
    if(D.final) D.warning = 4;     // it never stops now
  }
  D.endHunt = (g) => { if(g && g.id === 'lucy') lucyOff(); else endHunt(); };

  function updateHunt(dt, t){
    const g = D.g, p = P(), d = g.data, id = D.typeId;
    g.t += dt;
    const dist = dist3(g);
    const safe = inStump(p.x, p.z) && p.y < L.stump.h && !D.final;
    let sees = !safe && (dist < 6 || (dist < 35 && C.los(g.x, g.y+0.3, g.z)));
    if(!safe && C.deviceActive() && dist < 11) sees = true;          // it hears your electronics
    if(!safe && id === 'warning') sees = true;                       // the bot always knows
    if(sees){ d.lastX = p.x; d.lastY = p.y; d.lastZ = p.z; d.losT = 0; } else d.losT += dt;
    const tx = d.lastX, ty = d.lastY, tz = d.lastZ;
    const esc = 1 + D.awareness*0.003 + (D.final ? 0.12 : 0);
    const beh = id === 'echo' ? d.mimic : id;

    if(beh === 'daisy'){
      d.stepAcc += dt;
      if(d.stepAcc > 0.11){ moveToward(g, tx, ty, tz, 4.5*esc, d.stepAcc); d.stepAcc = 0; }
      d.blinkT -= dt;
      if(d.blinkT <= 0 && dist > 14 && sees){ d.blinkT = 3.5; const k = 0.35; g.x += (p.x-g.x)*k; g.z += (p.z-g.z)*k; g.y = Math.max(0.95, g.y + (p.y-g.y)*k); A.glitch(g.em); }
      if(id === 'daisy') g.monke.setTrueColor(new THREE.Color().setHSL((t*0.35)%1, 0.75, 0.72));
    } else if(beh === 'pbbv'){
      const watched = C.isLooking(g.x, g.y, g.z, 0.5);
      moveToward(g, tx, ty, tz, watched ? 1.3 : 6.2*esc, dt);
      d.sayT -= dt;
      if(d.sayT <= 0){ d.sayT = 6; A.robotSyllables(4, g.em, { base:78, vol:0.7, gap:0.5 }); A.staticBurst(1.4, 0.35, g.em); }
    } else if(beh === 'j3vu'){
      d.blinkT -= dt;
      if(d.blinkT <= 0){
        d.blinkT = rand(1.8, 2.6);
        if(dist > 6){ const k = Math.min(0.55, 7/dist); g.x += (tx-g.x)*k; g.z += (tz-g.z)*k; g.y = Math.max(0.95, g.y + (ty-g.y)*k); A.glitch(g.em); }
      }
      moveToward(g, tx, ty, tz, dist < 9 ? 5.0*esc : 1.6, dt);
    } else if(beh === 'banshee'){
      moveToward(g, tx, ty, tz, 4.4*esc, dt);
      d.shriekT -= dt;
      if(sees && d.shriekT <= 0){ d.shriekT = 2.6; A.shriek(g.em, 1 + Math.min(1.5, g.t*0.08)); }
    } else if(beh === 'warning'){
      moveToward(g, tx, ty, tz, 3.4*esc, dt);
      d.easT -= dt;
      if(d.easT <= 0){ d.easT = 9; A.eas(g.em, 1.5); }
    } else if(beh === 'tiptoe'){
      moveToward(g, tx, ty, tz, dist < 10 ? 6.0*esc : 3.0, dt);
    } else if(beh === 'statue'){
      const watched = C.isLooking(g.x, g.y, g.z, 0.65);
      d.blinkT -= dt;
      if(!watched && d.blinkT <= 0){ d.blinkT = 0.55; const dd = Math.hypot(tx-g.x, tz-g.z); if(dd > 0.1){ const s = Math.min(dd, 3.0*esc); g.x += (tx-g.x)/dd*s; g.z += (tz-g.z)/dd*s; g.y += (Math.max(0.95, ty)-g.y)*0.5; A.grind(g.em); } }
    } else if(beh === 'run'){
      moveToward(g, tx, ty, tz, sees ? 7.0*esc : 2.0, dt);
    }

    // searching
    if(d.losT > 4 && Math.hypot(g.x-tx, g.z-tz) < 1.5){ d.lastX = tx + rand(-8, 8); d.lastZ = tz + rand(-8, 8); d.lastY = 0.95; }
    // can't enter the stump unless this is the final hunt
    if(!D.final){
      const sx = g.x-L.stump.x, sz = g.z-L.stump.z, sd = Math.hypot(sx, sz), R = L.stump.rOut + 1.2;
      if(sd < R && g.y < L.stump.h + 1){ g.x = L.stump.x + sx/sd*R; g.z = L.stump.z + sz/sd*R; }
    }

    // looks: flickers like a Phasmophobia ghost; real colors bleed through sometimes
    const vis = Math.random() > (beh === 'statue' ? 0.02 : 0.25);
    g.monke.group.visible = vis;
    g.monke.setSilhouette(true, Math.random() < 0.28);
    if(beh !== 'statue'){ facePlayer(g, dt*6); g.monke.walkCycle(t*9, 0.9); }
    else facePlayer(g, 1);
    _v.set(p.x, p.y, p.z); g.monke.aimArm(1, _v);
    place(g);
    if(g.song) g.song.tick();

    if(dist < 1.1 && p.invuln <= 0 && !safe){ C.onCatch(g); return; }
    if(g.t > d.dur){ C.caption('The hunt is over... for now.', '#ccc', 3); awarenessBump(4); endHunt(); }
  }

  // ---------- Lucy ----------
  function lucyOff(){
    const l = D.lucy; if(!l) return;
    l.state = 'off'; l.monke.group.visible = false;
    if(l.em){ const em = l.em; l.em = null; setTimeout(() => em.dispose(), 500); }
  }
  function updateLucy(dt){
    const p = P(), l = D.lucy;
    if(l.state === 'off'){
      if(!D.lucyAnchor || Math.hypot(p.x-D.lucyAnchor.x, p.z-D.lucyAnchor.z) > 3.5){ D.lucyAnchor = { x:p.x, z:p.z }; D.lucyIdle = 0; }
      else if(!C.inSafeUI()) D.lucyIdle += dt;
      if(D.lucyIdle > 70 && !D.hunting && !D.warning){
        D.lucyIdle = 0;
        const s = spotBehind(26);
        Object.assign(l, { state:'chase', x:s.x, y:0.95, z:s.z, t:0 });
        l.em = A.makeEmitter(4, 1);
        l.monke.group.visible = true;
        A.sfx.drone(l.em, 5); A.sfx.bones(l.em);
        C.caption('*bones clattering* — you stood still too long. LUCY is coming.', '#f3ead2', 4);
      }
      return;
    }
    l.t += dt;
    moveToward(l, p.x, p.y, p.z, 5.6, dt);
    facePlayer(l, 1); l.monke.walkCycle(l.t*12, 1);
    place(l);
    if(Math.random() < dt*2) A.sfx.bones(l.em);
    if(dist3(l) < 1.1 && p.invuln <= 0){ C.onCatch(l); return; }
    if(l.t > 12){ lucyOff(); }
  }

  // ============================================================
  //  main update
  // ============================================================
  D.update = (dt, t) => {
    const p = P(), g = D.g, dif = diff();
    const inRoom = D.inGhostRoom(p.x, p.y, p.z);
    const inSt = inStump(p.x, p.z) && p.y < L.stump.h;

    // sanity
    let drain = dif.sanityDrain * (inRoom ? 1.6 : inSt ? 0.4 : 1);
    if(D.hunting) drain += 0.6;
    p.sanity = clamp(p.sanity - drain*dt, 0, 100);

    // awareness — the ghost is learning who you are
    const rate = 100/(dif.awareMin*60) * (1 + (100-p.sanity)/120) * (inRoom ? 1.5 : 1);
    if(!D.final) awarenessBump(rate*dt);
    for(const ms of [34, 67, 90]){
      if(D.awareness >= ms && !D.milestones.has(ms)){
        D.milestones.add(ms);
        const nm = C.playerName();
        A.speak(nm + '...', { pitch:0.01, rate:0.5, volume:0.7 });
        A.robotSyllables(2, null, { base:60, vol:0.25, gap:0.5, rasp:true });
        C.caption(`Something whispered your name: "${nm}..."`, '#ff8080', 3.5);
        p.sanity -= 6;
      }
    }
    if(D.awareness >= 100 && !D.final){
      D.final = true;
      C.caption('IT KNOWS YOUR NAME. THE FINAL HUNT HAS BEGUN. GET TO THE MIRROR.', '#ff3030', 6);
      if(D.hunting){ g.data.dur = 1e9; } else { D.warning = 0.01; }
    }

    // timers
    D.huntCooldown -= dt;
    for(const s of D.emfSpots) s.t -= dt;
    D.emfSpots = D.emfSpots.filter(s => s.t > 0);
    if(D.leaderGlitch > 0){ D.leaderGlitch -= dt; if(D.leaderGlitch <= 0) C.onLeaderGlitch(false, false); }
    if(D.sirenBroadcast > 0){
      D.sirenBroadcast -= dt;
      if(D.sirenSong) D.sirenSong.tick();
      if(D.sirenBroadcast <= 0){ D.sirenActive = false; if(D.sirenSong){ D.sirenSong.stop(); D.sirenSong = null; } }
    }

    // hunt warning → hunt
    if(D.warning > 0){
      D.warning -= dt;
      if(D.warning <= 0){ D.warning = 0; startHunt(); }
    }

    if(g.mode === 'hunt'){ updateHunt(dt, t); }
    else {
      // invisible roaming
      g.wanderT -= dt;
      if(g.wanderT <= 0){
        g.wanderT = rand(4, 9);
        const r = Math.random();
        if(r < 0.12 + D.awareness/400){ const a = L.areaAt(p.x, p.y, p.z); g.wander = { x:p.x + rand(-6, 6), y:Math.max(0.95, p.y), z:p.z + rand(-6, 6) }; if(a.id === 'stump') g.wander = roomPoint(); }
        else if(r < 0.2) { const a = pick(L.areas); g.wander = { x:a.x, y:a.y + 0.45, z:a.z }; }
        else g.wander = roomPoint();
      }
      if(g.mode === 'roam') moveToward(g, g.wander.x, g.wander.y, g.wander.z, 1.3, dt);
      if(g.mode === 'manifest') updateManifest(dt, t);

      if(!D.warning){
        const activity = 1 + D.awareness/50;
        D.interactT -= dt*activity;
        if(D.interactT <= 0){ D.interactT = rand(6, 13); interact(); }

        D.manifestT -= dt*activity;
        if(D.manifestT <= 0 && g.mode === 'roam'){
          D.manifestT = rand(35, 65);
          const close = Math.hypot(p.x-g.x, p.z-g.z) < 32 || D.typeId === 'statue' || D.typeId === 'run' || (D.typeId === 'echo' && C.nearMirror());
          if(close && !inSt || (D.typeId === 'echo' && C.nearMirror())) startManifest();
        }
        if(has('leader')){
          D.leaderT -= dt;
          if(D.leaderT <= 0){ D.leaderT = rand(35, 70); if(Math.random() < 0.6){ D.leaderGlitch = 24; C.onLeaderGlitch(true, D.typeId === 'pbbv'); } }
        }
        if(has('siren')){
          D.sirenT -= dt;
          if(D.sirenT <= 0){ D.sirenT = rand(40, 75); if(Math.random() < 0.6) sirenBroadcast(); }
        }
        // random ghost events: taps / whispers behind you
        D.eventT -= dt*activity;
        if(D.eventT <= 0){
          D.eventT = rand(45, 80);
          const s = spotBehind(2.8);
          const em = A.makeEmitter(2, 1.2); em.setPos(s.x, p.y, s.z);
          for(let i = 0; i < 3; i++) A.noise(0.1, { vol:0.5, freq:600, q:0.8, type:'lowpass', em, delay:i*0.35 });
          if(D.typeId === 'banshee') setTimeout(() => A.speak(C.playerName(), { pitch:1.6, rate:0.6, volume:0.35 }), 1100);
          else A.robotSyllables(2, em, { base:68, vol:0.22, gap:0.5 });
          setTimeout(() => em.dispose(), 3500);
          C.caption('...something right behind you.', '#ddd', 2.5);
          p.sanity -= 4;
        }
        // hunts
        D.huntCheckT -= dt;
        if(D.huntCheckT <= 0){
          D.huntCheckT = 1;
          const thr = D.type.huntSanity + dif.huntBonus;
          if(!D.hunting && D.huntCooldown <= 0 && p.sanity < thr && Math.random() < 0.05 + (thr - p.sanity)/350) beginWarning();
        }
      }
    }
    updateLucy(dt);

    // atmosphere + heartbeat
    D.dreadTarget = D.hunting ? 1 : D.warning ? 0.75 : D.final ? 0.6 : g.mode === 'manifest' ? 0.25 : Math.min(0.2, D.awareness/400);
    let nearest = 99;
    if(g.mode !== 'roam') nearest = dist3(g);
    if(D.lucy.state !== 'off') nearest = Math.min(nearest, dist3(D.lucy));
    D.nearest = nearest;
    D.heartT -= dt;
    const inten = Math.max(0, 1 - nearest/22);
    if(inten > 0.05 && D.heartT <= 0){ A.sfx.heartbeat(inten); D.heartT = 1.1 - inten*0.6; }
  };

  D.stopAll = () => {
    if(D.g){ stopSong(D.g); show(D.g, false); }
    if(D.sirenSong){ D.sirenSong.stop(); D.sirenSong = null; }
    lucyOff(); D.hunting = false; D.warning = 0;
  };
  // test hooks
  D._startManifest = () => startManifest();
  D._beginWarning = () => beginWarning();
  D._interact = () => interact();
  return D;
}
