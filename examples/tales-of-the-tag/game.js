// ============================================================
//  TALES OF THE TAG — main game
// ============================================================
import * as THREE from 'three';
import * as PH from './physics.js';
import * as A from './audio.js';
import { buildWorld } from './world.js';
import { buildCanyons } from './canyons.js';
import { makeMonke, buildHandMesh, gtColor, furTex } from './monke.js';
import { createDirector } from './ghosts.js';
import { GHOST_TYPES, GHOST_IDS, EVIDENCE, EV, DIFFICULTY } from './ghostdata.js';
import { createEquipment, ITEMS } from './equipment.js';
import { TAPES } from './lore.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TAU = Math.PI*2;

// ---------- renderer / scene / camera ----------
const renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
$('game').appendChild(renderer.domElement);
const canvas = renderer.domElement;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(78, window.innerWidth/window.innerHeight, 0.05, 900);
camera.rotation.order = 'YXZ';
camera.layers.enable(3);          // layer 3 = first-person hands (main camera only)
scene.add(camera);

const MAP = new URLSearchParams(location.search).get('map') === 'canyon' ? 'canyon' : 'forest';
const world = MAP === 'canyon' ? buildCanyons(scene) : buildWorld(scene);
A.setAmbienceMode(MAP);
const L = world.landmarks;

// ---------- player ----------
const R_BODY = 0.4, EYE = 0.36;
const player = {
  x:0, y:R_BODY, z:0, vx:0, vy:0, vz:0, yaw:0, pitch:0,
  grounded:false, gnx:0, gny:1, gnz:0, mat:'grass', airT:0,
  stamina:1, charge:0, crouch:0, invuln:0, sanity:100, lives:3,
  armVx:0, armVy:0, armVz:0, gait:0, gaitSide:1, bob:0,
  name:'MONKE', code:[5,3,2],
};

const furMat = new THREE.MeshLambertMaterial({ color:gtColor(...player.code), map:furTex, flatShading:true, emissive:gtColor(...player.code).multiplyScalar(0.28) });

// body (only visible in the mirror — layer 1)
const body = makeMonke({ color:gtColor(...player.code), name:player.name });
function setLayer(obj, l){ obj.traverse(o => { o.layers.set(l); }); }
setLayer(body.group, 1);
body.group.scale.setScalar(0.72);
body.group.traverse(o => o.castShadow = false);
scene.add(body.group);

// ---------- first-person hands ----------
function makeHandRig(side){
  const g = new THREE.Group();
  const hand = buildHandMesh(furMat, 1.15, side);
  g.add(hand);
  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 1, 7), furMat);
  scene.add(g, forearm);
  setLayer(g, 3); setLayer(forearm, 3);
  return {
    side, group:g, forearm,
    held:false, anchored:false,
    anchor:new THREE.Vector3(), normal:new THREE.Vector3(0,1,0), mat:'grass',
    local:new THREE.Vector3(), world:new THREE.Vector3(), target:new THREE.Vector3(),
    planted:false, plantPos:new THREE.Vector3(), slap:0,
  };
}
const hands = [makeHandRig(-1), makeHandRig(1)];
const handBySide = s => s < 0 ? hands[0] : hands[1];

// yaw frame helpers
const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(0,1,0);
function yawFrame(){
  _f.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  _r.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
}
function shoulder(side, out){ yawFrame(); return out.set(player.x + _r.x*side*0.22, player.y + 0.1, player.z + _r.z*side*0.22); }
function fromLocal(l, out){ yawFrame(); return out.set(_r.x*l.x + _f.x*l.z, l.y, _r.z*l.x + _f.z*l.z); }
function toLocal(v, out){ yawFrame(); return out.set(v.x*_r.x + v.z*_r.z, v.y, v.x*_f.x + v.z*_f.z); }

const _s = new THREE.Vector3(), _o = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3();

function grab(side){
  if(state !== 'play') return;
  const rig = handBySide(side);
  if(rig.held) return;
  rig.held = true;
  shoulder(side, _s);
  yawFrame();
  // 1) something solid in front (trees, walls, rocks) → climb
  _p.set(_s.x + _f.x*0.55 + _r.x*side*0.12, _s.y + 0.05, _s.z + _f.z*0.55 + _r.z*side*0.12);
  let hit = PH.nearestSurface(_p.x, _p.y, _p.z, 0.6);
  if(hit && hit.ny > 0.5) hit = null;
  // 2) otherwise the ground / floor in front and below
  if(!hit){
    _p.set(_s.x + _f.x*0.45 + _r.x*side*0.14, _s.y - 0.45, _s.z + _f.z*0.45 + _r.z*side*0.14);
    hit = PH.nearestSurface(_p.x, _p.y, _p.z, 0.9);
  }
  if(hit && Math.hypot(hit.x-_s.x, hit.y-_s.y, hit.z-_s.z) < 1.2){
    anchorHand(rig, hit);
  } else {
    rig.anchored = false;
    toLocal(_d.subVectors(_p, _s), rig.local);
  }
}
function anchorHand(rig, hit){
  rig.anchored = true;
  rig.anchor.set(hit.x + hit.nx*0.045, hit.y + hit.ny*0.045, hit.z + hit.nz*0.045);
  rig.normal.set(hit.nx, hit.ny, hit.nz);
  rig.mat = hit.mat;
  shoulder(rig.side, _s);
  toLocal(_d.subVectors(rig.anchor, _s), rig.local);
  const sp = Math.hypot(player.vx, player.vy, player.vz);
  A.tap(hit.mat, 0.45 + sp*0.08);
  rig.slap = 0.12;
  if(!seenArmHint){ seenArmHint = true; }
}
function release(side, slipped=false){
  const rig = handBySide(side);
  if(!rig.held) return;
  const wasAnchored = rig.anchored;
  rig.held = false; rig.anchored = false;
  if(wasAnchored && !hands.some(h => h.anchored)){
    // FLING — keep the momentum of your push
    let vx = player.armVx*1.15, vy = player.armVy*1.15, vz = player.armVz*1.15;
    const sp = Math.hypot(vx, vy, vz), cap = 11;
    if(sp > cap){ vx *= cap/sp; vy *= cap/sp; vz *= cap/sp; }
    player.vx = vx; player.vy = vy; player.vz = vz;
    if(sp > 4) A.sfx.whoosh(Math.min(1.5, sp/8));
    if(slipped && sp > 2) caption('your hand slipped!', '#ccc', 1.2);
  }
}

// ---------- tapes & bananas ----------
const tapeGroup = new THREE.Group(); scene.add(tapeGroup);
function glowTexture(){
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32,32,0,32,32,32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.3, 'rgba(255,255,255,0.5)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const glowTex = glowTexture();
function makeTapeMesh(){
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.27, 0.07), new THREE.MeshLambertMaterial({ color:0x1d1d22, flatShading:true }));
  g.add(shell);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.12), new THREE.MeshBasicMaterial({ color:0xf3e6c4 }));
  label.position.set(0, 0.05, 0.036); g.add(label);
  const label2 = label.clone(); label2.rotation.y = Math.PI; label2.position.z = -0.036; g.add(label2);
  for(const x of [-0.09, 0.09]) for(const z of [0.037, -0.037]){
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.01, 8), new THREE.MeshBasicMaterial({ color:0x111111 }));
    reel.rotation.x = Math.PI/2; reel.position.set(x, -0.04, z); g.add(reel);
  }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map:glowTex, color:0xc89bff, transparent:true, blending:THREE.AdditiveBlending, depthWrite:false }));
  glow.scale.set(1.6, 1.6, 1); g.add(glow);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3, 14, 8, 1, true),
    new THREE.MeshBasicMaterial({ color:0xb07bff, transparent:true, opacity:0.18, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide }));
  beam.position.y = 7; g.add(beam);
  g.userData.beam = beam; g.userData.glow = glow;
  return g;
}
let tapes = [];
const bananaMat = new THREE.MeshLambertMaterial({ color:0xf5d43a, flatShading:true });
let bananas = [];
function makeBanana(){
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 5, 8, Math.PI*0.75), bananaMat);
  m.rotation.z = Math.PI*0.6; g.add(m);
  const tip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.03), new THREE.MeshLambertMaterial({ color:0x4a3a1a }));
  tip.position.set(-0.13, 0.1, 0); g.add(tip);
  g.traverse(o => o.castShadow = true);
  return g;
}

