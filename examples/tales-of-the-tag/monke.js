// ============================================================
//  monke.js — Gorilla Tag style monkes, hands, and name tags
// ============================================================
import * as THREE from 'three';

function pixelNoiseTexture(size, lo, hi, tint=[1,1,1], streaks=false){
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  for(let y = 0; y < size; y++) for(let x = 0; x < size; x++){
    let v = lo + Math.random()*(hi-lo);
    if(streaks && (x+y*3)%7 === 0) v *= 0.9;
    g.fillStyle = `rgb(${v*255*tint[0]|0},${v*255*tint[1]|0},${v*255*tint[2]|0})`;
    g.fillRect(x, y, 1, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const furTex = pixelNoiseTexture(32, 0.72, 1.0, [1,1,1], true);
furTex.repeat.set(2, 2);
const chestTex = pixelNoiseTexture(16, 0.62, 0.9);

// The iconic face: black outline, light grey shield, ringed eyes, nostrils.
function faceTexture(kind='normal', noPupils=false){
  const S = 64;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently:true });
  g.imageSmoothingEnabled = false;
  const shield = (inset) => {
    g.beginPath();
    g.moveTo(8+inset, 6+inset);
    g.lineTo(56-inset, 6+inset);
    g.lineTo(58-inset, 26);
    g.lineTo(50-inset, 36);
    g.lineTo(46-inset, 56-inset);
    g.lineTo(18+inset, 56-inset);
    g.lineTo(14+inset, 36);
    g.lineTo(6+inset, 26);
    g.closePath();
  };
  if(kind === 'blank'){
    // the Banshee: no face at all, just a pale plate
    g.fillStyle = '#d9d9d9'; shield(0); g.fill();
    g.fillStyle = '#f4f4f4'; shield(3); g.fill();
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  g.fillStyle = '#0d0d0d'; shield(0); g.fill();
  const faceCol = kind === 'skull' ? '#e8e2cf' : kind === 'stone' ? '#8d8d8d' : '#b9b9b9';
  g.fillStyle = faceCol; shield(3); g.fill();
  if(kind === 'stone'){
    g.strokeStyle = '#444'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(16, 10); g.lineTo(24, 30); g.lineTo(20, 44); g.moveTo(46, 8); g.lineTo(40, 26); g.stroke();
  }
  // pixel noise on face
  for(let i = 0; i < 260; i++){
    const x = Math.random()*S|0, y = Math.random()*S|0;
    const d = g.getImageData(x, y, 1, 1).data;
    if(d[3] > 0 && d[0] > 100){ const v = (Math.random()*30-15)|0; g.fillStyle = `rgb(${d[0]+v},${d[1]+v},${d[2]+v})`; g.fillRect(x, y, 1, 1); }
  }
  // eyes
  const eye = (cx) => {
    if(kind === 'skull'){
      g.fillStyle = '#050505'; g.beginPath(); g.ellipse(cx, 20, 8, 7, 0, 0, Math.PI*2); g.fill();
      g.fillStyle = '#fff6c8'; g.fillRect(cx-1, 19, 3, 3);
      return;
    }
    g.fillStyle = '#111'; g.beginPath(); g.arc(cx, 20, 8.5, 0, Math.PI*2); g.fill();
    g.fillStyle = '#f2f2f2'; g.beginPath(); g.arc(cx, 20, 7, 0, Math.PI*2); g.fill();
    if(kind === 'stone'){ g.fillStyle = '#222'; g.beginPath(); g.arc(cx, 20.5, 6, 0, Math.PI*2); g.fill(); return; }
    if(noPupils) return;
    g.fillStyle = kind === 'red' ? '#ff1a1a' : '#0a0a0a';
    g.beginPath(); g.arc(cx, 20.5, 5, 0, Math.PI*2); g.fill();
    if(kind === 'red'){ g.fillStyle = '#ffb0b0'; g.fillRect(cx-1, 19, 2, 2); }
    else { g.fillStyle = '#fff'; g.fillRect(cx-3, 17, 2, 2); }
  };
  eye(22); eye(42);
  // brow line
  g.fillStyle = '#3a3a3a'; g.fillRect(12, 9, 40, 2);
  // nose
  g.fillStyle = kind === 'skull' ? '#111' : '#555'; g.fillRect(27, 31, 10, 6);
  g.fillStyle = '#151515'; g.fillRect(28, 34, 3, 2); g.fillRect(33, 34, 3, 2);
  // mouth
  if(kind === 'skull'){
    g.fillStyle = '#111'; g.fillRect(20, 44, 24, 6);
    g.fillStyle = '#e8e2cf'; for(let x = 21; x < 44; x += 4) g.fillRect(x, 44, 2, 5);
  } else {
    g.fillStyle = '#555'; g.fillRect(22, 46, 20, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const FACES = {};
export function getFace(kind, noPupils=false){ const k = kind + (noPupils ? '-np' : ''); return FACES[k] || (FACES[k] = faceTexture(kind, noPupils)); }
const pupilGeo = new THREE.CircleGeometry(0.036, 10);
const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c);
})();

// Pixel-font name tag (white with black outline, like in game)
export function makeNameTag(text, color='#ffffff'){
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = 'bold 13px monospace';
  const w = Math.ceil(g.measureText(text).width) + 8;
  c.width = Math.max(16, w); c.height = 18;
  g.font = 'bold 13px monospace';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 3; g.strokeStyle = '#000';
  g.strokeText(text, c.width/2, 10);
  g.fillStyle = color; g.fillText(text, c.width/2, 10);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map:t, transparent:true, depthWrite:false }));
  s.scale.set(c.width/18*0.3, 0.3, 1);
  s.userData.text = text;
  return s;
}

