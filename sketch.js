const _PI = Math.PI, _TWO_PI = Math.PI * 2;
const _constrain = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const _rand = (a, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const _nowMs = () => performance.now();

let scene, camera, renderer, dirLight, hemiLight, ready = false;
let viewSize = 76, yawDeg = 0, pitchDeg = 0, dragging = false, px = 0, py = 0;
let fpv = false, fpvYaw = 0, fpvPitch = -0.08, lightState = "g";
const baseSph = new THREE.Spherical().setFromVector3(new THREE.Vector3(0.76, 0.88, 0.76).normalize());
const lookAtPt = new THREE.Vector3(0, 2.5, 0);

// 單一完整擴建大平台 116x116（無凸出支線）
const PLAT_SIZE = 116, HALF_PLAT = 58, PLAT_H = 2.6, TOP_Y = 2.6, DAY_SEC = 480;
const gridCoords = [-52, -28, -18, 18, 28, 52];
let timeOffset = 135, lastMs = 0, toastTimer = null;

const geoPool = new Map(), matPool = new Map();
const lampBulbs = [], pointLights = [], nightWindows = [];
const walkers = [], vehicles = [], trafficLights = [];
const roadNodes = [], swings = [], colliders = [], drops = [], interactables = [];
let ferrisWheel = null, ferrisCabins = [], carouselGrp = null, pirateShip = null, dropCar = null, coasterCar = null, hotBalloon = null, balloons = [];
let waterRing = null, player = null, activeAct = null, nearAct = null;
let fpvDist = 0, mouseX = innerWidth / 2;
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
const RD = [-23, 23]; // 道路中心線（寬 7）
const onZebra = (x, z, m = 0) => RD.some(a => RD.some(b => (Math.abs(x - a) < 3.5 + m && Math.abs(Math.abs(z - b) - 5) < 1.5 + m) || (Math.abs(z - b) < 3.5 + m && Math.abs(Math.abs(x - a) - 5) < 1.5 + m)));
// 公園範圍 (-13, -13) 設有圍欄，禁止汽機車駛入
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
  scene.fog = new THREE.Fog(0xbfdcf2, 160, 360);

  camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.2, 500);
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
  dirLight.shadow.camera.left = -76; dirLight.shadow.camera.right = 76;
  dirLight.shadow.camera.top = 76; dirLight.shadow.camera.bottom = -76;
  dirLight.shadow.bias = -0.0006;
  scene.add(dirLight);

  buildPlatformAndRoads();
  buildInnerZones();
  buildCentralFountain();
  populateExpandedCity();
  mergeStatic();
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
  updateDayNight(sec);
  updateTraffic(sec);
  updateSwings(sec);
  updateRidesAndBalloons(dt, sec);
  updateFountain(sec);
  updateVehicles(dt);
  updateWalkers(dt);
  updatePlayer(dt, sec);
  if (fpv) updateFPV();
  renderer.render(scene, camera);
}

// 地面：草地、鋪面、人行道、道路與標線
const slab = (w, d, c, x, z, y = 0.02, h = 0.02) => addMesh(scene, getGeo(`s${w}_${d}_${h}`, () => new THREE.BoxGeometry(w, h, d)), getMat(c, 0.9, 0), x, TOP_Y + y - h / 2, z, 0, 0, 0, false, true);
function buildPlatformAndRoads() {
  addMesh(scene, new THREE.BoxGeometry(280, 1.2, 280), getMat(0x86ad5c, 1, 0), 0, -0.6, 0, 0, 0, 0, false, true);
  addMesh(scene, new THREE.BoxGeometry(PLAT_SIZE, PLAT_H, PLAT_SIZE), getMat(0x8a6a48, 1, 0), 0, PLAT_H / 2 - 0.02, 0, 0, 0, 0, false, true);
  slab(116, 116, 0x7fae52, 0, 0, 0);
  const pave = [0xd8c7a6, 0xcdb592, 0xe3d6bb];
  for (let x = -16; x <= 16; x += 4) for (let z = -16; z <= 16; z += 4) slab(3.94, 3.94, pave[Math.abs(x * 3 + z) / 4 % 3 | 0], x, z, 0.012);
  const green = [0x6f9e45, 0x93bd5c, 0xa7b95a, 0x5f9150, 0xb59a6a], petal = [0xffffff, 0xffd23f, 0xf26ca7, 0xa98bf5];
  const disc = new THREE.CircleGeometry(1, 9), bud = new THREE.OctahedronGeometry(0.13);
  for (let i = 0; i < 520; i++) {
    const x = _rand(-56, 56), z = _rand(-56, 56);
    if (Math.max(Math.abs(x), Math.abs(z)) < 29 || RD.some(r => Math.abs(x - r) < 7 || Math.abs(z - r) < 7)) continue;
    const p = addMesh(scene, disc, getMat(green[i % 5], 1, 0), x, TOP_Y + 0.004 + (i % 7) * 0.0005, z, -_PI / 2, 0, 0, false, true);
    p.scale.setScalar(_rand(0.6, 2));
    if (i % 2) addMesh(scene, bud, getMat(petal[i % 4]), x, TOP_Y + 0.12, z, 0, 0, 0, false, false);
  }
  for (const r of RD) {
    for (const s of [-4.1, 4.1]) { slab(1.2, 116, 0xbdb8ae, r + s, 0, 0.03); slab(116, 1.2, 0xbdb8ae, 0, r + s, 0.031); }
    slab(7, 116, 0x4a4f55, r, 0, 0.04); slab(116, 7, 0x4a4f55, 0, r, 0.041);
  }
  for (const r of RD) for (let t = -56; t <= 56; t += 2) {
    if (RD.some(c => Math.abs(t - c) < 7)) continue;
    for (const s of [-0.12, 0.12]) { slab(0.1, 2, 0xf2c230, r + s, t, 0.05); slab(2, 0.1, 0xf2c230, t, r + s, 0.05); }
    for (const s of [-3.2, 3.2]) { slab(0.12, 2, 0xeeeeee, r + s, t, 0.05); slab(2, 0.12, 0xeeeeee, t, r + s, 0.05); }
  }
  for (const a of RD) for (const b of RD) for (const s of [-5, 5]) for (let k = -3; k <= 3; k++) {
    slab(0.5, 3, 0xf5f5f5, a + k, b + s, 0.055); slab(3, 0.5, 0xf5f5f5, a + s, b + k, 0.055);
  }
}