// ---------- mirror (planar reflection) ----------
const M = L.mirror;
const mirrorRT = new THREE.WebGLRenderTarget(512, 640, { samples:4 });
const mirrorCam = new THREE.PerspectiveCamera();
mirrorCam.layers.set(0); mirrorCam.layers.enable(1); mirrorCam.layers.enable(2);
const textureMatrix = new THREE.Matrix4();
const mirrorMat = new THREE.ShaderMaterial({
  uniforms:{ tDiffuse:{ value:mirrorRT.texture }, textureMatrix:{ value:textureMatrix }, glow:{ value:0 }, time:{ value:0 } },
  vertexShader:`uniform mat4 textureMatrix; varying vec4 vUv; varying vec2 vUv2;
    void main(){ vUv = textureMatrix*vec4(position,1.0); vUv2 = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader:`uniform sampler2D tDiffuse; uniform float glow; uniform float time; varying vec4 vUv; varying vec2 vUv2;
    void main(){
      vec3 col = texture2DProj(tDiffuse, vUv).rgb*0.9 + vec3(0.015,0.02,0.03);
      float d = length(vUv2-0.5);
      float swirl = 0.5+0.5*sin(time*3.0 - d*22.0 + atan(vUv2.y-0.5, vUv2.x-0.5)*3.0);
      col = mix(col, vec3(0.55,0.3,1.0)*(0.6+swirl) , glow*0.6*(1.0-d));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const mirrorMesh = new THREE.Mesh(new THREE.PlaneGeometry(M.w, M.h), mirrorMat);
mirrorMesh.position.set(M.x, M.y, M.z);
mirrorMesh.rotation.y = -Math.PI/2;   // faces -X, into the stump
scene.add(mirrorMesh);
const _mp = new THREE.Vector3(), _cp = new THREE.Vector3(), _n = new THREE.Vector3(), _rot = new THREE.Matrix4(),
      _look = new THREE.Vector3(), _tgt = new THREE.Vector3(), _view = new THREE.Vector3(), _plane = new THREE.Plane(),
      _clip = new THREE.Vector4(), _q4 = new THREE.Vector4();
function renderMirror(){
  if(Math.hypot(player.x-M.x, player.z-M.z) > 15) return;
  mirrorMesh.updateMatrixWorld();
  _mp.setFromMatrixPosition(mirrorMesh.matrixWorld);
  _cp.setFromMatrixPosition(camera.matrixWorld);
  _rot.extractRotation(mirrorMesh.matrixWorld);
  _n.set(0, 0, 1).applyMatrix4(_rot);
  _view.subVectors(_mp, _cp);
  if(_view.dot(_n) > 0) return;
  _view.reflect(_n).negate().add(_mp);
  _rot.extractRotation(camera.matrixWorld);
  _look.set(0, 0, -1).applyMatrix4(_rot).add(_cp);
  _tgt.subVectors(_mp, _look).reflect(_n).negate().add(_mp);
  mirrorCam.position.copy(_view);
  mirrorCam.up.set(0, 1, 0).applyMatrix4(_rot).reflect(_n);
  mirrorCam.lookAt(_tgt);
  mirrorCam.far = camera.far;
  mirrorCam.updateMatrixWorld();
  mirrorCam.projectionMatrix.copy(camera.projectionMatrix);
  textureMatrix.set(0.5,0,0,0.5, 0,0.5,0,0.5, 0,0,0.5,0.5, 0,0,0,1);
  textureMatrix.multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse).multiply(mirrorMesh.matrixWorld);
  // oblique near plane = mirror plane (so the wall behind it doesn't show)
  _plane.setFromNormalAndCoplanarPoint(_n, _mp).applyMatrix4(mirrorCam.matrixWorldInverse);
  _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
  const pm = mirrorCam.projectionMatrix.elements;
  _q4.x = (Math.sign(_clip.x) + pm[8]) / pm[0];
  _q4.y = (Math.sign(_clip.y) + pm[9]) / pm[5];
  _q4.z = -1.0;
  _q4.w = (1.0 + pm[10]) / pm[14];
  _clip.multiplyScalar(2.0 / _clip.dot(_q4));
  pm[2] = _clip.x; pm[6] = _clip.y; pm[10] = _clip.z + 1.0 - 0.003; pm[14] = _clip.w;
  mirrorMesh.visible = false;
  const prevAuto = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(mirrorRT);
  renderer.clear();
  renderer.render(scene, mirrorCam);
  renderer.setRenderTarget(null);
  renderer.shadowMap.autoUpdate = prevAuto;
  mirrorMesh.visible = true;
}

// ---------- HUD ----------
let captionT = 0;
function caption(text, color='#fff', dur=3){
  const c = $('caption'); c.textContent = text; c.style.color = color; c.style.opacity = '1';
  captionT = dur;
}
let glitchT = 0;
function glitchScreen(d){ glitchT = Math.max(glitchT, d); }
const ROOM = 'GHOST';
function redrawLeaderboard(){
  const me = { name:player.name, color:'#'+gtColor(...player.code).getHexString() };
  let entries = [me];
  if(lbGlitch){
    // an unknown, garbled name joins — PBBV erases everyone else
    const garble = () => Array.from({ length:4 + Math.floor(Math.random()*4) }, () => '#?@!%&*0123456789ABCDEFGHJKMNPQRSTVWXZ'[Math.floor(Math.random()*37)]).join('');
    const real = GHOST_TYPES[director.typeId].name.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    const ghostEntry = { name:Math.random() < 0.12 ? real : garble(), color:'#'+GHOST_TYPES[director.typeId].color.getHexString() };
    const present = (T % 7) < 4.6;                        // in the lobby... gone... back again
    if(present !== lbPresent){ lbPresent = present; const em = A.makeEmitter(6, 0.8); em.setPos(L.stump.x, 2, L.stump.z); (present ? A.sfx.lobbyJoin : A.sfx.lobbyLeave)(em); setTimeout(() => em.dispose(), 1500); }
    entries = lbGlitch === 'pbbv' ? [ghostEntry] : present ? [me, ghostEntry] : [me];
  }
  world.drawLeaderboard(ROOM, entries, !!lbGlitch);
}
function redrawScreen(){
  world.drawScreen(['GORILLA OS v1.0', `NAME: ${player.name}`, `COLOR: ${player.code.join(' ')}`, `ROOM: ${ROOM}`, `CONTRACT: ${DIFFICULTY[difficulty].name}`, `GUESS: ${guess ? GHOST_TYPES[guess].name : '---'}`, '[E] USE COMPUTER']);
}

// ---------- state ----------
let state = 'menu';   // menu | play | journal | tape | computer | paused | jumpscare | grabbed | end
let leaderWatch = 0, sirenHeard = 0, lbPresent = false;
let lagT = 0, crashT = 0, crashCb = null, crashMuted = false, tempCode = null, tempCodeT = 0;
let difficulty = localStorage.getItem('tott-diff') || 'intermediate', guess = null, lbGlitch = false, evidenceMarks = {}, evidenceLog = [], lastArea = '';
let collected = 0, startTime = 0, T = 0, sirenMuted = false, seenArmHint = false;
let jsGhost = null, jsT = 0, grabT = 0, grabFrom = 0, dread = 0, landDip = 0;
const keys = {};

const director = createDirector({
  scene, landmarks:L,
  get player(){ return player; },
  camYaw: () => player.yaw,
  isLooking(x, y, z, ang=0.5){
    _d.set(x - camera.position.x, y - camera.position.y, z - camera.position.z);
    const dist = _d.length(); if(dist < 0.01) return true;
    _d.divideScalar(dist);
    camera.getWorldDirection(_o);
    if(_d.dot(_o) < Math.cos(ang)) return false;
    return PH.losClear(camera.position.x, camera.position.y, camera.position.z, x, y, z);
  },
  los: (x, y, z) => PH.losClear(x, y, z, player.x, player.y+EYE, player.z),
  caption, glitchScreen,
  onCatch: (g) => onCaught(g),
  sirenMuted: () => sirenMuted,
  nearMirror: () => Math.hypot(player.x-M.x, player.z-M.z) < 6.5 && player.y < 3,
  inSafeUI: () => state !== 'play',
  difficulty: () => DIFFICULTY[difficulty],
  playerName: () => player.name,
  camPos: () => camera.position,
  camPitch: () => player.pitch,
  surfaceAt: (x, y, z) => { const h = PH.nearestSurface(x, y-0.95, z, 1.2); return h ? h.mat : 'grass'; },
  handLocal(){
    const cy = Math.cos(player.yaw), sy = Math.sin(player.yaw);
    return hands.map(h => {
      const dx = h.world.x - player.x, dy = h.world.y - (player.y + EYE), dz = h.world.z - player.z;
      return { x: dx*cy - dz*sy, y: dy, z: -dx*sy - dz*cy };
    });
  },
  lag(d){ lagT = Math.max(lagT, d); },
  crash(cb){ startCrash(cb); },
  flashLoad(d){ if(state !== 'play') return; $('loadface').classList.remove('hidden'); A.staticBurst(d, 0.25); setTimeout(() => { if(state !== 'jumpscare') $('loadface').classList.add('hidden'); }, d*1000); },
  setPlayerColor(code, dur){
    tempCode = code; tempCodeT = dur; applyLook();
    caption(`Your monke's color changed to ${code.join(' ')}... you didn't do that.`, '#5dff5d', 4);
  },
  setOrbs: (room) => equip.setOrbs(room),
  addPrint: (hit) => equip.addPrint(hit),
  deviceActive: () => equip.deviceActive(),
  onLeaderGlitch(on, pbbv){
    lbGlitch = on ? (pbbv ? 'pbbv' : true) : false;
    redrawLeaderboard();
    if(on){
      // a lobby "join" bloop from the stump
      const em = A.makeEmitter(6, 0.8); em.setPos(L.stump.x, 2, L.stump.z);
      A.sfx.lobbyJoin(em);
      setTimeout(() => em.dispose(), 1500);
      leaderWatch = 24;
    }
  },
});
const equip = createEquipment({
  scene, camera, director, get player(){ return player; }, caption,
  setNightVision(on){ $('nightvis').classList.toggle('hidden', !on); canvas.style.filter = on ? 'grayscale(1) sepia(1) hue-rotate(60deg) saturate(2.2) brightness(1.15) contrast(1.1)' : ''; nightVision = on; },
  onEvidence: (id, msg) => evidenceFound(id, msg),
  breath(){ if(captionT > 0) return false; caption('*you can see your breath — it\'s freezing here*', '#cfe8ff', 2.2); return true; },
});
let nightVision = false;
function evidenceFound(id, msg){
  if(!evidenceLog.includes(id)) evidenceLog.push(id);
  if(difficulty === 'amateur' && evidenceMarks[id] !== 1){
    evidenceMarks[id] = 1;
    caption(msg + '  (logged in your journal — J)', '#9dffb0', 4);
  } else {
    caption(msg + '  Mark it in your journal [J].', '#9dffb0', 4);
  }
  A.tone(880, 0.1, { type:'triangle', vol:0.15 }); A.tone(1320, 0.18, { type:'triangle', vol:0.12, delay:0.1 });
  renderJournal();
}

function resetGame(){
  Object.assign(player, { x:L.stump.x-1, y:R_BODY+0.05, z:L.stump.z-1.5, vx:0, vy:0, vz:0, yaw:0, pitch:0,
    stamina:1, charge:0, crouch:0, invuln:3, sanity:100, lives:DIFFICULTY[difficulty].lives, armVx:0, armVy:0, armVz:0 });
  guess = null; lbGlitch = false; evidenceMarks = {}; evidenceLog = []; lastArea = '';
  equip.reset();
  for(const h of hands){ h.held = false; h.anchored = false; h.planted = false; }
  collected = 0; sirenMuted = false; jsGhost = null; dread = 0;
  L.sirenButton.mesh.material = L.sirenButton.mesh.material.clone();
  L.sirenButton.mesh.material.color.setHex(0xc8241c);
  // tapes
  for(const t of tapes) tapeGroup.remove(t.mesh);
  tapes = TAPES.map((lore, i) => {
    const s = world.tapeSpots[lore.id];
    const m = makeTapeMesh(); m.position.set(s.x, s.y, s.z); tapeGroup.add(m);
    return { i, lore, x:s.x, y:s.y, z:s.z, mesh:m, taken:false, phase:Math.random()*TAU };
  });
  for(const b of bananas) scene.remove(b.mesh);
  bananas = world.bananaSpots.map(s => { const m = makeBanana(); m.position.set(s.x, s.y, s.z); scene.add(m); return { ...s, mesh:m, taken:false }; });
  director.reset(window.__forceGhost || null);
  startTime = performance.now();
  renderJournal();
  redrawLeaderboard(); redrawScreen();
  updateHUD();
}

// ---------- input ----------
function tryLock(){ try{ const p = canvas.requestPointerLock(); if(p && p.catch) p.catch(()=>{}); }catch(e){} }
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  if(!locked && state === 'play'){ state = 'paused'; $('pause').classList.remove('hidden'); for(const h of hands) release(h.side); }
});
$('resumeBtn').addEventListener('click', () => { $('pause').classList.add('hidden'); state = 'play'; A.initAudio(); tryLock(); });
$('quitBtn').addEventListener('click', () => location.reload());
$('startBtn').addEventListener('click', startGame);
document.querySelectorAll('.diff').forEach(b => b.classList.toggle('on', b.dataset.d === difficulty));
document.querySelectorAll('.mapb').forEach(b => {
  b.classList.toggle('on', b.dataset.m === MAP);
  b.addEventListener('click', () => { if(b.dataset.m !== MAP) location.search = b.dataset.m === 'canyon' ? '?map=canyon' : ''; });
});
document.querySelectorAll('.diff').forEach(b => b.addEventListener('click', () => {
  difficulty = b.dataset.d; localStorage.setItem('tott-diff', difficulty);
  document.querySelectorAll('.diff').forEach(x => x.classList.toggle('on', x === b));
  A.initAudio(); A.sfx.beepUI();
}));
$('retryBtn').addEventListener('click', startGame);
function startGame(){
  A.initAudio();
  ['menu','end','pause'].forEach(id => $(id).classList.add('hidden'));
  $('hud').classList.remove('hidden');
  resetGame();
  showHotbar();
  state = 'play';
  tryLock();
  caption('A ghost is haunting this lobby. Grab your gear (1-5), find 3 evidences, mark the ghost in your journal (J), then leave through the MIRROR.', '#fff', 8);
}

