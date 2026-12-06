const _PI = Math.PI, _TWO_PI = Math.PI * 2;
    const _constrain = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const _rand = (a, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const _nowMs = () => performance.now();
let scene, camera, renderer, dirLight, hemiLight, ready = false;
let viewSize = 62, yawDeg = 0, pitchDeg = 0, dragging = false, px = 0, py = 0;
const baseSph = new THREE.Spherical().setFromVector3(new THREE.Vector3(0.76, 0.88, 0.76).normalize());
const lookAtPt = new THREE.Vector3(0, 2.5, 0);

const PLAT_SIZE = 68, PLAT_H = 2.6, TOP_Y = 2.6, DAY_SEC = 480;
const gridCoords = [-26, 0, 26], innerCoords = [-13, 13];
let timeOffset = 135, lastMs = 0, toastTimer = null;

const geoPool = new Map(), matPool = new Map();
const lampBulbs = [], pointLights = [], nightWindows = [];
const walkers = [], cyclists = [], vehicles = [], trafficLights = [];
const roadNodes = [], swings = [], colliders = [], drops = [], interactables = [];
let ferrisWheel = null, ferrisCabins = [], balloons = [];
let waterRing = null, player = null, activeAct = null, nearAct = null;
let faintTimer = 0, invulnTimer = 0;

const spawnPos = new THREE.Vector3(-2.1, TOP_Y, 7.6);
const keys = { w: false, a: false, s: false, d: false };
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
    const vr = o.moto ? 0.65 : 1.25;
    if (Math.hypot(x - o.mesh.position.x, z - o.mesh.position.z) < r + vr) return true;
  }
  return false;
};

function toast(msg, bg = "rgba(214,40,40,0.94)", ms = 2200) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg; el.style.background = bg; el.style.display = "block";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.style.display = "none", ms);
}

function setup() {
  const cnv = createCanvas(windowWidth, windowHeight);
  cnv.elt.style.display = "none";
  initWorld();
}
window.addEventListener("load", () => { if (!ready) initWorld(); });

function initWorld() {
  if (ready || typeof THREE === "undefined") return;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcbe8b8);
  scene.fog = new THREE.Fog(0xcbe8b8, 125, 280);

  camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 420);
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.id = "three-canvas";
  renderer.domElement.tabIndex = 0;
  document.body.appendChild(renderer.domElement);
  renderer.domElement.focus();

  hemiLight = new THREE.HemisphereLight(0xffffff, 0x98cf7c, 0.92);
  hemiLight.position.set(0, 75, 0);
  scene.add(hemiLight);

  dirLight = new THREE.DirectionalLight(0xfff9eb, 1.35);
  dirLight.position.set(44, 75, 40);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 10; dirLight.shadow.camera.far = 195;
  dirLight.shadow.camera.left = -56; dirLight.shadow.camera.right = 56;
  dirLight.shadow.camera.top = 56; dirLight.shadow.camera.bottom = -56;
  dirLight.shadow.bias = -0.0006;
  scene.add(dirLight);

  buildPlatformAndRoads();
  buildInnerZones();
  buildCentralFountain();
  populateFixedCity();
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
  updateFerrisAndBalloons(dt, sec);
  updateFountain(sec);
  updateVehicles(dt);
  updateWalkers(dt);
  updateCyclists(dt);
  updatePlayer(dt, sec);
  renderer.render(scene, camera);
}

