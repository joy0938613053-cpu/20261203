const _PI = Math.PI, _TWO_PI = Math.PI * 2;
const _constrain = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const _rand = (a, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const _nowMs = () => performance.now();

let scene, camera, renderer, dirLight, hemiLight, ready = false;
let viewSize = 76, yawDeg = 0, pitchDeg = 0, dragging = false, px = 0, py = 0;
let fpv = false, fpvYaw = 0, fpvPitch = -0.08, lightState = "g";
const baseSph = new THREE.Spherical().setFromVector3(new THREE.Vector3(0.76, 0.88, 0.76).normalize());
const lookAtPt = new THREE.Vector3(0, 2.5, 0);

const PLAT_SIZE = 188, HALF_PLAT = 79, PLAT_H = 2.6, TOP_Y = 2.6, DAY_SEC = 480;
const gridCoords = [-67.6, -58.4, -27.6, -18.4, 18.4, 27.6, 58.4, 67.6];
let timeOffset = 135, lastMs = 0, toastTimer = null;

const geoPool = new Map(), matPool = new Map();
const lampBulbs = [], pointLights = [], nightWindows = [];
const walkers = [], vehicles = [], trafficLights = [];
const roadNodes = [], swings = [], colliders = [], drops = [], interactables = [];
let ferrisWheel = null, ferrisCabins = [], carouselGrp = null, pirateShip = null, dropCar = null, coasterCar = null, hotBalloon = null, balloons = [];
let waterRing = null, player = null, activeAct = null, nearAct = null;
let fpvDist = 3.2, mouseX = innerWidth / 2;
const showMe = () => !fpv || fpvDist > 0.6;
let faintTimer = 0, invulnTimer = 0, slideT = 0;

const spawnPos = new THREE.Vector3(-2.1, TOP_Y, 7.6);
const keys = { w: false, a: false, s: false, d: false, space: false, shift: false };
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();

const getGeo = (k, fn) => geoPool.has(k) ? geoPool.get(k) : geoPool.set(k, fn()).get(k);
const getMat = (hex, r = 0.78, m = 0.05) => {
  const k = `m_${hex}_${r}_${m}`;
  if (!matPool.has(k)) matPool.set(k, new THREE.MeshStandardMaterial({ color: hex, roughness: r, metalness: m, flatShading: true }));
  return matPool.get(k);
};
const getGlowMat = (hex, emHex, inten = 0.7, op = 1, nightTrack = false) => {
  const k = `g_${hex}_${emHex}_${inten}_${op}_${nightTrack}`;
  if (!matPool.has(k)) {
    const mat = new THREE.MeshStandardMaterial({
      color: hex, emissive: emHex, emissiveIntensity: inten, roughness: 0.25,
      transparent: op < 1, opacity: op, flatShading: true
    });
    matPool.set(k, mat);
    if (nightTrack) nightWindows.push({ mat, day: inten * 0.35, night: Math.max(inten, 1.15) });
  }
  return matPool.get(k);
};
const addMesh = (p, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = true, recv = true) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = cast; m.receiveShadow = recv;
  p.add(m); return m;
};

const lampPoolMat = (() => {
  const cv = document.createElement("canvas"); cv.width = cv.height = 64;
  const c = cv.getContext("2d"), gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,214,120,1)"); gr.addColorStop(0.45, "rgba(255,190,90,0.45)"); gr.addColorStop(1, "rgba(255,170,60,0)");
  c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
})();
const addCollider = (cx, cz, hw, hd) => colliders.push({ minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd });
const hitCollider = (x, z, r = 0.36) => {
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return true;
  }
  return false;
};
const hitOtherVehicle = (x, z, r, skipV) => {
  for (let i = 0; i < vehicles.length; i++) {
    const o = vehicles[i];
    if (o === skipV) continue;
    const vr = (o.kind === "car" || o.kind === "tesla") ? 1.05 : 0.55;
    if (Math.hypot(x - o.mesh.position.x, z - o.mesh.position.z) < r + vr) return true;
  }
  return false;
};
const RD = [-63, -23, 23, 63];
const onZebra = (x, z, m = 0) => RD.some(a => RD.some(b => (Math.abs(z) < 66 && Math.abs(x - a) < 3.5 + m && Math.abs(Math.abs(z - b) - 5) < 1.5 + m) || (Math.abs(x) < 66 && Math.abs(z - b) < 3.5 + m && Math.abs(Math.abs(x - a) - 5) < 1.5 + m)));
const inPark = (x, z, mg = 0) => Math.abs(x + 13) < 5.1 + mg && Math.abs(z + 13) < 5.1 + mg;
const onPlatform = (x, z, mg = 0.4) => Math.abs(x) <= HALF_PLAT - mg && Math.abs(z) <= HALF_PLAT - mg;

function toast(msg, bg = "rgba(214,40,40,0.94)", ms = 2200) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg; el.style.background = bg; el.style.display = "block";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.style.display = "none", ms);
}

function setup() {
  const cnv = createCanvas(window.innerWidth, window.innerHeight);
  cnv.elt.style.display = "none";
  initWorld();
}
window.addEventListener("load", () => { if (!ready) initWorld(); });

function initWorld() {
  if (ready || typeof THREE === "undefined") return;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xbfdcf2);
  scene.fog = new THREE.Fog(0xbfdcf2, 220, 460);

  camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.2, 700);
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.id = "three-canvas";
  renderer.domElement.tabIndex = 0;
  document.body.appendChild(renderer.domElement);
  renderer.domElement.focus();

  hemiLight = new THREE.HemisphereLight(0xffffff, 0x98cf7c, 0.92);
  hemiLight.position.set(0, 90, 0);
  scene.add(hemiLight);

  dirLight = new THREE.DirectionalLight(0xfff9eb, 1.35);
  dirLight.position.set(60, 90, 55);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 10; dirLight.shadow.camera.far = 250;
  dirLight.shadow.camera.left = -96; dirLight.shadow.camera.right = 96;
  dirLight.shadow.camera.top = 96; dirLight.shadow.camera.bottom = -96;
  dirLight.shadow.bias = -0.0006;
  scene.add(dirLight);

  buildPlatformAndRoads();
  buildInnerZones();
  buildCentralFountain();
  populateExpandedCity();
  buildOuterRing();
  mergeStatic();
  spawnClerks();
  buildRoadGraph();
  spawnNPCsAndDrivers();
  spawnElf();
  bindEvents();
  updateCamera();
  lastMs = _nowMs();
  ready = true;
  if (typeof createCanvas !== "function") requestAnimationFrame(loopTick);
}
function loopTick() { draw(); requestAnimationFrame(loopTick); }

function draw() {
  if (!ready) return;
  const now = _nowMs(), dt = Math.min((now - lastMs) / 1000, 0.05);
  lastMs = now;
  const sec = now * 0.001;
  if (window.menuMode) menuTick(dt, sec);
  updateDayNight(sec);
  updateTraffic(sec);
  updateSwings(sec);
  updateRidesAndBalloons(dt, sec);
  updateFountain(sec);
  updateVehicles(dt);
  updateWalkers(dt);
  updatePlayer(dt, sec);
  if (window.Police) Police.update(dt);
  if (fpv) updateFPV();
  else if ((activeAct && activeAct.v) || (window.Police && Police.locked)) { lookAtPt.copy(player.rig.position); updateCamera(); }
  else if (lookAtPt.x || lookAtPt.z) { lookAtPt.set(0, 2.5, 0); updateCamera(); }
  renderer.render(scene, camera);
}

const slab = (w, d, c, x, z, y = 0.02, h = 0.02) => addMesh(scene, getGeo(`s${w}_${d}_${h}`, () => new THREE.BoxGeometry(w, h, d)), getMat(c, 0.9, 0), x, TOP_Y + y - h / 2, z, 0, 0, 0, false, true);
function buildPlatformAndRoads() {
  cornerFloors();
  addMesh(scene, new THREE.BoxGeometry(900, 1.2, 900), getMat(0x86ad5c, 1, 0), 0, TOP_Y - 0.65, 0, 0, 0, 0, false, true);
  addMesh(scene, new THREE.BoxGeometry(PLAT_SIZE, PLAT_H, PLAT_SIZE), getMat(0x8a6a48, 1, 0), 0, PLAT_H / 2 - 0.02, 0, 0, 0, 0, false, true);
  slab(188, 188, 0x7fae52, 0, 0, 0);
  const pave = [0xd8c7a6, 0xcdb592, 0xe3d6bb];
  for (let x = -16; x <= 16; x += 4) for (let z = -16; z <= 16; z += 4) slab(3.94, 3.94, pave[Math.abs(x * 3 + z) / 4 % 3 | 0], x, z, 0.012);
  const green = [0x6f9e45, 0x93bd5c, 0xa7b95a, 0x5f9150, 0xb59a6a], petal = [0xffffff, 0xffd23f, 0xf26ca7, 0xa98bf5];
  const disc = new THREE.CircleGeometry(1, 9), bud = new THREE.OctahedronGeometry(0.13);
  for (let i = 0; i < 1100; i++) {
    const x = _rand(-92, 92), z = _rand(-92, 92);
    if (Math.max(Math.abs(x), Math.abs(z)) < 29 || (Math.min(Math.abs(x), Math.abs(z)) > 29 && Math.max(Math.abs(x), Math.abs(z)) < 59) || RD.some(r => Math.abs(x - r) < 7 || Math.abs(z - r) < 7)) continue;
    const p = addMesh(scene, disc, getMat(green[i % 5], 1, 0), x, TOP_Y + 0.004 + (i % 7) * 0.0005, z, -_PI / 2, 0, 0, false, true);
    p.scale.setScalar(_rand(0.6, 2));
    if (i % 2) addMesh(scene, bud, getMat(petal[i % 4]), x, TOP_Y + 0.12, z, 0, 0, 0, false, false);
  }
  for (const r of RD) {
    for (const s of [-4.1, 4.1]) { slab(1.2, 133, 0xbdb8ae, r + s, 0, 0.03); slab(133, 1.2, 0xbdb8ae, 0, r + s, 0.031); }
    slab(7, 133, 0x4a4f55, r, 0, 0.04); slab(133, 7, 0x4a4f55, 0, r, 0.041);
  }
  for (const r of RD) for (let t = -62; t <= 62; t += 2) {
    if (RD.some(c => Math.abs(t - c) < 7)) continue;
    for (const s of [-0.12, 0.12]) { slab(0.1, 2, 0xf2c230, r + s, t, 0.05); slab(2, 0.1, 0xf2c230, t, r + s, 0.05); }
    for (const s of [-3.2, 3.2]) { slab(0.12, 2, 0xeeeeee, r + s, t, 0.05); slab(2, 0.12, 0xeeeeee, t, r + s, 0.05); }
  }
  for (const a of RD) for (const b of RD) for (const s of [-5, 5]) for (let k = -3; k <= 3; k++) {
    if (Math.abs(b + s) < 66) slab(0.5, 3, 0xf5f5f5, a + k, b + s, 0.055); if (Math.abs(a + s) < 66) slab(3, 0.5, 0xf5f5f5, a + s, b + k, 0.055);
  }
}

function buildInnerZones() {
  const park = new THREE.Group(); park.position.set(-13, TOP_Y, -13);
  addMesh(park, getGeo("pkLawn", () => new THREE.BoxGeometry(9.6, 0.03, 9.6)), getMat(0x7bc96f, 0.85, 0), 0, 0.015, 0, 0, 0, 0, false, true);
  const fMat = getMat(0xfefae0, 0.8, 0.05), fPostG = getGeo("fP", () => new THREE.BoxGeometry(0.18, 0.85, 0.18));
  addMesh(park, getGeo("fBX2", () => new THREE.BoxGeometry(9.1, 0.12, 0.1)), fMat, 0.25, 0.65, -4.3, 0, 0, 0, false, false);
  addMesh(park, getGeo("fBZ2", () => new THREE.BoxGeometry(0.1, 0.12, 9.1)), fMat, -4.3, 0.65, 0.25, 0, 0, 0, false, false);
  addMesh(park, getGeo("fBXs", () => new THREE.BoxGeometry(3.4, 0.12, 0.1)), fMat, -3.1, 0.65, 4.8, 0, 0, 0, false, false);
  addMesh(park, getGeo("fBXs", () => new THREE.BoxGeometry(3.4, 0.12, 0.1)), fMat, 3.1, 0.65, 4.8, 0, 0, 0, false, false);
  addMesh(park, getGeo("fBZs", () => new THREE.BoxGeometry(0.1, 0.12, 3.4)), fMat, 4.8, 0.65, -3.1, 0, 0, 0, false, false);
  addMesh(park, getGeo("fBZs", () => new THREE.BoxGeometry(0.1, 0.12, 3.4)), fMat, 4.8, 0.65, 3.1, 0, 0, 0, false, false);
  for (let i = -4.8; i <= 4.8; i += 1.6) {
    addMesh(park, fPostG, fMat, Math.max(i, -4.3), 0.42, -4.3, 0, 0, 0, false, false);
    addMesh(park, fPostG, fMat, -4.3, 0.42, Math.max(i, -4.3), 0, 0, 0, false, false);
    if (Math.abs(i) > 1.2) {
      addMesh(park, fPostG, fMat, i, 0.42, 4.8, 0, 0, 0, false, false);
      addMesh(park, fPostG, fMat, 4.8, 0.42, i, 0, 0, 0, false, false);
    }
  }
  addCollider(-12.75, -17.3, 4.55, 0.2); addCollider(-17.3, -12.75, 0.2, 4.55);
  addCollider(-16.1, -8.2, 1.7, 0.2); addCollider(-9.9, -8.2, 1.7, 0.2);
  addCollider(-8.2, -16.1, 0.2, 1.7); addCollider(-8.2, -9.9, 0.2, 1.7);

  const wood = getMat(0x9c6644, 0.8, 0.05);
  addMesh(park, getGeo("pavBase", () => new THREE.BoxGeometry(2.6, 0.18, 2.6)), getMat(0xe2e8f0, 0.85, 0), -2.3, 0.09, -2.3, 0, 0, 0, false, true);
  for (const px of [-3.3, -1.3]) for (const pz of [-3.3, -1.3]) addMesh(park, getGeo("pavCol", () => new THREE.CylinderGeometry(0.1, 0.12, 2.1, 6)), wood, px, 1.2, pz, 0, 0, 0, false, false);
  addMesh(park, getGeo("pavRoof", () => new THREE.ConeGeometry(2.1, 1.25, 4)), getMat(0xe76f51, 0.72, 0.08), -2.3, 2.85, -2.3, 0, _PI * 0.25, 0);
  addCollider(-15.3, -15.3, 1.35, 1.35);

  const slColG = getGeo("slLeg", () => new THREE.CylinderGeometry(0.08, 0.09, 1.45, 6));
  for (const lx of [1.7, 2.7]) for (const lz of [-3.3, -2.3]) addMesh(park, slColG, getMat(0x1d63b8, 0.6, 0.2), lx, 0.725, lz, 0, 0, 0, false, false);
  addMesh(park, getGeo("slLad", () => new THREE.BoxGeometry(0.85, 0.1, 1.6)), getMat(0x219ebc, 0.65, 0.15), 2.2, 0.72, -3.55, -0.78, 0, 0, false, false);
  addMesh(park, getGeo("slTop", () => new THREE.BoxGeometry(1.2, 0.16, 1.2)), getMat(0x219ebc, 0.65, 0.15), 2.2, 1.45, -2.8, 0, 0, 0, false, false);
  addMesh(park, getGeo("slChute", () => new THREE.BoxGeometry(0.95, 0.12, 2.5)), getMat(0xffb703, 0.45, 0.2), 2.2, 0.72, -1.25, 0.56, 0, 0, false, false);
  addCollider(-10.8, -15.4, 0.7, 1.5);
  interactables.push({
    type: "slide", label: "溜滑梯",
    pos: () => new THREE.Vector3(-10.8, TOP_Y, -13.6),
    exit: () => new THREE.Vector3(-10.8, TOP_Y, -12.3)
  });

  const swGrp = new THREE.Group(); swGrp.position.set(-2.0, 0, 2.0);
  const teal = getMat(0x2a9d8f, 0.65, 0.2), rope = getMat(0x495057, 0.7, 0.3);
  addMesh(swGrp, getGeo("swBar", () => new THREE.CylinderGeometry(0.08, 0.08, 3.0, 6)), teal, 0, 2.3, 0, 0, 0, _PI * 0.5, false, false);
  for (const sx of [-1.35, 1.35]) {
    addMesh(swGrp, getGeo("swLeg", () => new THREE.CylinderGeometry(0.07, 0.08, 2.4, 6)), teal, sx, 1.15, -0.5, 0.24, 0, 0, false, false);
    addMesh(swGrp, getGeo("swLeg", () => new THREE.CylinderGeometry(0.07, 0.08, 2.4, 6)), teal, sx, 1.15, 0.5, -0.24, 0, 0, false, false);
    addCollider(-15.0 + sx, -11.0, 0.2, 0.5);
  }
  [-0.6, 0.6].forEach((sx, i) => {
    const piv = new THREE.Group(); piv.position.set(sx, 2.3, 0);
    addMesh(piv, getGeo("swRope", () => new THREE.CylinderGeometry(0.02, 0.02, 1.55, 5)), rope, -0.34, -0.78, 0, 0, 0, 0, false, false);
    addMesh(piv, getGeo("swRope", () => new THREE.CylinderGeometry(0.02, 0.02, 1.55, 5)), rope, 0.34, -0.78, 0, 0, 0, 0, false, false);
    addMesh(piv, getGeo("swSeat", () => new THREE.BoxGeometry(0.74, 0.1, 0.42)), getMat(0xf4a261, 0.7, 0.1), 0, -1.55, 0, 0, 0, 0, false, false);
    swGrp.add(piv);
    const entry = { piv, off: i * 1.4, occ: false };
    swings.push(entry);
    interactables.push({
      type: "swing", label: `盪鞦韆（${i === 0 ? "左座" : "右座"}）`, entry,
      pos: () => piv.localToWorld(new THREE.Vector3(0, -1.5, 0)),
      exit: () => { const p = piv.localToWorld(new THREE.Vector3(0, -1.5, 1.3)); p.y = TOP_Y; return p; }
    });
  });
  park.add(swGrp); scene.add(park);

  const mkt = new THREE.Group(); mkt.position.set(13, TOP_Y, -13);
  const redP = getMat(0xd62828, 0.65, 0.15);
  addMesh(mkt, getGeo("mkCol", () => new THREE.CylinderGeometry(0.14, 0.16, 2.7, 6)), redP, -1.6, 1.35, 3.2, 0, 0, 0, false, false);
  addMesh(mkt, getGeo("mkCol", () => new THREE.CylinderGeometry(0.14, 0.16, 2.7, 6)), redP, 1.6, 1.35, 3.2, 0, 0, 0, false, false);
  addMesh(mkt, getGeo("mkTop", () => new THREE.BoxGeometry(3.8, 0.48, 0.32)), redP, 0, 2.75, 3.2);
  addMesh(mkt, getGeo("mkSign", () => new THREE.BoxGeometry(2.3, 0.35, 0.38)), getGlowMat(0xfcbf49, 0xff9f1c, 0.5, 1, true), 0, 2.75, 3.2, 0, 0, 0, false, true);
  addCollider(11.4, -9.8, 0.25, 0.25); addCollider(14.6, -9.8, 0.25, 0.25);
  createVendorStall(mkt, -2.4, 0, -2.2, 0, 0xe63946, 0xf1faee);
  createVendorStall(mkt, 2.4, 0, -2.2, 0, 0xffb703, 0x219ebc);
  createVendorStall(mkt, -2.4, 0, 0.8, _PI * 0.5, 0xf77f00, 0xfcbf49);
  addCollider(10.6, -15.2, 1.2, 0.65); addCollider(15.4, -15.2, 1.2, 0.65); addCollider(10.6, -12.2, 0.65, 1.2);
  scene.add(mkt);

  const mall = new THREE.Group(); mall.position.set(-13, TOP_Y, 13);
  const stone = getMat(0xe9eef2, 0.7, 0.1), blue = getMat(0x1d63b8, 0.5, 0.25), steel = getMat(0x2b3a4a, 0.45, 0.45);
  const glass = getGlowMat(0x90e0ef, 0x0096c7, 0.45, 0.92, true);
  addMesh(mall, getGeo("mlBase", () => new THREE.BoxGeometry(6.2, 2.3, 5.8)), stone, 0, 1.15, 0);
  addMesh(mall, getGeo("mlWing", () => new THREE.BoxGeometry(1.3, 5.2, 4.0)), blue, -2.8, 2.6, -0.2);
  addMesh(mall, getGeo("mlWing", () => new THREE.BoxGeometry(1.3, 5.2, 4.0)), blue, 2.8, 2.6, -0.2);
  addMesh(mall, getGeo("mlTow", () => new THREE.BoxGeometry(4.6, 7.0, 4.4)), stone, 0, 5.8, -0.2);
  for (const wy of [3.5, 5.2, 6.9, 8.5]) {
    addMesh(mall, getGeo("mlWin", () => new THREE.BoxGeometry(4.72, 0.95, 4.52)), glass, 0, wy, -0.2, 0, 0, 0, false, true);
    addMesh(mall, getGeo("mlRim", () => new THREE.BoxGeometry(4.85, 0.15, 4.65)), steel, 0, wy + 0.55, -0.2, 0, 0, 0, false, false);
  }
  addMesh(mall, getGeo("mlSign", () => new THREE.BoxGeometry(2.6, 0.5, 0.4)), getGlowMat(0xfff3b0, 0xffb703, 0.9, 1, true), 0, 9.8, 1.8, 0, 0, 0, false, true);
  addCollider(-13, 13, 3.4, 2.9);
  scene.add(mall);

  const arc = window.arcade = new THREE.Group(); arc.position.set(13, TOP_Y, 13);
  const aGlass = getGlowMat(0xcaf0f8, 0x90e0ef, 0.15, 0.22, true);
  [0xff70a6, 0x70d6ff].forEach((c, i) => {
    const px = -3.6 + i * 1.5;
    addMesh(arc, getGeo("pbBody", () => new THREE.BoxGeometry(1.3, 2.3, 1.3)), getMat(c, 0.6, 0.12), px, 1.15, -1.8);
    addMesh(arc, getGeo("pbScr", () => new THREE.BoxGeometry(0.55, 0.45, 0.1)), getGlowMat(0xffffff, 0xff70a6, 0.85, 1, true), px - 0.25, 1.4, -1.1, 0, 0, 0, false, false);
    addCollider(13 + px, 11.2, 0.68, 0.68);
    interactables.push({ type: "play", label: "拍貼機", msg: () => (Booth.open(), "📸 拍貼機"), pos: () => new THREE.Vector3(13 + px, TOP_Y, 12.7), exit: () => new THREE.Vector3(13 + px, TOP_Y, 12.7) });
  });
  [0xffbe0b, 0x8338ec, 0xff595e].forEach((c, i) => {
    const cx = 1.2 + i * 1.2;
    addMesh(arc, getGeo("cwBase", () => new THREE.BoxGeometry(1.05, 0.95, 1.0)), getMat(c, 0.58, 0.15), cx, 0.475, -1.6);
    addMesh(arc, getGeo("cwTop", () => new THREE.BoxGeometry(1.0, 1.05, 0.95)), aGlass, cx, 1.48, -1.6, 0, 0, 0, false, true);
    addCollider(13 + cx, 11.4, 0.55, 0.52);
    for (let n = 0; n < 9; n++) {
      const x = cx - 0.3 + (n % 3) * 0.3, z = -1.85 + Math.floor(n / 3) * 0.25, m = getMat([0xff5d8f, 0x4ea8de, 0xffd166, 0x80c65a, 0xb185db][(n + i) % 5]);
      addMesh(arc, getGeo("dollB", () => new THREE.SphereGeometry(0.13, 8, 6)), m, x, 1.07, z);
      addMesh(arc, getGeo("dollH", () => new THREE.SphereGeometry(0.1, 8, 6)), m, x, 1.25, z);
      for (const e of [-0.065, 0.065]) addMesh(arc, getGeo("dollE", () => new THREE.SphereGeometry(0.04, 6, 4)), m, x + e, 1.34, z);
    }
    addMesh(arc, getGeo("rod", () => new THREE.CylinderGeometry(0.02, 0.02, 0.35, 6)), getMat(0x333333), cx, 1.82, -1.6);
    addMesh(arc, getGeo("claw", () => new THREE.ConeGeometry(0.13, 0.15, 4, 1, true)), getMat(0x333333), cx, 1.6, -1.6);
    addMesh(arc, getGeo("cwCap", () => new THREE.BoxGeometry(1.08, 0.18, 1.03)), getMat(c), cx, 2.09, -1.6);
    interactables.push({ type: "play", label: "夾娃娃機", msg: () => (Claw.open(), "🧸 夾娃娃機"), pos: () => new THREE.Vector3(13 + cx, TOP_Y, 12.7), exit: () => new THREE.Vector3(13 + cx, TOP_Y, 12.7) });
  });
  clerk(arc, 0, 0.2, 0xff70a6);
  scene.add(arc);
}