canvas.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('contextmenu', e => { if(state === 'play') e.preventDefault(); });
document.addEventListener('mousedown', e => {
  if(state === 'tape'){ closeTape(); return; }
  if(state !== 'play') return;
  if(document.pointerLockElement !== canvas){ tryLock(); return; }
  if(e.button === 0) grab(-1);
  if(e.button === 2) grab(1);
});
document.addEventListener('mouseup', e => {
  if(e.button === 0) release(-1);
  if(e.button === 2) release(1);
});
const SET = Object.assign({ sens:1, vol:1, fov:78, inv:false }, JSON.parse(localStorage.getItem('tott-settings') || '{}'));
let SENS = 0.0022*SET.sens, HAND_SENS = 0.0034*SET.sens;
function applySettings(){
  SENS = 0.0022*SET.sens; HAND_SENS = 0.0034*SET.sens;
  A.setVolume(SET.vol); camera.fov = SET.fov; camera.updateProjectionMatrix();
  localStorage.setItem('tott-settings', JSON.stringify(SET));
  $('setSensV').textContent = SET.sens.toFixed(2)+'x'; $('setVolV').textContent = Math.round(SET.vol*100)+'%'; $('setFovV').textContent = SET.fov;
}
[['setSens','sens'], ['setVol','vol'], ['setFov','fov']].forEach(([id, k]) => { const el = $(id); el.value = SET[k]; el.addEventListener('input', () => { SET[k] = +el.value; applySettings(); }); });
$('setInv').checked = SET.inv; $('setInv').addEventListener('change', () => { SET.inv = $('setInv').checked; applySettings(); });
applySettings();
document.addEventListener('mousemove', e => {
  if(state !== 'play' || document.pointerLockElement !== canvas) return;
  const dx = e.movementX || 0, dy = e.movementY || 0;
  const held = hands.filter(h => h.held);
  if(held.length){
    // mouse drives your hands, not your head
    for(const h of held){
      h.local.x += dx*HAND_SENS;
      if(h.anchored && h.normal.y < 0.5){ h.local.y -= dy*HAND_SENS; }             // wall/tree: pull down → climb up
      else { h.local.z -= dy*HAND_SENS; h.local.y -= dy*HAND_SENS*0.3; }           // ground: shove back → go forward
      if(!h.anchored){ const l = h.local.length(); if(l > 1.2) h.local.multiplyScalar(1.2/l); }
    }
  } else {
    player.yaw -= dx*SENS;
    player.pitch = clamp(player.pitch - (SET.inv ? -dy : dy)*SENS, -1.5, 1.5);
  }
});
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if(state === 'computer'){ computerKey(e); return; }
  if(state === 'journal'){ if(k === 'j' || k === 'escape' || k === 'tab'){ e.preventDefault(); closeJournal(); } return; }
  if(state === 'tape' && (k === 'e' || k === 'enter' || k === 'escape' || k === ' ')){ e.preventDefault(); closeTape(); return; }
  keys[k] = true;
  if(k === ' ') e.preventDefault();
  if(state !== 'play') return;
  if(k === 'q' && !e.repeat) grab(-1);
  if(k === 'r' && !e.repeat) grab(1);
  if(k === 'e' && !e.repeat) interact();
  if(k >= '1' && k <= '5' && !e.repeat){ equip.select(ITEMS[+k-1].id); showHotbar(); }
  if(k === '0' && !e.repeat){ equip.select(null); showHotbar(); }
  if(k === 'f' && !e.repeat) equip.use();
  if(k === 'j' && !e.repeat){ openJournal(); return; }
  if(k === 'm'){ A.setMuted(!A.isMuted()); $('muteTag').textContent = A.isMuted() ? 'SOUND OFF [M]' : 'SOUND ON [M]'; }
});
window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  keys[k] = false;
  if(k === 'q') release(-1);
  if(k === 'r') release(1);
  if(k === ' ' && state === 'play') launch();
});
window.addEventListener('blur', () => { for(const k in keys) keys[k] = false; for(const h of hands) release(h.side); });
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth/window.innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- interactions ----------
function nearComputer(){ return Math.hypot(player.x-L.computer.x, player.z-L.computer.z) < 2.4 && player.y < 2.5; }
function nearSiren(){ return Math.hypot(player.x-L.sirenButton.x, player.z-L.sirenButton.z) < 2.4 && player.y < 2.5; }
function interact(){
  if(nearComputer()){ openComputer(); return; }
  if(nearSiren()){
    sirenMuted = !sirenMuted;
    L.sirenButton.mesh.material.color.setHex(sirenMuted ? 0x3a3a3a : 0xc8241c);
    A.sfx.click();
    caption(sirenMuted ? 'You muted the siren.' : 'You unmuted the siren.', '#fff', 2);
  }
}

