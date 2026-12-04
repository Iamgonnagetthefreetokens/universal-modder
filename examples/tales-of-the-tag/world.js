// ============================================================
//  world.js — the Forest. Low-poly, flat-shaded, pixel textures.
//  Builds meshes AND registers physics colliders.
// ============================================================
import * as THREE from 'three';
import { addBox, addRamp, addCylinder, addRing, clearColliders, WORLD_R } from './physics.js';

// ---------- seeded RNG so the forest is the same every visit ----------
export function mulberry32(a){ return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- pixel textures ----------
export function canvasTex(w, h, draw, repeat=[1,1]){
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapNearestFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function px(g, x, y, r, gg, b){ g.fillStyle = `rgb(${r|0},${gg|0},${b|0})`; g.fillRect(x, y, 1, 1); }

const grassTex = canvasTex(32, 32, (g, w, h) => {
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){
    const v = 0.82 + Math.random()*0.28, leaf = Math.random() < 0.06;
    if(leaf) px(g, x, y, 120*v, 96*v, 50*v);
    else px(g, x, y, 96*v, 142*v, 58*v);
  }
}, [44, 44]);

const plankTex = canvasTex(32, 32, (g, w, h) => {
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){
    const v = 0.85 + Math.random()*0.2;
    const seam = (y % 8 === 0) || ((x + (Math.floor(y/8)%2)*13) % 26 === 0);
    if(seam) px(g, x, y, 92*v, 60*v, 34*v);
    else px(g, x, y, 178*v, 132*v, 84*v);
  }
});

const barkTex = canvasTex(16, 32, (g, w, h) => {
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){
    const v = 0.8 + Math.random()*0.25, stripe = (x % 4 === 0) ? 0.72 : 1;
    px(g, x, y, 112*v*stripe, 78*v*stripe, 50*v*stripe);
  }
}, [3, 6]);

const ringsTex = canvasTex(64, 64, (g, w, h) => {
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){
    const d = Math.hypot(x-32, y-32), ring = Math.floor(d/2.5) % 2;
    const v = 0.9 + Math.random()*0.12;
    if(d > 30) px(g, x, y, 100*v, 70*v, 44*v);
    else if(ring) px(g, x, y, 196*v, 150*v, 98*v);
    else px(g, x, y, 170*v, 124*v, 78*v);
  }
});

const dirtTex = canvasTex(16, 16, (g, w, h) => {
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){
    const v = 0.82 + Math.random()*0.3;
    px(g, x, y, 138*v, 104*v, 66*v);
  }
}, [1, 6]);

// ---------- materials ----------
export const MAT = {
  grass: new THREE.MeshLambertMaterial({ map:grassTex }),
  wood:  new THREE.MeshLambertMaterial({ map:plankTex, flatShading:true }),
  darkWood: new THREE.MeshLambertMaterial({ color:0x6b4a2c, map:plankTex, flatShading:true }),
  bark:  new THREE.MeshLambertMaterial({ map:barkTex, flatShading:true }),
  stumpBark: new THREE.MeshLambertMaterial({ map:barkTex, flatShading:true, side:THREE.DoubleSide }),
  rings: new THREE.MeshLambertMaterial({ map:ringsTex }),
  stone: new THREE.MeshLambertMaterial({ color:0x8c9094, flatShading:true }),
  dirt:  new THREE.MeshLambertMaterial({ map:dirtTex, polygonOffset:true, polygonOffsetFactor:-2 }),
  rope:  new THREE.MeshLambertMaterial({ color:0xc9b48a }),
  red:   new THREE.MeshLambertMaterial({ color:0xc8241c, flatShading:true }),
  metal: new THREE.MeshLambertMaterial({ color:0x5d6166, flatShading:true }),
  dark:  new THREE.MeshLambertMaterial({ color:0x1c1c1c, flatShading:true }),
  white: new THREE.MeshLambertMaterial({ color:0xf2f2f2, flatShading:true }),
};

export function mesh(geo, mat, x=0, y=0, z=0, cast=true, recv=true){
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv;
  return m;
}

// solid wood box with collider
export function woodBox(scene, x, y, z, hx, hy, hz, mat=MAT.wood, yaw=0, collide=true){
  const m = mesh(new THREE.BoxGeometry(hx*2, hy*2, hz*2), mat, x, y, z);
  m.rotation.y = yaw;
  scene.add(m);
  if(collide) addBox(x, y, z, hx, hy, hz, 'wood', yaw);
  return m;
}