function buildPlatformAndRoads() {
  addMesh(scene, getGeo("gnd", () => new THREE.BoxGeometry(175, 1.2, 175)), getMat(0xb7e89b, 0.9, 0), 0, -0.6, 0, 0, 0, 0, false, true);
  const sideMat = getMat(0x98dc76, 0.85, 0), topMat = getMat(0x646b73, 0.86, 0.04);
  const plat = new THREE.Mesh(getGeo("mainPlat", () => new THREE.BoxGeometry(PLAT_SIZE, PLAT_H, PLAT_SIZE)), [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
  plat.position.set(0, PLAT_H * 0.5, 0); plat.castShadow = true; plat.receiveShadow = true;
  scene.add(plat);

  const blkGeo = getGeo("blkTile", () => new THREE.BoxGeometry(16, 0.02, 16)), blkMat = getMat(0x525860, 0.88, 0.04);
  for (const gx of gridCoords) for (const gz of gridCoords) addMesh(scene, blkGeo, blkMat, gx, TOP_Y + 0.01, gz, 0, 0, 0, false, true);

  const wM = getMat(0xf8f9fa, 0.75, 0.02), bM = getMat(0x1b1f23, 0.82, 0.05), dM = getMat(0xadb5bd, 0.8, 0.02);
  const zZ = getGeo("zStrZ", () => new THREE.BoxGeometry(5.2, 0.025, 1.1)), zX = getGeo("zStrX", () => new THREE.BoxGeometry(1.1, 0.025, 5.2));
  const dZ = getGeo("dZ", () => new THREE.BoxGeometry(0.18, 0.02, 1.6)), dX = getGeo("dX", () => new THREE.BoxGeometry(1.6, 0.02, 0.18));
  for (const mid of [-13, 13]) {
    for (let i = 0; i < 8; i++) {
      const off = -4.375 + i * 1.25;
      addMesh(scene, zZ, i % 2 === 0 ? wM : bM, 0, TOP_Y + 0.015, mid + off, 0, 0, 0, false, true);
      addMesh(scene, zX, i % 2 === 0 ? wM : bM, mid + off, TOP_Y + 0.015, 0, 0, 0, 0, false, true);
    }
    for (const outer of [-26, 26]) for (const d of [-3, 0, 3]) {
      addMesh(scene, dZ, dM, outer, TOP_Y + 0.015, mid + d, 0, 0, 0, false, true);
      addMesh(scene, dX, dM, mid + d, TOP_Y + 0.015, outer, 0, 0, 0, false, true);
    }
  }
}

function buildInnerZones() {
  // 西北 (-13, -13)：遊樂公園（含碰撞盒避免人物與車輛穿模）
  const park = new THREE.Group(); park.position.set(-13, TOP_Y, -13);
  addMesh(park, getGeo("pkLawn", () => new THREE.BoxGeometry(9.4, 0.03, 9.4)), getMat(0x7bc96f, 0.85, 0), 0, 0.015, 0, 0, 0, 0, false, true);
  const wood = getMat(0x9c6644, 0.8, 0.05);
  addMesh(park, getGeo("pavBase", () => new THREE.BoxGeometry(2.8, 0.18, 2.8)), getMat(0xe2e8f0, 0.85, 0), -2.3, 0.09, -2.3, 0, 0, 0, false, true);
  for (const px of [-3.4, -1.2]) for (const pz of [-3.4, -1.2]) addMesh(park, getGeo("pavCol", () => new THREE.CylinderGeometry(0.1, 0.12, 2.1, 6)), wood, px, 1.2, pz, 0, 0, 0, false, false);
  addMesh(park, getGeo("pavRoof", () => new THREE.ConeGeometry(2.3, 1.3, 4)), getMat(0xe76f51, 0.72, 0.08), -2.3, 2.9, -2.3, 0, Math.PI * 0.25, 0);
  addCollider(-15.3, -15.3, 1.4, 1.4);

  addMesh(park, getGeo("slTop", () => new THREE.BoxGeometry(1.2, 0.16, 1.2)), getMat(0x219ebc, 0.65, 0.15), 2.2, 1.45, -2.8, 0, 0, 0, false, false);
  addMesh(park, getGeo("slChute", () => new THREE.BoxGeometry(0.95, 0.12, 2.3)), getMat(0xffb703, 0.45, 0.2), 2.2, 0.78, -1.3, 0.56, 0, 0, false, false);
  addCollider(-10.8, -15.1, 0.75, 1.5);

  const swGrp = new THREE.Group(); swGrp.position.set(-2.0, 0, 2.2);
  const teal = getMat(0x2a9d8f, 0.65, 0.2), rope = getMat(0x495057, 0.7, 0.3);
  addMesh(swGrp, getGeo("swBar", () => new THREE.CylinderGeometry(0.08, 0.08, 3.0, 6)), teal, 0, 2.3, 0, 0, 0, Math.PI * 0.5, false, false);
  for (const sx of [-1.35, 1.35]) {
    addMesh(swGrp, getGeo("swLeg", () => new THREE.CylinderGeometry(0.07, 0.08, 2.4, 6)), teal, sx, 1.15, -0.5, 0.24, 0, 0, false, false);
    addMesh(swGrp, getGeo("swLeg", () => new THREE.CylinderGeometry(0.07, 0.08, 2.4, 6)), teal, sx, 1.15, 0.5, -0.24, 0, 0, false, false);
    addCollider(-15.0 + sx, -10.8, 0.2, 0.5);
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

  // 東北 (13, -13)：美食街
  const mkt = new THREE.Group(); mkt.position.set(13, TOP_Y, -13);
  const redP = getMat(0xd62828, 0.65, 0.15);
  addMesh(mkt, getGeo("mkCol", () => new THREE.CylinderGeometry(0.14, 0.16, 2.7, 6)), redP, -1.6, 1.35, 3.6, 0, 0, 0, false, false);
  addMesh(mkt, getGeo("mkCol", () => new THREE.CylinderGeometry(0.14, 0.16, 2.7, 6)), redP, 1.6, 1.35, 3.6, 0, 0, 0, false, false);
  addMesh(mkt, getGeo("mkTop", () => new THREE.BoxGeometry(3.8, 0.48, 0.32)), redP, 0, 2.75, 3.6);
  addMesh(mkt, getGeo("mkSign", () => new THREE.BoxGeometry(2.3, 0.35, 0.38)), getGlowMat(0xfcbf49, 0xff9f1c, 0.5, 1, true), 0, 2.75, 3.6, 0, 0, 0, false, true);
  addCollider(11.4, -9.4, 0.25, 0.25); addCollider(14.6, -9.4, 0.25, 0.25);
  createVendorStall(mkt, -2.4, 0, -2.2, 0, 0xe63946, 0xf1faee);
  createVendorStall(mkt, 2.4, 0, -2.2, 0, 0xffb703, 0x219ebc);
  createVendorStall(mkt, -2.4, 0, 1.1, Math.PI * 0.5, 0xf77f00, 0xfcbf49);
  addCollider(10.6, -15.2, 1.2, 0.65); addCollider(15.4, -15.2, 1.2, 0.65); addCollider(10.6, -11.9, 0.65, 1.2);
  scene.add(mkt);

  // 西南 (-13, 13)：百貨大樓
  const mall = new THREE.Group(); mall.position.set(-13, TOP_Y, 13);
  const stone = getMat(0xe9eef2, 0.7, 0.1), blue = getMat(0x1d63b8, 0.5, 0.25), steel = getMat(0x2b3a4a, 0.45, 0.45);
  const glass = getGlowMat(0x90e0ef, 0x0096c7, 0.45, 0.92, true);
  addMesh(mall, getGeo("mlBase", () => new THREE.BoxGeometry(6.6, 2.3, 6.2)), stone, 0, 1.15, 0);
  addMesh(mall, getGeo("mlWing", () => new THREE.BoxGeometry(1.4, 5.2, 4.2)), blue, -3.0, 2.6, -0.2);
  addMesh(mall, getGeo("mlWing", () => new THREE.BoxGeometry(1.4, 5.2, 4.2)), blue, 3.0, 2.6, -0.2);
  addMesh(mall, getGeo("mlTow", () => new THREE.BoxGeometry(4.8, 7.0, 4.6)), stone, 0, 5.8, -0.2);
  for (const wy of [3.5, 5.2, 6.9, 8.5]) {
    addMesh(mall, getGeo("mlWin", () => new THREE.BoxGeometry(4.92, 0.95, 4.72)), glass, 0, wy, -0.2, 0, 0, 0, false, true);
    addMesh(mall, getGeo("mlRim", () => new THREE.BoxGeometry(5.05, 0.15, 4.85)), steel, 0, wy + 0.55, -0.2, 0, 0, 0, false, false);
  }
  addMesh(mall, getGeo("mlSign", () => new THREE.BoxGeometry(2.6, 0.5, 0.4)), getGlowMat(0xfff3b0, 0xffb703, 0.9, 1, true), 0, 9.8, 1.8, 0, 0, 0, false, true);
  addCollider(-13, 13, 3.7, 3.1);
  scene.add(mall);

  // 東南 (13, 13)：拍貼與夾娃娃廣場
  const arc = new THREE.Group(); arc.position.set(13, TOP_Y, 13);
  const aGlass = getGlowMat(0xcaf0f8, 0x90e0ef, 0.4, 0.82, true);
  [0xff70a6, 0x70d6ff].forEach((c, i) => {
    const px = -2.8 + i * 1.7;
    addMesh(arc, getGeo("pbBody", () => new THREE.BoxGeometry(1.4, 2.3, 1.35)), getMat(c, 0.6, 0.12), px, 1.15, -2.0);
    addMesh(arc, getGeo("pbScr", () => new THREE.BoxGeometry(0.55, 0.45, 0.1)), getGlowMat(0xffffff, 0xff70a6, 0.85, 1, true), -3.1 + i * 1.7, 1.4, -1.28, 0, 0, 0, false, false);
    addCollider(13 + px, 11.0, 0.72, 0.7);
  });
  [0xffbe0b, 0x8338ec, 0xff595e].forEach((c, i) => {
    const cx = 1.2 + i * 1.35;
    addMesh(arc, getGeo("cwBase", () => new THREE.BoxGeometry(1.1, 0.95, 1.0)), getMat(c, 0.58, 0.15), cx, 0.475, -1.8);
    addMesh(arc, getGeo("cwTop", () => new THREE.BoxGeometry(1.05, 1.05, 0.95)), aGlass, cx, 1.48, -1.8, 0, 0, 0, false, true);
    addCollider(13 + cx, 11.2, 0.58, 0.52);
  });
  scene.add(arc);
}

function buildCentralFountain() {
  const f = new THREE.Group(); f.position.set(0, TOP_Y, -1.6);
  const stone = getMat(0xe2e8f0, 0.75, 0.08), water = getGlowMat(0x48cae4, 0x00b4d8, 0.45, 0.88, true);
  addMesh(f, getGeo("fnPool", () => new THREE.CylinderGeometry(2.7, 2.9, 0.5, 8)), stone, 0, 0.25, 0, 0, Math.PI / 8, 0);
  addMesh(f, getGeo("fnWat", () => new THREE.CylinderGeometry(2.4, 2.4, 0.4, 8)), water, 0, 0.24, 0, 0, Math.PI / 8, 0, false, true);
  waterRing = addMesh(f, getGeo("fnRing", () => new THREE.RingGeometry(0.7, 1.4, 16)), water, 0, 0.47, 0, -Math.PI * 0.5, 0, 0, false, false);
  addMesh(f, getGeo("fnCol1", () => new THREE.CylinderGeometry(0.52, 0.68, 1.2, 8)), stone, 0, 0.62, 0, 0, 0, 0, false, false);
  addMesh(f, getGeo("fnDish1", () => new THREE.CylinderGeometry(1.3, 0.8, 0.26, 8)), stone, 0, 1.28, 0, 0, 0, 0, false, false);
  addMesh(f, getGeo("fnCol2", () => new THREE.CylinderGeometry(0.3, 0.4, 0.9, 8)), stone, 0, 1.8, 0, 0, 0, 0, false, false);
  addMesh(f, getGeo("fnDish2", () => new THREE.CylinderGeometry(0.72, 0.42, 0.2, 8)), stone, 0, 2.3, 0, 0, 0, 0, false, false);
  const dGeo = getGeo("fnDrop", () => new THREE.OctahedronGeometry(0.12, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    drops.push({ m: addMesh(f, dGeo, water, Math.cos(a) * 0.6, 2.4, Math.sin(a) * 0.6, 0, 0, 0, false, false), a, ph: i });
  }
  const pt = new THREE.PointLight(0x72efdd, 0, 15, 1.6);
  pt.position.set(0, 1.6, 0); pt.userData = { max: 1.4 };
  f.add(pt); pointLights.push(pt);
  scene.add(f); addCollider(0, -1.6, 2.8, 2.8);
}

function createTaipei101(x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const bodyMat = getMat(0x4ea89d, 0.55, 0.25), glassMat = getGlowMat(0x80ffdb, 0x48bfe3, 0.5, 0.9, true);
  const goldMat = getGlowMat(0xffd166, 0xffb703, 0.65, 1, true), steelMat = getMat(0x2b3a4a, 0.4, 0.5);
  addMesh(g, getGeo("t101Base", () => new THREE.BoxGeometry(5.6, 3.2, 5.6)), bodyMat, 0, 1.6, 0);
  addMesh(g, getGeo("t101BaseWin", () => new THREE.BoxGeometry(5.72, 2.2, 5.72)), glassMat, 0, 1.7, 0, 0, 0, 0, false, true);
  const tierGeo = getGeo("t101Tier", () => new THREE.CylinderGeometry(2.65, 2.15, 1.75, 4));
  const tierWinGeo = getGeo("t101TierWin", () => new THREE.CylinderGeometry(2.72, 2.22, 1.15, 4));
  for (let i = 0; i < 8; i++) {
    const ty = 4.05 + i * 1.75;
    addMesh(g, tierGeo, bodyMat, 0, ty, 0, 0, Math.PI * 0.25, 0);
    addMesh(g, tierWinGeo, glassMat, 0, ty + 0.1, 0, 0, Math.PI * 0.25, 0, false, true);
  }
  const coinGeo = getGeo("t101Coin", () => new THREE.CylinderGeometry(0.65, 0.65, 0.2, 12));
  for (const [cx, cz, ry] of [[0, 2.85, 0], [0, -2.85, 0], [2.85, 0, Math.PI * 0.5], [-2.85, 0, Math.PI * 0.5]]) {
    addMesh(g, coinGeo, goldMat, cx, 3.2, cz, Math.PI * 0.5, ry, 0, false, false);
  }
  addMesh(g, getGeo("t101Top1", () => new THREE.BoxGeometry(2.8, 1.6, 2.8)), steelMat, 0, 18.0, 0);
  addMesh(g, getGeo("t101Top2", () => new THREE.BoxGeometry(1.7, 1.8, 1.7)), goldMat, 0, 19.7, 0, 0, 0, 0, false, false);
  addMesh(g, getGeo("t101Spire", () => new THREE.CylinderGeometry(0.08, 0.35, 4.8, 6)), steelMat, 0, 23.0, 0, 0, 0, 0, false, false);
  scene.add(g); addCollider(x, z, 2.85, 2.85);
}

function createGasStation(x, y, z, rotY = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY;
  const white = getMat(0xf8f9fa, 0.72, 0.08), red = getMat(0xe63946, 0.65, 0.15);
  const dark = getMat(0x2b303a, 0.6, 0.3), glow = getGlowMat(0xfff3b0, 0xffbe0b, 0.75, 1, true);
  addMesh(g, getGeo("gsBooth", () => new THREE.BoxGeometry(3.2, 2.4, 2.2)), white, 0, 1.2, -1.9);
  addMesh(g, getGeo("gsBoothR", () => new THREE.BoxGeometry(3.4, 0.35, 2.4)), red, 0, 2.55, -1.9);
  addMesh(g, getGeo("gsRoofW", () => new THREE.BoxGeometry(6.4, 0.45, 4.4)), white, 0, 3.6, 0.8);
  addMesh(g, getGeo("gsRoofR", () => new THREE.BoxGeometry(6.55, 0.25, 4.55)), red, 0, 3.9, 0.8);
  for (const px of [-2.5, 2.5]) for (const pz of [-0.6, 2.1]) addMesh(g, getGeo("gsCol", () => new THREE.CylinderGeometry(0.16, 0.18, 3.4, 8)), white, px, 1.7, pz);
  for (const ix of [-1.4, 1.4]) {
    addMesh(g, getGeo("gsIsl", () => new THREE.BoxGeometry(1.1, 0.18, 2.2)), getMat(0xadb5bd, 0.8, 0.1), ix, 0.09, 0.8, 0, 0, 0, false, true);
    addMesh(g, getGeo("gsPump", () => new THREE.BoxGeometry(0.55, 1.35, 0.45)), ix < 0 ? red : getMat(0x1d63b8, 0.6, 0.2), ix, 0.85, 0.8);
    addMesh(g, getGeo("gsScr", () => new THREE.BoxGeometry(0.38, 0.3, 0.48)), glow, ix, 1.15, 0.8, 0, 0, 0, false, false);
  }
  addMesh(g, getGeo("gsSignP", () => new THREE.CylinderGeometry(0.1, 0.12, 3.8, 6)), dark, 3.4, 1.9, 2.4, 0, 0, 0, false, false);
  addMesh(g, getGeo("gsSignB", () => new THREE.BoxGeometry(1.1, 1.6, 0.22)), glow, 3.4, 3.2, 2.4, 0, 0, 0, false, false);
  scene.add(g); addCollider(x, z, 3.2, 2.5);
}

function createFerrisWheel(x, y, z, rotY = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY;
  const legMat = getMat(0x2b3a4a, 0.5, 0.4), rimMat = getGlowMat(0xff70a6, 0xff477e, 0.45, 1, true), spokeMat = getMat(0xf8f9fa, 0.5, 0.3);
  for (const lz of [-0.95, 0.95]) {
    addMesh(g, getGeo("fwLeg", () => new THREE.CylinderGeometry(0.14, 0.2, 6.2, 6)), legMat, -1.5, 2.9, lz, 0, 0, -0.26);
    addMesh(g, getGeo("fwLeg", () => new THREE.CylinderGeometry(0.14, 0.2, 6.2, 6)), legMat, 1.5, 2.9, lz, 0, 0, 0.26);
  }
  addMesh(g, getGeo("fwAxle", () => new THREE.CylinderGeometry(0.24, 0.24, 2.4, 8)), getMat(0xffbe0b, 0.4, 0.5), 0, 5.7, 0, Math.PI * 0.5, 0, 0);
  const wheel = new THREE.Group(); wheel.position.set(0, 5.7, 0);
  const R = 4.4, count = 12, ringGeo = getGeo("fwRing", () => new THREE.TorusGeometry(R, 0.11, 6, 24));
  addMesh(wheel, ringGeo, rimMat, 0, 0, -0.55, 0, 0, 0, false, false);
  addMesh(wheel, ringGeo, rimMat, 0, 0, 0.55, 0, 0, 0, false, false);
  const spokeGeo = getGeo("fwSpoke", () => new THREE.CylinderGeometry(0.04, 0.04, R * 2, 5));
  const cabColors = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0x6a4c93, 0xff9f1c];
  const cabGeo = getGeo("fwCab", () => new THREE.BoxGeometry(0.75, 0.85, 0.75)), cabRoofGeo = getGeo("fwCabR", () => new THREE.ConeGeometry(0.58, 0.36, 4));
  ferrisCabins = [];
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2;
    if (i < count / 2) {
      addMesh(wheel, spokeGeo, spokeMat, 0, 0, -0.55, 0, 0, ang, false, false);
      addMesh(wheel, spokeGeo, spokeMat, 0, 0, 0.55, 0, 0, ang, false, false);
    }
    const cabPiv = new THREE.Group(); cabPiv.position.set(Math.cos(ang) * R, Math.sin(ang) * R, 0);
    const cMat = getGlowMat(cabColors[i % cabColors.length], cabColors[i % cabColors.length], 0.35, 1, true);
    addMesh(cabPiv, cabGeo, cMat, 0, -0.45, 0, 0, 0, 0, false, false);
    addMesh(cabPiv, cabRoofGeo, getMat(0xffffff, 0.7, 0.1), 0, 0.12, 0, 0, Math.PI * 0.25, 0, false, false);
    wheel.add(cabPiv); ferrisCabins.push(cabPiv);
  }
  g.add(wheel); ferrisWheel = wheel; scene.add(g); addCollider(x, z, 2.5, 2.0);
}

function createSkyscraper(style, x, y, z, rotY = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY;
  const winBlue = getGlowMat(0x90e0ef, 0x48bfe3, 0.5, 0.92, true), winGold = getGlowMat(0xfff3b0, 0xffb703, 0.55, 0.95, true);
  if (style === 0) {
    addMesh(g, getGeo("sk0B", () => new THREE.BoxGeometry(4.4, 12.5, 4.0)), getMat(0x1d3557, 0.4, 0.4), 0, 6.25, 0);
    for (let fy = 1.6; fy <= 11.4; fy += 1.4) addMesh(g, getGeo("sk0W", () => new THREE.BoxGeometry(4.52, 0.85, 4.12)), winBlue, 0, fy, 0, 0, 0, 0, false, true);
    addMesh(g, getGeo("sk0Top", () => new THREE.BoxGeometry(2.6, 1.4, 2.4)), getMat(0x457b9d, 0.4, 0.4), 0, 13.2, 0, 0, 0, 0, false, false);
    addCollider(x, z, 2.4, 2.2);
  } else if (style === 1) {
    addMesh(g, getGeo("sk1L1", () => new THREE.BoxGeometry(5.0, 4.6, 4.4)), getMat(0xf4a261, 0.72, 0.1), 0, 2.3, 0);
    addMesh(g, getGeo("sk1L2", () => new THREE.BoxGeometry(3.8, 4.4, 3.4)), getMat(0xe76f51, 0.72, 0.1), 0, 6.8, 0);
    addMesh(g, getGeo("sk1L3", () => new THREE.BoxGeometry(2.5, 3.8, 2.4)), getMat(0xfefae0, 0.72, 0.1), 0, 10.9, 0);
    addMesh(g, getGeo("sk1W1", () => new THREE.BoxGeometry(5.1, 2.8, 4.5)), winGold, 0, 2.4, 0, 0, 0, 0, false, true);
    addMesh(g, getGeo("sk1W2", () => new THREE.BoxGeometry(3.9, 2.6, 3.5)), winGold, 0, 6.9, 0, 0, 0, 0, false, true);
    addCollider(x, z, 2.6, 2.4);
  } else if (style === 2) {
    addMesh(g, getGeo("sk2T", () => new THREE.BoxGeometry(2.1, 11.2, 3.2)), getMat(0xe2e8f0, 0.65, 0.2), -1.45, 5.6, 0);
    addMesh(g, getGeo("sk2T", () => new THREE.BoxGeometry(2.1, 11.2, 3.2)), getMat(0xe2e8f0, 0.65, 0.2), 1.45, 5.6, 0);
    addMesh(g, getGeo("sk2W", () => new THREE.BoxGeometry(2.2, 8.8, 3.3)), winBlue, -1.45, 5.8, 0, 0, 0, 0, false, true);
    addMesh(g, getGeo("sk2W", () => new THREE.BoxGeometry(2.2, 8.8, 3.3)), winBlue, 1.45, 5.8, 0, 0, 0, 0, false, true);
    addMesh(g, getGeo("sk2Br", () => new THREE.BoxGeometry(1.4, 1.1, 1.6)), winGold, 0, 7.6, 0, 0, 0, 0, false, false);
    addCollider(x, z, 2.65, 1.9);
  } else {
    addMesh(g, getGeo("sk3Cyl", () => new THREE.CylinderGeometry(2.25, 2.4, 11.8, 12)), getMat(0x5e60ce, 0.55, 0.25), 0, 5.9, 0);
    for (const wy of [2.4, 4.6, 6.8, 9.0]) addMesh(g, getGeo("sk3Ring", () => new THREE.CylinderGeometry(2.38, 2.38, 0.9, 12)), winGold, 0, wy, 0, 0, 0, 0, false, true);
    addMesh(g, getGeo("sk3Cap", () => new THREE.ConeGeometry(2.45, 1.8, 12)), getMat(0x3a0ca3, 0.5, 0.3), 0, 12.7, 0, 0, 0, 0, false, false);
    addCollider(x, z, 2.45, 2.45);
  }
  scene.add(g);
}

// 停車場（內含無人停放的汽機車，主角與 50% 機率路人皆可上車開走）
function createParkingLot(x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  addMesh(g, getGeo("pkAsph", () => new THREE.BoxGeometry(7.2, 0.04, 6.4)), getMat(0x343a40, 0.88, 0.05), 0, 0.02, 0, 0, 0, 0, false, true);
  const lMat = getMat(0xf8f9fa, 0.75, 0);
  for (const lx of [-2.3, 0, 2.3]) addMesh(g, getGeo("pkLn", () => new THREE.BoxGeometry(0.12, 0.03, 3.2)), lMat, lx, 0.04, -1.1, 0, 0, 0, false, true);
  addMesh(g, getGeo("pkSign", () => new THREE.BoxGeometry(1.2, 1.0, 0.16)), getGlowMat(0x1d63b8, 0x48cae4, 0.6, 1, true), 0, 2.2, -3.0, 0, 0, 0, false, false);
  addMesh(g, getGeo("pkPole", () => new THREE.CylinderGeometry(0.08, 0.1, 2.2, 6)), getMat(0x2b303a, 0.6, 0.3), 0, 1.1, -3.0, 0, 0, 0, false, false);
  addCollider(x, z - 3.0, 0.4, 0.3);
  scene.add(g);
}

// 修正電線桿與高架電線（橫擔垂直於電線，雙線精準連接兩端絕緣礙子，無空中漂浮線條）
function createUtilityPolesAndWires() {
  const poleMat = getMat(0x5c4033, 0.85, 0.05), crossMat = getMat(0x343a40, 0.6, 0.3);
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1f2428 });
  const poleGeo = getGeo("upPole", () => new THREE.CylinderGeometry(0.1, 0.14, 4.4, 6));
  const crossGeo = getGeo("upCross", () => new THREE.BoxGeometry(1.3, 0.1, 0.1));
  const insGeo = getGeo("upIns", () => new THREE.CylinderGeometry(0.04, 0.04, 0.18, 5));

  const chains = [
    [[-19.6, -19.6], [-6.4, -19.6], [6.4, -19.6], [19.6, -19.6]],
    [[-19.6, 19.6], [-6.4, 19.6], [6.4, 19.6], [19.6, 19.6]],
    [[-19.6, -19.6], [-19.6, -6.4], [-19.6, 6.4], [-19.6, 19.6]],
    [[19.6, -19.6], [19.6, -6.4], [19.6, 6.4], [19.6, 19.6]]
  ];
  const placed = new Map();
  chains.forEach((pts) => {
    for (let i = 0; i < pts.length; i++) {
      const [px, pz] = pts[i], key = `${px}_${pz}`;
      const nx = i < pts.length - 1 ? pts[i + 1][0] : pts[i - 1][0];
      const nz = i < pts.length - 1 ? pts[i + 1][1] : pts[i - 1][1];
      const dirAng = Math.atan2(nx - px, nz - pz);
      if (!placed.has(key)) {
        const p = new THREE.Group(); p.position.set(px, TOP_Y, pz); p.rotation.y = dirAng;
        addMesh(p, poleGeo, poleMat, 0, 2.2, 0, 0, 0, 0, false, false);
        addMesh(p, crossGeo, crossMat, 0, 4.1, 0, 0, 0, 0, false, false);
        addMesh(p, insGeo, getMat(0x90e0ef, 0.4, 0.2), -0.52, 4.22, 0, 0, 0, 0, false, false);
        addMesh(p, insGeo, getMat(0x90e0ef, 0.4, 0.2), 0.52, 4.22, 0, 0, 0, 0, false, false);
        scene.add(p); addCollider(px, pz, 0.22, 0.22);
        placed.set(key, p);
      }
      if (i < pts.length - 1) {
        const p1 = placed.get(key), p2Key = `${nx}_${nz}`;
        const perpX = Math.cos(dirAng) * 0.52, perpZ = -Math.sin(dirAng) * 0.52;
        const wy = TOP_Y + 4.22;
        for (const s of [-1, 1]) {
          const ptsArr = [];
          for (let k = 0; k <= 6; k++) {
            const t = k / 6, sag = Math.sin(t * Math.PI) * 0.22;
            ptsArr.push(new THREE.Vector3(
              px + (nx - px) * t + perpX * s,
              wy - sag,
              pz + (nz - pz) * t + perpZ * s
            ));
          }
          scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ptsArr), wireMat));
        }
      }
    }
  });
}