function buildCentralFountain() {
  const f = new THREE.Group(); f.position.set(0, TOP_Y, -1.6);
  const stone = getMat(0xf6b8cf, 0.7, 0.08), mint = getMat(0xb7efd4, 0.7, 0.08), gold = getMat(0xf2c94c, 0.35, 0.6);
  const water = getGlowMat(0x67e8e0, 0x2bc4c0, 0.4, 0.85, true), jet = getGlowMat(0xd8fff6, 0x9ff5e6, 0.6, 0.55, true);
  const basin = new THREE.LatheGeometry([[0, 0], [2.9, 0], [2.75, 0.54], [2.42, 0.54], [2.42, 0.14], [0, 0.14]].map(([x, y]) => new THREE.Vector2(x, y)), 8);
  addMesh(f, basin, new THREE.MeshStandardMaterial({ color: 0xf6b8cf, roughness: 0.7, flatShading: true, side: THREE.DoubleSide }), 0, 0, 0);
  addMesh(f, new THREE.CylinderGeometry(2.4, 2.4, 0.05, 8), water, 0, 0.38, 0, 0, 0, 0, false, true);
  waterRing = addMesh(f, getGeo("fnRing", () => new THREE.RingGeometry(0.7, 1.4, 16)), water, 0, 0.41, 0, -_PI * 0.5, 0, 0, false, false);
  addMesh(f, new THREE.CylinderGeometry(0.52, 0.68, 1.2, 8), mint, 0, 0.62, 0);
  addMesh(f, new THREE.CylinderGeometry(1.3, 0.8, 0.26, 8), stone, 0, 1.28, 0);
  addMesh(f, new THREE.CylinderGeometry(1.12, 1.12, 0.03, 8), water, 0, 1.4, 0);
  addMesh(f, new THREE.CylinderGeometry(0.3, 0.4, 0.9, 8), mint, 0, 1.8, 0);
  addMesh(f, new THREE.CylinderGeometry(0.72, 0.42, 0.2, 8), stone, 0, 2.3, 0);
  addMesh(f, new THREE.CylinderGeometry(0.58, 0.58, 0.03, 8), water, 0, 2.39, 0);
  addMesh(f, new THREE.SphereGeometry(0.16, 8, 6), gold, 0, 2.55, 0);
  for (let i = 0; i < 8; i++) {
    const a = i * _PI / 4, c = Math.cos(a), s = Math.sin(a);
    addMesh(f, new THREE.CylinderGeometry(0.03, 0.03, 1.0, 5), jet, c * 1.12, 0.9, s * 1.12, 0, 0, 0, false, false);
    addMesh(f, new THREE.CylinderGeometry(0.03, 0.03, 0.98, 5), jet, c * 0.6, 1.9, s * 0.6, 0, 0, 0, false, false);
  }
  const dGeo = getGeo("fnDrop", () => new THREE.OctahedronGeometry(0.12, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * _PI * 2;
    drops.push({ m: addMesh(f, dGeo, jet, Math.cos(a) * 0.6, 2.4, Math.sin(a) * 0.6, 0, 0, 0, false, false), a, ph: i });
  }
  const pt = new THREE.PointLight(0xff9fd0, 0, 15, 1.6);
  pt.position.set(0, 1.6, 0); pt.userData = { max: 1.4 };
  f.add(pt); pointLights.push(pt);
  scene.add(f); addCollider(0, -1.6, 2.7, 2.7);
}

function createTaipei101(x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const bodyMat = getMat(0x4ea89d, 0.55, 0.25), glassMat = getGlowMat(0x80ffdb, 0x48bfe3, 0.5, 0.9, true);
  const goldMat = getGlowMat(0xffd166, 0xffb703, 0.65, 1, true), steelMat = getMat(0x2b3a4a, 0.4, 0.5);
  addMesh(g, getGeo("t101Base", () => new THREE.BoxGeometry(5.2, 3.2, 5.2)), bodyMat, 0, 1.6, 0);
  addMesh(g, getGeo("t101BaseWin", () => new THREE.BoxGeometry(5.32, 2.2, 5.32)), glassMat, 0, 1.7, 0, 0, 0, 0, false, true);
  const tierGeo = getGeo("t101Tier", () => new THREE.CylinderGeometry(2.45, 2.0, 1.75, 4));
  const tierWinGeo = getGeo("t101TierWin", () => new THREE.CylinderGeometry(2.52, 2.08, 1.15, 4));
  for (let i = 0; i < 8; i++) {
    const ty = 4.05 + i * 1.75;
    addMesh(g, tierGeo, bodyMat, 0, ty, 0, 0, _PI * 0.25, 0);
    addMesh(g, tierWinGeo, glassMat, 0, ty + 0.1, 0, 0, _PI * 0.25, 0, false, true);
  }
  const coinGeo = getGeo("t101Coin", () => new THREE.CylinderGeometry(0.6, 0.6, 0.2, 12));
  for (const [cx, cz, ry] of [[0, 2.65, 0], [0, -2.65, 0], [2.65, 0, _PI * 0.5], [-2.65, 0, _PI * 0.5]]) addMesh(g, coinGeo, goldMat, cx, 3.2, cz, _PI * 0.5, ry, 0, false, false);
  addMesh(g, getGeo("t101Top1", () => new THREE.BoxGeometry(2.6, 1.6, 2.6)), steelMat, 0, 18.0, 0);
  addMesh(g, getGeo("t101Top2", () => new THREE.BoxGeometry(1.6, 1.8, 1.6)), goldMat, 0, 19.7, 0, 0, 0, 0, false, false);
  addMesh(g, getGeo("t101Spire", () => new THREE.CylinderGeometry(0.08, 0.35, 4.8, 6)), steelMat, 0, 23.0, 0, 0, 0, 0, false, false);
  scene.add(g); addCollider(x, z, 2.6, 2.6);
}

function createGasStation(x, y, z, rotY = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY;
  const white = getMat(0xf8f9fa, 0.72, 0.08), red = getMat(0xe63946, 0.65, 0.15);
  const dark = getMat(0x2b303a, 0.6, 0.3), glow = getGlowMat(0xfff3b0, 0xffbe0b, 0.75, 1, true);
  addMesh(g, getGeo("gsBooth", () => new THREE.BoxGeometry(3.0, 2.4, 2.0)), white, 0, 1.2, -1.7);
  addMesh(g, getGeo("gsBoothR", () => new THREE.BoxGeometry(3.2, 0.35, 2.2)), red, 0, 2.55, -1.7);
  addMesh(g, getGeo("gsRoofW", () => new THREE.BoxGeometry(5.6, 0.45, 4.0)), white, 0, 3.6, 0.6);
  addMesh(g, getGeo("gsRoofR", () => new THREE.BoxGeometry(5.75, 0.25, 4.15)), red, 0, 3.9, 0.6);
  for (const px of [-2.2, 2.2]) for (const pz of [-0.6, 1.8]) addMesh(g, getGeo("gsCol", () => new THREE.CylinderGeometry(0.15, 0.17, 3.4, 8)), white, px, 1.7, pz);
  for (const ix of [-1.2, 1.2]) {
    addMesh(g, getGeo("gsIsl", () => new THREE.BoxGeometry(1.0, 0.18, 2.0)), getMat(0xadb5bd, 0.8, 0.1), ix, 0.09, 0.6, 0, 0, 0, false, true);
    addMesh(g, getGeo("gsPump", () => new THREE.BoxGeometry(0.5, 1.35, 0.42)), ix < 0 ? red : getMat(0x1d63b8, 0.6, 0.2), ix, 0.85, 0.6);
    addMesh(g, getGeo("gsScr", () => new THREE.BoxGeometry(0.36, 0.28, 0.45)), glow, ix, 1.15, 0.6, 0, 0, 0, false, false);
  }
  addMesh(g, getGeo("gsSignP", () => new THREE.CylinderGeometry(0.1, 0.12, 3.8, 6)), dark, 4.4, 1.9, 2.0, 0, 0, 0, false, false);
  addMesh(g, getGeo("gsSignB", () => new THREE.BoxGeometry(1.0, 1.5, 0.22)), glow, 4.4, 3.2, 2.0, 0, 0, 0, false, false);
  scene.add(g); addCollider(x, z, 2.8, 2.2);
}

function createFerrisWheel(x, y, z, rotY = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY;
  const legMat = getMat(0x2b3a4a, 0.5, 0.4), rimMat = getGlowMat(0xff70a6, 0xff477e, 0.45, 1, true), spokeMat = getMat(0xf8f9fa, 0.5, 0.3);
  for (const lz of [-0.95, 0.95]) {
    addMesh(g, getGeo("fwLeg", () => new THREE.CylinderGeometry(0.14, 0.2, 7.0, 6)), legMat, -1.5, 3.3, lz, 0, 0, -0.26);
    addMesh(g, getGeo("fwLeg", () => new THREE.CylinderGeometry(0.14, 0.2, 7.0, 6)), legMat, 1.5, 3.3, lz, 0, 0, 0.26);
  }
  addMesh(g, getGeo("fwAxle", () => new THREE.CylinderGeometry(0.24, 0.24, 2.4, 8)), getMat(0xffbe0b, 0.4, 0.5), 0, 6.4, 0, _PI * 0.5, 0, 0);
  const wheel = new THREE.Group(); wheel.position.set(0, 6.4, 0);
  const R = 4.4, count = 12, ringGeo = getGeo("fwRing", () => new THREE.TorusGeometry(R, 0.11, 6, 24));
  addMesh(wheel, ringGeo, rimMat, 0, 0, -0.55, 0, 0, 0, false, false);
  addMesh(wheel, ringGeo, rimMat, 0, 0, 0.55, 0, 0, 0, false, false);
  const spokeGeo = getGeo("fwSpoke", () => new THREE.CylinderGeometry(0.04, 0.04, R * 2, 5));
  const cabColors = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0x6a4c93, 0xff9f1c];
  const cabRoofGeo = getGeo("fwCabR", () => new THREE.ConeGeometry(0.85, 0.4, 4));
  ferrisCabins = [];
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * _PI * 2;
    if (i < count / 2) {
      addMesh(wheel, spokeGeo, spokeMat, 0, 0, -0.55, 0, 0, ang, false, false);
      addMesh(wheel, spokeGeo, spokeMat, 0, 0, 0.55, 0, 0, ang, false, false);
    }
    const cabPiv = new THREE.Group(); cabPiv.position.set(Math.cos(ang) * R, Math.sin(ang) * R, 0);
    const cMat = getGlowMat(cabColors[i % cabColors.length], cabColors[i % cabColors.length], 0.35, 1, true);
    const cb = (w, h, d, m, x, y, z) => addMesh(cabPiv, getGeo(`cb${w}_${h}_${d}`, () => new THREE.BoxGeometry(w, h, d)), m, x, y, z, 0, 0, 0, false, false), wh = getMat(0xffffff, 0.7, 0.1);
    cb(0.96, 0.1, 0.9, cMat, 0, -1.95, 0); cb(0.96, 0.75, 0.06, cMat, 0, -1.1, -0.44); cb(0.8, 0.12, 0.42, wh, 0, -1.36, -0.2);
    cb(0.12, 0.5, 0.4, wh, -0.34, -1.64, -0.2); cb(0.12, 0.5, 0.4, wh, 0.34, -1.64, -0.2); cb(0.06, 0.5, 0.9, cMat, -0.48, -1.65, 0); cb(0.06, 0.5, 0.9, cMat, 0.48, -1.65, 0);
    for (const px of [-0.46, 0.46]) for (const pz of [-0.42, 0.42]) addMesh(cabPiv, getGeo("fwPost", () => new THREE.CylinderGeometry(0.03, 0.03, 2.0, 5)), wh, px, -0.88, pz, 0, 0, 0, false, false);
    addMesh(cabPiv, cabRoofGeo, wh, 0, 0.12, 0, 0, _PI * 0.25, 0, false, false);
    wheel.add(cabPiv); ferrisCabins.push(cabPiv);
  }
  g.add(wheel); ferrisWheel = wheel; scene.add(g); addCollider(x, z, 2.4, 2.0);
}

function createAmusementPark(cx, cz) {
  const g = new THREE.Group(); g.position.set(cx, TOP_Y, cz);
  addMesh(g, new THREE.BoxGeometry(28, 0.04, 30), getMat(0xffe5ec, 0.85, 0), 0, 0.02, 0, 0, 0, 0, false, true);
  addMesh(g, new THREE.BoxGeometry(24, 0.05, 26), getMat(0xfff0f3, 0.85, 0), 0, 0.025, 0, 0, 0, 0, false, true);

  const fM = getMat(0xff8fab, 0.65, 0.15), pG = getGeo("apPost", () => new THREE.CylinderGeometry(0.1, 0.12, 1.0, 6));
  addMesh(g, new THREE.BoxGeometry(28, 0.14, 0.14), fM, 0, 0.72, -15);
  addMesh(g, new THREE.BoxGeometry(0.14, 0.14, 30), fM, -14, 0.72, 0);
  addMesh(g, new THREE.BoxGeometry(0.14, 0.14, 30), fM, 14, 0.72, 0);
  addMesh(g, new THREE.BoxGeometry(10, 0.14, 0.14), fM, -9, 0.72, 15);
  addMesh(g, new THREE.BoxGeometry(10, 0.14, 0.14), fM, 9, 0.72, 15);
  for (let k = -14; k <= 14; k += 3.5) {
    addMesh(g, pG, fM, k, 0.5, -15, 0, 0, 0, false, false);
    addMesh(g, pG, fM, -14, 0.5, k, 0, 0, 0, false, false);
    addMesh(g, pG, fM, 14, 0.5, k, 0, 0, 0, false, false);
  }
  addCollider(cx, cz - 15, 14, 0.25); addCollider(cx - 14, cz, 0.25, 15); addCollider(cx + 14, cz, 0.25, 15);
  addCollider(cx - 9, cz + 15, 5, 0.25); addCollider(cx + 9, cz + 15, 5, 0.25);

  const archM = getMat(0xff477e, 0.6, 0.15), goldG = getGlowMat(0xffd166, 0xffb703, 0.9, 1, true);
  const casW = getMat(0xf8f9fa, 0.75, 0.05), casR = getMat(0x7209b7, 0.6, 0.2);
  for (const sx of [-3.6, 3.6]) {
    addMesh(g, new THREE.CylinderGeometry(0.55, 0.65, 4.8, 8), casW, sx, 2.4, 14.5);
    addMesh(g, new THREE.ConeGeometry(0.85, 1.8, 8), casR, sx, 5.7, 14.5);
  }
  addMesh(g, new THREE.BoxGeometry(7.2, 1.0, 0.6), goldG, 0, 4.4, 14.5, 0, 0, 0, false, false);
  addMesh(g, new THREE.BoxGeometry(2.2, 2.1, 1.8), getMat(0x70d6ff, 0.6, 0.1), -6.0, 1.05, 13.8);
  addMesh(g, new THREE.ConeGeometry(1.8, 1.1, 4), archM, -6.0, 2.65, 13.8, 0, _PI * 0.25, 0);
  addCollider(cx - 3.6, cz + 14.5, 0.7, 0.7); addCollider(cx + 3.6, cz + 14.5, 0.7, 0.7); addCollider(cx - 6.0, cz + 13.8, 1.1, 1.0);

  const cas = new THREE.Group(); cas.position.set(0, 0, -9.5);
  addMesh(cas, new THREE.BoxGeometry(7.6, 4.4, 4.6), casW, 0, 2.2, 0);
  addMesh(cas, new THREE.BoxGeometry(3.2, 6.8, 3.2), casW, 0, 3.4, 0);
  addMesh(cas, new THREE.ConeGeometry(2.3, 3.2, 8), getGlowMat(0x4cc9f0, 0x4895ef, 0.4, 1, true), 0, 8.4, 0);
  for (const [tx, tz] of [[-3.6, 2.0], [3.6, 2.0], [-3.6, -2.0], [3.6, -2.0]]) {
    addMesh(cas, new THREE.CylinderGeometry(0.75, 0.85, 5.6, 8), casW, tx, 2.8, tz);
    addMesh(cas, new THREE.ConeGeometry(1.05, 2.0, 8), casR, tx, 6.6, tz);
  }
  addMesh(cas, new THREE.BoxGeometry(2.2, 2.4, 0.3), goldG, 0, 1.2, 2.32, 0, 0, 0, false, false);
  g.add(cas); addCollider(cx, cz - 9.5, 4.2, 2.8);

  createFerrisWheel(cx - 8.5, TOP_Y, cz + 1.5, _PI * 0.15);

  const carBase = new THREE.Group(); carBase.position.set(0, 0, 2.5);
  addMesh(carBase, new THREE.CylinderGeometry(3.6, 3.8, 0.35, 16), getMat(0xffbe0b, 0.6, 0.15), 0, 0.175, 0, 0, 0, 0, false, true);
  addMesh(carBase, new THREE.CylinderGeometry(0.45, 0.55, 3.4, 10), getMat(0xff70a6, 0.5, 0.2), 0, 1.8, 0);
  carouselGrp = new THREE.Group();
  addMesh(carouselGrp, new THREE.ConeGeometry(4.0, 1.5, 12), getGlowMat(0xff595e, 0xff70a6, 0.35, 1, true), 0, 4.2, 0);
  const horseCols = [0xffffff, 0xffca3a, 0x70d6ff, 0xff70a6, 0x8ac926, 0x9b5de5];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * _TWO_PI, rx = Math.cos(a) * 2.5, rz = Math.sin(a) * 2.5;
    addMesh(carouselGrp, new THREE.CylinderGeometry(0.05, 0.05, 3.2, 5), goldG, rx, 1.9, rz, 0, 0, 0, false, false);
    const h = addMesh(carouselGrp, new THREE.BoxGeometry(0.5, 0.5, 1.0), getMat(horseCols[i], 0.6, 0.1), rx, 1.35, rz, 0, -a, 0, false, false);
    h.userData.baseY = 1.35; h.userData.ph = i;
    addMesh(h, getGeo("hdHead", () => new THREE.BoxGeometry(0.26, 0.5, 0.42)), getMat(horseCols[i], 0.6, 0.1), 0, 0.4, -0.58, 0.5, 0, 0, false, false);
  }
  carBase.add(carouselGrp); g.add(carBase); addCollider(cx, cz + 2.5, 3.8, 3.8);

  const ps = new THREE.Group(); ps.position.set(8.5, 0, 6.5);
  const pLeg = getMat(0x2b3a4a, 0.5, 0.3);
  for (const [lx, lz, rz] of [[-1.1, -1.0, -0.24], [1.1, -1.0, 0.24], [-1.1, 1.0, -0.24], [1.1, 1.0, 0.24]]) {
    addMesh(ps, new THREE.CylinderGeometry(0.13, 0.17, 4.4, 6), pLeg, lx, 2.1, lz, 0, 0, rz);
  }
  pirateShip = new THREE.Group(); pirateShip.position.set(0, 4.0, 0);
  addMesh(pirateShip, new THREE.CylinderGeometry(0.06, 0.06, 2.6, 5), pLeg, 0, -1.3, -0.6, 0, 0, 0, false, false);
  addMesh(pirateShip, new THREE.CylinderGeometry(0.06, 0.06, 2.6, 5), pLeg, 0, -1.3, 0.6, 0, 0, 0, false, false);
  addMesh(pirateShip, new THREE.BoxGeometry(1.2, 0.75, 3.8), getMat(0x8d5524, 0.75, 0.1), 0, -2.6, 0);
  addMesh(pirateShip, getGeo("psBench", () => new THREE.BoxGeometry(1.0, 0.6, 0.55)), getMat(0xffd166, 0.7, 0.1), 0, -1.925, 1.0);
  addMesh(pirateShip, new THREE.BoxGeometry(0.12, 1.5, 1.3), getMat(0xf8f9fa, 0.8, 0), 0, -1.6, 0, 0, 0, 0, false, false);
  ps.add(pirateShip); g.add(ps); addCollider(cx + 8.5, cz + 6.5, 2.0, 2.2);

  const dtGrp = new THREE.Group(); dtGrp.position.set(9.2, 0, -4.5);
  addMesh(dtGrp, new THREE.CylinderGeometry(0.65, 0.85, 16.5, 8), getMat(0x2b3a4a, 0.45, 0.45), 0, 8.25, 0);
  addMesh(dtGrp, new THREE.CylinderGeometry(0.7, 0.7, 14.5, 8), getGlowMat(0x7209b7, 0xf72585, 0.85, 1, true), 0, 8.5, 0, 0, 0, 0, false, false);
  addMesh(dtGrp, new THREE.ConeGeometry(1.4, 1.8, 8), goldG, 0, 17.2, 0, 0, 0, 0, false, false);
  dropCar = new THREE.Group(); dropCar.position.set(0, 2.0, 0);
  addMesh(dropCar, new THREE.TorusGeometry(1.45, 0.32, 6, 12), getGlowMat(0xffbe0b, 0xff595e, 0.7, 1, true), 0, 0, 0, _PI * 0.5, 0, 0, false, false);
  dtGrp.add(dropCar); g.add(dtGrp); addCollider(cx + 9.2, cz - 4.5, 1.8, 1.8);

  const rcGrp = new THREE.Group(); rcGrp.position.set(-9.3, 0, -8.0); rcGrp.scale.set(0.9, 1, 0.9);
  const rcMat = getGlowMat(0x00bbf9, 0x00f5d4, 0.65, 1, true);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * _TWO_PI, rx = Math.cos(a) * 4.5, rz = Math.sin(a) * 3.2;
    const h = 3.2 + Math.sin(a * 2) * 1.4;
    addMesh(rcGrp, new THREE.CylinderGeometry(0.08, 0.1, h, 5), pLeg, rx, h * 0.5, rz, 0, 0, 0, false, false);
    addMesh(rcGrp, new THREE.BoxGeometry(0.45, 0.22, 1.6), rcMat, rx, h, rz, 0, -a, 0, false, false);
  }
  coasterCar = new THREE.Group();
  const cM = getGlowMat(0xff595e, 0xffca3a, 0.8, 1, true), cp = (w, h, d, x, y, z) => addMesh(coasterCar, new THREE.BoxGeometry(w, h, d), cM, x, y, z, 0, 0, 0, false, false);
  cp(0.8, 0.14, 1.7, 0, 0.07, 0); cp(0.7, 0.6, 0.5, 0, 0.44, -0.3); cp(0.7, 0.6, 0.1, 0, 1.04, -0.68); cp(0.7, 0.35, 0.35, 0, 0.3, 0.75);
  rcGrp.add(coasterCar); g.add(rcGrp); addCollider(cx - 9.3, cz - 8.0, 4.4, 3.5);
  scene.add(g);

  const ride = (label, x, z, seat, off, face = 0, spread = 0.13) => interactables.push({ type: "ride", label, off, seat, face, spread, pos: () => new THREE.Vector3(cx + x, TOP_Y, cz + z), exit: () => new THREE.Vector3(cx + x, TOP_Y, cz + z) });
  const low = () => ferrisCabins.reduce((a, b) => a.getWorldPosition(_v1).y < b.getWorldPosition(_v3).y ? a : b);
  ride("摩天輪", -8.5, 4.8, low, [0, -1.3 - SEAT_H, -0.2]);
  const horse = carouselGrp.children.find(c => c.userData.baseY !== undefined);
  ride("旋轉木馬", 0, 7.3, () => horse, [0, 0.25 - SEAT_H, 0.25], _PI, 0.32);
  ride("海盜船", 8.5, 10, () => pirateShip, [0, -1.625 - SEAT_H, 1.0]);
  ride("大怒神", 9.2, -1.6, () => dropCar, [0, 0.32 - SEAT_H, 1.25]);
  ride("雲霄飛車", -9.3, -3.4, () => coasterCar, [0, 0.74 - SEAT_H, -0.3]);
}