function buildInnerZones() {
  // 西北 (-13, -13)：遊樂公園（設完整圍欄防車開入 + 落地式溜滑梯含支架階梯）
  const park = new THREE.Group(); park.position.set(-13, TOP_Y, -13);
  addMesh(park, getGeo("pkLawn", () => new THREE.BoxGeometry(9.6, 0.03, 9.6)), getMat(0x7bc96f, 0.85, 0), 0, 0.015, 0, 0, 0, 0, false, true);
  // 公園圍欄（留東南與正南兩處人行入口）
  const fMat = getMat(0xfefae0, 0.8, 0.05), fPostG = getGeo("fP", () => new THREE.BoxGeometry(0.18, 0.85, 0.18));
  const fBarX = getGeo("fBX", () => new THREE.BoxGeometry(9.6, 0.12, 0.1)), fBarZ = getGeo("fBZ", () => new THREE.BoxGeometry(0.1, 0.12, 9.6));
  addMesh(park, fBarX, fMat, 0, 0.65, -4.8, 0, 0, 0, false, false);
  addMesh(park, fBarZ, fMat, -4.8, 0.65, 0, 0, 0, 0, false, false);
  addMesh(park, getGeo("fBXs", () => new THREE.BoxGeometry(3.4, 0.12, 0.1)), fMat, -3.1, 0.65, 4.8, 0, 0, 0, false, false);
  addMesh(park, getGeo("fBXs", () => new THREE.BoxGeometry(3.4, 0.12, 0.1)), fMat, 3.1, 0.65, 4.8, 0, 0, 0, false, false);
  addMesh(park, getGeo("fBZs", () => new THREE.BoxGeometry(0.1, 0.12, 3.4)), fMat, 4.8, 0.65, -3.1, 0, 0, 0, false, false);
  addMesh(park, getGeo("fBZs", () => new THREE.BoxGeometry(0.1, 0.12, 3.4)), fMat, 4.8, 0.65, 3.1, 0, 0, 0, false, false);
  for (let i = -4.8; i <= 4.8; i += 1.6) {
    addMesh(park, fPostG, fMat, i, 0.42, -4.8, 0, 0, 0, false, false);
    addMesh(park, fPostG, fMat, -4.8, 0.42, i, 0, 0, 0, false, false);
    if (Math.abs(i) > 1.2) {
      addMesh(park, fPostG, fMat, i, 0.42, 4.8, 0, 0, 0, false, false);
      addMesh(park, fPostG, fMat, 4.8, 0.42, i, 0, 0, 0, false, false);
    }
  }
  addCollider(-13, -17.8, 4.8, 0.2); addCollider(-17.8, -13, 0.2, 4.8);
  addCollider(-16.1, -8.2, 1.7, 0.2); addCollider(-9.9, -8.2, 1.7, 0.2);
  addCollider(-8.2, -16.1, 0.2, 1.7); addCollider(-8.2, -9.9, 0.2, 1.7);

  const wood = getMat(0x9c6644, 0.8, 0.05);
  addMesh(park, getGeo("pavBase", () => new THREE.BoxGeometry(2.6, 0.18, 2.6)), getMat(0xe2e8f0, 0.85, 0), -2.3, 0.09, -2.3, 0, 0, 0, false, true);
  for (const px of [-3.3, -1.3]) for (const pz of [-3.3, -1.3]) addMesh(park, getGeo("pavCol", () => new THREE.CylinderGeometry(0.1, 0.12, 2.1, 6)), wood, px, 1.2, pz, 0, 0, 0, false, false);
  addMesh(park, getGeo("pavRoof", () => new THREE.ConeGeometry(2.1, 1.25, 4)), getMat(0xe76f51, 0.72, 0.08), -2.3, 2.85, -2.3, 0, _PI * 0.25, 0);
  addCollider(-15.3, -15.3, 1.35, 1.35);

  // 落地式溜滑梯（站立平台下有 4 根落地支架 + 後方實體樓梯，絕不浮空）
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
    addMesh(piv, getGeo("swRope", () => new THREE.CylinderGeometry(0.02, 0.02, 1.55, 5)), rope, -0.2, -0.78, 0, 0, 0, 0, false, false);
    addMesh(piv, getGeo("swRope", () => new THREE.CylinderGeometry(0.02, 0.02, 1.55, 5)), rope, 0.2, -0.78, 0, 0, 0, 0, false, false);
    addMesh(piv, getGeo("swSeat", () => new THREE.BoxGeometry(0.58, 0.1, 0.34)), getMat(0xf4a261, 0.7, 0.1), 0, -1.55, 0, 0, 0, 0, false, false);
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

  // 東北 (13, -13)：美食街（退縮擺放，不擋斑馬線）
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

  // 西南 (-13, 13)：百貨大樓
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

  // 東南 (13, 13)：拍貼與夾娃娃廣場
  const arc = new THREE.Group(); arc.position.set(13, TOP_Y, 13);
  const aGlass = getGlowMat(0xcaf0f8, 0x90e0ef, 0.4, 0.82, true);
  [0xff70a6, 0x70d6ff].forEach((c, i) => {
    const px = -2.4 + i * 1.6;
    addMesh(arc, getGeo("pbBody", () => new THREE.BoxGeometry(1.3, 2.3, 1.3)), getMat(c, 0.6, 0.12), px, 1.15, -1.8);
    addMesh(arc, getGeo("pbScr", () => new THREE.BoxGeometry(0.55, 0.45, 0.1)), getGlowMat(0xffffff, 0xff70a6, 0.85, 1, true), px - 0.25, 1.4, -1.1, 0, 0, 0, false, false);
    addCollider(13 + px, 11.2, 0.68, 0.68);
    interactables.push({ type: "play", label: "拍貼機", msg: () => "📸 喀嚓！拍貼完成", pos: () => new THREE.Vector3(13 + px, TOP_Y, 12.7), exit: () => new THREE.Vector3(13 + px, TOP_Y, 12.7) });
  });
  [0xffbe0b, 0x8338ec, 0xff595e].forEach((c, i) => {
    const cx = 1.0 + i * 1.3;
    addMesh(arc, getGeo("cwBase", () => new THREE.BoxGeometry(1.05, 0.95, 1.0)), getMat(c, 0.58, 0.15), cx, 0.475, -1.6);
    addMesh(arc, getGeo("cwTop", () => new THREE.BoxGeometry(1.0, 1.05, 0.95)), aGlass, cx, 1.48, -1.6, 0, 0, 0, false, true);
    addCollider(13 + cx, 11.4, 0.55, 0.52);
    interactables.push({ type: "play", label: "夾娃娃機", msg: () => Math.random() < 0.4 ? "🧸 夾到娃娃了！" : "😢 差一點，Ctrl 後再按 F", pos: () => new THREE.Vector3(13 + cx, TOP_Y, 12.7), exit: () => new THREE.Vector3(13 + cx, TOP_Y, 12.7) });
  });
  scene.add(arc);
}

function buildCentralFountain() {
  const f = new THREE.Group(); f.position.set(0, TOP_Y, -1.6);
  const stone = getMat(0xe2e8f0, 0.75, 0.08), water = getGlowMat(0x48cae4, 0x00b4d8, 0.45, 0.88, true);
  addMesh(f, getGeo("fnPool", () => new THREE.CylinderGeometry(2.7, 2.9, 0.5, 8)), stone, 0, 0.25, 0, 0, _PI / 8, 0);
  addMesh(f, getGeo("fnWat", () => new THREE.CylinderGeometry(2.4, 2.4, 0.4, 8)), water, 0, 0.24, 0, 0, _PI / 8, 0, false, true);
  waterRing = addMesh(f, getGeo("fnRing", () => new THREE.RingGeometry(0.7, 1.4, 16)), water, 0, 0.47, 0, -_PI * 0.5, 0, 0, false, false);
  addMesh(f, getGeo("fnCol1", () => new THREE.CylinderGeometry(0.52, 0.68, 1.2, 8)), stone, 0, 0.62, 0, 0, 0, 0, false, false);
  addMesh(f, getGeo("fnDish1", () => new THREE.CylinderGeometry(1.3, 0.8, 0.26, 8)), stone, 0, 1.28, 0, 0, 0, 0, false, false);
  addMesh(f, getGeo("fnCol2", () => new THREE.CylinderGeometry(0.3, 0.4, 0.9, 8)), stone, 0, 1.8, 0, 0, 0, 0, false, false);
  addMesh(f, getGeo("fnDish2", () => new THREE.CylinderGeometry(0.72, 0.42, 0.2, 8)), stone, 0, 2.3, 0, 0, 0, 0, false, false);
  const dGeo = getGeo("fnDrop", () => new THREE.OctahedronGeometry(0.12, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * _PI * 2;
    drops.push({ m: addMesh(f, dGeo, water, Math.cos(a) * 0.6, 2.4, Math.sin(a) * 0.6, 0, 0, 0, false, false), a, ph: i });
  }
  const pt = new THREE.PointLight(0x72efdd, 0, 15, 1.6);
  pt.position.set(0, 1.6, 0); pt.userData = { max: 1.4 };
  f.add(pt); pointLights.push(pt);
  scene.add(f); addCollider(0, -1.6, 2.7, 2.7);
}

// 原有地標（台北101、加油站、摩天輪、停車場、小木屋）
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
  addMesh(g, getGeo("gsSignP", () => new THREE.CylinderGeometry(0.1, 0.12, 3.8, 6)), dark, 3.0, 1.9, 2.0, 0, 0, 0, false, false);
  addMesh(g, getGeo("gsSignB", () => new THREE.BoxGeometry(1.0, 1.5, 0.22)), glow, 3.0, 3.2, 2.0, 0, 0, 0, false, false);
  scene.add(g); addCollider(x, z, 2.8, 2.2);
}