// 修正空中掛飾：旗幟與布簾掛於實心立柱間，氣球則牢牢綁在地面立柱頂端（不會空中漂浮）
function createSkyDecorations() {
  const colors = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0xff70a6, 0x9b5de5];
  const postMat = getMat(0x2b303a, 0.5, 0.4), lineMat = new THREE.LineBasicMaterial({ color: 0x2b303a });
  const postGeo = getGeo("sdPost", () => new THREE.CylinderGeometry(0.09, 0.12, 4.6, 6));
  const flagGeo = getGeo("sdFlag", () => new THREE.ConeGeometry(0.28, 0.52, 3));
  const clothGeo = getGeo("sdCloth", () => new THREE.BoxGeometry(0.95, 0.48, 0.06));
  const balGeo = getGeo("sdBal", () => new THREE.SphereGeometry(0.3, 8, 6));
  const balPostGeo = getGeo("sdBalPost", () => new THREE.CylinderGeometry(0.07, 0.1, 2.3, 6));
  const strGeo = getGeo("sdStr", () => new THREE.CylinderGeometry(0.012, 0.012, 0.85, 4));

  const spans = [
    { x1: -5.2, z1: -13, x2: 5.2, z2: -13, cloth: false },
    { x1: -5.2, z1: 13, x2: 5.2, z2: 13, cloth: true },
    { x1: -13, z1: -5.2, x2: -13, z2: 5.2, cloth: true },
    { x1: 13, z1: -5.2, x2: 13, z2: 5.2, cloth: false }
  ];
  spans.forEach((sp, idx) => {
    addMesh(scene, postGeo, postMat, sp.x1, TOP_Y + 2.3, sp.z1, 0, 0, 0, false, false);
    addMesh(scene, postGeo, postMat, sp.x2, TOP_Y + 2.3, sp.z2, 0, 0, 0, false, false);
    addCollider(sp.x1, sp.z1, 0.2, 0.2); addCollider(sp.x2, sp.z2, 0.2, 0.2);
    const ang = Math.atan2(sp.x2 - sp.x1, sp.z2 - sp.z1);
    const linePts = [new THREE.Vector3(sp.x1, TOP_Y + 4.45, sp.z1), new THREE.Vector3(sp.x2, TOP_Y + 4.45, sp.z2)];
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(linePts), lineMat));
    for (let i = 1; i < 8; i++) {
      const t = i / 8, ix = sp.x1 + (sp.x2 - sp.x1) * t, iz = sp.z1 + (sp.z2 - sp.z1) * t;
      const cMat = getMat(colors[(i + idx) % colors.length], 0.72, 0.05);
      if (sp.cloth) addMesh(scene, clothGeo, cMat, ix, TOP_Y + 4.18, iz, 0, ang + Math.PI * 0.5, 0, false, false);
      else addMesh(scene, flagGeo, cMat, ix, TOP_Y + 4.18, iz, Math.PI, ang, 0, false, false);
    }
  });

  // 氣球束：綁在從地面立起的固定柱子上，不會無故飛走
  const balSpots = [[-5.6, -5.6], [5.6, -5.6], [5.6, 5.6], [-5.6, 5.6], [-18.8, -13], [18.8, 13]];
  balloons = [];
  balSpots.forEach(([bx, bz], i) => {
    addMesh(scene, balPostGeo, postMat, bx, TOP_Y + 1.15, bz, 0, 0, 0, false, false);
    addCollider(bx, bz, 0.2, 0.2);
    const bg = new THREE.Group(); bg.position.set(bx, TOP_Y + 2.3, bz);
    addMesh(bg, strGeo, postMat, 0, 0.42, 0, 0, 0, 0, false, false);
    [[0, 0.95, 0, 0], [-0.24, 0.78, 0.14, 1], [0.24, 0.8, -0.14, 2]].forEach(([dx, dy, dz, ci]) => {
      addMesh(bg, balGeo, getMat(colors[(i + ci) % colors.length], 0.45, 0.1), dx, dy, dz, 0, 0, 0, false, false);
    });
    scene.add(bg);
    balloons.push({ g: bg, baseZ: 0, ph: i * 1.1 });
  });
}

