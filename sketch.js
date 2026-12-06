// ============================================================================
// Three.js + p5.js 3D 低多邊形無縫城鎮（單一大平台＋繁茂街景＋0~180°環視）
// ============================================================================
let scene, camera, renderer, dirLight, hemiLight, ready = false;
let viewSize = 58, yawDeg = 0, pitchDeg = 0, dragging = false, px = 0, py = 0;
const baseDir = new THREE.Vector3(0.76, 0.88, 0.76).normalize();
const baseSph = new THREE.Spherical().setFromVector3(baseDir);
const lookAtPt = new THREE.Vector3(0, 2.2, 0);

// 單一完整無缺口 68x68x2.6 水泥大平台（頂面統一 Y = 2.6）
const PLAT_SIZE = 68, PLAT_H = 2.6, TOP_Y = 2.6;
const gridCoords = [-26, 0, 26], innerCoords = [-13, 13];
const DAY_SEC = 480;
let timeOffset = 135, lastMs = 0;

// 幾何體與材質快取池（降低記憶體與渲染負擔）
const geoPool = new Map(), matPool = new Map();
const lampBulbs = [], pointLights = [], nightWindows = [];
const walkers = [], cyclists = [], vehicles = [], trafficLights = [];
const roadNodes = [], swings = [], colliders = [], drops = [], interactables = [];
let waterRing = null, player = null, activeAct = null, nearAct = null;
let faintTimer = 0, invulnTimer = 0;
const spawnPos = new THREE.Vector3(-3.2, TOP_Y, 6.4);
const keys = { w: false, a: false, s: false, d: false };

const getGeo = (k, fn) => (geoPool.has(k) ? geoPool.get(k) : geoPool.set(k, fn()).get(k));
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
const hitCollider = (x, z, mg = 0.4) => colliders.some(b => x >= b.minX - mg && x <= b.maxX + mg && z >= b.minZ - mg && z <= b.maxZ + mg);

function setup() {
  const cnv = createCanvas(windowWidth, windowHeight);
  cnv.elt.style.display = "none";
  initWorld();
}

function initWorld() {
  if (ready || typeof THREE === "undefined") return;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcbe8b8);
  scene.fog = new THREE.Fog(0xcbe8b8, 120, 270);

  camera = new THREE.PerspectiveCamera(42, windowWidth / windowHeight, 0.5, 400);
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setSize(windowWidth, windowHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);

  hemiLight = new THREE.HemisphereLight(0xffffff, 0x98cf7c, 0.9);
  hemiLight.position.set(0, 70, 0);
  scene.add(hemiLight);

  dirLight = new THREE.DirectionalLight(0xfff9eb, 1.38);
  dirLight.position.set(44, 72, 40);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1536, 1536);
  dirLight.shadow.camera.near = 10; dirLight.shadow.camera.far = 190;
  dirLight.shadow.camera.left = -56; dirLight.shadow.camera.right = 56;
  dirLight.shadow.camera.top = 56; dirLight.shadow.camera.bottom = -56;
  dirLight.shadow.bias = -0.0005;
  scene.add(dirLight);

  buildUnifiedPlatformAndRoads();
  buildInnerZones();
  buildCentralFountain();
  populateCityAndLushStreets();
  buildRoadGraph();
  spawnNPCs();
  spawnElf();
  bindEvents();
  updateCamera();
  lastMs = millis();
  ready = true;
}

function draw() {
  if (!ready) return;
  const now = millis();
  const dt = Math.min((now - lastMs) / 1000, 0.05);
  lastMs = now;
  const sec = now * 0.001;

  updateDayNight(sec);
  updateTraffic(sec);
  updateSwings(sec);
  updateFountain(dt, sec);
  updateVehicles(dt);
  updateWalkers(dt);
  updateCyclists(dt);
  updatePlayer(dt, sec);
  renderer.render(scene, camera);
}

// 1. 單一完整無缺口大平台 + 填滿灰色水泥路廊
function buildUnifiedPlatformAndRoads() {
  addMesh(scene, getGeo("gnd", () => new THREE.BoxGeometry(170, 1.2, 170)), getMat(0xb7e89b, 0.9, 0), 0, -0.6, 0, 0, 0, 0, false, true);

  const sideMat = getMat(0x98dc76, 0.85, 0);
  const topCementMat = getMat(0x646b73, 0.86, 0.04);
  const platMesh = new THREE.Mesh(
    getGeo("mainPlat", () => new THREE.BoxGeometry(PLAT_SIZE, PLAT_H, PLAT_SIZE)),
    [sideMat, sideMat, topCementMat, sideMat, sideMat, sideMat]
  );
  platMesh.position.set(0, PLAT_H * 0.5, 0);
  platMesh.castShadow = true; platMesh.receiveShadow = true;
  scene.add(platMesh);

  const blockGeo = getGeo("blkTile", () => new THREE.BoxGeometry(16, 0.02, 16));
  const blockMat = getMat(0x525860, 0.88, 0.04);
  for (const gx of gridCoords) {
    for (const gz of gridCoords) addMesh(scene, blockGeo, blockMat, gx, TOP_Y + 0.01, gz, 0, 0, 0, false, true);
  }

  const whiteMat = getMat(0xf8f9fa, 0.75, 0.02), blackMat = getMat(0x1b1f23, 0.82, 0.05), dashMat = getMat(0xadb5bd, 0.8, 0.02);
  const zStripeZ = getGeo("zStrZ", () => new THREE.BoxGeometry(5.2, 0.025, 1.1));
  const zStripeX = getGeo("zStrX", () => new THREE.BoxGeometry(1.1, 0.025, 5.2));
  const dashZ = getGeo("dZ", () => new THREE.BoxGeometry(0.18, 0.02, 1.6));
  const dashX = getGeo("dX", () => new THREE.BoxGeometry(1.6, 0.02, 0.18));

  for (const mid of [-13, 13]) {
    for (let i = 0; i < 8; i++) {
      const off = -4.375 + i * 1.25;
      addMesh(scene, zStripeZ, i % 2 === 0 ? whiteMat : blackMat, 0, TOP_Y + 0.015, mid + off, 0, 0, 0, false, true);
      addMesh(scene, zStripeX, i % 2 === 0 ? whiteMat : blackMat, mid + off, TOP_Y + 0.015, 0, 0, 0, 0, false, true);
    }
    for (const outer of [-26, 26]) {
      for (const d of [-3, 0, 3]) {
        addMesh(scene, dashZ, dashMat, outer, TOP_Y + 0.015, mid + d, 0, 0, 0, false, true);
        addMesh(scene, dashX, dashMat, mid + d, TOP_Y + 0.015, outer, 0, 0, 0, false, true);
      }
    }
  }
}