function createSkyscraper(style, x, y, z, rotY = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY;
  const winBlue = getGlowMat(0x90e0ef, 0x48bfe3, 0.5, 0.92, true), winGold = getGlowMat(0xfff3b0, 0xffb703, 0.55, 0.95, true);
  if (style === 0) {
    addMesh(g, getGeo("sk0B", () => new THREE.BoxGeometry(4.2, 12.5, 3.8)), getMat(0x1d3557, 0.4, 0.4), 0, 6.25, 0);
    for (let fy = 1.6; fy <= 11.4; fy += 1.4) addMesh(g, getGeo("sk0W", () => new THREE.BoxGeometry(4.32, 0.85, 3.92)), winBlue, 0, fy, 0, 0, 0, 0, false, true);
    addMesh(g, getGeo("sk0Top", () => new THREE.BoxGeometry(2.5, 1.4, 2.3)), getMat(0x457b9d, 0.4, 0.4), 0, 13.2, 0, 0, 0, 0, false, false);
    addCollider(x, z, 2.2, 2.1);
  } else if (style === 1) {
    addMesh(g, getGeo("sk1L1", () => new THREE.BoxGeometry(4.6, 4.6, 4.2)), getMat(0xf4a261, 0.72, 0.1), 0, 2.3, 0);
    addMesh(g, getGeo("sk1L2", () => new THREE.BoxGeometry(3.6, 4.4, 3.2)), getMat(0xe76f51, 0.72, 0.1), 0, 6.8, 0);
    addMesh(g, getGeo("sk1L3", () => new THREE.BoxGeometry(2.4, 3.8, 2.2)), getMat(0xfefae0, 0.72, 0.1), 0, 10.9, 0);
    addMesh(g, getGeo("sk1W1", () => new THREE.BoxGeometry(4.7, 2.8, 4.3)), winGold, 0, 2.4, 0, 0, 0, 0, false, true);
    addMesh(g, getGeo("sk1W2", () => new THREE.BoxGeometry(3.7, 2.6, 3.3)), winGold, 0, 6.9, 0, 0, 0, 0, false, true);
    addCollider(x, z, 2.4, 2.2);
  } else if (style === 2) {
    addMesh(g, getGeo("sk2T", () => new THREE.BoxGeometry(2.0, 11.2, 3.0)), getMat(0xe2e8f0, 0.65, 0.2), -1.4, 5.6, 0);
    addMesh(g, getGeo("sk2T", () => new THREE.BoxGeometry(2.0, 11.2, 3.0)), getMat(0xe2e8f0, 0.65, 0.2), 1.4, 5.6, 0);
    addMesh(g, getGeo("sk2W", () => new THREE.BoxGeometry(2.1, 8.8, 3.1)), winBlue, -1.4, 5.8, 0, 0, 0, 0, false, true);
    addMesh(g, getGeo("sk2W", () => new THREE.BoxGeometry(2.1, 8.8, 3.1)), winBlue, 1.4, 5.8, 0, 0, 0, 0, false, true);
    addMesh(g, getGeo("sk2Br", () => new THREE.BoxGeometry(1.4, 1.1, 1.6)), winGold, 0, 7.6, 0, 0, 0, 0, false, false);
    addCollider(x, z, 2.5, 1.8);
  } else if (style === 3) {
    addMesh(g, getGeo("sk3Cyl", () => new THREE.CylinderGeometry(2.15, 2.3, 11.8, 12)), getMat(0x5e60ce, 0.55, 0.25), 0, 5.9, 0);
    for (const wy of [2.4, 4.6, 6.8, 9.0]) addMesh(g, getGeo("sk3Ring", () => new THREE.CylinderGeometry(2.28, 2.28, 0.9, 12)), winGold, 0, wy, 0, 0, 0, 0, false, true);
    addMesh(g, getGeo("sk3Cap", () => new THREE.ConeGeometry(2.35, 1.8, 12)), getMat(0x3a0ca3, 0.5, 0.3), 0, 12.7, 0, 0, 0, 0, false, false);
    addCollider(x, z, 2.35, 2.35);
  } else {
    addMesh(g, getGeo("sk4B", () => new THREE.BoxGeometry(4.2, 10.6, 3.6)), getMat(0x2a9d8f, 0.62, 0.2), 0, 5.3, 0);
    addMesh(g, getGeo("sk4W", () => new THREE.BoxGeometry(4.32, 8.2, 3.72)), winBlue, 0, 5.4, 0, 0, 0, 0, false, true);
    addMesh(g, getGeo("sk4Slp", () => new THREE.CylinderGeometry(0.1, 3.0, 2.8, 4)), getMat(0x264653, 0.5, 0.3), 0, 12.0, 0, 0, _PI * 0.25, 0, false, false);
    addCollider(x, z, 2.2, 1.9);
  }
  scene.add(g);
}

const clerks = [], clerkSpecs = [];
function clerk(p, x, z, c = 0x1d63b8) { clerkSpecs.push({ p, x, z, c }); }
function spawnClerks() {
  scene.updateMatrixWorld(true);
  clerkSpecs.forEach(({ p, x, z, c }) => {
    const r = createRig(c, 0x26334d), pos = p.localToWorld(new THREE.Vector3(x, 0, z));
    p.getWorldQuaternion(_q1); r.rig.rotation.y = _e1.setFromQuaternion(_q1, "YXZ").y;
    r.rig.position.copy(pos); scene.add(r.rig);
    clerks.push({ ...r, home: pos.clone(), yaw: r.rig.rotation.y, fly: false, vel: new THREE.Vector3(), rec: 0, ph: 0 });
  });
}
function updateClerks(dt) {
  clerks.forEach(c => {
    if (c.fly) { c.vel.y -= 28 * dt; c.rig.position.addScaledVector(c.vel, dt); c.piv.rotation.x += 8 * dt; if (c.rig.position.y <= c.home.y) { c.rig.position.y = c.home.y; c.fly = false; c.piv.rotation.set(_PI * 0.5, 0, 0); } return; }
    if (c.rec > 0) { if ((c.rec -= dt) <= 0) c.piv.rotation.set(0, 0, 0); return; }
    const dx = c.home.x - c.rig.position.x, dz = c.home.z - c.rig.position.z, d = Math.hypot(dx, dz);
    if (d > 0.15) {
      const st = Math.min(d, 2.2 * dt); c.rig.position.x += dx / d * st; c.rig.position.z += dz / d * st; c.rig.rotation.y = Math.atan2(dx, dz);
      c.ph += dt * 7; const sw = Math.sin(c.ph) * 0.5; c.lL.rotation.x = sw; c.rL.rotation.x = -sw;
    } else { c.lL.rotation.x = c.rL.rotation.x = 0; c.rig.rotation.y = c.yaw; }
  });
}

function createUniqueBuilding(style, x, z, rotY = 0) {
  const g = new THREE.Group(); g.position.set(x, TOP_Y, z); g.rotation.y = rotY;
  const winB = getGlowMat(0x90e0ef, 0x48bfe3, 0.5, 0.92, true), winG = getGlowMat(0xfff3b0, 0xffb703, 0.65, 0.95, true);
  if (style === 0) {
    addMesh(g, new THREE.BoxGeometry(4.8, 2.6, 3.6), getMat(0xf8f9fa, 0.75, 0.05), 0, 1.3, 0);
    addMesh(g, new THREE.BoxGeometry(5.0, 0.35, 3.8), getMat(0x2a9d8f, 0.6, 0.1), 0, 2.75, 0);
    addMesh(g, new THREE.BoxGeometry(5.05, 0.25, 3.85), getMat(0xf77f00, 0.6, 0.1), 0, 3.05, 0);
    addMesh(g, new THREE.BoxGeometry(3.6, 1.6, 0.15), winB, 0, 1.1, 1.82, 0, 0, 0, false, true);
    addCollider(x, z, 2.6, 2.0);
  } else if (style === 1) {
    addMesh(g, new THREE.BoxGeometry(5.0, 3.4, 3.8), getMat(0xbc4749, 0.8, 0.05), 0, 1.7, 0);
    addMesh(g, new THREE.BoxGeometry(5.3, 0.4, 4.1), getMat(0x386641, 0.75, 0.1), 0, 3.6, 0);
    addMesh(g, new THREE.BoxGeometry(4.2, 0.2, 1.4), getMat(0xf4a261, 0.7, 0.05), 0, 2.2, 2.4, 0.25, 0, 0);
    addMesh(g, new THREE.BoxGeometry(3.4, 1.5, 0.15), winG, 0, 1.1, 1.92, 0, 0, 0, false, true);
    addCollider(x, z, 2.7, 2.2);
  } else if (style === 2) {
    addMesh(g, new THREE.BoxGeometry(5.6, 3.2, 4.2), getMat(0xffb703, 0.7, 0.1), 0, 1.6, 0);
    addMesh(g, new THREE.ConeGeometry(3.8, 1.8, 4), getMat(0xd62828, 0.72, 0.08), 0, 4.1, 0, 0, _PI * 0.25, 0);
    addMesh(g, new THREE.BoxGeometry(4.2, 0.5, 0.3), winG, 0, 2.9, 2.15, 0, 0, 0, false, false);
    addCollider(x, z, 2.9, 2.2);
  } else if (style === 3) {
    addMesh(g, new THREE.BoxGeometry(4.0, 2.8, 3.4), getMat(0xfefae0, 0.8, 0), 0, 1.4, 0);
    addMesh(g, new THREE.BoxGeometry(4.3, 0.45, 3.7), getMat(0x6f4e37, 0.75, 0.1), 0, 3.0, 0);
    addMesh(g, new THREE.CylinderGeometry(0.55, 0.4, 0.9, 8), getMat(0xd4a373, 0.65, 0.1), 0, 3.7, 0);
    addMesh(g, new THREE.BoxGeometry(2.8, 1.4, 0.14), winG, 0, 1.0, 1.72, 0, 0, 0, false, true);
    addCollider(x, z, 2.2, 1.9);
  } else if (style === 4) {
    addMesh(g, new THREE.BoxGeometry(4.2, 3.6, 3.4), getMat(0x219ebc, 0.7, 0.1), 0, 1.8, 0);
    addMesh(g, new THREE.BoxGeometry(4.5, 0.3, 3.7), getMat(0x023047, 0.6, 0.2), 0, 3.75, 0);
    addMesh(g, new THREE.BoxGeometry(3.2, 2.2, 0.14), winB, 0, 1.4, 1.72, 0, 0, 0, false, true);
    addCollider(x, z, 2.3, 1.9);
  } else if (style === 5) {
    addMesh(g, new THREE.BoxGeometry(5.2, 5.4, 4.0), getMat(0xf8f9fa, 0.65, 0.1), 0, 2.7, 0);
    addMesh(g, new THREE.BoxGeometry(1.4, 0.45, 0.3), getMat(0xe63946, 0.5, 0.1), 0, 4.6, 2.05);
    addMesh(g, new THREE.BoxGeometry(0.45, 1.4, 0.3), getMat(0xe63946, 0.5, 0.1), 0, 4.6, 2.05);
    for (const wy of [1.5, 3.0]) addMesh(g, new THREE.BoxGeometry(4.2, 0.8, 4.1), winB, 0, wy, 0, 0, 0, 0, false, true);
    addCollider(x, z, 2.7, 2.1);
  } else if (style === 6) {
    addMesh(g, new THREE.BoxGeometry(5.0, 4.2, 4.0), getMat(0xd62828, 0.7, 0.1), 0, 2.1, 0);
    addMesh(g, new THREE.BoxGeometry(3.6, 2.0, 0.2), getMat(0xadb5bd, 0.45, 0.4), 0, 1.0, 2.02);
    addMesh(g, new THREE.SphereGeometry(0.45, 8, 6), getGlowMat(0xff4d4d, 0xff0000, 1.2, 1, true), 0, 4.6, 0);
    addCollider(x, z, 2.6, 2.1);
  } else if (style === 7) { // 警察局
    const white = getMat(0xf8fafc, 0.7, 0.05), navy = getMat(0x14213d, 0.6, 0.2), blue = getMat(0x1d4ed8, 0.6, 0.2), gold = getMat(0xf2c94c, 0.35, 0.6);
    const B = (w, h, d, m, px, py, pz) => addMesh(g, new THREE.BoxGeometry(w, h, d), m, px, py, pz);
    B(5.4, 3.8, 4.0, white, 0, 1.9, 0); B(5.5, 0.7, 4.1, navy, 0, 0.35, 0); B(5.5, 0.4, 4.1, blue, 0, 2.7, 0); B(5.8, 0.35, 4.4, navy, 0, 3.95, 0);
    B(2.2, 0.18, 1.0, blue, 0, 2.3, 2.4); B(1.5, 1.9, 0.14, navy, 0, 0.95, 2.04);
    for (const px of [-1.85, 1.85]) B(1.1, 1.1, 0.14, winB, px, 1.55, 2.03);
    B(2.0, 0.22, 0.6, white, 0, 4.23, 1.3);
    B(0.85, 0.42, 0.5, getGlowMat(0xff4d4d, 0xd90429, 1.2, 1, true), -0.47, 4.55, 1.3);
    B(0.85, 0.42, 0.5, getGlowMat(0x3a86ff, 0x0077b6, 1.2, 1, true), 0.47, 4.55, 1.3);
    for (const k of [1, -1]) { // 前後警徽
      addMesh(g, new THREE.CylinderGeometry(0.42, 0.42, 0.12, 6), gold, 0, 3.35, k * 2.07, _PI / 2, 0, 0);
      addMesh(g, new THREE.CylinderGeometry(0.2, 0.2, 0.16, 5), blue, 0, 3.35, k * 2.08, _PI / 2, 0, 0);
    }
    addCollider(x, z, 2.8, 2.1);
  } else if (style === 8) {
    addMesh(g, new THREE.BoxGeometry(5.4, 3.8, 4.2), getMat(0xe2e8f0, 0.75, 0.08), 0, 1.9, 0);
    for (const cx of [-1.8, -0.6, 0.6, 1.8]) addMesh(g, new THREE.CylinderGeometry(0.2, 0.24, 3.6, 8), getMat(0xf8f9fa, 0.7, 0.05), cx, 1.8, 2.15);
    addMesh(g, new THREE.SphereGeometry(1.6, 12, 8, 0, _TWO_PI, 0, _PI * 0.5), getMat(0x457b9d, 0.5, 0.3), 0, 3.8, 0);
    addCollider(x, z, 2.8, 2.3);
  } else {
    addMesh(g, new THREE.BoxGeometry(5.2, 5.8, 4.4), getMat(0x3c096c, 0.65, 0.2), 0, 2.9, 0);
    addMesh(g, new THREE.BoxGeometry(4.0, 1.2, 0.4), getGlowMat(0xffd166, 0xff9f1c, 1.0, 1, true), 0, 4.6, 2.25);
    addMesh(g, new THREE.BoxGeometry(3.4, 0.4, 1.2), getMat(0xf72585, 0.5, 0.2), 0, 2.4, 2.4);
    addCollider(x, z, 2.7, 2.4);
  }
  clerk(g, 1.4, 2.8);
  scene.add(g);
}

function createParkingLot(x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  addMesh(g, getGeo("pkAsph", () => new THREE.BoxGeometry(6.4, 0.04, 6.0)), getMat(0x343a40, 0.88, 0.05), 0, 0.02, 0, 0, 0, 0, false, true);
  const lMat = getMat(0xf8f9fa, 0.75, 0);
  for (const lx of [-2.0, 0, 2.0]) addMesh(g, getGeo("pkLn", () => new THREE.BoxGeometry(0.12, 0.03, 3.0)), lMat, lx, 0.04, -1.0, 0, 0, 0, false, true);
  addMesh(g, getGeo("pkSign", () => new THREE.BoxGeometry(1.2, 1.0, 0.16)), getGlowMat(0x1d63b8, 0x48cae4, 0.6, 1, true), 0, 2.2, -2.8, 0, 0, 0, false, false);
  addMesh(g, getGeo("pkPole", () => new THREE.CylinderGeometry(0.08, 0.1, 2.2, 6)), getMat(0x2b303a, 0.6, 0.3), 0, 1.1, -2.8, 0, 0, 0, false, false);
  addCollider(x, z - 2.8, 0.4, 0.3);
  scene.add(g);
}