function createTree(x, y, z, sc = 1, orange = false) {
  const t = new THREE.Group(); t.position.set(x, y, z); t.scale.setScalar(sc);
  addMesh(t, getGeo("trPad", () => new THREE.BoxGeometry(1.1, 0.1, 1.1)), getMat(0x788087, 0.85, 0.05), 0, 0.05, 0, 0, 0, 0, false, true);
  addMesh(t, getGeo("trLog", () => new THREE.CylinderGeometry(0.2, 0.32, 2.4, 7)), getMat(0x7c4d2b, 0.88, 0), 0, 1.25, 0, 0, 0, 0, false, false);
  const pal = orange ? [0xff9f1c, 0xffbf69, 0xf47920] : [0x2d936c, 0x4ea854, 0x74c652];
  [[0, 3.1, 0, 0.98, 0], [0.58, 2.75, 0.3, 0.7, 1], [-0.56, 2.8, -0.24, 0.72, 2]].forEach(([dx, dy, dz, r, ci]) => {
    addMesh(t, getGeo(`ico_${r}`, () => new THREE.IcosahedronGeometry(r, 1)), getMat(pal[ci], 0.78, 0), dx, dy, dz, r, ci, 0.2, true, false);
  });
  scene.add(t); addCollider(x, z, 0.55 * sc, 0.55 * sc);
}

function createFlowerPlanter(x, y, z, rotY = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY;
  addMesh(g, getGeo("plBox", () => new THREE.BoxGeometry(1.5, 0.4, 0.85)), getMat(0xd99b66, 0.85, 0), 0, 0.2, 0, 0, 0, 0, false, true);
  addMesh(g, getGeo("plBush1", () => new THREE.IcosahedronGeometry(0.35, 1)), getMat(0x52b788, 0.8, 0), -0.36, 0.6, 0, 0, 0, 0, false, false);
  addMesh(g, getGeo("plBush2", () => new THREE.IcosahedronGeometry(0.3, 1)), getMat(0x40916c, 0.8, 0), 0.32, 0.56, 0, 0, 0, 0, false, false);
  addMesh(g, getGeo("plFlw", () => new THREE.SphereGeometry(0.17, 6, 5)), getMat(0xff758f, 0.75, 0), -0.1, 0.76, 0.14, 0, 0, 0, false, false);
  addMesh(g, getGeo("plFlw", () => new THREE.SphereGeometry(0.17, 6, 5)), getMat(0xffd166, 0.75, 0), 0.38, 0.7, 0.12, 0, 0, 0, false, false);
  scene.add(g); addCollider(x, z, rotY ? 0.45 : 0.75, rotY ? 0.75 : 0.45);
}

function createBench(x, y, z, rotY = 0) {
  const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.y = rotY;
  const wd = getMat(0xc87d4b, 0.8, 0), lg = getMat(0x3a404a, 0.6, 0.3);
  addMesh(b, getGeo("bnSeat", () => new THREE.BoxGeometry(2.0, 0.15, 0.7)), wd, 0, 0.54, 0, 0, 0, 0, false, true);
  addMesh(b, getGeo("bnBack", () => new THREE.BoxGeometry(2.0, 0.6, 0.13)), wd, 0, 0.92, -0.27, -0.15, 0, 0, false, false);
  addMesh(b, getGeo("bnLeg", () => new THREE.BoxGeometry(0.15, 0.54, 0.62)), lg, -0.84, 0.27, 0, 0, 0, 0, false, false);
  addMesh(b, getGeo("bnLeg", () => new THREE.BoxGeometry(0.15, 0.54, 0.62)), lg, 0.84, 0.27, 0, 0, 0, 0, false, false);
  scene.add(b); addCollider(x, z, Math.abs(Math.sin(rotY)) > 0.5 ? 0.4 : 1.0, Math.abs(Math.sin(rotY)) > 0.5 ? 1.0 : 0.4);
}