// 2. 內四格主題區（遊樂公園、美食街、百貨大樓、拍貼夾娃娃）
function buildInnerZones() {
  const park = new THREE.Group(); park.position.set(-13, TOP_Y, -13);
  addMesh(park, getGeo("pkLawn", () => new THREE.BoxGeometry(9.4, 0.03, 9.4)), getMat(0x7bc96f, 0.85, 0), 0, 0.015, 0, 0, 0, 0, false, true);
  const wood = getMat(0x9c6644, 0.8, 0.05);
  addMesh(park, getGeo("pavBase", () => new THREE.BoxGeometry(2.8, 0.18, 2.8)), getMat(0xe2e8f0, 0.85, 0), -2.3, 0.09, -2.3);
  for (const px of [-3.4, -1.2]) for (const pz of [-3.4, -1.2]) addMesh(park, getGeo("pavCol", () => new THREE.CylinderGeometry(0.1, 0.12, 2.1, 6)), wood, px, 1.2, pz);
  addMesh(park, getGeo("pavRoof", () => new THREE.ConeGeometry(2.3, 1.3, 4)), getMat(0xe76f51, 0.72, 0.08), -2.3, 2.9, -2.3, 0, Math.PI * 0.25, 0);
  addMesh(park, getGeo("slTop", () => new THREE.BoxGeometry(1.2, 0.16, 1.2)), getMat(0x219ebc, 0.65, 0.15), 2.2, 1.45, -2.8);
  addMesh(park, getGeo("slChute", () => new THREE.BoxGeometry(0.95, 0.12, 2.3)), getMat(0xffb703, 0.45, 0.2), 2.2, 0.78, -1.3, 0.56, 0, 0);

  const swGrp = new THREE.Group(); swGrp.position.set(-2.0, 0, 2.2);
  const teal = getMat(0x2a9d8f, 0.65, 0.2), rope = getMat(0x495057, 0.7, 0.3);
  addMesh(swGrp, getGeo("swBar", () => new THREE.CylinderGeometry(0.08, 0.08, 3.0, 6)), teal, 0, 2.3, 0, 0, 0, Math.PI * 0.5);
  for (const sx of [-1.35, 1.35]) {
    addMesh(swGrp, getGeo("swLeg", () => new THREE.CylinderGeometry(0.07, 0.08, 2.4, 6)), teal, sx, 1.15, -0.5, 0.24, 0, 0);
    addMesh(swGrp, getGeo("swLeg", () => new THREE.CylinderGeometry(0.07, 0.08, 2.4, 6)), teal, sx, 1.15, 0.5, -0.24, 0, 0);
  }
  [-0.6, 0.6].forEach((sx, i) => {
    const piv = new THREE.Group(); piv.position.set(sx, 2.3, 0);
    addMesh(piv, getGeo("swRope", () => new THREE.CylinderGeometry(0.02, 0.02, 1.55, 5)), rope, -0.2, -0.78, 0, 0, 0, 0, false, false);
    addMesh(piv, getGeo("swRope", () => new THREE.CylinderGeometry(0.02, 0.02, 1.55, 5)), rope, 0.2, -0.78, 0, 0, 0, 0, false, false);
    addMesh(piv, getGeo("swSeat", () => new THREE.BoxGeometry(0.58, 0.1, 0.34)), getMat(0xf4a261, 0.7, 0.1), 0, -1.55, 0);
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
  addMesh(mkt, getGeo("mkCol", () => new THREE.CylinderGeometry(0.14, 0.16, 2.7, 6)), redP, -1.6, 1.35, 3.6);
  addMesh(mkt, getGeo("mkCol", () => new THREE.CylinderGeometry(0.14, 0.16, 2.7, 6)), redP, 1.6, 1.35, 3.6);
  addMesh(mkt, getGeo("mkTop", () => new THREE.BoxGeometry(3.8, 0.48, 0.32)), redP, 0, 2.75, 3.6);
  addMesh(mkt, getGeo("mkSign", () => new THREE.BoxGeometry(2.3, 0.35, 0.38)), getGlowMat(0xfcbf49, 0xff9f1c, 0.5, 1, true), 0, 2.75, 3.6, 0, 0, 0, false, true);
  createVendorStall(mkt, -2.4, 0, -2.2, 0, 0xe63946, 0xf1faee);
  createVendorStall(mkt, 2.4, 0, -2.2, 0, 0xffb703, 0x219ebc);
  createVendorStall(mkt, -2.4, 0, 1.1, Math.PI * 0.5, 0xf77f00, 0xfcbf49);
  scene.add(mkt);

  const mall = new THREE.Group(); mall.position.set(-13, TOP_Y, 13);
  const stone = getMat(0xe9eef2, 0.7, 0.1), blue = getMat(0x1d63b8, 0.5, 0.25), steel = getMat(0x2b3a4a, 0.45, 0.45);
  const glass = getGlowMat(0x90e0ef, 0x0096c7, 0.45, 0.92, true);
  addMesh(mall, getGeo("mlBase", () => new THREE.BoxGeometry(6.6, 2.3, 6.2)), stone, 0, 1.15, 0);
  addMesh(mall, getGeo("mlWing", () => new THREE.BoxGeometry(1.4, 5.2, 4.2)), blue, -3.0, 2.6, -0.2);
  addMesh(mall, getGeo("mlWing", () => new THREE.BoxGeometry(1.4, 5.2, 4.2)), blue, 3.0, 2.6, -0.2);
  addMesh(mall, getGeo("mlTow", () => new THREE.BoxGeometry(4.8, 7.0, 4.6)), stone, 0, 5.8, -0.2);
  for (const wy of [3.5, 5.2, 6.9, 8.5]) {
    addMesh(mall, getGeo("mlWin", () => new THREE.BoxGeometry(4.92, 0.95, 4.72)), glass, 0, wy, -0.2, 0, 0, 0, false, true);
    addMesh(mall, getGeo("mlRim", () => new THREE.BoxGeometry(5.05, 0.15, 4.85)), steel, 0, wy + 0.55, -0.2);
  }
  addMesh(mall, getGeo("mlSign", () => new THREE.BoxGeometry(2.6, 0.5, 0.4)), getGlowMat(0xfff3b0, 0xffb703, 0.9, 1, true), 0, 9.8, 1.8, 0, 0, 0, false, true);
  scene.add(mall);

  const arc = new THREE.Group(); arc.position.set(13, TOP_Y, 13);
  const aGlass = getGlowMat(0xcaf0f8, 0x90e0ef, 0.4, 0.82, true);
  [0xff70a6, 0x70d6ff].forEach((c, i) => {
    addMesh(arc, getGeo("pbBody", () => new THREE.BoxGeometry(1.4, 2.3, 1.35)), getMat(c, 0.6, 0.12), -2.8 + i * 1.7, 1.15, -2.0);
    addMesh(arc, getGeo("pbScr", () => new THREE.BoxGeometry(0.55, 0.45, 0.1)), getGlowMat(0xffffff, 0xff70a6, 0.85, 1, true), -3.1 + i * 1.7, 1.4, -1.28, 0, 0, 0, false, false);
  });
  [0xffbe0b, 0x8338ec, 0xff595e].forEach((c, i) => {
    const cx = 1.2 + i * 1.35;
    addMesh(arc, getGeo("cwBase", () => new THREE.BoxGeometry(1.1, 0.95, 1.0)), getMat(c, 0.58, 0.15), cx, 0.475, -1.8);
    addMesh(arc, getGeo("cwTop", () => new THREE.BoxGeometry(1.05, 1.05, 0.95)), aGlass, cx, 1.48, -1.8, 0, 0, 0, false, true);
  });
  scene.add(arc);
}

function buildCentralFountain() {
  const f = new THREE.Group(); f.position.set(0, TOP_Y, -1.6);
  const stone = getMat(0xe2e8f0, 0.75, 0.08), water = getGlowMat(0x48cae4, 0x00b4d8, 0.45, 0.88, true);
  addMesh(f, getGeo("fnPool", () => new THREE.CylinderGeometry(2.7, 2.9, 0.5, 8)), stone, 0, 0.25, 0, 0, Math.PI / 8, 0);
  addMesh(f, getGeo("fnWat", () => new THREE.CylinderGeometry(2.4, 2.4, 0.4, 8)), water, 0, 0.24, 0, 0, Math.PI / 8, 0, false, true);
  waterRing = addMesh(f, getGeo("fnRing", () => new THREE.RingGeometry(0.7, 1.4, 16)), water, 0, 0.47, 0, -Math.PI * 0.5, 0, 0, false, false);
  addMesh(f, getGeo("fnCol1", () => new THREE.CylinderGeometry(0.52, 0.68, 1.2, 8)), stone, 0, 0.62, 0);
  addMesh(f, getGeo("fnDish1", () => new THREE.CylinderGeometry(1.3, 0.8, 0.26, 8)), stone, 0, 1.28, 0);
  addMesh(f, getGeo("fnCol2", () => new THREE.CylinderGeometry(0.3, 0.4, 0.9, 8)), stone, 0, 1.8, 0);
  addMesh(f, getGeo("fnDish2", () => new THREE.CylinderGeometry(0.72, 0.42, 0.2, 8)), stone, 0, 2.3, 0);

  const dGeo = getGeo("fnDrop", () => new THREE.OctahedronGeometry(0.12, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    drops.push({ m: addMesh(f, dGeo, water, Math.cos(a) * 0.6, 2.4, Math.sin(a) * 0.6, 0, 0, 0, false, false), a, ph: i });
  }
  const pt = new THREE.PointLight(0x72efdd, 0, 14, 1.6);
  pt.position.set(0, 1.6, 0); pt.userData = { max: 1.4 };
  f.add(pt); pointLights.push(pt);
  scene.add(f); addCollider(0, -1.6, 2.7, 2.7);
}

// 3. 繁茂街景元件（樹、花草花槽、長椅、路燈、街頭小攤販）
function createTree(x, y, z, sc = 1, orange = false) {
  const t = new THREE.Group(); t.position.set(x, y, z); t.scale.setScalar(sc);
  addMesh(t, getGeo("trPad", () => new THREE.BoxGeometry(1.15, 0.1, 1.15)), getMat(0x788087, 0.85, 0.05), 0, 0.05, 0);
  addMesh(t, getGeo("trLog", () => new THREE.CylinderGeometry(0.2, 0.32, 2.4, 7)), getMat(0x7c4d2b, 0.88, 0), 0, 1.25, 0);
  const pal = orange ? [0xff9f1c, 0xffbf69, 0xf47920] : [0x2d936c, 0x4ea854, 0x74c652];
  [[0, 3.1, 0, 0.98, 0], [0.58, 2.75, 0.3, 0.7, 1], [-0.56, 2.8, -0.24, 0.72, 2]].forEach(([dx, dy, dz, r, ci]) => {
    addMesh(t, getGeo(`ico_${r}`, () => new THREE.IcosahedronGeometry(r, 1)), getMat(pal[ci], 0.78, 0), dx, dy, dz, r, ci, 0.2);
  });
  scene.add(t);
}

function createFlowerPlanter(x, y, z, rotY = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY;
  addMesh(g, getGeo("plBox", () => new THREE.BoxGeometry(1.5, 0.4, 0.85)), getMat(0xd99b66, 0.85, 0), 0, 0.2, 0);
  addMesh(g, getGeo("plBush1", () => new THREE.IcosahedronGeometry(0.35, 1)), getMat(0x52b788, 0.8, 0), -0.36, 0.6, 0);
  addMesh(g, getGeo("plBush2", () => new THREE.IcosahedronGeometry(0.3, 1)), getMat(0x40916c, 0.8, 0), 0.32, 0.56, 0);
  addMesh(g, getGeo("plFlw", () => new THREE.SphereGeometry(0.17, 6, 5)), getMat(0xff758f, 0.75, 0), -0.1, 0.76, 0.14);
  addMesh(g, getGeo("plFlw", () => new THREE.SphereGeometry(0.17, 6, 5)), getMat(0xffd166, 0.75, 0), 0.38, 0.7, 0.12);
  scene.add(g);
}

function createBench(x, y, z, rotY = 0) {
  const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.y = rotY;
  const wd = getMat(0xc87d4b, 0.8, 0), lg = getMat(0x3a404a, 0.6, 0.3);
  addMesh(b, getGeo("bnSeat", () => new THREE.BoxGeometry(2.0, 0.15, 0.7)), wd, 0, 0.54, 0);
  addMesh(b, getGeo("bnBack", () => new THREE.BoxGeometry(2.0, 0.6, 0.13)), wd, 0, 0.92, -0.27, -0.15, 0, 0);
  addMesh(b, getGeo("bnLeg", () => new THREE.BoxGeometry(0.15, 0.54, 0.62)), lg, -0.84, 0.27, 0);
  addMesh(b, getGeo("bnLeg", () => new THREE.BoxGeometry(0.15, 0.54, 0.62)), lg, 0.84, 0.27, 0);
  scene.add(b);
}

function createLamp(x, y, z, rotY = 0, realLight = false) {
  const l = new THREE.Group(); l.position.set(x, y, z); l.rotation.y = rotY;
  const pole = getMat(0x2b303a, 0.45, 0.45);
  const bulb = new THREE.MeshStandardMaterial({ color: 0xfff3a1, emissive: 0xffb703, emissiveIntensity: 0.2, roughness: 0.25, flatShading: true });
  lampBulbs.push(bulb);
  addMesh(l, getGeo("lmBase", () => new THREE.CylinderGeometry(0.26, 0.36, 0.28, 6)), pole, 0, 0.14, 0);
  addMesh(l, getGeo("lmPole", () => new THREE.CylinderGeometry(0.09, 0.13, 3.45, 6)), pole, 0, 1.85, 0);
  addMesh(l, getGeo("lmArm", () => new THREE.BoxGeometry(1.0, 0.12, 0.15)), pole, 0.38, 3.58, 0);
  addMesh(l, getGeo("lmHead", () => new THREE.CylinderGeometry(0.22, 0.17, 0.26, 6)), bulb, 0.78, 3.42, 0, 0, 0, 0, false, false);
  if (realLight) {
    const pt = new THREE.PointLight(0xffca3a, 0, 19, 1.5);
    pt.position.set(0.78, 3.2, 0); pt.userData = { max: 1.6 };
    l.add(pt); pointLights.push(pt);
  }
  scene.add(l);
}

function createVendorStall(parent, x, y, z, rotY = 0, cA = 0xe63946, cB = 0xf8f9fa) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY;
  addMesh(g, getGeo("stBody", () => new THREE.BoxGeometry(2.3, 0.9, 1.15)), getMat(0x8d5524, 0.8, 0.05), 0, 0.45, 0);
  addMesh(g, getGeo("stTop", () => new THREE.BoxGeometry(2.4, 0.11, 1.25)), getMat(0xadb5bd, 0.5, 0.35), 0, 0.95, 0);
  const mA = getMat(cA, 0.72, 0.05), mB = getMat(cB, 0.72, 0.05);
  const awnGeo = getGeo("stAwn", () => new THREE.BoxGeometry(0.46, 0.13, 1.55));
  for (let i = 0; i < 5; i++) addMesh(g, awnGeo, i % 2 === 0 ? mA : mB, -0.92 + i * 0.46, 2.18, 0.05, 0.15, 0, 0);
  addMesh(g, getGeo("stPost", () => new THREE.CylinderGeometry(0.05, 0.05, 1.3, 5)), getMat(0x343a40, 0.6, 0.3), -1.05, 1.55, -0.45);
  addMesh(g, getGeo("stPost", () => new THREE.CylinderGeometry(0.05, 0.05, 1.3, 5)), getMat(0x343a40, 0.6, 0.3), 1.05, 1.55, -0.45);
  parent.add(g);
  if (parent === scene) addCollider(x, z, 1.25, 0.75);
}

function createBuilding(type, x, y, z, rotY = 0, c1 = 0xf4f1de, c2 = 0x3d405b) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY;
  const win = getGlowMat(0x90e0ef, 0xffe66d, 0.45, 1, true);
  if (type === "cabin") {
    addMesh(g, getGeo("cbW", () => new THREE.BoxGeometry(3.5, 2.0, 2.9)), getMat(0xb07d4f, 0.85, 0), 0, 1.0, 0);
    addMesh(g, getGeo("cbR1", () => new THREE.BoxGeometry(4.0, 0.7, 3.4)), getMat(0xd62828, 0.75, 0.05), 0, 2.35, 0);
    addMesh(g, getGeo("cbR2", () => new THREE.BoxGeometry(2.6, 0.55, 2.2)), getMat(0xd62828, 0.75, 0.05), 0, 2.92, 0);
    addMesh(g, getGeo("cbD", () => new THREE.BoxGeometry(0.7, 1.2, 0.16)), getMat(0x7f5539, 0.85, 0), 0, 0.6, 1.48);
    addCollider(x, z, 1.85, 1.6);
  } else if (type === "tower") {
    addMesh(g, getGeo("twB", () => new THREE.BoxGeometry(4.3, 7.2, 3.7)), getMat(c1, 0.8, 0.05), 0, 3.6, 0);
    addMesh(g, getGeo("twT", () => new THREE.BoxGeometry(4.65, 0.35, 4.05)), getMat(c2, 0.72, 0.15), 0, 7.35, 0);
    for (let f = 1; f < 7; f++) for (const wx of [-1.3, 0, 1.3]) addMesh(g, getGeo("twWin", () => new THREE.BoxGeometry(0.72, 0.5, 3.82)), win, wx, f * 1.02 + 0.5, 0, 0, 0, 0, false, true);
    addCollider(x, z, 2.25, 2.1);
  } else if (type === "store") {
    addMesh(g, getGeo("stW", () => new THREE.BoxGeometry(4.3, 2.4, 3.1)), getMat(0xf8f9fa, 0.78, 0.05), 0, 1.2, 0);
    addMesh(g, getGeo("stS1", () => new THREE.BoxGeometry(4.55, 0.25, 3.35)), getMat(0xf77f00, 0.65, 0.1), 0, 2.52, 0);
    addMesh(g, getGeo("stS2", () => new THREE.BoxGeometry(4.55, 0.2, 3.35)), getMat(0x2a9d8f, 0.65, 0.1), 0, 2.74, 0);
    addMesh(g, getGeo("stG", () => new THREE.BoxGeometry(3.2, 1.5, 0.14)), getGlowMat(0xdaf4fc, 0xfff3b0, 0.6, 0.9, true), 0, 0.9, 1.58, 0, 0, 0, false, true);
    addCollider(x, z, 2.3, 1.75);
  } else if (type === "school") {
    addMesh(g, getGeo("scW", () => new THREE.BoxGeometry(5.0, 3.0, 3.1)), getMat(0xfefae0, 0.82, 0), 0, 1.5, 0);
    addMesh(g, getGeo("scR", () => new THREE.BoxGeometry(5.3, 0.4, 3.4)), getMat(0x457b9d, 0.75, 0.08), 0, 3.15, 0);
    addMesh(g, getGeo("scC", () => new THREE.ConeGeometry(1.15, 1.3, 4)), getMat(0x457b9d, 0.75, 0.08), 0, 4.0, 0.2, 0, Math.PI * 0.25, 0);
    addCollider(x, z, 2.4, 2.1);
  } else if (type === "parking") {
    addMesh(g, getGeo("pkLot", () => new THREE.BoxGeometry(5.4, 0.04, 4.2)), getMat(0x343a40, 0.88, 0.05), 0, 0.02, 0, 0, 0, 0, false, true);
    [-1.5, 1.5].forEach((sx, i) => {
      const c = createCarMesh(i === 0 ? 0x48cae4 : 0xf48c06);
      c.scale.setScalar(0.84); c.position.set(sx, 0.04, -0.3); g.add(c);
    });
    addCollider(x, z, 2.65, 2.05);
  }
  scene.add(g);
}

function populateCityAndLushStreets() {
  createBuilding("school", -29.8, TOP_Y, -22.2, Math.PI * 0.25);
  createBuilding("store", 0, TOP_Y, -21.8, Math.PI);
  createBuilding("tower", 21.6, TOP_Y, -21.6, Math.PI * 0.25, 0xf4f1de, 0x3d405b);
  createBuilding("store", -22.0, TOP_Y, 0, -Math.PI * 0.5);
  createBuilding("cabin", -4.8, TOP_Y, 4.8, Math.PI * 0.25);
  createBuilding("parking", 22.4, TOP_Y, 0, Math.PI * 0.5);
  createBuilding("tower", -21.6, TOP_Y, 21.6, Math.PI * 0.25, 0xe8eef2, 0x2b5876);
  createBuilding("store", 0, TOP_Y, 21.8, 0);
  createBuilding("tower", 21.6, TOP_Y, 21.6, Math.PI * 0.25, 0xf7ede2, 0x6d597a);

  // 填滿灰色水泥路廊上方：樹木、花草花槽、長椅、路燈與街頭小攤販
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

  [
    [-19.5, -10.2, Math.PI * 0.5], [19.5, -10.2, -Math.PI * 0.5],
    [-19.5, 10.2, Math.PI * 0.5], [19.5, 10.2, -Math.PI * 0.5],
    [-10.2, -19.5, 0], [10.2, 19.5, Math.PI], [4.8, -4.8, -Math.PI * 0.25]
  ].forEach(([x, z, r]) => createBench(x, TOP_Y, z, r));

  createVendorStall(scene, -19.2, TOP_Y, -15.8, Math.PI * 0.5, 0xff595e, 0xfff3b0);
  createVendorStall(scene, 19.2, TOP_Y, 15.8, -Math.PI * 0.5, 0x1982c4, 0xf8f9fa);
  createVendorStall(scene, -15.8, TOP_Y, 19.2, Math.PI, 0xff9f1c, 0xffffff);
  createVendorStall(scene, 15.8, TOP_Y, -19.2, 0, 0x8ac926, 0xfff3b0);

  [
    [-6.4, -19.5, 0, true], [6.4, -19.5, Math.PI, false],
    [-19.5, -6.4, Math.PI * 0.5, false], [19.5, -6.4, -Math.PI * 0.5, true],
    [-19.5, 6.4, Math.PI * 0.5, true], [19.5, 6.4, -Math.PI * 0.5, false],
    [-6.4, 19.5, 0, false], [6.4, 19.5, Math.PI, true],
    [3.4, 6.4, Math.PI, true], [-3.4, -6.4, 0, true]
  ].forEach(([x, z, r, lit]) => createLamp(x, TOP_Y, z, r, lit));

  [[-22.6, -22.6], [3.4, -22.6], [-22.6, 3.4], [3.4, 3.4]].forEach(([x, z]) => createTrafficLight(x, TOP_Y, z, Math.PI * 0.25));

  [
    { moto: false, c: 0x4ea8de, dir: 1, rad: 27.2, prog: 12, spd: 6.4, name: "藍色汽車" },
    { moto: false, c: 0xf4a261, dir: 1, rad: 27.2, prog: 118, spd: 6.4, name: "橘色汽車" },
    { moto: false, c: 0x90be6d, dir: -1, rad: 24.8, prog: 45, spd: 5.8, name: "綠色汽車" },
    { moto: true, c: 0xff595e, dir: 1, rad: 27.2, prog: 65, spd: 8.4, name: "紅色機車" },
    { moto: true, c: 0xffca3a, dir: -1, rad: 24.8, prog: 95, spd: 8.6, name: "黃色機車" }
  ].forEach((s) => {
    const mesh = s.moto ? createMotorcycleMesh(s.c) : createCarMesh(s.c);
    mesh.position.y = TOP_Y; scene.add(mesh);
    const vObj = { ...s, mesh, rotY: 0, driven: false, drvSpd: 0, curSpd: s.spd };
    vehicles.push(vObj);
    interactables.push({
      type: s.moto ? "moto" : "car", label: `${s.moto ? "上機車" : "上汽車"}（${s.name}）`, v: vObj,
      pos: () => vObj.mesh.position.clone(),
      exit: () => {
        const ex = vObj.mesh.position.x + Math.cos(vObj.rotY) * 1.65;
        const ez = vObj.mesh.position.z - Math.sin(vObj.rotY) * 1.65;
        return walkable(ex, ez) ? new THREE.Vector3(ex, TOP_Y, ez) : vObj.mesh.position.clone().setY(TOP_Y);
      }
    });
  });
}

function createCarMesh(col) {
  const g = new THREE.Group();
  addMesh(g, getGeo("cBody", () => new THREE.BoxGeometry(1.6, 0.52, 3.0)), getMat(col, 0.45, 0.25), 0, 0.52, 0);
  addMesh(g, getGeo("cCab", () => new THREE.BoxGeometry(1.34, 0.48, 1.65)), getMat(0xdaf4fc, 0.25, 0.3), 0, 0.98, -0.15);
  const wGeo = getGeo("cWhl", () => new THREE.CylinderGeometry(0.32, 0.32, 0.24, 8)), wMat = getMat(0x222629, 0.85, 0.1);
  [[-0.82, 0.95], [0.82, 0.95], [-0.82, -0.95], [0.82, -0.95]].forEach(([wx, wz]) => addMesh(g, wGeo, wMat, wx, 0.32, wz, 0, 0, Math.PI * 0.5));
  return g;
}

function createMotorcycleMesh(col) {
  const g = new THREE.Group();
  const dk = getMat(0x252a34, 0.75, 0.2), wGeo = getGeo("mWhl", () => new THREE.CylinderGeometry(0.26, 0.26, 0.16, 8));
  addMesh(g, wGeo, dk, 0, 0.26, 0.62, 0, 0, Math.PI * 0.5);
  addMesh(g, wGeo, dk, 0, 0.26, -0.62, 0, 0, Math.PI * 0.5);
  addMesh(g, getGeo("mBody", () => new THREE.BoxGeometry(0.34, 0.3, 1.18)), getMat(col, 0.5, 0.2), 0, 0.52, 0);
  addMesh(g, getGeo("mBar", () => new THREE.BoxGeometry(0.7, 0.08, 0.08)), dk, 0, 0.88, 0.42);
  return g;
}

function createTrafficLight(x, y, z, rotY) {
  const tl = new THREE.Group(); tl.position.set(x, y, z); tl.rotation.y = rotY;
  const hm = getMat(0x2b303a, 0.65, 0.25);
  addMesh(tl, getGeo("tlP", () => new THREE.CylinderGeometry(0.11, 0.14, 3.2, 6)), hm, 0, 1.6, 0);
  addMesh(tl, getGeo("tlB", () => new THREE.BoxGeometry(0.44, 1.2, 0.4)), hm, 0, 2.95, 0);
  const bGeo = getGeo("tlL", () => new THREE.SphereGeometry(0.12, 7, 5));
  const r = addMesh(tl, bGeo, new THREE.MeshStandardMaterial({ color: 0xff4d4d, emissive: 0xd90429, emissiveIntensity: 0.6 }), 0, 3.28, 0.21, 0, 0, 0, false, false);
  const yB = addMesh(tl, bGeo, new THREE.MeshStandardMaterial({ color: 0xffbe0b, emissive: 0xff9f1c, emissiveIntensity: 0.6 }), 0, 2.95, 0.21, 0, 0, 0, false, false);
  const gr = addMesh(tl, bGeo, new THREE.MeshStandardMaterial({ color: 0x38b000, emissive: 0x2ec4b6, emissiveIntensity: 0.6 }), 0, 2.62, 0.21, 0, 0, 0, false, false);
  trafficLights.push({ r, y: yB, g: gr });
  scene.add(tl);
}

const drivable = (x, z, mg = 0.85) => {
  if (Math.abs(x) > 33.2 - mg || Math.abs(z) > 33.2 - mg) return false;
  for (const ix of innerCoords) for (const iz of innerCoords) {
    if (Math.abs(x - ix) < 5 + mg && Math.abs(z - iz) < 5 + mg) return false;
  }
  return !hitCollider(x, z, mg);
};
const walkable = (x, z) => Math.abs(x) <= 33.5 && Math.abs(z) <= 33.5 && !hitCollider(x, z, 0.35);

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
  addMesh(piv, getGeo("rHd", () => new THREE.SphereGeometry(0.24, 7, 5)), getMat(0xffcdb2, 0.78, 0), 0, 1.46, 0);
  const lGeo = getGeo("rLeg", () => new THREE.CylinderGeometry(0.09, 0.08, 0.62, 6)), pMat = getMat(pc, 0.82, 0);
  const aGeo = getGeo("rArm", () => new THREE.CylinderGeometry(0.065, 0.06, 0.54, 6)), sMat = getMat(0xffcdb2, 0.78, 0);
  return {
    rig, piv,
    lL: addMesh(piv, lGeo, pMat, -0.12, 0.31, 0), rL: addMesh(piv, lGeo, pMat, 0.12, 0.31, 0),
    lA: addMesh(piv, aGeo, sMat, -0.32, 0.92, 0), rA: addMesh(piv, aGeo, sMat, 0.32, 0.92, 0)
  };
}