function createUtilityPolesAndWires() {
  const poleMat = getMat(0x5c4033, 0.85, 0.05), crossMat = getMat(0x343a40, 0.6, 0.3), wireMat = new THREE.LineBasicMaterial({ color: 0x1f2428 });
  const poleGeo = getGeo("upPole", () => new THREE.CylinderGeometry(0.1, 0.14, 4.4, 6)), crossGeo = getGeo("upCross", () => new THREE.BoxGeometry(1.3, 0.1, 0.1));
  const insGeo = getGeo("upIns", () => new THREE.CylinderGeometry(0.04, 0.04, 0.18, 5));
  const chains = [
    [[-17, -17], [-6.4, -17], [6.4, -17], [17, -17]],
    [[-17, 17], [-6.4, 17], [6.4, 17], [17, 17]],
    [[-17, -17], [-17, -6.4], [-17, 6.4], [-17, 17]],
    [[17, -17], [17, -6.4], [17, 6.4], [17, 17]]
  ];
  const placed = new Set();
  chains.forEach((pts) => {
    for (let i = 0; i < pts.length; i++) {
      const [px, pz] = pts[i], key = `${px}_${pz}`;
      const nx = i < pts.length - 1 ? pts[i + 1][0] : pts[i - 1][0], nz = i < pts.length - 1 ? pts[i + 1][1] : pts[i - 1][1];
      const dirAng = Math.atan2(nx - px, nz - pz);
      if (!placed.has(key)) {
        placed.add(key);
        const p = new THREE.Group(); p.position.set(px, TOP_Y, pz); p.rotation.y = dirAng;
        addMesh(p, poleGeo, poleMat, 0, 2.2, 0, 0, 0, 0, false, false);
        addMesh(p, crossGeo, crossMat, 0, 4.1, 0, 0, 0, 0, false, false);
        addMesh(p, insGeo, getMat(0x90e0ef, 0.4, 0.2), -0.52, 4.22, 0, 0, 0, 0, false, false);
        addMesh(p, insGeo, getMat(0x90e0ef, 0.4, 0.2), 0.52, 4.22, 0, 0, 0, 0, false, false);
        scene.add(p); addCollider(px, pz, 0.22, 0.22);
      }
      if (i < pts.length - 1) {
        const perpX = Math.cos(dirAng) * 0.52, perpZ = -Math.sin(dirAng) * 0.52, wy = TOP_Y + 4.22;
        for (const s of [-1, 1]) {
          const ptsArr = [];
          for (let k = 0; k <= 6; k++) {
            const t = k / 6, sag = Math.sin(t * _PI) * 0.22;
            ptsArr.push(new THREE.Vector3(px + (nx - px) * t + perpX * s, wy - sag, pz + (nz - pz) * t + perpZ * s));
          }
          scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ptsArr), wireMat));
        }
      }
    }
  });
}

function createSkyDecorations() {
  const colors = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0xff70a6, 0x9b5de5];
  const postMat = getMat(0x2b303a, 0.5, 0.4), lineMat = new THREE.LineBasicMaterial({ color: 0x2b303a });
  const postGeo = getGeo("sdPost", () => new THREE.CylinderGeometry(0.09, 0.12, 4.6, 6));
  const flagGeo = getGeo("sdFlag", () => new THREE.ConeGeometry(0.28, 0.52, 3));
  const clothGeo = getGeo("sdCloth", () => new THREE.BoxGeometry(0.95, 0.48, 0.06));
  const balGeo = getGeo("sdBal", () => new THREE.SphereGeometry(0.3, 8, 6));
  const balPostGeo = getGeo("sdBalPost", () => new THREE.CylinderGeometry(0.07, 0.1, 2.3, 6));
  const strGeo = getGeo("sdStr", () => new THREE.CylinderGeometry(0.012, 0.012, 0.85, 4));

  [{ x1: -6.4, z1: -7.6, x2: 6.4, z2: -7.6, cloth: false }, { x1: -6.4, z1: 7.6, x2: 6.4, z2: 7.6, cloth: true }].forEach((sp, idx) => {
    addMesh(scene, postGeo, postMat, sp.x1, TOP_Y + 2.3, sp.z1, 0, 0, 0, false, false);
    addMesh(scene, postGeo, postMat, sp.x2, TOP_Y + 2.3, sp.z2, 0, 0, 0, false, false);
    addCollider(sp.x1, sp.z1, 0.2, 0.2); addCollider(sp.x2, sp.z2, 0.2, 0.2);
    const ang = Math.atan2(sp.x2 - sp.x1, sp.z2 - sp.z1);
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(sp.x1, TOP_Y + 4.45, sp.z1), new THREE.Vector3(sp.x2, TOP_Y + 4.45, sp.z2)]), lineMat));
    for (let i = 1; i < 8; i++) {
      const t = i / 8, ix = sp.x1 + (sp.x2 - sp.x1) * t, iz = sp.z1 + (sp.z2 - sp.z1) * t;
      const cMat = getMat(colors[(i + idx) % colors.length], 0.72, 0.05);
      if (sp.cloth) addMesh(scene, clothGeo, cMat, ix, TOP_Y + 4.18, iz, 0, ang + _PI * 0.5, 0, false, false);
      else addMesh(scene, flagGeo, cMat, ix, TOP_Y + 4.18, iz, _PI, ang, 0, false, false);
    }
  });

  balloons = [];
  [[-6.2, -6.2], [6.2, -6.2], [6.2, 6.2], [-6.2, 6.2]].forEach(([bx, bz], i) => {
    addMesh(scene, balPostGeo, postMat, bx, TOP_Y + 1.15, bz, 0, 0, 0, false, false);
    addCollider(bx, bz, 0.2, 0.2);
    const bg = new THREE.Group(); bg.position.set(bx, TOP_Y + 2.3, bz);
    addMesh(bg, strGeo, postMat, 0, 0.42, 0, 0, 0, 0, false, false);
    [[0, 0.95, 0, 0], [-0.24, 0.78, 0.14, 1], [0.24, 0.8, -0.14, 2]].forEach(([dx, dy, dz, ci]) => {
      addMesh(bg, balGeo, getMat(colors[(i + ci) % colors.length], 0.45, 0.1), dx, dy, dz, 0, 0, 0, false, false);
    });
    scene.add(bg); balloons.push({ g: bg, ph: i * 1.1 });
  });
}

function createTree(x, y, z, sc = 1, orange = false) {
  const t = new THREE.Group(); t.position.set(x, y, z); t.scale.setScalar(sc);
  addMesh(t, getGeo("trPad", () => new THREE.BoxGeometry(1.05, 0.1, 1.05)), getMat(0x788087, 0.85, 0.05), 0, 0.05, 0, 0, 0, 0, false, true);
  addMesh(t, getGeo("trLog", () => new THREE.CylinderGeometry(0.2, 0.3, 2.3, 7)), getMat(0x7c4d2b, 0.88, 0), 0, 1.2, 0, 0, 0, 0, false, false);
  const pal = orange ? [0xff9f1c, 0xffbf69, 0xf47920] : [0x2d936c, 0x4ea854, 0x74c652];
  [[0, 3.0, 0, 0.94, 0], [0.55, 2.7, 0.28, 0.68, 1], [-0.52, 2.75, -0.22, 0.7, 2]].forEach(([dx, dy, dz, r, ci]) => {
    addMesh(t, getGeo(`ico_${r}`, () => new THREE.IcosahedronGeometry(r, 1)), getMat(pal[ci], 0.78, 0), dx, dy, dz, r, ci, 0.2, true, false);
  });
  scene.add(t); addCollider(x, z, 0.5 * sc, 0.5 * sc);
}

function createTrashCan(x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  addMesh(g, getGeo("tcBody", () => new THREE.CylinderGeometry(0.32, 0.28, 0.82, 8)), getMat(0x2d6a4f, 0.72, 0.18), 0, 0.41, 0, 0, 0, 0, false, true);
  addMesh(g, getGeo("tcRim", () => new THREE.CylinderGeometry(0.35, 0.35, 0.12, 8)), getMat(0x1b4332, 0.65, 0.25), 0, 0.84, 0, 0, 0, 0, false, false);
  addMesh(g, getGeo("tcCap", () => new THREE.ConeGeometry(0.34, 0.2, 8)), getMat(0xadb5bd, 0.5, 0.35), 0, 0.98, 0, 0, 0, 0, false, false);
  scene.add(g); addCollider(x, z, 0.36, 0.36);
}

function createBench(x, y, z, rotY = 0) {
  const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.y = rotY;
  const wd = getMat(0xc87d4b, 0.8, 0), lg = getMat(0x3a404a, 0.6, 0.3);
  addMesh(b, getGeo("bnSeat", () => new THREE.BoxGeometry(2.0, 0.15, 0.7)), wd, 0, 0.54, 0, 0, 0, 0, false, true);
  addMesh(b, getGeo("bnBack", () => new THREE.BoxGeometry(2.0, 0.6, 0.13)), wd, 0, 0.92, -0.27, -0.15, 0, 0, false, false);
  addMesh(b, getGeo("bnLeg", () => new THREE.BoxGeometry(0.15, 0.54, 0.62)), lg, -0.84, 0.27, 0, 0, 0, 0, false, false);
  addMesh(b, getGeo("bnLeg", () => new THREE.BoxGeometry(0.15, 0.54, 0.62)), lg, 0.84, 0.27, 0, 0, 0, 0, false, false);
  scene.add(b);
  addCollider(x, z, Math.abs(Math.sin(rotY)) > 0.5 ? 0.38 : 0.95, Math.abs(Math.sin(rotY)) > 0.5 ? 0.95 : 0.38);
  interactables.push({
    type: "bench", label: "休息座椅", rotY,
    pos: () => new THREE.Vector3(x, TOP_Y, z),
    exit: () => new THREE.Vector3(x + Math.sin(rotY) * 1.1, TOP_Y, z + Math.cos(rotY) * 1.1)
  });
}

function createLamp(x, y, z, rotY = 0, realLight = false) {
  const l = new THREE.Group(); l.position.set(x, y, z); l.rotation.y = rotY;
  const pole = getMat(0x2b303a, 0.45, 0.45);
  const bulb = lampBulbs[0] || new THREE.MeshStandardMaterial({ color: 0xfff3a1, emissive: 0xffb703, emissiveIntensity: 0.2, roughness: 0.25, flatShading: true });
  if (!lampBulbs.length) lampBulbs.push(bulb);
  addMesh(l, getGeo("lmBase", () => new THREE.CylinderGeometry(0.24, 0.34, 0.26, 6)), pole, 0, 0.13, 0, 0, 0, 0, false, false);
  addMesh(l, getGeo("lmPole", () => new THREE.CylinderGeometry(0.08, 0.12, 3.45, 6)), pole, 0, 1.85, 0, 0, 0, 0, false, false);
  addMesh(l, getGeo("lmArm", () => new THREE.BoxGeometry(1.0, 0.12, 0.15)), pole, 0.38, 3.58, 0, 0, 0, 0, false, false);
  addMesh(l, getGeo("lmHead", () => new THREE.CylinderGeometry(0.22, 0.17, 0.26, 6)), bulb, 0.78, 3.42, 0, 0, 0, 0, false, false);
  addMesh(l, getGeo("lmPool", () => new THREE.CircleGeometry(5.5, 20)), lampPoolMat, 0.78, 0.075, 0, -_PI / 2, 0, 0, false, false);
  if (realLight) {
    const pt = new THREE.PointLight(0xffca3a, 0, 22, 1.5);
    pt.position.set(0.78, 3.2, 0); pt.userData = { max: 1.7 };
    l.add(pt); pointLights.push(pt);
  }
  scene.add(l); addCollider(x, z, 0.24, 0.24);
}

function createVendorStall(parent, x, y, z, rotY = 0, cA = 0xe63946, cB = 0xf8f9fa) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY;
  addMesh(g, getGeo("stBody", () => new THREE.BoxGeometry(2.3, 0.9, 1.15)), getMat(0x8d5524, 0.8, 0.05), 0, 0.45, 0, 0, 0, 0, false, true);
  addMesh(g, getGeo("stTop", () => new THREE.BoxGeometry(2.4, 0.11, 1.25)), getMat(0xadb5bd, 0.5, 0.35), 0, 0.95, 0, 0, 0, 0, false, false);
  const mA = getMat(cA, 0.72, 0.05), mB = getMat(cB, 0.72, 0.05), awnGeo = getGeo("stAwn", () => new THREE.BoxGeometry(0.46, 0.13, 1.55));
  for (let i = 0; i < 5; i++) addMesh(g, awnGeo, i % 2 === 0 ? mA : mB, -0.92 + i * 0.46, 2.18, 0.05, 0.15, 0, 0, false, false);
  addMesh(g, getGeo("stPost", () => new THREE.CylinderGeometry(0.05, 0.05, 1.3, 5)), getMat(0x343a40, 0.6, 0.3), -1.05, 1.55, -0.45, 0, 0, 0, false, false);
  addMesh(g, getGeo("stPost", () => new THREE.CylinderGeometry(0.05, 0.05, 1.3, 5)), getMat(0x343a40, 0.6, 0.3), 1.05, 1.55, -0.45, 0, 0, 0, false, false);
  clerk(g, 0, -0.9, cA);
  parent.add(g);
  if (parent === scene) addCollider(x, z, Math.abs(Math.sin(rotY)) > 0.5 ? 0.6 : 1.15, Math.abs(Math.sin(rotY)) > 0.5 ? 1.15 : 0.6);
}

function createCabin(x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  addMesh(g, getGeo("cbW", () => new THREE.BoxGeometry(3.4, 2.0, 2.8)), getMat(0xb07d4f, 0.85, 0), 0, 1.0, 0);
  addMesh(g, getGeo("cbR1", () => new THREE.BoxGeometry(3.9, 0.7, 3.3)), getMat(0xd62828, 0.75, 0.05), 0, 2.35, 0);
  addMesh(g, getGeo("cbR2", () => new THREE.BoxGeometry(2.5, 0.55, 2.1)), getMat(0xd62828, 0.75, 0.05), 0, 2.92, 0);
  addMesh(g, getGeo("cbD", () => new THREE.BoxGeometry(0.7, 1.2, 0.16)), getMat(0x7f5539, 0.85, 0), 0, 0.6, 1.44, 0, 0, 0, false, false);
  scene.add(g); addCollider(x, z, 1.8, 1.5);
}

function createRowHouses(x, z, rotY = 0) {
  const g = new THREE.Group(); g.position.set(x, TOP_Y, z); g.rotation.y = rotY;
  const cols = [0xffadad, 0xffd6a5, 0xcaffbf, 0x9bf6ff], winG = getGlowMat(0xfff3b0, 0xffb703, 0.75, 0.95, true);
  const colM = getMat(0xe2e8f0, 0.75, 0.05);
  for (let i = 0; i < 4; i++) {
    const ox = -4.5 + i * 3.0;
    addMesh(g, new THREE.BoxGeometry(2.9, 2.2, 2.8), getMat(0xf8f9fa, 0.8, 0), ox, 1.1, -0.5);
    addMesh(g, new THREE.BoxGeometry(2.9, 3.2 + (i % 2) * 0.9, 3.8), getMat(cols[i], 0.75, 0.05), ox, 3.8, 0);
    addMesh(g, new THREE.BoxGeometry(2.2, 1.2, 3.92), winG, ox, 3.6, 0, 0, 0, 0, false, true);
    addMesh(g, new THREE.CylinderGeometry(0.14, 0.16, 2.2, 6), colM, ox - 1.2, 1.1, 1.75, 0, 0, 0, false, false);
    addMesh(g, new THREE.CylinderGeometry(0.14, 0.16, 2.2, 6), colM, ox + 1.2, 1.1, 1.75, 0, 0, 0, false, false);
  }
  scene.add(g);
  const rot90 = Math.abs(Math.sin(rotY)) > 0.5;
  addCollider(x, z, rot90 ? 2.1 : 6.1, rot90 ? 6.1 : 2.1);
}

function createTemple(x, z, rotY = 0) {
  const g = new THREE.Group(); g.position.set(x, TOP_Y, z); g.rotation.y = rotY;
  const red = getMat(0xc1121f, 0.65, 0.1), gold = getGlowMat(0xffd166, 0xffb703, 0.85, 1, true), st = getMat(0xe2e8f0, 0.8, 0.05);
  addMesh(g, new THREE.BoxGeometry(7.2, 0.45, 5.8), st, 0, 0.225, 0, 0, 0, 0, false, true);
  addMesh(g, new THREE.BoxGeometry(5.6, 2.8, 4.2), red, 0, 1.85, -0.3);
  addMesh(g, new THREE.ConeGeometry(4.6, 1.5, 4), red, 0, 4.0, -0.3, 0, _PI * 0.25, 0);
  addMesh(g, new THREE.ConeGeometry(3.1, 1.3, 4), gold, 0, 5.1, -0.3, 0, _PI * 0.25, 0);
  for (const px of [-2.4, 2.4]) {
    addMesh(g, new THREE.CylinderGeometry(0.16, 0.18, 2.8, 8), red, px, 1.85, 2.2);
    addMesh(g, new THREE.SphereGeometry(0.28, 8, 6), getGlowMat(0xff4d4d, 0xff0000, 1.4, 1, true), px, 2.9, 2.5, 0, 0, 0, false, false);
  }
  addMesh(g, new THREE.CylinderGeometry(0.45, 0.35, 0.8, 8), gold, 0, 0.85, 2.6, 0, 0, 0, false, false);
  scene.add(g); addCollider(x, z, 3.6, 3.0);
}

function createHotAirBalloon(x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const cols = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0x9b5de5];
  for (let i = 0; i < 5; i++) {
    addMesh(g, new THREE.SphereGeometry(4.8 - i * 0.45, 14, 10, i * _PI * 0.4, _PI * 0.45), getGlowMat(cols[i], cols[i], 0.28, 1, true), 0, 4.5, 0, 0, 0, 0, false, false);
  }
  addMesh(g, new THREE.SphereGeometry(4.6, 14, 10), getGlowMat(0xff9f1c, 0xff595e, 0.35, 1, true), 0, 4.5, 0, 0, 0, 0, false, false);
  addMesh(g, new THREE.SphereGeometry(0.9, 8, 6), getGlowMat(0xffd166, 0xff7b00, 1.6, 1, false), 0, 0.4, 0, 0, 0, 0, false, false);
  addMesh(g, new THREE.BoxGeometry(2.2, 1.5, 2.2), getMat(0x9c6644, 0.85, 0), 0, -2.0, 0, 0, 0, 0, false, false);
  for (const [rx, rz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) {
    addMesh(g, new THREE.CylinderGeometry(0.04, 0.04, 2.6, 4), getMat(0x495057, 0.8, 0), rx, -0.3, rz, 0, 0, 0, false, false);
  }
  scene.add(g);
  hotBalloon = g;
}

function deco(build) {
  const n = scene.children.length; build();
  const box = new THREE.Box3().setFromObject(scene.children[n]), s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  slab(s.x + 1.4, s.z + 1.4, 0xcfc6b4, c.x, c.z, 0.025);
  const bush = getGeo("bush", () => new THREE.IcosahedronGeometry(0.42, 1)), bud = getGeo("bud", () => new THREE.OctahedronGeometry(0.14));
  for (const i of [-1, 1]) for (const k of [-1, 1]) {
    const x = c.x + i * (s.x / 2 + 0.45), z = c.z + k * (s.z / 2 + 0.45);
    addMesh(scene, bush, getMat(0x4d8f45), x, TOP_Y + 0.3, z);
    addMesh(scene, bud, getMat(i * k > 0 ? 0xff7aa8 : 0xffd23f), x, TOP_Y + 0.72, z);
  }
}

function populateExpandedCity() {
  createCabin(-4.8, TOP_Y, 4.8);
  createAmusementPark(42.4, -42.4);
  createParkingLot(35, TOP_Y, -9);
  createHotAirBalloon(-10, TOP_Y + 28, -10);
  const H = _PI / 2;
  [[0,5,-34,0],[5,-9,-48,0],[4,-35,-10,H],[1,-35,9,H],[8,-49,0,H],[3,-10,34,_PI],[2,6,34,_PI],[9,47,9,-H],[6,-36,36,_PI],[7,36,36,_PI]]
    .forEach(([s, x, z, r]) => deco(() => createUniqueBuilding(s, x, z, r)));
  [[0,-50,-37,0],[1,-49,36,0],[2,49,36,0],[3,35,9,0],[4,-11,48,0]].forEach(([s, x, z, r]) => deco(() => createSkyscraper(s, x, TOP_Y, z, r)));
  deco(() => createTaipei101(-37, TOP_Y, -37));
  deco(() => createGasStation(-10, TOP_Y, -34, 0));
  deco(() => createTemple(8, -47, 0));
  deco(() => createTemple(48, -9, -H));
  [[-44,-51,0],[-43,50,_PI],[43,50,_PI],[7,49,_PI]].forEach(([x, z, r]) => deco(() => createRowHouses(x, z, r)));
  createMetro(-31.5, 0, _PI / 2);
  createUtilityPolesAndWires();
  createSkyDecorations();
  [[-7.2,-7.2],[7.2,-7.2],[-7.2,7.2],[7.2,7.2]].forEach(([x, z]) => createTrashCan(x, TOP_Y, z));
  [[-10.1,-8.8,_PI],[16,-9.5,-H],[-16,9.5,H],[4.8,-4.8,-H/2]].forEach(([x, z, r]) => createBench(x, TOP_Y, z, r));
  createVendorStall(scene, -16, TOP_Y, -2.5, H, 0xff595e, 0xfff3b0);
  createVendorStall(scene, 16, TOP_Y, 2.5, -H, 0x1982c4, 0xf8f9fa);
  for (const a of RD) for (const b of RD) {
    createTrafficLight(a + 3.75, TOP_Y, b + 3.75, 0); createTrafficLight(a - 3.75, TOP_Y, b - 3.75, _PI);
    createLamp(a - 3.75, TOP_Y, b + 8, 0, a === b && Math.abs(a) < 30); createLamp(a + 3.75, TOP_Y, b - 8, _PI);
  }
  for (let i = 0, n = 0; i < 900 && n < 80; i++) {
    const x = _rand(-55, 55), z = _rand(-55, 55);
    if (Math.max(Math.abs(x), Math.abs(z)) < 30 && (Math.abs(x) < 20 || Math.abs(z) < 20)) continue;
    if ((x > 26 && z < -26) || RD.some(r => Math.abs(x - r) < 7 || Math.abs(z - r) < 7) || hitCollider(x, z, 2.2) || [[-30.6, -15.5], [-28.4, 0], [36, 31]].some(([a, b]) => Math.hypot(x - a, z - b) < 5) || interactables.some(it => Math.hypot(it.pos().x - x, it.pos().z - z) < 4)) continue;
    createTree(x, TOP_Y, z, _rand(0.7, 1.15), i % 6 === 0); n++;
  }
  addStreetLamps();
}