function createLamp(x, y, z, rotY = 0, realLight = false) {
  const l = new THREE.Group(); l.position.set(x, y, z); l.rotation.y = rotY;
  const pole = getMat(0x2b303a, 0.45, 0.45);
  const bulb = new THREE.MeshStandardMaterial({ color: 0xfff3a1, emissive: 0xffb703, emissiveIntensity: 0.2, roughness: 0.25, flatShading: true });
  lampBulbs.push(bulb);
  addMesh(l, getGeo("lmBase", () => new THREE.CylinderGeometry(0.26, 0.36, 0.28, 6)), pole, 0, 0.14, 0, 0, 0, 0, false, false);
  addMesh(l, getGeo("lmPole", () => new THREE.CylinderGeometry(0.09, 0.13, 3.45, 6)), pole, 0, 1.85, 0, 0, 0, 0, false, false);
  addMesh(l, getGeo("lmArm", () => new THREE.BoxGeometry(1.0, 0.12, 0.15)), pole, 0.38, 3.58, 0, 0, 0, 0, false, false);
  addMesh(l, getGeo("lmHead", () => new THREE.CylinderGeometry(0.22, 0.17, 0.26, 6)), bulb, 0.78, 3.42, 0, 0, 0, 0, false, false);
  if (realLight) {
    const pt = new THREE.PointLight(0xffca3a, 0, 22, 1.5);
    pt.position.set(0.78, 3.2, 0); pt.userData = { max: 1.7 };
    l.add(pt); pointLights.push(pt);
  }
  scene.add(l); addCollider(x, z, 0.25, 0.25);
}

function createVendorStall(parent, x, y, z, rotY = 0, cA = 0xe63946, cB = 0xf8f9fa) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY;
  addMesh(g, getGeo("stBody", () => new THREE.BoxGeometry(2.3, 0.9, 1.15)), getMat(0x8d5524, 0.8, 0.05), 0, 0.45, 0, 0, 0, 0, false, true);
  addMesh(g, getGeo("stTop", () => new THREE.BoxGeometry(2.4, 0.11, 1.25)), getMat(0xadb5bd, 0.5, 0.35), 0, 0.95, 0, 0, 0, 0, false, false);
  const mA = getMat(cA, 0.72, 0.05), mB = getMat(cB, 0.72, 0.05);
  const awnGeo = getGeo("stAwn", () => new THREE.BoxGeometry(0.46, 0.13, 1.55));
  for (let i = 0; i < 5; i++) addMesh(g, awnGeo, i % 2 === 0 ? mA : mB, -0.92 + i * 0.46, 2.18, 0.05, 0.15, 0, 0, false, false);
  addMesh(g, getGeo("stPost", () => new THREE.CylinderGeometry(0.05, 0.05, 1.3, 5)), getMat(0x343a40, 0.6, 0.3), -1.05, 1.55, -0.45, 0, 0, 0, false, false);
  addMesh(g, getGeo("stPost", () => new THREE.CylinderGeometry(0.05, 0.05, 1.3, 5)), getMat(0x343a40, 0.6, 0.3), 1.05, 1.55, -0.45, 0, 0, 0, false, false);
  parent.add(g);
  if (parent === scene) addCollider(x, z, Math.abs(Math.sin(rotY)) > 0.5 ? 0.65 : 1.2, Math.abs(Math.sin(rotY)) > 0.5 ? 1.2 : 0.65);
}

function createCabin(x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  addMesh(g, getGeo("cbW", () => new THREE.BoxGeometry(3.4, 2.0, 2.8)), getMat(0xb07d4f, 0.85, 0), 0, 1.0, 0);
  addMesh(g, getGeo("cbR1", () => new THREE.BoxGeometry(3.9, 0.7, 3.3)), getMat(0xd62828, 0.75, 0.05), 0, 2.35, 0);
  addMesh(g, getGeo("cbR2", () => new THREE.BoxGeometry(2.5, 0.55, 2.1)), getMat(0xd62828, 0.75, 0.05), 0, 2.92, 0);
  addMesh(g, getGeo("cbD", () => new THREE.BoxGeometry(0.7, 1.2, 0.16)), getMat(0x7f5539, 0.85, 0), 0, 0.6, 1.44, 0, 0, 0, false, false);
  scene.add(g); addCollider(x, z, 1.8, 1.5);
}

// 固定城鎮配置（每次刷新位置完全一致）
function populateFixedCity() {
  createCabin(-4.8, TOP_Y, 4.8);
  createTaipei101(-22.2, TOP_Y, -22.2);
  createGasStation(0, TOP_Y, -22.0, 0);
  createFerrisWheel(22.2, TOP_Y, -22.2, -Math.PI * 0.25);
  createSkyscraper(0, -22.0, TOP_Y, 0, Math.PI * 0.5);
  createParkingLot(22.0, TOP_Y, 0);
  createSkyscraper(1, -22.2, TOP_Y, 22.2, Math.PI * 0.75);
  createSkyscraper(2, 0, TOP_Y, 22.0, Math.PI);
  createSkyscraper(3, 22.2, TOP_Y, 22.2, -Math.PI * 0.75);

  createUtilityPolesAndWires();
  createSkyDecorations();

  [
    [-32, -32, 1.0, false], [-19.5, -19.5, 0.92, true], [-6.5, -19.5, 0.9, false], [6.5, -19.5, 0.95, true], [19.5, -19.5, 0.9, false], [32, -32, 1.0, true],
    [-19.5, -6.5, 0.9, true], [-6.5, -6.5, 0.88, false], [6.5, -6.5, 0.92, true], [19.5, -6.5, 0.88, false],
    [-19.5, 6.5, 0.92, false], [6.5, 6.5, 0.9, true], [19.5, 6.5, 0.94, false],
    [-32, 32, 1.0, true], [-19.5, 19.5, 0.9, false], [-6.5, 19.5, 0.94, true], [6.5, 19.5, 0.9, false], [19.5, 19.5, 0.92, true], [32, 32, 1.0, false]
  ].forEach(([x, z, sc, org]) => createTree(x, TOP_Y, z, sc, org));

  [
    [-19.5, -13, Math.PI * 0.5], [-6.5, -13, Math.PI * 0.5], [6.5, -13, Math.PI * 0.5], [19.5, -13, Math.PI * 0.5],
    [-19.5, 13, Math.PI * 0.5], [-6.5, 13, Math.PI * 0.5], [6.5, 13, Math.PI * 0.5], [19.5, 13, Math.PI * 0.5],
    [-13, -19.5, 0], [-13, -6.5, 0], [-13, 6.5, 0], [-13, 19.5, 0],
    [13, -19.5, 0], [13, -6.5, 0], [13, 6.5, 0], [13, 19.5, 0],
    [4.8, 4.8, 0], [-4.8, -4.8, 0]
  ].forEach(([x, z, r]) => createFlowerPlanter(x, TOP_Y, z, r));

  [[-19.5, -10.2, Math.PI * 0.5], [19.5, -10.2, -Math.PI * 0.5], [-19.5, 10.2, Math.PI * 0.5], [19.5, 10.2, -Math.PI * 0.5], [4.8, -4.8, -Math.PI * 0.25]]
    .forEach(([x, z, r]) => createBench(x, TOP_Y, z, r));

  createVendorStall(scene, -19.2, TOP_Y, -15.8, Math.PI * 0.5, 0xff595e, 0xfff3b0);
  createVendorStall(scene, 19.2, TOP_Y, 15.8, -Math.PI * 0.5, 0x1982c4, 0xf8f9fa);
  createVendorStall(scene, -15.8, TOP_Y, 19.2, Math.PI, 0xff9f1c, 0xffffff);
  createVendorStall(scene, 15.8, TOP_Y, -19.2, 0, 0x8ac926, 0xfff3b0);

  [
    [-6.4, -19.5, 0, true], [6.4, -19.5, Math.PI, false],
    [-19.5, -6.4, Math.PI * 0.5, false], [19.5, -6.4, -Math.PI * 0.5, false],
    [-19.5, 6.4, Math.PI * 0.5, true], [19.5, 6.4, -Math.PI * 0.5, false],
    [-6.4, 19.5, 0, false], [6.4, 19.5, Math.PI, true]
  ].forEach(([x, z, r, lit]) => createLamp(x, TOP_Y, z, r, lit));

  [[-22.6, -22.6], [3.4, -22.6], [-22.6, 3.4], [3.4, 3.4]].forEach(([x, z]) => createTrafficLight(x, TOP_Y, z, Math.PI * 0.25));
}