function spawnNPCs() {
  const pal = [[0xef476f, 0x26547c], [0x06d6a0, 0x1b4332], [0x118ab2, 0x1d3557], [0xff9f1c, 0x3d348b]];
  for (let i = 0; i < 8; i++) {
    const [s, p] = pal[i % 4], r = createRig(s, p), st = i % roadNodes.length;
    r.rig.position.copy(roadNodes[st].pos); scene.add(r.rig);
    const nx = roadNodes[st].nb[0];
    walkers.push({ ...r, prev: st, tgt: nx, tPos: roadNodes[nx].pos.clone(), spd: random(2.3, 3.3), ph: random(TWO_PI), fly: false, vel: new THREE.Vector3(), rec: 0 });
  }
  for (let i = 0; i < 4; i++) {
    const [s, p] = pal[(i + 1) % 4], rd = createRig(s, p); rd.piv.position.set(0, 0.32, -0.05);
    const bg = new THREE.Group(), wGeo = getGeo("bWhl", () => new THREE.CylinderGeometry(0.35, 0.35, 0.14, 7)), dk = getMat(0x212529, 0.85, 0.1);
    const fw = addMesh(bg, wGeo, dk, 0, 0.35, 0.7, 0, 0, Math.PI * 0.5);
    const rw = addMesh(bg, wGeo, dk, 0, 0.35, -0.7, 0, 0, Math.PI * 0.5);
    addMesh(bg, getGeo("bFrm", () => new THREE.BoxGeometry(0.14, 0.14, 1.3)), getMat(0xffbe0b, 0.55, 0.25), 0, 0.56, 0, -0.12, 0, 0);
    bg.add(rd.rig);
    const st = (i * 2) % roadNodes.length, nx = roadNodes[st].nb[0];
    bg.position.copy(roadNodes[st].pos); scene.add(bg);
    cyclists.push({ grp: bg, rd, fw, rw, prev: st, tgt: nx, tPos: roadNodes[nx].pos.clone(), spd: random(4.6, 5.8), ph: random(TWO_PI), fly: false, vel: new THREE.Vector3(), rec: 0 });
  }
}

