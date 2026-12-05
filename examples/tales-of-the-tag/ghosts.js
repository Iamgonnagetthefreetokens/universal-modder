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
    if(g.em) g.em.setPos(g.x, g.y, g.z);
    if(g.frozen) return;                       // network lag: the avatar freezes, then snaps ahead
    g.monke.group.position.set(g.x + (g.jx || 0), g.y, g.z + (g.jz || 0));
    g.monke.group.rotation.y = g.yaw;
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
    const pref = (L.prefs || {})[D.typeId];
    D.room = (pref && Math.random() < 0.55) ? L.areas.find(a => a.id === pref) : pick(L.areas);
    const t = D.type;
    const m = makeMonke({ color:t.color, name:'??????', longArms:!!t.longArms, face:t.face || 'normal', tall:!!t.tall, trackEyes:true });
    m.setSilhouette(true);
    m.group.visible = false;
    C.scene.add(m.group);
    const rp = roomPoint();
    D.g = { id:D.typeId, def:t, monke:m, x:rp.x, y:rp.y, z:rp.z, yaw:0, mode:'roam', t:0, data:{}, em:null, song:null, wander:rp, wanderT:0 };
    Object.assign(D, {
      emfSpots:[], awareness:0, final:false, hunting:false, warning:0, huntCooldown:45, huntCheckT:1,
      interactT:5, manifestT:rand(25, 40), leaderT:rand(25, 45), sirenT:rand(30, 55), eventT:rand(40, 70),
      leaderGlitch:0, sirenActive:false, sirenBroadcast:0, lucyAnchor:null, lucyIdle:0, crashCool:60, hush:0, lagT:rand(20, 40),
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
    // a visible ghost answers with its head — yes or no
    if(D.g.mode === 'manifest' && C.isLooking(D.g.x, D.g.y, D.g.z, 0.7)){
      const yes = Math.random() < 0.5; D.g.data.nod = { yes, t:0 };
      return { text:null, reason:'nod', yes };
    }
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
  //  UNCANNY presentation helpers
  //  (everything the sighting videos have in common: dead-still bodies,
  //   heads that track you too smoothly, glowing eyes, garbled names,
  //   network-lag rubber-banding, and leaving the lobby when approached)
  // ============================================================
  const EYE = { daisy:0xff9ee8, pbbv:0xff1a1a, j3vu:0x5dff5d, warning:0xffb347, tiptoe:0xd8c8ff, run:0xffffff, echo:0x4ff3ff };
  const GARBLE = '#?@!%&*0123456789ABCDEFGHJKMNPQRSTVWXZ';
  function garbleName(g, dt){
    g.tagT = (g.tagT || 0) - dt;
    if(g.tagT > 0) return;
    g.tagT = rand(0.15, 0.4);
    const real = D.type.name.replace(' ', '');
    let n = '';
    for(let i = 0; i < real.length; i++) n += Math.random() < 0.1 ? real[i] : GARBLE[Math.floor(Math.random()*GARBLE.length)];
    g.monke.setName(n);
  }
  function shadowLook(g, dt, flickerP=0.04){
    g.monke.setSilhouette(true, Math.random() < flickerP);
    g.monke.setEyeGlow(EYE[D.typeId] ?? null, 0.7 + Math.random()*0.3);
    garbleName(g, dt);
  }
  function wrapA(a){ while(a > Math.PI) a -= TAU; while(a < -Math.PI) a += TAU; return a; }
  // the head follows you on its own — it will turn all the way around if it has to
  function trackHead(g, dt, speed=2, owl=true){
    const cam = C.camPos();
    let rel = wrapA(Math.atan2(cam.x-g.x, cam.z-g.z) - g.yaw);
    if(!owl) rel = clamp(rel, -1.3, 1.3);
    g.headYaw = g.headYaw ?? 0;
    g.headYaw += wrapA(rel - g.headYaw)*Math.min(1, dt*speed);
    const pitch = -Math.atan2(cam.y - g.y, Math.hypot(cam.x-g.x, cam.z-g.z))*0.8;
    g.headPitch = pitch;
    g.monke.turnHead(g.headYaw, g.headTilt || 0, pitch);
    g.monke.setGaze(cam, 1.5);
  }
  function deadArms(g){ g.monke.poseArm(-1, 0, 0.04); g.monke.poseArm(1, 0, 0.04); }
  function groundSpot(cx, cz, needLos=false, y=0.95){
    for(let i = 0; i < 14; i++){
      const k = i*0.35, x = cx + rand(-k, k), z = cz + rand(-k, k);
      if(Math.hypot(x, z) > PH.WORLD_R-2 || inStump(x, z)) continue;
      if(PH.solidAt(x, y, z, 0.45) || PH.solidAt(x, y-0.5, z, 0.3)) continue;
      if(needLos){ const c = C.camPos(); if(!PH.losClear(c.x, c.y, c.z, x, y, z)) continue; }
      return { x, y, z };
    }
    return null;
  }
  // a spot in front of you (a little off to the side, where you'll notice it late)
  function spotAhead(dmin, dmax, spread=0.5){
    const p = P();
    for(let n = 0; n < 8; n++){
      const a = C.camYaw() + rand(-spread, spread)*(1 + n*0.25), d = rand(dmin, dmax)*(1 - n*0.06);
      const s = groundSpot(p.x - Math.sin(a)*d, p.z - Math.cos(a)*d, true, p.y > 4 && n < 4 ? p.y + 0.5 : 0.95);
      if(s) return s;
    }
    return null;
  }
  // returns true if the ghost left. near: walk up to it → it leaves the lobby.
  // unseen: look away and back → it was never there.
  function watchVanish(g, dt, { near=7, unseen=1.4 }={}){
    const p = P(), d = Math.hypot(g.x-p.x, g.z-p.z), sd = g.data;
    const seen = C.isLooking(g.x, g.y, g.z, 0.62);
    if(seen){ sd.seenOnce = true; sd.unseenT = 0; sd.lookT = (sd.lookT || 0) + dt; p.sanity -= 1.2*dt; }
    else sd.unseenT = (sd.unseenT || 0) + dt;
    if(near && d < near){ vanish(g, true); return true; }
    if(unseen && sd.seenOnce && sd.unseenT > unseen){ vanish(g, false); return true; }
    return false;
  }
  function vanish(g, loud){
    if(loud){ A.sfx.lobbyLeave(g.em); A.glitch(g.em); C.caption('*it left the lobby*', '#aaa', 2); }
    endManifest();
  }
  function lagWave(dur=0.7){ C.lag(dur); A.stuckBuzz(dur); }

  // ============================================================
  //  SIGHTING SCENES
  // ============================================================
  const echoing = () => D.typeId === 'echo';
  const SCENES = {
    // standing dead still, staring. The head tilts if you stare back.
    stare: {
      start(g){ const s = spotAhead(13, 24); if(!s) return false; Object.assign(g, s); const p = P();
        g.yaw = Math.atan2(p.x-g.x, p.z-g.z) + rand(-0.8, 0.8); g.data.dur = rand(12, 20); return true; },
      update(g, dt){
        deadArms(g); trackHead(g, dt, 1.1);
        const lt = g.data.lookT || 0;
        if(lt > 2.5) g.headTilt = Math.min(0.6, (g.headTilt || 0) + dt*0.1);
        if(lt > 4.5) g.monke.stretchNeck(Math.min(0.55, (lt-4.5)*0.07));
        watchVanish(g, dt, { near:8, unseen:1.3 });
      },
    },
    // perched somewhere high, crouched, watching
    watcher: {
      ok: () => L.perches && L.perches.length,
      start(g){ const p = P(); const c = L.perches.filter(q => { const d = Math.hypot(q.x-p.x, q.z-p.z); return d > 10 && d < 42; });
        if(!c.length) return false; const q = pick(c); g.x = q.x; g.y = q.y - 0.15; g.z = q.z; g.yaw = rand(0, TAU); g.data.dur = rand(15, 24); return true; },
      update(g, dt){
        g.monke.poseArm(-1, -0.7, 0.3); g.monke.poseArm(1, -0.7, 0.3); g.monke.group.scale.y = 0.8;
        trackHead(g, dt, 0.9);
        watchVanish(g, dt, { near:6, unseen:1.8 });
      },
    },
    // right behind you. It stays behind you as you turn... unless you turn fast.
    behind: {
      start(g){ const p = P(); const s = spotBehind(2.4, 0.2); if(PH.solidAt(s.x, p.y+0.5, s.z, 0.3)) return false;
        g.x = s.x; g.z = s.z; g.y = Math.max(0.95, p.y+0.5); g.yaw = Math.atan2(p.x-g.x, p.z-g.z); g.data.dur = 8;
        A.noise(1.8, { vol:0.3, freq:380, q:0.6, type:'lowpass', em:ensureEm(g, 1.4), attack:0.7 });
        return true; },
      update(g, dt){
        const p = P(); deadArms(g); trackHead(g, dt, 5);
        _v.copy(C.camPos()); g.monke.aimArm(1, _v);
        const yaw = C.camYaw(), tx = p.x + Math.sin(yaw)*2.4, tz = p.z + Math.cos(yaw)*2.4;
        g.x += (tx-g.x)*Math.min(1, dt*1.5); g.z += (tz-g.z)*Math.min(1, dt*1.5); g.y += (Math.max(0.95, p.y+0.5)-g.y)*Math.min(1, dt*3);
        g.yaw = Math.atan2(p.x-g.x, p.z-g.z);
        if(C.isLooking(g.x, g.y, g.z, 0.5)){
          g.data.lookT = (g.data.lookT || 0) + dt;
          if(g.data.lookT > 0.3){ C.glitchScreen(0.15); A.glitch(g.em); p.sanity -= 6; endManifest(); }
        }
      },
    },
    // copies your hands and your movement like a reflection
    mimic: {
      start(g){ const s = spotAhead(9, 13, 0.25); if(!s) return false; Object.assign(g, s); g.data.dur = rand(10, 15); g.data.hist = []; return true; },
      update(g, dt){
        const p = P(); facePlayer(g, 1);
        g.data.hist.push(C.handLocal());
        const h = g.data.hist.length > 14 ? g.data.hist.shift() : null;
        if(h){
          const sc = g.monke.len/0.78;
          for(const [side, hl] of [[1, h[0]], [-1, h[1]]]){
            _v.set(-hl.x*sc, hl.y*sc, hl.z*sc); g.monke.group.localToWorld(_v); g.monke.aimArm(side, _v);
          }
        }
        // mirrored movement: reflect your velocity across the plane between you
        const yaw = C.camYaw(), fx = -Math.sin(yaw), fz = -Math.cos(yaw), vd = p.vx*fx + p.vz*fz;
        g.x += (p.vx - 2*vd*fx)*dt; g.z += (p.vz - 2*vd*fz)*dt;
        g.monke.turnHead(0, 0, -C.camPitch());
        g.monke.setGaze(C.camPos(), 1.5);
        watchVanish(g, dt, { near:4.5, unseen:2.2 });
      },
    },
    // T-pose, floating a little off the ground, slowly turning (a crashed avatar)
    tpose: {
      start(g){ const s = spotAhead(12, 20); if(!s) return false; Object.assign(g, s); g.data.dur = rand(10, 16); g.data.base = g.y; g.yaw = rand(0, TAU); return true; },
      update(g, dt, t){
        g.monke.poseArm(-1, 0, Math.PI/2); g.monke.poseArm(1, 0, Math.PI/2); g.monke.turnHead(0, 0, 0);
        g.y = g.data.base + 0.3 + Math.sin(t*0.6)*0.04; g.yaw += dt*0.22;
        if(Math.random() < dt*0.9) g.data.jit = 0.25;
        if(g.data.jit > 0){ g.data.jit -= dt; g.jx = rand(-0.2, 0.2); g.jz = rand(-0.2, 0.2); } else { g.jx = g.jz = 0; }
        watchVanish(g, dt, { near:7, unseen:2 });
      },
    },
    // the head spins faster and faster
    headspin: {
      start(g){ const s = spotAhead(10, 17); if(!s) return false; Object.assign(g, s); g.data.dur = 7; g.yaw = Math.atan2(P().x-g.x, P().z-g.z); ensureEm(g); return true; },
      update(g, dt){
        deadArms(g); g.data.spin = (g.data.spin || 0) + dt*(3 + g.t*g.t*1.6);
        g.monke.turnHead(g.data.spin, 0, 0);
        if(Math.random() < dt*4) A.staticBurst(0.08, 0.12, g.em);
        watchVanish(g, dt, { near:7, unseen:1.5 });
      },
    },
    // it teleports between the three corners of a triangle around you, in order, faster each lap
    triangle: {
      start(g){ const p = P(), a0 = C.camYaw() + rand(-0.3, 0.3), r = rand(9, 12), pts = [];
        for(let k = 0; k < 3; k++){ const a = a0 + k*TAU/3, q = groundSpot(p.x - Math.sin(a)*r, p.z - Math.cos(a)*r, false); if(!q) return false; pts.push(q); }
        g.data = { pts, k:0, hop:1.6, hopT:1.6, dur:13 }; Object.assign(g, pts[0]); ensureEm(g); return true; },
      update(g, dt){
        const d = g.data, p = P();
        deadArms(g); g.yaw = Math.atan2(p.x-g.x, p.z-g.z); g.monke.turnHead(0, 0.15, -0.1);
        d.hopT -= dt;
        if(d.hopT <= 0){
          d.k = (d.k + 1) % 3; Object.assign(g, d.pts[d.k]);
          d.hop = Math.max(0.35, d.hop*0.8); d.hopT = d.hop;
          A.glitch(g.em); if(d.hop < 0.6) A.staticBurst(0.1, 0.15, g.em);
          if(d.hop <= 0.35 && !d.lagged){ d.lagged = true; lagWave(0.5); }
        }
        if(Math.hypot(g.x-p.x, g.z-p.z) < 4.5){ vanish(g, true); }
      },
    },
    // once you see it, it sinks into the ground — still staring
    sink: {
      start(g){ const s = spotAhead(9, 16); if(!s || s.y > 1) return false; Object.assign(g, s); g.data.dur = 14; g.yaw = Math.atan2(P().x-g.x, P().z-g.z); return true; },
      update(g, dt){
        deadArms(g); trackHead(g, dt, 4);
        if(C.isLooking(g.x, g.y, g.z, 0.6)) g.data.sinking = true;
        if(g.data.sinking) g.y -= dt*0.3;
        if(g.y < -0.7){ endManifest(); return; }
        watchVanish(g, dt, { near:5, unseen:0 });
      },
    },
    // walks like an AI: a perfect glide with frozen limbs, rubber-banding like bad ping
    lagwalk: {
      start(g){ const p = P(), a = C.camYaw(), d = rand(15, 21), side = Math.random() < 0.5 ? -1 : 1;
        const fx = -Math.sin(a), fz = -Math.cos(a), rx = Math.cos(a), rz = -Math.sin(a);
        const s = groundSpot(p.x + fx*d - rx*side*9, p.z + fz*d - rz*side*9, false); if(!s) return false;
        Object.assign(g, s); g.data.vx = rx*side*1.5; g.data.vz = rz*side*1.5; g.data.dur = 13; g.data.freeze = 0; g.yaw = Math.atan2(g.data.vx, g.data.vz); return true; },
      update(g, dt){
        deadArms(g);
        g.data.freeze -= dt;
        if(g.data.freeze > 0) g.frozen = true;
        else { g.frozen = false; if(Math.random() < dt*0.6) g.data.freeze = rand(0.35, 1.1); }
        g.x += g.data.vx*dt; g.z += g.data.vz*dt;
        if(PH.solidAt(g.x + g.data.vx*0.4, g.y, g.z + g.data.vz*0.4, 0.4)){ g.data.vx *= -1; g.data.vz *= -1; g.yaw += Math.PI; }
        if(!g.frozen) trackHead(g, dt, 1.4);
        watchVanish(g, dt, { near:6, unseen:2.5 });
      },
    },

    // ---------------- ghost-specific lore sightings ----------------
    // DAISY09: walks stiffly, frame by frame, along her route and points at you.
    daisyWalk: {
      ok: () => L.daisyPath,
      start(g){ const p = P(), end = L.daisyPath[L.daisyPath.length-1];
        if(Math.hypot(p.x-end.x, p.z-end.z) > 50) return false;
        const s = L.daisyPath[0]; g.x = s.x; g.y = s.y; g.z = s.z; g.data = { i:1, dur:34, step:0, done:false };
        ensureEm(g, 6);
        g.song = echoing() ? A.makeSong('rabbit', g.em, { pitch:1.5, vol:0.18, timbre:'box', warble:0.1 }) : A.makeSong('daisy', g.em, { pitch:0.96, vol:0.32, warble:0.9 });
        return true; },
      update(g, dt, t){
        const d = g.data, path = L.daisyPath, p = P();
        if(!echoing() && Math.random() < 0.08) g.monke.setTrueColor(new THREE.Color().setHSL((t*0.3)%1, 0.7, 0.75));
        if(!d.done){
          d.step += dt;
          if(d.step > 0.2){
            const q = path[d.i];
            const left = moveToward(g, q.x, q.y, q.z, 1.5, d.step);
            g.yaw = Math.atan2(q.x-g.x, q.z-g.z);
            g.monke.walkCycle(Math.floor(t*5)*1.4, 0.55);
            if(left < 0.3){ d.i++; if(d.i >= path.length) d.done = true; }
            d.step = 0;
          }
          trackHead(g, dt, 1.5);
        } else {
          facePlayer(g, dt*0.8); deadArms(g);
          _v.copy(C.camPos()); g.monke.aimArm(1, _v);      // pointing at you
          trackHead(g, dt, 3);
          if(!d.pointed){ d.pointed = true; C.caption('...she is pointing at you.', '#ff9ee8', 3); }
        }
        if(Math.hypot(g.x-p.x, g.z-p.z) < 5){
          _v.copy(C.camPos()); _v.y -= 0.35; g.monke.aimArm(1, _v); g.monke.aimArm(-1, _v);   // reaching for your neck
          d.reach = (d.reach || 0) + dt;
          if(d.reach > 0.6){ C.glitchScreen(0.3); p.sanity -= 8; vanish(g, true); }
        }
      },
    },
    // PBBV: walks his route, stops at the siren to make his hand sign, then paces the bridge.
    pbbvRoute: {
      ok: () => L.pbbvPath && L.bridge,
      start(g){ const p = P(), s = L.pbbvPath[0]; if(Math.hypot(p.x-L.bridge.x0, p.z-L.bridge.z) > 55 || Math.hypot(p.x-s.x, p.z-s.z) < 16) return false;
        g.x = s.x; g.y = s.y; g.z = s.z; g.data = { i:1, dur:60, pause:0, pace:0, sayT:2 }; ensureEm(g, 6); return true; },
      update(g, dt, t){
        const d = g.data, path = L.pbbvPath, p = P();
        d.sayT -= dt;
        if(d.sayT <= 0){ d.sayT = rand(5, 8); A.robotSyllables(4, g.em, { base:62, vol:0.55, gap:0.55, rasp:true }); A.staticBurst(1.2, 0.18, g.em); }
        if(d.pause > 0){
          d.pause -= dt;
          facePlayer(g, dt*0.6);
          _v.set(g.x + Math.sin(g.yaw)*0.75, g.y - 0.15, g.z + Math.cos(g.yaw)*0.75);   // the hand triangle
          g.monke.aimArm(-1, _v); g.monke.aimArm(1, _v);
          trackHead(g, dt, 1.2, false);
        } else if(d.i < path.length){
          const q = path[d.i];
          const left = moveToward(g, q.x, q.y, q.z, 2.2, dt);
          g.yaw = Math.atan2(q.x-g.x, q.z-g.z); g.monke.walkCycle(t*7, 0.7); g.monke.turnHead(0, 0, 0);
          if(left < 0.25){ if(q.pause) d.pause = q.pause; d.i++; }
        } else {
          // pacing back and forth, waiting for someone
          const b = L.bridge, tx = d.pace ? b.x1 : b.x0;
          const left = moveToward(g, tx, b.y, b.z, 1.6, dt);
          g.yaw = Math.atan2(tx-g.x, 0.0001); g.monke.walkCycle(t*6, 0.6); g.monke.turnHead(0, 0, 0);
          if(left < 0.2) d.pace = 1 - d.pace;
        }
        const dd = Math.hypot(g.x-p.x, g.z-p.z) + Math.abs(g.y-p.y);
        if(dd < 6){ d.stop = (d.stop || 0) + dt; d.pause = Math.max(d.pause, 0.1); if(d.stop > 1.2) vanish(g, true); }
        if(dd < 18 && !d.said){ d.said = true; A.speak('P B B V', { pitch:0.01, rate:0.4, volume:0.6 }); }
      },
    },
    // J3VU: perfectly still, and closer every time you look away. Then your color isn't yours.
    j3vuBlink: {
      start(g){ const p = P(); let s = null;
        if(L.tutorialEdge && Math.hypot(p.x-L.tutorialEdge.x, p.z-L.tutorialEdge.z) < 45) s = groundSpot(L.tutorialEdge.x, L.tutorialEdge.z, false);
        if(!s) s = spotAhead(22, 30, 0.4); if(!s) return false;
        Object.assign(g, s); g.data.dur = 30; g.yaw = Math.atan2(p.x-g.x, p.z-g.z); ensureEm(g, 6);
        if(!echoing()) setTimeout(() => { if(D.g && D.g.mode === 'manifest') A.speak('I just want to be heard. I am not P B B V. I am J 3 V U.', { pitch:0.01, rate:0.7, volume:0.75 }); }, 1500);
        return true; },
      update(g, dt){
        const p = P(), d = g.data; deadArms(g); trackHead(g, dt, 6, false);
        const seen = C.isLooking(g.x, g.y, g.z, 0.65);
        if(seen) d.hidden = 0; else d.hidden = (d.hidden || 0) + dt;
        if(d.hidden > 0.3){
          d.hidden = -0.6;
          const k = 0.35; const nx = g.x + (p.x-g.x)*k, nz = g.z + (p.z-g.z)*k;
          if(!PH.solidAt(nx, g.y, nz, 0.4)){ g.x = nx; g.z = nz; g.yaw = Math.atan2(p.x-g.x, p.z-g.z); }
        }
        if(Math.hypot(g.x-p.x, g.z-p.z) < 4.5){
          if(!echoing()) C.setPlayerColor([0, 9, 0], 9);
          C.glitchScreen(0.4); lagWave(0.5); p.sanity -= 8; vanish(g, true);
        }
      },
    },
    // BANSHEE: faces away. Get close and her head turns all the way around. Keep looking and she screams.
    bansheeBack: {
      start(g){ const p = P(); let s = null;
        if(D.inGhostRoom(p.x, p.y, p.z) || Math.hypot(p.x-D.room.x, p.z-D.room.z) < 30) s = roomPoint();
        if(!s || PH.solidAt(s.x, s.y, s.z, 0.4)) s = spotAhead(13, 19); if(!s) return false;
        Object.assign(g, s); g.yaw = Math.atan2(g.x-p.x, g.z-p.z); g.data.dur = 30; g.headYaw = 0; ensureEm(g, 5); return true; },
      update(g, dt){
        const p = P(), d = g.data, dist = Math.hypot(g.x-p.x, g.z-p.z);
        deadArms(g);
        const seen = C.isLooking(g.x, g.y, g.z, 0.6);
        if(!d.turning && dist < 14 && seen){ d.turning = true; A.grind(g.em); }
        if(d.turning){
          trackHead(g, dt, 0.9);
          if(!d.doxxed && Math.abs(wrapA(g.headYaw)) > 2.4){ d.doxxed = true; if(!echoing()) doxx(); }
          if(seen) d.lookT = (d.lookT || 0) + dt;
          if(d.lookT > 3.2 && !d.screamed){ d.screamed = true; d.lunge = 0.35; A.shriek(g.em, 1.3); C.glitchScreen(0.6); p.sanity -= 12; C.caption('An ear-piercing scream!', '#fff', 2.5); }
        } else g.monke.turnHead(0, 0, 0);
        if(d.lunge > 0){ d.lunge -= dt; moveToward(g, p.x, g.y, p.z, 14, dt); if(d.lunge <= 0) endManifest(); }
        if(dist < 2.5) vanish(g, true);
      },
    },
    // WARNING BOT: standing in YOUR safe room, facing the wall, arms out at right angles.
    warningStand: {
      start(g){ const p = P(), S = L.stump; if(Math.hypot(p.x-S.x, p.z-S.z) > 45) return false;
        g.x = S.x - 3.6; g.y = 0.95; g.z = S.z + rand(-1, 1); g.yaw = -Math.PI/2; g.data.dur = 32; g.headYaw = 0; ensureEm(g, 7);
        A.eas(g.em, 2); setTimeout(() => { if(D.g && D.g.mode === 'manifest' && !echoing()) A.speak('This is an official warning. This lobby has been flagged. Do not interfere.', { pitch:0.5, rate:0.85, volume:0.7 }); }, 6200);
        return true; },
      update(g, dt){
        const p = P(), d = g.data;
        g.monke.poseArm(-1, -Math.PI/2, 0.05); g.monke.poseArm(1, -Math.PI/2, 0.05);
        const inside = inStump(p.x, p.z) && p.y < L.stump.h;
        if(inside && !d.snapped){ d.snapped = true; trackHead(g, 1, 99); A.glitch(g.em); }      // the head SNAPS to you
        else if(d.snapped) trackHead(g, dt, 8);
        else g.monke.turnHead(0, 0, 0);
        if(Math.hypot(g.x-p.x, g.z-p.z) < 2.2) vanish(g, true);
      },
    },
    // TIPTOE: crashes your game. When it comes back... it's right in front of you.
    tiptoeCrash: {
      ok: () => !D.hunting && D.crashCool <= 0,
      start(g){ D.crashCool = 150; g.data.dur = 99; g.data.wait = true; show(g, false);
        C.crash(() => {
          const p = P(), yaw = C.camYaw();
          g.x = p.x - Math.sin(yaw)*2.3; g.z = p.z - Math.cos(yaw)*2.3; g.y = Math.max(0.95, p.y+0.6);
          if(PH.solidAt(g.x, g.y, g.z, 0.3)){ const s = spotAhead(4, 6, 0.2); if(s) Object.assign(g, s); }
          g.yaw = Math.atan2(p.x-g.x, p.z-g.z); g.headTilt = 0.5; g.data.wait = false; g.data.dur = g.t + 1.6;
          show(g, true); ensureEm(g, 2);
          if(!echoing()) g.song = A.makeSong('tiptoe', g.em, { pitch:2, vol:0.16, timbre:'box', warble:0.25, loop:false });
          P().sanity -= 10;
        });
        return true; },
      update(g, dt){ if(g.data.wait){ show(g, false); g.t = 0; return; } deadArms(g); trackHead(g, dt, 8); g.monke.stretchArms(1.35); },
    },
    // STATUE: never moves while seen.
    statueCreep: {
      start(g){ let s = null; for(let n = 0; n < 10 && !s; n++){ const b = spotBehind(rand(4, 8), 0.9); s = groundSpot(b.x, b.z, false); }
        if(!s) return false; Object.assign(g, s); g.data.dur = 10; ensureEm(g); A.grind(g.em); return true; },
      update(g, dt){
        const p = P(), looking = C.isLooking(g.x, g.y, g.z, 0.55);
        if(looking) g.data.looked = (g.data.looked || 0) + dt;
        if(!looking && Math.random() < dt*0.8){ const k = 0.3; g.x += (p.x-g.x)*k; g.z += (p.z-g.z)*k; A.grind(g.em); }
        if(g.data.looked > 1.8){ endManifest(); return; }
        facePlayer(g, 1); deadArms(g); g.monke.turnHead(0, 0.15, 0);
      },
    },
    // RUN: sprints across, stops dead, turns its head to you... then goes.
    runCross: {
      start(g){ const p = P(), a = C.camYaw() + rand(-0.3, 0.3), dd = rand(18, 25), fx = -Math.sin(a), fz = -Math.cos(a);
        const s = groundSpot(p.x + fx*dd - fz*12, p.z + fz*dd + fx*12, false); if(!s) return false;
        Object.assign(g, s); g.data.vx = fz*9.5; g.data.vz = -fx*9.5; g.data.dur = 5; g.yaw = Math.atan2(g.data.vx, g.data.vz); ensureEm(g, 5);
        g.song = echoing() ? A.makeSong('rabbit', g.em, { pitch:1.5, vol:0.2, timbre:'box', warble:0.1 }) : A.makeSong('rabbit', g.em, { pitch:1, vol:0.3, warble:0.4 });
        return true; },
      update(g, dt, t){
        const d = g.data;
        if(g.t > 1.1 && g.t < 2.3){ deadArms(g); trackHead(g, dt, 10); }
        else { g.x += d.vx*dt; g.z += d.vz*dt; g.monke.walkCycle(t*15, 1.1); g.monke.turnHead(0, 0, 0); g.headYaw = 0;
          if(Math.sin(t*15) * Math.sin((t-dt)*15) < 0) A.sfx.ghostTap(g.em); }
        if(PH.solidAt(g.x, g.y, g.z, 0.3)) endManifest();
      },
    },
    // ECHO: in the mirror, right behind you, waving.
    echoMirror: {
      ok: () => C.nearMirror(),
      start(g){ const s = spotBehind(1.6, 0.05); g.x = s.x; g.z = s.z; g.y = 0.95; g.data.dur = 8; g.data.mirror = true;
        g.monke.group.traverse(o => o.layers.set(2)); ensureEm(g, 2);
        g.song = A.makeSong('rabbit', g.em, { pitch:1.5, vol:0.2, timbre:'box', warble:0.1 }); return true; },
      update(g, dt, t){
        const p = P(), yaw = C.camYaw();
        g.x += (p.x + Math.sin(yaw)*1.6 - g.x)*Math.min(1, dt*3); g.z += (p.z + Math.cos(yaw)*1.6 - g.z)*Math.min(1, dt*3);
        facePlayer(g, 1); trackHead(g, dt, 4);
        g.monke.poseArm(1, -2.4 + Math.sin(t*6)*0.4, 0.4);
        if(!C.nearMirror()) endManifest();
      },
    },
  };
  const SCENE_WEIGHTS = {
    daisy:   { daisyWalk:5, stare:2, lagwalk:2, behind:1, headspin:1, watcher:1 },
    pbbv:    { pbbvRoute:5, stare:2, watcher:2, behind:1, mimic:1, triangle:1 },
    j3vu:    { j3vuBlink:5, triangle:3, lagwalk:2, stare:1, tpose:1 },
    banshee: { bansheeBack:5, behind:2, stare:1, sink:2 },
    warning: { warningStand:5, tpose:3, stare:1, lagwalk:1 },
    tiptoe:  { tiptoeCrash:3, stare:2, behind:2, sink:1, watcher:1, lagwalk:1 },
    statue:  { statueCreep:5, triangle:3, stare:2, watcher:2 },
    echo:    { echoMirror:6, mimic:5, daisyWalk:1, pbbvRoute:1, j3vuBlink:1, bansheeBack:1, headspin:1 },
    run:     { runCross:5, watcher:2, stare:1, headspin:1, triangle:1 },
  };

  function startManifest(force=null){
    const g = D.g;
    const w = { ...SCENE_WEIGHTS[D.typeId] };
    let order = [];
    if(force) order = [force];
    else {
      const entries = Object.entries(w).filter(([k]) => !SCENES[k].ok || SCENES[k].ok());
      for(let n = 0; n < 4 && entries.length; n++){
        const tot = entries.reduce((s, e) => s + e[1], 0); let r = Math.random()*tot, i = 0;
        while(r > entries[i][1]){ r -= entries[i][1]; i++; }
        order.push(entries[i][0]); entries.splice(i, 1);
      }
      order.push('stare', 'watcher', 'behind');
    }
    for(const name of order){
      g.data = {}; g.t = 0; g.mode = 'manifest'; g.scene = name;
      g.headYaw = 0; g.headTilt = 0; g.frozen = false; g.jx = g.jz = 0;
      const sx = g.x, sy = g.y, sz = g.z;
      if(SCENES[name].start(g)){
        if(g.data.dur === undefined) g.data.dur = 12;
        show(g, name !== 'tiptoeCrash'); place(g);
        ensureEm(g);
        if(name !== 'behind' && name !== 'echoMirror' && name !== 'tiptoeCrash') A.glitch(g.em);
        if(Math.random() < 0.2 && name !== 'tiptoeCrash') lagWave(rand(0.3, 0.7));
        if(D.typeId === 'pbbv' && Math.random() < 0.35) setTimeout(() => C.flashLoad && C.flashLoad(0.18), 400);
        return name;
      }
      g.x = sx; g.y = sy; g.z = sz;
    }
    g.mode = 'roam';
    return null;
  }
  function updateManifest(dt, t){
    const g = D.g, d = g.data;
    g.t += dt;
    SCENES[g.scene].update(g, dt, t);
    if(g.mode !== 'manifest') return;
    // spirit-box answers with a nod / shake while you look at it
    if(d.nod){
      d.nod.t += dt;
      const s = Math.sin(d.nod.t*7)*Math.max(0, 1 - d.nod.t/1.8);
      g.monke.turnHead((g.headYaw || 0) + (d.nod.yes ? 0 : s*0.55), g.headTilt || 0, (g.headPitch || 0) + (d.nod.yes ? s*0.4 : 0));
      if(d.nod.t > 1.8) d.nod = null;
    }
    // sightings: it looks like a normal player in its real colour (that's the wrong part), with a
    // faint glow in the eyes and a rare one-frame drop to black. RUN is always a black shape.
    if(!d.mirror){
      const dark = D.typeId === 'run' || Math.random() < 0.012;
      g.monke.setSilhouette(dark);
      g.monke.setEyeGlow(D.typeId === 'run' || dark ? (EYE[D.typeId] ?? 0xffffff) : null, 0.8);
      garbleName(g, dt);
    }
    if(g.scene !== 'tiptoeCrash' || !d.wait) g.monke.group.visible = d.mirror ? true : Math.random() > 0.015;
    if(g.song) g.song.tick();
    place(g);
    if(g.t > d.dur) endManifest();
  }
  function endManifest(){
    const g = D.g;
    if(g.mode !== 'manifest') return;
    stopSong(g);
    g.monke.group.traverse(o => o.layers.set(0));
    show(g, false);
    g.monke.resetPose(); g.monke.setEyeGlow(null);
    g.monke.setTrueColor(D.type.color);
    g.headYaw = 0; g.headTilt = 0; g.frozen = false; g.jx = g.jz = 0;
    g.mode = 'roam';
    const rp = roomPoint(); g.x = rp.x; g.y = rp.y; g.z = rp.z;
  }
  // Banshee: yells your name and where you are
  function doxx(){
    const p = P(), nm = C.playerName(), area = L.areaAt(p.x, p.y, p.z).name.replace(/^THE /, '');
    A.speak(`${nm}. ${area}.`, { pitch:1.7, rate:0.55, volume:0.55 });
    C.caption(`A voice screams: "${nm}... ${area}..."`, '#ffffff', 3.5);
    p.sanity -= 5;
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
    // big maps: never start further than ~22m away (it would never arrive)
    else if(Math.hypot(g.x-p.x, g.z-p.z) > 24){
      for(let n = 0; n < 10; n++){ const b = spotBehind(rand(16, 22), 1.6), q = groundSpot(b.x, b.z, false); if(q){ Object.assign(g, q); break; } }
    }
    ensureEm(g, 5);
    D.hunting = true;
    const mimic = pick(['daisy', 'j3vu', 'run']);
    g.data = { dur:D.final ? 26 : 22 + D.awareness*0.12, lastX:p.x, lastY:p.y, lastZ:p.z, losT:0, blinkT:2.5, sayT:1, stepAcc:0, shriekT:0, mimic };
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
    g.frozen = false; g.monke.resetPose(); g.monke.setEyeGlow(null); g.headYaw = 0;
    g.mode = 'roam'; D.hunting = false;
    D.huntCooldown = D.final ? 9 : 25;
    g.monke.setSilhouette(true);
    if(g.em){ g.em.panner.refDistance = 4; g.em.panner.rolloffFactor = 1; }
    const rp = roomPoint(); g.x = rp.x; g.y = rp.y; g.z = rp.z;
    if(D.final) D.warning = 11;    // it never stops now — but you get a few seconds to run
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

    // looks: a flickering shadow figure with glowing eyes; real colors bleed through
    d.blinkVis = (d.blinkVis ?? 0.3) - dt;
    if(d.blinkVis <= 0){ d.shown = !d.shown || beh === 'statue'; d.blinkVis = d.shown ? rand(0.15, 0.7) : rand(0.05, 0.18); }
    g.monke.group.visible = d.shown !== false;
    shadowLook(g, dt, 0.22);
    const aiWalk = beh === 'j3vu' || beh === 'warning';
    if(beh === 'statue'){ facePlayer(g, 1); deadArms(g); }
    else if(aiWalk){
      facePlayer(g, dt*4);
      if(beh === 'warning'){ g.monke.poseArm(-1, -Math.PI/2, 0.05); g.monke.poseArm(1, -Math.PI/2, 0.05); }
      else { deadArms(g); _v.copy(C.camPos()); g.monke.aimArm(1, _v); }
    } else {
      facePlayer(g, dt*6); g.monke.walkCycle(t*9, 0.9);
      // you hear its hands hit the ground (except Tiptoe)
      if(beh !== 'tiptoe' && Math.sin(t*9)*Math.sin((t-dt)*9) < 0) A.sfx.ghostTap(g.em, C.surfaceAt(g.x, g.y, g.z));
    }
    trackHead(g, dt, 8);
    // rubber-banding
    d.stutterT = (d.stutterT ?? rand(1, 2.5)) - dt;
    if(d.stutterT <= 0){ g.frozen = !g.frozen; d.stutterT = g.frozen ? rand(0.15, 0.35) : rand(1.0, 2.6); }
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
        Object.assign(l, { state:'chase', x:s.x, y:6, z:s.z, t:0 });
        l.em = A.makeEmitter(4, 1);
        l.monke.group.visible = true;
        A.sfx.drone(l.em, 5); A.sfx.bones(l.em);
        C.caption('*bones clattering* — you stood still too long. LUCY is coming.', '#f3ead2', 4);
      }
      return;
    }
    l.t += dt;
    // Lucy flies — she swoops in from above
    const dh = Math.hypot(p.x-l.x, p.z-l.z);
    moveToward(l, p.x, p.y + Math.min(4, dh*0.25), p.z, 5.6, dt);
    facePlayer(l, 1);
    l.monke.poseArm(-1, -1.3 + Math.sin(l.t*3)*0.15, 0.25); l.monke.poseArm(1, -1.3 + Math.sin(l.t*3+1)*0.15, 0.25);
    l.monke.group.rotation.x = 0.35;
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
          D.manifestT = rand(28, 50);
          if(!inSt) startManifest();
          else if(D.typeId === 'echo' && C.nearMirror()) startManifest('echoMirror');
          else D.manifestT = rand(6, 12);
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
          if(D.typeId === 'banshee') setTimeout(doxx, 1100);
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

    // lobby lag waves while it's close
    D.crashCool -= dt;
    D.lagT -= dt;
    if(D.lagT <= 0){ D.lagT = rand(25, 50); if((D.hunting && dist3(g) < 20) || (g.mode === 'manifest' && dist3(g) < 25)) lagWave(rand(0.4, 1.0)); }
    // dead silence when something is near
    let hushT = 0;
    if(g.mode === 'manifest') hushT = clamp(1.3 - dist3(g)/25, 0, 1);
    if(D.hunting) hushT = Math.max(hushT, 0.5);
    if(D.warning) hushT = 1;
    D.hush += (hushT - D.hush)*Math.min(1, dt*1.5);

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
  D._startManifest = (name) => startManifest(name);
  D.SCENES = SCENES;
  D._beginWarning = () => beginWarning();
  D._startHunt = () => startHunt();
  D._siren = () => sirenBroadcast();
  D._interact = () => interact();
  return D;
}