// GT color code: 0-9 per channel
export function gtColor(r, g, b){ return new THREE.Color(r/9, g/9, b/9); }

function furMaterial(color){
  return new THREE.MeshLambertMaterial({ color, map:furTex, flatShading:true });
}

function buildArm(mat, len, side){
  const pivot = new THREE.Group();
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, len, 6), mat);
  arm.position.y = -len/2;
  arm.castShadow = true;
  pivot.add(arm);
  const hand = buildHandMesh(mat, 1, side);
  hand.position.y = -len - 0.04;
  hand.rotation.x = -Math.PI/2;    // fingers point down the arm
  pivot.add(hand);
  pivot.userData.len = len;
  pivot.userData.hand = hand;
  return pivot;
}

// Chunky low-poly gorilla hand. Default orientation: palm down, fingers toward -Z.
export function buildHandMesh(mat, scale=1, side=1){
  const g = new THREE.Group();
  const darkMat = new THREE.MeshLambertMaterial({ color:0x4a4a4a, flatShading:true });
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.19), mat);
  palm.castShadow = true;
  g.add(palm);
  for(let i = 0; i < 3; i++){
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.07, 0.13), mat);
    f.position.set(-0.065 + i*0.065, -0.012, -0.145);
    f.rotation.x = -0.25;
    g.add(f);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.04, 0.03), darkMat);
    tip.position.set(-0.065 + i*0.065, -0.04, -0.2);
    g.add(tip);
  }
  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.11), mat);
  thumb.position.set(0.12*(-side), -0.01, -0.04);
  thumb.rotation.y = 0.6*side;
  g.add(thumb);
  g.scale.setScalar(scale);
  return g;
}

