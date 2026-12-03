// ============================================================
//  ghosts.js — Phasmophobia-style ghost director.
//  Ghosts are NOT always around. The director rolls random
//  events: manifestations true to each ghost's folklore,
//  siren broadcasts, noises behind you, and — when your sanity
//  is low — hunts, announced by the siren and silent birds.
// ============================================================
import * as THREE from 'three';
import { makeMonke, gtColor } from './monke.js';
import * as A from './audio.js';

const rand = (a, b) => a + Math.random()*(b-a);
const pick = arr => arr[Math.floor(Math.random()*arr.length)];
const TAU = Math.PI*2;

export const GHOST_DEFS = {
  daisy: { name:'DAISY09', color:gtColor(9,6,9), longArms:true, tagColor:'#ffd0f6', ui:'#ff9ee8' },
  pbbv:  { name:'PBBV',    color:new THREE.Color(0xe98a74), face:'red', ui:'#ff8a70' },
  j3vu:  { name:'J3VU',    color:gtColor(0,9,0), longArms:true, ui:'#4dff4d' },
  echo:  { name:'ECHO',    color:new THREE.Color(0x1fe3ee), ui:'#4ff3ff' },
  lucy:  { name:'LUCY',    skeleton:true, face:'skull', ui:'#f3ead2' },
};