function createVehicleMesh(moto, col) {
  const g = new THREE.Group();
  const seat = new THREE.Group();
  if (!moto) {
    addMesh(g, getGeo("cBody", () => new THREE.BoxGeometry(1.6, 0.52, 3.0)), getMat(col, 0.45, 0.25), 0, 0.52, 0);
    addMesh(g, getGeo("cCab", () => new THREE.BoxGeometry(1.34, 0.48, 1.65)), getGlowMat(0xdaf4fc, 0x90e0ef, 0.2, 0.72), 0, 0.98, -0.15, 0, 0, 0, false, false);
    const wGeo = getGeo("cWhl", () => new THREE.CylinderGeometry(0.32, 0.32, 0.24, 8)), wMat = getMat(0x222629, 0.85, 0.1);
    [[-0.82, 0.95], [0.82, 0.95], [-0.82, -0.95], [0.82, -0.95]].forEach(([wx, wz]) => addMesh(g, wGeo, wMat, wx, 0.32, wz, 0, 0, Math.PI * 0.5, false, false));
    const torso = addMesh(seat, getGeo("dTor", () => new THREE.BoxGeometry(0.42, 0.38, 0.26)), getMat(0xef476f, 0.8, 0), 0, 0.86, 0.05, 0, 0, 0, false, false);
    addMesh(seat, getGeo("dHd", () => new THREE.SphereGeometry(0.2, 7, 5)), getMat(0xffcdb2, 0.78, 0), 0, 1.15, 0.05, 0, 0, 0, false, false);
    seat.userData.torso = torso;
  } else {
    const dk = getMat(0x252a34, 0.75, 0.2), wGeo = getGeo("mWhl", () => new THREE.CylinderGeometry(0.26, 0.26, 0.16, 8));
    addMesh(g, wGeo, dk, 0, 0.26, 0.62, 0, 0, Math.PI * 0.5, false, false);
    addMesh(g, wGeo, dk, 0, 0.26, -0.62, 0, 0, Math.PI * 0.5, false, false);
    addMesh(g, getGeo("mBody", () => new THREE.BoxGeometry(0.34, 0.3, 1.18)), getMat(col, 0.5, 0.2), 0, 0.52, 0);
    addMesh(g, getGeo("mBar", () => new THREE.BoxGeometry(0.7, 0.08, 0.08)), dk, 0, 0.88, 0.42, 0, 0, 0, false, false);
    const torso = addMesh(seat, getGeo("mTor", () => new THREE.BoxGeometry(0.42, 0.5, 0.26)), getMat(0xef476f, 0.8, 0), 0, 0.96, -0.08, 0.2, 0, 0, false, false);
    addMesh(seat, getGeo("mHd", () => new THREE.SphereGeometry(0.22, 7, 5)), getMat(0xffcdb2, 0.78, 0), 0, 1.38, -0.02, 0, 0, 0, false, false);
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
  trafficLights.push({ r, y: yB, g: gr }); scene.add(tl); addCollider(x, z, 0.25, 0.25);
}

const drivable = (x, z, mg = 0.85, skipV = null) => {
  if (Math.abs(x) > 33.2 - mg || Math.abs(z) > 33.2 - mg) return false;
  for (const ix of innerCoords) for (const iz of innerCoords) {
    if (Math.abs(x - ix) < 5 + mg && Math.abs(z - iz) < 5 + mg) return false;
  }
  return !hitCollider(x, z, mg) && !hitOtherVehicle(x, z, mg, skipV);
};
const walkable = (x, z, r = 0.36) => Math.abs(x) <= 33.5 && Math.abs(z) <= 33.5 && !hitCollider(x, z, r) && !hitOtherVehicle(x, z, r, null);

function safeExitPos(v) {
  const angles = [v.rotY + Math.PI * 0.5, v.rotY - Math.PI * 0.5, v.rotY + Math.PI, v.rotY];
  for (const a of angles) {
    const ex = v.mesh.position.x + Math.sin(a) * 1.75;
    const ez = v.mesh.position.z + Math.cos(a) * 1.75;
    if (walkable(ex, ez, 0.36)) return new THREE.Vector3(ex, TOP_Y, ez);
  }
  return v.mesh.position.clone().setY(TOP_Y);
}

function buildRoadGraph() {
  const grid = [];
  for (let gx = 0; gx < 3; gx++) {
    grid[gx] = [];
    for (let gz = 0; gz < 3; gz++) {
      const idx = roadNodes.length;
      roadNodes.push({ pos: new THREE.Vector3(gridCoords[gx], TOP_Y, gridCoords[gz] + (gx === 1 && gz === 1 ? 3.8 : 0)), nb: [] });
      grid[gx][gz] = idx;
    }
  }
  for (let gx = 0; gx < 3; gx++) for (let gz = 0; gz < 3; gz++) {
    const c = grid[gx][gz];
    if (gx < 2) { const r = grid[gx + 1][gz]; roadNodes[c].nb.push(r); roadNodes[r].nb.push(c); }
    if (gz < 2) { const d = grid[gx][gz + 1]; roadNodes[c].nb.push(d); roadNodes[d].nb.push(c); }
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

function loopPoint(rad, dir, prog) {
  const side = rad * 2, per = side * 4, d = ((prog % per) + per) % per;
  const seg = Math.floor(d / side), off = d - seg * side;
  let x = 0, z = 0, ry = 0;
  if (dir === 1) {
    if (seg === 0) { x = -rad + off; z = -rad; ry = Math.PI * 0.5; }
    else if (seg === 1) { x = rad; z = -rad + off; ry = 0; }
    else if (seg === 2) { x = rad - off; z = rad; ry = -Math.PI * 0.5; }
    else { x = -rad; z = rad - off; ry = Math.PI; }
  } else {
    if (seg === 0) { x = -rad; z = -rad + off; ry = 0; }
    else if (seg === 1) { x = -rad + off; z = rad; ry = Math.PI * 0.5; }
    else if (seg === 2) { x = rad; z = rad - off; ry = Math.PI; }
    else { x = rad - off; z = -rad; ry = -Math.PI * 0.5; }
  }
  return { x, z, ry };
}

function registerVehicle(spec, parked = false) {
  const { mesh, seat } = createVehicleMesh(spec.moto, spec.c);
  mesh.position.set(spec.x || 0, TOP_Y, spec.z || 0);
  mesh.rotation.y = spec.ry || 0;
  scene.add(mesh);
  const vObj = {
    ...spec, mesh, seat, rotY: spec.ry || 0,
    state: parked ? "parked" : "npc", driver: null,
    drvSpd: 0, curSpd: 0, merging: false
  };
  seat.visible = !parked;
  vehicles.push(vObj);
  interactables.push({
    type: spec.moto ? "moto" : "car",
    label: `${spec.moto ? "騎乘" : "駕駛"}${spec.name}`,
    v: vObj,
    pos: () => vObj.mesh.position.clone(),
    exit: () => safeExitPos(vObj)
  });
  return vObj;
}

function spawnNPCsAndDrivers() {
  const pal = [[0xef476f, 0x26547c], [0x06d6a0, 0x1b4332], [0x118ab2, 0x1d3557], [0xff9f1c, 0x3d348b]];
  // 道路上行駛的汽機車（每一台車內皆有駕駛，無幽靈車）
  [
    { moto: false, c: 0x4ea8de, dir: 1, rad: 27.2, prog: 12, spd: 6.2, name: "藍色汽車" },
    { moto: false, c: 0xf4a261, dir: 1, rad: 27.2, prog: 118, spd: 6.2, name: "橘色汽車" },
    { moto: false, c: 0x90be6d, dir: -1, rad: 24.8, prog: 45, spd: 5.8, name: "綠色汽車" },
    { moto: true, c: 0xff595e, dir: 1, rad: 27.2, prog: 65, spd: 8.2, name: "紅色機車" },
    { moto: true, c: 0xffca3a, dir: -1, rad: 24.8, prog: 95, spd: 8.4, name: "黃色機車" }
  ].forEach((s, i) => {
    const pt = loopPoint(s.rad, s.dir, s.prog);
    const vObj = registerVehicle({ ...s, x: pt.x, z: pt.z, ry: pt.ry }, false);
    const [sc, pc] = pal[i % 4], r = createRig(sc, pc);
    r.rig.visible = false; r.rig.position.set(pt.x, TOP_Y, pt.z); scene.add(r.rig);
    const w = { ...r, prev: 0, tgt: 1, tPos: roadNodes[1].pos.clone(), spd: _rand(2.4, 3.2), ph: _rand(_TWO_PI), fly: false, vel: new THREE.Vector3(), rec: 0, inVehicle: vObj, cooled: new Map(), boardCooldown: 0 };
    walkers.push(w);
    vObj.driver = w;
    vObj.seat.userData.torso.material = getMat(sc, 0.8, 0);
  });

  // 停車場停放的無人汽機車（主角與 50% 機率路人皆可上車開走）
  registerVehicle({ moto: false, c: 0x48cae4, dir: -1, rad: 24.8, prog: 80, spd: 6.0, name: "停車場青色汽車", x: 20.8, z: -1.1, ry: 0 }, true);
  registerVehicle({ moto: false, c: 0xf48c06, dir: 1, rad: 27.2, prog: 88, spd: 6.0, name: "停車場橘黃汽車", x: 23.2, z: -1.1, ry: 0 }, true);
  registerVehicle({ moto: true, c: 0xb5179e, dir: -1, rad: 24.8, prog: 84, spd: 8.0, name: "停車場紫色機車", x: 22.0, z: 1.6, ry: -Math.PI * 0.5 }, true);

  // 步行路人（經過空車時 50% 機率上車開走，50% 無視繼續走路）
  for (let i = 0; i < 6; i++) {
    const [sc, pc] = pal[i % 4], r = createRig(sc, pc), st = i % roadNodes.length;
    r.rig.position.copy(roadNodes[st].pos); scene.add(r.rig);
    const nx = roadNodes[st].nb[0];
    walkers.push({ ...r, prev: st, tgt: nx, tPos: roadNodes[nx].pos.clone(), spd: _rand(2.3, 3.3), ph: _rand(_TWO_PI), fly: false, vel: new THREE.Vector3(), rec: 0, inVehicle: null, cooled: new Map(), boardCooldown: 0 });
  }

  // 腳踏車騎士
  for (let i = 0; i < 3; i++) {
    const [sc, pc] = pal[(i + 1) % 4], rd = createRig(sc, pc); rd.piv.position.set(0, 0.32, -0.05);
    const bg = new THREE.Group(), wGeo = getGeo("bWhl", () => new THREE.CylinderGeometry(0.35, 0.35, 0.14, 7)), dk = getMat(0x212529, 0.85, 0.1);
    const fw = addMesh(bg, wGeo, dk, 0, 0.35, 0.7, 0, 0, Math.PI * 0.5, false, false);
    const rw = addMesh(bg, wGeo, dk, 0, 0.35, -0.7, 0, 0, Math.PI * 0.5, false, false);
    addMesh(bg, getGeo("bFrm", () => new THREE.BoxGeometry(0.14, 0.14, 1.3)), getMat(0xffbe0b, 0.55, 0.25), 0, 0.56, 0, -0.12, 0, 0, false, false);
    bg.add(rd.rig);
    const st = (i * 2) % roadNodes.length, nx = roadNodes[st].nb[0];
    bg.position.copy(roadNodes[st].pos); scene.add(bg);
    cyclists.push({ grp: bg, rd, fw, rw, prev: st, tgt: nx, tPos: roadNodes[nx].pos.clone(), spd: _rand(4.6, 5.8), ph: _rand(_TWO_PI), fly: false, vel: new THREE.Vector3(), rec: 0 });
  }
}

function spawnElf() {
  const elf = createRig(0x2ec4b6, 0x5c3d2e);
  addMesh(elf.piv, getGeo("eHat", () => new THREE.ConeGeometry(0.28, 0.5, 7)), getMat(0x20a4f3, 0.68, 0.08), 0, 1.86, -0.04, -0.15, 0, 0, false, false);
  const wMat = getGlowMat(0xe0fbfc, 0x72efdd, 0.65, 0.85);
  const lW = addMesh(elf.piv, getGeo("eWing", () => new THREE.BoxGeometry(0.45, 0.25, 0.04)), wMat, -0.28, 1.12, -0.22, 0, 0.45, 0.25, false, false);
  const rW = addMesh(elf.piv, getGeo("eWing", () => new THREE.BoxGeometry(0.45, 0.25, 0.04)), wMat, 0.28, 1.12, -0.22, 0, -0.45, -0.25, false, false);
  elf.rig.position.copy(spawnPos); scene.add(elf.rig);
  player = { ...elf, lW, rW, spd: 8.8, ph: 0 };
}

function updateCamera() {
  const dist = viewSize * 1.48;
  const sph = new THREE.Spherical(dist, _constrain(baseSph.phi + THREE.MathUtils.degToRad(pitchDeg), 0.14, Math.PI * 0.47), baseSph.theta + THREE.MathUtils.degToRad(yawDeg));
  camera.position.copy(lookAtPt).add(_v1.setFromSpherical(sph));
  camera.lookAt(lookAtPt);
  const deg360 = ((Math.round(yawDeg) % 360) + 360) % 360;
  document.getElementById("zoomInfo").textContent = Math.round(viewSize);
  document.getElementById("yawInfo").textContent = `左右 ${deg360}°`;
  document.getElementById("pitchInfo").textContent = `上下 ${Math.round(pitchDeg)}°`;
}

function bindEvents() {
  const dom = renderer.domElement;
  dom.addEventListener("pointerdown", (e) => { dom.focus(); dragging = true; px = e.clientX; py = e.clientY; });
  window.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    yawDeg = (yawDeg - (e.clientX - px) * 0.35) % 360;
    pitchDeg = _constrain(pitchDeg - (e.clientY - py) * 0.22, -45, 45);
    px = e.clientX; py = e.clientY; updateCamera();
  });
  window.addEventListener("pointerup", () => dragging = false);
  document.getElementById("resetCam").addEventListener("click", () => { yawDeg = 0; pitchDeg = 0; updateCamera(); dom.focus(); });
  document.querySelectorAll(".pill").forEach(b => b.addEventListener("click", () => {
    timeOffset = parseFloat(b.dataset.p) * DAY_SEC - ((_nowMs() * 0.001) % DAY_SEC);
    if (timeOffset < 0) timeOffset += DAY_SEC;
    dom.focus();
  }));

  const handleKey = (e, down) => {
    const c = e.code;
    if (c === "KeyW" || c === "ArrowUp") { keys.w = down; e.preventDefault(); }
    if (c === "KeyA" || c === "ArrowLeft") { keys.a = down; e.preventDefault(); }
    if (c === "KeyS" || c === "ArrowDown") { keys.s = down; e.preventDefault(); }
    if (c === "KeyD" || c === "ArrowRight") { keys.d = down; e.preventDefault(); }
    if (down && c === "KeyF" && !e.repeat && !activeAct && nearAct && faintTimer <= 0) {
      activeAct = nearAct;
      if (activeAct.type === "swing") {
        activeAct.entry.occ = true;
      } else {
        const v = activeAct.v;
        if (v.state === "npc" && v.driver) {
          const kicked = v.driver;
          kicked.inVehicle = null;
          kicked.boardCooldown = 3.0;
          kicked.rig.visible = true;
          kicked.rig.position.copy(safeExitPos(v));
          const nearest = roadNodes.reduce((b, n, idx) => n.pos.distanceTo(kicked.rig.position) < roadNodes[b].pos.distanceTo(kicked.rig.position) ? idx : b, 0);
          kicked.prev = nearest; kicked.tgt = roadNodes[nearest].nb[0]; kicked.tPos = roadNodes[kicked.tgt].pos.clone();
          toast(`🚗 已搶奪${v.name}，原駕駛被趕下車！`, "rgba(230,57,70,0.92)");
        }
        v.driver = "player"; v.state = "player"; v.drvSpd = 0; v.curSpd = 0; v.merging = false;
        v.seat.visible = !v.moto;
        v.seat.userData.torso.material = getMat(0x2ec4b6, 0.8, 0);
      }
      syncHUD();
    }
    if (down && (c === "ControlLeft" || c === "ControlRight" || e.keyCode === 17) && activeAct) {
      if (activeAct.type === "swing") {
        activeAct.entry.occ = false;
      } else {
        const v = activeAct.v;
        v.driver = null; v.state = "parked"; v.drvSpd = 0; v.curSpd = 0; v.seat.visible = false;
      }
      player.rig.visible = true; player.rig.position.copy(activeAct.exit());
      player.piv.rotation.set(0, 0, 0); player.piv.position.set(0, 0, 0);
      activeAct = null; syncHUD();
    }
  };
  window.addEventListener("keydown", (e) => handleKey(e, true), { passive: false });
  window.addEventListener("keyup", (e) => handleKey(e, false));
  window.addEventListener("blur", () => { keys.w = keys.a = keys.s = keys.d = false; dragging = false; });
  document.querySelectorAll(".dbtn").forEach(b => {
    b.addEventListener("pointerdown", (e) => { e.stopPropagation(); keys[b.dataset.k] = true; });
    b.addEventListener("pointerup", () => keys[b.dataset.k] = false);
  });
}

function mouseWheel(e) { viewSize = _constrain(viewSize + e.delta * 0.035, 24, 120); updateCamera(); return false; }
function windowResized() {
  if (typeof resizeCanvas === "function") resizeCanvas(window.innerWidth, window.innerHeight);
  if (camera && renderer) { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); }
}