function openTape(t){
  t.taken = true; tapeGroup.remove(t.mesh);
  collected++;
  player.sanity = Math.max(0, player.sanity - 4);
  A.sfx.pickup();
  state = 'tape';
  for(const h of hands){ h.held = false; h.anchored = false; }
  player.vx = player.vy = player.vz = 0;
  $('tapeTitle').textContent = t.lore.title;
  $('tapeBody').textContent = MAP === 'canyon' ? t.lore.body.replace(/\n*>>[^\n]*\s*$/, '') : t.lore.body;
  $('tapeCount').textContent = `${collected} / 8 TAPES`;
  $('tape').classList.remove('hidden');
  redrawScreen(); updateHUD();
}
function closeTape(){
  $('tape').classList.add('hidden');
  state = 'play';
  if(collected === 8){
    caption('ALL 8 TAPES FOUND. You know every story now. (+bonus)', '#d7b4ff', 5);
    player.sanity = Math.min(100, player.sanity + 25);
  }
}

// computer terminal (GT-style)
let compSel = 0, compName = '';
const COMP_FIELDS = ['NAME', 'RED', 'GREEN', 'BLUE', 'DONE'];
function openComputer(){
  state = 'computer'; compSel = 0; compName = player.name;
  for(const h of hands){ h.held = false; h.anchored = false; }
  $('computer').classList.remove('hidden');
  drawComputer();
}
function drawComputer(){
  const lines = [
    'GORILLA OS — STUMP TERMINAL', '',
    `${compSel===0?'>':' '} NAME:  ${compName}${compSel===0 && (Math.floor(T*2)%2) ? '_' : ''}`,
    `${compSel===1?'>':' '} RED:   ${'■'.repeat(player.code[0])}${'□'.repeat(9-player.code[0])} ${player.code[0]}`,
    `${compSel===2?'>':' '} GREEN: ${'■'.repeat(player.code[1])}${'□'.repeat(9-player.code[1])} ${player.code[1]}`,
    `${compSel===3?'>':' '} BLUE:  ${'■'.repeat(player.code[2])}${'□'.repeat(9-player.code[2])} ${player.code[2]}`,
    `${compSel===4?'>':' '} [ DONE ]`, '',
    `ROOM: ${ROOM}    MAP: FOREST    TAPES: ${collected}/8`,
    `CONTRACT: ${DIFFICULTY[difficulty].name}    GHOST GUESS: ${guess ? GHOST_TYPES[guess].name : '--- (journal: J)'}`, '',
    'UP/DOWN select · LEFT/RIGHT or 0-9 change color',
    'type to edit name · ENTER on DONE / ESC to leave',
  ];
  $('compText').textContent = lines.join('\n');
  $('compSwatch').style.background = '#'+gtColor(...player.code).getHexString();
}
function applyLook(){
  const c = gtColor(...(tempCode || player.code));
  furMat.color.copy(c); furMat.emissive.copy(c).multiplyScalar(0.28); body.setColor(c);
  if(body.tag && body.tag.userData.text !== player.name){ body.setName(player.name); setLayer(body.tag, 1); }
  redrawLeaderboard(); redrawScreen();
}
function computerKey(e){
  const k = e.key;
  e.preventDefault();
  sfxBeep();
  if(k === 'Escape' || (k === 'Enter' && compSel === 4)){ closeComputer(); return; }
  if(k === 'ArrowUp'){ compSel = (compSel+4)%5; }
  else if(k === 'ArrowDown' || k === 'Tab' || (k === 'Enter')){ compSel = (compSel+1)%5; }
  else if(compSel === 0){
    if(k === 'Backspace') compName = compName.slice(0, -1);
    else if(/^[a-zA-Z0-9]$/.test(k) && compName.length < 12) compName += k.toUpperCase();
    player.name = compName || 'MONKE';
  } else if(compSel >= 1 && compSel <= 3){
    const i = compSel-1;
    if(k === 'ArrowLeft') player.code[i] = Math.max(0, player.code[i]-1);
    if(k === 'ArrowRight') player.code[i] = Math.min(9, player.code[i]+1);
    if(/^[0-9]$/.test(k)) player.code[i] = +k;
  }
  applyLook(); drawComputer();
}
function sfxBeep(){ A.sfx.beepUI(); }
function closeComputer(){
  $('computer').classList.add('hidden');
  state = 'play'; tryLock();
  const n = player.name.toUpperCase();
  if(GHOST_IDS.some(id => GHOST_TYPES[id].name.replace(' ', '') === n)){
    caption(`You shouldn't have used that name. Something noticed.`, '#ff4040', 4);
    player.sanity = Math.min(player.sanity, 45);
    director.awareness = Math.min(99, director.awareness + 15);
  }
  const c = player.code.join('');
  if(c === '969' || c === '090'){ caption('That color code... it belongs to someone else.', '#ff9ee8', 4); player.sanity -= 10; }
}

// ---------- movement ----------
function launch(){
  if(player.charge > 0.08 && (player.grounded || player.airT < 0.15) && !hands.some(h => h.anchored)){
    yawFrame();
    const c = player.charge;
    player.vx += _f.x*(3 + 5*c); player.vz += _f.z*(3 + 5*c);
    player.vy = 3.2 + 3.6*c;
    player.grounded = false;
    A.sfx.whoosh(0.6 + c);
    A.tap(player.mat, 0.8); 
  }
  player.charge = 0;
}