// A complete monke. Origin = head center.
export function makeMonke({ color=0x6b4a2f, name=null, longArms=false, face='normal', skeleton=false, tagColor='#fff', tall=false, trackEyes=false }={}){
  const g = new THREE.Group();
  const mat = skeleton
    ? new THREE.MeshLambertMaterial({ color:0xe8e2cf, flatShading:true })
    : furMaterial(color);
  const greyMat = new THREE.MeshLambertMaterial({ color:0xa8a8a8, flatShading:true });

  // head (inside a neck pivot so it can turn on its own)
  const neck = new THREE.Group(); g.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.33, 8, 6), mat);
  head.scale.set(1.02, 0.98, 0.88);
  head.castShadow = true;
  neck.add(head);
  const pupilsOn = trackEyes && (face === 'normal' || face === 'red');
  const faceMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.46),
    new THREE.MeshLambertMaterial({ map:getFace(face, pupilsOn), transparent:true, alphaTest:0.5 })
  );
  faceMesh.position.set(0, -0.02, 0.292);
  neck.add(faceMesh);
  for(const s of [-1, 1]){
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.075, 5, 4), greyMat);
    ear.scale.set(0.5, 1, 1);
    ear.position.set(0.33*s, 0.02, -0.02);
    neck.add(ear);
  }
  // separate pupils that follow you (and glow in the dark)
  const pupils = [], glows = [];
  if(pupilsOn){
    const pm = new THREE.MeshBasicMaterial({ color: face === 'red' ? 0xff1a1a : 0x0a0a0a });
    for(const s of [-1, 1]){
      const p = new THREE.Mesh(pupilGeo, pm);
      p.position.set(0.072*s, 0.066, 0.296); p.userData.home = p.position.clone();
      neck.add(p); pupils.push(p);
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map:glowTex, color:0xffffff, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, opacity:0 }));
      gl.scale.setScalar(0.16); p.add(gl); gl.position.z = 0.01; glows.push(gl);
    }
  }

  // torso
  let torso;
  if(skeleton){
    torso = new THREE.Group();
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 5), mat);
    spine.position.set(0, -0.55, -0.12);
    torso.add(spine);
    for(let i = 0; i < 5; i++){
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.32 - i*0.025, 0.03, 4, 10), mat);
      rib.rotation.x = Math.PI/2;
      rib.position.y = -0.32 - i*0.12;
      rib.scale.set(1, 0.75, 1);
      torso.add(rib);
    }
  } else {
    torso = new THREE.Mesh(new THREE.SphereGeometry(0.44, 8, 6), mat);
    torso.scale.set(1.08, 1.12, 0.82);
    torso.position.y = -0.55;
    torso.castShadow = true;
    const chest = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.44),
      new THREE.MeshLambertMaterial({ map:chestTex })
    );
    chest.position.set(0, -0.5, 0.355);
    chest.rotation.x = -0.12;
    g.add(chest);
  }
  g.add(torso);

  // arms
  const len = longArms ? 1.15 : 0.78;
  if(tall){ torso.scale.y *= 1.35; torso.position.y -= 0.18; }
  const armL = buildArm(mat, len, -1), armR = buildArm(mat, len, 1);
  armL.position.set(-0.46, -0.3, 0.02);
  armR.position.set(0.46, -0.3, 0.02);
  g.add(armL, armR);

  let tag = null;
  if(name){
    tag = makeNameTag(name, tagColor);
    tag.position.y = 0.62;
    g.add(tag);
  }

  const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _down = new THREE.Vector3(0,-1,0);
  const trueColor = new THREE.Color(color);
  let silhouette = false;
  const api = {
    group:g, mat, head, faceMesh, armL, armR, tag, len, neck, pupils,
    // eyes follow a world-space point (subtly too far — that's the point)
    setGaze(target, amount=1){
      if(!pupils.length) return;
      neck.updateMatrixWorld();
      _v.copy(target); neck.worldToLocal(_v);
      const d = Math.max(0.3, _v.z);
      const ox = THREE.MathUtils.clamp(_v.x/d, -1, 1)*0.022*amount, oy = THREE.MathUtils.clamp(_v.y/d, -1, 1)*0.018*amount;
      for(const p of pupils){ p.position.x = p.userData.home.x + ox; p.position.y = p.userData.home.y + oy; }
    },
    setPupilScale(k){ for(const p of pupils) p.scale.setScalar(k); },
    // glowing eyes (used while the ghost is a dark shadow figure)
    setEyeGlow(color, k=1){
      for(const gl of glows){ gl.material.opacity = color == null ? 0 : 0.9*k; if(color != null) gl.material.color.set(color); }
      for(const p of pupils) p.material.color.set(color == null ? (face === 'red' ? 0xff1a1a : 0x0a0a0a) : color);
    },
    // head turn relative to the body (radians; no limits — owl turns)
    turnHead(yaw, tilt=0, pitch=0){ neck.rotation.set(pitch, yaw, tilt, 'YXZ'); },
    stretchArms(k){ armL.scale.y = armR.scale.y = k; },
    stretchNeck(k){ neck.position.y = k*0.3; if(tag) tag.position.y = 0.62 + k*0.3; },
    resetPose(){ neck.rotation.set(0, 0, 0); neck.position.y = 0; armL.scale.y = armR.scale.y = 1; g.scale.set(1, 1, 1); if(tag) tag.position.y = 0.62; },
    // dark shadow-figure mode: hides the ghost's real colors (true color can flicker through)
    setSilhouette(on, flicker=false){
      silhouette = on;
      if(skeleton) return;
      if(on && !flicker){ mat.color.setHex(0x0b0b0d); faceMesh.material.color.setHex(0x151515); }
      else { mat.color.copy(trueColor); faceMesh.material.color.setHex(0xffffff); }
    },
    setTrueColor(c){ trueColor.set(c); if(!silhouette) mat.color.copy(trueColor); },
    setColor(c){ if(!skeleton) mat.color.set(c); },
    setName(n){
      if(tag){ g.remove(tag); tag.material.map.dispose(); }
      tag = makeNameTag(n, tagColor); tag.position.y = 0.62; g.add(tag); api.tag = tag;
    },
    // arm rotations in body space: forward swing (x) and outward spread (z)
    poseArm(side, swing, spread=0.15){
      const a = side < 0 ? armL : armR;
      a.quaternion.setFromEuler(new THREE.Euler(swing, 0, spread*side, 'XYZ'));
    },
    // point an arm at a world-space target
    aimArm(side, target){
      const a = side < 0 ? armL : armR;
      g.updateMatrixWorld();
      _v.copy(target); g.worldToLocal(_v); _v.sub(a.position);
      if(_v.lengthSq() < 1e-6) return;
      _v.normalize();
      _q.setFromUnitVectors(_down, _v);
      a.quaternion.slerp(_q, 0.35);
    },
    walkCycle(phase, amt=0.8){
      api.poseArm(-1, Math.sin(phase)*amt - 0.2, 0.18);
      api.poseArm(1, Math.sin(phase+Math.PI)*amt - 0.2, 0.18);
      head.rotation.z = Math.sin(phase)*0.04;
    },
  };
  return api;
}