function syncHUD() {
  const pr = document.getElementById("prompt"), st = document.getElementById("status");
  if (faintTimer > 0) { st.innerHTML = `狀態：<strong style="color:#d62828">💫 暈倒中（小木屋復活倒數）</strong>`; pr.style.display = "none"; return; }
  if (activeAct) {
    const n = activeAct.type === "swing" ? "盪鞦韆中" : `駕駛${activeAct.v.name}`;
    st.innerHTML = `狀態：<strong style="color:#0f766e">${n}</strong>`;
    pr.style.display = "block"; pr.innerHTML = `${n} ｜ 按 <span class="key">Ctrl</span> 離開`;
  } else {
    st.innerHTML = `狀態：<strong>徒步探索中</strong>`;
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
  const ang = (ph - 0.25) * Math.PI * 2;
  dirLight.position.set(Math.cos(ang) * 76, Math.max(12, Math.sin(ang) * 76 + 16), 40 * Math.cos(ph * Math.PI));
  const cN = new THREE.Color(0x0d1b2a), cD = new THREE.Color(0xcbe8b8), cDk = new THREE.Color(0xe76f51), sky = new THREE.Color();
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
  const c = sec % 9, s = c < 4 ? "g" : c < 5.5 ? "y" : "r";
  trafficLights.forEach(t => {
    t.g.material.emissiveIntensity = s === "g" ? 1.4 : 0.1;
    t.y.material.emissiveIntensity = s === "y" ? 1.4 : 0.1;
    t.r.material.emissiveIntensity = s === "r" ? 1.4 : 0.1;
  });
}

function updateSwings(sec) { swings.forEach(s => s.piv.rotation.x = Math.sin(sec * 2.5 + s.off) * (s.occ ? 0.55 : 0.32)); }

function updateFerrisAndBalloons(dt, sec) {
  if (ferrisWheel) {
    ferrisWheel.rotation.z += dt * 0.35;
    for (let i = 0; i < ferrisCabins.length; i++) ferrisCabins[i].rotation.z = -ferrisWheel.rotation.z;
  }
  for (let i = 0; i < balloons.length; i++) {
    balloons[i].g.rotation.z = Math.sin(sec * 2.1 + balloons[i].ph) * 0.08;
  }
}

function updateFountain(sec) {
  if (waterRing) { const s = 0.85 + Math.sin(sec * 3.2) * 0.18; waterRing.scale.set(s, s, 1); }
  drops.forEach(d => {
    const t = (sec * 2.4 + d.ph) % 1;
    d.m.position.set(Math.cos(d.a) * (0.35 + t * 1.4), 2.5 + Math.sin(t * Math.PI) * 0.9 - t, Math.sin(d.a) * (0.35 + t * 1.4));
  });
}

function stepMove(obj, cur, tgt, spd, dt, checkWalk = false) {
  _v2.subVectors(tgt, cur); _v2.y = 0;
  const d = _v2.length();
  if (d < 0.28) { cur.set(tgt.x, TOP_Y, tgt.z); return true; }
  _v2.normalize();
  const step = Math.min(spd * dt, d);
  const nx = cur.x + _v2.x * step, nz = cur.z + _v2.z * step;
  if (!checkWalk || walkable(nx, nz, 0.34)) { cur.x = nx; cur.z = nz; }
  else if (walkable(nx, cur.z, 0.34)) cur.x = nx;
  else if (walkable(cur.x, nz, 0.34)) cur.z = nz;
  cur.y = TOP_Y;
  let diff = Math.atan2(_v2.x, _v2.z) - obj.rotation.y;
  while (diff > _PI) diff -= _TWO_PI; while (diff < -_PI) diff += _TWO_PI;
  obj.rotation.y += diff * Math.min(1, dt * 10);
  return false;
}

function updateWalkers(dt) {
  const now = _nowMs() * 0.001;
  walkers.forEach(w => {
    if (w.inVehicle) { w.rig.position.copy(w.inVehicle.mesh.position); return; }
    if (w.boardCooldown > 0) w.boardCooldown = Math.max(0, w.boardCooldown - dt);
    if (w.fly) {
      w.vel.y -= 28 * dt; w.rig.position.addScaledVector(w.vel, dt); w.piv.rotation.x += 8 * dt;
      if (w.rig.position.y <= TOP_Y) { w.rig.position.y = TOP_Y; w.fly = false; w.piv.rotation.set(Math.PI * 0.5, 0, 0); }
      return;
    }
    if (w.rec > 0) { if ((w.rec -= dt) <= 0) w.piv.rotation.set(0, 0, 0); return; }

    // 路人經過無人停放車輛：50% 機率上車開走，50% 機率無視繼續走路
    if (w.boardCooldown <= 0) {
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        if (v.state !== "parked" || v.driver) continue;
        const lastChk = w.cooled.get(v) || -99;
        if (now - lastChk < 12) continue;
        if (Math.hypot(w.rig.position.x - v.mesh.position.x, w.rig.position.z - v.mesh.position.z) < 3.4) {
          w.cooled.set(v, now);
          if (Math.random() < 0.5) {
            w.inVehicle = v; w.rig.visible = false;
            v.driver = w; v.state = "npc"; v.merging = true;
            v.seat.visible = true; v.seat.userData.torso.material = getMat(w.shirtCol, 0.8, 0);
            return;
          }
        }
      }
    }

    if (stepMove(w.rig, w.rig.position, w.tPos, w.spd, dt, true)) {
      const nbs = roadNodes[w.tgt].nb.filter(n => n !== w.prev);
      const nx = (nbs.length ? nbs : roadNodes[w.tgt].nb)[Math.floor(_rand(nbs.length || roadNodes[w.tgt].nb.length))];
      w.prev = w.tgt; w.tgt = nx; w.tPos = roadNodes[nx].pos.clone();
    }
    w.ph += dt * w.spd * 3.2;
    const sw = Math.sin(w.ph) * 0.55;
    w.lL.rotation.x = sw; w.rL.rotation.x = -sw; w.lA.rotation.x = -sw * 0.8; w.rA.rotation.x = sw * 0.8;
  });
}