function addStreetLamps() {
  const ok = (x, z) => !hitCollider(x, z, 1.0) && !onZebra(x, z, 1.2) && !inPark(x, z, 1) && !(Math.abs(x - 42.4) < 5 && z < -25 && z > -31);
  for (const c of RD) for (let i = 0, t = -66; t <= 66; i++, t += 11) {
    if (RD.some(r => Math.abs(t - r) < 11.5)) continue;
    const s = (i % 2 ? 1 : -1) * 3.75, real = i % 4 === 1;
    if (ok(c + s, t)) createLamp(c + s, TOP_Y, t, s > 0 ? _PI : 0, real);
    if (ok(t, c + s)) createLamp(t, TOP_Y, c + s, s > 0 ? _PI / 2 : -_PI / 2, real);
  }
  for (let x = -44; x <= 52; x += 12) for (let z = -44; z <= 52; z += 12) {
    if (RD.some(r => Math.abs(x - r) < 8 || Math.abs(z - r) < 8) || (x > 26 && z < -26) || Math.max(Math.abs(x), Math.abs(z)) < 20 || !ok(x, z)) continue;
    createLamp(x, TOP_Y, z, _rand(_TWO_PI), false);
  }
}

function mergeStatic() {
  const dyn = new Set([window.arcade, ferrisWheel, carouselGrp, pirateShip, dropCar, coasterCar, hotBalloon, waterRing, ...swings.map(s => s.piv), ...balloons.map(b => b.g), ...drops.map(d => d.m)]);
  const bins = new Map(), dead = [];
  scene.updateMatrixWorld(true);
  (function walk(o) {
    if (dyn.has(o)) return;
    if (o.isMesh && !Array.isArray(o.material)) {
      const k = o.material.uuid + o.castShadow;
      if (!bins.has(k)) bins.set(k, { m: o.material, c: o.castShadow, p: [], n: [] });
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld), b = bins.get(k);
      for (const v of g.attributes.position.array) b.p.push(v);
      for (const v of g.attributes.normal.array) b.n.push(v);
      g.dispose(); dead.push(o);
    }
    o.children.forEach(walk);
  })(scene);
  dead.forEach(m => m.parent.remove(m));
  bins.forEach(b => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(b.n, 3));
    const m = new THREE.Mesh(g, b.m); m.castShadow = b.c; m.receiveShadow = true; scene.add(m);
  });
}

// ==========================================
// 1. 特斯拉概念車（圖1、圖2：銀白流線斜背雙門超跑）
// ==========================================
function createVehicleMesh(kind, col) {
  const g = new THREE.Group(), seat = new THREE.Group();
  if (kind === "tesla") {
    const silver = new THREE.MeshStandardMaterial({ color: 0xebeff4, roughness: 0.22, metalness: 0.65, flatShading: true });
    const sideSilver = new THREE.MeshStandardMaterial({ color: 0xd0d7e0, roughness: 0.28, metalness: 0.55, flatShading: true });
    const skirtMat = getMat(0x181b20, 0.72, 0.25);
    const glassMat = getGlowMat(0x1f242c, 0x3a4a5e, 0.22, 0.78, false);
    const ledFront = getGlowMat(0xffffff, 0xd8f3ff, 1.8, 1, false);
    const ledRear = getGlowMat(0xff2a3c, 0xff0022, 1.6, 1, false);

    // 底部黑色擾流側裙與底盤
    addMesh(g, new THREE.BoxGeometry(1.74, 0.20, 3.44), skirtMat, 0, 0.25, 0);
    addMesh(g, new THREE.BoxGeometry(1.78, 0.10, 0.36), skirtMat, 0, 0.20, 1.64); // 前下巴分流器

    // 主車身（銀白楔形）
    addMesh(g, new THREE.BoxGeometry(1.72, 0.36, 3.32), silver, 0, 0.50, -0.02);

    // 車頭前傾楔形引擎蓋 + 貫穿式LED燈條
    const hood = addMesh(g, new THREE.BoxGeometry(1.66, 0.22, 1.15), silver, 0, 0.64, 1.08, 0.14, 0, 0);
    hood.castShadow = true;
    addMesh(g, new THREE.BoxGeometry(1.68, 0.055, 0.08), ledFront, 0, 0.52, 1.68, 0, 0, 0, false, false);
    addMesh(g, new THREE.BoxGeometry(1.64, 0.16, 0.10), skirtMat, 0, 0.38, 1.66, 0, 0, 0, false, false);

    // 兩側銳利切角葉子板腰線（圖1、圖2招牌折線）
    for (const sx of [-0.84, 0.84]) {
      addMesh(g, new THREE.BoxGeometry(0.12, 0.30, 3.18), sideSilver, sx, 0.56, -0.02, 0, 0, sx > 0 ? -0.16 : 0.16);
      // 葉子板側邊琥珀色攝影機飾條
      addMesh(g, new THREE.BoxGeometry(0.05, 0.06, 0.24), getGlowMat(0xff7b00, 0xff5400, 0.9), sx * 1.04, 0.64, 0.62, 0, 0, 0, false, false);
    }

    // 全景深色琉璃車頂艙蓋（前檔極度傾斜＋流線斜背 Fastback）
    addMesh(g, new THREE.BoxGeometry(1.36, 0.32, 1.25), glassMat, 0, 0.88, -0.08, 0, 0, 0, false, false);
    addMesh(g, new THREE.BoxGeometry(1.34, 0.26, 0.92), glassMat, 0, 0.80, 0.66, 0.36, 0, 0, false, false);   // 大傾角前擋風玻璃
    addMesh(g, new THREE.BoxGeometry(1.34, 0.26, 1.05), glassMat, 0, 0.79, -0.88, -0.28, 0, 0, false, false); // 斜背尾窗
    // 車頂銀色邊框結構線
    for (const sx of [-0.68, 0.68]) {
      addMesh(g, new THREE.BoxGeometry(0.06, 0.05, 1.28), silver, sx, 1.03, -0.08, 0, 0, 0, false, false);
    }

    // 車尾翹尾翼與貫穿式紅光尾燈
    addMesh(g, new THREE.BoxGeometry(1.66, 0.24, 0.48), silver, 0, 0.66, -1.46, -0.10, 0, 0);
    addMesh(g, new THREE.BoxGeometry(1.68, 0.06, 0.08), ledRear, 0, 0.66, -1.70, 0, 0, 0, false, false);
    addMesh(g, new THREE.BoxGeometry(1.58, 0.24, 0.14), skirtMat, 0, 0.36, -1.66, 0, 0, 0, false, false);

    // 四顆大型運動輪胎與星芒銀黑輪圈
    const tireMat = getMat(0x16181d, 0.88, 0.1);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xe6ebf0, roughness: 0.25, metalness: 0.8 });
    const tireGeo = getGeo("tsTire", () => new THREE.CylinderGeometry(0.38, 0.38, 0.26, 16));
    const rimGeo = getGeo("tsRim", () => new THREE.CylinderGeometry(0.28, 0.28, 0.275, 12));
    const spokeGeo = getGeo("tsSpoke", () => new THREE.BoxGeometry(0.29, 0.50, 0.065));
    [[-0.84, 1.04], [0.84, 1.04], [-0.84, -1.04], [0.84, -1.04]].forEach(([wx, wz]) => {
      addMesh(g, tireGeo, tireMat, wx, 0.38, wz, 0, 0, _PI * 0.5, false, false);
      addMesh(g, rimGeo, rimMat, wx, 0.38, wz, 0, 0, _PI * 0.5, false, false);
      for (let k = 0; k < 3; k++) {
        addMesh(g, spokeGeo, skirtMat, wx + (wx > 0 ? 0.01 : -0.01), 0.38, wz, (k * _PI) / 3, 0, 0, false, false);
      }
    });

    // 駕駛座人物剪影
    seat.userData.torso = addMesh(seat, getGeo("tsTor", () => new THREE.BoxGeometry(0.40, 0.34, 0.24)), getMat(0xa9e8c8, 0.7), 0, 0.72, 0.02, -0.15, 0, 0, false, false);
    addMesh(seat, getGeo("tsHd", () => new THREE.SphereGeometry(0.18, 8, 6)), getMat(0xffdcc8, 0.6), 0, 0.96, 0.0, 0, 0, 0, false, false);
  } else if (kind === "car") {
    addMesh(g, getGeo("cBody", () => new THREE.BoxGeometry(1.6, 0.52, 3.0)), getMat(col, 0.45, 0.25), 0, 0.52, 0);
    addMesh(g, getGeo("cCab", () => new THREE.BoxGeometry(1.34, 0.48, 1.65)), getGlowMat(0xdaf4fc, 0x90e0ef, 0.2, 0.72), 0, 0.98, -0.15, 0, 0, 0, false, false);
    const wGeo = getGeo("cWhl", () => new THREE.CylinderGeometry(0.32, 0.32, 0.24, 8)), wMat = getMat(0x222629, 0.85, 0.1);
    [[-0.82, 0.95], [0.82, 0.95], [-0.82, -0.95], [0.82, -0.95]].forEach(([wx, wz]) => addMesh(g, wGeo, wMat, wx, 0.32, wz, 0, 0, _PI * 0.5, false, false));
    const torso = addMesh(seat, getGeo("dTor", () => new THREE.BoxGeometry(0.42, 0.38, 0.26)), getMat(0xef476f, 0.8, 0), 0, 0.86, 0.05, 0, 0, 0, false, false);
    addMesh(seat, getGeo("dHd", () => new THREE.SphereGeometry(0.2, 7, 5)), getMat(0xffcdb2, 0.78, 0), 0, 1.15, 0.05, 0, 0, 0, false, false);
    seat.userData.torso = torso;
  } else if (kind === "moto") {
    const dk = getMat(0x252a34, 0.75, 0.2), wGeo = getGeo("mWhl", () => new THREE.CylinderGeometry(0.26, 0.26, 0.16, 8));
    addMesh(g, wGeo, dk, 0, 0.26, 0.62, 0, 0, _PI * 0.5, false, false);
    addMesh(g, wGeo, dk, 0, 0.26, -0.62, 0, 0, _PI * 0.5, false, false);
    addMesh(g, getGeo("mBody", () => new THREE.BoxGeometry(0.34, 0.3, 1.18)), getMat(col, 0.5, 0.2), 0, 0.52, 0);
    addMesh(g, getGeo("mBar", () => new THREE.BoxGeometry(0.7, 0.08, 0.08)), dk, 0, 0.88, 0.42, 0, 0, 0, false, false);
    const torso = addMesh(seat, getGeo("mTor", () => new THREE.BoxGeometry(0.42, 0.5, 0.26)), getMat(0xef476f, 0.8, 0), 0, 0.96, -0.08, 0.2, 0, 0, false, false);
    addMesh(seat, getGeo("mHd", () => new THREE.SphereGeometry(0.22, 7, 5)), getMat(0xffcdb2, 0.78, 0), 0, 1.38, -0.02, 0, 0, 0, false, false);
    seat.userData.torso = torso;
  } else {
    const dk = getMat(0x212529, 0.85, 0.1), wGeo = getGeo("bWhl", () => new THREE.CylinderGeometry(0.34, 0.34, 0.12, 8));
    addMesh(g, wGeo, dk, 0, 0.34, 0.65, 0, 0, _PI * 0.5, false, false);
    addMesh(g, wGeo, dk, 0, 0.34, -0.65, 0, 0, _PI * 0.5, false, false);
    addMesh(g, getGeo("bFrm", () => new THREE.BoxGeometry(0.12, 0.12, 1.25)), getMat(col, 0.55, 0.25), 0, 0.55, 0, -0.1, 0, 0, false, false);
    addMesh(g, getGeo("bBar", () => new THREE.BoxGeometry(0.58, 0.07, 0.07)), dk, 0, 0.92, 0.46, 0, 0, 0, false, false);
    const torso = addMesh(seat, getGeo("mTor", () => new THREE.BoxGeometry(0.42, 0.5, 0.26)), getMat(0x06d6a0, 0.8, 0), 0, 1.0, -0.08, 0.18, 0, 0, false, false);
    addMesh(seat, getGeo("mHd", () => new THREE.SphereGeometry(0.22, 7, 5)), getMat(0xffcdb2, 0.78, 0), 0, 1.42, -0.02, 0, 0, 0, false, false);
    seat.userData.torso = torso;
  }
  g.add(seat);
  return { mesh: g, seat };
}

const TLM = {};
const tlm = (c, e) => TLM[c] || (TLM[c] = new THREE.MeshStandardMaterial({ color: c, emissive: e }));
function createTrafficLight(x, y, z, rotY) {
  const tl = new THREE.Group(); tl.position.set(x, y, z); tl.rotation.y = rotY;
  const hm = getMat(0x2b303a, 0.65, 0.25);
  addMesh(tl, getGeo("tlP", () => new THREE.CylinderGeometry(0.11, 0.14, 3.2, 6)), hm, 0, 1.6, 0, 0, 0, 0, false, false);
  addMesh(tl, getGeo("tlB", () => new THREE.BoxGeometry(0.44, 1.2, 0.4)), hm, 0, 2.95, 0, 0, 0, 0, false, false);
  const bGeo = getGeo("tlL", () => new THREE.SphereGeometry(0.12, 7, 5));
  const r = addMesh(tl, bGeo, tlm(0xff4d4d, 0xd90429), 0, 3.28, 0.21, 0, 0, 0, false, false);
  const yB = addMesh(tl, bGeo, tlm(0xffbe0b, 0xff9f1c), 0, 2.95, 0.21, 0, 0, 0, false, false);
  const gr = addMesh(tl, bGeo, tlm(0x38b000, 0x2ec4b6), 0, 2.62, 0.21, 0, 0, 0, false, false);
  trafficLights.push({ r, y: yB, g: gr }); scene.add(tl); addCollider(x, z, 0.24, 0.24);
}

const drivable = (x, z, mg, v) => onPlatform(x, z) && (v.mesh.position.y > TOP_Y + 0.6 || !hitCollider(x, z, mg * 0.65));
function knock(v) {
  const p = v.mesh.position;
  for (const o of vehicles) {
    const x = o.mesh.position.x - p.x, z = o.mesh.position.z - p.z;
    if (o !== v && !o.air && Math.hypot(x, z) < 2.7 && Math.abs(o.mesh.position.y - p.y) < 1.5) {
      o.air = new THREE.Vector3(x * 5, 13, z * 5);
      if (v.state === "player" && window.Police) Police.alert();
    }
  }
}
function flyVehicles(dt) {
  for (const o of vehicles) {
    if (!o.air) continue;
    const p = o.mesh.position;
    o.air.y -= 28 * dt; p.addScaledVector(o.air, dt); o.mesh.rotation.x += 6 * dt; o.mesh.rotation.z += 4 * dt;
    if (p.y > TOP_Y || o.air.y > 0) continue;
    o.air = null; p.y = TOP_Y; o.mesh.rotation.set(0, o.rotY, 0); o.curSpd = 0;
    if (o.state === "npc") { p.x = _constrain(p.x, -63, 63); p.z = _constrain(p.z, -63, 63); o.recT = 1.6; }
  }
}
const walkable = (x, z, r = 0.34) => onPlatform(x, z, r) && !hitCollider(x, z, r);

function safeExitPos(v) {
  const angles = [v.rotY + _PI * 0.5, v.rotY - _PI * 0.5, v.rotY + _PI, v.rotY];
  for (const a of angles) {
    const ex = v.mesh.position.x + Math.sin(a) * 1.75, ez = v.mesh.position.z + Math.cos(a) * 1.75;
    if (walkable(ex, ez, 0.34)) return new THREE.Vector3(ex, TOP_Y, ez);
  }
  return v.mesh.position.clone().setY(TOP_Y);
}

function buildRoadGraph() {
  const n = gridCoords.length;
  gridCoords.forEach(x => gridCoords.forEach(z => roadNodes.push({ pos: new THREE.Vector3(x, TOP_Y, z), nb: [] })));
  for (let i = 0; i < n * n; i++) for (const j of [i + n, i % n < n - 1 ? i + 1 : -1]) if (j >= 0 && j < n * n) {
    const x = (roadNodes[i].pos.x + roadNodes[j].pos.x) / 2, z = (roadNodes[i].pos.z + roadNodes[j].pos.z) / 2;
    if (x > 27 && x < 59 && z < -27 && z > -59) continue;
    roadNodes[i].nb.push(j); roadNodes[j].nb.push(i);
  }
}

function createRig(sc, pc) {
  const rig = new THREE.Group(), piv = new THREE.Group(); rig.add(piv);
  addMesh(piv, getGeo("rTor", () => new THREE.BoxGeometry(0.46, 0.62, 0.28)), getMat(sc, 0.8, 0), 0, 0.92, 0);
  addMesh(piv, getGeo("rHd", () => new THREE.SphereGeometry(0.24, 7, 5)), getMat(0xffcdb2, 0.78, 0), 0, 1.46, 0, 0, 0, 0, false, false);
  const lGeo = getGeo("rLeg", () => new THREE.CylinderGeometry(0.09, 0.08, 0.62, 6)), pMat = getMat(pc, 0.82, 0);
  const aGeo = getGeo("rArm", () => new THREE.CylinderGeometry(0.065, 0.06, 0.54, 6)), sMat = getMat(0xffcdb2, 0.78, 0);
  return {
    rig, piv, shirtCol: sc,
    lL: addMesh(piv, lGeo, pMat, -0.12, 0.31, 0, 0, 0, 0, false, false),
    rL: addMesh(piv, lGeo, pMat, 0.12, 0.31, 0, 0, 0, 0, false, false),
    lA: addMesh(piv, aGeo, sMat, -0.32, 0.92, 0, 0, 0, 0, false, false),
    rA: addMesh(piv, aGeo, sMat, 0.32, 0.92, 0, 0, 0, 0, false, false)
  };
}

