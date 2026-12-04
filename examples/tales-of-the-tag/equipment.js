// ============================================================
//  equipment.js — ghost-hunting gear (hotbar 1-5).
//   1 EMF reader · 2 spirit box · 3 UV light · 4 video camera · 5 thermometer
//  Plus the evidence props the gear reveals: UV handprints, ghost orbs.
// ============================================================
import * as THREE from 'three';
import * as A from './audio.js';

export const ITEMS = [
  { id:'emf',    name:'EMF READER',   key:'1', hint:'Point it where the ghost touched things. Level 5 = evidence.' },
  { id:'spirit', name:'SPIRIT BOX',   key:'2', hint:'[F] ask a question. Works in the ghost\'s area.' },
  { id:'uv',     name:'UV LIGHT',     key:'3', hint:'[F] toggle. Reveals glowing handprints.' },
  { id:'camera', name:'VIDEO CAMERA', key:'4', hint:'Ghost orbs only show up on camera.' },
  { id:'thermo', name:'THERMOMETER',  key:'5', hint:'Below 0°C = freezing temperatures.' },
];
const QUESTIONS = ['Where are you?', 'Are you here?', 'Give us a sign.', 'What do you want?', 'How old are you?', 'Are you close?'];

const ORB_LAYER = 4;

function handprintTexture(){
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(150,255,190,1)';
  g.shadowColor = 'rgba(120,255,170,1)'; g.shadowBlur = 6;
  g.beginPath(); g.ellipse(32, 40, 13, 15, 0, 0, Math.PI*2); g.fill();          // palm
  for(const [x, y, r] of [[19, 18, 5], [28, 13, 5], [37, 13, 5], [46, 18, 5]]){    // monke knuckles
    g.beginPath(); g.ellipse(x, y, r, r*1.4, 0, 0, Math.PI*2); g.fill();
  }
  g.beginPath(); g.ellipse(50, 42, 4, 7, -0.6, 0, Math.PI*2); g.fill();          // thumb
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function orbTexture(){
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(230,255,230,.8)'); gr.addColorStop(1, 'rgba(200,255,200,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

export function createEquipment(C){
  const { scene, camera } = C;
  const E = { active:null, uvOn:false, prints:[], orbs:[], seen:new Set(), sbCool:0, sbQ:0, reading:'', sub:'', beepT:0, thermoT:0, thermoVal:15, breathT:0 };

  // ---------- held models (layer 3: first-person only) ----------
  const holder = new THREE.Group(); camera.add(holder);
  holder.position.set(0.24, -0.22, -0.48);
  const dark = new THREE.MeshLambertMaterial({ color:0x2a2a2e, flatShading:true });
  const models = {};
  function box(w, h, d, mat, x=0, y=0, z=0, parent){ const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m; }
  {
    const g = new THREE.Group(); box(0.09, 0.16, 0.03, dark, 0, 0, 0, g);
    g.userData.leds = [0x30ff30, 0x9cff30, 0xffe030, 0xff8a20, 0xff2020].map((c, i) => {
      const m = box(0.012, 0.012, 0.01, new THREE.MeshBasicMaterial({ color:0x222222 }), -0.032 + i*0.016, 0.055, 0.017, g);
      m.userData.on = c; return m;
    });
    models.emf = g;
  }
  {
    const g = new THREE.Group(); box(0.13, 0.08, 0.04, new THREE.MeshLambertMaterial({ color:0x6a1f1f, flatShading:true }), 0, 0, 0, g);
    box(0.006, 0.12, 0.006, dark, 0.05, 0.09, 0, g);
    g.userData.screen = box(0.07, 0.025, 0.005, new THREE.MeshBasicMaterial({ color:0x1d3a12 }), -0.02, 0.012, 0.021, g);
    models.spirit = g;
  }
  {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.17, 10), dark); body.rotation.x = Math.PI/2; g.add(body);
    g.userData.lens = new THREE.Mesh(new THREE.CircleGeometry(0.024, 12), new THREE.MeshBasicMaterial({ color:0x2a1440 }));
    g.userData.lens.position.z = -0.086; g.userData.lens.rotation.y = Math.PI; g.add(g.userData.lens);
    models.uv = g;
  }
  {
    const g = new THREE.Group(); box(0.08, 0.09, 0.15, dark, 0, 0, 0, g);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 12), new THREE.MeshLambertMaterial({ color:0x111111 })); lens.rotation.x = Math.PI/2; lens.position.z = -0.09; g.add(lens);
    box(0.005, 0.06, 0.08, new THREE.MeshBasicMaterial({ color:0x3a6a3a }), -0.045, 0.01, 0, g);
    models.camera = g;
  }
  {
    const g = new THREE.Group(); box(0.06, 0.15, 0.03, new THREE.MeshLambertMaterial({ color:0xd8d8d8, flatShading:true }), 0, 0, 0, g);
    box(0.045, 0.03, 0.005, new THREE.MeshBasicMaterial({ color:0x9ad0ff }), 0, 0.04, 0.017, g);
    models.thermo = g;
  }
  for(const k in models){ models[k].visible = false; holder.add(models[k]); models[k].traverse(o => o.layers.set(3)); }

  // UV spotlight (always in the scene so toggling it never recompiles shaders)
  const uvLight = new THREE.SpotLight(0x9a5cff, 0, 16, 0.42, 0.55, 1.2);
  uvLight.position.set(0.2, -0.15, -0.3);
  camera.add(uvLight); camera.add(uvLight.target); uvLight.target.position.set(0, -0.3, -5);
  if(!camera.parent) scene.add(camera);

  // ---------- handprints ----------
  const printTex = handprintTexture();
  const printGeo = new THREE.PlaneGeometry(0.34, 0.34);
  E.addPrint = (hit) => {
    const m = new THREE.Mesh(printGeo, new THREE.MeshBasicMaterial({ map:printTex, transparent:true, opacity:0, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2 }));
    const n = new THREE.Vector3(hit.nx, hit.ny, hit.nz);
    m.position.set(hit.x + n.x*0.03, hit.y + n.y*0.03, hit.z + n.z*0.03);
    m.lookAt(m.position.x + n.x, m.position.y + n.y, m.position.z + n.z);
    m.rotateZ(Math.random()*Math.PI*2);
    m.visible = false;
    scene.add(m);
    E.prints.push({ mesh:m, t:150 });
    if(E.prints.length > 24){ const o = E.prints.shift(); scene.remove(o.mesh); o.mesh.material.dispose(); }
  };

  // ---------- ghost orbs ----------
  const orbMat = new THREE.SpriteMaterial({ map:orbTexture(), transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, color:0xeaffea });
  E.setOrbs = (room) => {
    for(const o of E.orbs) scene.remove(o.s);
    E.orbs = [];
    if(!room) return;
    for(let i = 0; i < 5; i++){
      const s = new THREE.Sprite(orbMat); s.scale.setScalar(0.18);
      s.layers.set(ORB_LAYER);
      scene.add(s);
      const a = Math.random()*Math.PI*2, r = Math.random()*room.r*0.6;
      E.orbs.push({ s, cx:room.x + Math.cos(a)*r, cy:room.y + 0.8 + Math.random()*1.6, cz:room.z + Math.sin(a)*r, ph:Math.random()*10, sp:0.2 + Math.random()*0.3 });
    }
  };

  // ---------- selection ----------
  E.select = (id) => {
    if(E.active === id) id = null;           // press again to put it away
    for(const k in models) models[k].visible = false;
    E.active = id;
    E.uvOn = id === 'uv';
    if(id){ models[id].visible = true; A.sfx.click(); }
    camera.layers[id === 'camera' ? 'enable' : 'disable'](ORB_LAYER);
    C.setNightVision(id === 'camera');
    E.reading = ''; E.sub = '';
  };
  E.use = () => {
    if(E.active === 'uv'){ E.uvOn = !E.uvOn; A.sfx.click(); }
    else if(E.active === 'spirit') askSpiritBox();
  };
  E.deviceActive = () => !!E.active && (E.active !== 'uv' || E.uvOn);

  function evidenceSeen(id, msg){
    if(!E.seen.has(id)){ E.seen.add(id); C.onEvidence(id, msg); }
  }

  function askSpiritBox(){
    if(E.sbCool > 0) return;
    E.sbCool = 5;
    const q = QUESTIONS[E.sbQ++ % QUESTIONS.length];
    C.caption(`You: "${q}"`, '#fff', 2);
    A.spiritSweep(1.8);
    E.sub = 'SWEEPING...';
    setTimeout(() => {
      if(E.active !== 'spirit') return;
      const r = C.director.askSpiritBox(q);
      if(r.text){
        E.sub = `"${r.text.toUpperCase()}"`;
        A.staticBurst(0.3, 0.25);
        A.speak(r.text, { pitch:0.05, rate:0.6, volume:0.9 });
        C.caption(`SPIRIT BOX: "${r.text}"`, '#ff9a9a', 3.5);
        evidenceSeen('spirit', 'The ghost answered through the SPIRIT BOX!');
      } else if(r.reason === 'nod'){
        E.sub = r.yes ? 'IT NODDED... YES.' : 'IT SHOOK ITS HEAD... NO.';
        C.caption(r.yes ? 'It slowly nodded at you.' : 'It slowly shook its head.', '#ffb0b0', 3);
      } else if(r.reason === 'far'){
        E.sub = 'NOTHING. TRY ITS AREA.';
      } else if(r.reason === 'static'){
        E.sub = '*LOUD STATIC*'; A.staticBurst(1, 0.4);
      } else {
        E.sub = 'NO RESPONSE...';
      }
    }, 1900);
  }

  E.reset = () => {
    for(const p of E.prints){ scene.remove(p.mesh); p.mesh.material.dispose(); }
    E.prints = []; E.setOrbs(null); E.select(null); E.active = null;
    E.seen = new Set(); E.sbCool = 0;
  };

  // ---------- per-frame ----------
  const _fw = new THREE.Vector3(), _tp = new THREE.Vector3(), _to = new THREE.Vector3();
  E.update = (dt, t, hunting) => {
    const D = C.director;
    E.sbCool -= dt;
    camera.getWorldDirection(_fw);
    const cp = camera.position;
    _tp.copy(cp).addScaledVector(_fw, 1.4);                  // the point the device is aimed at
    // electronics go haywire during hunts
    const haywire = hunting && Math.random() < 0.5;

    // bob the held item
    holder.position.y = -0.22 + Math.sin(t*2)*0.004;

    // UV
    uvLight.intensity = (E.active === 'uv' && E.uvOn && !(hunting && Math.random() < 0.3)) ? 22 : 0;
    models.uv.userData.lens.material.color.setHex(uvLight.intensity > 0 ? 0xc79bff : 0x2a1440);
    for(const p of E.prints){
      p.t -= dt;
      let vis = 0;
      if(uvLight.intensity > 0){
        _to.copy(p.mesh.position).sub(cp);
        const d = _to.length(); _to.divideScalar(d);
        const cone = _to.dot(_fw);
        if(d < 10 && cone > 0.88) vis = Math.min(1, (cone-0.88)/0.06) * Math.min(1, (10-d)/3);
        if(vis > 0.5 && d < 7) evidenceSeen('uv', 'Glowing monke HANDPRINTS under the UV light!');
      }
      p.mesh.visible = vis > 0.02; p.mesh.material.opacity = vis*0.95;
    }
    for(let i = E.prints.length-1; i >= 0; i--) if(E.prints[i].t <= 0){ scene.remove(E.prints[i].mesh); E.prints.splice(i, 1); }

    // orbs drift
    for(const o of E.orbs){
      o.ph += dt*o.sp;
      o.s.position.set(o.cx + Math.sin(o.ph*1.3)*1.4, o.cy + Math.sin(o.ph*2.1)*0.4, o.cz + Math.cos(o.ph)*1.4);
      if(E.active === 'camera'){
        _to.copy(o.s.position).sub(cp); const d = _to.length(); _to.divideScalar(d);
        if(d < 14 && _to.dot(_fw) > 0.8) evidenceSeen('orbs', 'A GHOST ORB floated across the camera!');
      }
    }

    E.reading = '';
    if(E.active === 'emf'){
      let lvl = Math.max(D.emfAt(_tp.x, _tp.y, _tp.z), D.emfAt(cp.x, cp.y, cp.z));
      if(D.g && D.g.mode !== 'roam'){ const gd = Math.hypot(D.g.x-cp.x, D.g.z-cp.z); if(gd < 6) lvl = Math.max(lvl, 3); }
      if(haywire) lvl = 1 + Math.floor(Math.random()*5);
      models.emf.userData.leds.forEach((m, i) => m.material.color.setHex(i < lvl ? m.userData.on : 0x222222));
      E.reading = 'EMF ' + '▮'.repeat(lvl) + '▯'.repeat(5-lvl) + ' ' + lvl;
      E.beepT -= dt;
      if(lvl >= 2 && E.beepT <= 0){ A.tone(600 + lvl*220, 0.05, { type:'square', vol:0.04 + lvl*0.01 }); E.beepT = 0.6 - lvl*0.1; }
      if(lvl === 5 && !haywire) evidenceSeen('emf', 'EMF LEVEL 5!');
    } else if(E.active === 'thermo'){
      E.thermoT -= dt;
      if(E.thermoT <= 0){ E.thermoT = 0.5; E.thermoVal = D.tempAt(_tp.x, _tp.y, _tp.z) + (Math.random()-0.5)*0.3; }
      const v = haywire ? -40 + Math.random()*80 : E.thermoVal;
      E.reading = `${v.toFixed(1)}°C`;
      if(!haywire && E.thermoVal < 0) evidenceSeen('freezing', 'FREEZING TEMPERATURES! (below 0°C)');
    } else if(E.active === 'spirit'){
      models.spirit.userData.screen.material.color.setHex((Math.floor(t*8)%2) ? 0x3a7a22 : 0x1d3a12);
      E.reading = haywire ? '##.# FM' : `${(87.5 + ((t*7)%20)).toFixed(1)} FM`;
      if(!E.sub) E.sub = '[F] ASK A QUESTION';
    } else if(E.active === 'uv'){
      E.reading = E.uvOn ? 'UV ON' : 'UV OFF — [F]';
    } else if(E.active === 'camera'){
      E.reading = (Math.floor(t*1.5)%2 ? '● REC ' : '  REC ') + new Date(t*1000).toISOString().slice(14, 19);
    }

    // you can see your breath in the cold
    E.breathT -= dt;
    if(E.breathT <= 0){
      E.breathT = 2.5;
      const here = D.tempAt(cp.x, cp.y - 0.3, cp.z);
      if(here < 0.5 && C.breath()) E.breathT = 25;
    }
  };
  return E;
}