function spawnElf() {
  const elf = createRig(0x2ec4b6, 0x5c3d2e);
  addMesh(elf.piv, getGeo("eHat", () => new THREE.ConeGeometry(0.28, 0.5, 7)), getMat(0x20a4f3, 0.68, 0.08), 0, 1.86, -0.04, -0.15, 0, 0);
  const wMat = getGlowMat(0xe0fbfc, 0x72efdd, 0.65, 0.85);
  const lW = addMesh(elf.piv, getGeo("eWing", () => new THREE.BoxGeometry(0.45, 0.25, 0.04)), wMat, -0.28, 1.12, -0.22, 0, 0.45, 0.25, false, false);
  const rW = addMesh(elf.piv, getGeo("eWing", () => new THREE.BoxGeometry(0.45, 0.25, 0.04)), wMat, 0.28, 1.12, -0.22, 0, -0.45, -0.25, false, false);
  elf.rig.position.copy(spawnPos); scene.add(elf.rig);
  player = { ...elf, lW, rW, spd: 8.8, ph: 0 };
}

// 4. 空中攝影機左右 0~180° 移動（yawDeg: -90° ~ +90°），上下角度維持不變
function updateCamera() {
  const dist = viewSize * 1.48;
  const sph = new THREE.Spherical(
    dist,
    constrain(baseSph.phi + THREE.MathUtils.degToRad(pitchDeg), 0.14, Math.PI * 0.47),
    baseSph.theta + THREE.MathUtils.degToRad(yawDeg)
  );
  camera.position.copy(lookAtPt).add(new THREE.Vector3().setFromSpherical(sph));
  camera.lookAt(lookAtPt);
}