// ==========================================
// 2. 小黃人吉祥物路人（圓圓胖胖的黃色大肚小雞：圓潤梨形身體、奶油色大肚皮、綠眼睛、褐色手腳）
// ==========================================
function createNaiwaRig() {
  const rig = new THREE.Group(), piv = new THREE.Group(); rig.add(piv);
  const sm = (c, r = 0.55) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0 });
  const legM = sm(0xf6b41a), armM = sm(0xfbc01f), snoutM = sm(0xffcd2b), brown = sm(0x6e5a2a, 0.7);
  const irisM = sm(0x55b54a, 0.3), pupilM = sm(0x0b0b0b, 0.25), lineM = sm(0x6b4f22, 0.7);
  const BELLY_Y = 0.9, BELLY_HH = 0.28, BELLY_HW = 0.27;  // 肚皮補丁：中心高度、半高、半寬

  // 圓潤的梨形身體：頭與身體相連（沒有脖子），肚子最寬、向前鼓出（z 方向再放大一點）
  const ctrl = [[0, 0.41], [0.20, 0.43], [0.29, 0.50], [0.335, 0.60], [0.355, 0.72], [0.355, 0.84], [0.34, 0.96], [0.31, 1.08],
    [0.27, 1.20], [0.235, 1.31], [0.205, 1.41], [0.185, 1.49], [0.155, 1.55], [0.10, 1.595], [0, 1.62]].map(([r, y]) => new THREE.Vector2(r, y));
  const pts = getGeo("mcPts", () => { const p = new THREE.SplineCurve(ctrl).getPoints(44); p.forEach(q => { q.x = Math.max(0, q.x); }); p[0].x = 0; p[p.length - 1].x = 0; return p; });

  // 身體貼圖：上黃下橘的漸層＋正前方的奶油色大肚皮（依身體剖面算出每個像素的高度與角度，邊緣柔順）
  const tex = getGeo("mcTex", () => {
    const W = 256, H = 256, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const cx = cv.getContext("2d"), img = cx.createImageData(W, H), d = img.data, n = pts.length - 1;
    const top = [255, 205, 45], bot = [243, 166, 16], cream = [241, 215, 170];
    for (let py = 0; py < H; py++) {
      const t = (1 - (py + 0.5) / H) * n, j = Math.min(n - 1, Math.floor(t)), f = t - j;
      const y = pts[j].y + (pts[j + 1].y - pts[j].y) * f, r = pts[j].x + (pts[j + 1].x - pts[j].x) * f;
      const g = Math.min(1, Math.max(0, (y - 0.45) / 0.85)), tt = (y - BELLY_Y) / BELLY_HH;
      for (let px = 0; px < W; px++) {
        const th = ((px + 0.5) / W - 0.5) * 2 * Math.PI;   // 0 = 正前方
        let w = 0;
        if (Math.abs(th) < 1.5 && Math.abs(tt) < 1) {
          const hw = BELLY_HW * (1 - 0.25 * tt) * Math.sqrt(1 - tt * tt);   // 上窄下寬的蛋形
          w = Math.min(1, Math.max(0, (1 - Math.abs(r * Math.sin(th)) / Math.max(hw, 1e-4)) / 0.07));
        }
        const o = (py * W + px) * 4;
        for (let k = 0; k < 3; k++) { const base = bot[k] + (top[k] - bot[k]) * g; d[o + k] = base + (cream[k] - base) * w; }
        d[o + 3] = 255;
      }
    }
    cx.putImageData(img, 0, 0);
    return new THREE.CanvasTexture(cv);
  });
  const bodyM = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0 });
  const body = addMesh(piv, getGeo("mcBody", () => new THREE.LatheGeometry(pts, 28).rotateY(Math.PI)), bodyM, 0, 0, 0);
  body.scale.z = 1.14;

  // 大大的圓眼睛（綠色虹膜＋黑瞳孔，朝前方看），長在頭部前側
  for (const sx of [-1, 1]) {
    const eg = new THREE.Group(); eg.position.set(sx * 0.1, 1.53, 0.158); eg.rotation.y = sx * 0.6; piv.add(eg);
    addMesh(eg, getGeo("mcIris", () => new THREE.SphereGeometry(0.058, 14, 10)), irisM, 0, 0, 0, 0, 0, 0, false, false).scale.set(1, 1.05, 0.45);
    addMesh(eg, getGeo("mcPupil", () => new THREE.SphereGeometry(0.03, 10, 8)), pupilM, -sx * 0.01, 0, 0.016, 0, 0, 0, false, false).scale.set(1, 1.05, 0.6);
  }

  // 一點點凸起的小嘴巴＋細細的嘴線
  addMesh(piv, getGeo("mcSnout", () => new THREE.SphereGeometry(0.06, 12, 9)), snoutM, 0, 1.47, 0.185, 0, 0, 0, false, false).scale.set(0.95, 0.7, 1);
  addMesh(piv, getGeo("mcMouth", () => new THREE.BoxGeometry(0.05, 0.007, 0.02)), lineM, 0, 1.455, 0.238, 0, 0, 0, false, false);

  // 粗粗圓圓的手臂，貼著肚子兩側垂下，末端是褐色的手（掌＋三根小手指），以肩膀為轉軸擺動
  const makeArm = sx => {
    const ag = new THREE.Group(); ag.position.set(sx * 0.275, 1.12, 0); piv.add(ag);
    const ar = new THREE.Group(); ar.rotation.z = sx * 0.22; ag.add(ar);
    addMesh(ar, getGeo("mcShoulder", () => new THREE.SphereGeometry(0.08, 12, 9)), armM, 0, 0, 0, 0, 0, 0, false, false);
    addMesh(ar, getGeo("mcArm", () => new THREE.CylinderGeometry(0.078, 0.066, 0.38, 14)), armM, 0, -0.19, 0, 0, 0, 0, true, false);
    const hand = new THREE.Group(); hand.position.set(0, -0.44, 0.02); ar.add(hand);
    addMesh(hand, getGeo("mcPalm", () => new THREE.SphereGeometry(0.07, 12, 9)), brown, 0, 0, 0, 0, 0, 0, false, false).scale.set(0.95, 1.15, 0.7);
    [-0.04, 0, 0.04].forEach(fx => addMesh(hand, getGeo("mcFing", () => new THREE.SphereGeometry(0.026, 8, 6)), brown, fx, -0.085, 0.01, 0, 0, 0, false, false).scale.set(0.85, 2.0, 0.9));
    return ag;
  };

  // 粗壯上寬下窄的腿＋褐色寬扁的腳（前面有三個腳趾），以髖部為轉軸擺動
  const makeLeg = sx => {
    const lg = new THREE.Group(); lg.position.set(sx * 0.14, 0.5, 0); piv.add(lg);
    addMesh(lg, getGeo("mcLeg", () => new THREE.CylinderGeometry(0.115, 0.07, 0.46, 16)), legM, 0, -0.23, 0, 0, 0, 0, true, false);
    addMesh(lg, getGeo("mcFoot", () => new THREE.SphereGeometry(0.1, 12, 8)), brown, 0, -0.455, 0.07, 0, 0, 0, false, false).scale.set(1.05, 0.38, 1.9);
    [-0.06, 0, 0.06].forEach(tx => addMesh(lg, getGeo("mcToe", () => new THREE.SphereGeometry(0.035, 8, 6)), brown, tx, -0.455, 0.22, 0, 0, 0, false, false).scale.set(0.9, 0.6, 1.7));
    return lg;
  };

  return {
    rig, piv, shirtCol: 0xfbc01f, isMascot: true,
    lL: makeLeg(-1), rL: makeLeg(1), lA: makeArm(-1), rA: makeArm(1)
  };
}

function registerVehicle(spec, parked = false) {
  const { mesh, seat } = createVehicleMesh(spec.kind, spec.c);
  mesh.position.set(spec.x || 0, TOP_Y, spec.z || 0);
  mesh.rotation.y = spec.ry || 0;
  scene.add(mesh);
  const vObj = {
    ...spec, mesh, seat, rotY: spec.ry || 0,
    state: parked ? "parked" : "npc", driver: null,
    drvSpd: 0, curSpd: 0, revT: 0, turnT: _rand(2, 6)
  };
  seat.visible = !parked;
  vehicles.push(vObj);
  interactables.push({
    type: spec.kind, label: `${(spec.kind === "car" || spec.kind === "tesla") ? "駕駛" : "騎乘"}${spec.name}`, v: vObj,
    pos: () => vObj.mesh.position.clone(), exit: () => safeExitPos(vObj)
  });
  return vObj;
}

function spawnNPCsAndDrivers() {
  const pal = [[0xef476f, 0x26547c], [0x06d6a0, 0x1b4332], [0x118ab2, 0x1d3557], [0xff9f1c, 0x3d348b]];
  const carCols = [0x4ea8de, 0xf4a261, 0x90be6d, 0xe76f51, 0x48cae4, 0xb5179e, 0xffbe0b, 0x2ec4b6, 0xf72585, 0x3a86ff];
  const spawnPts = [
    [-30, -28, 0], [30, -28, _PI], [-30, 28, _PI * 0.5], [30, 28, -_PI * 0.5],
    [-48, 0, _PI * 0.5], [48, 0, -_PI * 0.5], [0, -48, 0], [0, 48, _PI],
    [-28, 0, 0], [28, -12, _PI], [-14, -48, _PI * 0.5], [14, 48, -_PI * 0.5],
    [-48, -22, 0], [48, 22, _PI], [-22, 48, _PI * 0.5], [22, -48, -_PI * 0.5],
    [0, 32, 0], [-32, 14, _PI * 0.5], [32, -14, -_PI * 0.5], [14, -32, _PI]
  ];
  const vList = [];
  for (let i = 0; i < 10; i++) {
    if (i === 0) vList.push({ kind: "tesla", canFly: true, c: 0xebeff4, spd: 8.2, name: "特斯拉 Cybercab", x: -4.5, z: 10.5, ry: 0 });
    else vList.push({ kind: "car", c: carCols[i], spd: 6.2 + (i % 3) * 0.4, name: `汽車#${i + 1}`, x: spawnPts[i][0], z: spawnPts[i][1], ry: spawnPts[i][2] });
  }
  [0xff595e, 0xffca3a, 0x7209b7, 0x00b4d8, 0xfb5607].forEach((c, i) => vList.push({ kind: "moto", c, spd: 8.0, name: `機車#${i + 1}`, x: spawnPts[10 + i][0], z: spawnPts[10 + i][1], ry: spawnPts[10 + i][2] }));
  [0xffbe0b, 0x06d6a0, 0xff70a6, 0x8338ec, 0x3a86ff].forEach((c, i) => vList.push({ kind: "bike", c, spd: 5.0, name: `腳踏車#${i + 1}`, x: spawnPts[15 + i][0], z: spawnPts[15 + i][1], ry: spawnPts[15 + i][2] }));

  vList.forEach((s, i) => {
    const k = i, sgn = k & 4 ? 1 : -1, line = RD[(k + (k >> 3)) % 4], along = -42 + (k >> 3) * 31 + (k % 8) * 1.3;
    s.x = s.z = along;
    const vObj = registerVehicle(s, false);
    setLane(vObj, k & 1 ? sgn : 0, k & 1 ? 0 : sgn, line);
    const [sc, pc] = pal[i % 4], r = createRig(sc, pc);
    r.rig.visible = false; r.rig.position.set(s.x, TOP_Y, s.z); scene.add(r.rig);
    const w = { ...r, prev: 0, tgt: 1, tPos: roadNodes[1].pos.clone(), spd: _rand(2.5, 3.3), ph: _rand(_TWO_PI), fly: false, vel: new THREE.Vector3(), rec: 0, stuckT: 0, inVehicle: vObj, cooled: new Map(), boardCooldown: 0 };
    walkers.push(w); vObj.driver = w;
    vObj.seat.userData.torso.material = getMat(sc, 0.8, 0);
  });

  registerVehicle({ kind: "car", c: 0x48cae4, spd: 6.2, name: "停車場青色汽車", x: 33.6, z: -10, ry: 0 }, true);
  registerVehicle({ kind: "car", c: 0xf48c06, spd: 6.2, name: "停車場橘黃汽車", x: 36.4, z: -10, ry: 0 }, true);
  registerVehicle({ kind: "moto", c: 0xb5179e, spd: 8.0, name: "停車場紫色機車", x: 35, z: -7.4, ry: -_PI * 0.5 }, true);

  for (let i = 0; i < 8; i++) {
    const [sc, pc] = pal[i % 4], r = createRig(sc, pc), st = (i * 2) % roadNodes.length;
    r.rig.position.copy(roadNodes[st].pos); scene.add(r.rig);
    const nx = roadNodes[st].nb[0];
    walkers.push({ ...r, prev: st, tgt: nx, tPos: roadNodes[nx].pos.clone(), spd: _rand(2.6, 3.4), ph: _rand(_TWO_PI), fly: false, vel: new THREE.Vector3(), rec: 0, stuckT: 0, inVehicle: null, cooled: new Map(), boardCooldown: 0 });
  }

  // 1 隻吉祥物路人在城鎮散步
  [12].forEach((nwSt, idx) => {
    const nw = createNaiwaRig(), nwNx = roadNodes[nwSt].nb[0];
    nw.rig.position.copy(roadNodes[nwSt].pos); scene.add(nw.rig);
    walkers.push({ ...nw, prev: nwSt, tgt: nwNx, tPos: roadNodes[nwNx].pos.clone(), spd: 2.7 + idx * 0.2, ph: idx * 1.5, fly: false, vel: new THREE.Vector3(), rec: 0, stuckT: 0, inVehicle: null, cooled: new Map(), boardCooldown: 0 });
  });
}

const SEAT_H = 0.485, _q1 = new THREE.Quaternion(), _qy = new THREE.Quaternion(), _e1 = new THREE.Euler(), _UP = new THREE.Vector3(0, 1, 0);
function setSeated(on, sp = 0.13) {
  const p = player; if (!p) return;
  p.sL.visible = p.sR.visible = !!on;
  [[p.lL, p.sL, -1], [p.rL, p.sR, 1]].forEach(([t, sh, d]) => {
    if (t.userData.shoe) t.userData.shoe.visible = !on;
    t.position.set(d * (on ? sp : 0.13), on ? 0.58 : 0.32, on ? 0.32 : 0); t.rotation.set(on ? _PI / 2 : 0, 0, 0); sh.position.set(d * sp, 0.23, 0.64);
  });
  [[p.lA, -1], [p.rA, 1]].forEach(([a, d]) => { a.position.set(d * 0.33, on ? 0.9 : 0.92, on ? 0.13 : 0); a.rotation.set(on ? -0.55 : 0, 0, 0); });
}

function seatOn(obj, off, face = 0) {
  obj.updateWorldMatrix(true, false);
  player.rig.position.copy(obj.localToWorld(_v1.fromArray(off)));
  obj.getWorldQuaternion(_q1);
  _e1.setFromQuaternion(_q1, "YXZ");
  player.seatYaw = _e1.y + face;
  player.rig.rotation.set(_e1.x, player.seatYaw, _e1.z);
}

function spawnElf() {
  const rig = new THREE.Group(), piv = new THREE.Group(); rig.add(piv);
  const M = (c, r = 0.7) => getMat(c, r, 0.03), skin = M(0xffd8c2), lime = M(0xb9f02f, 0.55), pink = M(0xff8fbf), blk = M(0x25282e), mint = M(0xa9e8c8), gold = getMat(0xf2c94c, 0.35, 0.6);
  const starG = getGeo("hStar", () => {
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = i * _PI / 5 - _PI / 2, r = i % 2 ? 0.42 : 1; i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); return g;
  });
  let inHead = false; const HEAD = [];
  const P = (p, g, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = addMesh(p, g, m, x, y, z, rx, ry, rz, false, false); if (inHead && p === piv) HEAD.push(o); return o; };
  const S = (p, c, r, x, y, z, rz = 0) => { const o = P(p, starG, M(c, 0.5), x, y, z, 0, 0, rz); o.scale.set(r, r, r * 0.25); return o; };
  const Bx = (w, h, d) => getGeo(`hb${w}_${h}_${d}`, () => new THREE.BoxGeometry(w, h, d)), Sp = r => getGeo("hs" + r, () => new THREE.SphereGeometry(r, 10, 8));
  const Tr = (r, t, n) => getGeo(`ht${r}_${t}_${n}`, () => new THREE.TorusGeometry(r, t, 4, n));
  // 服裝：薄荷短版上衣＋粉星、白腰帶、斜背黑包
  P(piv, Bx(0.46, 0.42, 0.28), mint, 0, 1.0, 0); P(piv, Bx(0.4, 0.16, 0.24), skin, 0, 0.74, 0);
  S(piv, 0xff7eb6, 0.09, 0, 1.02, 0.145);
  P(piv, Bx(0.5, 0.07, 0.3), M(0xf4f1e8), 0, 0.64, 0); P(piv, Bx(0.06, 0.08, 0.31), M(0xc8f03a), 0.14, 0.64, 0);
  P(piv, getGeo("hNeck", () => new THREE.CylinderGeometry(0.1, 0.11, 0.14, 8)), skin, 0, 1.28, 0);
  P(piv, Tr(0.13, 0.01, 14), gold, 0, 1.24, 0.01, _PI / 2); S(piv, 0xff7eb6, 0.045, 0, 1.13, 0.15);
  P(piv, Bx(0.04, 0.78, 0.02), blk, 0.05, 0.93, 0.15, 0, 0, 0.74);
  P(piv, Bx(0.12, 0.24, 0.3), blk, 0.31, 0.55, 0); S(piv, 0xff7eb6, 0.06, 0.31, 0.56, 0.16);
  P(piv, Sp(0.06), M(0x8fd16a), 0.31, 0.37, 0.12); for (const e of [-0.03, 0.03]) P(piv, Sp(0.02), M(0xffffff), 0.31 + e, 0.42, 0.16); // 青蛙吊飾
  inHead = true;
  // 頭部：精靈長耳、星星大眼、萊姆綠長髮＋粉色挑染
  const hd = P(piv, getGeo("hHd", () => new THREE.SphereGeometry(0.28, 14, 10)), skin, 0, 1.5, 0); hd.scale.set(0.96, 1.05, 0.98);
  P(piv, getGeo("hCap", () => new THREE.SphereGeometry(0.31, 14, 10, 0, _TWO_PI, 0, _PI * 0.46)), lime, 0, 1.51, -0.01);
  P(piv, Bx(0.54, 0.11, 0.1), lime, 0, 1.6, 0.26);
  inHead = false; P(piv, Bx(0.5, 0.95, 0.16), lime, 0, 1.08, -0.2); P(piv, Bx(0.5, 0.2, 0.16), pink, 0, 0.65, -0.2); inHead = true;
  for (const sx of [-1, 1]) {
    P(piv, Bx(0.08, 0.5, 0.12), lime, sx * 0.27, 1.34, 0.02); P(piv, Bx(0.03, 0.36, 0.13), pink, sx * 0.32, 1.3, 0.02);
    P(piv, getGeo("hEar", () => new THREE.ConeGeometry(0.06, 0.34, 4)), skin, sx * 0.4, 1.58, 0, 0, 0, -sx * (_PI / 2 - 0.35));
    P(piv, Sp(0.03), gold, sx * 0.31, 1.46, 0); S(piv, 0xff7eb6, 0.045, sx * 0.31, 1.39, 0);
    P(piv, getGeo("hEye", () => new THREE.CircleGeometry(0.07, 12)), M(0x7fd14b), sx * 0.1, 1.465, 0.272);
    P(piv, getGeo("hPup", () => new THREE.CircleGeometry(0.035, 10)), M(0x2f6b2a), sx * 0.1, 1.465, 0.275);
    S(piv, 0xffffff, 0.025, sx * 0.1, 1.465, 0.279); P(piv, Bx(0.15, 0.02, 0.01), blk, sx * 0.1, 1.535, 0.266);
    P(piv, getGeo("hBl", () => new THREE.CircleGeometry(0.04, 8)), M(0xffa8b8), sx * 0.16, 1.41, 0.236);
  }
  P(piv, Bx(0.06, 0.015, 0.01), M(0xd85a6a), 0, 1.385, 0.27);
  S(piv, 0xffe14d, 0.06, -0.2, 1.6, 0.27); S(piv, 0xff7eb6, 0.05, 0.22, 1.62, 0.26, 0.3);
  inHead = false;
  // 四肢：手環、黑色工裝褲（粉星＋螢光綠束帶）、厚底星星球鞋
  const shoe = () => {
    const g = new THREE.Group(); g.position.set(0, -0.31, 0.06);
    P(g, Bx(0.22, 0.09, 0.38), M(0xf4f4ef), 0, 0.045, 0); P(g, Bx(0.19, 0.12, 0.3), M(0xcfe8c8), 0, 0.15, -0.02);
    P(g, Bx(0.17, 0.07, 0.1), pink, 0, 0.12, 0.16); S(g, 0xff7eb6, 0.05, 0, 0.18, 0.05); return g;
  };
  const pantG = getGeo("hLeg", () => new THREE.CylinderGeometry(0.13, 0.15, 0.62, 8)), pantM = M(0x2a2d33, 0.8);
  const leg = x => {
    const l = P(piv, pantG, pantM, x, 0.32, 0); S(l, 0xff7eb6, 0.06, 0, 0.02, 0.15);
    P(l, getGeo("hStrap", () => new THREE.CylinderGeometry(0.153, 0.153, 0.05, 8)), M(0xc8f03a), 0, 0.12, 0);
    l.userData.shoe = shoe(); l.add(l.userData.shoe); return l;
  };
  const lL = leg(-0.13), rL = leg(0.13);
  const shG = getGeo("hShin", () => new THREE.CylinderGeometry(0.12, 0.14, 0.7, 8));
  const sL = P(piv, shG, pantM, -0.13, 0.23, 0.64), sR = P(piv, shG, pantM, 0.13, 0.23, 0.64);
  [sL, sR].forEach(s => { const o = shoe(); o.position.set(0, -0.35, 0.06); s.add(o); s.visible = false; });
  const aG = getGeo("hArm", () => new THREE.CylinderGeometry(0.068, 0.06, 0.56, 8));
  const lA = P(piv, aG, skin, -0.33, 0.92, 0), rA = P(piv, aG, skin, 0.33, 0.92, 0);
  P(lA, Tr(0.075, 0.014, 8), M(0xc8f03a), 0, -0.2, 0, _PI / 2); P(rA, Tr(0.075, 0.014, 8), gold, 0, -0.2, 0, _PI / 2); P(rA, Tr(0.072, 0.014, 8), pink, 0, -0.14, 0, _PI / 2);
  for (const sx of [-0.33, 0.33]) P(piv, getGeo("hSlv", () => new THREE.CylinderGeometry(0.085, 0.085, 0.22, 8)), mint, sx, 1.1, 0);
  HEAD.forEach(m => { m.position.set(m.position.x * 0.8, 1.47 + (m.position.y - 1.5) * 0.8, m.position.z * 0.8); m.scale.multiplyScalar(0.8); }); // 頭部縮小，比例同路人
  rig.position.copy(spawnPos); scene.add(rig);
  player = { rig, piv, lL, rL, lA, rA, sL, sR, spd: 9.2, ph: 0 };
}

function updateCamera() {
  if (fpv) return;
  const dist = viewSize * 1.48;
  const sph = new THREE.Spherical(dist, _constrain(baseSph.phi + THREE.MathUtils.degToRad(pitchDeg), 0.14, _PI * 0.47), baseSph.theta + THREE.MathUtils.degToRad(yawDeg));
  camera.position.copy(lookAtPt).add(_v1.setFromSpherical(sph));
  camera.lookAt(lookAtPt);
  const deg360 = ((Math.round(yawDeg) % 360) + 360) % 360;
  document.getElementById("zoomInfo").textContent = Math.round(viewSize);
  document.getElementById("yawInfo").textContent = `左右 ${deg360}°`;
  document.getElementById("pitchInfo").textContent = `上下 ${Math.round(pitchDeg)}°`;
}

function lockMouse() {
  try { const p = renderer.domElement.requestPointerLock(); if (p) p.catch(() => {}); } catch (e) {}
}
function updateFPV() {
  if (!document.pointerLockElement && !window.camLock) {
    const r = mouseX / innerWidth;
    if (r < 0.04) fpvYaw += 0.03; else if (r > 0.96) fpvYaw -= 0.03;
  }
  if (!player) return;
  const p = player.rig.position;
  const eyeY = activeAct && activeAct.v && (activeAct.v.kind === "car" || activeAct.v.kind === "tesla") ? p.y + 0.95 : p.y + 1.55 * player.rig.scale.y;
  const f = Math.cos(fpvPitch) * fpvDist;
  camera.position.set(p.x - Math.sin(fpvYaw) * f, Math.max(TOP_Y + 0.4, eyeY - Math.sin(fpvPitch) * fpvDist + fpvDist * 0.25), p.z - Math.cos(fpvYaw) * f);
  camera.lookAt(p.x + Math.sin(fpvYaw) * Math.cos(fpvPitch) * 10, eyeY + Math.sin(fpvPitch) * 10, p.z + Math.cos(fpvYaw) * Math.cos(fpvPitch) * 10);
}