function updateCyclists(dt) {
  cyclists.forEach(c => {
    if (c.fly) {
      c.vel.y -= 28 * dt; c.grp.position.addScaledVector(c.vel, dt); c.grp.rotation.z += 8 * dt;
      if (c.grp.position.y <= TOP_Y) { c.grp.position.y = TOP_Y; c.fly = false; c.grp.rotation.set(0, c.grp.rotation.y, Math.PI * 0.5); }
      return;
    }
    if (c.rec > 0) { if ((c.rec -= dt) <= 0) c.grp.rotation.set(0, c.grp.rotation.y, 0); return; }
    if (stepMove(c.grp, c.grp.position, c.tPos, c.spd, dt, true)) {
      const nbs = roadNodes[c.tgt].nb.filter(n => n !== c.prev);
      const nx = (nbs.length ? nbs : roadNodes[c.tgt].nb)[Math.floor(_rand(nbs.length || roadNodes[c.tgt].nb.length))];
      c.prev = c.tgt; c.tgt = nx; c.tPos = roadNodes[nx].pos.clone();
    }
    c.fw.rotation.x += c.spd * dt * 2.8; c.rw.rotation.x += c.spd * dt * 2.8;
  });
}

function updateVehicles(dt) {
  vehicles.forEach(v => {
    if (v.state === "parked") { v.curSpd = 0; return; }
    if (v.state === "npc") {
      const pt = loopPoint(v.rad, v.dir, v.prog);
      if (v.merging) {
        _v3.set(pt.x, TOP_Y, pt.z);
        const d = _v3.distanceTo(v.mesh.position);
        if (d < 0.8) { v.merging = false; }
        else {
          _v3.sub(v.mesh.position).setY(0).normalize();
          const nx = v.mesh.position.x + _v3.x * v.spd * dt, nz = v.mesh.position.z + _v3.z * v.spd * dt;
          if (!hitOtherVehicle(nx, nz, v.moto ? 0.7 : 1.25, v)) {
            v.mesh.position.x = nx; v.mesh.position.z = nz;
            v.rotY = Math.atan2(_v3.x, _v3.z); v.mesh.rotation.y = v.rotY; v.curSpd = v.spd;
          } else v.curSpd = 0;
        }
      } else {
        const nextPt = loopPoint(v.rad, v.dir, v.prog + v.spd * dt);
        if (!hitOtherVehicle(nextPt.x, nextPt.z, v.moto ? 0.7 : 1.25, v)) {
          v.prog += v.spd * dt;
          v.mesh.position.set(nextPt.x, TOP_Y, nextPt.z);
          v.mesh.rotation.y = nextPt.ry; v.rotY = nextPt.ry; v.curSpd = v.spd;
        } else v.curSpd = 0;
      }
    }
    if (v.curSpd > 1.2) {
      const hr = v.moto ? 1.2 : 1.7;
      walkers.forEach(w => { if (!w.inVehicle && !w.fly && w.rec <= 0 && Math.hypot(w.rig.position.x - v.mesh.position.x, w.rig.position.z - v.mesh.position.z) < hr) { w.fly = true; w.rec = 2.4; w.vel.set(_rand(-8, 8), 12, _rand(-8, 8)); } });
      cyclists.forEach(c => { if (!c.fly && c.rec <= 0 && Math.hypot(c.grp.position.x - v.mesh.position.x, c.grp.position.z - v.mesh.position.z) < hr) { c.fly = true; c.rec = 2.4; c.vel.set(_rand(-8, 8), 12, _rand(-8, 8)); } });
      if (player && v.state === "npc" && !activeAct && faintTimer <= 0 && invulnTimer <= 0 && Math.hypot(player.rig.position.x - v.mesh.position.x, player.rig.position.z - v.mesh.position.z) < hr) {
        faintTimer = 2.4; toast("💥 被車輛撞到了！即將在中央小木屋復活..."); syncHUD();
      }
    }
  });
}

function updatePlayer(dt, sec) {
  if (!player) return;
  if (invulnTimer > 0) { invulnTimer = Math.max(0, invulnTimer - dt); player.rig.visible = Math.floor(invulnTimer * 12) % 2 === 0; }
  if (faintTimer > 0) {
    faintTimer -= dt; player.piv.rotation.z = Math.PI * 0.5;
    if (faintTimer <= 0) {
      faintTimer = 0; invulnTimer = 2.0; player.piv.rotation.set(0, 0, 0); player.rig.position.copy(spawnPos);
      toast("🏡 已在中央小木屋復活！", "rgba(19,115,51,0.94)"); syncHUD();
    }
    return;
  }

  const near = !activeAct ? interactables.find(it => !(it.type === "swing" && it.entry.occ) && Math.hypot(it.pos().x - player.rig.position.x, it.pos().z - player.rig.position.z) < 3.4) || null : null;
  if (near !== nearAct) { nearAct = near; syncHUD(); }

  const flap = Math.sin(sec * 12) * 0.25;
  player.lW.rotation.y = 0.45 + flap; player.rW.rotation.y = -0.45 - flap;

  if (activeAct && activeAct.type === "swing") {
    const wp = activeAct.pos(); player.rig.position.set(wp.x, wp.y - 0.15, wp.z);
    player.piv.rotation.x = activeAct.entry.piv.rotation.x * 0.65;
    return;
  }
  if (activeAct) {
    const v = activeAct.v;
    player.rig.visible = activeAct.type === "moto";
    player.rig.position.set(v.mesh.position.x, TOP_Y + 0.35, v.mesh.position.z);
    player.rig.rotation.y = v.rotY;
    const acc = (keys.w ? 1 : 0) - (keys.s ? 1 : 0), trn = (keys.a ? 1 : 0) - (keys.d ? 1 : 0);
    v.drvSpd = acc !== 0 ? _constrain(v.drvSpd + acc * 22 * dt, -7, 12.5) : v.drvSpd * Math.pow(0.08, dt);
    if (Math.abs(v.drvSpd) > 0.1 || trn !== 0) v.rotY += trn * 2.3 * dt * (v.drvSpd >= -0.05 ? 1 : -1);
    const nx = v.mesh.position.x + Math.sin(v.rotY) * v.drvSpd * dt, nz = v.mesh.position.z + Math.cos(v.rotY) * v.drvSpd * dt;
    const mg = v.moto ? 0.65 : 1.05;
    if (drivable(nx, v.mesh.position.z, mg, v)) v.mesh.position.x = nx;
    if (drivable(v.mesh.position.x, nz, mg, v)) v.mesh.position.z = nz;
    v.curSpd = Math.abs(v.drvSpd); v.mesh.rotation.y = v.rotY;
    return;
  }

  player.rig.visible = true; player.piv.rotation.x = 0;
  const fIn = (keys.w ? 1 : 0) - (keys.s ? 1 : 0), rIn = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
  if (fIn !== 0 || rIn !== 0) {
    const fwd = _v2; camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    const rgt = _v3.crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const dir = _v1.set(0, 0, 0).addScaledVector(fwd, fIn).addScaledVector(rgt, rIn).normalize();
    const nx = player.rig.position.x + dir.x * player.spd * dt, nz = player.rig.position.z + dir.z * player.spd * dt;
    if (walkable(nx, player.rig.position.z)) player.rig.position.x = nx;
    if (walkable(player.rig.position.x, nz)) player.rig.position.z = nz;
    let diff = Math.atan2(dir.x, dir.z) - player.rig.rotation.y;
    while (diff > _PI) diff -= _TWO_PI; while (diff < -_PI) diff += _TWO_PI;
    player.rig.rotation.y += diff * Math.min(1, dt * 14);
    player.ph += dt * 14; const sw = Math.sin(player.ph) * 0.7;
    player.lL.rotation.x = sw; player.rL.rotation.x = -sw;
  }
}