function createFerrisWheel(x, y, z, rotY = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY;
  const legMat = getMat(0x2b3a4a, 0.5, 0.4), rimMat = getGlowMat(0xff70a6, 0xff477e, 0.45, 1, true), spokeMat = getMat(0xf8f9fa, 0.5, 0.3);
  for (const lz of [-0.95, 0.95]) {
    addMesh(g, getGeo("fwLeg", () => new THREE.CylinderGeometry(0.14, 0.2, 6.2, 6)), legMat, -1.5, 2.9, lz, 0, 0, -0.26);
    addMesh(g, getGeo("fwLeg", () => new THREE.CylinderGeometry(0.14, 0.2, 6.2, 6)), legMat, 1.5, 2.9, lz, 0, 0, 0.26);
  }
  addMesh(g, getGeo("fwAxle", () => new THREE.CylinderGeometry(0.24, 0.24, 2.4, 8)), getMat(0xffbe0b, 0.4, 0.5), 0, 5.7, 0, _PI * 0.5, 0, 0);
  const wheel = new THREE.Group(); wheel.position.set(0, 5.7, 0);
  const R = 4.4, count = 12, ringGeo = getGeo("fwRing", () => new THREE.TorusGeometry(R, 0.11, 6, 24));
  addMesh(wheel, ringGeo, rimMat, 0, 0, -0.55, 0, 0, 0, false, false);
  addMesh(wheel, ringGeo, rimMat, 0, 0, 0.55, 0, 0, 0, false, false);
  const spokeGeo = getGeo("fwSpoke", () => new THREE.CylinderGeometry(0.04, 0.04, R * 2, 5));
  const cabColors = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0x6a4c93, 0xff9f1c];
  const cabGeo = getGeo("fwCab", () => new THREE.BoxGeometry(0.75, 0.85, 0.75)), cabRoofGeo = getGeo("fwCabR", () => new THREE.ConeGeometry(0.58, 0.36, 4));
  ferrisCabins = [];
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * _PI * 2;
    if (i < count / 2) {
      addMesh(wheel, spokeGeo, spokeMat, 0, 0, -0.55, 0, 0, ang, false, false);
      addMesh(wheel, spokeGeo, spokeMat, 0, 0, 0.55, 0, 0, ang, false, false);
    }
    const cabPiv = new THREE.Group(); cabPiv.position.set(Math.cos(ang) * R, Math.sin(ang) * R, 0);
    const cMat = getGlowMat(cabColors[i % cabColors.length], cabColors[i % cabColors.length], 0.35, 1, true);
    addMesh(cabPiv, cabGeo, cMat, 0, -0.45, 0, 0, 0, 0, false, false);
    addMesh(cabPiv, cabRoofGeo, getMat(0xffffff, 0.7, 0.1), 0, 0.12, 0, 0, _PI * 0.25, 0, false, false);
    wheel.add(cabPiv); ferrisCabins.push(cabPiv);
  }
  g.add(wheel); ferrisWheel = wheel; scene.add(g); addCollider(x, z, 2.4, 2.0);
}

// 擴大夢幻遊樂園（含護欄、城堡元素、摩天輪、旋轉木馬、海盜船、雲霄飛車、大怒神）
function createAmusementPark(cx, cz) {
  const g = new THREE.Group(); g.position.set(cx, TOP_Y, cz);
  // 繽紛棋盤磚地坪 (28 x 30)
  addMesh(g, new THREE.BoxGeometry(28, 0.04, 30), getMat(0xffe5ec, 0.85, 0), 0, 0.02, 0, 0, 0, 0, false, true);
  addMesh(g, new THREE.BoxGeometry(24, 0.05, 26), getMat(0xfff0f3, 0.85, 0), 0, 0.025, 0, 0, 0, 0, false, true);

  // 四周護欄（南側留大門入口）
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

  // 1. 城堡風格遊樂園大門與監票所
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

  // 2. 夢幻城堡主體（位於樂園後方中央）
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

  // 3. 摩天輪（擺在遊樂園內左側）
  createFerrisWheel(cx - 8.5, TOP_Y, cz + 1.5, _PI * 0.15);

  // 4. 旋轉木馬（樂園中央偏右）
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
  }
  carBase.add(carouselGrp); g.add(carBase); addCollider(cx, cz + 2.5, 3.8, 3.8);

  // 5. 海盜船（樂園右前）
  const ps = new THREE.Group(); ps.position.set(8.5, 0, 6.5);
  const pLeg = getMat(0x2b3a4a, 0.5, 0.3);
  for (const [lx, lz, rz] of [[-1.1, -1.0, -0.24], [1.1, -1.0, 0.24], [-1.1, 1.0, -0.24], [1.1, 1.0, 0.24]]) {
    addMesh(ps, new THREE.CylinderGeometry(0.13, 0.17, 4.4, 6), pLeg, lx, 2.1, lz, 0, 0, rz);
  }
  pirateShip = new THREE.Group(); pirateShip.position.set(0, 4.0, 0);
  addMesh(pirateShip, new THREE.CylinderGeometry(0.06, 0.06, 2.6, 5), pLeg, 0, -1.3, -0.6, 0, 0, 0, false, false);
  addMesh(pirateShip, new THREE.CylinderGeometry(0.06, 0.06, 2.6, 5), pLeg, 0, -1.3, 0.6, 0, 0, 0, false, false);
  addMesh(pirateShip, new THREE.BoxGeometry(1.2, 0.75, 3.8), getMat(0x8d5524, 0.75, 0.1), 0, -2.6, 0);
  addMesh(pirateShip, new THREE.BoxGeometry(0.12, 1.5, 1.3), getMat(0xf8f9fa, 0.8, 0), 0, -1.6, 0, 0, 0, 0, false, false);
  ps.add(pirateShip); g.add(ps); addCollider(cx + 8.5, cz + 6.5, 2.0, 2.2);

  // 6. 大怒神（高聳霓虹自由落體塔＋上下急墜環形座艙）
  const dtGrp = new THREE.Group(); dtGrp.position.set(9.2, 0, -4.5);
  addMesh(dtGrp, new THREE.CylinderGeometry(0.65, 0.85, 16.5, 8), getMat(0x2b3a4a, 0.45, 0.45), 0, 8.25, 0);
  addMesh(dtGrp, new THREE.CylinderGeometry(0.7, 0.7, 14.5, 8), getGlowMat(0x7209b7, 0xf72585, 0.85, 1, true), 0, 8.5, 0, 0, 0, 0, false, false);
  addMesh(dtGrp, new THREE.ConeGeometry(1.4, 1.8, 8), goldG, 0, 17.2, 0, 0, 0, 0, false, false);
  dropCar = new THREE.Group(); dropCar.position.set(0, 2.0, 0);
  addMesh(dropCar, new THREE.TorusGeometry(1.45, 0.32, 6, 12), getGlowMat(0xffbe0b, 0xff595e, 0.7, 1, true), 0, 0, 0, _PI * 0.5, 0, 0, false, false);
  dtGrp.add(dropCar); g.add(dtGrp); addCollider(cx + 9.2, cz - 4.5, 1.8, 1.8);

  // 7. 雲霄飛車（高架起伏彩色軌道＋飛馳列車）
  const rcGrp = new THREE.Group(); rcGrp.position.set(-9.3, 0, -8.0); rcGrp.scale.set(0.9, 1, 0.9);
  const rcMat = getGlowMat(0x00bbf9, 0x00f5d4, 0.65, 1, true);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * _TWO_PI, rx = Math.cos(a) * 4.5, rz = Math.sin(a) * 3.2;
    const h = 3.2 + Math.sin(a * 2) * 1.4;
    addMesh(rcGrp, new THREE.CylinderGeometry(0.08, 0.1, h, 5), pLeg, rx, h * 0.5, rz, 0, 0, 0, false, false);
    addMesh(rcGrp, new THREE.BoxGeometry(0.45, 0.22, 1.6), rcMat, rx, h, rz, 0, -a, 0, false, false);
  }
  coasterCar = new THREE.Group();
  addMesh(coasterCar, new THREE.BoxGeometry(0.75, 0.5, 1.5), getGlowMat(0xff595e, 0xffca3a, 0.8, 1, true), 0, 0.25, 0, 0, 0, 0, false, false);
  rcGrp.add(coasterCar); g.add(rcGrp); addCollider(cx - 9.3, cz - 8.0, 4.4, 3.5);
  scene.add(g);
  const ride = (label, x, z, seat, off) => interactables.push({ type: "ride", label, off, seat, pos: () => new THREE.Vector3(cx + x, TOP_Y, cz + z), exit: () => new THREE.Vector3(cx + x, TOP_Y, cz + z) });
  const low = () => ferrisCabins.reduce((a, b) => a.getWorldPosition(_v1).y < b.getWorldPosition(_v3).y ? a : b);
  ride("摩天輪", -8.5, 4.8, low, [0, -0.9, 0]);
  const horse = carouselGrp.children.find(c => c.userData.baseY !== undefined);
  ride("旋轉木馬", 0, 7.3, () => horse, [0, -0.4, 0]);
  ride("海盜船", 8.5, 10, () => pirateShip, [0, -2.8, 1.2]);
  ride("大怒神", 9.2, -1.6, () => dropCar, [0, -0.6, 1.45]);
  ride("雲霄飛車", -9.3, -3.4, () => coasterCar, [0, 0, 0]);
}