const FIXED = 1/120;
let acc = 0;
function stepPlayer(dt){
  acc += dt;
  let n = 0;
  while(acc >= FIXED && n < 10){ physicsStep(FIXED); acc -= FIXED; n++; }
  if(n === 10) acc = 0;
}
const _t1 = new THREE.Vector3(), _t2 = new THREE.Vector3();
function physicsStep(h){
  const p = player;
  const px0 = p.x, py0 = p.y, pz0 = p.z;
  const anchored = hands.filter(r => r.anchored);
  p.invuln = Math.max(0, p.invuln - h);

  if(anchored.length){
    // ===== Gorilla locomotion: the hand stays put, YOU move =====
    let tx = 0, ty = 0, tz = 0;
    for(const r of anchored){
      shoulder(r.side, _s);
      fromLocal(r.local, _t1);
      tx += r.anchor.x - (_s.x - p.x) - _t1.x;
      ty += r.anchor.y - (_s.y - p.y) - _t1.y;
      tz += r.anchor.z - (_s.z - p.z) - _t1.z;
    }
    tx /= anchored.length; ty /= anchored.length; tz /= anchored.length;
    let dx = tx-p.x, dy = ty-p.y, dz = tz-p.z;
    const dl = Math.hypot(dx, dy, dz), maxStep = 0.2;
    if(dl > maxStep){ dx *= maxStep/dl; dy *= maxStep/dl; dz *= maxStep/dl; }
    p.x += dx; p.y += dy; p.z += dz;
    p.vx = dx/h; p.vy = dy/h; p.vz = dz/h;
    const c = PH.resolveSphere(p, R_BODY);
    p.grounded = c.grounded; if(c.grounded) p.mat = c.mat;
    const ivx = (p.x-px0)/h, ivy = (p.y-py0)/h, ivz = (p.z-pz0)/h;
    p.armVx += (ivx - p.armVx)*0.12; p.armVy += (ivy - p.armVy)*0.12; p.armVz += (ivz - p.armVz)*0.12;
    p.vx = p.armVx; p.vy = p.armVy; p.vz = p.armVz;
    // where the hands are now, relative to the real body position
    for(const r of anchored){
      shoulder(r.side, _s);
      toLocal(_t2.subVectors(r.anchor, _s), r.local);
      if(r.local.length() > 1.4) release(r.side, true);   // over-reached: the hand slips off
    }
    p.airT = 0;
    return;
  }

  // ===== keyboard movement (knuckle-walking) =====
  p.armVx *= 0.9; p.armVy *= 0.9; p.armVz *= 0.9;
  yawFrame();
  let ix = 0, iz = 0;
  if(keys['w'] || keys['arrowup']) iz += 1;
  if(keys['s'] || keys['arrowdown']) iz -= 1;
  if(keys['d'] || keys['arrowright']) ix += 1;
  if(keys['a'] || keys['arrowleft']) ix -= 1;
  const il = Math.hypot(ix, iz);
  if(il > 0){ ix /= il; iz /= il; }
  const sprint = (keys['shift']) && p.stamina > 0.05 && il > 0;
  p.stamina = clamp(p.stamina + (sprint ? -0.32 : 0.2)*h, 0, 1);
  if(keys[' ']) p.charge = Math.min(1, p.charge + h*1.4);
  p.crouch += ((keys[' '] ? 1 : 0) - p.crouch)*Math.min(1, h*12);

  const maxSp = (sprint ? 7.2 : 4.8) * (keys[' '] ? 0.4 : 1);
  const wx = (_r.x*ix + _f.x*iz)*maxSp, wz = (_r.z*ix + _f.z*iz)*maxSp;
  if(p.grounded){
    if(il > 0){
      const k = Math.min(1, 7*h);
      p.vx += (wx - p.vx)*k; p.vz += (wz - p.vz)*k;
    } else {
      const f = Math.exp(-3.6*h);
      p.vx *= f; p.vz *= f;
    }
    // stick to slopes: gravity pushes INTO the surface, so you don't slide down ramps
    p.vx -= p.gnx*9.6*h; p.vy -= p.gny*9.6*h; p.vz -= p.gnz*9.6*h;
  } else {
    if(il > 0){ p.vx += wx*0.9*h; p.vz += wz*0.9*h; }
    const sp = Math.hypot(p.vx, p.vz), cap = Math.max(maxSp, 11);
    if(sp > cap){ p.vx *= cap/sp; p.vz *= cap/sp; }
    const drag = Math.exp(-0.12*h); p.vx *= drag; p.vz *= drag;
    p.vy -= 9.6*h;
  }
  p.x += p.vx*h; p.y += p.vy*h; p.z += p.vz*h;
  const wasGrounded = p.grounded, fallV = p.vy;
  const c = PH.resolveSphere(p, R_BODY);
  p.grounded = c.grounded; p.gnx = c.gnx; p.gny = c.gny; p.gnz = c.gnz;
  if(c.grounded){ p.mat = c.mat; p.airT = 0; } else p.airT += h;
  if(!wasGrounded && c.grounded && fallV < -3.5){
    A.tap(c.mat, 0.5 + Math.min(1, -fallV/10)); A.tap(c.mat, 0.4);
    landDip = Math.min(0.18, -fallV*0.015);
    // both hands slam down on landing
    for(const r of hands){ yawFrame(); r.planted = true; r.plantPos.set(p.x + _f.x*0.45 + _r.x*r.side*0.32, p.y - R_BODY + 0.05, p.z + _f.z*0.45 + _r.z*r.side*0.32); }
  }
}

// ---------- hands visuals ----------
const _rest = new THREE.Vector3(), _sh = new THREE.Vector3(), _q = new THREE.Quaternion(), _m4 = new THREE.Matrix4(),
      _bx = new THREE.Vector3(), _by = new THREE.Vector3(), _bz = new THREE.Vector3(), _up = new THREE.Vector3(0,1,0);
function updateHands(dt){
  const p = player;
  yawFrame();
  const hSpeed = Math.hypot(p.vx, p.vz);
  const walking = state === 'play' && p.grounded && hSpeed > 0.7 && !hands.some(h => h.anchored);
  if(walking){
    const prev = Math.floor(p.gait);
    p.gait += hSpeed*dt/0.85;
    if(Math.floor(p.gait) !== prev){
      p.gaitSide = -p.gaitSide;
      const r = handBySide(p.gaitSide);
      // plant this hand ahead of you in the direction you're moving
      const mvx = p.vx/hSpeed, mvz = p.vz/hSpeed;
      r.planted = true;
      r.plantPos.set(p.x + mvx*0.55 + _r.x*r.side*0.3, p.y - R_BODY + 0.05, p.z + mvz*0.55 + _r.z*r.side*0.3);
      A.tap(p.mat, 0.25 + hSpeed*0.06);
    }
  }
  for(const r of hands){
    r.slap = Math.max(0, r.slap - dt);
    // rest pose in camera space
    const breathe = Math.sin(T*2 + r.side)*0.01;
    _rest.set(r.side*0.25, -0.29 + breathe - p.crouch*0.1, -0.6);
    if(!p.grounded && state === 'play'){ _rest.y += clamp(-p.vy*0.02, -0.1, 0.15); _rest.x += r.side*0.06; }
    camera.localToWorld(_rest);
    let snap = false;
    if(r.anchored){ r.target.copy(r.anchor); snap = true; }
    else if(r.held){ shoulder(r.side, _sh); fromLocal(r.local, _t1); r.target.copy(_sh).add(_t1); 
      // free hand touching something → it grabs
      const hit = PH.nearestSurface(r.target.x, r.target.y, r.target.z, 0.07);
      if(hit && state === 'play') { anchorHand(r, hit); r.target.copy(r.anchor); snap = true; }
    }
    else if(walking && r.planted && p.gaitSide === r.side){ r.target.copy(r.plantPos); }
    else if(r.planted && !walking && landDip > 0.05){ r.target.copy(r.plantPos); }
    else { r.planted = walking ? r.planted : false; r.target.copy(_rest); }
    // keep planted hands within arm's reach
    shoulder(r.side, _sh);
    if(!r.anchored && r.target.distanceTo(_sh) > 1.1){ r.target.copy(_rest); r.planted = false; }
    if(snap) r.world.copy(r.target);
    else r.world.lerp(r.target, 1 - Math.exp(-dt*22));

    // orientation: flat on floors, fingers up on walls, otherwise follow the camera
    if(r.anchored || (r.planted && walking)){
      const n = r.anchored ? r.normal : _up;
      _by.copy(n).normalize();
      if(Math.abs(_by.y) > 0.5) _bz.copy(_f).negate();       // fingers forward
      else _bz.set(0, -1, 0);                                // fingers up the wall
      _bz.addScaledVector(_by, -_bz.dot(_by)).normalize();
      _bx.crossVectors(_by, _bz).normalize();
      _m4.makeBasis(_bx, _by, _bz);
      _q.setFromRotationMatrix(_m4);
      r.group.quaternion.slerp(_q, snap ? 1 : 0.35);
    } else {
      _q.copy(camera.quaternion);
      const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0), -0.6);
      const roll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1), r.side*0.25);
      _q.multiply(tilt).multiply(roll);
      r.group.quaternion.slerp(_q, 1 - Math.exp(-dt*20));
    }
    const sl = 1 + r.slap*1.2;
    r.group.scale.set(sl, 1/sl, sl);
    r.group.position.copy(r.world);
    // forearm from the hand back toward your (off-screen) shoulder
    _sh.set(r.side*0.36, -0.6, 0.02); camera.localToWorld(_sh);
    _d.subVectors(r.world, _sh);
    const len = _d.length();
    r.forearm.position.copy(_sh).addScaledVector(_d, 0.5);
    r.forearm.scale.set(1, len, 1);
    r.forearm.quaternion.setFromUnitVectors(_up, _d.normalize());
  }
}