// ============================================================
//  shared builders (used by the Forest and the Canyons)
// ============================================================
export function buildAtmosphere(scene, P){
  // ---------- sky dome ----------
  const skyUniforms = {
    top:     { value:new THREE.Color(P.top) },
    horizon: { value:new THREE.Color(P.hor) },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(450, 24, 12),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms, side:THREE.BackSide, depthWrite:false, fog:false,
      vertexShader:`varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader:`uniform vec3 top; uniform vec3 horizon; varying vec3 vP;
        void main(){ float h = clamp(vP.y*1.6, 0.0, 1.0); gl_FragColor = vec4(mix(horizon, top, pow(h, 0.7)), 1.0);
        #include <colorspace_fragment>
        }`,
    })
  );
  sky.renderOrder = -1;
  scene.add(sky);
  scene.fog = new THREE.Fog(P.hor, P.fogNear, P.fogFar);
  scene.background = new THREE.Color(P.hor);

  // ---------- lights ----------
  const hemi = new THREE.HemisphereLight(P.hemiSky, P.hemiGround, P.hemiInt ?? 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(P.sun, P.sunInt ?? 2.5);
  sun.position.set(38, 80, 22);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -62; sc.right = 62; sc.top = 62; sc.bottom = -62; sc.near = 10; sc.far = 220;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
  scene.add(sun); scene.add(sun.target);

  const calm = { top:new THREE.Color(P.top), hor:new THREE.Color(P.hor), sun:new THREE.Color(P.sun), hemi:new THREE.Color(P.hemiSky) };
  const dread = { top:new THREE.Color(P.dTop), hor:new THREE.Color(P.dHor), sun:new THREE.Color(P.dSun), hemi:new THREE.Color(P.dHemi) };
  const tmpC = new THREE.Color();
  const sunI = P.sunInt ?? 2.5, hemiI = P.hemiInt ?? 1.15;
  function setDread(k, flicker=0){
    skyUniforms.top.value.copy(calm.top).lerp(dread.top, k);
    skyUniforms.horizon.value.copy(calm.hor).lerp(dread.hor, k);
    tmpC.copy(calm.hor).lerp(dread.hor, k);
    scene.fog.color.copy(tmpC); scene.background.copy(tmpC);
    scene.fog.near = P.fogNear*(1 - 0.8*k); scene.fog.far = P.fogFar - (P.fogFar - 50)*k;
    sun.color.copy(calm.sun).lerp(dread.sun, k);
    sun.intensity = (sunI - (sunI-0.3)*k) * (1 - flicker);
    hemi.color.copy(calm.hemi).lerp(dread.hemi, k);
    hemi.intensity = hemiI - (hemiI-0.35)*k;
  }
  return { sun, hemi, skyUniforms, setDread };
}

// the round spawn room: computer, leaderboard, mirror (Forest = the stump)
export function buildSpawnRoom(scene, L, S, { wall, collideMat='bark', roofMats, label, mapName, roots=false }){
  L.stump = S;
  const doorA = -Math.PI/2, doorHalf = 0.24;   // door faces -Z (toward the forest)
  addRing(S.x, S.z, S.rIn, S.rOut, 0, S.h, [[doorA, doorHalf]], collideMat);
  const theta0 = Math.PI + doorHalf, thetaLen = Math.PI*2 - doorHalf*2;
  const outer = mesh(new THREE.CylinderGeometry(S.rOut, S.rOut+0.5, S.h, 16, 1, true, theta0, thetaLen), wall, S.x, S.h/2, S.z);
  const inner = mesh(new THREE.CylinderGeometry(S.rIn, S.rIn, S.h, 16, 1, true, theta0, thetaLen), wall, S.x, S.h/2, S.z);
  scene.add(outer, inner);
  // roof (tree rings on top), walkable
  addCylinder(S.x, S.z, S.rOut+0.3, S.h, S.h+0.5, 'wood');
  const roof = mesh(new THREE.CylinderGeometry(S.rOut+0.3, S.rOut+0.3, 0.5, 16), roofMats, S.x, S.h+0.25, S.z);
  scene.add(roof);
  const ceiling = mesh(new THREE.CircleGeometry(S.rIn, 16), MAT.darkWood, S.x, S.h-0.01, S.z, false, false);
  ceiling.rotation.x = Math.PI/2; scene.add(ceiling);
  const floor = mesh(new THREE.CircleGeometry(S.rIn, 16), MAT.wood, S.x, 0.02, S.z, false, true);
  floor.rotation.x = -Math.PI/2; scene.add(floor);
  // door jambs
  for(const s of [-1, 1]){
    const a = doorA + s*doorHalf;
    const jx = S.x + Math.cos(a)*(S.rIn+S.rOut)/2, jz = S.z + Math.sin(a)*(S.rIn+S.rOut)/2;
    const j = mesh(new THREE.BoxGeometry(0.9, S.h, 0.5), MAT.darkWood, jx, S.h/2, jz);
    j.rotation.y = -a; scene.add(j);
  }
  // roots
  if(roots) for(let i = 0; i < 9; i++){
    const a = i/9*Math.PI*2 + 0.3;
    if(Math.abs(Math.atan2(Math.sin(a-doorA), Math.cos(a-doorA))) < 0.5) continue;
    const r = mesh(new THREE.ConeGeometry(1.1, 4, 5), MAT.bark, S.x+Math.cos(a)*(S.rOut+1.1), 0.5, S.z+Math.sin(a)*(S.rOut+1.1));
    r.rotation.order = 'YXZ'; r.rotation.set(Math.PI/2.4, -a + Math.PI/2, 0);
    scene.add(r);
  }
  // interior light
  const stumpLight = new THREE.PointLight(0xffd9a0, 30, 16, 1.6);
  stumpLight.position.set(S.x, S.h-1.2, S.z);
  scene.add(stumpLight);
  const bulb = mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color:0xfff1c8 }), S.x, S.h-1.0, S.z, false, false);
  scene.add(bulb);

  // computer (south interior wall)
  L.computer = { x:S.x, y:1.0, z:S.z+4.9 };
  woodBox(scene, S.x, 0.45, S.z+5.2, 1.4, 0.45, 0.5, MAT.darkWood);
  const monitor = mesh(new THREE.BoxGeometry(1.6, 1.1, 0.35), MAT.dark, S.x, 1.55, S.z+5.4);
  scene.add(monitor);
  const screenCanvas = document.createElement('canvas'); screenCanvas.width = 128; screenCanvas.height = 88;
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.magFilter = THREE.NearestFilter; screenTex.colorSpace = THREE.SRGBColorSpace;
  const screen = mesh(new THREE.PlaneGeometry(1.4, 0.92), new THREE.MeshBasicMaterial({ map:screenTex }), S.x, 1.55, S.z+5.22, false, false);
  screen.rotation.y = Math.PI; scene.add(screen);
  const kb = mesh(new THREE.BoxGeometry(1.0, 0.06, 0.32), MAT.dark, S.x, 0.93, S.z+4.9);
  scene.add(kb);
  function drawScreen(lines){
    const g = screenCanvas.getContext('2d');
    g.fillStyle = '#031a06'; g.fillRect(0, 0, 128, 88);
    g.fillStyle = '#39ff5a'; g.font = '9px monospace';
    lines.forEach((l, i) => g.fillText(l, 5, 12+i*11));
    screenTex.needsUpdate = true;
  }

  // leaderboard (west interior wall)
  const lbCanvas = document.createElement('canvas'); lbCanvas.width = 192; lbCanvas.height = 160;
  const lbTex = new THREE.CanvasTexture(lbCanvas);
  lbTex.magFilter = THREE.NearestFilter; lbTex.colorSpace = THREE.SRGBColorSpace;
  const lb = mesh(new THREE.PlaneGeometry(2.6, 2.15), new THREE.MeshBasicMaterial({ map:lbTex }), S.x-5.75, 2.2, S.z, false, false);
  lb.rotation.y = Math.PI/2; scene.add(lb);
  const lbFrame = mesh(new THREE.BoxGeometry(0.12, 2.4, 2.85), MAT.darkWood, S.x-5.85, 2.2, S.z);
  scene.add(lbFrame);
  function drawLeaderboard(roomCode, entries, glitch=false){
    const g = lbCanvas.getContext('2d');
    g.fillStyle = '#101418'; g.fillRect(0, 0, 192, 160);
    g.fillStyle = '#fff'; g.font = 'bold 11px monospace';
    g.fillText(`ROOM ID: ${roomCode}`, 8, 16);
    g.fillText(mapName + '   PLAYERS: ' + entries.length + '/10', 8, 30);
    g.fillStyle = '#555'; g.fillRect(8, 36, 176, 1);
    entries.forEach((e, i) => {
      const y = 52 + i*15;
      g.fillStyle = e.color; g.fillRect(10, y-9, 10, 10);
      g.fillStyle = glitch && Math.random() < 0.4 ? '#ff2a2a' : '#fff';
      g.font = '11px monospace';
      g.fillText(e.name, 26, y);
      g.fillStyle = '#888'; g.fillText(e.muted ? 'MUTED' : 'MUTE', 140, y);
    });
    lbTex.needsUpdate = true;
  }

  // mirror (east interior wall) — rendered by game.js
  L.mirror = { x:S.x+5.85, y:1.75, z:S.z, w:2.3, h:2.8 };
  const mirrorFrame = mesh(new THREE.BoxGeometry(0.15, 3.1, 2.6), MAT.darkWood, S.x+5.95, 1.75, S.z);
  scene.add(mirrorFrame);

  // "FOREST" sign above the door, outside
  const signC = document.createElement('canvas'); signC.width = 96; signC.height = 24;
  { const g = signC.getContext('2d'); g.fillStyle = '#5a3b22'; g.fillRect(0, 0, 96, 24); g.fillStyle = '#ffe9b0'; g.font = 'bold 14px monospace'; g.textAlign = 'center'; g.fillText(label, 48, 17); }
  const signT = new THREE.CanvasTexture(signC); signT.magFilter = THREE.NearestFilter; signT.colorSpace = THREE.SRGBColorSpace;
  const sign = mesh(new THREE.PlaneGeometry(3, 0.75), new THREE.MeshLambertMaterial({ map:signT }), S.x, S.h-1.0, S.z-S.rOut-0.32, false, false);
  sign.rotation.y = Math.PI; scene.add(sign);

  return { drawScreen, drawLeaderboard, light:stumpLight };
}

// ============================================================
export function buildWorld(scene){
  clearColliders();
  const rng = mulberry32(1337);
  const R = (a, b) => a + rng()*(b-a);
  const L = {}; // landmarks

  const atmo = buildAtmosphere(scene, {
    top:0x5fa8e6, hor:0xd6ebf4, sun:0xfff0d6, hemiSky:0xd4ecff, hemiGround:0x55683a,
    dTop:0x1b0d10, dHor:0x3d1c1e, dSun:0xff6040, dHemi:0x60383a, fogNear:30, fogFar:150,
  });
  const { sun, hemi } = atmo;

  // ---------- ground ----------
  const groundGeo = new THREE.PlaneGeometry(150, 150, 60, 60);
  groundGeo.rotateX(-Math.PI/2);
  const colors = [];
  const pos = groundGeo.attributes.position;
  for(let i = 0; i < pos.count; i++){
    const x = pos.getX(i), z = pos.getZ(i);
    const n = Math.sin(x*0.13)*Math.cos(z*0.11) + Math.sin(x*0.05+z*0.07)*0.6;
    const v = 0.88 + n*0.08 + rng()*0.06;
    colors.push(v, v*(1+n*0.03), v*0.95);
    if(Math.hypot(x, z) > WORLD_R + 6) pos.setY(i, (rng()*0.6) + (Math.hypot(x,z)-WORLD_R-6)*0.08);
  }
  groundGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  groundGeo.computeVertexNormals();
  const groundMat = MAT.grass.clone(); groundMat.vertexColors = true;
  const ground = mesh(groundGeo, groundMat, 0, 0, 0, false, true);
  scene.add(ground);

  // dirt paths (stump door → treehouse ramp, → siren, → gazebo)
  const path = (x0, z0, x1, z1, w=2.2) => {
    const len = Math.hypot(x1-x0, z1-z0);
    const m = mesh(new THREE.PlaneGeometry(w, len), MAT.dirt, (x0+x1)/2, 0.015, (z0+z1)/2, false, true);
    m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI/2, Math.atan2(x1-x0, z1-z0), 0);
    scene.add(m);
  };
  path(0, 22, -2, 10); path(-2, 10, -8.5, 18.5); path(-2, 10, 14, 12); path(-2, 10, 4, -2);
  path(-21, 30, -23, 22); path(-2, 10, -24, 17, 1.8); path(4, -2, -36, 1, 1.8);

  // ============================================================
  //  THE STUMP — spawn room with computer, mirror, leaderboard
  // ============================================================
  const S = { x:0, z:30, rOut:7, rIn:6.2, h:6 };
  const room = buildSpawnRoom(scene, L, S, { wall:MAT.stumpBark, collideMat:'bark', roofMats:[MAT.bark, MAT.rings, MAT.wood], label:'THE STUMP', mapName:'FOREST', roots:true });
  const { drawScreen, drawLeaderboard, light:stumpLight } = room;

  // ---------- stump ramp (down the west side to the gazebo) ----------
  const rampTop = { x:S.x-6.9, y:S.h+0.5, z:S.z }, rampFoot = { x:S.x-21, y:0, z:S.z };
  addRamp(rampFoot.x, rampFoot.y, rampFoot.z, rampTop.x, rampTop.y, rampTop.z, 2.6, 'wood');
  {
    const len = Math.hypot(rampTop.x-rampFoot.x, rampTop.y-rampFoot.y);
    const m = mesh(new THREE.BoxGeometry(2.6, 0.3, len), MAT.wood, (rampTop.x+rampFoot.x)/2, (rampTop.y+rampFoot.y)/2 - 0.15, S.z);
    m.rotation.order = 'YXZ'; m.rotation.set(-Math.atan2(rampTop.y-rampFoot.y, rampTop.x-rampFoot.x), Math.PI/2, 0);
    scene.add(m);
    // posts + rails
    for(let i = 0; i <= 6; i++){
      const t = i/6, x = rampFoot.x + (rampTop.x-rampFoot.x)*t, y = rampFoot.y + (rampTop.y-rampFoot.y)*t;
      for(const s of [-1, 1]) scene.add(mesh(new THREE.BoxGeometry(0.15, 1.0+y, 0.15), MAT.darkWood, x, (1.0+y)/2, S.z+s*1.35));
    }
    for(const s of [-1, 1]){
      const r = mesh(new THREE.BoxGeometry(0.1, 0.1, len), MAT.darkWood, (rampTop.x+rampFoot.x)/2, (rampTop.y+rampFoot.y)/2 + 1.0, S.z+s*1.35);
      r.rotation.order = 'YXZ'; r.rotation.set(-Math.atan2(rampTop.y-rampFoot.y, rampTop.x-rampFoot.x), Math.PI/2, 0);
      scene.add(r);
    }
  }
  L.daisyPath = [
    { x:S.x, y:S.h+0.5+0.9, z:S.z }, { x:rampTop.x+0.4, y:rampTop.y+0.9, z:S.z },
    { x:rampFoot.x, y:0.9, z:S.z }, { x:-23, y:1.25, z:23 }, { x:-24, y:1.25, z:20 },
  ];

  // ============================================================
  //  GAZEBO
  // ============================================================
  const G = { x:-24, z:20 };
  L.gazebo = G;
  addCylinder(G.x, G.z, 4, 0, 0.35, 'wood');
  scene.add(mesh(new THREE.CylinderGeometry(4, 4.1, 0.35, 8), MAT.wood, G.x, 0.175, G.z));
  for(let i = 0; i < 8; i++){
    const a = i/8*Math.PI*2 + Math.PI/8;
    const x = G.x + Math.cos(a)*3.7, z = G.z + Math.sin(a)*3.7;
    scene.add(mesh(new THREE.CylinderGeometry(0.13, 0.13, 3.0, 6), MAT.darkWood, x, 1.85, z));
    addCylinder(x, z, 0.13, 0.35, 3.35, 'wood');
    if(i !== 1 && i !== 5){ // low rails, with gaps for entrances
      const b = (i+0.5)/8*Math.PI*2 + Math.PI/8;
      const rail = mesh(new THREE.BoxGeometry(2.7, 0.1, 0.1), MAT.darkWood, G.x+Math.cos(b)*3.55, 1.2, G.z+Math.sin(b)*3.55);
      rail.rotation.y = -b + Math.PI/2; scene.add(rail);
    }
  }
  scene.add(mesh(new THREE.ConeGeometry(4.9, 1.8, 8), MAT.red, G.x, 4.25, G.z));
  addCylinder(G.x, G.z, 4.4, 3.35, 3.8, 'wood');

  // ============================================================
  //  TREEHOUSE (the big central tree)
  // ============================================================
  const T = { x:-4, z:-8, deckY:9 };
  L.treehouse = T;
  // deck: x -11..3, z -15..-1
  woodBox(scene, T.x, T.deckY-0.2, T.z, 7, 0.2, 7, MAT.wood);
  // railings with gaps (ramp on south-west, bridge on east)
  const rail = (x, z, hx, hz) => woodBox(scene, x, T.deckY+0.5, z, hx, 0.5, hz, MAT.darkWood);
  rail(T.x-7+0.075, T.z, 0.075, 7);                         // west
  rail(T.x+1.5, T.z+7-0.075, 5.5, 0.075);                   // south (gap x -11..-7 for ramp)
  rail(T.x, T.z-7+0.075, 7, 0.075);                         // north
  rail(T.x+7-0.075, T.z+3.5, 0.075, 3.5);                   // east, south of bridge
  rail(T.x+7-0.075, T.z-5.5, 0.075, 1.5);                   // east, north of bridge
  // support posts
  for(const [dx, dz] of [[-6.6,-6.6],[6.6,-6.6],[-6.6,6.6],[6.6,6.6]]){
    scene.add(mesh(new THREE.CylinderGeometry(0.22, 0.25, T.deckY, 6), MAT.darkWood, T.x+dx, T.deckY/2, T.z+dz));
    addCylinder(T.x+dx, T.z+dz, 0.24, 0, T.deckY-0.4, 'wood');
  }
  // little hut roof in the NW corner
  for(const [dx, dz] of [[-6.5,-6.5],[-2,-6.5],[-6.5,-2.5],[-2,-2.5]]){
    scene.add(mesh(new THREE.BoxGeometry(0.2, 2.8, 0.2), MAT.darkWood, T.x+dx, T.deckY+1.4, T.z+dz));
  }
  woodBox(scene, T.x-4.25, T.deckY+2.9, T.z-4.5, 2.6, 0.12, 2.4, MAT.darkWood);
  // the ramp up (from the south)
  addRamp(T.x-4.5, 0, 18, T.x-4.5, T.deckY, T.z+7.05, 2.6, 'wood');
  {
    const y0 = 0, z0 = 18, z1 = T.z+7.05, len = Math.hypot(T.deckY, z0-z1);
    const m = mesh(new THREE.BoxGeometry(2.6, 0.3, len), MAT.wood, T.x-4.5, T.deckY/2-0.15, (z0+z1)/2);
    m.rotation.x = Math.atan2(T.deckY, z0-z1);
    scene.add(m);
    for(let i = 0; i <= 7; i++){
      const t = i/7, z = z0 + (z1-z0)*t, y = T.deckY*t;
      for(const s of [-1, 1]) scene.add(mesh(new THREE.BoxGeometry(0.14, 1+y, 0.14), MAT.darkWood, T.x-4.5+s*1.35, (1+y)/2, z));
    }
  }

  // ============================================================
  //  PBBV'S BRIDGE + far platform
  // ============================================================
  const P = { x:18, z:-12, deckY:9 };
  L.platform = P;
  woodBox(scene, P.x, P.deckY-0.2, P.z, 4, 0.2, 4, MAT.wood);
  for(const [x, z, hx, hz] of [[P.x+4-0.075, P.z, 0.075, 4], [P.x, P.z-4+0.075, 4, 0.075], [P.x, P.z+4-0.075, 4, 0.075],
                               [P.x-4+0.075, P.z-2.75, 0.075, 1.25], [P.x-4+0.075, P.z+2.75, 0.075, 1.25]]){
    woodBox(scene, x, P.deckY+0.5, z, hx, 0.5, hz, MAT.darkWood);
  }
  // bridge: x 3..14 at z = -12
  const bx0 = T.x+7, bx1 = P.x-4;
  addBox((bx0+bx1)/2, P.deckY-0.15, -12, (bx1-bx0)/2, 0.15, 1.0, 'wood');
  for(let x = bx0+0.3; x < bx1; x += 0.6){
    const sag = Math.sin((x-bx0)/(bx1-bx0)*Math.PI)*0.08;
    scene.add(mesh(new THREE.BoxGeometry(0.45, 0.12, 2.0), MAT.wood, x, P.deckY-0.1-sag, -12));
  }
  for(const s of [-1, 1]){
    const r = mesh(new THREE.CylinderGeometry(0.04, 0.04, bx1-bx0, 4), MAT.rope, (bx0+bx1)/2, P.deckY+0.95, -12+s*1.0);
    r.rotation.z = Math.PI/2; scene.add(r);
    for(let x = bx0; x <= bx1+0.01; x += (bx1-bx0)/4){
      scene.add(mesh(new THREE.BoxGeometry(0.12, 1.0, 0.12), MAT.darkWood, x, P.deckY+0.5, -12+s*1.0));
    }
  }
  L.bridge = { x0:bx0+0.8, x1:bx1-0.8, z:-12, y:P.deckY+0.9 };

  // ============================================================
  //  THE SIREN
  // ============================================================
  const SI = { x:14, z:12 };
  L.siren = SI;
  scene.add(mesh(new THREE.CylinderGeometry(0.16, 0.2, 7.5, 6), MAT.metal, SI.x, 3.75, SI.z));
  addCylinder(SI.x, SI.z, 0.2, 0, 7.5, 'stone');
  const horn = new THREE.Group();
  horn.add(mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), MAT.red));
  const cone = mesh(new THREE.CylinderGeometry(0.55, 0.25, 0.8, 8, 1, true), MAT.metal);
  cone.rotation.x = Math.PI/2; cone.position.z = -0.75; horn.add(cone);
  horn.position.set(SI.x, 7.8, SI.z); horn.rotation.y = 2.4;
  scene.add(horn);
  const sirenLampMat = new THREE.MeshBasicMaterial({ color:0x551010 });
  const sirenLamp = mesh(new THREE.SphereGeometry(0.22, 8, 6), sirenLampMat, SI.x, 8.4, SI.z, false, false);
  scene.add(sirenLamp);
  // mute button box at the base
  const btnBox = mesh(new THREE.BoxGeometry(0.6, 0.8, 0.35), MAT.metal, SI.x, 1.1, SI.z-0.3);
  scene.add(btnBox);
  const btn = mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 10), MAT.red, SI.x, 1.15, SI.z-0.5, false, false);
  btn.rotation.x = Math.PI/2; scene.add(btn);
  L.sirenButton = { x:SI.x, y:1.15, z:SI.z-0.5, mesh:btn };

  // ============================================================
  //  TUTORIAL FENCE (west)
  // ============================================================
  const fence = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1-x0, z1-z0), yaw = Math.atan2(x1-x0, z1-z0);
    const n = Math.max(1, Math.round(len/2));
    for(let i = 0; i <= n; i++){
      const t = i/n; scene.add(mesh(new THREE.BoxGeometry(0.18, 1.3, 0.18), MAT.darkWood, x0+(x1-x0)*t, 0.65, z0+(z1-z0)*t));
    }
    for(const h of [0.45, 1.0]){
      const b = mesh(new THREE.BoxGeometry(0.08, 0.14, len), MAT.wood, (x0+x1)/2, h, (z0+z1)/2);
      b.rotation.y = yaw; scene.add(b);
    }
    addBox((x0+x1)/2, 0.65, (z0+z1)/2, 0.1, 0.65, len/2, 'wood', yaw);
  };
  fence(-37, -12, -37, -1.6); fence(-37, 1.6, -37, 12);
  fence(-37, -12, -50, -12); fence(-37, 12, -50, 12);
  {
    const c = document.createElement('canvas'); c.width = 96; c.height = 24;
    const g = c.getContext('2d'); g.fillStyle = '#e9dcc0'; g.fillRect(0, 0, 96, 24);
    g.fillStyle = '#2b1d10'; g.font = 'bold 14px monospace'; g.textAlign = 'center'; g.fillText('TUTORIAL', 48, 17);
    const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
    const s = mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshLambertMaterial({ map:t, side:THREE.DoubleSide }), -36.8, 2.2, 0, false, false);
    s.rotation.y = Math.PI/2; scene.add(s);
    for(const z of [-1.4, 1.4]) scene.add(mesh(new THREE.BoxGeometry(0.15, 2.6, 0.15), MAT.darkWood, -36.9, 1.3, z));
  }
  // practice planks inside the tutorial
  woodBox(scene, -44, 0.6, -6, 1.5, 0.6, 1.5, MAT.wood);
  woodBox(scene, -46, 1.2, -2, 1.2, 1.2, 1.2, MAT.wood);
  L.tutorialEdge = { x:-35.5, z:0 };

  // ============================================================
  //  FALLEN LOG + NORTH ROCKS
  // ============================================================
  const LOG = { x:22, z:26, yaw:0.35 };
  {
    const m = mesh(new THREE.CylinderGeometry(0.7, 0.8, 11, 8), MAT.bark, LOG.x, 0.7, LOG.z);
    m.rotation.order = 'YXZ'; m.rotation.set(0, LOG.yaw, Math.PI/2);
    scene.add(m);
    for(const s of [-1, 1]){
      const cap = mesh(new THREE.CircleGeometry(0.75, 8), MAT.rings, LOG.x + Math.cos(LOG.yaw)*5.5*s, 0.7, LOG.z - Math.sin(LOG.yaw)*5.5*s, false, false);
      cap.rotation.y = LOG.yaw + (s > 0 ? Math.PI/2 : -Math.PI/2); scene.add(cap);
    }
    addBox(LOG.x, 0.7, LOG.z, 5.5, 0.62, 0.62, 'bark', LOG.yaw);
  }
  L.log = LOG;
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rock = (x, z, r, hs=0.8) => {
    const m = mesh(rockGeo, MAT.stone, x, r*hs*0.55, z);
    m.scale.set(r, r*hs, r*0.9); m.rotation.y = rng()*6;
    scene.add(m);
    addCylinder(x, z, r*0.85, 0, r*hs*1.35, 'stone');
  };
  rock(-3, -45, 2.6, 0.9); rock(2.5, -46.5, 2.0); rock(5.5, -43, 1.6); rock(-6.5, -42, 1.4); rock(0, -49, 1.8);
  L.rocks = { x:1, z:-44 };
  // scattered rocks
  for(const [x, z, r] of [[26,-30,1.4],[-30,-30,1.6],[34,10,1.1],[-14,36,1.2],[30,38,1.5],[-42,28,1.3],[8,22,0.8],[-18,-24,1.0]]) rock(x, z, r);

  // ============================================================
  //  TREES (instanced) — giant Gorilla Tag forest trees
  // ============================================================
  const avoid = [
    [S.x, S.z, 11], [G.x, G.z, 7.5], [T.x, T.z, 1], [P.x, P.z, 1], [SI.x, SI.z, 4], [LOG.x, LOG.z, 7], [L.rocks.x, L.rocks.z, 8],
  ];
  const inBox = (x, z, x0, x1, z0, z1) => x > x0 && x < x1 && z > z0 && z < z1;
  const okSpot = (x, z, r) => {
    for(const [ax, az, ar] of avoid) if(Math.hypot(x-ax, z-az) < ar + r + 1.5) return false;
    if(inBox(x, z, -13, 5, -18, 2)) return false;          // treehouse deck footprint
    if(inBox(x, z, 13, 24, -18, -6)) return false;         // platform footprint
    if(inBox(x, z, 1, 16, -15, -9)) return false;          // under the bridge
    if(inBox(x, z, -11.5, -5.5, -2, 20)) return false;     // treehouse ramp
    if(inBox(x, z, -23, -5, 26.5, 33.5)) return false;     // stump ramp
    if(inBox(x, z, -52, -35, -14, 14)) return false;       // tutorial
    if(inBox(x, z, -4, 4, 15, 24)) return false;           // in front of the stump door
    return true;
  };
  const trees = [];
  // the two hero trees
  trees.push({ x:T.x, z:T.z, r:2.4, h:34, hero:true });
  trees.push({ x:P.x, z:P.z, r:1.6, h:27, hero:true });
  let tries = 0;
  while(trees.length < 62 && tries < 4000){
    tries++;
    const a = rng()*Math.PI*2, d = Math.sqrt(rng())*(WORLD_R-3);
    const x = Math.cos(a)*d, z = Math.sin(a)*d, r = R(0.7, 1.45);
    if(!okSpot(x, z, r)) continue;
    if(trees.some(t => Math.hypot(t.x-x, t.z-z) < t.r + r + 6)) continue;
    trees.push({ x, z, r, h:R(17, 27) });
  }
  // border ring (outside the play area, blocks the horizon)
  for(let i = 0; i < 70; i++){
    const a = i/70*Math.PI*2 + R(-0.03, 0.03), d = WORLD_R + R(3, 14);
    trees.push({ x:Math.cos(a)*d, z:Math.sin(a)*d, r:R(1.0, 1.8), h:R(20, 30), border:true });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.85, 1, 1, 7); trunkGeo.translate(0, 0.5, 0);
  const leafGeo = new THREE.IcosahedronGeometry(1, 0);
  const trunkIM = new THREE.InstancedMesh(trunkGeo, MAT.bark, trees.length);
  const leafCount = trees.length*6;
  const leafMat = new THREE.MeshLambertMaterial({ flatShading:true });
  const leafIM = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  trunkIM.castShadow = leafIM.castShadow = true;
  trunkIM.receiveShadow = leafIM.receiveShadow = true;
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), E = new THREE.Euler();
  const leafCol = new THREE.Color();
  let li = 0;
  trees.forEach((t, i) => {
    M4.compose(V.set(t.x, 0, t.z), Q.setFromEuler(E.set(0, rng()*6, 0)), SC.set(t.r, t.h, t.r));
    trunkIM.setMatrixAt(i, M4);
    if(!t.border) addCylinder(t.x, t.z, t.r, 0, t.h, 'bark');
    const blobs = t.hero ? 6 : 5;
    for(let k = 0; k < blobs; k++){
      const s = (t.hero ? R(5.5, 8) : R(3.6, 5.6));
      const a = rng()*Math.PI*2, d = k === 0 ? 0 : R(1.5, t.hero ? 6 : 3.8);
      const y = t.h - R(0, t.hero ? 9 : 5) + (k === 0 ? 1.5 : 0);
      M4.compose(V.set(t.x+Math.cos(a)*d, y, t.z+Math.sin(a)*d), Q.setFromEuler(E.set(rng(), rng()*6, rng())), SC.set(s, s*R(0.7, 0.95), s));
      leafIM.setMatrixAt(li, M4);
      leafCol.setHSL(R(0.25, 0.32), R(0.45, 0.6), R(0.2, 0.3));
      leafIM.setColorAt(li, leafCol);
      li++;
    }
  });
  leafIM.count = li;
  scene.add(trunkIM, leafIM);
  L.trees = trees.filter(t => !t.border);

  // bushes, ferns and mushrooms
  const bushGeo = new THREE.IcosahedronGeometry(1, 0);
  const bushIM = new THREE.InstancedMesh(bushGeo, new THREE.MeshLambertMaterial({ flatShading:true }), 90);
  bushIM.castShadow = true;
  let bi = 0;
  for(let n = 0; n < 400 && bi < 90; n++){
    const a = rng()*Math.PI*2, d = Math.sqrt(rng())*(WORLD_R+4);
    const x = Math.cos(a)*d, z = Math.sin(a)*d;
    if(!okSpot(x, z, 0.5) && d < WORLD_R) continue;
    if(trees.some(t => !t.border && Math.hypot(t.x-x, t.z-z) < t.r+0.8)) continue;
    const s = R(0.5, 1.2);
    M4.compose(V.set(x, s*0.35, z), Q.setFromEuler(E.set(0, rng()*6, 0)), SC.set(s*1.3, s*0.8, s*1.2));
    bushIM.setMatrixAt(bi, M4);
    leafCol.setHSL(R(0.22, 0.3), R(0.45, 0.6), R(0.22, 0.32));
    bushIM.setColorAt(bi, leafCol);
    bi++;
  }
  bushIM.count = bi;
  scene.add(bushIM);
  const shroomCap = new THREE.MeshLambertMaterial({ color:0xd23a2a, flatShading:true });
  for(let n = 0; n < 18; n++){
    const t = L.trees[Math.floor(rng()*L.trees.length)];
    const a = rng()*Math.PI*2, x = t.x+Math.cos(a)*(t.r+0.3), z = t.z+Math.sin(a)*(t.r+0.3);
    scene.add(mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.2, 5), MAT.white, x, 0.1, z, false));
    scene.add(mesh(new THREE.ConeGeometry(0.16, 0.12, 6), shroomCap, x, 0.24, z, false));
  }

  // distant mountains & clouds
  const mtMat = new THREE.MeshLambertMaterial({ color:0x6f8f7a, flatShading:true, fog:true });
  for(let i = 0; i < 18; i++){
    const a = i/18*Math.PI*2 + R(-0.1, 0.1), d = R(200, 280), h = R(50, 110);
    const m = mesh(new THREE.ConeGeometry(R(45, 80), h, 6), mtMat, Math.cos(a)*d, h/2-4, Math.sin(a)*d, false, false);
    m.rotation.y = rng()*6; scene.add(m);
  }
  const cloudMat = new THREE.MeshLambertMaterial({ color:0xffffff, flatShading:true, emissive:0x8899aa, emissiveIntensity:0.35, fog:false });
  const clouds = new THREE.Group();
  for(let i = 0; i < 14; i++){
    const c = new THREE.Group();
    for(let k = 0; k < 4; k++){
      const s = R(6, 12);
      const b = mesh(leafGeo, cloudMat, R(-10, 10), R(-2, 2), R(-5, 5), false, false);
      b.scale.set(s*1.4, s*0.6, s); c.add(b);
    }
    const a = rng()*Math.PI*2, d = R(90, 220);
    c.position.set(Math.cos(a)*d, R(70, 100), Math.sin(a)*d);
    clouds.add(c);
  }
  scene.add(clouds);

  // ============================================================
  //  TAPES & BANANAS spots
  // ============================================================
  const tapeSpots = {
    gazebo:   { x:G.x,   y:1.05, z:G.z },
    treehouse:{ x:T.x-5, y:T.deckY+0.6, z:T.z-4.5 },
    bridge:   { x:P.x+1, y:P.deckY+0.6, z:P.z-1 },
    siren:    { x:SI.x+1.2, y:0.6, z:SI.z+0.8 },
    tutorial: { x:-45,   y:0.6, z:5 },
    log:      { x:LOG.x+0.4, y:0.6, z:LOG.z+1.9 },
    rocks:    { x:3.5,   y:0.6, z:-41 },
    stump:    { x:S.x+2, y:S.h+1.1, z:S.z-2 },
  };
  const bananaSpots = [
    { x:-12, y:0.25, z:8 }, { x:10, y:0.25, z:-2 }, { x:-30, y:0.25, z:-20 }, { x:31, y:0.25, z:4 },
    { x:T.x+3, y:T.deckY+0.25, z:T.z+3 }, { x:S.x-2.5, y:0.25, z:S.z+2.5 }, { x:-20, y:0.25, z:40 }, { x:36, y:0.25, z:-26 },
  ];

  // ============================================================
  //  atmosphere control
  // ============================================================
  function setDread(k, flicker=0){
    atmo.setDread(k, flicker);
    stumpLight.intensity = 30 * (1 - flicker*0.9);
    cloudMat.emissiveIntensity = 0.35*(1-k);
  }

  function update(dt, t, sirenActive){
    clouds.rotation.y += dt*0.004;
    sirenLampMat.color.setHex(sirenActive ? (Math.sin(t*14) > 0 ? 0xff2020 : 0x551010) : 0x551010);
  }

  // keep sun shadow centered near the player
  function followSun(x, z){
    sun.position.set(x+38, 80, z+22);
    sun.target.position.set(x, 0, z);
  }

  // ---------- named areas (one becomes the ghost's favorite room) ----------
  L.areas = [
    { id:'gazebo',    name:'THE GAZEBO',      x:G.x,  y:0.5, z:G.z,  r:7.5 },
    { id:'treehouse', name:'THE TREEHOUSE',   x:T.x,  y:T.deckY+0.5, z:T.z, r:8.5 },
    { id:'bridge',    name:'THE BRIDGE',      x:13.5, y:P.deckY+0.5, z:-12, r:8.5 },
    { id:'siren',     name:'SIREN CLEARING',  x:SI.x, y:0.5, z:SI.z, r:7.5 },
    { id:'tutorial',  name:'THE TUTORIAL',    x:-44,  y:0.5, z:0,    r:9.5 },
    { id:'log',       name:'THE FALLEN LOG',  x:LOG.x, y:0.5, z:LOG.z, r:7.5 },
    { id:'rocks',     name:'THE NORTH ROCKS', x:1,    y:0.5, z:-44,  r:9 },
  ];
  L.inArea = (a, x, y, z) => Math.hypot(x-a.x, z-a.z) < a.r && Math.abs(y-a.y) < (a.y > 3 ? 4.5 : 5.5);
  L.areaAt = (x, y, z) => {
    if(Math.hypot(x-S.x, z-S.z) < S.rIn && y < S.h) return { id:'stump', name:'THE STUMP' };
    for(const a of L.areas) if(L.inArea(a, x, y, z)) return a;
    return { id:'forest', name:'THE FOREST' };
  };

  L.menuGhost = { x:G.x, y:1.25, z:G.z };
  L.attract = { x:T.x, y:7, z:T.z + 10, r:26, h:12 };
  L.perches = [
    { x:S.x, y:S.h+0.5+0.95, z:S.z },                 // on top of the stump
    { x:T.x-4.25, y:T.deckY+3.0+0.95, z:T.z-4.5 },     // treehouse hut roof
    { x:SI.x, y:7.8+0.4+0.95, z:SI.z+0.6 },            // beside the siren horn
    { x:P.x+2, y:P.deckY+0.95, z:P.z+2 },              // far platform
    { x:G.x, y:4.6+0.95, z:G.z },                      // gazebo roof
  ];
  L.prefs = { banshee:'treehouse', pbbv:'bridge', daisy:'gazebo', j3vu:'tutorial', statue:'rocks' };
  L.pbbvPath = [ { x:-2, y:0.95, z:14 }, { x:SI.x-1.2, y:0.95, z:SI.z-1.2, pause:5, sign:true }, { x:T.x-4.5, y:0.95, z:17 }, { x:T.x-4.5, y:T.deckY+0.95, z:T.z+6 }, { x:T.x+6, y:T.deckY+0.95, z:-12 } ];
  L.mapName = 'FOREST';

  return { landmarks:L, tapeSpots, bananaSpots, setDread, update, followSun, drawLeaderboard, drawScreen, sun, hemi };
}