// 10 棟完全不重樣的房屋／商店／城市設施（style 0~9）
// 原有 5 棟不同樣式高樓大廈（style 0~4）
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

function createUniqueBuilding(style, x, z, rotY = 0) {
  const g = new THREE.Group(); g.position.set(x, TOP_Y, z); g.rotation.y = rotY;
  const winB = getGlowMat(0x90e0ef, 0x48bfe3, 0.5, 0.92, true), winG = getGlowMat(0xfff3b0, 0xffb703, 0.65, 0.95, true);
  if (style === 0) {
    // 1. 便利商店（綠橘白條紋招牌）
    addMesh(g, new THREE.BoxGeometry(4.8, 2.6, 3.6), getMat(0xf8f9fa, 0.75, 0.05), 0, 1.3, 0);
    addMesh(g, new THREE.BoxGeometry(5.0, 0.35, 3.8), getMat(0x2a9d8f, 0.6, 0.1), 0, 2.75, 0);
    addMesh(g, new THREE.BoxGeometry(5.05, 0.25, 3.85), getMat(0xf77f00, 0.6, 0.1), 0, 3.05, 0);
    addMesh(g, new THREE.BoxGeometry(3.6, 1.6, 0.15), winB, 0, 1.1, 1.82, 0, 0, 0, false, true);
    addCollider(x, z, 2.6, 2.0);
  } else if (style === 1) {
    // 2. 質感餐廳（紅磚外觀＋遮陽棚＋露天座）
    addMesh(g, new THREE.BoxGeometry(5.0, 3.4, 3.8), getMat(0xbc4749, 0.8, 0.05), 0, 1.7, 0);
    addMesh(g, new THREE.BoxGeometry(5.3, 0.4, 4.1), getMat(0x386641, 0.75, 0.1), 0, 3.6, 0);
    addMesh(g, new THREE.BoxGeometry(4.2, 0.2, 1.4), getMat(0xf4a261, 0.7, 0.05), 0, 2.2, 2.4, 0.25, 0, 0);
    addMesh(g, new THREE.BoxGeometry(3.4, 1.5, 0.15), winG, 0, 1.1, 1.92, 0, 0, 0, false, true);
    addCollider(x, z, 2.7, 2.2);
  } else if (style === 2) {
    // 3. 美食廣場大廳（挑高雙斜頂）
    addMesh(g, new THREE.BoxGeometry(5.6, 3.2, 4.2), getMat(0xffb703, 0.7, 0.1), 0, 1.6, 0);
    addMesh(g, new THREE.ConeGeometry(3.8, 1.8, 4), getMat(0xd62828, 0.72, 0.08), 0, 4.1, 0, 0, _PI * 0.25, 0);
    addMesh(g, new THREE.BoxGeometry(4.2, 0.5, 0.3), winG, 0, 2.9, 2.15, 0, 0, 0, false, false);
    addCollider(x, z, 2.9, 2.2);
  } else if (style === 3) {
    // 4. 麵包咖啡小店（粉嫩奶油牆＋咖啡屋頂＋大咖啡杯標誌）
    addMesh(g, new THREE.BoxGeometry(4.0, 2.8, 3.4), getMat(0xfefae0, 0.8, 0), 0, 1.4, 0);
    addMesh(g, new THREE.BoxGeometry(4.3, 0.45, 3.7), getMat(0x6f4e37, 0.75, 0.1), 0, 3.0, 0);
    addMesh(g, new THREE.CylinderGeometry(0.55, 0.4, 0.9, 8), getMat(0xd4a373, 0.65, 0.1), 0, 3.7, 0);
    addMesh(g, new THREE.BoxGeometry(2.8, 1.4, 0.14), winG, 0, 1.0, 1.72, 0, 0, 0, false, true);
    addCollider(x, z, 2.2, 1.9);
  } else if (style === 4) {
    // 5. 書店文具小店（湖水綠＋木質書架櫥窗）
    addMesh(g, new THREE.BoxGeometry(4.2, 3.6, 3.4), getMat(0x219ebc, 0.7, 0.1), 0, 1.8, 0);
    addMesh(g, new THREE.BoxGeometry(4.5, 0.3, 3.7), getMat(0x023047, 0.6, 0.2), 0, 3.75, 0);
    addMesh(g, new THREE.BoxGeometry(3.2, 2.2, 0.14), winB, 0, 1.4, 1.72, 0, 0, 0, false, true);
    addCollider(x, z, 2.3, 1.9);
  } else if (style === 5) {
    // 6. 城市醫院診所（純白大樓＋紅十字標誌）
    addMesh(g, new THREE.BoxGeometry(5.2, 5.4, 4.0), getMat(0xf8f9fa, 0.65, 0.1), 0, 2.7, 0);
    addMesh(g, new THREE.BoxGeometry(1.4, 0.45, 0.3), getMat(0xe63946, 0.5, 0.1), 0, 4.6, 2.05);
    addMesh(g, new THREE.BoxGeometry(0.45, 1.4, 0.3), getMat(0xe63946, 0.5, 0.1), 0, 4.6, 2.05);
    for (const wy of [1.5, 3.0]) addMesh(g, new THREE.BoxGeometry(4.2, 0.8, 4.1), winB, 0, wy, 0, 0, 0, 0, false, true);
    addCollider(x, z, 2.7, 2.1);
  } else if (style === 6) {
    // 7. 消防局（紅白車庫＋頂樓警示燈）
    addMesh(g, new THREE.BoxGeometry(5.0, 4.2, 4.0), getMat(0xd62828, 0.7, 0.1), 0, 2.1, 0);
    addMesh(g, new THREE.BoxGeometry(3.6, 2.0, 0.2), getMat(0xadb5bd, 0.45, 0.4), 0, 1.0, 2.02);
    addMesh(g, new THREE.SphereGeometry(0.45, 8, 6), getGlowMat(0xff4d4d, 0xff0000, 1.2, 1, true), 0, 4.6, 0);
    addCollider(x, z, 2.6, 2.1);
  } else if (style === 7) {
    // 8. 警察局（深藍白現代建築＋紅藍頂燈）
    addMesh(g, new THREE.BoxGeometry(4.8, 4.6, 3.8), getMat(0x1d3557, 0.6, 0.25), 0, 2.3, 0);
    addMesh(g, new THREE.BoxGeometry(5.0, 1.4, 4.0), getMat(0xf1faee, 0.7, 0.1), 0, 0.7, 0);
    addMesh(g, new THREE.BoxGeometry(0.9, 0.3, 0.4), getGlowMat(0x3a86ff, 0x0077b6, 1.2, 1, true), -0.45, 4.8, 0);
    addMesh(g, new THREE.BoxGeometry(0.9, 0.3, 0.4), getGlowMat(0xff4d4d, 0xd90429, 1.2, 1, true), 0.45, 4.8, 0);
    addCollider(x, z, 2.5, 2.0);
  } else if (style === 8) {
    // 9. 圖書館／美術館（古典圓柱＋階梯圓頂）
    addMesh(g, new THREE.BoxGeometry(5.4, 3.8, 4.2), getMat(0xe2e8f0, 0.75, 0.08), 0, 1.9, 0);
    for (const cx of [-1.8, -0.6, 0.6, 1.8]) addMesh(g, new THREE.CylinderGeometry(0.2, 0.24, 3.6, 8), getMat(0xf8f9fa, 0.7, 0.05), cx, 1.8, 2.15);
    addMesh(g, new THREE.SphereGeometry(1.6, 12, 8, 0, _TWO_PI, 0, _PI * 0.5), getMat(0x457b9d, 0.5, 0.3), 0, 3.8, 0);
    addCollider(x, z, 2.8, 2.3);
  } else {
    // 10. 復古電影院（階梯門面＋發光看板）
    addMesh(g, new THREE.BoxGeometry(5.2, 5.8, 4.4), getMat(0x3c096c, 0.65, 0.2), 0, 2.9, 0);
    addMesh(g, new THREE.BoxGeometry(4.0, 1.2, 0.4), getGlowMat(0xffd166, 0xff9f1c, 1.0, 1, true), 0, 4.6, 2.25);
    addMesh(g, new THREE.BoxGeometry(3.4, 0.4, 1.2), getMat(0xf72585, 0.5, 0.2), 0, 2.4, 2.4);
    addCollider(x, z, 2.7, 2.4);
  }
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
  const bulb = new THREE.MeshStandardMaterial({ color: 0xfff3a1, emissive: 0xffb703, emissiveIntensity: 0.2, roughness: 0.25, flatShading: true });
  lampBulbs.push(bulb);
  addMesh(l, getGeo("lmBase", () => new THREE.CylinderGeometry(0.24, 0.34, 0.26, 6)), pole, 0, 0.13, 0, 0, 0, 0, false, false);
  addMesh(l, getGeo("lmPole", () => new THREE.CylinderGeometry(0.08, 0.12, 3.45, 6)), pole, 0, 1.85, 0, 0, 0, 0, false, false);
  addMesh(l, getGeo("lmArm", () => new THREE.BoxGeometry(1.0, 0.12, 0.15)), pole, 0.38, 3.58, 0, 0, 0, 0, false, false);
  addMesh(l, getGeo("lmHead", () => new THREE.CylinderGeometry(0.22, 0.17, 0.26, 6)), bulb, 0.78, 3.42, 0, 0, 0, 0, false, false);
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

// 擴建城市：保留斑馬線通道完全暢通 + 摩天輪旁遊樂園 + 10 棟不同樣式建築
// 連棟住戶＋騎樓（1F 遮雨走廊圓柱＋繽紛樓層與發光窗）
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

// 傳統寺廟（紅柱、飛簷金頂、發光紅燈籠、香爐）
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

// 超大空中熱氣球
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
  createUtilityPolesAndWires();
  createSkyDecorations();
  [[-7.2,-7.2],[7.2,-7.2],[-7.2,7.2],[7.2,7.2]].forEach(([x, z]) => createTrashCan(x, TOP_Y, z));
  [[-16,-9.5,H],[16,-9.5,-H],[-16,9.5,H],[4.8,-4.8,-H/2]].forEach(([x, z, r]) => createBench(x, TOP_Y, z, r));
  createVendorStall(scene, -16, TOP_Y, -2.5, H, 0xff595e, 0xfff3b0);
  createVendorStall(scene, 16, TOP_Y, 2.5, -H, 0x1982c4, 0xf8f9fa);
  for (const a of RD) for (const b of RD) {
    createTrafficLight(a + 4, TOP_Y, b + 4, 0); createTrafficLight(a - 4, TOP_Y, b - 4, _PI);
    createLamp(a - 4.2, TOP_Y, b + 8, 0, a === b); createLamp(a + 4.2, TOP_Y, b - 8, _PI);
  }
  for (let i = 0, n = 0; i < 900 && n < 80; i++) {
    const x = _rand(-55, 55), z = _rand(-55, 55);
    if (Math.max(Math.abs(x), Math.abs(z)) < 30 && (Math.abs(x) < 20 || Math.abs(z) < 20)) continue;
    if ((x > 26 && z < -26) || RD.some(r => Math.abs(x - r) < 7 || Math.abs(z - r) < 7) || hitCollider(x, z, 2.2)) continue;
    createTree(x, TOP_Y, z, _rand(0.7, 1.15), i % 6 === 0); n++;
  }
}