function bindEvents() {
  const dom = renderer.domElement;
  dom.addEventListener("pointerdown", (e) => { dragging = true; px = e.clientX; py = e.clientY; });
  window.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    yawDeg = constrain(yawDeg - (e.clientX - px) * 0.25, -90, 90);
    pitchDeg = constrain(pitchDeg - (e.clientY - py) * 0.22, -45, 45);
    px = e.clientX; py = e.clientY;
    updateCamera();
  });
  window.addEventListener("pointerup", () => dragging = false);
  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k === "w" || e.key === "ArrowUp") keys.w = true;
    if (k === "a" || e.key === "ArrowLeft") keys.a = true;
    if (k === "s" || e.key === "ArrowDown") keys.s = true;
    if (k === "d" || e.key === "ArrowRight") keys.d = true;
    if (k === "f" && !e.repeat && !activeAct && nearAct && faintTimer <= 0) {
      activeAct = nearAct;
      if (activeAct.type === "swing") activeAct.entry.occ = true;
      else { activeAct.v.driven = true; activeAct.v.drvSpd = 0; }
    }
    if ((e.key === "Control" || e.keyCode === 17) && activeAct) {
      if (activeAct.type === "swing") activeAct.entry.occ = false;
      else { activeAct.v.driven = false; activeAct.v.drvSpd = 0; }
      player.rig.visible = true; player.rig.position.copy(activeAct.exit());
      player.piv.rotation.set(0, 0, 0); player.piv.position.set(0, 0, 0);
      activeAct = null;
    }
  });
  window.addEventListener("keyup", (e) => {
    const k = e.key.toLowerCase();
    if (k === "w" || e.key === "ArrowUp") keys.w = false;
    if (k === "a" || e.key === "ArrowLeft") keys.a = false;
    if (k === "s" || e.key === "ArrowDown") keys.s = false;
    if (k === "d" || e.key === "ArrowRight") keys.d = false;
  });
}