function updateBody(){
  body.group.position.set(camera.position.x, camera.position.y, camera.position.z);
  body.group.rotation.y = player.yaw + Math.PI;
  body.head.rotation.x = -player.pitch*0.5;
  body.faceMesh.rotation.x = -player.pitch*0.5;
  body.aimArm(-1, hands[0].world);
  body.aimArm(1, hands[1].world);
}

// ---------- caught! ----------
function onCaught(g){
  for(const h of hands){ h.held = false; h.anchored = false; }
  if(g.id === 'lucy'){
    state = 'grabbed'; grabT = 0; grabFrom = player.y; jsGhost = g;
    A.sfx.bones(null); A.sfx.sting();
    caption('LUCY GRABBED YOU', '#f3ead2', 3);
  } else {
    if(state === 'journal') closeJournal(true);
    state = 'jumpscare'; jsT = 0; jsGhost = g;
    A.sfx.scream(); A.stopSpeech();
    if(g.monke.setSilhouette) g.monke.setSilhouette(false);   // you see its true face
    $('flash').style.opacity = '0.75';
    const lines = { daisy:'She put her hand on your neck.', banshee:'Her scream is the last thing you hear.', warning:'THIS IS NOT A TEST.', statue:'You blinked.', run:'You didn\'t run fast enough.', pbbv:'PBBV is here.', j3vu:'"I am not PBBV."', tiptoe:'It was right behind you the whole time.', echo:'The music box stops.' };
    if(lines[g.id]) caption(lines[g.id], g.def.ui, 3);
  }
}
function afterCatch(){
  player.lives--;
  player.invuln = director.final ? 7 : 4;
  player.sanity = Math.min(100, player.sanity + 15);
  director.endHunt(jsGhost);
  jsGhost = null;
  $('flash').style.opacity = '0';
  $('ban').classList.add('hidden'); $('loadface').classList.add('hidden');
  updateHUD();
  if(player.lives <= 0){ endGame('dead'); return; }
  state = 'play';
  caption(`${player.lives} ${player.lives === 1 ? 'life' : 'lives'} left. RUN.`, '#ff6060', 3);
}
function updateJumpscare(dt){
  jsT += dt;
  const g = jsGhost;
  camera.getWorldDirection(_d);
  g.monke.group.visible = true;
  g.monke.group.position.copy(camera.position).addScaledVector(_d, 0.78 - Math.min(0.2, jsT*0.4));
  g.monke.group.position.x += (Math.random()-0.5)*0.06;
  g.monke.group.position.y += (Math.random()-0.5)*0.06 - 0.05;
  g.monke.group.rotation.y = player.yaw;
  g.monke.poseArm(-1, -1.4, 0.3); g.monke.poseArm(1, -1.4, 0.3);
  $('flash').style.opacity = String(0.5 + Math.random()*0.4);
  const special = g.id === 'run' ? 'ban' : g.id === 'pbbv' ? 'loadface' : null;
  if(special && jsT > 1.1){
    $(special).classList.remove('hidden');
    if(special === 'ban') $('banName').textContent = player.name;
    if(jsT > 3.6) afterCatch();
    return;
  }
  if(jsT > 1.15) afterCatch();
}
function updateGrab(dt){
  grabT += dt;
  const g = jsGhost;
  if(grabT < 2.6){
    player.y = grabFrom + Math.min(1, grabT/2.2)**2 * 7;
    player.vx = player.vy = player.vz = 0;
    g.x = player.x; g.z = player.z + 0.0; g.y = player.y - 0.9;
    g.monke.group.position.set(player.x - Math.sin(player.yaw)*0.7, player.y - 0.5, player.z - Math.cos(player.yaw)*0.7);
    g.monke.group.rotation.y = player.yaw;
    g.monke.poseArm(-1, -2.2, 0.2); g.monke.poseArm(1, -2.2, 0.2);
    if(Math.random() < dt*3) A.sfx.bones(null);
  } else {
    // dropped
    afterCatch();
    caption('...and she let go.', '#f3ead2', 2);
  }
}

function endGame(result){
  state = 'end';
  document.exitPointerLock?.();
  const truth = director.typeId, T0 = GHOST_TYPES[truth];
  director.stopAll();
  equip.select(null);
  A.stopSpeech();
  const secs = Math.floor((performance.now()-startTime)/1000);
  const mm = String(Math.floor(secs/60)).padStart(2,'0'), ss = String(secs%60).padStart(2,'0');
  const correct = result === 'escaped' && guess === truth;
  const found = T0.evidence.filter(e => evidenceLog.includes(e)).map(e => EV[e].name).join(', ') || 'none';
  let title, color, body;
  if(result === 'dead'){
    title = 'YOU WERE TAGGED'; color = '#ff4a4a';
    body = `The ghost was ${T0.name}.\nWhen the next player spawns in the stump, there will be a new name on the leaderboard: ${player.name}.`;
  } else if(correct){
    title = 'GHOST IDENTIFIED'; color = '#7cf27c';
    body = `You were right. It was ${T0.name}.\nYou slipped through the mirror before it could learn any more about you.`;
  } else if(guess){
    title = 'WRONG GHOST'; color = '#ffb347';
    body = `You marked ${GHOST_TYPES[guess].name}... but it was ${T0.name}.\nThe mirror let you out. Something followed you through it.`;
  } else {
    title = 'CONTRACT ABANDONED'; color = '#ccc';
    body = `You left without naming the ghost. It was ${T0.name}.`;
  }
  const score = correct ? Math.round(100 + player.lives*25 + collected*10 + Math.max(0, 600 - secs)/6 + (difficulty === 'professional' ? 100 : difficulty === 'intermediate' ? 50 : 0)) : 0;
  $('endTitle').textContent = title;
  $('endTitle').style.color = color;
  $('endText').textContent = `${body}\n\n${T0.name} — evidence: ${T0.evidence.map(e => EV[e].name).join(' · ')}\nYou found: ${found}\n${T0.tell}\n\nTime ${mm}:${ss} · Lives ${Math.max(0, player.lives)} · Tapes ${collected}/8 · Awareness ${Math.round(director.awareness)}%${correct ? `\nSCORE: ${score}` : ''}`;
  $('end').classList.remove('hidden');
  $('hud').classList.add('hidden');
  $('journal').classList.add('hidden');
  $('nightvis').classList.add('hidden');
  if(correct || result === 'escaped') A.sfx.mirror();
}