function bindEvents() {
  const dom = renderer.domElement;
  dom.addEventListener("pointerdown", (e) => { dom.focus(); if (fpv) lockMouse(); dragging = true; px = e.clientX; py = e.clientY; });
  window.addEventListener("pointermove", (e) => {
    mouseX = e.clientX;
    if (window.camLock) return;
    if (!dragging && !(fpv && e.pointerType === "mouse")) return;
    const touch = e.pointerType !== "mouse" || !fpv;
    const dx = touch ? e.clientX - px : e.movementX, dy = touch ? e.clientY - py : e.movementY;
    px = e.clientX; py = e.clientY;
    if (fpv) { fpvYaw -= dx * 0.005; fpvPitch = _constrain(fpvPitch - dy * 0.004, -0.8, 0.8); }
    else { yawDeg = (yawDeg - dx * 0.35) % 360; pitchDeg = _constrain(pitchDeg - dy * 0.22, -45, 45); updateCamera(); }
  });
  window.addEventListener("pointerup", () => dragging = false);
  document.getElementById("resetCam").addEventListener("click", () => { fpv = false; yawDeg = 0; pitchDeg = 0; updateCamera(); syncHUD(); dom.focus(); });
  document.querySelectorAll(".pill").forEach(b => b.addEventListener("click", () => {
    timeOffset = parseFloat(b.dataset.p) * DAY_SEC - ((_nowMs() * 0.001) % DAY_SEC);
    if (timeOffset < 0) timeOffset += DAY_SEC;
    dom.focus();
  }));

  window.addEventListener("beforeunload", e => { e.preventDefault(); e.returnValue = ""; });
  const exitActive = () => {
    if (!activeAct) return;
    if (activeAct.type === "swing") activeAct.entry.occ = false;
    else if (activeAct.v) {
      const v = activeAct.v;
      v.driver = null; v.state = "parked"; v.drvSpd = 0; v.curSpd = 0; v.seat.visible = false; v.mesh.rotation.x = 0; v.mesh.position.y = TOP_Y;
    }
    player.rig.visible = showMe();
    player.rig.position.copy(activeAct.exit());
    player.rig.rotation.set(0, player.seatYaw || 0, 0);
    player.piv.rotation.set(0, 0, 0);
    player.piv.position.set(0, 0, 0);
    setSeated(false);
    activeAct = null; syncHUD();
  };

  window.exitActive = exitActive;

  const handleKey = (e, down) => {
    if (down && window.Police && Police.locked && !Keys.is(e, "view")) return;
    const is = id => Keys.is(e, id), alt = k => e.code === k && !Keys.used(k);
    if (is("w") || alt("ArrowUp")) { keys.w = down; e.preventDefault(); }
    if (is("a") || alt("ArrowLeft")) { keys.a = down; e.preventDefault(); }
    if (is("s") || alt("ArrowDown")) { keys.s = down; e.preventDefault(); }
    if (is("d") || alt("ArrowRight")) { keys.d = down; e.preventDefault(); }
    if (is("up")) { keys.space = down; if (activeAct && activeAct.v && activeAct.v.canFly) e.preventDefault(); }
    if (is("down")) keys.shift = down;
    if (down && is("view") && !e.repeat) {
      fpv = !fpv;
      if (fpv) lockMouse(); else if (document.exitPointerLock) document.exitPointerLock();
      if (fpv) { fpvYaw = player ? player.rig.rotation.y : 0; toast("👁️ 已切換為第一人稱視角（滾輪可拉近拉遠看主角）", "rgba(19,115,51,0.94)", 1800); }
      else { updateCamera(); toast("🛸 已切換回空中攝影機", "rgba(29,99,184,0.94)", 1500); }
      syncHUD();
    }
    if (down && is("unstuck") && !e.repeat) {
      exitActive(); faintTimer = 0; player.piv.rotation.set(0, 0, 0); player.rig.rotation.set(0, 0, 0);
      const p = player.rig.position, d = n => n.pos.distanceTo(p);
      const n = roadNodes.filter(n => d(n) > 3 && walkable(n.pos.x, n.pos.z, 0.6)).sort((a, b) => d(a) - d(b))[0];
      if (n) p.copy(n.pos);
      toast("🧭 已脫困到附近路口", "rgba(19,115,51,0.94)"); syncHUD();
    }
    if (down && is("act") && !e.repeat && !activeAct && nearAct && faintTimer <= 0) {
      activeAct = nearAct;
      if (activeAct.type === "swing") { activeAct.entry.occ = true; setSeated(true); }
      else if (activeAct.type === "slide") { slideT = 0; setSeated(true); }
      else if (activeAct.type === "play") toast(activeAct.msg(), "rgba(114,9,183,0.94)");
      else if (activeAct.type === "ride") { activeAct.obj = activeAct.seat(); setSeated(true, activeAct.spread); }
      else if (activeAct.type === "bench") {
        const b = activeAct, bp = b.pos();
        player.rig.position.set(bp.x - Math.sin(b.rotY) * 0.04, TOP_Y + 0.13, bp.z - Math.cos(b.rotY) * 0.04);
        player.rig.rotation.set(0, b.rotY, 0); player.seatYaw = b.rotY; setSeated(true);
      } else {
        const v = activeAct.v;
        if (v.state === "npc" && v.driver) {
          const kicked = v.driver;
          if (window.Police) Police.alert();
          kicked.inVehicle = null; kicked.boardCooldown = 3.5;
          kicked.rig.visible = true; kicked.rig.position.copy(safeExitPos(v));
          const nearest = roadNodes.reduce((b, n, idx) => n.pos.distanceTo(kicked.rig.position) < roadNodes[b].pos.distanceTo(kicked.rig.position) ? idx : b, 0);
          kicked.prev = nearest; kicked.tgt = roadNodes[nearest].nb[0]; kicked.tPos = roadNodes[kicked.tgt].pos.clone();
          toast(`🚗 已駕駛${v.name}，原駕駛已下車！警車出動了！`, "rgba(230,57,70,0.92)");
        }
        v.driver = "player"; v.state = "player"; v.drvSpd = 0; v.curSpd = 0;
        v.seat.visible = false; if (v.kind === "car" || v.kind === "tesla") setSeated(true, 0.1);
        v.seat.userData.torso.material = getMat(0xb6f0d0, 0.8, 0);
      }
      syncHUD();
    }
    if (down && is("exit")) exitActive();
  };
  window.addEventListener("keydown", (e) => handleKey(e, true), { passive: false });
  window.addEventListener("keyup", (e) => handleKey(e, false));
  window.addEventListener("blur", () => { keys.w = keys.a = keys.s = keys.d = keys.space = keys.shift = false; dragging = false; });
  document.querySelectorAll(".dbtn").forEach(b => {
    b.addEventListener("pointerdown", (e) => { e.stopPropagation(); keys[b.dataset.k] = true; });
    b.addEventListener("pointerup", () => keys[b.dataset.k] = false);
  });
}

function mouseWheel(e) {
  if (window.camLock) return false;
  if (fpv) fpvDist = _constrain(fpvDist + e.delta * 0.01, 0, 14);
  else { viewSize = _constrain(viewSize + e.delta * 0.035, 24, 220); updateCamera(); }
  return false;
}
function windowResized() {
  if (typeof resizeCanvas === "function") resizeCanvas(window.innerWidth, window.innerHeight);
  if (camera && renderer) { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); }
}

function syncHUD() {
  const pr = document.getElementById("prompt"), st = document.getElementById("status");
  const vMode = fpv ? "第一人稱" : "空中視角";
  if (faintTimer > 0) { st.innerHTML = `狀態：<strong style="color:#d62828">💫 被撞倒了，正在爬起來…</strong>`; pr.style.display = "none"; return; }
  if (activeAct) {
    const n = activeAct.v ? `駕駛${activeAct.v.name}` : `${activeAct.label}中`;
    st.innerHTML = `狀態：<strong style="color:#0f766e">${n}（${vMode}）</strong>`;
    pr.style.display = "block"; pr.innerHTML = activeAct.v && activeAct.v.canFly ? `${n} ｜ <span class="key">${Keys.label("up")}</span> 飛行 ／ <span class="key">${Keys.label("down")}</span> 下降 ｜ <span class="key">${Keys.label("exit")}</span> 離開` : `${n} ｜ 按 <span class="key">${Keys.label("exit")}</span> 離開`;
    if (window.nearBalloon && nearBalloon()) pr.innerHTML = `靠近熱氣球 ｜ 按 <span class="key">${Keys.label("act")}</span> 乘坐`;
  } else {
    st.innerHTML = `狀態：<strong>徒步探索中（${vMode}）</strong>`;
    if (nearAct) {
      const actTxt = nearAct.v && nearAct.v.state === "npc" ? `駕駛「${nearAct.v.name}」` : nearAct.label;
      pr.style.display = "block"; pr.innerHTML = `靠近${actTxt} ｜ 按 <span class="key">${Keys.label("act")}</span> 互動`;
    } else pr.style.display = "none";
  }
}

function updateDayNight(sec) {
  const ph = ((sec + timeOffset) % DAY_SEC) / DAY_SEC;
  const hrs = ph * 24, hh = Math.floor(hrs), mm = Math.floor((hrs - hh) * 60);
  const tStr = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  const ang = (ph - 0.25) * _PI * 2;
  dirLight.position.set(Math.cos(ang) * 90, Math.max(12, Math.sin(ang) * 90 + 16), 55 * Math.cos(ph * _PI));
  const cN = new THREE.Color(0x0d1b2a), cD = new THREE.Color(0xbfdcf2), cDk = new THREE.Color(0xe76f51), sky = new THREE.Color();
  let night = 0, lbl = "☀️";
  if (ph >= 0.22 && ph < 0.30) { const t = (ph - 0.22) / 0.08; sky.lerpColors(cN, cD, t); night = 1 - t; lbl = "🌅"; }
  else if (ph >= 0.30 && ph < 0.70) { sky.copy(cD); night = 0; }
  else if (ph >= 0.70 && ph < 0.80) { const t = (ph - 0.70) / 0.10; sky.lerpColors(t < 0.5 ? cD : cDk, t < 0.5 ? cDk : cN, (t % 0.5) * 2); night = t; lbl = "🌇"; }
  else { sky.copy(cN); night = 1; lbl = "🌙"; }
  scene.background.copy(sky); scene.fog.color.copy(sky);
  dirLight.intensity = 0.22 + (1 - night) * 1.18; hemiLight.intensity = 0.32 + (1 - night) * 0.6;
  lampBulbs.forEach(m => m.emissiveIntensity = 0.18 + night * 2.1); lampPoolMat.opacity = night * 0.9;
  pointLights.forEach(l => l.intensity = night * l.userData.max);
  nightWindows.forEach(w => w.mat.emissiveIntensity = w.day + night * (w.night - w.day));
  const clk = document.getElementById("clock");
  if (clk) { clk.textContent = `${lbl} ${tStr}`; clk.style.background = night > 0.5 ? "#1d3557" : "#e6f4ea"; clk.style.color = night > 0.5 ? "#ffd166" : "#137333"; }
}

function updateTraffic(sec) {
  const c = sec % 30;
  const nextState = c < 13 ? "g" : c < 15 ? "y" : "r";
  if (nextState !== lightState) {
    lightState = nextState;
    const b = document.getElementById("tlBadge");
    if (b) b.textContent = lightState === "g" ? "🟢 綠燈 (行人通行)" : lightState === "y" ? "🟡 黃燈" : "🔴 紅燈 (行人停等)";
  }
  trafficLights.forEach(t => {
    t.g.material.emissiveIntensity = lightState === "g" ? 1.5 : 0.1;
    t.y.material.emissiveIntensity = lightState === "y" ? 1.5 : 0.1;
    t.r.material.emissiveIntensity = lightState === "r" ? 1.5 : 0.1;
  });
}

function updateSwings(sec) { swings.forEach(s => s.piv.rotation.x = Math.sin(sec * 2.5 + s.off) * (s.occ ? 0.55 : 0.32)); }

function updateRidesAndBalloons(dt, sec) {
  if (ferrisWheel) {
    ferrisWheel.rotation.z += dt * 0.35;
    for (let i = 0; i < ferrisCabins.length; i++) ferrisCabins[i].rotation.z = -ferrisWheel.rotation.z;
  }
  if (carouselGrp) {
    carouselGrp.rotation.y += dt * 0.75;
    carouselGrp.children.forEach(ch => { if (ch.userData.baseY !== undefined) ch.position.y = ch.userData.baseY + Math.sin(sec * 3.5 + ch.userData.ph) * 0.25; });
  }
  if (pirateShip) pirateShip.rotation.x = Math.sin(sec * 1.8) * 0.55;
  if (dropCar) {
    const cyc = (sec * 0.35) % 1;
    const h = cyc < 0.65 ? (cyc / 0.65) : (cyc < 0.78 ? 1 : Math.max(0, 1 - Math.pow((cyc - 0.78) / 0.14, 2)));
    dropCar.position.y = 1.6 + h * 13.5;
  }
  if (coasterCar) {
    const a = sec * 1.65;
    coasterCar.position.set(Math.cos(a) * 4.5, 3.2 + Math.sin(a * 2) * 1.4, Math.sin(a) * 3.2);
    coasterCar.rotation.y = -a;
  }
  if (hotBalloon) {
    hotBalloon.position.x = Math.sin(sec * 0.12) * 26;
    hotBalloon.position.z = Math.cos(sec * 0.12) * 22;
    hotBalloon.position.y = TOP_Y + 28 + Math.sin(sec * 0.8) * 1.5;
    hotBalloon.rotation.y = sec * 0.1;
  }
  for (let i = 0; i < balloons.length; i++) balloons[i].g.rotation.z = Math.sin(sec * 2.1 + balloons[i].ph) * 0.08;
}

function updateFountain(sec) {
  if (waterRing) { const s = 0.85 + Math.sin(sec * 3.2) * 0.18; waterRing.scale.set(s, s, 1); }
  drops.forEach(d => {
    const t = (sec * 2.4 + d.ph) % 1;
    d.m.position.set(Math.cos(d.a) * (0.35 + t * 1.4), 2.5 + Math.sin(t * _PI) * 0.9 - t, Math.sin(d.a) * (0.35 + t * 1.4));
  });
}

function stepMove(w, cur, tgt, spd, dt) {
  _v2.subVectors(tgt, cur); _v2.y = 0;
  const d = _v2.length();
  if (d < 0.4) { cur.set(tgt.x, TOP_Y, tgt.z); w.stuckT = 0; return true; }
  _v2.normalize();
  const step = Math.min(spd * dt, d), baseAng = Math.atan2(_v2.x, _v2.z);
  if (lightState !== "g" && !onZebra(cur.x, cur.z, 0.1)) {
    const lookX = cur.x + Math.sin(baseAng) * 0.9, lookZ = cur.z + Math.cos(baseAng) * 0.9;
    if (onZebra(lookX, lookZ, 0.15)) { w.waiting = true; return false; }
  }
  w.waiting = false;
  let moved = false;
  for (const off of [0, 0.7, -0.7, 1.35, -1.35]) {
    const a = baseAng + off, nx = cur.x + Math.sin(a) * step, nz = cur.z + Math.cos(a) * step;
    if (w.ghost > 0 || walkable(nx, nz, 0.3)) { cur.x = nx; cur.z = nz; moved = true; break; }
  }
  w.ghost = Math.max(0, (w.ghost || 0) - dt);
  if (moved) w.stuckT = 0;
  else if ((w.stuckT = (w.stuckT || 0) + dt) > 0.6) { w.ghost = 1.5; w.stuckT = 0; }
  cur.y = TOP_Y;
  let diff = baseAng - w.rig.rotation.y;
  while (diff > _PI) diff -= _TWO_PI; while (diff < -_PI) diff += _TWO_PI;
  w.rig.rotation.y += diff * Math.min(1, dt * 10);
  return false;
}

function updateWalkers(dt) {
  updateClerks(dt);
  walkers.forEach(w => {
    if (w.inVehicle) { w.rig.position.copy(w.inVehicle.mesh.position); return; }
    if (w.boardCooldown > 0) w.boardCooldown = Math.max(0, w.boardCooldown - dt);
    if (w.fly) {
      w.vel.y -= 28 * dt; w.rig.position.addScaledVector(w.vel, dt); w.piv.rotation.x += 8 * dt;
      if (w.rig.position.y <= TOP_Y) { w.rig.position.y = TOP_Y; w.fly = false; w.piv.rotation.set(_PI * 0.5, 0, 0); }
      return;
    }
    if (w.rec > 0) { if ((w.rec -= dt) <= 0) w.piv.rotation.set(0, 0, 0); return; }

    if (stepMove(w, w.rig.position, w.tPos, w.spd, dt)) {
      const nbs = roadNodes[w.tgt].nb.filter(n => n !== w.prev);
      const nx = (nbs.length ? nbs : roadNodes[w.tgt].nb)[Math.floor(Math.random() * (nbs.length || roadNodes[w.tgt].nb.length))];
      w.prev = w.tgt; w.tgt = nx; w.tPos = roadNodes[nx].pos.clone();
    }
    if (w.waiting) { w.lL.rotation.x = 0; w.rL.rotation.x = 0; return; }
    w.ph += dt * w.spd * 3.2;
    const sw = Math.sin(w.ph) * 0.55;
    w.lL.rotation.x = sw; w.rL.rotation.x = -sw; w.lA.rotation.x = -sw * 0.8; w.rA.rotation.x = sw * 0.8;
  });
}

function updateVehicles(dt) {
  flyVehicles(dt);
  vehicles.forEach(v => {
    if (v.state === "parked") { v.curSpd = 0; return; }
    if (v.air) return;
    if (v.recT > 0) { v.curSpd = 0; if ((v.recT -= dt) <= 0) rejoinLane(v); return; }
    if (v.state === "npc") { driveLane(v, dt); }
    if (v.curSpd > 1.2) {
      const hr = (v.kind === "car" || v.kind === "tesla") ? 1.55 : 1.05;
      walkers.forEach(w => { if (!w.inVehicle && !w.fly && w.rec <= 0 && Math.hypot(w.rig.position.x - v.mesh.position.x, w.rig.position.z - v.mesh.position.z) < hr) { w.fly = true; w.rec = 2.4; w.vel.set(_rand(-8, 8), 12, _rand(-8, 8)); } });
      clerks.forEach(c => { if (!c.fly && c.rec <= 0 && Math.hypot(c.rig.position.x - v.mesh.position.x, c.rig.position.z - v.mesh.position.z) < hr) { c.fly = true; c.rec = 2.4; c.vel.set(_rand(-8, 8), 12, _rand(-8, 8)); } });
      if (player && v.state === "npc" && !activeAct && !(window.Police && Police.locked) && faintTimer <= 0 && invulnTimer <= 0 && Math.hypot(player.rig.position.x - v.mesh.position.x, player.rig.position.z - v.mesh.position.z) < hr) {
        faintTimer = 2.4; toast("💥 被車輛撞倒了！正在爬起來..."); syncHUD();
      }
    }
  });
}

function rejoinLane(v) {
  const p = v.mesh.position; let b = null;
  for (const c of RD) { const a = Math.abs(p.x - c), z = Math.abs(p.z - c); if (!b || a < b.d) b = { d: a, c, alongZ: true }; if (z < b.d) b = { d: z, c, alongZ: false }; }
  const fx = Math.sin(v.rotY), fz = Math.cos(v.rotY);
  v.dx = b.alongZ ? 0 : (fx >= 0 ? 1 : -1); v.dz = b.alongZ ? (fz >= 0 ? 1 : -1) : 0; v.line = b.c;
  v.rotY = v.mesh.rotation.y = Math.atan2(v.dx, v.dz);
}
function setLane(v, dx, dz, line) {
  v.dx = dx; v.dz = dz; v.line = line;
  if (dx) v.mesh.position.z = line + dx * 1.75; else v.mesh.position.x = line - dz * 1.75;
  v.rotY = v.mesh.rotation.y = Math.atan2(dx, dz);
}
function driveLane(v, dt) {
  const p = v.mesh.position, dir = v.dx || v.dz, ax = v.dx ? "x" : "z", s = p[ax];
  { const lat = v.dx ? "z" : "x", tg = v.dx ? v.line + v.dx * 1.75 : v.line - v.dz * 1.75; p[lat] += (tg - p[lat]) * Math.min(1, dt * 4); }
  const ped = walkers.some(w => { if (w.inVehicle || w.fly) return false; const x = w.rig.position.x - p.x, z = w.rig.position.z - p.z, f = x * v.dx + z * v.dz; return f > 0 && f < 4.5 && Math.abs(x * v.dz - z * v.dx) < 2.4 && onZebra(w.rig.position.x, w.rig.position.z, 0.3); });
  const red = lightState === "g" && RD.some(c => (c - s) * dir > 7.6 && (c - s) * dir < 9);
  const jam = vehicles.some(o => { if (o === v) return false; const x = o.mesh.position.x - p.x, z = o.mesh.position.z - p.z, f = x * v.dx + z * v.dz; return f > 0 && f < 3.6 && Math.abs(x * v.dz - z * v.dx) < 1.2 && o.mesh.position.y < TOP_Y + 1; });
  const hail = v.canFly && !activeAct && player.rig.position.distanceTo(p) < 4;
  v.wait = jam ? (v.wait || 0) + dt : 0;
  if (v.wait > 5) { v.wait = 0; setLane(v, -v.dx, -v.dz, v.line); return; }
  v.curSpd = red || jam || ped || hail ? 0 : v.spd;
  const ns = s + dir * v.curSpd * dt; p[ax] = ns;
  if (ns * dir > 66) { setLane(v, -v.dx, -v.dz, v.line); return; }
  for (const c of RD) for (const k of [-1, 1]) {
    const nx = v.dx ? 0 : k, nz = v.dx ? k : 0, t = v.dx ? c - nz * 1.75 : c + nx * 1.75;
    if (Math.abs(v.line) === 63 && k * v.line > 0) continue;
    if ((s - t) * (ns - t) < 0 && Math.random() < (Math.abs(c) === 63 && c * dir > 0 ? 1 : 0.2)) { p[ax] = t; setLane(v, nx, nz, c); return; }
  }
}