function mouseWheel(e) { viewSize = constrain(viewSize + e.delta * 0.035, 24, 115); updateCamera(); return false; }
function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  if (camera && renderer) { camera.aspect = windowWidth / windowHeight; camera.updateProjectionMatrix(); renderer.setSize(windowWidth, windowHeight); }
}

function updateDayNight(sec) {
  const ph = ((sec + timeOffset) % DAY_SEC) / DAY_SEC;
  const ang = (ph - 0.25) * Math.PI * 2;
  dirLight.position.set(Math.cos(ang) * 76, Math.max(12, Math.sin(ang) * 76 + 16), 40 * Math.cos(ph * Math.PI));

  const cNight = new THREE.Color(0x0d1b2a), cDay = new THREE.Color(0xcbe8b8), cDusk = new THREE.Color(0xe76f51);
  const sky = new THREE.Color();
  let night = 0;
  if (ph >= 0.22 && ph < 0.30) { const t = (ph - 0.22) / 0.08; sky.lerpColors(cNight, cDay, t); night = 1 - t; }
  else if (ph >= 0.30 && ph < 0.70) { sky.copy(cDay); night = 0; }
  else if (ph >= 0.70 && ph < 0.80) { const t = (ph - 0.70) / 0.10; sky.lerpColors(t < 0.5 ? cDay : cDusk, t < 0.5 ? cDusk : cNight, (t % 0.5) * 2); night = t; }
  else { sky.copy(cNight); night = 1; }

  scene.background.copy(sky); scene.fog.color.copy(sky);
  dirLight.intensity = 0.2 + (1 - night) * 1.22;
  hemiLight.intensity = 0.3 + (1 - night) * 0.62;
  lampBulbs.forEach(m => m.emissiveIntensity = 0.15 + night * 2.0);
  pointLights.forEach(l => l.intensity = night * l.userData.max);
  nightWindows.forEach(w => w.mat.emissiveIntensity = w.day + night * (w.night - w.day));
}