// 效能：同材質的靜態物件合併，大幅減少 draw call
function mergeStatic() {
  const dyn = new Set([ferrisWheel, carouselGrp, pirateShip, dropCar, coasterCar, hotBalloon, waterRing, ...swings.map(s => s.piv), ...balloons.map(b => b.g), ...drops.map(d => d.m), ...trafficLights.flatMap(t => [t.r, t.y, t.g])]);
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

function createVehicleMesh(kind, col) {
  const g = new THREE.Group(), seat = new THREE.Group();
  if (kind === "tesla") {
    const bodyM = getMat(0xe2e6eb, 0.24, 0.65), darkM = getMat(0x1a1e24, 0.2, 0.4), skirtM = getMat(0x222629, 0.7, 0.2);
    addMesh(g, getGeo("tsBase", () => new THREE.BoxGeometry(1.68, 0.36, 3.2)), skirtM, 0, 0.34, 0);
    addMesh(g, getGeo("tsBody", () => new THREE.BoxGeometry(1.64, 0.42, 3.1)), bodyM, 0, 0.58, 0);
    const nose = addMesh(g, getGeo("tsNose", () => new THREE.BoxGeometry(1.58, 0.24, 0.9)), bodyM, 0, 0.68, 1.0, 0.22, 0, 0);
    nose.castShadow = false;
    addMesh(g, getGeo("tsCab", () => new THREE.BoxGeometry(1.42, 0.42, 1.85)), darkM, 0, 0.92, -0.05, -0.08, 0, 0, false, false);
    addMesh(g, getGeo("tsLed", () => new THREE.BoxGeometry(1.52, 0.08, 0.1)), getGlowMat(0xffffff, 0x90e0ef, 1.5, 1, false), 0, 0.62, 1.56, 0, 0, 0, false, false);
    const wGeo = getGeo("tsWhl", () => new THREE.CylinderGeometry(0.35, 0.35, 0.22, 10));
    [[-0.84, 1.0], [0.84, 1.0], [-0.84, -1.0], [0.84, -1.0]].forEach(([wx, wz]) => addMesh(g, wGeo, skirtM, wx, 0.35, wz, 0, 0, _PI * 0.5, false, false));
    const torso = addMesh(seat, getGeo("dTor", () => new THREE.BoxGeometry(0.42, 0.38, 0.26)), getMat(0xef476f, 0.8, 0), 0, 0.82, 0.05, 0, 0, 0, false, false);
    addMesh(seat, getGeo("dHd", () => new THREE.SphereGeometry(0.2, 7, 5)), getMat(0xe2b494, 0.78, 0), 0, 1.1, 0.05, 0, 0, 0, false, false);
    seat.userData.torso = torso;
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

function createTrafficLight(x, y, z, rotY) {
  const tl = new THREE.Group(); tl.position.set(x, y, z); tl.rotation.y = rotY;
  const hm = getMat(0x2b303a, 0.65, 0.25);
  addMesh(tl, getGeo("tlP", () => new THREE.CylinderGeometry(0.11, 0.14, 3.2, 6)), hm, 0, 1.6, 0, 0, 0, 0, false, false);
  addMesh(tl, getGeo("tlB", () => new THREE.BoxGeometry(0.44, 1.2, 0.4)), hm, 0, 2.95, 0, 0, 0, 0, false, false);
  const bGeo = getGeo("tlL", () => new THREE.SphereGeometry(0.12, 7, 5));
  const r = addMesh(tl, bGeo, new THREE.MeshStandardMaterial({ color: 0xff4d4d, emissive: 0xd90429, emissiveIntensity: 0.6 }), 0, 3.28, 0.21, 0, 0, 0, false, false);
  const yB = addMesh(tl, bGeo, new THREE.MeshStandardMaterial({ color: 0xffbe0b, emissive: 0xff9f1c, emissiveIntensity: 0.6 }), 0, 2.95, 0.21, 0, 0, 0, false, false);
  const gr = addMesh(tl, bGeo, new THREE.MeshStandardMaterial({ color: 0x38b000, emissive: 0x2ec4b6, emissiveIntensity: 0.6 }), 0, 2.62, 0.21, 0, 0, 0, false, false);
  trafficLights.push({ r, y: yB, g: gr }); scene.add(tl); addCollider(x, z, 0.24, 0.24);
}

const drivable = (x, z, mg = 0.85, skipV = null, kind = "car", isPlayer = false) => {
  if (!onPlatform(x, z, mg)) return false;
  if (skipV && skipV.mesh.position.y > TOP_Y + 0.6) return true;
  if (kind !== "bike") {
    if (inPark(x, z, mg)) return false;
    if (!isPlayer && onZebra(x, z, mg * 0.45)) return false;
  }
  return !hitCollider(x, z, mg) && !hitOtherVehicle(x, z, mg, skipV);
};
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
  for (let i = 0; i < n * n; i++) for (const j of [i + n, i % n < n - 1 ? i + 1 : -1]) if (j >= 0 && j < n * n) { roadNodes[i].nb.push(j); roadNodes[j].nb.push(i); }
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

function createNaiwaRig() { // 原創：珍奶杯吉祥物
  const rig = new THREE.Group(), piv = new THREE.Group(); rig.add(piv);
  const part = (g, c, x, y, z, p = piv) => addMesh(p, g, getMat(c), x, y, z);
  part(new THREE.CylinderGeometry(0.44, 0.32, 0.9, 12), 0xd9a874, 0, 0.9, 0);
  part(new THREE.CylinderGeometry(0.47, 0.47, 0.1, 12), 0xffffff, 0, 1.4, 0);
  part(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 6), 0xe85d75, 0.1, 1.7, 0);
  for (const x of [-0.13, 0.13]) part(new THREE.SphereGeometry(0.05, 6, 5), 0x222222, x, 1.05, 0.4);
  const limb = (x, y) => { const g = new THREE.Group(); g.position.set(x, y, 0); part(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 6), 0x6b4a32, 0, -0.2, 0, g); piv.add(g); return g; };
  return { rig, piv, shirtCol: 0xd9a874, isMascot: true, lL: limb(-0.18, 0.45), rL: limb(0.18, 0.45), lA: limb(-0.45, 1.05), rA: limb(0.45, 1.05) };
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
    if (i === 0) vList.push({ kind: "tesla", canFly: true, c: 0xe2e6eb, spd: 7.4, name: "特斯拉飛行車", x: -4.5, z: 10.5, ry: 0 });
    else vList.push({ kind: "car", c: carCols[i], spd: 6.2 + (i % 3) * 0.4, name: `汽車#${i + 1}`, x: spawnPts[i][0], z: spawnPts[i][1], ry: spawnPts[i][2] });
  }
  [0xff595e, 0xffca3a, 0x7209b7, 0x00b4d8, 0xfb5607].forEach((c, i) => vList.push({ kind: "moto", c, spd: 8.0, name: `機車#${i + 1}`, x: spawnPts[10 + i][0], z: spawnPts[10 + i][1], ry: spawnPts[10 + i][2] }));
  [0xffbe0b, 0x06d6a0, 0xff70a6, 0x8338ec, 0x3a86ff].forEach((c, i) => vList.push({ kind: "bike", c, spd: 5.0, name: `腳踏車#${i + 1}`, x: spawnPts[15 + i][0], z: spawnPts[15 + i][1], ry: spawnPts[15 + i][2] }));

  vList.forEach((s, i) => {
    if (i === 0) { registerVehicle(s, true); return; }
    const k = i - 1, sgn = k & 4 ? 1 : -1, line = k & 2 ? 23 : -23, along = -42 + (k >> 3) * 31 + (k % 8) * 1.3;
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

  for (let i = 0; i < 9; i++) {
    const [sc, pc] = pal[i % 4], r = createRig(sc, pc), st = (i * 2) % roadNodes.length;
    r.rig.position.copy(roadNodes[st].pos); scene.add(r.rig);
    const nx = roadNodes[st].nb[0];
    walkers.push({ ...r, prev: st, tgt: nx, tPos: roadNodes[nx].pos.clone(), spd: _rand(2.6, 3.4), ph: _rand(_TWO_PI), fly: false, vel: new THREE.Vector3(), rec: 0, stuckT: 0, inVehicle: null, cooled: new Map(), boardCooldown: 0 });
  }
  const nw = createNaiwaRig(), nwSt = 12, nwNx = roadNodes[nwSt].nb[0];
  nw.rig.position.copy(roadNodes[nwSt].pos); scene.add(nw.rig);
  walkers.push({ ...nw, prev: nwSt, tgt: nwNx, tPos: roadNodes[nwNx].pos.clone(), spd: 2.8, ph: 0, fly: false, vel: new THREE.Vector3(), rec: 0, stuckT: 0, inVehicle: null, cooled: new Map(), boardCooldown: 0 });
}

function spawnElf() {
  const rig = new THREE.Group(), piv = new THREE.Group(); rig.add(piv);
  const skin = getMat(0xe2b494, 0.68, 0.04), shirt = getMat(0xf5f2e6, 0.82, 0), pants = getMat(0xa69b86, 0.84, 0), trim = getMat(0x1b1f23, 0.7, 0.05);
  addMesh(piv, getGeo("pTor", () => new THREE.BoxGeometry(0.48, 0.64, 0.28)), shirt, 0, 0.94, 0);
  addMesh(piv, getGeo("pV1", () => new THREE.BoxGeometry(0.22, 0.05, 0.3)), trim, 0, 1.24, 0.01, 0, 0, 0, false, false);
  addMesh(piv, getGeo("pNeck", () => new THREE.CylinderGeometry(0.11, 0.12, 0.16, 7)), skin, 0, 1.3, 0, 0, 0, 0, false, false);
  const hd = addMesh(piv, getGeo("pHd", () => new THREE.SphereGeometry(0.23, 10, 8)), skin, 0, 1.5, 0, 0, 0, 0, false, false);
  hd.scale.set(0.95, 1.08, 0.98);
  for (const sx of [-0.08, 0.08]) addMesh(piv, getGeo("pEye", () => new THREE.BoxGeometry(0.05, 0.025, 0.04)), trim, sx, 1.52, 0.21, 0, 0, 0, false, false);
  const lGeo = getGeo("rLeg", () => new THREE.CylinderGeometry(0.095, 0.085, 0.64, 6));
  const aGeo = getGeo("rArm", () => new THREE.CylinderGeometry(0.068, 0.06, 0.56, 6));
  const lL = addMesh(piv, lGeo, pants, -0.13, 0.32, 0, 0, 0, 0, false, false);
  const rL = addMesh(piv, lGeo, pants, 0.13, 0.32, 0, 0, 0, 0, false, false);
  const lA = addMesh(piv, aGeo, skin, -0.33, 0.92, 0, 0, 0, 0, false, false);
  const rA = addMesh(piv, aGeo, skin, 0.33, 0.92, 0, 0, 0, 0, false, false);
  addMesh(piv, getGeo("pSlv", () => new THREE.CylinderGeometry(0.085, 0.085, 0.22, 6)), shirt, -0.33, 1.1, 0, 0, 0, 0, false, false);
  addMesh(piv, getGeo("pSlv", () => new THREE.CylinderGeometry(0.085, 0.085, 0.22, 6)), shirt, 0.33, 1.1, 0, 0, 0, 0, false, false);
  rig.position.copy(spawnPos); scene.add(rig);
  player = { rig, piv, lL, rL, lA, rA, spd: 9.2, ph: 0 };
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
  if (!document.pointerLockElement) { // 無法鎖定游標時：移到畫面左右邊緣持續轉頭
    const r = mouseX / innerWidth;
    if (r < 0.04) fpvYaw += 0.03; else if (r > 0.96) fpvYaw -= 0.03;
  }
  if (!player) return;
  const p = player.rig.position;
  const eyeY = activeAct && activeAct.v && (activeAct.v.kind === "car" || activeAct.v.kind === "tesla") ? p.y + 0.95 : p.y + 1.55;
  const f = Math.cos(fpvPitch) * fpvDist;
  camera.position.set(p.x - Math.sin(fpvYaw) * f, Math.max(TOP_Y + 0.4, eyeY - Math.sin(fpvPitch) * fpvDist + fpvDist * 0.25), p.z - Math.cos(fpvYaw) * f);
  camera.lookAt(p.x + Math.sin(fpvYaw) * Math.cos(fpvPitch) * 10, eyeY + Math.sin(fpvPitch) * 10, p.z + Math.cos(fpvYaw) * Math.cos(fpvPitch) * 10);
}

function bindEvents() {
  const dom = renderer.domElement;
  dom.addEventListener("pointerdown", (e) => { dom.focus(); if (fpv) lockMouse(); dragging = true; px = e.clientX; py = e.clientY; });
  window.addEventListener("pointermove", (e) => {
    mouseX = e.clientX;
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

  window.addEventListener("beforeunload", e => { e.preventDefault(); e.returnValue = ""; }); // 防止 Ctrl+W 誤關
  const exitActive = () => {
    if (!activeAct) return;
    if (activeAct.type === "swing") activeAct.entry.occ = false;
    else if (activeAct.v) {
      const v = activeAct.v;
      v.driver = null; v.state = "parked"; v.drvSpd = 0; v.curSpd = 0; v.seat.visible = false; v.mesh.rotation.x = 0; v.mesh.position.y = TOP_Y;
    }
    player.rig.visible = showMe(); player.rig.position.copy(activeAct.exit());
    player.piv.rotation.set(0, 0, 0); player.piv.position.set(0, 0, 0);
    player.lL.rotation.x = 0; player.rL.rotation.x = 0;
    activeAct = null; syncHUD();
  };

  const handleKey = (e, down) => {
    const c = e.code;
    if (c === "KeyW" || c === "ArrowUp") { keys.w = down; e.preventDefault(); }
    if (c === "KeyA" || c === "ArrowLeft") { keys.a = down; e.preventDefault(); }
    if (c === "KeyS" || c === "ArrowDown") { keys.s = down; e.preventDefault(); }
    if (c === "KeyD" || c === "ArrowRight") { keys.d = down; e.preventDefault(); }
    if (c === "Space") { keys.space = down; if (activeAct && activeAct.v && activeAct.v.canFly) e.preventDefault(); }
    if (c === "ShiftLeft" || c === "ShiftRight") keys.shift = down;
    if (down && c === "KeyR" && !e.repeat) {
      fpv = !fpv;
      if (fpv) lockMouse(); else if (document.exitPointerLock) document.exitPointerLock();
      if (fpv) { fpvYaw = player ? player.rig.rotation.y : 0; toast("👁️ 已切換為第一人稱視角", "rgba(19,115,51,0.94)", 1500); }
      else { updateCamera(); toast("🛸 已切換回空中攝影機", "rgba(29,99,184,0.94)", 1500); }
      syncHUD();
    }
    if (down && c === "KeyF" && !e.repeat && !activeAct && nearAct && faintTimer <= 0) {
      activeAct = nearAct;
      if (activeAct.type === "swing") activeAct.entry.occ = true;
      else if (activeAct.type === "slide") slideT = 0;
      else if (activeAct.type === "play") toast(activeAct.msg(), "rgba(114,9,183,0.94)");
      else if (activeAct.type === "ride") activeAct.obj = activeAct.seat();
      else if (activeAct.type === "bench") {
        player.rig.position.set(activeAct.pos().x, TOP_Y + 0.16, activeAct.pos().z);
        player.rig.rotation.y = activeAct.rotY;
        player.lL.rotation.x = -_PI * 0.5; player.rL.rotation.x = -_PI * 0.5;
      } else {
        const v = activeAct.v;
        if (v.state === "npc" && v.driver) {
          const kicked = v.driver;
          kicked.inVehicle = null; kicked.boardCooldown = 3.5;
          kicked.rig.visible = true; kicked.rig.position.copy(safeExitPos(v));
          const nearest = roadNodes.reduce((b, n, idx) => n.pos.distanceTo(kicked.rig.position) < roadNodes[b].pos.distanceTo(kicked.rig.position) ? idx : b, 0);
          kicked.prev = nearest; kicked.tgt = roadNodes[nearest].nb[0]; kicked.tPos = roadNodes[kicked.tgt].pos.clone();
          toast(`🚗 已搶奪${v.name}，原駕駛被趕下車！`, "rgba(230,57,70,0.92)");
        }
        v.driver = "player"; v.state = "player"; v.drvSpd = 0; v.curSpd = 0;
        v.seat.visible = (v.kind === "car" || v.kind === "tesla");
        v.seat.userData.torso.material = getMat(0x2ec4b6, 0.8, 0);
      }
      syncHUD();
    }
    if (down && (c === "ControlLeft" || c === "ControlRight" || e.keyCode === 17)) exitActive();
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
  if (fpv) fpvDist = _constrain(fpvDist + e.delta * 0.01, 0, 14);
  else { viewSize = _constrain(viewSize + e.delta * 0.035, 24, 165); updateCamera(); }
  return false;
}
function windowResized() {
  if (typeof resizeCanvas === "function") resizeCanvas(window.innerWidth, window.innerHeight);
  if (camera && renderer) { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); }
}

function syncHUD() {
  const pr = document.getElementById("prompt"), st = document.getElementById("status");
  const vMode = fpv ? "第一人稱" : "空中視角";
  if (faintTimer > 0) { st.innerHTML = `狀態：<strong style="color:#d62828">💫 暈倒中（小木屋復活倒數）</strong>`; pr.style.display = "none"; return; }
  if (activeAct) {
    const n = activeAct.v ? `駕駛${activeAct.v.name}` : `${activeAct.label}中`;
    st.innerHTML = `狀態：<strong style="color:#0f766e">${n}（${vMode}）</strong>`;
    pr.style.display = "block"; pr.innerHTML = activeAct.v && activeAct.v.canFly ? `${n} ｜ <span class="key">空白鍵</span> 飛行 ／ <span class="key">Shift</span> 下降 ｜ <span class="key">Ctrl</span> 離開` : `${n} ｜ 按 <span class="key">Ctrl</span> 離開`;
  } else {
    st.innerHTML = `狀態：<strong>徒步探索中（${vMode}）</strong>`;
    if (nearAct) {
      const actTxt = nearAct.v && nearAct.v.state === "npc" ? `搶奪「${nearAct.v.name}」` : nearAct.label;
      pr.style.display = "block"; pr.innerHTML = `靠近${actTxt} ｜ 按 <span class="key">F</span> 互動`;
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
  lampBulbs.forEach(m => m.emissiveIntensity = 0.18 + night * 2.1);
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
    if (walkable(nx, nz, 0.3)) { cur.x = nx; cur.z = nz; moved = true; break; }
  }
  if (!moved) { if ((w.stuckT = (w.stuckT || 0) + dt) > 0.5) { w.stuckT = 0; return true; } }
  else w.stuckT = 0;
  cur.y = TOP_Y;
  let diff = baseAng - w.rig.rotation.y;
  while (diff > _PI) diff -= _TWO_PI; while (diff < -_PI) diff += _TWO_PI;
  w.rig.rotation.y += diff * Math.min(1, dt * 10);
  return false;
}

function updateWalkers(dt) {
  const now = _nowMs() * 0.001;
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

// 隨機自由行駛：遇到障礙物自動轉彎或倒車，不在外圍死繞圈
function updateVehicles(dt) {
  vehicles.forEach(v => {
    if (v.state === "parked") { v.curSpd = 0; return; }
    if (v.state === "npc") { driveLane(v, dt); }
    if (v.curSpd > 1.2) {
      const hr = (v.kind === "car" || v.kind === "tesla") ? 1.55 : 1.05;
      walkers.forEach(w => { if (!w.inVehicle && !w.fly && w.rec <= 0 && Math.hypot(w.rig.position.x - v.mesh.position.x, w.rig.position.z - v.mesh.position.z) < hr) { w.fly = true; w.rec = 2.4; w.vel.set(_rand(-8, 8), 12, _rand(-8, 8)); } });
      if (player && v.state === "npc" && !activeAct && faintTimer <= 0 && invulnTimer <= 0 && Math.hypot(player.rig.position.x - v.mesh.position.x, player.rig.position.z - v.mesh.position.z) < hr) {
        faintTimer = 2.4; toast("💥 被車輛撞到了！即將在中央小木屋復活..."); syncHUD();
      }
    }
  });
}

function setLane(v, dx, dz, line) {
  v.dx = dx; v.dz = dz; v.line = line;
  if (dx) v.mesh.position.z = line + dx * 1.75; else v.mesh.position.x = line - dz * 1.75;
  v.rotY = v.mesh.rotation.y = Math.atan2(dx, dz);
}
function driveLane(v, dt) {
  const p = v.mesh.position, dir = v.dx || v.dz, ax = v.dx ? "x" : "z", s = p[ax];
  const red = lightState === "g" && RD.some(c => (c - s) * dir > 7.6 && (c - s) * dir < 9);
  const jam = vehicles.some(o => { if (o === v) return false; const x = o.mesh.position.x - p.x, z = o.mesh.position.z - p.z, f = x * v.dx + z * v.dz; return f > 0 && f < 3.6 && Math.abs(x * v.dz - z * v.dx) < 1.2 && o.mesh.position.y < TOP_Y + 1; });
  v.wait = jam ? (v.wait || 0) + dt : 0;
  if (v.wait > 5) { v.wait = 0; setLane(v, -v.dx, -v.dz, v.line); return; }
  v.curSpd = red || jam ? 0 : v.spd;
  const ns = s + dir * v.curSpd * dt; p[ax] = ns;
  if (ns * dir > 54) { setLane(v, -v.dx, -v.dz, v.line); return; }
  for (const c of RD) for (const k of [-1, 1]) {
    const nx = v.dx ? 0 : k, nz = v.dx ? k : 0, t = v.dx ? c - nz * 1.75 : c + nx * 1.75;
    if ((s - t) * (ns - t) < 0 && Math.random() < 0.2) { p[ax] = t; setLane(v, nx, nz, c); return; }
  }
}
function updatePlayer(dt, sec) {
  if (!player) return;
  if (invulnTimer > 0) { invulnTimer = Math.max(0, invulnTimer - dt); player.rig.visible = showMe() && Math.floor(invulnTimer * 12) % 2 === 0; }
  if (faintTimer > 0) {
    faintTimer -= dt; player.piv.rotation.z = _PI * 0.5;
    if (faintTimer <= 0) {
      faintTimer = 0; invulnTimer = 2.0; player.piv.rotation.set(0, 0, 0); player.rig.position.copy(spawnPos);
      toast("🏡 已在中央小木屋復活！", "rgba(19,115,51,0.94)"); syncHUD();
    }
    return;
  }

  const near = !activeAct ? interactables.find(it => !(it.type === "swing" && it.entry.occ) && Math.hypot(it.pos().x - player.rig.position.x, it.pos().z - player.rig.position.z) < 3.4) || null : null;
  if (near !== nearAct) { nearAct = near; syncHUD(); }

  if (player.lW) { const flap = Math.sin(sec * 12) * 0.25; player.lW.rotation.y = 0.45 + flap; player.rW.rotation.y = -0.45 - flap; }

  if (activeAct && activeAct.type === "swing") {
    const wp = activeAct.pos(); player.rig.position.set(wp.x, wp.y - 0.15, wp.z);
    player.piv.rotation.x = activeAct.entry.piv.rotation.x * 0.65; player.rig.visible = showMe(); return;
  }
  if (activeAct && activeAct.type === "ride") {
    activeAct.obj.updateWorldMatrix(true, false);
    player.rig.position.copy(activeAct.obj.localToWorld(_v1.fromArray(activeAct.off)));
    player.rig.visible = showMe(); return;
  }
  if (activeAct && activeAct.type === "play") return;
  if (activeAct && activeAct.type === "bench") { player.rig.visible = showMe(); return; }
  if (activeAct && activeAct.type === "slide") {
    slideT = Math.min(1, slideT + dt * 0.9);
    player.rig.position.set(-10.8, TOP_Y + 1.55 - slideT * 1.45, -15.4 + slideT * 2.8);
    player.rig.rotation.y = 0; player.piv.rotation.x = -0.35; player.rig.visible = showMe();
    if (slideT >= 1) { player.piv.rotation.set(0, 0, 0); player.rig.position.copy(activeAct.exit()); activeAct = null; syncHUD(); }
    return;
  }
  if (activeAct) {
    const v = activeAct.v;
    player.rig.visible = showMe() && v.kind !== "car" && v.kind !== "tesla";
    player.rig.position.set(v.mesh.position.x, TOP_Y + 0.35, v.mesh.position.z);
    player.rig.rotation.y = v.rotY;
    const acc = (keys.w ? 1 : 0) - (keys.s ? 1 : 0), trn = (keys.a ? 1 : 0) - (keys.d ? 1 : 0);
    const topSpd = v.kind === "bike" ? 8.0 : 13.0;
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
    if (drivable(nx, v.mesh.position.z, mg, v, v.kind, true)) v.mesh.position.x = nx;
    if (drivable(v.mesh.position.x, nz, mg, v, v.kind, true)) v.mesh.position.z = nz;
    player.rig.position.y = v.mesh.position.y + 0.35;
    v.curSpd = Math.abs(v.drvSpd); v.mesh.rotation.y = v.rotY;
    return;
  }

  player.rig.visible = showMe(); player.piv.rotation.x = 0;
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
  }
}