export function createDirector(C){
  const ghosts = {};
  for(const id in GHOST_DEFS){
    const d = GHOST_DEFS[id];
    const m = makeMonke({ color:d.color, name:d.name, longArms:!!d.longArms, face:d.face||'normal', skeleton:!!d.skeleton, tagColor:d.tagColor||'#fff' });
    m.group.visible = false;
    if(id === 'echo') m.group.traverse(o => { o.layers.set(2); o.castShadow = false; });
    C.scene.add(m.group);
    ghosts[id] = { id, def:d, monke:m, state:'off', t:0, x:0, y:0.9, z:0, yaw:0, em:null, song:null, data:{} };
  }

  const D = {
    ghosts,
    eventTimer: 22,          // first event comes a little after you spawn
    huntCooldown: 40,
    hunting: null,
    warning: 0,              // hunt warning countdown
    dreadTarget: 0,
    sirenActive: false,
    sirenSong: null, sirenEm: null, sirenT: 0,
    lucyAnchor: null, lucyIdle: 0,
    heartT: 0,
  };

  // ---------- helpers ----------
  const P = () => C.player;
  function distToPlayer(g){ const p = P(); return Math.hypot(g.x-p.x, g.y-p.y, g.z-p.z); }
  function show(g, on){ g.monke.group.visible = on; }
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
  function startEmitter(g, ref=4){ if(!g.em) g.em = A.makeEmitter(ref, 1.0); }
  function stopSounds(g){
    if(g.song){ g.song.stop(); g.song = null; }
    if(g.em){ const em = g.em; g.em = null; setTimeout(() => em.dispose(), 800); }
  }
  function sayNear(g, text, opts){
    const d = distToPlayer(g);
    if(d < 38) A.speak(text, { ...opts, volume:Math.max(0.15, 1 - d/45) });
  }
  function spawn(g, state, x, y, z){
    g.state = state; g.t = 0; g.x = x; g.y = y; g.z = z; g.data = {};
    startEmitter(g);
    show(g, true); place(g);
    A.glitch(g.em);
    C.rosterChanged();
  }
  function vanish(g){
    if(g.state === 'off') return;
    if(g.em) A.glitch(g.em);
    stopSounds(g);
    g.state = 'off'; show(g, false);
    if(D.hunting === g){ D.hunting = null; D.huntCooldown = 28; }
    C.rosterChanged();
  }
  function anyActive(){ return Object.values(ghosts).some(g => g.state !== 'off' && g.id !== 'echo'); }
  function moveToward(g, tx, ty, tz, speed, dt){
    const dx = tx-g.x, dy = ty-g.y, dz = tz-g.z, d = Math.hypot(dx, dy, dz);
    if(d < 1e-3) return 0;
    const s = Math.min(d, speed*dt);
    g.x += dx/d*s; g.y += dy/d*s; g.z += dz/d*s;
    g.y = Math.max(0.9, g.y);
    return d;
  }
  // point somewhere around the player, out of their immediate view if possible
  function spotAround(dist){
    // camera forward is (-sin yaw, -cos yaw), so "behind" is (+sin, +cos)
    const p = P();
    const b = C.camYaw() + rand(-1.2, 1.2);
    return { x:p.x + Math.sin(b)*dist, z:p.z + Math.cos(b)*dist };
  }

  // ---------- siren broadcasts ----------
  function sirenBroadcast(kind){
    const L = C.landmarks.siren;
    if(!D.sirenEm){ D.sirenEm = A.makeEmitter(7, 0.8); D.sirenEm.setPos(L.x, 7.8, L.z); }
    D.sirenActive = true; D.sirenT = kind === 'pbbv' ? 9 : 16;
    if(C.sirenMuted()){ C.caption('(the siren is muted... but its light is blinking)', '#aaa', 4); return; }
    if(kind === 'daisy'){
      D.sirenSong = A.makeSong('daisy', D.sirenEm, { pitch:0.98, vol:0.4, warble:0.7 });
      C.caption('♪ The siren is singing: "Daisy, Daisy, give me your answer do..."', GHOST_DEFS.daisy.ui, 5);
    } else if(kind === 'j3vu'){
      D.sirenSong = A.makeSong('rabbit', D.sirenEm, { pitch:0.6, vol:0.45, warble:0.6 });
      C.caption('♪ The siren: "Run rabbit, run rabbit..." (slowed down, deep)', GHOST_DEFS.j3vu.ui, 5);
    } else {
      A.robotSyllables(4, D.sirenEm, { base:80, vol:0.6, gap:0.6 });
      A.staticBurst(2.5, 0.25, D.sirenEm);
      C.caption('The siren crackles: "P... B... B... V..."', GHOST_DEFS.pbbv.ui, 4);
    }
    C.player.sanity -= 3;
  }
  function stopSiren(){
    if(D.sirenSong){ D.sirenSong.stop(); D.sirenSong = null; }
    D.sirenActive = false;
  }
  D.onSirenMuteChanged = (muted) => {
    // the folklore test: a REAL ghost's broadcast stops when you mute the siren
    if(muted && D.sirenSong){ D.sirenSong.stop(); D.sirenSong = null; C.caption('The song cut out the moment you muted it. It was real.', '#fff', 4); }
    // Daisy's own song also travels through the siren
    const dz = ghosts.daisy;
    if(dz.em && dz.state === 'manifest') dz.em.fade(muted ? 0.0 : 1.0);
  };

  // ============================================================
  //  MANIFESTATIONS (harmless — unless they decide otherwise)
  // ============================================================
  const manifest = {
    daisy(){
      const g = ghosts.daisy, path = C.landmarks.daisyPath;
      spawn(g, 'manifest', path[0].x, path[0].y, path[0].z);
      g.data = { wp:1, step:0, pointT:0 };
      g.song = A.makeSong('daisy', g.em, { pitch:1, vol:0.45, warble:0.55 });
      if(C.sirenMuted()) g.em.fade(0);
      C.caption('♪ A distorted computer voice sings "Daisy Bell" from the stump...', GHOST_DEFS.daisy.ui, 5);
    },
    pbbv(){
      const g = ghosts.pbbv, B = C.landmarks.bridge;
      spawn(g, 'manifest', rand(B.x0, B.x1), B.y, B.z);
      g.data = { dir:1, sayT:1, stare:0 };
      C.caption('Static from the bridge... someone is pacing up there.', GHOST_DEFS.pbbv.ui, 4);
    },
    j3vu(){
      const g = ghosts.j3vu;
      const spot = Math.random() < 0.55 ? C.landmarks.tutorialEdge : { x:C.landmarks.stump.x, z:C.landmarks.stump.z-9 };
      spawn(g, 'manifest', spot.x, 0.9, spot.z);
      g.data = { said:false, sang:false, blinks:0 };
    },
    echo(){
      const g = ghosts.echo;
      if(C.nearMirror()){
        // only visible IN the mirror, standing behind you
        const p = P(), yaw = C.camYaw();
        spawn(g, 'mirror', p.x + Math.sin(yaw)*1.6, 0.9, p.z + Math.cos(yaw)*1.6);
        g.song = A.makeSong('rabbit', g.em, { pitch:1.5, vol:0.18, timbre:'box', warble:0.1 });
        C.caption('♪ A music box plays "Run Rabbit" right behind you...', GHOST_DEFS.echo.ui, 4);
      } else {
        // run-by between distant trees
        const p = P(), a = C.camYaw() + rand(-0.5, 0.5), d = rand(24, 34);
        const fx = -Math.sin(a), fz = -Math.cos(a);
        spawn(g, 'runby', p.x + fx*d - fz*14, 0.9, p.z + fz*d + fx*14);
        g.data = { vx:fz*9, vz:-fx*9 };
        g.monke.group.traverse(o => o.layers.set(0));
        g.song = A.makeSong('rabbit', g.em, { pitch:1.5, vol:0.25, timbre:'box', warble:0.1 });
        C.caption('♪ Something cyan just ran between the trees.', GHOST_DEFS.echo.ui, 3);
      }
    },
  };

  // ---------- audio-only events ----------
  function behindYou(){
    const s = spotAround(3);
    const em = A.makeEmitter(2, 1.2); em.setPos(s.x, 0.4, s.z);
    for(let i = 0; i < 3; i++) setTimeout(() => A.tap(pick(['grass','wood']), 0.9), i*380);
    setTimeout(() => { A.robotSyllables(2, em, { base:70, vol:0.25, gap:0.5 }); }, 1300);
    setTimeout(() => em.dispose(), 4000);
    C.caption('...hand taps, right behind you.', '#ddd', 3);
    C.player.sanity -= 4;
  }

  // ============================================================
  //  HUNTS
  // ============================================================
  function beginHuntWarning(id){
    D.warning = 3.6; D.warnId = id;
    const L = C.landmarks.siren;
    if(!D.sirenEm){ D.sirenEm = A.makeEmitter(7, 0.8); D.sirenEm.setPos(L.x, 7.8, L.z); }
    A.sfx.sirenWarn(D.sirenEm);
    D.sirenActive = true; D.sirenT = 4;
    C.caption('THE SIREN IS SCREAMING. THE BIRDS WENT QUIET. HIDE.', '#ff5050', 4);
  }
  function startHunt(id){
    const g = ghosts[id];
    let sx, sz, sy = 0.9;
    if(id === 'daisy'){ const s = C.landmarks.stump; sx = s.x; sz = s.z - 9; }
    else if(id === 'j3vu'){ const s = spotAround(22); sx = s.x; sz = s.z; }
    else { const s = spotAround(rand(20, 28)); sx = s.x; sz = s.z; }
    if(g.state !== 'off') { stopSounds(g); }
    spawn(g, 'hunt', sx, sy, sz);
    D.hunting = g;
    g.data = { dur:22 + C.collected()*2, lastX:P().x, lastZ:P().z, lastY:P().y, losT:0, blinkT:2.5, sayT:0.5, stepAcc:0 };
    if(id === 'daisy') g.song = A.makeSong('daisy', g.em, { pitch:0.92, vol:0.7, warble:0.95 });
    if(id === 'j3vu')  g.song = A.makeSong('rabbit', g.em, { pitch:0.55, vol:0.7, warble:0.8 });
    C.caption(`${g.def.name} IS HUNTING`, g.def.ui, 3);
  }
  D.forceHunt = (id) => { if(!D.hunting && !D.warning) beginHuntWarning(id); };

  function updateHunt(g, dt, t){
    const p = P(), d = g.data;
    g.t += dt;
    const sees = (distToPlayer(g) < 7) || C.los(g.x, g.y+0.3, g.z);
    if(sees){ d.lastX = p.x; d.lastY = p.y; d.lastZ = p.z; d.losT = 0; }
    else d.losT += dt;
    const tx = d.lastX, ty = d.lastY, tz = d.lastZ;
    const esc = 1 + C.collected()*0.035;
    let speed = 4.2*esc;

    if(g.id === 'daisy'){
      // robotic: moves in stiff little steps; glitches closer when far away
      d.stepAcc += dt;
      if(d.stepAcc > 0.11){ moveToward(g, tx, ty, tz, 4.4*esc, d.stepAcc); d.stepAcc = 0; }
      d.blinkT -= dt;
      if(d.blinkT <= 0 && distToPlayer(g) > 14 && sees){
        d.blinkT = 3.5;
        const k = 0.35; g.x += (p.x-g.x)*k; g.z += (p.z-g.z)*k; g.y = Math.max(0.9, g.y + (p.y-g.y)*k);
        A.glitch(g.em);
      }
      const hue = (t*0.35) % 1; g.monke.setColor(new THREE.Color().setHSL(hue, 0.75, 0.72));
    } else if(g.id === 'pbbv'){
      // slow while you look at him... fast the moment you look away
      const watched = C.isLooking(g.x, g.y, g.z, 0.5);
      speed = watched ? 1.3 : 6.3*esc;
      moveToward(g, tx, ty, tz, speed, dt);
      d.sayT -= dt;
      if(d.sayT <= 0){
        d.sayT = 6.5;
        A.robotSyllables(4, g.em, { base:78, vol:0.7, gap:0.5 });
        A.staticBurst(1.4, 0.35, g.em);
        sayNear(g, Math.random() < 0.5 ? 'P. B. B. V.' : 'P B B V is watching. P B B V is here.', { pitch:0.05, rate:0.55 });
      }
    } else if(g.id === 'j3vu'){
      // blinks toward you
      d.blinkT -= dt;
      if(d.blinkT <= 0){
        d.blinkT = rand(1.8, 2.6);
        const dist = distToPlayer(g);
        if(dist > 6){
          const k = Math.min(0.55, 7/dist);
          g.x += (tx-g.x)*k; g.z += (tz-g.z)*k; g.y = Math.max(0.9, g.y + (ty-g.y)*k);
          A.glitch(g.em);
        }
      }
      moveToward(g, tx, ty, tz, distToPlayer(g) < 9 ? 5.2*esc : 1.6, dt);
    } else if(g.id === 'lucy'){
      moveToward(g, p.x, p.y, p.z, 7.2, dt);
      if(Math.random() < dt*2) A.sfx.bones(g.em);
    }

    // searching: lost you for a while → head to last known spot, then wander
    if(d.losT > 4 && Math.hypot(g.x-tx, g.z-tz) < 1.5){
      d.lastX = tx + rand(-8, 8); d.lastZ = tz + rand(-8, 8); d.lastY = 0.9;
    }
    facePlayer(g, dt*6);
    g.monke.walkCycle(t*9, 0.9);
    g.monke.aimArm(1, new THREE.Vector3(p.x, p.y, p.z));
    place(g);
    if(g.song) g.song.tick();

    // caught?
    if(distToPlayer(g) < 1.1 && C.player.invuln <= 0){
      C.onCatch(g);
      return;
    }
    if(g.t > d.dur){
      C.caption(`${g.def.name} gave up... for now.`, g.def.ui, 3);
      vanish(g);
    }
  }

  // ============================================================
  //  per-ghost manifestation updates
  // ============================================================
  function updateManifest(g, dt, t){
    const p = P(), d = g.data;
    g.t += dt;
    if(g.id === 'daisy'){
      const path = C.landmarks.daisyPath;
      if(d.wp < path.length){
        // stiff, frame-by-frame walk down the ramp
        d.step += dt;
        if(d.step > 0.16){
          const w = path[d.wp];
          const left = moveToward(g, w.x, w.y, w.z, 1.7, d.step);
          g.yaw = Math.atan2(w.x-g.x, w.z-g.z) || g.yaw;
          if(left < 0.3) d.wp++;
          d.step = 0;
        }
        g.monke.walkCycle(Math.floor(t*6)*1.2, 0.6);
        const hue = (t*0.25) % 1; g.monke.setColor(new THREE.Color().setHSL(hue, 0.7, 0.75));
      } else {
        // at the gazebo: she points at you
        g.monke.setColor(GHOST_DEFS.daisy.color);
        facePlayer(g, dt*3);
        g.monke.aimArm(1, new THREE.Vector3(p.x, p.y, p.z));
        g.monke.poseArm(-1, 0.1, 0.15);
        if(d.pointT === 0) C.caption('DAISY09 is pointing at you.', GHOST_DEFS.daisy.ui, 3);
        d.pointT += dt;
        if(d.pointT > 4.5){
          if(C.player.sanity < 60 && Math.random() < 0.55 && D.huntCooldown <= 0){ stopSounds(g); g.state = 'off'; startHunt('daisy'); return; }
          vanish(g); return;
        }
      }
      if(g.song) g.song.tick();
      if(g.t > 45) vanish(g);
    }
    else if(g.id === 'pbbv'){
      const B = C.landmarks.bridge;
      if(!d.leaving){
        g.x += d.dir*1.1*dt;
        if(g.x > B.x1){ g.x = B.x1; d.dir = -1; }
        if(g.x < B.x0){ g.x = B.x0; d.dir = 1; }
        g.yaw = d.dir > 0 ? Math.PI/2 : -Math.PI/2;
        // the triangle: both hands together in front of his chest
        const fx = Math.sin(g.yaw), fz = Math.cos(g.yaw);
        const tri = new THREE.Vector3(g.x + fx*0.9, g.y - 0.2, g.z + fz*0.9);
        g.monke.aimArm(-1, tri); g.monke.aimArm(1, tri);
        d.sayT -= dt;
        if(d.sayT <= 0){
          d.sayT = 5.5;
          A.robotSyllables(4, g.em, { base:82, vol:0.55, gap:0.55 });
          A.staticBurst(1.6, 0.18, g.em);
          sayNear(g, 'P. B. B. V.', { pitch:0.05, rate:0.5 });
          C.caption('"P... B... B... V..."', GHOST_DEFS.pbbv.ui, 2.5);
        }
        if(C.isLooking(g.x, g.y, g.z, 0.35)) d.stare += dt;
        if(distToPlayer(g) < 7 || d.stare > 4){
          d.leaving = 2.4;
          facePlayer(g, 1);
          A.staticBurst(2.2, 0.5, g.em);
          sayNear(g, 'P B B V is watching. P B B V is here.', { pitch:0.01, rate:0.6 });
          C.caption('"PBBV IS WATCHING. PBBV IS HERE."', '#ff3b3b', 3.5);
          C.player.sanity -= 10;
          C.glitchScreen(0.6);
        }
      } else {
        facePlayer(g, 1);
        d.leaving -= dt;
        g.monke.group.scale.setScalar(1 + Math.random()*0.08);
        if(d.leaving <= 0){ g.monke.group.scale.setScalar(1); vanish(g); return; }
      }
      if(g.t > 28 && !d.leaving) vanish(g);
    }
    else if(g.id === 'j3vu'){
      facePlayer(g, dt*4);
      g.monke.poseArm(-1, 0.05, 0.12); g.monke.poseArm(1, 0.05, 0.12);
      if(!d.said && g.t > 0.8){
        d.said = true;
        A.robotSyllables(9, g.em, { base:60, vol:0.45, gap:0.33, rasp:false });
        sayNear(g, 'I just want to be heard. I am not P B B V. I am J 3 V U.', { pitch:0.01, rate:0.75 });
        C.caption('"I JUST WANT TO BE HEARD. I AM NOT PBBV. I AM J3VU."', GHOST_DEFS.j3vu.ui, 5);
      }
      if(!d.sang && g.t > 6.5){ d.sang = true; g.song = A.makeSong('rabbit', g.em, { pitch:0.6, vol:0.5, warble:0.6 }); }
      if(g.song) g.song.tick();
      // blinks closer... twice
      if((d.blinks === 0 && g.t > 10) || (d.blinks === 1 && g.t > 13.5)){
        d.blinks++;
        const dist = Math.hypot(p.x-g.x, p.z-g.z);
        if(dist > 10){ const k = 0.4; g.x += (p.x-g.x)*k; g.z += (p.z-g.z)*k; }
        A.glitch(g.em); C.glitchScreen(0.25);
        C.player.sanity -= 4;
      }
      if(g.t > 17){
        if(C.player.sanity < 45 && Math.random() < 0.45 && D.huntCooldown <= 0){ stopSounds(g); g.state = 'off'; startHunt('j3vu'); return; }
        vanish(g); return;
      }
    }
    place(g);
  }

  function updateEcho(g, dt, t){
    g.t += dt;
    if(g.state === 'mirror'){
      const p = P(), yaw = C.camYaw();
      // stays right behind you, waving
      g.x += (p.x + Math.sin(yaw)*1.6 - g.x)*Math.min(1, dt*3);
      g.z += (p.z + Math.cos(yaw)*1.6 - g.z)*Math.min(1, dt*3);
      g.y = 0.9; facePlayer(g, 1);
      g.monke.poseArm(1, -2.4 + Math.sin(t*6)*0.4, 0.4);
      if(g.t > 9 || !C.nearMirror()) vanish(g);
    } else if(g.state === 'runby'){
      g.x += g.data.vx*dt; g.z += g.data.vz*dt;
      g.yaw = Math.atan2(g.data.vx, g.data.vz);
      g.monke.walkCycle(t*14, 1.1);
      if(g.t > 3.6){ g.monke.group.traverse(o => o.layers.set(2)); vanish(g); return; }
    }
    if(g.song) g.song.tick();
    place(g);
  }

  // ============================================================
  //  main update
  // ============================================================
  D.update = (dt, t) => {
    const p = P();
    const tapes = C.collected();

    // sanity drain (Phasmophobia)
    let drain = 0.22 + tapes*0.015;
    for(const g of Object.values(ghosts)){
      if(g.state === 'off') continue;
      if(g.state === 'hunt') drain += 0.8;
      else if(g.state !== 'mirror' && distToPlayer(g) < 30 && C.isLooking(g.x, g.y, g.z, 0.6)) drain += 1.4;
    }
    p.sanity = Math.max(0, Math.min(100, p.sanity - drain*dt));

    // timers
    D.huntCooldown -= dt;
    if(D.sirenT > 0){ D.sirenT -= dt; if(D.sirenSong) D.sirenSong.tick(); if(D.sirenT <= 0) stopSiren(); }

    // hunt warning countdown
    if(D.warning > 0){
      D.warning -= dt;
      if(D.warning <= 0){ D.warning = 0; startHunt(D.warnId); }
    }

    // LUCY — the one "official" ghost: stand still too long and she comes running
    if(!D.lucyAnchor || Math.hypot(p.x-D.lucyAnchor.x, p.z-D.lucyAnchor.z) > 3.5){
      D.lucyAnchor = { x:p.x, z:p.z }; D.lucyIdle = 0;
    } else if(!C.inSafeUI()) {
      D.lucyIdle += dt;
    }
    if(D.lucyIdle > 32 && !D.hunting && !D.warning){
      D.lucyIdle = 0;
      const g = ghosts.lucy, s = spotAround(28);
      spawn(g, 'hunt', s.x, 0.9, s.z);
      D.hunting = g;
      g.data = { dur:14, lastX:p.x, lastY:p.y, lastZ:p.z, losT:0, blinkT:99, sayT:99, stepAcc:0 };
      A.sfx.drone(g.em, 5); A.sfx.bones(g.em);
      C.caption('*bones clattering* — you stood still too long. LUCY is coming.', GHOST_DEFS.lucy.ui, 4);
    }

    // event roll
    if(!D.hunting && !D.warning && !anyActive()){
      D.eventTimer -= dt;
      if(D.eventTimer <= 0){
        D.eventTimer = Math.max(8, rand(15, 27) - tapes*1.3);
        const huntChance = (p.sanity < 50 && D.huntCooldown <= 0) ? 0.22 + (50 - p.sanity)/90 + tapes*0.03 : 0;
        const r = Math.random();
        if(r < huntChance){
          beginHuntWarning(pick(['daisy', 'pbbv', 'j3vu', tapes >= 4 ? 'pbbv' : 'daisy']));
        } else {
          const ev = pick(['daisy', 'pbbv', 'j3vu', 'echo', 'siren', 'siren', 'behind']);
          if(ev === 'siren') sirenBroadcast(pick(['daisy', 'j3vu', 'pbbv']));
          else if(ev === 'behind') behindYou();
          else manifest[ev]();
        }
      }
    }

    // echo can appear in the mirror any time you're near it (rarely)
    if(ghosts.echo.state === 'off' && C.nearMirror() && Math.random() < dt*0.03 && !D.hunting) manifest.echo();

    for(const g of Object.values(ghosts)){
      if(g.state === 'off') continue;
      if(g.state === 'hunt') updateHunt(g, dt, t);
      else if(g.id === 'echo') updateEcho(g, dt, t);
      else updateManifest(g, dt, t);
      if(g.state !== 'off' && g.monke.tag) g.monke.tag.visible = true;
    }

    // atmosphere
    D.dreadTarget = D.hunting ? 1 : D.warning ? 0.75 : anyActive() ? 0.18 : 0;

    // heartbeat when something is close
    let nearest = 99;
    for(const g of Object.values(ghosts)) if(g.state !== 'off' && g.state !== 'mirror') nearest = Math.min(nearest, distToPlayer(g));
    D.nearest = nearest;
    D.heartT -= dt;
    const inten = Math.max(0, 1 - nearest/22);
    if(inten > 0.05 && D.heartT <= 0){ A.sfx.heartbeat(inten); D.heartT = 1.1 - inten*0.6; }
  };

  D.roster = () => {
    const list = [];
    for(const g of Object.values(ghosts)){
      if(g.state === 'off' || g.state === 'mirror') continue;
      list.push(g);
    }
    return list;
  };
  D.pbbvPresent = () => ghosts.pbbv.state !== 'off';
  D.endHunt = (g) => vanish(g);
  D.reset = () => {
    for(const g of Object.values(ghosts)){ stopSounds(g); g.state = 'off'; show(g, false); g.monke.group.scale.setScalar(1); }
    stopSiren();
    D.hunting = null; D.warning = 0; D.eventTimer = 22; D.huntCooldown = 40; D.lucyAnchor = null; D.lucyIdle = 0;
  };
  D.anyActive = anyActive;
  D.manifest = manifest;   // exposed for testing
  return D;
}