function updateTraffic(sec) {
  const c = sec % 9, s = c < 4 ? "g" : c < 5.5 ? "y" : "r";
  trafficLights.forEach(t => {
    t.g.material.emissiveIntensity = s === "g" ? 1.4 : 0.1;
    t.y.material.emissiveIntensity = s === "y" ? 1.4 : 0.1;
    t.r.material.emissiveIntensity = s === "r" ? 1.4 : 0.1;
  });
}

function updateSwings(sec) { swings.forEach(s => s.piv.rotation.x = sin(sec * 2.5 + s.off) * (s.occ ? 0.55 : 0.32)); }

function updateFountain(dt, sec) {
  if (waterRing) { const s = 0.85 + Math.sin(sec * 3.2) * 0.18; waterRing.scale.set(s, s, 1); }
  drops.forEach(d => {
    const t = (sec * 2.4 + d.ph) % 1;
    d.m.position.set(Math.cos(d.a) * (0.35 + t * 1.4), 2.5 + Math.sin(t * Math.PI) * 0.9 - t, Math.sin(d.a) * (0.35 + t * 1.4));
  });
}

function stepMove(obj, cur, tgt, spd, dt) {
  const v = new THREE.Vector3().subVectors(tgt, cur); v.y = 0;
  const d = v.length();
  if (d < 0.28) { cur.set(tgt.x, TOP_Y, tgt.z); return true; }
  v.normalize(); cur.addScaledVector(v, Math.min(spd * dt, d)); cur.y = TOP_Y;
  let diff = atan2(v.x, v.z) - obj.rotation.y;
  while (diff > PI) diff -= TWO_PI; while (diff < -PI) diff += TWO_PI;
  obj.rotation.y += diff * Math.min(1, dt * 10);
  return false;
}