function updatePlayer(dt, sec) {
  player.rig.scale.setScalar(1);
  if (!player) return;
  if (window.Police && Police.locked) return;
  if (invulnTimer > 0) { invulnTimer = Math.max(0, invulnTimer - dt); player.rig.visible = showMe() && Math.floor(invulnTimer * 12) % 2 === 0; }
  if (faintTimer > 0) {
    faintTimer -= dt; player.piv.rotation.z = _PI * 0.5 * Math.min(1, (2.4 - faintTimer) / 0.25) * Math.min(1, Math.max(0, faintTimer) / 0.6);
    if (faintTimer <= 0) {
      faintTimer = 0; invulnTimer = 2.0; player.piv.rotation.set(0, 0, 0);
      toast("🙋 已經爬起來了，繼續走吧！", "rgba(19,115,51,0.94)"); syncHUD();
    }
    return;
  }

  let near = null, best = 3.4; // 取距離最近的互動物件
  if (!activeAct) for (const it of interactables) {
    if (it.type === "swing" && it.entry.occ) continue;
    const q = it.pos(), d = Math.hypot(q.x - player.rig.position.x, q.z - player.rig.position.z);
    if (d < best) { best = d; near = it; }
  }
  if (near !== nearAct) { nearAct = near; syncHUD(); }

  if (activeAct && activeAct.type === "swing") {
    seatOn(activeAct.entry.piv, [0, -1.5 - SEAT_H, 0]); player.rig.visible = showMe(); return;
  }
  if (activeAct && activeAct.type === "ride") {
    seatOn(activeAct.obj, activeAct.off, activeAct.face); player.rig.visible = showMe(); return;
  }
  if (activeAct && activeAct.type === "play") return;
  if (activeAct && activeAct.type === "bench") { player.rig.visible = showMe(); return; }
  if (activeAct && activeAct.type === "slide") {
    slideT = Math.min(1, slideT + dt * 0.9);
    const th = 0.56 * Math.min(1, slideT * 5);
    player.rig.position.set(-10.8, TOP_Y + 1.53 - slideT * 1.43 - SEAT_H * Math.cos(th), -15.55 + slideT * 2.4 - SEAT_H * Math.sin(th));
    player.rig.rotation.set(th, 0, 0); player.piv.rotation.x = 0; player.rig.visible = showMe();
    if (slideT >= 1) { setSeated(false); player.rig.rotation.set(0, 0, 0); player.rig.position.copy(activeAct.exit()); activeAct = null; syncHUD(); }
    return;
  }
  if (activeAct) {
    const v = activeAct.v;
    const inCar = v.kind === "car" || v.kind === "tesla";
    player.rig.visible = showMe();
    player.rig.position.set(v.mesh.position.x, inCar ? v.mesh.position.y + (v.kind === "tesla" ? 0.2 : 0.32) : TOP_Y + 0.35, v.mesh.position.z);
    if (inCar) player.rig.scale.setScalar(0.56);
    player.rig.rotation.set(0, v.rotY, 0);
    const acc = (keys.w ? 1 : 0) - (keys.s ? 1 : 0), trn = (keys.a ? 1 : 0) - (keys.d ? 1 : 0);
    const topSpd = v.kind === "bike" ? 8.0 : 14.5;
    v.drvSpd = acc !== 0 ? _constrain(v.drvSpd + acc * 24 * dt, -6, topSpd) : v.drvSpd * Math.pow(0.08, dt);
    if (Math.abs(v.drvSpd) > 0.1 || trn !== 0) {
      const dRot = trn * 2.3 * dt * (v.drvSpd >= -0.05 ? 1 : -1);
      v.rotY += dRot; if (fpv) fpvYaw += dRot;
    }
    if (v.canFly) {
      const vy = (keys.space ? 1 : 0) - (keys.shift ? 1 : 0);
      if (vy !== 0) v.mesh.position.y = _constrain(v.mesh.position.y + vy * 11 * dt, TOP_Y, TOP_Y + 34);
      v.mesh.rotation.x = vy !== 0 ? -vy * 0.14 : 0;
    }
    const nx = v.mesh.position.x + Math.sin(v.rotY) * v.drvSpd * dt, nz = v.mesh.position.z + Math.cos(v.rotY) * v.drvSpd * dt;
    const mg = (v.kind === "car" || v.kind === "tesla") ? 0.95 : 0.6;
    if (drivable(nx, v.mesh.position.z, mg, v)) v.mesh.position.x = nx;
    if (drivable(v.mesh.position.x, nz, mg, v)) v.mesh.position.z = nz;
    player.rig.position.y = v.mesh.position.y + 0.35;
    v.curSpd = Math.abs(v.drvSpd); v.mesh.rotation.y = v.rotY;
    if (v.curSpd > 1.2) knock(v);
    return;
  }

  player.rig.visible = showMe();
  player.rig.rotation.x = 0;
  player.rig.rotation.z = 0;
  player.piv.rotation.x = 0;
  const fIn = (keys.w ? 1 : 0) - (keys.s ? 1 : 0), rIn = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
  if (fIn !== 0 || rIn !== 0) {
    const fwd = _v2; camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    const rgt = _v3.crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const dir = _v1.set(0, 0, 0).addScaledVector(fwd, fIn).addScaledVector(rgt, rIn).normalize();
    const nx = player.rig.position.x + dir.x * player.spd * dt, nz = player.rig.position.z + dir.z * player.spd * dt;
    if (walkable(nx, player.rig.position.z) && !hitOtherVehicle(nx, player.rig.position.z, 0.34, null)) player.rig.position.x = nx;
    if (walkable(player.rig.position.x, nz) && !hitOtherVehicle(player.rig.position.x, nz, 0.34, null)) player.rig.position.z = nz;
    let diff = Math.atan2(dir.x, dir.z) - player.rig.rotation.y;
    while (diff > _PI) diff -= _TWO_PI; while (diff < -_PI) diff += _TWO_PI;
    player.rig.rotation.y += diff * Math.min(1, dt * 14);
    player.ph += dt * 14; const sw = Math.sin(player.ph) * 0.7;
    player.lL.rotation.x = sw; player.rL.rotation.x = -sw;
  } else {
    player.lL.rotation.x *= 0.8; player.rL.rotation.x *= 0.8;
    player.lA.rotation.x *= 0.8; player.rA.rotation.x *= 0.8;
  }
}

function buildOuterRing() {
  let g;
  const put = (geo, c, x, y, z) => addMesh(g, geo, getMat(c), x, y, z);
  const B = (w, h, d, c, x = 0, y = 0, z = 0) => put(new THREE.BoxGeometry(w, h, d), c, x, y + h / 2, z);
  const C = (a, b, h, c, x = 0, y = 0, z = 0, n = 14) => put(new THREE.CylinderGeometry(a, b, h, n), c, x, y + h / 2, z);
  const S = (r, c, x = 0, y = 0, z = 0, half) => put(new THREE.SphereGeometry(r, 16, 10, 0, _TWO_PI, 0, half ? _PI / 2 : _PI), c, x, y, z);
  const W = (w, d, floors) => { for (let f = 0; f < floors; f++) addMesh(g, new THREE.BoxGeometry(w + 0.1, 0.9, d + 0.1), getGlowMat(0x9fd8f0, 0xffc35c, 0.25, 1, true), 0, 1.4 + f * 1.8, 0); };
  const row = (n, step, fn) => { for (let i = 0; i < n; i++) fn((i - (n - 1) / 2) * step, i); };
  const L = [
    ["影城", 9, () => { B(14, 7, 8, 0x5a189a); B(10, 2, 0.5, 0xffd166, 0, 4, 4.2); row(4, 3, x => B(2, 2.6, 0.2, 0x222233, x, 0, 4.1)); return [14, 8]; }],
    ["百貨公司", 15, () => { B(15, 12, 9, 0xf3e9dc); W(15, 9, 6); B(16, 0.6, 10, 0xc9184a, 0, 12); B(5, 0.3, 2, 0xc9184a, 0, 3, 5); return [15, 9]; }],
    ["展覽廳", 9, () => { B(16, 3, 9, 0xe9ecef); row(3, 5.2, x => S(3, 0x90e0ef, x, 3, 0, true)); return [16, 9]; }],
    ["健身房", 8, () => { B(12, 6, 8, 0x343a40); W(12, 8, 3); C(0.2, 0.2, 5, 0xadb5bd, 0, 6.8).rotation.z = _PI / 2; row(2, 5, x => C(1, 1, 0.7, 0xff6b35, x, 6.65).rotation.z = _PI / 2); return [12, 8]; }],
    ["海灘", 6, () => { B(20, 0.08, 10, 0xf2d79b, 0, 0, 3); B(20, 0.1, 9, 0x1fa2d6, 0, 0, -6); row(4, 4.5, (x, i) => { C(0.08, 0.08, 2.4, 0xffffff, x, 0, 3); C(0, 1.5, 0.8, [0xff595e, 0xffca3a][i % 2], x, 2.2, 3); B(0.8, 0.15, 1.8, 0x4ea8de, x + 1, 0.2, 4); }); return null; }],
    ["雪山", 17, () => { [[0, 10, 15, -2], [-6, 6, 9, 1], [6, 7, 11, 0]].forEach(([x, r, h, z]) => { C(0, r, h, 0x6b705c, x, 0, z, 9); C(0, r * 0.36, h * 0.36, 0xffffff, x, h * 0.65, z, 9); }); return [16, 11]; }],
    ["露營區", 5, () => { row(3, 6, (x, i) => C(0, 2.2, 2.4, [0xe76f51, 0x2a9d8f, 0xe9c46a][i], x, 0, -2, 4)); C(1, 1.2, 0.3, 0x6c584c, 0, 0, 4); C(0, 0.6, 1.3, 0xff7b00, 0, 0.3, 4); row(2, 4, x => B(2, 0.4, 0.6, 0x8d5524, x, 0, 4)); return null; }],
    ["體育場", 8, () => { const t = put(new THREE.TorusGeometry(7, 2, 8, 28), 0xdee2e6, 0, 1.6, 0); t.rotation.x = _PI / 2; t.scale.y = 0.65; C(5.5, 5.5, 0.15, 0x55a630).scale.z = 0.65; return [18, 11]; }],
    ["學校", 10, () => { B(17, 6, 6, 0xd4a373); W(17, 6, 3); B(4, 8, 6.4, 0xbc6c25); C(1, 1, 0.2, 0xffffff, 0, 6.6, 3.3).rotation.x = _PI / 2; return [17, 6.4]; }],
    ["水族館", 9, () => { C(7, 7, 4, 0x0077b6); S(6.5, 0x48cae4, 0, 4, 0, true).scale.y = 0.7; S(1.4, 0xff9f1c, 0, 6, 6).scale.set(1.5, 0.8, 0.5); C(0, 1, 1.5, 0xff9f1c, -2.6, 5.3, 6).rotation.z = -_PI / 2; return [13, 13]; }],
    ["天文台", 12, () => { C(5, 5.5, 6, 0xced4da); S(5, 0xf8f9fa, 0, 6, 0, true); C(0.7, 0.9, 6, 0x495057, 0, 7.5, 2).rotation.x = 0.8; return [11, 11]; }],
    ["風車農場", 14, () => { B(16, 0.1, 10, 0xa47148); row(7, 2.2, x => B(0.8, 0.5, 9, 0x70a339, x)); C(0.4, 0.8, 10, 0xffffff, 0, 0, -4); row(2, 0, (x, i) => B(9, 0.7, 0.2, 0xe5e5e5, 0, 9.4, -3.4).rotation.z = i * _PI / 2 + 0.4); return null; }],
    ["火車站", 9, () => { B(14, 5, 6, 0x9c6644); B(15, 0.6, 7, 0x343a40, 0, 5); B(3, 8, 3, 0xede0d4); B(18, 0.2, 2, 0x555555, 0, 0, -5); row(3, 5, x => B(4.6, 2, 2, 0xd62828, x, 0.2, -5)); return [18, 9]; }],
    ["燈塔", 17, () => { C(4, 5, 1, 0x8d99ae); row(5, 0, (x, i) => C(2 - i * 0.2, 2.2 - i * 0.2, 2.5, i % 2 ? 0xffffff : 0xd00000, 0, 1 + i * 2.5)); S(1.2, 0xffee88, 0, 14.5); C(0, 1.6, 1.4, 0x333333, 0, 15.3); return [8, 8]; }],
    ["度假飯店", 18, () => { B(10, 15, 7, 0xf4a6a6); W(10, 7, 8); B(14, 3, 9, 0xfff1e6); C(0, 4, 3, 0x9d4edd, 0, 15, 0, 4); return [14, 9]; }],
    ["游泳池", 6, () => { B(16, 0.2, 11, 0xf1faee); B(12, 0.1, 7, 0x00b4d8, 0, 0.2); row(3, 3, x => B(11.6, 0.05, 0.12, 0xff595e, 0, 0.32, x)); B(1.6, 3, 1.6, 0xadb5bd, -7.2); B(4, 0.2, 1, 0xffd166, -5.5, 3); return null; }],
    ["籃球場", 7, () => { B(16, 0.1, 10, 0xe07a5f); C(2, 2, 0.12, 0xf4f1de); row(2, 15, x => { C(0.15, 0.15, 3.5, 0x333333, x); B(0.2, 1.4, 2, 0xffffff, x, 3); }); return null; }],
    ["溫室花園", 8, () => { addMesh(g, new THREE.CylinderGeometry(4.5, 4.5, 13, 16, 1, false, 0, _PI), getGlowMat(0xd8f3dc, 0x95d5b2, 0.2, 0.45), 0, 0, 0, 0, 0, _PI / 2); row(6, 2, (x, i) => { S(0.9, 0x40916c, x, 0.8); S(0.3, [0xff70a6, 0xffd166][i % 2], x, 1.8); }); return [13, 9]; }],
    ["寶塔", 18, () => { row(5, 0, (x, i) => { C(3 - i * 0.4, 3 - i * 0.4, 2, 0xb23a48, 0, i * 3, 0, 8); C(2.6 - i * 0.4, 4.6 - i * 0.5, 1, 0x2d6a4f, 0, i * 3 + 2, 0, 8); }); C(0.1, 0.3, 3, 0xffd166, 0, 15); return [7, 7]; }],
    ["音樂廳", 11, () => { B(16, 1, 10, 0xadb5bd); row(4, 3.6, (x, i) => { const s = S(4.5 - Math.abs(i - 1.5), 0xfefefe, x, 1, 0, true); s.scale.set(0.55, 1.7, 1); s.rotation.z = -0.25; }); return [16, 10]; }],
    ["工廠", 14, () => { B(14, 4, 8, 0x8d99ae); row(4, 3.5, x => C(0, 2.4, 2, 0x6c757d, x, 4, 0, 4)); row(2, 4, x => { C(0.7, 0.9, 12, 0xc1666b, x, 0, -3); S(1.1, 0xf1f1f1, x, 13, -3); }); return [14, 8]; }],
    ["機場塔台", 16, () => { C(1.2, 1.6, 12, 0xe5e5e5); C(3, 2, 2.2, 0x219ebc, 0, 12, 0, 8); C(3.2, 3.2, 0.4, 0xffffff, 0, 14.2, 0, 8); B(3, 1.4, 9, 0xffffff, 6, 0.8); B(10, 0.2, 2, 0xd9d9d9, 6, 1.4); B(0.3, 2.2, 1.4, 0xe63946, 6, 2, -3.8); return [4, 4]; }],
    ["金字塔博物館", 11, () => { C(0, 9, 8, 0xe0b15e, 0, 0, 0, 4).rotation.y = _PI / 4; B(3, 2.6, 1, 0x5c4033, 0, 0, 6); return [12, 12]; }],
    ["滑板公園", 6, () => { B(16, 0.15, 11, 0xbfc0c0); row(2, 12, (x, i) => B(5, 0.3, 8, 0x7b2cbf, x, 1).rotation.z = i ? 0.4 : -0.4); C(0.1, 0.1, 6, 0xffbe0b, 0, 0.4, 0).rotation.z = _PI / 2; return null; }]
  ];
  const slots = [], boxes = [];
  for (const x of [-72, -48, -24, 0, 24, 48, 72]) slots.push([x, -80, 0], [x, 80, _PI]);
  for (const z of [-48, -24, 0, 24, 48]) slots.push([-80, z, _PI / 2], [80, z, -_PI / 2]);
  L.forEach(([name, h, build], i) => {
    const [x, z, r] = slots[(i * 5) % slots.length];
    g = new THREE.Group(); g.position.set(x, TOP_Y + 0.03, z); g.rotation.y = r; scene.add(g);
    const solid = build();
    if (solid) { const side = Math.abs(Math.sin(r)) > 0.5; addCollider(x, z, solid[side ? 1 : 0] / 2, solid[side ? 0 : 1] / 2); }
    g.updateMatrixWorld(true); boxes.push(new THREE.Box3().setFromObject(g));
  });
  const hit = (x, z) => boxes.some(b => x > b.min.x - 1.6 && x < b.max.x + 1.6 && z > b.min.z - 1.6 && z < b.max.z + 1.6);
  let tn = 0;
  for (const off of [0, 2.7]) for (let t = -80; t < 80; t += 3.3) for (let k = 0; k < 4; k++) {
    const u = t + (off ? 1.65 : 0), R = 80 + off, [x, z] = [[u, -R], [R, u], [-u, R], [-R, -u]][k];
    if (hit(x, z)) continue;
    createTree(x, TOP_Y, z, _rand(1.05, 1.5), (tn++) % 7 === 0); colliders.pop();
  }
}

const FONT = '"Huninn", "Zen Maru Gothic", "PingFang TC", "Microsoft JhengHei", sans-serif';
function label(g, text, h, w = 7) {
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 64;
  const tex = new THREE.CanvasTexture(cv);
  const paint = () => {
    const c = cv.getContext("2d"); c.fillStyle = "#1f3a3d"; c.fillRect(0, 0, 256, 64);
    c.fillStyle = "#fff"; c.font = `bold 34px ${FONT}`; c.textAlign = "center"; c.fillText(text, 128, 45); tex.needsUpdate = true;
  };
  paint(); if (document.fonts) document.fonts.ready.then(paint);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
  sp.position.set(0, h, 0); sp.scale.set(w, w / 4, 1); g.add(sp);
}
function createMetro(x, z, rot) {
  const g = new THREE.Group(); g.position.set(x, TOP_Y, z); g.rotation.y = rot;
  const B = (w, h, d, c, px, py, pz) => addMesh(g, new THREE.BoxGeometry(w, h, d), getMat(c), px, py, pz);
  B(4.6, 0.1, 6, 0xced4da, 0, 0.05, 0);
  [0xadb5bd, 0x8d949c, 0x6c757d, 0x545b62, 0x3d4348, 0x262a2e].forEach((c, i) => B(3.2, 0.06, 0.72, c, 0, 0.13, 2.2 - i * 0.78));
  for (const s of [-1.9, 1.9]) {
    B(0.25, 1.1, 5.6, 0xf8f9fa, s, 0.6, -0.1); B(0.3, 0.18, 5.6, 0x0077c8, s, 1.22, -0.1);
    for (const pz of [-2.6, 2.4]) B(0.16, 3.1, 0.16, 0x495057, s, 1.6, pz);
  }
  B(4, 2.9, 0.25, 0x22262b, 0, 1.5, -2.8);
  addMesh(g, new THREE.BoxGeometry(4.6, 0.18, 6), getGlowMat(0x90e0ef, 0x48cae4, 0.25, 0.55), 0, 3.25, -0.1);
  B(4.6, 0.55, 0.2, 0x0077c8, 0, 3.0, 2.95);
  scene.add(g); addCollider(x, z, 3, 2.3);
}
function cornerFloors() {
  const tiles = (cx, cz, n, pick) => {
    const s = 30.6 / n;
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) slab(s - 0.08, s - 0.08, pick(i, k), cx + (i - (n - 1) / 2) * s, cz + (k - (n - 1) / 2) * s, 0.015);
  };
  tiles(-43, -43, 10, (i, k) => (i + k) % 2 ? 0x7f9cc4 : 0xa9c0dc);
  [0xffafcc, 0x5e60ce, 0xfff1d0, 0x4ea8de, 0xffd166].forEach((c, i) =>
    addMesh(scene, new THREE.RingGeometry(i * 3, i * 3 + 2.4, 40), getMat(c, 0.9, 0), -43, TOP_Y + 0.035, -43, -_PI / 2, 0, 0, false, true));
  tiles(-43, 43, 12, (i, k) => [0xc8553d, 0xf28f3b, 0xffd5c2, 0x9c3d2b][(i % 2) * 2 + (k % 2)]);
  tiles(43, 43, 14, (i, k) => [0xff8787, 0xffc078, 0xffe066, 0x8ce99a, 0x66d9e8, 0xb197fc][(i + k) % 6]);
}
// ── 主選單背景：鏡頭像 Minecraft 全景圖一樣慢慢環繞，晝夜加速循環 ──
let menuT0 = null;
function menuTick(dt, sec) {
  const m = window.menuCfg || {};
  if (menuT0 === null) { menuT0 = sec; timeOffset = 0.8 * DAY_SEC - (sec % DAY_SEC); } // 一開始是夜晚
  if (m.rot !== false) { yawDeg += dt * 3.2; pitchDeg = -10 + Math.sin(sec * 0.12) * 5; }
  viewSize = 92; timeOffset += dt * ((m.speed || 3) - 1);
  updateCamera();
}
function menuExit() { // 進入遊戲：還原鏡頭與時間（早上）
  window.menuMode = false; menuT0 = null; yawDeg = 0; pitchDeg = 0; viewSize = 76;
  timeOffset = 0.3 * DAY_SEC - ((_nowMs() * 0.001) % DAY_SEC); updateCamera();
}
