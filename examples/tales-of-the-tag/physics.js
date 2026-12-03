// ============================================================
//  physics.js — tiny signed-distance collision world
//  Colliders: oriented boxes (planks, ramps, decks), vertical
//  cylinders (tree trunks, poles), rings (the hollow stump),
//  plus the ground plane and a circular world boundary.
//  No THREE dependency so it can be unit-tested in Node.
// ============================================================

export const colliders = [];
export const WORLD_R = 54;

export function clearColliders(){ colliders.length = 0; }

// Oriented box. yaw about Y, then pitch about local X (Euler 'YXZ').
// Matches mesh.rotation.order='YXZ'; mesh.rotation.set(pitch, yaw, 0).
export function addBox(cx, cy, cz, hx, hy, hz, mat='wood', yaw=0, pitch=0){
  const cy_ = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const c = {
    type:'box', mat, cx, cy, cz, hx, hy, hz,
    ux: cy_,      uy: 0,   uz: -sy,
    vx: sp*sy,    vy: cp,  vz: sp*cy_,
    wx: cp*sy,    wy: -sp, wz: cp*cy_,
    bx: cx, by: cy, bz: cz, br: Math.hypot(hx, hy, hz),
  };
  colliders.push(c);
  return c;
}

// Ramp between two points on its center line (top surface passes through them).
// width across, thickness down from the top surface.
export function addRamp(x0, y0, z0, x1, y1, z1, width, mat='wood', thick=0.3){
  const dx = x1-x0, dz = z1-z0, dy = y1-y0;
  const run = Math.hypot(dx, dz), len = Math.hypot(run, dy);
  const yaw = Math.atan2(dx, dz);          // local +Z points along the ramp
  const pitch = -Math.atan2(dy, run);      // tilt so local +Z climbs
  // center of the slab: midpoint of top line, shifted down along local up by thick/2
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cyw = Math.cos(yaw), syw = Math.sin(yaw);
  const vx = sp*syw, vy = cp, vz = sp*cyw;
  const mx = (x0+x1)/2 - vx*thick/2, my = (y0+y1)/2 - vy*thick/2, mz = (z0+z1)/2 - vz*thick/2;
  const c = addBox(mx, my, mz, width/2, thick/2, len/2, mat, yaw, pitch);
  c.ramp = { yaw, pitch, len, mx, my, mz };
  return c;
}

export function addCylinder(x, z, r, y0, y1, mat='bark'){
  const hh = (y1-y0)/2;
  const c = { type:'cyl', mat, x, z, r, cy:(y0+y1)/2, hh, bx:x, by:(y0+y1)/2, bz:z, br:Math.hypot(r, hh) };
  colliders.push(c);
  return c;
}

// Hollow ring wall; gaps = [[angleCenter, halfWidthRadians], ...] (angle = atan2(dz, dx))
export function addRing(x, z, rIn, rOut, y0, y1, gaps=[], mat='bark'){
  const hh = (y1-y0)/2;
  const c = { type:'ring', mat, x, z, rc:(rIn+rOut)/2, ht:(rOut-rIn)/2, cy:(y0+y1)/2, hh, gaps,
              bx:x, by:(y0+y1)/2, bz:z, br:Math.hypot(rOut, hh) };
  colliders.push(c);
  return c;
}

function angDiff(a, b){ let d = a-b; while(d > Math.PI) d -= 2*Math.PI; while(d < -Math.PI) d += 2*Math.PI; return Math.abs(d); }

// Signed distance + outward normal from point to collider. Returns false to skip.
export function sdf(c, px, py, pz, out){
  if(c.type === 'box'){
    const rx = px-c.cx, ry = py-c.cy, rz = pz-c.cz;
    const lx = rx*c.ux + ry*c.uy + rz*c.uz;
    const ly = rx*c.vx + ry*c.vy + rz*c.vz;
    const lz = rx*c.wx + ry*c.wy + rz*c.wz;
    const qx = Math.abs(lx)-c.hx, qy = Math.abs(ly)-c.hy, qz = Math.abs(lz)-c.hz;
    let nlx, nly, nlz, d;
    if(qx > 0 || qy > 0 || qz > 0){
      const ax = Math.max(qx,0), ay = Math.max(qy,0), az = Math.max(qz,0);
      d = Math.hypot(ax, ay, az);
      nlx = Math.sign(lx)*ax/d; nly = Math.sign(ly)*ay/d; nlz = Math.sign(lz)*az/d;
    } else {
      if(qx >= qy && qx >= qz){ d = qx; nlx = Math.sign(lx)||1; nly = 0; nlz = 0; }
      else if(qy >= qz){ d = qy; nlx = 0; nly = Math.sign(ly)||1; nlz = 0; }
      else { d = qz; nlx = 0; nly = 0; nlz = Math.sign(lz)||1; }
    }
    out.d = d;
    out.nx = c.ux*nlx + c.vx*nly + c.wx*nlz;
    out.ny = c.uy*nlx + c.vy*nly + c.wy*nlz;
    out.nz = c.uz*nlx + c.vz*nly + c.wz*nlz;
    return true;
  }
  // cylinder & ring share the 2D (radial, vertical) SDF
  const dx = px-c.x, dz = pz-c.z;
  let rad = Math.hypot(dx, dz);
  let rux = 1, ruz = 0;
  if(rad > 1e-6){ rux = dx/rad; ruz = dz/rad; }
  let dr, rs = 1;
  if(c.type === 'cyl'){
    dr = rad - c.r;
  } else {
    if(c.gaps.length){
      const a = Math.atan2(dz, dx);
      for(const g of c.gaps) if(angDiff(a, g[0]) < g[1]) return false;
    }
    dr = Math.abs(rad - c.rc) - c.ht;
    rs = rad >= c.rc ? 1 : -1;
  }
  const sy = py >= c.cy ? 1 : -1;
  const dy = Math.abs(py-c.cy) - c.hh;
  if(dr > 0 || dy > 0){
    const a = Math.max(dr,0), b = Math.max(dy,0);
    const d = Math.hypot(a, b);
    out.d = d;
    out.nx = rux*rs*a/d; out.ny = sy*b/d; out.nz = ruz*rs*a/d;
  } else if(dr > dy){
    out.d = dr; out.nx = rux*rs; out.ny = 0; out.nz = ruz*rs;
  } else {
    out.d = dy; out.nx = 0; out.ny = sy; out.nz = 0;
  }
  return true;
}