function updateWalkers(dt) {
  walkers.forEach(w => {
    if (w.fly) {
      w.vel.y -= 28 * dt; w.rig.position.addScaledVector(w.vel, dt); w.piv.rotation.x += 8 * dt;
      if (w.rig.position.y <= TOP_Y) { w.rig.position.y = TOP_Y; w.fly = false; w.piv.rotation.set(Math.PI * 0.5, 0, 0); }
      return;
    }
    if (w.rec > 0) { if ((w.rec -= dt) <= 0) w.piv.rotation.set(0, 0, 0); return; }
    if (stepMove(w.rig, w.rig.position, w.tPos, w.spd, dt)) {
      const nbs = roadNodes[w.tgt].nb.filter(n => n !== w.prev);
      const nx = (nbs.length ? nbs : roadNodes[w.tgt].nb)[floor(random(nbs.length || roadNodes[w.tgt].nb.length))];
      w.prev = w.tgt; w.tgt = nx; w.tPos = roadNodes[nx].pos.clone();
    }
    w.ph += dt * w.spd * 3.2;
    const sw = sin(w.ph) * 0.55;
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
    if (stepMove(c.grp, c.grp.position, c.tPos, c.spd, dt)) {
      const nbs = roadNodes[c.tgt].nb.filter(n => n !== c.prev);
      const nx = (nbs.length ? nbs : roadNodes[c.tgt].nb)[floor(random(nbs.length || roadNodes[c.tgt].nb.length))];
      c.prev = c.tgt; c.tgt = nx; c.tPos = roadNodes[nx].pos.clone();
    }
    c.fw.rotation.x += c.spd * dt * 2.8; c.rw.rotation.x += c.spd * dt * 2.8;
  });
}

function updateVehicles(dt) {
  vehicles.forEach(v => {
    if (!v.driven) {
      v.prog += v.spd * dt;
      const side = v.rad * 2, per = side * 4, d = ((v.prog % per) + per) % per;
      const seg = Math.floor(d / side), off = d - seg * side, r = v.rad;
      let x = 0, z = 0, ry = 0;
      if (v.dir === 1) {
        if (seg === 0) { x = -r + off; z = -r; ry = Math.PI * 0.5; }
        else if (seg === 1) { x = r; z = -r + off; ry = 0; }
        else if (seg === 2) { x = r - off; z = r; ry = -Math.PI * 0.5; }
        else { x = -r; z = r - off; ry = Math.PI; }
      } else {
        if (seg === 0) { x = -r; z = -r + off; ry = 0; }
        else if (seg === 1) { x = -r + off; z = r; ry = Math.PI * 0.5; }
        else if (seg === 2) { x = r; z = r - off; ry = Math.PI; }
        else { x = r - off; z = -r; ry = -Math.PI * 0.5; }
      }
      v.mesh.position.set(x, TOP_Y, z); v.mesh.rotation.y = ry; v.rotY = ry; v.curSpd = v.spd;
    }
    if (v.curSpd > 1.2) {
      const hr = v.moto ? 1.2 : 1.7;
      walkers.forEach(w => { if (!w.fly && w.rec <= 0 && Math.hypot(w.rig.position.x - v.mesh.position.x, w.rig.position.z - v.mesh.position.z) < hr) { w.fly = true; w.rec = 2.4; w.vel.set(random(-8, 8), 12, random(-8, 8)); } });
      cyclists.forEach(c => { if (!c.fly && c.rec <= 0 && Math.hypot(c.grp.position.x - v.mesh.position.x, c.grp.position.z - v.mesh.position.z) < hr) { c.fly = true; c.rec = 2.4; c.vel.set(random(-8, 8), 12, random(-8, 8)); } });
      if (player && !v.driven && !activeAct && faintTimer <= 0 && invulnTimer <= 0 && Math.hypot(player.rig.position.x - v.mesh.position.x, player.rig.position.z - v.mesh.position.z) < hr) {
        faintTimer = 2.4;
      }
    }
  });
}

function updatePlayer(dt, sec) {
  if (!player) return;
  if (invulnTimer > 0) { invulnTimer = Math.max(0, invulnTimer - dt); player.rig.visible = Math.floor(invulnTimer * 12) % 2 === 0; }
  if (faintTimer > 0) {
    faintTimer -= dt; player.piv.rotation.z = Math.PI * 0.5;
    if (faintTimer <= 0) { faintTimer = 0; invulnTimer = 2.0; player.piv.rotation.set(0, 0, 0); player.rig.position.copy(spawnPos); }
    return;
  }

  nearAct = !activeAct ? interactables.find(it => !(it.type === "swing" && it.entry.occ) && Math.hypot(it.pos().x - player.rig.position.x, it.pos().z - player.rig.position.z) < 3.2) || null : null;

  const flap = sin(sec * 12) * 0.25;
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
    v.drvSpd = acc !== 0 ? constrain(v.drvSpd + acc * 22 * dt, -7, 12.5) : v.drvSpd * Math.pow(0.08, dt);
    if (Math.abs(v.drvSpd) > 0.1 || trn !== 0) v.rotY += trn * 2.3 * dt * (v.drvSpd >= -0.05 ? 1 : -1);
    const nx = v.mesh.position.x + Math.sin(v.rotY) * v.drvSpd * dt, nz = v.mesh.position.z + Math.cos(v.rotY) * v.drvSpd * dt;
    if (drivable(nx, v.mesh.position.z, 0.8)) v.mesh.position.x = nx;
    if (drivable(v.mesh.position.x, nz, 0.8)) v.mesh.position.z = nz;
    v.curSpd = Math.abs(v.drvSpd); v.mesh.rotation.y = v.rotY;
    return;
  }

  player.rig.visible = true; player.piv.rotation.x = 0;
  const fIn = (keys.w ? 1 : 0) - (keys.s ? 1 : 0), rIn = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
  if (fIn !== 0 || rIn !== 0) {
    const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    const rgt = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const dir = new THREE.Vector3().addScaledVector(fwd, fIn).addScaledVector(rgt, rIn).normalize();
    const nx = player.rig.position.x + dir.x * player.spd * dt, nz = player.rig.position.z + dir.z * player.spd * dt;
    if (walkable(nx, player.rig.position.z)) player.rig.position.x = nx;
    if (walkable(player.rig.position.x, nz)) player.rig.position.z = nz;
    let diff = atan2(dir.x, dir.z) - player.rig.rotation.y;
    while (diff > PI) diff -= TWO_PI; while (diff < -PI) diff += TWO_PI;
    player.rig.rotation.y += diff * Math.min(1, dt * 14);
    player.ph += dt * 14; const sw = sin(player.ph) * 0.7;
    player.lL.rotation.x = sw; player.rL.rotation.x = -sw;
  }
}