// ============================================================
//  canyons.js — the Canyon map (inspired by Antelope Canyon, like the real one).
//  Tall banded sandstone walls, a maze of slot corridors on the bottom layer,
//  mesa tops on the upper layer, clay huts with salt lamps, mining scaffolding,
//  a rope bridge, a natural arch, ropes & blue ziplines overhead, and the tunnel
//  back to the stump. Same landmark interface as world.js.
// ============================================================
import * as THREE from 'three';
import { addBox, addRamp, addCylinder, clearColliders } from './physics.js';
import { MAT, mesh, woodBox, canvasTex, px, mulberry32, buildAtmosphere, buildSpawnRoom } from './world.js';

// ---------- textures ----------
// flowing Antelope-canyon striations
const bandTex = canvasTex(32, 128, (g, w, h) => {
  const pal = [[214,112,62],[232,140,78],[196,88,52],[240,164,96],[178,76,52],[226,124,70],[204,104,66],[168,82,70]];
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){
    const wave = Math.sin(x/w*Math.PI*2 + y*0.07)*4 + Math.sin(x/w*Math.PI*4 + y*0.03)*2;
    const band = Math.floor((y + wave)/9) % pal.length;
    const c = pal[(band + 8) % pal.length], v = 0.86 + Math.random()*0.22;
    px(g, x, y, c[0]*v, c[1]*v, c[2]*v);
  }
}, [2, 3]);
const sandTex = canvasTex(32, 32, (g, w, h) => {
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){
    const v = 0.85 + Math.random()*0.22, peb = Math.random() < 0.05;
    if(peb) px(g, x, y, 150*v, 104*v, 70*v);
    else px(g, x, y, 224*v, 168*v, 112*v);
  }
}, [40, 40]);
const topTex = canvasTex(16, 16, (g, w, h) => {
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ const v = 0.85 + Math.random()*0.2; px(g, x, y, 214*v, 150*v, 96*v); }
}, [3, 3]);
const clayTex = canvasTex(16, 16, (g, w, h) => {
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ const v = 0.88 + Math.random()*0.16; px(g, x, y, 206*v, 150*v, 112*v); }
}, [2, 2]);

const CM = {
  rock:  new THREE.MeshLambertMaterial({ map:bandTex, flatShading:true }),
  top:   new THREE.MeshLambertMaterial({ map:topTex, flatShading:true }),
  sand:  new THREE.MeshLambertMaterial({ map:sandTex }),
  clay:  new THREE.MeshLambertMaterial({ map:clayTex, flatShading:true, side:THREE.DoubleSide }),
  clayIn:new THREE.MeshLambertMaterial({ map:clayTex, flatShading:true, color:0xc89a7a }),
  cactus:new THREE.MeshLambertMaterial({ color:0x4f8a3c, flatShading:true }),
  shrub: new THREE.MeshLambertMaterial({ color:0x8a8f4a, flatShading:true }),
  zip:   new THREE.MeshLambertMaterial({ color:0x3a7bff, emissive:0x10306a }),
  salt:  new THREE.MeshBasicMaterial({ color:0xff9a52 }),
  pillowA: new THREE.MeshLambertMaterial({ color:0xb8463a, flatShading:true }),
  pillowB: new THREE.MeshLambertMaterial({ color:0x3d6fa8, flatShading:true }),
  black: new THREE.MeshBasicMaterial({ color:0x020202 }),
};