// ---------- journal ----------
function possibleGhosts(){
  return GHOST_IDS.filter(id => {
    const ev = GHOST_TYPES[id].evidence;
    for(const e of EVIDENCE){
      if(evidenceMarks[e.id] === 1 && !ev.includes(e.id)) return false;
      if(evidenceMarks[e.id] === 2 && ev.includes(e.id)) return false;
    }
    return true;
  });
}
let journalSel = null;
function renderJournal(){
  const evBox = $('jEvidence'), ghBox = $('jGhosts');
  if(!evBox) return;
  evBox.innerHTML = '';
  for(const e of EVIDENCE){
    const st = evidenceMarks[e.id] || 0;
    const row = document.createElement('div');
    row.className = 'jev s' + st;
    row.innerHTML = `<span class="box">${st === 1 ? '✔' : st === 2 ? '✖' : ''}</span><b>${e.name}</b><small>${e.how}</small>`;
    row.onclick = () => { evidenceMarks[e.id] = (st + 1) % 3; A.sfx.click(); renderJournal(); };
    evBox.appendChild(row);
  }
  const poss = possibleGhosts();
  ghBox.innerHTML = '';
  for(const id of GHOST_IDS){
    const g = GHOST_TYPES[id];
    const card = document.createElement('div');
    card.className = 'jghost' + (poss.includes(id) ? '' : ' out') + (guess === id ? ' picked' : '') + (journalSel === id ? ' sel' : '');
    card.innerHTML = `<b style="color:${g.ui}">${g.name}</b><small>${g.evidence.map(e => EV[e].name).join(' · ')}</small>`;
    card.onclick = () => { journalSel = id; guess = id; A.sfx.beepUI(); renderJournal(); redrawScreen(); };
    ghBox.appendChild(card);
  }
  const sel = journalSel ? GHOST_TYPES[journalSel] : null;
  $('jInfo').innerHTML = sel
    ? `<b style="color:${sel.ui}">${sel.name}</b><br>${sel.lore}<br><i>${sel.tell}</i>`
    : `${poss.length} possible ghost${poss.length === 1 ? '' : 's'}. Click evidence to cycle: unknown → ✔ found → ✖ ruled out. Click a ghost to mark your guess, then walk through the MIRROR in the stump to end the contract.`;
  $('jGuess').textContent = guess ? `YOUR GUESS: ${GHOST_TYPES[guess].name}` : 'YOUR GUESS: ---';
}
function openJournal(){
  if(state !== 'play') return;
  state = 'journal';
  for(const h of hands) release(h.side);
  for(const k in keys) keys[k] = false;
  renderJournal();
  $('journal').classList.remove('hidden');
  A.sfx.whoosh(0.3);
  document.exitPointerLock?.();
}
function closeJournal(silent=false){
  $('journal').classList.add('hidden');
  if(state === 'journal'){ state = 'play'; if(!silent) tryLock(); }
}
$('jClose').addEventListener('click', () => closeJournal());

// ---------- hotbar ----------
function showHotbar(){
  const hb = $('hotbar');
  hb.innerHTML = ITEMS.map(it => `<div class="slot${equip.active === it.id ? ' on' : ''}"><span>${it.key}</span>${it.name}</div>`).join('');
  const it = ITEMS.find(i => i.id === equip.active);
  $('itemHint').textContent = it ? it.hint : 'Press 1-5 to take out gear';
}

// ---------- per-frame interaction checks ----------
function checkPickups(){
  const p = player;
  const close = (x, y, z, rb, rh) => {
    if(Math.hypot(p.x-x, p.y-y, p.z-z) < rb) return true;
    for(const h of hands) if(h.world.distanceTo(_d.set(x, y, z)) < rh) return true;
    return false;
  };
  for(const t of tapes) if(!t.taken && close(t.x, t.y, t.z, 1.3, 0.6)){ openTape(t); return; }
  for(const b of bananas) if(!b.taken && close(b.x, b.y, b.z, 1.0, 0.5)){
    b.taken = true; scene.remove(b.mesh); A.sfx.banana();
    player.sanity = Math.min(100, player.sanity + 30);
    caption('You ate a banana. You feel calmer. (+30 sanity)', '#f5d43a', 2.5);
  }
  // the mirror exit
  if(Math.abs(p.z-M.z) < 1.2 && p.x > M.x - 0.75 && p.y < 3){
    if(guess || director.final) endGame('escaped');
    else if(!p.mirrorNag || T - p.mirrorNag > 4){ p.mirrorNag = T; caption('Mark the ghost in your journal [J] before you leave.', '#d7b4ff', 3); }
  }
}
function prompt(){
  let txt = '';
  if(nearComputer()) txt = '[E] USE COMPUTER — change your name & color';
  else if(nearSiren()) txt = sirenMuted ? '[E] UNMUTE SIREN' : '[E] MUTE SIREN';
  else if(Math.hypot(player.x-M.x, player.z-M.z) < 4) txt = guess ? `WALK INTO THE MIRROR — leave & name ${GHOST_TYPES[guess].name}` : 'THE MIRROR — mark your ghost in the journal [J] first';
  $('prompt').textContent = txt;
  $('prompt').style.opacity = txt ? '1' : '0';
}

function updateHUD(){
  $('tapes').textContent = `TAPES ${collected}/8`;
  const maxL = DIFFICULTY[difficulty].lives;
  $('lives').textContent = '♥'.repeat(Math.max(0, player.lives)) + '♡'.repeat(Math.max(0, maxL-player.lives));
  const aw = Math.round(director.awareness);
  $('awareFill').style.width = aw + '%';
  $('awareTxt').textContent = director.final ? 'IT KNOWS YOUR NAME' : `IT IS LEARNING YOUR NAME ${aw}%`;
  const area = L.areaAt(player.x, player.y, player.z).name;
  $('area').textContent = area;
  if(area !== lastArea){ lastArea = area; }
  const dev = $('device');
  if(equip.active){
    dev.classList.remove('hidden');
    const it = ITEMS.find(i => i.id === equip.active);
    $('devName').textContent = it.name;
    $('devRead').textContent = equip.reading;
    $('devSub').textContent = equip.sub || '';
  } else dev.classList.add('hidden');
  const s = Math.round(player.sanity);
  $('sanityFill').style.width = s + '%';
  $('sanityFill').style.background = s > 50 ? '#7cf27c' : s > 25 ? '#f2d84a' : '#ff4a4a';
  $('sanityTxt').textContent = `SANITY ${s}%`;
  $('stamFill').style.width = Math.round(player.stamina*100) + '%';
}

// ---------- attract mode (menu background) ----------
function attract(dt){
  const a = T*0.05;
  const At = L.attract;
  camera.position.set(At.x + Math.cos(a)*At.r, At.h + Math.sin(T*0.2)*1.5, At.z + Math.sin(a)*At.r);
  camera.lookAt(At.x, At.y, At.z);
}
// a pink monke is waiting at the gazebo on the menu screen
const MG = MAP === 'canyon' ? { t:GHOST_TYPES.j3vu, n:'J3VU', c:'#5dff5d' } : { t:GHOST_TYPES.daisy, n:'DAISY09', c:'#ffd0f6' };
const menuDaisy = makeMonke({ color:MG.t.color, name:MG.n, longArms:true, tagColor:MG.c, trackEyes:true });
menuDaisy.group.position.set(L.menuGhost.x, L.menuGhost.y, L.menuGhost.z);
scene.add(menuDaisy.group);

// ---------- fake game crash (Tiptoe) ----------
function startCrash(cb){
  if(state !== 'play' && state !== 'journal') { cb && cb(); return; }
  if(state === 'journal') closeJournal(true);
  for(const h of hands) release(h.side);
  state = 'crash'; crashT = 0; crashCb = cb; crashMuted = A.isMuted();
  A.stuckBuzz(1.1);
}
function updateCrash(dt){
  crashT += dt;
  if(crashT < 1.1){ lagT = Math.max(lagT, 0.05); return; }          // frozen frame + stuck audio
  if(crashT < 4.2){
    if($('crash').classList.contains('hidden')){ $('crash').classList.remove('hidden'); A.setMuted(true); }
    $('crashDots').textContent = '.'.repeat(1 + Math.floor(crashT*2)%3);
    return;
  }
  $('crash').classList.add('hidden'); A.setMuted(crashMuted);
  state = 'play';
  const cb = crashCb; crashCb = null; cb && cb();
}
// PBBV's loading screen: the monke face with red eyes
{
  const c = $('loadfaceCanvas'), g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  // the loading monke: brown head, peach face, eyes that should be white... but are red
  g.fillStyle = '#3a2216'; g.beginPath(); g.arc(64, 64, 60, 0, Math.PI*2); g.fill();
  g.fillStyle = '#5a3524'; g.beginPath(); g.arc(14, 56, 16, 0, Math.PI*2); g.arc(114, 56, 16, 0, Math.PI*2); g.fill();
  g.fillStyle = '#d9a58a'; g.beginPath(); g.ellipse(64, 58, 40, 30, 0, 0, Math.PI*2); g.fill();
  g.beginPath(); g.ellipse(64, 92, 30, 22, 0, 0, Math.PI*2); g.fill();
  for(const x of [46, 82]){
    g.fillStyle = '#120000'; g.beginPath(); g.arc(x, 56, 12, 0, Math.PI*2); g.fill();
    g.fillStyle = '#ff1010'; g.beginPath(); g.arc(x, 56, 8, 0, Math.PI*2); g.fill();
    g.fillStyle = '#ffb0b0'; g.fillRect(x-1, 54, 3, 3);
  }
  g.fillStyle = '#2a1510'; g.fillRect(56, 82, 5, 5); g.fillRect(67, 82, 5, 5);
  g.fillRect(50, 100, 28, 3);
}

