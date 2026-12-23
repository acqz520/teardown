// RX-78-2's geometry: the insides are ours (a spine and shoulder beam, frame bars down each limb, a motor drum
// at each hip and knee), and the hull is the downloaded model ("Gundam Evolution RX-78-2" by NAJWAN_ID,
// Sketchfab, CC BY 4.0) — a skinned T-pose whose own 77-bone skeleton is driven straight from kin.js's solved
// joints: hips and spine from the pelvis, thighs, shins and feet from the leg solve, arms from the gait's
// swing. The artist's skin weights deform the joints as the machine moves. X-RAY turns the hull to glass and
// shows the skeleton. update(state, t, ops) poses everything from kin.js's stateAt and nothing else. Frame:
// x forward, y up, z to the machine's right; metres.
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import glbUrl from '../../assets/rx78.glb';
import {joint} from './rig.js';
import {ACT_Z, BARREL, HERO, M, MOUNT} from './kin.js';

const V3 = THREE.Vector3;
const Y = new V3(0, 1, 0);

// plating: per-face panel seams and rivet rows, rain streaks, chipped paint; one canvas for colour, one for roughness
function plateTextures() {
  const N = 512;
  let r = 7;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const col = document.createElement('canvas');
  col.width = col.height = N;
  const g = col.getContext('2d');
  g.fillStyle = '#d9d9d9';
  g.fillRect(0, 0, N, N);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${rnd() < 0.5 ? '40,44,48' : '255,255,255'},${0.025 + rnd() * 0.05})`;
    const w = 20 + rnd() * 120;
    g.fillRect(rnd() * N, rnd() * N, w, w * (0.3 + rnd()));
  }
  for (let i = 0; i < 140; i++) {
    const x = rnd() * N;
    const y = rnd() * N * 0.6;
    const gr = g.createLinearGradient(0, y, 0, y + 80 + rnd() * 220);
    gr.addColorStop(0, 'rgba(30,26,22,0.16)');
    gr.addColorStop(1, 'rgba(30,26,22,0)');
    g.fillStyle = gr;
    g.fillRect(x, y, 1 + rnd() * 3, 300);
  }
  const seam = (x0, y0, x1, y1) => {
    g.strokeStyle = 'rgba(20,22,26,0.75)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.18)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x0 + 2, y0 + 2);
    g.lineTo(x1 + 2, y1 + 2);
    g.stroke();
  };
  const m = 34;
  seam(m, m, N - m, m);
  seam(N - m, m, N - m, N - m);
  seam(N - m, N - m, m, N - m);
  seam(m, N - m, m, m);
  seam(m, N * 0.42, N - m, N * 0.42);
  seam(N * 0.58, N * 0.42, N * 0.58, N - m);
  g.fillStyle = 'rgba(20,22,26,0.55)';
  for (let x = m + 16; x < N - m; x += 26) {
    g.fillRect(x, m + 10, 4, 4);
    g.fillRect(x, N - m - 14, 4, 4);
  }
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(235,238,240,${0.2 + rnd() * 0.35})`;
    g.fillRect(rnd() * N, rnd() * N, 1 + rnd() * 5, 1 + rnd() * 3);
  }
  const rough = document.createElement('canvas');
  rough.width = rough.height = 256;
  const h = rough.getContext('2d');
  h.fillStyle = '#b4b4b4';
  h.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 400; i++) {
    h.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '60,60,60'},${0.04 + rnd() * 0.08})`;
    h.fillRect(rnd() * 256, rnd() * 256, 4 + rnd() * 40, 4 + rnd() * 40);
  }
  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const roughnessMap = new THREE.CanvasTexture(rough);
  for (const t of [map, roughnessMap]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return {map, roughnessMap};
}

export function buildGundam(P) {
  const tex = plateTextures();
  const std = (color, metalness, roughness, env = 0.6, plated = false) =>
    new THREE.MeshStandardMaterial({color, metalness, roughness, envMapIntensity: env, ...(plated ? tex : {})});
  const glow = (k, c = P.glow) => new THREE.MeshStandardMaterial({color: '#000000', emissive: c, emissiveIntensity: k});
  const mat = {
    hull: std(P.hull, 0.35, 0.62, 0.7, true), // white
    hullDark: std(P.hullDark, 0.45, 0.55, 0.7, true), // chest blue
    skirt: std(P.stripe, 0.4, 0.55, 0.6, true), // red
    gray: std('#5d656d', 0.75, 0.7, 0.6, true),
    silver: std('#8e979f', 0.9, 0.5, 0.7, true),
    frame: std(P.frame, 0.7, 0.5, 0.5),
    joint: std(P.joint, 0.8, 0.4, 0.6),
    chrome: std(P.chrome, 1.0, 0.24, 0.9),
    visor: glow(3.2, P.visor),
    stripe: std(P.stripe, 0.3, 0.5, 0.5),
    core: glow(2.5),
    motor: std('#3a4550', 0.85, 0.42, 0.7),
  };
  let SHELLS = [mat.hull, mat.hullDark, mat.skirt, mat.gray, mat.silver, mat.stripe];
  const shells = [];
  const edges = [];

  const place = (parent, m, x, y, z) => {
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const box = (parent, w, h, d, x, y, z, material, r = 0.5) =>
    place(parent, new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2)), material), x, y, z);
  const cyl = (parent, r, h, axis, x, y, z, material, seg = 32, r2 = r) => {
    const m = place(parent, new THREE.Mesh(new THREE.CylinderGeometry(r2, r, h, seg), material), x, y, z);
    if (axis === 'x') m.rotation.z = -Math.PI / 2;
    if (axis === 'z') m.rotation.x = Math.PI / 2;
    return m;
  };
  const ball = (parent, r, x, y, z, material) => place(parent, new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), material), x, y, z);
  const group = (parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const at = (key, s = 1) => new V3(...joint(key, s));

  const hipY = at('hip').y;
  const root = new THREE.Group();

  // pelvis: the hip block and its pivots
  const pelvis = group(root, 0, hipY, 0);
  box(pelvis, 1.5, 0.75, 2.0, 0, 0.15, 0, mat.hull, 0.16);
  for (const s of [-1, 1]) cyl(pelvis, 0.58, 0.72, 'z', 0, 0, s * 0.82, mat.joint);

  // torso: a spine up to the shoulder beam
  const torso = group(pelvis, 0, at('waist').y - hipY, 0);
  torso.rotation.order = 'YZX';
  const T0 = new V3(0, at('waist').y, 0);
  const shY = at('shoulder').y - T0.y;
  for (let i = 0; i < 4; i++) cyl(torso, 0.58 - (i % 2) * 0.1, 0.28, 'y', -0.12, 0.18 + i * 0.42, 0, i % 2 ? mat.frame : mat.joint);
  box(torso, 0.6, shY + 0.5, 0.6, -0.22, (shY + 0.5) / 2, 0, mat.frame, 0.14);
  box(torso, 0.58, 0.58, Math.abs(at('shoulder').z) * 2 - 1.0, -0.22, shY, 0, mat.frame, 0.14);
  for (const s of [-1, 1]) cyl(torso, 0.09, shY - 0.5, 'y', -0.12, shY / 2, s * 0.6, mat.chrome, 12);
  const neck = at('neck').sub(T0);
  cyl(torso, 0.38, 0.7, 'y', neck.x - 0.12, neck.y - 0.35, 0, mat.joint, 20);

  // the chest: blue chest armour with the core-block hatch, lit from inside
  const chest = group(torso, 0.1, shY - 0.75, 0);
  box(chest, 1.7, 1.0, 1.15, 0, 0, 0, mat.hullDark, 0.14);
  box(chest, 0.62, 0.5, 0.06, 0.28, 0.08, 0.6, mat.core, 0.05).castShadow = false;
  // the backpack and the two beam-saber hilts on it
  const pack = group(torso, -0.55, shY - 0.7, 0);
  box(pack, 0.7, 0.85, 0.55, 0, 0, -0.45, mat.gray, 0.12);
  for (const s of [-1, 1]) {
    const hilt = cyl(pack, 0.07, 0.5, 'y', 0.18, 0.5, s * 0.18, mat.gray, 12);
    hilt.rotation.z = s * 0.25;
    const tip = cyl(pack, 0.05, 0.1, 'y', 0.18 + s * 0.1, 0.78, s * 0.18, glow(2.2), 10);
    tip.castShadow = false;
  }

  // the head: a white helmet, the yellow visor band and the V-fin on the crown
  const head = group(torso, -0.12, neck.y + 0.7, 0);
  box(head, 0.52, 0.5, 0.58, 0, 0, 0, mat.hull, 0.12);
  box(head, 0.4, 0.14, 0.06, 0, -0.06, 0.3, mat.visor, 0.04).castShadow = false;
  box(head, 0.2, 0.12, 0.5, 0, 0.1, -0.02, mat.hull, 0.08);
  for (const s of [-1, 1]) {
    const fin = box(head, 0.42, 0.05, 0.1, s * 0.28, 0.34, 0.16, mat.stripe, 0.02);
    fin.rotation.z = s * 0.5;
    fin.rotation.y = -s * 0.25;
  }

  // arms: shoulder ball, upper arm, elbow pin, forearm, fist (the gait swings them)
  const UPPER = at('elbow').distanceTo(at('shoulder'));
  const FORE = at('wrist').distanceTo(at('elbow'));
  const arms = [-1, 1].map((s) => {
    const S0 = at('shoulder', s).sub(T0);
    const d = new V3(0.02, -1, s * 0.18).normalize(); // hang with a little outward splay
    ball(torso, 0.55, S0.x, S0.y, S0.z, mat.joint);
    const sh = group(torso, S0.x, S0.y, S0.z);
    sh.rotation.order = 'XZY';
    const swing0 = Math.asin(d.x);
    const abduct0 = Math.atan2(-d.z, -d.y);
    box(sh, 0.72, 0.85, 0.9, 0, 0.18, s * 0.28, mat.hull, 0.14);
    box(sh, 0.46, UPPER, 0.46, 0, -UPPER / 2, 0, mat.hull, 0.12);
    cyl(sh, 0.5, 0.9, 'z', 0, -UPPER, 0, mat.joint);
    const fa = group(sh, 0, -UPPER, 0);
    fa.rotation.order = 'XZY';
    box(fa, 0.4, FORE, 0.4, 0, -FORE / 2, 0, mat.hull, 0.1);
    box(fa, 0.5, 0.34, 0.5, 0, -0.22, 0, mat.hullDark, 0.1);
    box(fa, 0.62, 0.72, 0.6, 0, -FORE - 0.34, 0, mat.hull, 0.14);
    for (let k = -0.33; k <= 0.34; k += 0.22) box(fa, 0.18, 0.2, 0.55, k, -FORE - 0.76, 0, mat.silver, 0.05);
    ball(fa, 0.3, 0, -FORE, 0, mat.joint);
    sh.rotation.set(abduct0, 0, swing0);
    fa.rotation.x = -0.12;
    fa.rotation.z = 0;
    return {sh, fa, s, swing0, abduct0, elbow0: fa.rotation.z, faX0: fa.rotation.x};
  });

  // legs: thigh and shin bars, knee pin, ankle ball, sole, and a motor drum at each pin
  const motor = (parent, drum) => {
    const g = group(parent);
    cyl(g, drum / 2, 0.52, 'z', 0, 0, 0, mat.motor, 20);
    const band = cyl(g, drum / 2 + 0.03, 0.16, 'z', 0, 0, 0, null, 20);
    band.castShadow = false;
    const bandMat = glow(0);
    band.material = bandMat;
    return {g, drum, bandMat, mid: new V3()};
  };
  const legs = [-1, 1].map((s) => {
    const rootL = group(root);
    const thigh = group(rootL);
    ball(thigh, 0.58, 0, 0, 0, mat.joint);
    box(thigh, 0.52, M.thigh, 0.52, 0, -M.thigh / 2, 0, mat.frame, 0.14);
    box(thigh, 0.6, 0.55, 0.62, 0.1, -MOUNT.hipThigh[0] * 0.6, 0, mat.hull, 0.14);
    const knee = group(thigh, 0, -M.thigh, 0);
    cyl(knee, 0.62, 1.05, 'z', 0, 0, 0, mat.joint);
    box(knee, 0.48, M.shin, 0.48, 0, -M.shin / 2, 0, mat.frame, 0.12);
    box(knee, 0.95, 0.45, 0.5, (MOUNT.kneeShin[1] * 2) / 3, -MOUNT.kneeShin[0], 0, mat.frame, 0.12);
    const ankle = group(knee, 0, -M.shin, 0);
    ball(ankle, 0.5, 0, 0, 0, mat.joint);
    const foot = group(ankle);
    box(foot, M.toe + M.heel - 0.4, 0.3, 0.9, (M.toe - M.heel) / 2, -M.ankle + 0.32, 0, mat.skirt, 0.1);
    box(rootL, 0.45, 0.45, ACT_Z * 2 + 0.35, MOUNT.hipPelvis[0], MOUNT.hipPelvis[1], 0, mat.frame, 0.12);
    return {s, rootL, thigh, knee, ankle, foot, acts: {knee: motor(knee, BARREL.knee), hip: motor(rootL, BARREL.hip)}};
  });

  // the bind pose: the model's own stance. Each leg's plane rolled to reach the ankle, thigh and shin aimed at
  // the model's knee and ankle
  for (const g of legs) {
    const H = at('hip', g.s);
    const K = at('knee', g.s);
    const A = at('ankle', g.s);
    const roll = Math.atan2(-(A.z - H.z), H.y - A.y);
    const th = Math.atan2(K.y - H.y, K.x - H.x);
    const ts = Math.atan2(A.y - K.y, A.x - K.x);
    g.rootL.position.copy(H);
    g.rootL.rotation.x = roll;
    g.thigh.rotation.z = th + Math.PI / 2;
    g.knee.rotation.z = ts - th;
    g.ankle.rotation.z = -(ts + Math.PI / 2);
    g.foot.rotation.x = -roll;
  }
  root.updateMatrixWorld(true);

  // the placeholder shell: every mesh the real hull replaces (the skeleton, motors and saber hilts stay)
  const placeholder = [];
  const hullMats = new Set();
  root.traverse((o) => {
    if (o.isMesh && [mat.hull, mat.hullDark, mat.skirt, mat.stripe, mat.visor, mat.silver].includes(o.material)) placeholder.push(o);
  });
  // the backpack and saber hilts ride the placeholder torso: hidden until the saber stage wires them to the hull
  pack.traverse((o) => {
    if (o.isMesh) placeholder.push(o);
  });

  // ------------------------------------------------------------ the real hull
  // The downloaded model ("Gundam Evolution RX-78-2" by NAJWAN_ID, Sketchfab, CC BY 4.0) is a skinned T-pose
  // with its own 77-bone skeleton. It goes in whole, scaled to 18 m, and driveBones() points its bones straight
  // from kin.js's solved joints each frame.
  const bones = {};
  const driven = {}; // bone name -> {kind: 'dir'|'q', ...}
  const bindQuat = {}; // bone name -> world quaternion at bind
  const bindDir = {}; // segment key -> the bone's axis at bind, sim space
  const bindHinge = {}; // segment key -> the bone's hinge axis at bind
  let rootBone = null;
  let rootParentQuat = new THREE.Quaternion();
  let hullScale = 10;
  let hullReady = false;
  let SHELLSlive = SHELLS;
  const loadHull = async () => {
    const bytes = glbUrl.startsWith('url:')
      ? new Uint8Array(await (await fetch(glbUrl.slice(4))).arrayBuffer())
      : Uint8Array.from(atob(glbUrl), (c) => c.charCodeAt(0));
    const gltf = await new GLTFLoader().parseAsync(bytes.buffer, '');
    gltf.scene.updateMatrixWorld(true);
    const skinned = [];
    gltf.scene.traverse((o) => {
      if (o.isBone) bones[o.name] = o;
      if (o.isSkinnedMesh) skinned.push(o);
    });
    gltf.scene.updateMatrixWorld(true);
    // the raw render stands 1.8 m tall (verified on screen): scale 10 puts it at 18 m
    const S = 10;
    hullScale = S;
    gltf.scene.scale.setScalar(S);
    const modelBox = new THREE.Box3().setFromObject(gltf.scene);
    gltf.scene.position.y = -modelBox.min.y * S;
    root.add(gltf.scene);
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (o.isSkinnedMesh) {
        o.frustumCulled = false;
        o.castShadow = true;
        o.receiveShadow = true;
        o.material.transparent = true;
        hullMats.add(o.material);
        shells.push(o);
      }
    });
    rootBone = Object.values(bones).find((b) => b.name.startsWith('_rootJoint')) || Object.values(bones)[0];
    rootParentQuat.copy(rootBone.parent.getWorldQuaternion(new THREE.Quaternion()));
    // which bone is which, and where its axis points at bind
    for (const s of [-1, 1]) {
      const S = s < 0 ? 'Left' : 'Right';
      const K = s < 0 ? 'L' : 'R';
      driven[Object.keys(bones).find((n) => n.startsWith(`${S}UpLeg`))] = {kind: 'dir', key: `thigh${K}`};
      driven[Object.keys(bones).find((n) => n.startsWith(`${S}Leg`))] = {kind: 'dir', key: `shin${K}`};
      driven[Object.keys(bones).find((n) => n.startsWith(`${S}Foot`))] = {kind: 'dir', key: `foot${K}`};
      driven[Object.keys(bones).find((n) => n.startsWith(`${S}Arm`))] = {kind: 'dir', key: `upper${K}`};
      driven[Object.keys(bones).find((n) => n.startsWith(`${S}ForeArm`))] = {kind: 'dir', key: `fore${K}`};
      // bind axes measured off the rendered bind pose (the file stands upright, y up)
      const bp = (pre) => bones[Object.keys(bones).find((n) => n.startsWith(pre))].getWorldPosition(new V3());
      bindDir[`thigh${K}`] = bp(`${S}Leg`).sub(bp(`${S}UpLeg`)).normalize();
      bindDir[`shin${K}`] = bp(`${S}Foot`).sub(bp(`${S}Leg`)).normalize();
      bindDir[`foot${K}`] = bp(`${S}ToeBase`).sub(bp(`${S}Foot`)).normalize();
      bindDir[`upper${K}`] = bp(`${S}ForeArm`).sub(bp(`${S}Arm`)).normalize();
      bindDir[`fore${K}`] = bp(`${S}Hand`).sub(bp(`${S}ForeArm`)).normalize();
      bindHinge[`thigh${K}`] = new V3(1, 0, 0);
      bindHinge[`shin${K}`] = new V3(1, 0, 0);
      bindHinge[`foot${K}`] = new V3(1, 0, 0);
      bindHinge[`upper${K}`] = new V3(0, 0, 1);
      bindHinge[`fore${K}`] = new V3(0, 0, 1);
    }
    driven[Object.keys(bones).find((n) => n.startsWith('Hips'))] = {kind: 'q', key: 'hips'};
    driven[Object.keys(bones).find((n) => n.startsWith('Spine1'))] = {kind: 'q', key: 'spine'};
    for (const name of Object.keys(driven)) bindQuat[name] = bones[name].getWorldQuaternion(new THREE.Quaternion());
    SHELLSlive = [...hullMats];
    for (const m of placeholder) m.visible = false;
    for (let i = shells.length - 1; i >= 0; i--) if (placeholder.includes(shells[i])) shells.splice(i, 1);
    hullReady = true;
  };
  loadHull().catch((e) => console.error('hull load failed', e));

  // ------------------------------------------------------------ posing
  const qx = (a) => new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), a);
  const qy = (a) => new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), a);
  const qz = (a) => new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), a);
  const ELBOW_REST = (12 * Math.PI) / 180;
  const hangOf = (s) => new V3(0.02, -1, s * 0.18).normalize();
  const HINGE = new V3(1, 0, 0); // every driven hinge starts on the sim x axis
  /** A world rotation carrying bind direction b1 (hinge b2) onto target direction t1 (hinge t2). */
  const perp = (u) => {
    const a = Math.abs(u.x) < 0.9 ? new V3(1, 0, 0) : new V3(0, 1, 0);
    return new V3().crossVectors(u, a).normalize();
  };
  const basisQ = (b1, b2, t1, t2) => {
    let b3 = new V3().crossVectors(b1, b2);
    if (b3.lengthSq() < 1e-8) b3 = perp(b1);
    b3.normalize();
    const b2p = new V3().crossVectors(b3, b1).normalize();
    let t3 = new V3().crossVectors(t1, t2);
    if (t3.lengthSq() < 1e-8) t3 = perp(t1);
    t3.normalize();
    const t2p = new V3().crossVectors(t3, t1).normalize();
    const Mb = new THREE.Matrix4().makeBasis(b1, b2p, b3);
    const Mt = new THREE.Matrix4().makeBasis(t1, t2p, t3);
    return new THREE.Quaternion().setFromRotationMatrix(Mt.multiply(Mb.invert()));
  };
  /** Points the hull's bones at kin.js's solved pose. Walks the tree so parents' current pose is known. */
  const driveBones = (s) => {
    if (!hullReady) return;
    const legOf = {L: s.legs[0], R: s.legs[1]};
    const walk = (bone, parentCur) => {
      const d = driven[bone.name];
      let cur;
      if (d) {
        let Q;
        if (d.kind === 'q') {
          const bind = bindQuat[bone.name];
          if (d.key === 'hips') {
            Q = qx(s.pel.roll).multiply(qz(-(s.pel.pitch ?? 0))).multiply(bind);
            // the pelvis bone rides kin's pelvis: its bind sits 1.3 m above the hip joints
            bone.position.set(0, (s.pel.y + 1.3) / hullScale, (-0.12 + s.pel.z) / hullScale);
          } else Q = qy(s.up.yaw).multiply(qz(-s.up.lean)).multiply(qx(s.up.roll ?? 0)).multiply(bind);
        } else {
          const L = legOf[d.key.slice(-1)];
          const seg = d.key.slice(0, -1);
          let t1, t2;
          if (seg === 'thigh') {
            t1 = new V3(Math.sin(L.th), -Math.cos(L.th), 0).applyQuaternion(qx(L.roll));
            t2 = HINGE.clone().applyQuaternion(qx(L.roll));
          } else if (seg === 'shin') {
            t1 = new V3(Math.sin(L.ts), -Math.cos(L.ts), 0).applyQuaternion(qx(L.roll));
            t2 = HINGE.clone().applyQuaternion(qx(L.roll));
          } else if (seg === 'foot') {
            t1 = new V3(L.toe2[0] - L.A[0], L.toe2[1] - L.A[1], 0).normalize().applyQuaternion(qx(L.roll));
            t2 = HINGE.clone().applyQuaternion(qx(L.roll));
          } else if (seg === 'upper') {
            const sw = L.side < 0 ? s.up.armL : s.up.armR;
            t1 = hangOf(L.side).applyQuaternion(qz(sw));
            t2 = new V3(0, 0, 1);
          } else {
            const sw = L.side < 0 ? s.up.armL : s.up.armR;
            const el = (L.side < 0 ? s.up.elbowL : s.up.elbowR) - ELBOW_REST;
            t1 = hangOf(L.side).applyQuaternion(qz(sw + el));
            t2 = new V3(0, 0, 1);
          }
          Q = basisQ(bindDir[d.key], bindHinge[d.key], t1, t2).multiply(bindQuat[bone.name]);
        }
        bone.quaternion.copy(parentCur.clone().invert().multiply(Q));
        cur = Q;
      } else {
        cur = parentCur.clone().multiply(bone.quaternion);
      }
      for (const c of bone.children) if (c.isBone) walk(c, cur);
    };
    walk(rootBone, rootParentQuat);
  };
  // ?debug=1: draw kin's solved stick figure over the hull so a mismatching joint is visible at once
  const dbg = new URLSearchParams(location.search).has('debug');
  const dbgGroup = new THREE.Group();
  dbgGroup.visible = dbg;
  if (dbg) root.add(dbgGroup); // 只在调试时进场景,避免无关材质参与着色器编译
  const dbgPos = new Float32Array(2 * 2 * 4 * 3);
  const dbgGeo = new THREE.BufferGeometry();
  dbgGeo.setAttribute('position', new THREE.BufferAttribute(dbgPos, 3).setUsage(THREE.DynamicDrawUsage));
  const dbgLine = new THREE.LineSegments(dbgGeo, new THREE.LineBasicMaterial({color: '#00ff88'}));
  dbgLine.frustumCulled = false;
  dbgGroup.add(dbgLine);
  const dbgDotPos = new Float32Array(2 * 4 * 3);
  const dbgDotGeo = new THREE.BufferGeometry();
  dbgDotGeo.setAttribute('position', new THREE.BufferAttribute(dbgDotPos, 3).setUsage(THREE.DynamicDrawUsage));
  const dbgDots = new THREE.Points(dbgDotGeo, new THREE.PointsMaterial({color: '#00ff88', size: 0.35}));
  dbgDots.frustumCulled = false;
  dbgGroup.add(dbgDots);
  const dbgFig = (st) => {
    let li = 0, di = 0;
    for (const L of st.legs) {
      const rqL = qx(L.roll);
      // L.K/A/toe2 是腿平面二维坐标 [x, y]:绕 x 轴滚转后加到髋的世界位置上
      const w = (p2) => {
        const v = new V3(p2[0], p2[1], 0).applyQuaternion(rqL);
        return v.add(new V3(L.hip[0], L.hip[1], L.hip[2]));
      };
      const hip = new V3(L.hip[0], L.hip[1], L.hip[2]);
      const kw = w(L.K), aw = w(L.A), tw = w(L.toe2);
      const seg = (a, b) => { dbgPos[li++] = a.x; dbgPos[li++] = a.y; dbgPos[li++] = a.z; dbgPos[li++] = b.x; dbgPos[li++] = b.y; dbgPos[li++] = b.z; };
      seg(hip, kw); seg(kw, aw); seg(aw, tw);
      for (const p of [hip, kw, aw, tw]) { dbgDotPos[di++] = p.x; dbgDotPos[di++] = p.y; dbgDotPos[di++] = p.z; }
    }
    dbgGeo.attributes.position.needsUpdate = true;
    dbgDotGeo.attributes.position.needsUpdate = true;
  };

  let xrayNow = 0;
  const xrayTint = new THREE.Color(P.edge).multiplyScalar(0.14);
  const TAU_BAND = 600e3;
  let fanA = 0;
  let lastT = 0;
  /** ops: xray 0..1, load 0..1 (generator output) */
  const update = (s, t, ops = {}) => {
    pelvis.position.set(0, s.pel.y, s.pel.z);
    pelvis.rotation.x = s.pel.roll;
    pelvis.rotation.z = -(s.pel.pitch ?? 0);
    torso.rotation.y = s.up.yaw;
    torso.rotation.z = -s.up.lean;
    torso.rotation.x = s.up.roll ?? 0;
    arms.forEach((a) => {
      a.sh.rotation.set(a.abduct0, 0, a.swing0 + (a.s < 0 ? s.up.armL : s.up.armR));
      a.fa.rotation.x = a.faX0;
      a.fa.rotation.z = a.elbow0 + (a.s < 0 ? s.up.elbowL : s.up.elbowR) - ELBOW_REST;
    });
    s.legs.forEach((L, i) => {
      const g = legs[i];
      g.rootL.position.set(...L.hip);
      g.rootL.rotation.x = L.roll;
      g.thigh.rotation.z = L.th + Math.PI / 2;
      g.knee.rotation.z = L.ts - L.th;
      g.ankle.rotation.z = L.ankleRel;
      g.foot.rotation.x = -L.roll;
    });
    const dbg = new URLSearchParams(location.search).has('debug') || new URLSearchParams(location.search).has('raw');
    if (!new URLSearchParams(location.search).has('raw')) driveBones(s);
    if (dbg) dbgFig(s);
    // the joint motors' load bands
    for (const a of s.acts) {
      const g = legs[a.side < 0 ? 0 : 1].acts[a.key];
      g.bandMat.emissiveIntensity = 0.15 + 5 * Math.min(1, Math.abs(a.tau) / TAU_BAND) ** 0.7;
    }
    // the core hatch glows with the generator's load
    const load = ops.load ?? 0.4;
    mat.core.emissiveIntensity = 2.0 + 3.6 * load;
    const dt = Math.max(0, Math.min(0.1, t - lastT));
    lastT = t;
    fanA += dt * (2 + 9 * load);
    xrayNow = ops.xray ?? 0;
    for (const m of SHELLSlive) {
      m.opacity = 1 - 0.93 * xrayNow;
      m.depthWrite = xrayNow < 0.3;
    }
    for (const m of [mat.frame, mat.joint]) m.emissive.copy(xrayTint).multiplyScalar(xrayNow);
  };

  // world positions the console's callouts point at
  const w = (obj, x = 0, y = 0, z = 0) => obj.localToWorld(new V3(x, y, z));
  const anchors = () => {
    const L = legs[HERO];
    return {
      hipAct: L.rootL.localToWorld(new V3(0, 0, L.s * 0.3)),
      kneeAct: w(L.knee, 0, 0, L.s * 0.35),
      knee: w(L.knee, 0, 0, L.s * 0.8),
      ankle: w(L.ankle, 0, 0, L.s * 0.6),
      foot: w(L.foot, M.toe * 0.5, -0.55, 0),
      core: w(chest, 0.3, 0.1, 0.35),
      visor: w(head, 0.1, -0.05, 0.3),
      elbows: arms.map((a) => w(a.fa, 0, 0.12, a.s * 0.7)),
      fists: arms.map((a) => w(a.fa, 0, -FORE - 0.9, 0)),
      lamps: [],
      saber: w(pack, 0.2, 0.6, 0),
    };
  };
  return {group: root, update, shells, edges, anchors, legs, mat, get xray() {
    return xrayNow;
  }};
}