export function buildCanyons(scene){
  clearColliders();
  const rng = mulberry32(4242);
  const R = (a, b) => a + rng()*(b-a);
  const L = {};

  const atmo = buildAtmosphere(scene, {
    top:0x5d9fe0, hor:0xf0c49a, sun:0xffe4c0, hemiSky:0xffe6cc, hemiGround:0xa4562e, sunInt:2.7, hemiInt:1.05,
    dTop:0x120606, dHor:0x3b1408, dSun:0xff4a20, dHemi:0x5a281c, fogNear:26, fogFar:130,
  });
  const { sun, hemi } = atmo;
  sun.position.set(14, 90, 10);

  // ---------- sand floor ----------
  const groundGeo = new THREE.PlaneGeometry(130, 130, 50, 50);
  groundGeo.rotateX(-Math.PI/2);
  const cols = [];
  const gp = groundGeo.attributes.position;
  for(let i = 0; i < gp.count; i++){
    const x = gp.getX(i), z = gp.getZ(i);
    const n = Math.sin(x*0.21 + z*0.05)*0.5 + Math.sin(z*0.17)*0.4;   // wind ripples
    const v = 0.9 + n*0.06 + rng()*0.05;
    cols.push(v, v*0.97, v*0.93);
  }
  groundGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const gm = CM.sand.clone(); gm.vertexColors = true;
  scene.add(mesh(groundGeo, gm, 0, 0, 0, false, true));

  // ---------- rock column helper (visual + collider) ----------
  const colGeo = new THREE.CylinderGeometry(1, 1.12, 1, 9, 3);
  { // wobble the column so it looks eroded / flowing
    const p = colGeo.attributes.position;
    for(let i = 0; i < p.count; i++){
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
      const k = 1 + Math.sin(a*3 + y*4)*0.07 + Math.sin(y*7.0 + a)*0.05;
      p.setX(i, x*k); p.setZ(i, z*k);
    }
    colGeo.computeVertexNormals();
  }
  colGeo.translate(0, 0.5, 0);
  const columns = [];
  function rockCol(x, z, r, h, { walk=false, y0=0 }={}){
    columns.push({ x, z, r, h, y0, walk });
    addCylinder(x, z, r*0.97, y0, y0+h, 'stone');
  }

  // ============================================================
  //  OUTER CANYON WALL — overlapping banded columns on a wavy ellipse
  // ============================================================
  const CX = 0, CZ = -6, RX = 23, RZ = 44;
  L.wallAt = (z) => RX*Math.sqrt(Math.max(0, 1 - ((z-CZ)/RZ)**2));
  for(let i = 0; i < 64; i++){
    const t = i/64*Math.PI*2;
    const wob = 1 + Math.sin(t*5)*0.04 + Math.sin(t*11 + 1)*0.025;
    const ex = CX + Math.cos(t)*RX*wob, ez = CZ + Math.sin(t)*RZ*wob;
    const nx = Math.cos(t)/RX, nz = Math.sin(t)/RZ, nl = Math.hypot(nx, nz);
    const r = R(3.6, 5.6);
    rockCol(ex + nx/nl*r*0.75, ez + nz/nl*r*0.75, r, R(19, 27));
    // a second row behind it so the rim looks thick from the mesas
    rockCol(ex + nx/nl*(r*0.75 + 5), ez + nz/nl*(r*0.75 + 5), R(4, 6), R(17, 24));
  }

  // ============================================================
  //  THE OUTPOST — round adobe spawn room (computer, leaderboard, mirror)
  // ============================================================
  const S = { x:0, z:30, rOut:7, rIn:6.2, h:6 };
  const room = buildSpawnRoom(scene, L, S, { wall:CM.clay, collideMat:'stone', roofMats:[CM.clayIn, CM.top, CM.clayIn], label:'OUTPOST', mapName:'CANYON' });
  const { drawScreen, drawLeaderboard, light:roomLight } = room;
  roomLight.color.setHex(0xffb070);
  // vigas (roof beams sticking out)
  for(let i = 0; i < 10; i++){
    const a = i/10*Math.PI*2 + 0.15;
    if(Math.abs(Math.atan2(Math.sin(a+Math.PI/2), Math.cos(a+Math.PI/2))) < 0.35) continue;
    const b = mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.6, 5), MAT.darkWood, S.x+Math.cos(a)*(S.rOut+0.4), S.h-0.5, S.z+Math.sin(a)*(S.rOut+0.4));
    b.rotation.order = 'YXZ'; b.rotation.set(0, -a, Math.PI/2); scene.add(b);
  }

  // ============================================================
  //  WEST MESA + LEDGE + CLAY HUT (upper layer, y 6)
  // ============================================================
  rockCol(-14, -3, 4.2, 6, { walk:true }); rockCol(-10.5, 1, 3.4, 6, { walk:true }); rockCol(-16.5, 2, 3.2, 6, { walk:true });
  rockCol(-17, -7.5, 3.8, 6, { walk:true });
  // ledge along the west wall
  addBox(-18.6, 3, -14, 3.6, 3, 5.6, 'stone');
  scene.add(mesh(new THREE.BoxGeometry(7.2, 6, 11.2), [CM.rock, CM.rock, CM.top, CM.rock, CM.rock, CM.rock], -18.6, 3, -14));
  // entrance ramp up to the west mesa
  addRamp(-12.5, 0, 16, -12.5, 6, 3.6, 2.6, 'wood');
  {
    const len = Math.hypot(6, 12.4);
    const m = mesh(new THREE.BoxGeometry(2.6, 0.3, len), MAT.wood, -12.5, 3-0.15, (16+3.6)/2);
    m.rotation.x = Math.atan2(6, 12.4); scene.add(m);
    for(let i = 0; i <= 6; i++){ const t = i/6, z = 16 + (3.6-16)*t, y = 6*t; for(const s of [-1, 1]) scene.add(mesh(new THREE.BoxGeometry(0.14, 1+y, 0.14), MAT.darkWood, -12.5+s*1.35, (1+y)/2, z)); }
  }
  function clayHut(x, y, z, hx, hz, doorDir, hasLamp=true){
    const H = 2.8, t = 0.18;
    const walls = [];
    // doorDir: 'e' (+x) or 'w' (-x) or 's' (+z) or 'n' (-z)
    const wall = (cx, cz, wx, wz) => { walls.push([cx, cz, wx, wz]); };
    const dx = doorDir === 'e' ? 1 : doorDir === 'w' ? -1 : 0, dz = doorDir === 's' ? 1 : doorDir === 'n' ? -1 : 0;
    if(dx === 0){ wall(x-hx+t, z, t, hz); wall(x+hx-t, z, t, hz); wall(x, z-dz*(hz-t), hx, t); wall(x-hx*0.62, z+dz*(hz-t), hx*0.38, t); wall(x+hx*0.62, z+dz*(hz-t), hx*0.38, t); }
    else { wall(x, z-hz+t, hx, t); wall(x, z+hz-t, hx, t); wall(x-dx*(hx-t), z, t, hz); wall(x+dx*(hx-t), z-hz*0.62, t, hz*0.38); wall(x+dx*(hx-t), z+hz*0.62, t, hz*0.38); }
    for(const [cx, cz, wx, wz] of walls){
      scene.add(mesh(new THREE.BoxGeometry(wx*2, H, wz*2), CM.clay, cx, y+H/2, cz));
      addBox(cx, y+H/2, cz, wx, H/2, wz, 'stone');
    }
    scene.add(mesh(new THREE.BoxGeometry(hx*2+0.4, 0.3, hz*2+0.4), CM.clay, x, y+H+0.15, z));
    addBox(x, y+H+0.15, z, hx+0.2, 0.15, hz+0.2, 'stone');
    // octagonal clay table, pillows, a salt lamp
    scene.add(mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.45, 8), CM.clayIn, x, y+0.225, z));
    addCylinder(x, z, 0.6, y, y+0.45, 'stone');
    for(const [ox, oz, m] of [[1.0, 0.2, CM.pillowA], [-1.0, -0.2, CM.pillowB], [0.1, 1.0, CM.pillowA]]){
      const p = mesh(new THREE.BoxGeometry(0.62, 0.16, 0.62), m, x+ox, y+0.08, z+oz); p.rotation.y = rng()*0.6; scene.add(p);
    }
    if(hasLamp){
      scene.add(mesh(new THREE.DodecahedronGeometry(0.13, 0), CM.salt, x+0.15, y+0.6, z-0.1, false, false));
      const pl = new THREE.PointLight(0xff8a40, 6, 7, 1.6); pl.position.set(x+0.15, y+0.9, z-0.1); scene.add(pl);
    }
  }
  clayHut(-19.2, 6, -14, 2.4, 2.8, 'e');
  L.hut = { x:-19.2, y:6, z:-14 };

  // ============================================================
  //  THE MINE — scaffolding tower, ramp, crates, tracks
  // ============================================================
  const MN = { x:-1, z:-22, deckY:9, hw:3.2 };
  L.mine = MN;
  woodBox(scene, MN.x, MN.deckY-0.2, MN.z, MN.hw, 0.2, MN.hw, MAT.wood);
  for(const [dx, dz] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
    const x = MN.x+dx*(MN.hw-0.25), z = MN.z+dz*(MN.hw-0.25);
    scene.add(mesh(new THREE.BoxGeometry(0.3, MN.deckY+3, 0.3), MAT.darkWood, x, (MN.deckY+3)/2, z));
    addBox(x, (MN.deckY-0.4)/2, z, 0.15, (MN.deckY-0.4)/2, 0.15, 'wood');
  }
  // cross braces (decoration) and a little roof
  for(const s of [-1, 1]) for(const h of [2.5, 6]){
    const b = mesh(new THREE.BoxGeometry(0.12, 0.12, MN.hw*2.6), MAT.darkWood, MN.x+s*(MN.hw-0.25), h, MN.z);
    b.rotation.x = s*0.85; scene.add(b);
  }
  woodBox(scene, MN.x, MN.deckY+3.1, MN.z, MN.hw+0.3, 0.12, MN.hw+0.3, MAT.darkWood);
  // railings with gaps: south (ramp) and east (bridge)
  const mrail = (x, z, hx, hz) => woodBox(scene, x, MN.deckY+0.5, z, hx, 0.5, hz, MAT.darkWood);
  mrail(MN.x-MN.hw+0.07, MN.z, 0.07, MN.hw);
  mrail(MN.x, MN.z-MN.hw+0.07, MN.hw, 0.07);
  mrail(MN.x+MN.hw-0.07, MN.z-2.2, 0.07, 1.0); mrail(MN.x+MN.hw-0.07, MN.z+2.2, 0.07, 1.0);
  mrail(MN.x-2.15, MN.z+MN.hw-0.07, 1.05, 0.07); mrail(MN.x+2.15, MN.z+MN.hw-0.07, 1.05, 0.07);
  // ramp up from the south
  addRamp(MN.x, 0, -3.6, MN.x, MN.deckY, MN.z+MN.hw+0.05, 2.4, 'wood');
  {
    const z0 = -3.6, z1 = MN.z+MN.hw+0.05, len = Math.hypot(MN.deckY, z0-z1);
    const m = mesh(new THREE.BoxGeometry(2.4, 0.3, len), MAT.wood, MN.x, MN.deckY/2-0.15, (z0+z1)/2);
    m.rotation.x = Math.atan2(MN.deckY, z0-z1); scene.add(m);
    for(let i = 0; i <= 7; i++){ const t = i/7, z = z0 + (z1-z0)*t, y = MN.deckY*t; for(const s of [-1, 1]) scene.add(mesh(new THREE.BoxGeometry(0.14, 1+y, 0.14), MAT.darkWood, MN.x+s*1.25, (1+y)/2, z)); }
  }
  // crates & barrels
  const barrelGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.0, 9);
  const crate = (x, z, s=0.55, y=0) => woodBox(scene, x, y+s, z, s, s, s, MAT.darkWood, rng());
  const barrel = (x, z) => { scene.add(mesh(barrelGeo, MAT.wood, x, 0.5, z)); addCylinder(x, z, 0.42, 0, 1.0, 'wood'); };
  crate(-6, -18); crate(-6.4, -19.4, 0.45); crate(-6, -18, 0.4, 1.1); barrel(-5.2, -26); barrel(-6.1, -25.4); crate(4.5, -14, 0.6); barrel(5.4, -13); crate(-8, 10, 0.5); barrel(9, 18); barrel(-3, 20.5);
  // mine-cart tracks toward the tunnel
  for(let z = -27; z > -44; z -= 0.9) scene.add(mesh(new THREE.BoxGeometry(1.5, 0.08, 0.22), MAT.darkWood, 0.6 + Math.sin(z*0.15)*0.6, 0.04, z, false));
  for(const s of [-1, 1]){
    for(let z = -27; z > -44; z -= 1.8){ const xa = 0.6 + Math.sin(z*0.15)*0.6, xb = 0.6 + Math.sin((z-1.8)*0.15)*0.6;
      const r = mesh(new THREE.BoxGeometry(0.07, 0.07, 1.85), MAT.metal, (xa+xb)/2 + s*0.5, 0.11, z-0.9, false); r.rotation.y = Math.atan2(xb-xa, -1.8); scene.add(r); }
  }
  { // a minecart
    const cart = new THREE.Group();
    cart.add(mesh(new THREE.BoxGeometry(1.2, 0.7, 1.6), MAT.metal, 0, 0.6, 0));
    for(const [x, z] of [[-0.55,-0.55],[0.55,-0.55],[-0.55,0.55],[0.55,0.55]]){ const w = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 8), MAT.dark, x, 0.2, z); w.rotation.z = Math.PI/2; cart.add(w); }
    cart.position.set(0.9, 0, -33); scene.add(cart);
    addBox(0.9, 0.6, -33, 0.6, 0.6, 0.8, 'wood');
  }
  // gas lamps
  const lampMat = new THREE.MeshBasicMaterial({ color:0xffd28a });
  for(const [x, z] of [[3, 16], [-5, -10], [6, -30], [-7, -36], [2.5, -45]]){
    scene.add(mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 5), MAT.metal, x, 1.1, z));
    scene.add(mesh(new THREE.BoxGeometry(0.28, 0.36, 0.28), lampMat, x, 2.35, z, false, false));
  }

  // ============================================================
  //  CACTUS MESA (east, y 9) + ROPE BRIDGE from the mine
  // ============================================================
  const CMZ = { x:13.5, z:-22, top:9 };
  for(const [x, z, r] of [[12, -22, 4.2], [15.5, -19, 3.6], [15.5, -25.5, 3.8], [18.5, -22, 3.4], [11.5, -26.5, 2.8], [12, -17.8, 2.8]]) rockCol(x, z, r, CMZ.top, { walk:true });
  clayHut(16.2, CMZ.top, -22, 2.2, 2.4, 'w', false);
  const bx0 = MN.x+MN.hw, bx1 = 8.4, BZ = MN.z, BY = MN.deckY;
  addBox((bx0+bx1)/2, BY-0.15, BZ, (bx1-bx0)/2 + 0.3, 0.15, 0.95, 'wood');
  for(let x = bx0+0.3; x < bx1; x += 0.55){
    const sag = Math.sin((x-bx0)/(bx1-bx0)*Math.PI)*0.1;
    scene.add(mesh(new THREE.BoxGeometry(0.42, 0.1, 1.9), MAT.wood, x, BY-0.1-sag, BZ));
  }
  for(const s of [-1, 1]){
    const r = mesh(new THREE.CylinderGeometry(0.04, 0.04, bx1-bx0, 4), MAT.rope, (bx0+bx1)/2, BY+0.95, BZ+s*0.95);
    r.rotation.z = Math.PI/2; scene.add(r);
    for(let x = bx0; x <= bx1+0.01; x += (bx1-bx0)/3) scene.add(mesh(new THREE.BoxGeometry(0.12, 1.0, 0.12), MAT.darkWood, x, BY+0.5, BZ+s*0.95));
  }
  L.bridge = { x0:bx0+0.6, x1:bx1-0.6, z:BZ, y:BY+0.9 };

  // ============================================================
  //  THE ARCH (natural sandstone arch, east)
  // ============================================================
  const AR = { x:13, z:3, span:4.2, h:7.6 };
  L.arch = AR;
  rockCol(AR.x-AR.span, AR.z, 1.6, AR.h-1.2); rockCol(AR.x+AR.span, AR.z, 1.6, AR.h-1.2);
  {
    const arc = mesh(new THREE.TorusGeometry(AR.span, 1.15, 6, 14, Math.PI), CM.rock, AR.x, AR.h-AR.span-0.2, AR.z);
    scene.add(arc);
    for(let i = 0; i <= 8; i++){
      const a = i/8*Math.PI, x = AR.x + Math.cos(a)*AR.span, y = AR.h-AR.span-0.2 + Math.sin(a)*AR.span;
      addBox(x, y, AR.z, 0.9, 0.9, 1.1, 'stone');
    }
  }

  // ============================================================
  //  SIREN TOWER (wooden lookout with the siren)
  // ============================================================
  const SI = { x:15, z:15 };
  L.siren = SI;
  for(const [dx, dz] of [[-0.9,-0.9],[0.9,-0.9],[-0.9,0.9],[0.9,0.9]]){
    scene.add(mesh(new THREE.BoxGeometry(0.2, 7.2, 0.2), MAT.darkWood, SI.x+dx, 3.6, SI.z+dz));
    addBox(SI.x+dx, 3.6, SI.z+dz, 0.1, 3.6, 0.1, 'wood');
  }
  for(const h of [2, 4.5]) for(const s of [-1, 1]){
    const b = mesh(new THREE.BoxGeometry(1.9, 0.1, 0.1), MAT.darkWood, SI.x, h, SI.z+s*0.9); b.rotation.z = s*0.6; scene.add(b);
  }
  woodBox(scene, SI.x, 7.25, SI.z, 1.2, 0.1, 1.2, MAT.wood);
  const horn = new THREE.Group();
  horn.add(mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), MAT.red));
  const cone = mesh(new THREE.CylinderGeometry(0.55, 0.25, 0.8, 8, 1, true), MAT.metal);
  cone.rotation.x = Math.PI/2; cone.position.z = -0.75; horn.add(cone);
  horn.position.set(SI.x, 7.8, SI.z); horn.rotation.y = 2.8; scene.add(horn);
  const sirenLampMat = new THREE.MeshBasicMaterial({ color:0x551010 });
  scene.add(mesh(new THREE.SphereGeometry(0.22, 8, 6), sirenLampMat, SI.x, 8.4, SI.z, false, false));
  scene.add(mesh(new THREE.BoxGeometry(0.6, 0.8, 0.35), MAT.metal, SI.x, 1.1, SI.z-1.25));
  const btn = mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 10), MAT.red, SI.x, 1.15, SI.z-1.45, false, false);
  btn.rotation.x = Math.PI/2; scene.add(btn);
  L.sirenButton = { x:SI.x, y:1.15, z:SI.z-1.45, mesh:btn };

  // ============================================================
  //  THE SLOT MAZE (bottom layer, north) — narrow corridors
  // ============================================================
  const fin = (pts, h) => { for(let i = 0; i < pts.length; i++){ const [x, z, r] = pts[i]; rockCol(x, z, r, h + R(-0.4, 0.4), { walk:true }); } };
  fin([[-11, -30, 2.6], [-8.5, -32.5, 2.4], [-6.5, -35.5, 2.5], [-4.5, -38.5, 2.2]], 6.5);
  fin([[7, -31.5, 2.6], [9.5, -34, 2.4], [8.5, -37.5, 2.2]], 7);
  fin([[-1.5, -30.5, 1.8], [-3, -32.8, 1.6]], 5.5);
  fin([[3.5, -38.5, 2.0], [5, -41.5, 2.2]], 6);
  fin([[-10, -40, 2.0], [-7, -43, 1.8]], 6);
  L.slots = { x:0, z:-36 };

  // ============================================================
  //  THE TUNNEL (back to the stump) — north end
  // ============================================================
  const TU = { x:0, z:-48.5 };
  L.tunnel = TU;
  {
    const frame = new THREE.Group();
    frame.add(mesh(new THREE.BoxGeometry(0.4, 4, 0.4), MAT.darkWood, -2, 2, 0));
    frame.add(mesh(new THREE.BoxGeometry(0.4, 4, 0.4), MAT.darkWood, 2, 2, 0));
    frame.add(mesh(new THREE.BoxGeometry(4.8, 0.45, 0.5), MAT.darkWood, 0, 4.1, 0));
    const hole = mesh(new THREE.PlaneGeometry(3.6, 3.9), CM.black, 0, 1.95, -0.3, false, false);
    frame.add(hole);
    frame.position.set(TU.x, 0, TU.z); scene.add(frame);
    addBox(TU.x, 3, TU.z-1.5, 3.5, 3, 1.2, 'stone');
    for(const s of [-1, 1]) addBox(TU.x+s*2, 2, TU.z, 0.2, 2, 0.2, 'wood');
    // sign
    const c = document.createElement('canvas'); c.width = 96; c.height = 24;
    const g = c.getContext('2d'); g.fillStyle = '#5a3b22'; g.fillRect(0, 0, 96, 24); g.fillStyle = '#ffe9b0'; g.font = 'bold 13px monospace'; g.textAlign = 'center'; g.fillText('TO FOREST', 48, 17);
    const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
    scene.add(mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshLambertMaterial({ map:t }), TU.x, 4.75, TU.z+0.3, false, false));
  }

  // ---------- build all rock columns as one instanced mesh ----------
  {
    const im = new THREE.InstancedMesh(colGeo, CM.rock, columns.length);
    im.castShadow = true; im.receiveShadow = true;
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), E = new THREE.Euler();
    const tint = new THREE.Color();
    const caps = [];
    columns.forEach((c, i) => {
      M4.compose(V.set(c.x, c.y0, c.z), Q.setFromEuler(E.set(0, rng()*6, 0)), SC.set(c.r, c.h, c.r));
      im.setMatrixAt(i, M4);
      tint.setHSL(R(0.03, 0.07), R(0.45, 0.7), R(0.62, 0.8)); im.setColorAt(i, tint);
      if(c.walk) caps.push(c);
    });
    scene.add(im);
    // sandy flat tops on the walkable ones
    const capGeo = new THREE.CircleGeometry(1, 9); capGeo.rotateX(-Math.PI/2);
    const capIM = new THREE.InstancedMesh(capGeo, CM.top, caps.length);
    caps.forEach((c, i) => { M4.compose(V.set(c.x, c.y0+c.h+0.01, c.z), Q.identity(), SC.set(c.r*1.02, 1, c.r*1.02)); capIM.setMatrixAt(i, M4); });
    capIM.receiveShadow = true;
    scene.add(capIM);
    L.mesaTops = caps.map(c => ({ x:c.x, y:c.y0+c.h, z:c.z, r:c.r }));
  }

  // ============================================================
  //  cacti, shrubs, ropes, ziplines, light beams
  // ============================================================
  function cactus(x, y, z, h){
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.22, 0.26, h, 7), CM.cactus, 0, h/2, 0));
    for(const s of [-1, 1]) if(rng() < 0.75){
      const ah = R(0.4, 0.8), ay = R(h*0.35, h*0.65);
      const arm = mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.5, 6), CM.cactus, s*0.36, ay, 0); arm.rotation.z = Math.PI/2; g.add(arm);
      g.add(mesh(new THREE.CylinderGeometry(0.14, 0.14, ah, 6), CM.cactus, s*0.58, ay + ah/2, 0));
    }
    g.position.set(x, y, z); g.rotation.y = rng()*6; scene.add(g);
    addCylinder(x, z, 0.28, y, y+h, 'grass');
  }
  const roundCactus = (x, y, z) => { const m = mesh(new THREE.SphereGeometry(R(0.3, 0.5), 7, 5), CM.cactus, x, y+0.25, z); m.scale.y = 0.8; scene.add(m); };
  const shrub = (x, y, z) => { const s = R(0.4, 0.8); const m = mesh(new THREE.IcosahedronGeometry(s, 0), CM.shrub, x, y+s*0.4, z); m.scale.y = 0.6; scene.add(m); };
  cactus(13, 9, -24, 2.4); cactus(16, 9, -26.5, 1.8); cactus(-14, 6, -4, 2.2); cactus(8, 0, 22, 2.6); cactus(-9, 0, 24, 2.0); cactus(-6, 0, -6, 1.8); cactus(18, 0, -6, 2.2); cactus(-15, 0, -26, 2.4);
  for(const t of L.mesaTops) if(rng() < 0.5) (rng() < 0.5 ? roundCactus : shrub)(t.x + R(-1, 1)*t.r*0.5, t.y, t.z + R(-1, 1)*t.r*0.5);
  for(let i = 0; i < 26; i++){ const z = R(-44, 24), w = L.wallAt(z) - 2.5, x = R(-w, w); if(Math.hypot(x-S.x, z-S.z) > 9) (rng() < 0.6 ? shrub : roundCactus)(x, 0, z); }

  // big static ropes across the top, with pulleys
  const ropeLine = (a, b, mat=MAT.rope, r=0.09) => {
    const d = new THREE.Vector3(b[0]-a[0], b[1]-a[1], b[2]-a[2]), len = d.length();
    const m = mesh(new THREE.CylinderGeometry(r, r, len, 5), mat, (a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2, false, false);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); scene.add(m);
  };
  for(const z of [-36, -14, 6]){
    const w = L.wallAt(z) + 0.5;
    ropeLine([-w, 18.5, z], [w, 18.5, z + R(-4, 4)]);
    for(const s of [-1, 1]) scene.add(mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.2, 10), MAT.metal, s*w, 18.5, z, false, false));
    // hanging ropes
    for(let k = 0; k < 3; k++){ const x = R(-w*0.6, w*0.6); ropeLine([x, 18.4, z], [x, R(9, 12), z], MAT.rope, 0.05); }
  }
  // blue ziplines around the rim
  ropeLine([-L.wallAt(-30)+1.5, 14, -30], [-L.wallAt(10)+1.5, 11, 10], CM.zip, 0.05);
  ropeLine([L.wallAt(-40)-1.5, 15, -40], [L.wallAt(-8)-1.5, 12, -8], CM.zip, 0.05);
  ropeLine([L.wallAt(-8)-1.5, 12, -8], [L.wallAt(20)-1.5, 10, 20], CM.zip, 0.05);

  // god-rays through the slot (Antelope Canyon's famous light beams)
  const beamMat = new THREE.MeshBasicMaterial({ color:0xfff1d6, transparent:true, opacity:0.045, depthWrite:false, blending:THREE.AdditiveBlending, fog:false });
  const beams = [];
  for(const [x, z] of [[-4, -8], [6, -36], [-9, 12], [2, -16]]){
    const b = mesh(new THREE.CylinderGeometry(1.8, 3.4, 26, 10, 1, true), beamMat, x, 13, z, false, false);
    b.rotation.z = 0.12; scene.add(b); beams.push(b);
  }
  // floating dust
  const dustGeo = new THREE.BufferGeometry(); const dp = [];
  for(let i = 0; i < 260; i++){ const z = R(-46, 26); dp.push(R(-L.wallAt(z), L.wallAt(z)), R(0.3, 16), z); }
  dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color:0xffe6c0, size:0.06, transparent:true, opacity:0.55 }));
  scene.add(dust);

  // ============================================================
  //  tapes, bananas, areas, ghost hints
  // ============================================================
  const tapeSpots = {
    gazebo:   { x:AR.x, y:0.6, z:AR.z+0.5 },
    treehouse:{ x:L.hut.x-0.6, y:L.hut.y+0.6, z:L.hut.z+1.2 },
    bridge:   { x:14, y:CMZ.top+0.6, z:-25 },
    siren:    { x:SI.x+1.6, y:0.6, z:SI.z+0.8 },
    tutorial: { x:TU.x+1.2, y:0.6, z:TU.z+2.4 },
    log:      { x:-5.5, y:0.6, z:-23.5 },
    rocks:    { x:-1, y:0.6, z:-36.5 },
    stump:    { x:S.x+2, y:S.h+1.1, z:S.z-2 },
  };
  const bananaSpots = [
    { x:-12, y:6.25, z:-1 }, { x:8, y:0.25, z:8 }, { x:-6, y:0.25, z:-14 }, { x:12, y:9.25, z:-20 },
    { x:MN.x+1.5, y:MN.deckY+0.25, z:MN.z-1.5 }, { x:S.x-2.5, y:0.25, z:S.z+2.5 }, { x:-2, y:0.25, z:-42 }, { x:-12, y:0.25, z:-20 },
  ];

  L.areas = [
    { id:'huts',   name:'THE CLAY HUTS',   x:-18.5, y:6.5, z:-12, r:6.5 },
    { id:'mine',   name:'THE MINE',        x:MN.x,  y:4.7, z:MN.z+1, r:7, h:5.6 },
    { id:'bridge', name:'THE ROPE BRIDGE', x:(bx0+bx1)/2, y:BY+0.5, z:BZ, r:4.6 },
    { id:'mesa',   name:'CACTUS MESA',     x:15,    y:CMZ.top+0.5, z:-22, r:6.5 },
    { id:'arch',   name:'THE ARCH',        x:AR.x,  y:0.5, z:AR.z, r:7 },
    { id:'siren',  name:'SIREN TOWER',     x:SI.x,  y:0.5, z:SI.z, r:6.5 },
    { id:'slots',  name:'THE SLOT MAZE',   x:0,     y:0.5, z:-36, r:10 },
    { id:'tunnel', name:'THE TUNNEL',      x:TU.x,  y:0.5, z:TU.z+3, r:5.5 },
  ];
  L.inArea = (a, x, y, z) => Math.hypot(x-a.x, z-a.z) < a.r && Math.abs(y-a.y) < (a.h ?? (a.y > 3 ? 4 : 5));
  L.areaAt = (x, y, z) => {
    if(Math.hypot(x-S.x, z-S.z) < S.rIn && y < S.h) return { id:'stump', name:'THE OUTPOST' };
    for(const a of L.areas) if(L.inArea(a, x, y, z)) return a;
    return { id:'canyon', name: y > 4.5 ? 'THE UPPER CANYON' : 'THE CANYON FLOOR' };
  };
  L.menuGhost = { x:AR.x, y:0.95, z:AR.z };
  L.attract = { x:0, y:6, z:-10, r:13, h:13 };
  L.perches = [
    { x:S.x, y:S.h+0.5+0.95, z:S.z },
    { x:AR.x, y:AR.h+0.95+0.4, z:AR.z },
    { x:MN.x, y:MN.deckY+3.2+0.95, z:MN.z },
    { x:SI.x, y:7.35+0.95, z:SI.z+0.6 },
    { x:-14, y:6+0.95, z:-3 },
    { x:16.2, y:CMZ.top+3.1+0.95, z:-22 },
    { x:-8.5, y:6.5+0.95, z:-32.5 },
  ];
  L.daisyPath = [ { x:S.x, y:0.95, z:S.z-8.5 }, { x:6, y:0.95, z:12 }, { x:AR.x-1.5, y:0.95, z:AR.z+2.5 }, { x:AR.x, y:0.95, z:AR.z } ];
  L.pbbvPath = [ { x:2, y:0.95, z:18 }, { x:SI.x-1.5, y:0.95, z:SI.z-2.4, pause:5, sign:true }, { x:MN.x, y:0.95, z:-2.5 }, { x:MN.x, y:MN.deckY+0.95, z:MN.z+2 }, { x:bx0+1, y:BY+0.95, z:BZ } ];
  L.prefs = { banshee:'huts', pbbv:'bridge', daisy:'arch', j3vu:'tunnel', statue:'slots', warning:'siren', run:'slots' };
  L.mapName = 'CANYON';
  L.tutorialEdge = { x:TU.x, z:TU.z+2.5 };

  // ============================================================
  //  atmosphere
  // ============================================================
  function setDread(k, flicker=0){
    atmo.setDread(k, flicker);
    roomLight.intensity = 30 * (1 - flicker*0.9);
    beamMat.opacity = 0.045*(1-k) + 0.015;
    beamMat.color.setHex(k > 0.5 ? 0xff6040 : 0xfff1d6);
  }
  function update(dt, t, sirenActive){
    sirenLampMat.color.setHex(sirenActive ? (Math.sin(t*14) > 0 ? 0xff2020 : 0x551010) : 0x551010);
    dust.rotation.y += dt*0.01;
    dust.position.y = Math.sin(t*0.2)*0.3;
  }
  function followSun(x, z){ sun.position.set(x+14, 90, z+10); sun.target.position.set(x, 0, z); }

  return { landmarks:L, tapeSpots, bananaSpots, setDread, update, followSun, drawLeaderboard, drawScreen, sun, hemi };
}