// ============================================================
//  main loop
// ============================================================
let last = performance.now(), hudT = 0, lbT = 0;
// adaptive quality: if the frame rate is low, drop resolution, then shadows
let perfAcc = 0, perfN = 0, quality = 2;
function adaptQuality(rawDt){
  if(state !== 'play' || quality === 0) return;
  perfAcc += rawDt; perfN++;
  if(perfAcc > 3){
    const avg = perfAcc/perfN;
    if(avg > 0.026){
      quality--;
      if(quality === 1){ renderer.setPixelRatio(1); }
      else { renderer.shadowMap.enabled = false; scene.traverse(o => { if(o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.needsUpdate = true); }); }
      renderer.setSize(window.innerWidth, window.innerHeight);
    }
    perfAcc = 0; perfN = 0;
  }
}
function frame(now){
  requestAnimationFrame(frame);
  const raw = (now-last)/1000; last = now;
  adaptQuality(raw);
  simulate(Math.min(0.05, raw));
  if(lagT > 0) return;                         // lag: the picture freezes while the world keeps going
  if(state !== 'menu') renderMirror();
  renderer.render(scene, camera);
}
function simulate(dt){
  T += dt;
  if(lagT > 0) lagT -= dt;
  if(tempCodeT > 0){ tempCodeT -= dt; if(tempCodeT <= 0){ tempCode = null; applyLook(); } }

  menuDaisy.group.visible = state === 'menu';
  if(state === 'menu'){
    attract(dt);
    // body stays put; only the head follows the camera around (all the way around)
    const rel = Math.atan2(camera.position.x - L.menuGhost.x, camera.position.z - L.menuGhost.z) - 0.6;
    menuDaisy.group.rotation.y = 0.6;
    menuDaisy.turnHead(Math.atan2(Math.sin(rel), Math.cos(rel)), 0.25, -0.35);
    menuDaisy.setGaze(camera.position, 1.5);
    menuDaisy.poseArm(-1, 0, 0.04); menuDaisy.poseArm(1, 0, 0.04);
  } else {
    if(state === 'play' || state === 'journal'){
      if(state === 'play'){ stepPlayer(dt); checkPickups(); }
      if(state === 'play' || state === 'journal') director.update(dt, T);
      if(state === 'play' || state === 'journal') equip.update(dt, T, director.hunting);
      prompt();
    }
    else if(state === 'jumpscare') updateJumpscare(dt);
    else if(state === 'crash') updateCrash(dt);
    else if(state === 'grabbed') updateGrab(dt);
    else if(state === 'computer'){ if(Math.floor(T*2) !== Math.floor((T-dt)*2)) drawComputer(); }

    // camera
    const hSpeed = Math.hypot(player.vx, player.vz);
    landDip = Math.max(0, landDip - dt*0.6);
    if(state !== 'jumpscare'){
      camera.position.set(player.x, player.y + EYE - player.crouch*0.2 - landDip, player.z);
      camera.rotation.set(player.pitch, player.yaw, 0);
    }
    camera.updateMatrixWorld();
    const targetFov = 78 + clamp(Math.hypot(player.vx, player.vy, player.vz) - 6, 0, 8)*1.6;
    camera.fov += (targetFov - camera.fov)*Math.min(1, dt*5);
    camera.updateProjectionMatrix();
    updateHands(dt);
    updateBody();
  }

  // tapes spin & glow
  for(const t of tapes){
    if(t.taken) continue;
    t.mesh.rotation.y += dt*1.6;
    t.mesh.position.y = t.y + Math.sin(T*2 + t.phase)*0.08;
    t.mesh.userData.glow.material.opacity = 0.55 + Math.sin(T*4 + t.phase)*0.25;
  }
  for(const b of bananas) if(!b.taken) b.mesh.rotation.y += dt*1.2;

  // atmosphere
  const dTarget = state === 'menu' ? 0 : director.dreadTarget;
  dread += (dTarget - dread)*Math.min(1, dt*0.8);
  const flicker = director.hunting && Math.random() < 0.07 ? 0.6 : 0;
  world.setDread(dread, flicker);
  world.update(dt, T, director.sirenActive);
  // passive evidence: a name on the leaderboard that shouldn't be there / the siren going off on its own
  if(state === 'play' || state === 'journal'){
    if(leaderWatch > 0){
      leaderWatch -= dt;
      const inStump = Math.hypot(player.x - L.stump.x, player.z - L.stump.z) < 6 && player.y < 4;
      if(inStump && lbGlitch){ leaderWatch = 0; evidenceFound('leader', 'A name that isn\'t yours is on the leaderboard.'); }
    }
    if(director.sirenActive && L.siren && Math.hypot(player.x - L.siren.x, player.z - L.siren.z) < 25){
      sirenHeard += dt;
      if(sirenHeard > 1.5 && !evidenceLog.includes('siren')) evidenceFound('siren', 'The siren went off by itself.');
    } else sirenHeard = 0;
  }
  world.followSun(camera.position.x, camera.position.z);
  mirrorMat.uniforms.time.value = T;
  mirrorMat.uniforms.glow.value += ((guess || director.final ? 1 : 0.15) - mirrorMat.uniforms.glow.value)*Math.min(1, dt);
  $('vignette').style.opacity = String(Math.min(1, dread*0.9 + (player.sanity < 25 && state !== 'menu' ? 0.25 : 0)));

  // audio listener
  if(A.ctx){
    camera.getWorldDirection(_d);
    A.setListener(camera.position.x, camera.position.y, camera.position.z, _d.x, _d.y, _d.z);
    if(state === 'play' || state === 'journal') A.ambience(dt, dread, player.x, player.z, director.hush);
  }

  // HUD
  if(captionT > 0){ captionT -= dt; if(captionT <= 0) $('caption').style.opacity = '0'; }
  if(glitchT > 0){ glitchT -= dt; canvas.style.transform = `translate(${(Math.random()-0.5)*14}px, ${(Math.random()-0.5)*6}px)`; canvas.style.filter = Math.random() < 0.5 ? 'hue-rotate(90deg) contrast(1.6)' : 'invert(0.15)'; }
  else if(canvas.style.transform){ canvas.style.transform = ''; canvas.style.filter = nightVision ? 'grayscale(1) sepia(1) hue-rotate(60deg) saturate(2.2) brightness(1.15) contrast(1.1)' : ''; }
  hudT -= dt; if(hudT <= 0 && state !== 'menu'){ hudT = 0.1; updateHUD(); }
  lbT -= dt; if(lbT <= 0 && lbGlitch){ lbT = 0.3; redrawLeaderboard(); }
}

// boot
world.setDread(0);
redrawLeaderboard(); redrawScreen();
requestAnimationFrame(frame);
window.__TOTT = { player, hands, director, world, PH, equip, get state(){ return state; }, get evidenceLog(){ return evidenceLog; }, landmarks: L, physicsStep, grab, release, startGame, simulate,
  setDifficulty(d){ difficulty = d; }, get lagT(){ return lagT; }, MAP, setGuess(g){ guess = g; renderJournal(); }, get guess(){ return guess; }, evidenceMarks:() => evidenceMarks, openJournal, closeJournal, endGame, camera };
showHotbar();