const _t = { d:0, nx:0, ny:0, nz:0 };

// Nearest solid surface to p (includes ground). Returns null if nothing within maxD.
export function nearestSurface(px, py, pz, maxD=2){
  let best = null;
  // ground plane
  if(py < maxD){
    best = { d:py, nx:0, ny:1, nz:0, mat:'grass', x:px, y:0, z:pz };
  }
  for(const c of colliders){
    const dx = px-c.bx, dy = py-c.by, dz = pz-c.bz, R = c.br+maxD;
    if(dx*dx+dy*dy+dz*dz > R*R) continue;
    if(!sdf(c, px, py, pz, _t)) continue;
    if(_t.d < maxD && (!best || _t.d < best.d)){
      best = { d:_t.d, nx:_t.nx, ny:_t.ny, nz:_t.nz, mat:c.mat,
               x:px-_t.nx*_t.d, y:py-_t.ny*_t.d, z:pz-_t.nz*_t.d };
    }
  }
  return best;
}

// Push a sphere body {x,y,z,vx,vy,vz} out of everything. Returns contact info.
export function resolveSphere(b, r){
  let grounded = false, mat = null, gnx = 0, gny = 1, gnz = 0, wall = null;
  for(let it = 0; it < 4; it++){
    let any = false;
    for(const c of colliders){
      const dx = b.x-c.bx, dy = b.y-c.by, dz = b.z-c.bz, R = c.br+r;
      if(dx*dx+dy*dy+dz*dz > R*R) continue;
      if(!sdf(c, b.x, b.y, b.z, _t)) continue;
      if(_t.d < r){
        const push = r-_t.d;
        b.x += _t.nx*push; b.y += _t.ny*push; b.z += _t.nz*push;
        const vn = b.vx*_t.nx + b.vy*_t.ny + b.vz*_t.nz;
        if(vn < 0){ b.vx -= _t.nx*vn; b.vy -= _t.ny*vn; b.vz -= _t.nz*vn; }
        if(_t.ny > 0.55){ grounded = true; mat = c.mat; gnx = _t.nx; gny = _t.ny; gnz = _t.nz; }
        else wall = c.mat;
        any = true;
      }
    }
    if(!any) break;
  }
  if(b.y < r){
    b.y = r; if(b.vy < 0) b.vy = 0;
    grounded = true; mat = mat || 'grass'; gnx = 0; gny = 1; gnz = 0;
  }
  const rad = Math.hypot(b.x, b.z);
  if(rad > WORLD_R){
    const nx = b.x/rad, nz = b.z/rad;
    b.x = nx*WORLD_R; b.z = nz*WORLD_R;
    const vn = b.vx*nx + b.vz*nz;
    if(vn > 0){ b.vx -= nx*vn; b.vz -= nz*vn; }
  }
  return { grounded, mat, gnx, gny, gnz, wall };
}

export function solidAt(px, py, pz, pad=0){
  if(py < -pad) return true;
  for(const c of colliders){
    const dx = px-c.bx, dy = py-c.by, dz = pz-c.bz, R = c.br+pad;
    if(dx*dx+dy*dy+dz*dz > R*R) continue;
    if(sdf(c, px, py, pz, _t) && _t.d < pad) return true;
  }
  return false;
}

// Line of sight between two points (sampled). Ignores the ground.
export function losClear(ax, ay, az, bx, by, bz, step=0.8){
  const dx = bx-ax, dy = by-ay, dz = bz-az;
  const len = Math.hypot(dx, dy, dz);
  const n = Math.max(1, Math.ceil(len/step));
  for(let i = 1; i < n; i++){
    const t = i/n, x = ax+dx*t, y = ay+dy*t, z = az+dz*t;
    if(y < 0.05) continue;
    for(const c of colliders){
      const ex = x-c.bx, ey = y-c.by, ez = z-c.bz;
      if(ex*ex+ey*ey+ez*ez > c.br*c.br) continue;
      if(sdf(c, x, y, z, _t) && _t.d < 0) return false;
    }
  }
  return true;
}

// Find a free spot for a sphere near (x,y,z) by spiral search on the ground.
export function nearestFree(x, z, r, y=null){
  for(let ring = 0; ring < 30; ring++){
    const steps = Math.max(1, ring*6);
    for(let i = 0; i < steps; i++){
      const a = i/steps*Math.PI*2, d = ring*0.6;
      const px = x+Math.cos(a)*d, pz = z+Math.sin(a)*d, py = y ?? r+0.02;
      if(Math.hypot(px, pz) < WORLD_R-1 && !solidAt(px, py, pz, r)) return { x:px, y:py, z:pz };
    }
  }
  return { x, y: y ?? r, z };
}
