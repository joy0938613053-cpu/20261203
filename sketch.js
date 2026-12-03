let scene; // Three.js 3D 場景物件
let camera; // Three.js 透視攝影機物件
let renderer; // Three.js WebGL 渲染器物件
let dirLight; // 平行光源物件，用來投射柔和陰影
let viewSize = 58; // 控制滾輪縮放的視景大小基準值
const minViewSize = 24; // 滾輪縮放最小 viewSize（最近距離）
const maxViewSize = 115; // 滾輪縮放最大 viewSize（最遠距離）
const camOffsetDir = new THREE.Vector3(0.78, 0.88, 0.78).normalize(); // 右上方斜俯視攝影機方向向量
const camLookTarget = new THREE.Vector3(0, 1.5, 0); // 攝影機注視的場景中心點
const platformCoords = [-26, 0, 26]; // 3x3 方形平台在 X 軸與 Z 軸的中心座標
const platformSize = 16; // 每塊 3x3 方形平台的邊長
const platformHeight = 2.4; // 每塊方形平台的厚度高度
const platformBaseY = 0.65; // 方形平台中心點 Y 座標
const platformTopY = platformBaseY + platformHeight * 0.5; // 方形平台頂面世界 Y 座標
const roadThickness = 0.28; // 連接平台之間黑白條紋馬路的厚度
const roadCenterY = platformTopY - roadThickness * 0.5; // 讓馬路頂部平面與九塊平台頂面齊平連結
const walkers = []; // 儲存所有走路路人物件與移動狀態的陣列
const cyclists = []; // 儲存所有騎腳踏車路人物件與移動狀態的陣列
const vehicles = []; // 儲存街道上汽車與機車物件與行駛狀態的陣列
const trafficLights = []; // 儲存紅綠燈燈號球體以便動態切換亮燈
const navPoints = []; // 儲存路人與騎腳踏車路人可前往的目標點座標清單
let lastMillis = 0; // 記錄上一幀的毫秒時間以計算 delta time

function setup() { // p5.js 初始化函式，在程式啟動時執行一次
  const cnv = createCanvas(windowWidth, windowHeight, WEBGL); // 建立全螢幕 p5 畫布
  cnv.elt.style.display = "none"; // 隱藏 p5 預設畫布，改由 Three.js 畫布呈現
  initThreeScene(); // 初始化 Three.js 場景、攝影機、光源與渲染器
  buildGroundAndPlatforms(); // 建立淺綠色草地與九塊 3x3 方形平台
  buildRoads(); // 建立連接各平台的黑白條紋長方形馬路
  populatePlatformsAndStreets(); // 在平台上放置低多邊形建築、樹木、設施與車輛
  initNavigationPoints(); // 建立路人與騎腳踏車路人互相前往的目標點
  spawnPedestriansAndCyclists(); // 生成走路路人與騎腳踏車的路人
  updateCameraFromViewSize(); // 依初始 viewSize 更新透視攝影機位置
  lastMillis = millis(); // 初始化時間戳記
} // 結束 setup 函式

function draw() { // p5.js 每幀繪圖迴圈
  background(205, 232, 184); // 同步 p5 背景色為柔和淺綠色
  const now = millis(); // 取得目前經過的毫秒數
  const dt = min((now - lastMillis) / 1000, 0.05); // 計算秒為單位的經過時間並限制最大值避免跳動
  lastMillis = now; // 更新上一幀時間戳記
  updateTrafficLights(now * 0.001); // 依經過秒數更新紅綠燈號誌狀態
  updateVehicles(dt); // 更新街道上汽車與機車的行駛位置
  updateWalkers(dt); // 更新走路路人的點對點移動與四肢擺動動畫
  updateCyclists(dt); // 更新騎腳踏車路人的點對點移動、車輪轉動與踩踏動畫
  renderer.render(scene, camera); // 使用 Three.js 渲染整個 3D 場景
} // 結束 draw 函式

function mouseWheel(event) { // p5.js 滑鼠滾輪事件回呼函式
  viewSize = constrain(viewSize + event.delta * 0.035, minViewSize, maxViewSize); // 依滾輪滾動量調整 viewSize
  updateCameraFromViewSize(); // 依據最新的 viewSize 重新計算攝影機距離
  return false; // 阻止瀏覽器預設滾輪捲動行為
} // 結束 mouseWheel 函式

function windowResized() { // p5.js 視窗大小改變事件回呼函式
  resizeCanvas(windowWidth, windowHeight); // 調整 p5 畫布寬高
  if (camera && renderer) { // 確認攝影機與渲染器皆已建立
    camera.aspect = windowWidth / windowHeight; // 更新透視攝影機寬高比
    camera.updateProjectionMatrix(); // 重新計算攝影機投影矩陣
    renderer.setSize(windowWidth, windowHeight); // 更新 Three.js 渲染器像素尺寸
  } // 結束條件判斷
} // 結束 windowResized 函式

function initThreeScene() { // 初始化 Three.js 場景、攝影機、光源與陰影設定
  scene = new THREE.Scene(); // 建立 Three.js 場景物件
  scene.background = new THREE.Color(0xcbe8b8); // 設定 3D 背景為柔和淺綠色
  scene.fog = new THREE.Fog(0xcbe8b8, 95, 220); // 加入柔和霧氣增加遠景層次感
  camera = new THREE.PerspectiveCamera(42, windowWidth / windowHeight, 0.5, 350); // 建立透視攝影機
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); // 建立抗鋸齒 WebGL 渲染器
  renderer.setSize(windowWidth, windowHeight); // 設定渲染器輸出尺寸
  renderer.setPixelRatio(min(window.devicePixelRatio || 1, 2)); // 限制最高像素比以確保流暢效能
  renderer.shadowMap.enabled = true; // 啟用陰影貼圖功能
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; // 設為柔和陰影模式
  document.body.appendChild(renderer.domElement); // 將 Three.js 畫布掛載到網頁 body
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0x97c97c, 0.85); // 建立半球光提供自然環境補光
  hemiLight.position.set(0, 60, 0); // 設定半球光位置於上方
  scene.add(hemiLight); // 將半球光加入場景
  dirLight = new THREE.DirectionalLight(0xfff8e7, 1.45); // 建立平行主光源模擬陽光
  dirLight.position.set(42, 68, 42); // 將光源置於右上方斜向照射
  dirLight.castShadow = true; // 啟用平行光投射陰影
  dirLight.shadow.mapSize.width = 2048; // 設定陰影貼圖寬度解析度
  dirLight.shadow.mapSize.height = 2048; // 設定陰影貼圖高度解析度
  dirLight.shadow.camera.near = 10; // 設定陰影攝影機近裁切面
  dirLight.shadow.camera.far = 180; // 設定陰影攝影機遠裁切面
  const d = 56; // 設定陰影投射範圍半徑
  dirLight.shadow.camera.left = -d; // 設定陰影 frustum 左邊界
  dirLight.shadow.camera.right = d; // 設定陰影 frustum 右邊界
  dirLight.shadow.camera.top = d; // 設定陰影 frustum 上邊界
  dirLight.shadow.camera.bottom = -d; // 設定陰影 frustum 下邊界
  dirLight.shadow.bias = -0.0005; // 減少自我陰影條紋瑕疵
  dirLight.shadow.normalBias = 0.02; // 依表面法線微調陰影偏移避免破圖
  scene.add(dirLight); // 將平行光加入場景
  scene.add(dirLight.target); // 將平行光目標點加入場景
} // 結束 initThreeScene 函式

function updateCameraFromViewSize() { // 依 viewSize 調整透視攝影機距離與右上方斜俯視角度
  const distance = viewSize * 1.45; // 依 viewSize 換算攝影機與注視點的距離
  camera.position.copy(camLookTarget).addScaledVector(camOffsetDir, distance); // 設定攝影機在右上方斜俯視位置
  camera.lookAt(camLookTarget); // 讓攝影機注視場景中心
} // 結束 updateCameraFromViewSize 函式

function makeLowPolyMat(colorHex, roughness = 0.78, metalness = 0.05) { // 建立低多邊形平面著色材質輔助函式
  return new THREE.MeshStandardMaterial({ // 回傳標準 PBR 材質
    color: colorHex, // 設定材質顏色
    roughness: roughness, // 設定表面粗糙度
    metalness: metalness, // 設定金屬質感
    flatShading: true // 啟用 flatShading 呈現俐落低多邊形稜角
  }); // 結束材質物件建立
} // 結束 makeLowPolyMat 函式

function addShadowMesh(parent, geometry, material, x, y, z, rx = 0, ry = 0, rz = 0, cast = true, receive = true) { // 建立並放置 3D 網格的輔助函式
  const mesh = new THREE.Mesh(geometry, material); // 建立 Mesh 物件
  mesh.position.set(x, y, z); // 設定網格在父節點中的位置
  mesh.rotation.set(rx, ry, rz); // 設定網格旋轉角度
  mesh.castShadow = cast; // 設定是否投射陰影
  mesh.receiveShadow = receive; // 設定是否接收陰影
  parent.add(mesh); // 將網格加入父節點
  return mesh; // 回傳建立好的 Mesh 物件
} // 結束 addShadowMesh 函式

function buildGroundAndPlatforms() { // 建立地面淺綠色草地與九塊 3x3 方形平台
  const groundGeo = new THREE.BoxGeometry(140, 1.2, 140); // 建立底下淺綠色大草地幾何體
  const groundMat = makeLowPolyMat(0xb3e296, 0.9, 0.0); // 建立淺綠色草地材質
  addShadowMesh(scene, groundGeo, groundMat, 0, -0.6, 0, 0, 0, 0, false, true); // 放置綠色大平台並接收陰影
  const greenSideMat = makeLowPolyMat(0xa4dc87, 0.85, 0.0); // 建立平台四個側面與底面的淺綠色材質
  const concreteTopMat = makeLowPolyMat(0x8d939b, 0.85, 0.05); // 建立九塊平台頂面的灰色水泥材質
  const platGeo = new THREE.BoxGeometry(platformSize, platformHeight, platformSize); // 建立方形平台主體幾何體
  const topSlabGeo = new THREE.BoxGeometry(platformSize - 0.12, 0.14, platformSize - 0.12); // 建立平台頂面灰色水泥層幾何體
  for (let gx = 0; gx < 3; gx++) { // 走訪 3 列平台 X 索引
    for (let gz = 0; gz < 3; gz++) { // 走訪 3 行平台 Z 索引
      const px = platformCoords[gx]; // 取得目前平台中心 X 座標
      const pz = platformCoords[gz]; // 取得目前平台中心 Z 座標
      const platGroup = new THREE.Group(); // 建立單一平台群組
      platGroup.position.set(px, platformBaseY, pz); // 設定平台位置於綠色草地上方
      const multiMats = [greenSideMat, greenSideMat, concreteTopMat, greenSideMat, greenSideMat, greenSideMat]; // 右、左、上（灰色水泥）、下、前、後（四側面淺綠）
      const bodyMesh = new THREE.Mesh(platGeo, multiMats); // 建立平台本體網格
      bodyMesh.castShadow = true; // 平台投射柔和陰影
      bodyMesh.receiveShadow = true; // 平台接收陰影
      platGroup.add(bodyMesh); // 將平台本體加入群組
      addShadowMesh(platGroup, topSlabGeo, concreteTopMat, 0, platformHeight * 0.5 - 0.04, 0, 0, 0, 0, false, true); // 鋪設頂面灰色水泥層
      scene.add(platGroup); // 將平台群組加入場景
    } // 結束 gz 迴圈
  } // 結束 gx 迴圈
} // 結束 buildGroundAndPlatforms 函式

function buildRoads() { // 建立連接各平台的黑白條紋長方形馬路（頂面與平台頂面連結，四側面為灰色水泥）
  const concreteSideMat = makeLowPolyMat(0x8d939b, 0.85, 0.05); // 建立馬路四側面灰色水泥材質
  const whiteStripeMat = makeLowPolyMat(0xf8f9fa, 0.75, 0.02); // 建立馬路頂部白色條紋材質
  const blackStripeMat = makeLowPolyMat(0x1f2428, 0.8, 0.05); // 建立馬路頂部黑色條紋材質
  for (let gx = 0; gx < 3; gx++) { // 走訪 X 方向平台索引
    for (let gz = 0; gz < 2; gz++) { // 走訪相鄰 Z 方向平台間隙
      const zStart = platformCoords[gz] + platformSize * 0.5 - 0.05; // 讓南北向馬路端點緊密銜接平台邊緣
      const zEnd = platformCoords[gz + 1] - platformSize * 0.5 + 0.05; // 讓南北向馬路另一端緊密銜接相鄰平台
      const length = zEnd - zStart; // 計算長方形馬路長度
      const centerZ = (zStart + zEnd) * 0.5; // 計算馬路中心 Z 座標
      const xPos = platformCoords[gx]; // 取得馬路 X 座標
      createStripedRoadBlock(xPos, centerZ, 5.4, length, true, concreteSideMat, whiteStripeMat, blackStripeMat); // 建立南北向黑白條紋長方形馬路
    } // 結束 gz 迴圈
  } // 結束 gx 迴圈
  for (let gz = 0; gz < 3; gz++) { // 走訪 Z 方向平台索引
    for (let gx = 0; gx < 2; gx++) { // 走訪相鄰 X 方向平台間隙
      const xStart = platformCoords[gx] + platformSize * 0.5 - 0.05; // 讓東西向馬路端點緊密銜接平台邊緣
      const xEnd = platformCoords[gx + 1] - platformSize * 0.5 + 0.05; // 讓東西向馬路另一端緊密銜接相鄰平台
      const length = xEnd - xStart; // 計算長方形馬路長度
      const centerX = (xStart + xEnd) * 0.5; // 計算馬路中心 X 座標
      const zPos = platformCoords[gz]; // 取得馬路 Z 座標
      createStripedRoadBlock(centerX, zPos, length, 5.4, false, concreteSideMat, whiteStripeMat, blackStripeMat); // 建立東西向黑白條紋長方形馬路
    } // 結束 gx 迴圈
  } // 結束 gz 迴圈
} // 結束 buildRoads 函式

function createStripedRoadBlock(cx, cz, width, depth, alongZ, sideConcreteMat, whiteMat, blackMat) { // 建立單段黑白條紋長方形馬路方塊
  const roadGroup = new THREE.Group(); // 建立馬路群組
  roadGroup.position.set(cx, roadCenterY, cz); // 設定馬路高度，使頂面與平台頂面齊平連結
  const blockGeo = new THREE.BoxGeometry(width, roadThickness, depth); // 建立長方形馬路方塊幾何體
  const blockMats = [sideConcreteMat, sideConcreteMat, concreteTopMatForRoad(whiteMat), sideConcreteMat, sideConcreteMat, sideConcreteMat]; // 四側面為灰色水泥材質
  const roadBlock = new THREE.Mesh(blockGeo, blockMats); // 建立馬路長方形方塊網格
  roadBlock.castShadow = true; // 馬路方塊投射柔和陰影
  roadBlock.receiveShadow = true; // 馬路方塊接收陰影
  roadGroup.add(roadBlock); // 將馬路方塊加入群組
  const stripeCount = 8; // 每段馬路頂部的黑白條紋數量
  if (alongZ) { // 若馬路沿 Z 軸延伸
    const stripeLen = (depth - 0.2) / stripeCount; // 計算單一條紋長度
    const stripeGeo = new THREE.BoxGeometry(width - 0.3, 0.04, stripeLen * 0.9); // 建立條紋方塊幾何體
    for (let i = 0; i < stripeCount; i++) { // 依序鋪設黑白條紋於頂面
      const offsetZ = -(depth - 0.2) * 0.5 + stripeLen * (i + 0.5); // 計算條紋 Z 位置
      const mat = (i % 2 === 0) ? whiteMat : blackMat; // 交替使用白色與黑色條紋材質
      addShadowMesh(roadGroup, stripeGeo, mat, 0, roadThickness * 0.5 + 0.015, offsetZ, 0, 0, 0, false, true); // 放置頂面黑白條紋
    } // 結束條紋迴圈
  } else { // 若馬路沿 X 軸延伸
    const stripeLen = (width - 0.2) / stripeCount; // 計算單一條紋長度
    const stripeGeo = new THREE.BoxGeometry(stripeLen * 0.9, 0.04, depth - 0.3); // 建立條紋方塊幾何體
    for (let i = 0; i < stripeCount; i++) { // 依序鋪設黑白條紋於頂面
      const offsetX = -(width - 0.2) * 0.5 + stripeLen * (i + 0.5); // 計算條紋 X 位置
      const mat = (i % 2 === 0) ? whiteMat : blackMat; // 交替使用白色與黑色條紋材質
      addShadowMesh(roadGroup, stripeGeo, mat, offsetX, roadThickness * 0.5 + 0.015, 0, 0, 0, 0, false, true); // 放置頂面黑白條紋
    } // 結束條紋迴圈
  } // 結束方向判斷
  scene.add(roadGroup); // 將馬路群組加入場景
} // 結束 createStripedRoadBlock 函式

function concreteTopMatForRoad(fallbackMat) { // 回傳馬路頂面基礎材質
  return makeLowPolyMat(0x8d939b, 0.85, 0.05) || fallbackMat; // 使用灰色水泥材質作為馬路頂面底色
} // 結束 concreteTopMatForRoad 函式

function createLowPolyTree(x, y, z, scale = 1, useOrangeFoliage = false) { // 圓柱樹幹支撐 + 多顆大小不同綠色或橘黃色多面體球
  const tree = new THREE.Group(); // 建立樹木群組
  tree.position.set(x, y, z); // 設定樹木底部位置於平台表面
  tree.scale.setScalar(scale); // 設定樹木縮放比例
  const trunkMat = makeLowPolyMat(0x6f4518, 0.88, 0.0); // 建立明顯咖啡色樹幹材質
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.34, 2.35, 8); // 建立加高且穩固的圓柱樹幹幾何體
  addShadowMesh(tree, trunkGeo, trunkMat, 0, 1.175, 0, 0, 0, 0, true, true); // 放置圓柱樹幹並讓底部穩固支撐在平台上
  const foliagePalette = useOrangeFoliage // 依據參數決定使用橘黃色或綠色多面體球
    ? [0xff9f1c, 0xffbf69, 0xf47920, 0xffd166] // 橘黃色系多面體球色票
    : [0x2d936c, 0x4ea854, 0x74c652, 0x38b000]; // 綠色系多面體球色票
  const leafSpecs = [ // 定義多顆大小不同的多面體球樹冠位置與半徑
    { dx: 0.0, dy: 2.65, dz: 0.0, r: 1.05, cIdx: 0 }, // 頂部主多面體球
    { dx: 0.68, dy: 2.25, dz: 0.35, r: 0.78, cIdx: 1 }, // 右前側中等大小多面體球
    { dx: -0.65, dy: 2.3, dz: -0.25, r: 0.82, cIdx: 2 }, // 左後側中等大小多面體球
    { dx: 0.38, dy: 2.15, dz: -0.58, r: 0.64, cIdx: 3 }, // 右後側較小多面體球
    { dx: -0.35, dy: 2.1, dz: 0.6, r: 0.56, cIdx: 1 } // 左前側較小多面體球
  ]; // 結束多面體球規格陣列
  for (const spec of leafSpecs) { // 逐一建立多面體球樹冠
    const polyGeo = new THREE.IcosahedronGeometry(spec.r, 1); // 建立低多邊形多面體球幾何體
    const polyMat = makeLowPolyMat(foliagePalette[spec.cIdx], 0.78, 0.0); // 建立對應多面體球材質
    addShadowMesh(tree, polyGeo, polyMat, spec.dx, spec.dy, spec.dz, spec.r, spec.cIdx * 0.7, 0.3, true, true); // 放置多面體球並投射陰影
  } // 結束多面體球迴圈
  scene.add(tree); // 將樹木加入場景
  return tree; // 回傳樹木物件
} // 結束 createLowPolyTree 函式

function createBench(x, y, z, rotY = 0) { // 用方方塊拼出低多邊形長椅
  const bench = new THREE.Group(); // 建立長椅群組
  bench.position.set(x, y, z); // 設定長椅位置
  bench.rotation.y = rotY; // 設定長椅旋轉角度
  const woodMat = makeLowPolyMat(0xc87d4b, 0.8, 0.0); // 建立木頭材質
  const legMat = makeLowPolyMat(0x3a404a, 0.6, 0.3); // 建立椅腳材質
  addShadowMesh(bench, new THREE.BoxGeometry(2.2, 0.16, 0.75), woodMat, 0, 0.55, 0, 0, 0, 0, true, true); // 放置坐墊方塊
  addShadowMesh(bench, new THREE.BoxGeometry(2.2, 0.65, 0.14), woodMat, 0, 0.95, -0.3, -0.15, 0, 0, true, true); // 放置椅背方塊
  addShadowMesh(bench, new THREE.BoxGeometry(0.16, 0.55, 0.68), legMat, -0.92, 0.275, 0, 0, 0, 0, true, true); // 放置左側椅腳方塊
  addShadowMesh(bench, new THREE.BoxGeometry(0.16, 0.55, 0.68), legMat, 0.92, 0.275, 0, 0, 0, 0, true, true); // 放置右側椅腳方塊
  scene.add(bench); // 將長椅加入場景
} // 結束 createBench 函式

function createStreetLamp(x, y, z, rotY = 0) { // 用圓柱與方方塊拼出低多邊形路燈
  const lamp = new THREE.Group(); // 建立路燈群組
  lamp.position.set(x, y, z); // 設定路燈位置
  lamp.rotation.y = rotY; // 設定路燈旋轉角度
  const poleMat = makeLowPolyMat(0x3b424c, 0.55, 0.4); // 建立燈柱材質
  const bulbMat = new THREE.MeshStandardMaterial({ // 建立發光燈罩材質
    color: 0xfff3a1, // 暖黃燈色
    emissive: 0xffd166, // 自發光暖黃色
    emissiveIntensity: 0.75, // 發光強度
    roughness: 0.3, // 粗糙度
    flatShading: true // 低多邊形平面著色
  }); // 結束燈罩材質建立
  addShadowMesh(lamp, new THREE.CylinderGeometry(0.28, 0.36, 0.3, 6), poleMat, 0, 0.15, 0, 0, 0, 0, true, true); // 放置底座圓柱
  addShadowMesh(lamp, new THREE.CylinderGeometry(0.1, 0.14, 3.6, 7), poleMat, 0, 1.95, 0, 0, 0, 0, true, true); // 放置燈柱圓柱
  addShadowMesh(lamp, new THREE.BoxGeometry(1.1, 0.14, 0.18), poleMat, 0.42, 3.75, 0, 0, 0, 0, true, true); // 放置橫臂方塊
  addShadowMesh(lamp, new THREE.BoxGeometry(0.45, 0.16, 0.32), bulbMat, 0.85, 3.66, 0, 0, 0, 0, true, false); // 放置發光燈頭方塊
  scene.add(lamp); // 將路燈加入場景
} // 結束 createStreetLamp 函式

function createTrafficLight(x, y, z, rotY = 0) { // 用方方塊、圓柱與球拼出低多邊形紅綠燈
  const tl = new THREE.Group(); // 建立紅綠燈群組
  tl.position.set(x, y, z); // 設定紅綠燈位置
  tl.rotation.y = rotY; // 設定紅綠燈朝向
  const housingMat = makeLowPolyMat(0x2b303a, 0.65, 0.25); // 建立燈箱與燈桿材質
  const redMat = new THREE.MeshStandardMaterial({ color: 0xff4d4d, emissive: 0xd90429, emissiveIntensity: 0.6, flatShading: true }); // 紅燈球體材質
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xffbe0b, emissive: 0xff9f1c, emissiveIntensity: 0.6, flatShading: true }); // 黃燈球體材質
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x38b000, emissive: 0x2ec4b6, emissiveIntensity: 0.6, flatShading: true }); // 綠燈球體材質
  addShadowMesh(tl, new THREE.CylinderGeometry(0.11, 0.14, 3.4, 7), housingMat, 0, 1.7, 0, 0, 0, 0, true, true); // 放置直立燈桿圓柱
  addShadowMesh(tl, new THREE.BoxGeometry(0.46, 1.25, 0.42), housingMat, 0, 3.1, 0, 0, 0, 0, true, true); // 放置燈箱方塊
  const redBulb = addShadowMesh(tl, new THREE.SphereGeometry(0.13, 8, 6), redMat, 0, 3.45, 0.22, 0, 0, 0, false, false); // 放置紅燈球體
  const yellowBulb = addShadowMesh(tl, new THREE.SphereGeometry(0.13, 8, 6), yellowMat, 0, 3.1, 0.22, 0, 0, 0, false, false); // 放置黃燈球體
  const greenBulb = addShadowMesh(tl, new THREE.SphereGeometry(0.13, 8, 6), greenMat, 0, 2.75, 0.22, 0, 0, 0, false, false); // 放置綠燈球體
  trafficLights.push({ redBulb, yellowBulb, greenBulb }); // 將紅綠燈燈號存入陣列
  scene.add(tl); // 將紅綠燈加入場景
} // 結束 createTrafficLight 函式

function createHouse(x, y, z, rotY = 0, wallColor = 0xf7ede2, roofColor = 0xe07a5f) { // 用方方塊拼出低多邊形房子
  const house = new THREE.Group(); // 建立房子群組
  house.position.set(x, y, z); // 設定房子位置
  house.rotation.y = rotY; // 設定房子朝向
  const wallMat = makeLowPolyMat(wallColor, 0.82, 0.0); // 建立牆壁材質
  const roofMat = makeLowPolyMat(roofColor, 0.78, 0.05); // 建立屋頂材質
  const doorMat = makeLowPolyMat(0x7f4f24, 0.8, 0.0); // 建立門板材質
  const winMat = makeLowPolyMat(0x90e0ef, 0.35, 0.2); // 建立窗戶材質
  addShadowMesh(house, new THREE.BoxGeometry(3.8, 2.4, 3.2), wallMat, 0, 1.2, 0, 0, 0, 0, true, true); // 放置主屋身方塊
  addShadowMesh(house, new THREE.BoxGeometry(4.2, 0.9, 3.6), roofMat, 0, 2.75, 0, 0, 0, 0, true, true); // 放置下層屋頂方塊
  addShadowMesh(house, new THREE.BoxGeometry(2.8, 0.65, 2.4), roofMat, 0, 3.4, 0, 0, 0, 0, true, true); // 放置上層階梯屋頂方塊
  addShadowMesh(house, new THREE.BoxGeometry(0.7, 1.25, 0.16), doorMat, 0, 0.625, 1.62, 0, 0, 0, true, true); // 放置大門方塊
  addShadowMesh(house, new THREE.BoxGeometry(0.75, 0.65, 0.16), winMat, -1.15, 1.35, 1.62, 0, 0, 0, false, true); // 放置左側窗戶方塊
  addShadowMesh(house, new THREE.BoxGeometry(0.75, 0.65, 0.16), winMat, 1.15, 1.35, 1.62, 0, 0, 0, false, true); // 放置右側窗戶方塊
  scene.add(house); // 將房子加入場景
} // 結束 createHouse 函式

function createCarMesh(bodyColor = 0x4ea8de) { // 用方方塊與圓柱拼出低多邊形汽車模型
  const car = new THREE.Group(); // 建立汽車群組
  const bodyMat = makeLowPolyMat(bodyColor, 0.45, 0.25); // 建立車身材質
  const cabinMat = makeLowPolyMat(0xdaf4fc, 0.25, 0.3); // 建立車窗材質
  const wheelMat = makeLowPolyMat(0x222629, 0.85, 0.1); // 建立輪胎材質
  addShadowMesh(car, new THREE.BoxGeometry(1.7, 0.55, 3.2), bodyMat, 0, 0.55, 0, 0, 0, 0, true, true); // 放置車身下半部方塊
  addShadowMesh(car, new THREE.BoxGeometry(1.42, 0.52, 1.75), cabinMat, 0, 1.05, -0.15, 0, 0, 0, true, true); // 放置車廂玻璃方塊
  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 8); // 建立車輪圓柱幾何體
  const wheelOffsets = [[-0.88, 0.34, 1.0], [0.88, 0.34, 1.0], [-0.88, 0.34, -1.0], [0.88, 0.34, -1.0]]; // 四個車輪相對座標
  for (const [wx, wy, wz] of wheelOffsets) { // 逐一放置四個車輪
    addShadowMesh(car, wheelGeo, wheelMat, wx, wy, wz, 0, 0, Math.PI * 0.5, true, true); // 橫放圓柱作為車輪
  } // 結束車輪迴圈
  return car; // 回傳汽車群組
} // 結束 createCarMesh 函式

function createMotorcycleMesh(bodyColor = 0xff6b6b) { // 用方方塊、圓柱與球拼出低多邊形機車模型
  const moto = new THREE.Group(); // 建立機車群組
  const bodyMat = makeLowPolyMat(bodyColor, 0.5, 0.2); // 建立機車車殼材質
  const darkMat = makeLowPolyMat(0x252a34, 0.75, 0.2); // 建立車架與輪胎材質
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffd166, emissiveIntensity: 0.5, flatShading: true }); // 建立頭燈球體材質
  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.18, 8); // 建立前後輪圓柱幾何體
  addShadowMesh(moto, wheelGeo, darkMat, 0, 0.28, 0.68, 0, 0, Math.PI * 0.5, true, true); // 放置前輪圓柱
  addShadowMesh(moto, wheelGeo, darkMat, 0, 0.28, -0.68, 0, 0, Math.PI * 0.5, true, true); // 放置後輪圓柱
  addShadowMesh(moto, new THREE.BoxGeometry(0.36, 0.32, 1.25), bodyMat, 0, 0.55, 0, 0, 0, 0, true, true); // 放置車身方塊
  addShadowMesh(moto, new THREE.BoxGeometry(0.32, 0.14, 0.55), darkMat, 0, 0.75, -0.25, 0, 0, 0, true, true); // 放置坐墊方塊
  addShadowMesh(moto, new THREE.BoxGeometry(0.75, 0.08, 0.08), darkMat, 0, 0.92, 0.45, 0, 0, 0, true, true); // 放置車把方塊
  addShadowMesh(moto, new THREE.SphereGeometry(0.12, 7, 6), headMat, 0, 0.76, 0.65, 0, 0, 0, false, false); // 放置頭燈球體
  return moto; // 回傳機車群組
} // 結束 createMotorcycleMesh 函式

function createStreetDecoration(x, y, z, kind = "planter") { // 建立街道裝飾物（花圃、消防栓、垃圾桶）並放置在九塊大平台上
  const deco = new THREE.Group(); // 建立裝飾物群組
  deco.position.set(x, y, z); // 設定裝飾物位置
  if (kind === "planter") { // 花圃裝飾物：方塊花槽 + 圓柱與球體植栽
    addShadowMesh(deco, new THREE.BoxGeometry(1.3, 0.45, 0.9), makeLowPolyMat(0xd99b66, 0.85, 0.0), 0, 0.225, 0, 0, 0, 0, true, true); // 花槽方塊
    addShadowMesh(deco, new THREE.CylinderGeometry(0.08, 0.1, 0.55, 6), makeLowPolyMat(0x6f4518, 0.85, 0.0), -0.25, 0.7, 0, 0, 0, 0, true, true); // 小樹苗圓柱
    addShadowMesh(deco, new THREE.IcosahedronGeometry(0.36, 1), makeLowPolyMat(0x52b788, 0.8, 0.0), -0.25, 1.05, 0, 0, 0, 0, true, true); // 植栽多面體球
    addShadowMesh(deco, new THREE.SphereGeometry(0.22, 7, 6), makeLowPolyMat(0xff758f, 0.75, 0.0), 0.28, 0.62, 0.08, 0, 0, 0, true, true); // 花朵球體
  } else if (kind === "hydrant") { // 消防栓裝飾物：圓柱本體 + 球體頂蓋 + 方塊出水口
    const redHydMat = makeLowPolyMat(0xe63946, 0.55, 0.2); // 紅色消防栓材質
    addShadowMesh(deco, new THREE.CylinderGeometry(0.2, 0.24, 0.72, 8), redHydMat, 0, 0.36, 0, 0, 0, 0, true, true); // 消防栓圓柱本體
    addShadowMesh(deco, new THREE.SphereGeometry(0.21, 8, 6), redHydMat, 0, 0.72, 0, 0, 0, 0, true, true); // 消防栓頂部球體
    addShadowMesh(deco, new THREE.BoxGeometry(0.58, 0.14, 0.16), redHydMat, 0, 0.52, 0, 0, 0, 0, true, true); // 消防栓側出水口方塊
  } else { // 垃圾桶裝飾物：圓柱桶身 + 方塊桶蓋
    addShadowMesh(deco, new THREE.CylinderGeometry(0.26, 0.22, 0.75, 7), makeLowPolyMat(0x457b9d, 0.65, 0.15), 0, 0.375, 0, 0, 0, 0, true, true); // 垃圾桶圓柱
    addShadowMesh(deco, new THREE.BoxGeometry(0.56, 0.12, 0.56), makeLowPolyMat(0x1d3557, 0.6, 0.2), 0, 0.78, 0, 0, 0, 0, true, true); // 垃圾桶蓋方塊
  } // 結束裝飾物種類判斷
  scene.add(deco); // 將裝飾物加入場景
} // 結束 createStreetDecoration 函式

function populatePlatformsAndStreets() { // 在九塊方形平台上放置低多邊形物件，並讓車輛在路網上行駛
  const houseColors = [0xf7ede2, 0xfff1d0, 0xe8f4f8, 0xfde2e4, 0xedf6f9]; // 房屋牆面色票
  const roofColors = [0xe07a5f, 0x3d5a80, 0x8d99ae, 0xf28482, 0x588157]; // 房屋屋頂色票
  let colorIdx = 0; // 房屋配色索引
  for (let gx = 0; gx < 3; gx++) { // 走訪 3x3 平台 X 索引
    for (let gz = 0; gz < 3; gz++) { // 走訪 3x3 平台 Z 索引
      const px = platformCoords[gx]; // 平台中心 X 座標
      const pz = platformCoords[gz]; // 平台中心 Z 座標
      const py = platformTopY; // 平台頂面高度
      const useOrange1 = ((gx + gz) % 2 === 1); // 決定第一棵樹是否使用橘黃色多面體球
      const useOrange2 = ((gx * 2 + gz) % 3 === 0); // 決定第二棵樹是否使用橘黃色多面體球
      createLowPolyTree(px - 5.4, py, pz - 5.0, 1.02, useOrange1); // 在平台西北側放置低多邊形樹
      createLowPolyTree(px + 5.4, py, pz + 5.0, 0.92, useOrange2); // 在平台東南側放置低多邊形樹
      if ((gx + gz) % 2 === 0) { // 在偶數格平台放置房子、長椅與花圃裝飾物
        createHouse(px - 2.0, py, pz - 2.2, (gx + gz) * 0.5, houseColors[colorIdx % houseColors.length], roofColors[colorIdx % roofColors.length]); // 放置低多邊形房子
        colorIdx++; // 遞增房屋配色索引
        createBench(px + 3.4, py, pz - 3.8, -Math.PI * 0.25); // 放置低多邊形長椅
        createStreetDecoration(px - 4.8, py, pz + 3.2, "planter"); // 在平台上放置花圃裝飾物
      } else { // 在奇數格平台放置長椅、路燈與其他街道裝飾物
        createBench(px - 3.6, py, pz + 4.0, Math.PI * 0.25); // 放置低多邊形長椅
        createStreetLamp(px + 4.8, py, pz - 3.2, Math.PI * 0.5); // 在平台上放置路燈
        createStreetDecoration(px + 2.2, py, pz - 4.8, ((gx + gz) % 4 === 1) ? "hydrant" : "bin"); // 在平台上放置消防栓或垃圾桶
      } // 結束奇偶平台配置
      if (gx === 0 || gx === 2 || gz === 0 || gz === 2) { // 在外側平台角落放置紅綠燈（皆位於九塊大平台上）
        createTrafficLight(px + (gx === 0 ? 5.8 : -5.8), py, pz + (gz === 0 ? 5.8 : -5.8), (gx + gz) * 0.5); // 在平台角落放置紅綠燈
      } // 結束紅綠燈放置條件
    } // 結束 gz 迴圈
  } // 結束 gx 迴圈
  const carSpecs = [ // 讓車輛沿著高架連接馬路（X 或 Z 為 0 或 ±26）行駛，避免在綠色草地穿模
    { isMoto: false, color: 0x4ea8de, axis: "x", laneZ: -1.3, fixedX: null, pos: -20, dir: 1, speed: 5.5 }, // 中央東西向藍色汽車
    { isMoto: false, color: 0xf4a261, axis: "x", laneZ: 1.3, fixedX: null, pos: 20, dir: -1, speed: 5.0 }, // 中央東西向反向橘色汽車
    { isMoto: false, color: 0x90be6d, axis: "z", laneX: 1.3, fixedZ: null, pos: -20, dir: 1, speed: 5.2 }, // 中央南北向綠色汽車
    { isMoto: true, color: 0xff595e, axis: "x", laneZ: -1.3, fixedX: null, pos: 14, dir: -1, speed: 7.5 }, // 中央東西向紅色機車
    { isMoto: true, color: 0xffca3a, axis: "z", laneX: -1.3, fixedZ: null, pos: -15, dir: 1, speed: 7.8 }, // 中央南北向黃色機車
    { isMoto: false, color: 0x9b5de5, axis: "x", laneZ: 24.7, fixedX: null, pos: -18, dir: 1, speed: 4.8 } // 南側連接路紫色汽車
  ]; // 結束車輛規格陣列
  for (const spec of carSpecs) { // 逐一建立汽車與機車物件
    const mesh = spec.isMoto ? createMotorcycleMesh(spec.color) : createCarMesh(spec.color); // 建立機車或汽車模型
    mesh.position.y = platformTopY; // 將車輛放在與平台頂面齊平的道路表面上
    scene.add(mesh); // 將車輛加入場景
    vehicles.push({ ...spec, mesh }); // 存入車輛陣列以便每幀更新位置
  } // 結束車輛迴圈
} // 結束 populatePlatformsAndStreets 函式

function initNavigationPoints() { // 建立各平台與連接通道上的目標點清單
  for (let gx = 0; gx < 3; gx++) { // 走訪 3x3 平台 X 索引
    for (let gz = 0; gz < 3; gz++) { // 走訪 3x3 平台 Z 索引
      const px = platformCoords[gx]; // 平台中心 X 座標
      const pz = platformCoords[gz]; // 平台中心 Z 座標
      navPoints.push(new THREE.Vector3(px - 3.2, platformTopY, pz + 2.2)); // 平台左下目標點
      navPoints.push(new THREE.Vector3(px + 3.2, platformTopY, pz - 2.2)); // 平台右上目標點
      navPoints.push(new THREE.Vector3(px, platformTopY, pz)); // 平台中心目標點
    } // 結束 gz 迴圈
  } // 結束 gx 迴圈
} // 結束 initNavigationPoints 函式

function createCharacterRig(shirtColor = 0x5e60ce, pantsColor = 0x2b2d42) { // 用方方塊、圓柱與球拼出低多邊形路人角色骨架
  const rig = new THREE.Group(); // 建立角色整體群組
  const pivot = new THREE.Group(); // 建立角色朝向與起伏樞紐
  rig.add(pivot); // 將樞紐加入角色群組
  const skinMat = makeLowPolyMat(0xffcdb2, 0.78, 0.0); // 建立膚色材質
  const shirtMat = makeLowPolyMat(shirtColor, 0.8, 0.0); // 建立上衣材質
  const pantsMat = makeLowPolyMat(pantsColor, 0.82, 0.0); // 建立褲子材質
  addShadowMesh(pivot, new THREE.BoxGeometry(0.46, 0.62, 0.28), shirtMat, 0, 0.92, 0, 0, 0, 0, true, true); // 放置軀幹方塊
  addShadowMesh(pivot, new THREE.SphereGeometry(0.24, 8, 6), skinMat, 0, 1.46, 0, 0, 0, 0, true, true); // 放置頭部球體
  const leftLeg = addShadowMesh(pivot, new THREE.CylinderGeometry(0.09, 0.08, 0.62, 6), pantsMat, -0.12, 0.31, 0, 0, 0, 0, true, true); // 放置左腿圓柱
  const rightLeg = addShadowMesh(pivot, new THREE.CylinderGeometry(0.09, 0.08, 0.62, 6), pantsMat, 0.12, 0.31, 0, 0, 0, 0, true, true); // 放置右腿圓柱
  const leftArm = addShadowMesh(pivot, new THREE.CylinderGeometry(0.065, 0.06, 0.54, 6), skinMat, -0.32, 0.92, 0, 0, 0, 0, true, true); // 放置左臂圓柱
  const rightArm = addShadowMesh(pivot, new THREE.CylinderGeometry(0.065, 0.06, 0.54, 6), skinMat, 0.32, 0.92, 0, 0, 0, 0, true, true); // 放置右臂圓柱
  return { rig, pivot, leftLeg, rightLeg, leftArm, rightArm }; // 回傳角色各部位參考
} // 結束 createCharacterRig 函式

function pickNextTarget(currentPos, previousIdx = -1) { // 從目標點清單中挑選下一個點讓路人移動過去
  let idx = floor(random(navPoints.length)); // 隨機挑選目標點索引
  if (idx === previousIdx || navPoints[idx].distanceTo(currentPos) < 4.0) { // 若與前一點相同或太近則重新挑選
    idx = (idx + 5) % navPoints.length; // 偏移索引確保產生明顯移動路徑
  } // 結束判斷
  return { idx, point: navPoints[idx].clone() }; // 回傳目標索引與座標複本
} // 結束 pickNextTarget 函式

function spawnPedestriansAndCyclists() { // 生成多位走路路人與騎腳踏車的路人
  const walkerPalette = [ // 走路路人服飾配色清單
    [0xef476f, 0x26547c], // 珊瑚紅上衣 + 深藍褲
    [0x06d6a0, 0x1b4332], // 薄荷綠上衣 + 墨綠褲
    [0x118ab2, 0x1d3557], // 天藍上衣 + 藏青褲
    [0xff9f1c, 0x3d348b], // 橘黃上衣 + 靛紫褲
    [0x9b5de5, 0x2b2d42] // 紫羅蘭上衣 + 深灰褲
  ]; // 結束走路路人色票
  for (let i = 0; i < 8; i++) { // 建立 8 位走路路人
    const [shirt, pants] = walkerPalette[i % walkerPalette.length]; // 取得服飾配色
    const charParts = createCharacterRig(shirt, pants); // 建立路人角色骨架
    const startPt = navPoints[(i * 3) % navPoints.length].clone(); // 設定起始點座標
    charParts.rig.position.copy(startPt); // 放置角色於起點
    scene.add(charParts.rig); // 將角色加入場景
    const next = pickNextTarget(startPt, (i * 3) % navPoints.length); // 挑選第一個前往的目標點
    walkers.push({ // 將走路路人加入陣列
      ...charParts, // 展開角色部位
      targetIdx: next.idx, // 目前目標點索引
      targetPos: next.point, // 目前目標點座標
      speed: random(2.2, 3.4), // 行走速度
      phase: random(TWO_PI) // 步伐動畫相位
    }); // 結束物件加入
  } // 結束走路路人迴圈
  const bikeFrameMat = makeLowPolyMat(0xffbe0b, 0.55, 0.25); // 腳踏車車架材質
  const tireMat = makeLowPolyMat(0x212529, 0.85, 0.1); // 腳踏車輪胎材質
  const cyclistPalette = [ // 騎腳踏車路人服飾配色清單
    [0xff006e, 0x1d3557], // 桃紅上衣 + 深藍褲
    [0x3a86ff, 0x2b2d42], // 寶藍上衣 + 深灰褲
    [0x8ac926, 0x264653], // 草綠上衣 + 藍綠褲
    [0xfb5607, 0x353535] // 亮橘上衣 + 炭黑褲
  ]; // 結束騎車路人色票
  for (let i = 0; i < 5; i++) { // 建立 5 位騎腳踏車的路人
    const [shirt, pants] = cyclistPalette[i % cyclistPalette.length]; // 取得服飾配色
    const rider = createCharacterRig(shirt, pants); // 建立騎士角色骨架
    rider.pivot.position.set(0, 0.32, -0.05); // 調整騎士坐於腳踏車座墊高度
    rider.leftLeg.rotation.x = -0.65; // 設定左腿向前踩踏角度
    rider.rightLeg.rotation.x = 0.45; // 設定右腿向後踩踏角度
    rider.leftArm.rotation.x = -0.75; // 設定左臂向前握把角度
    rider.rightArm.rotation.x = -0.75; // 設定右臂向前握把角度
    const bikeGroup = new THREE.Group(); // 建立腳踏車群組
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.14, 8); // 建立腳踏車前後輪圓柱
    const frontWheel = addShadowMesh(bikeGroup, wheelGeo, tireMat, 0, 0.36, 0.72, 0, 0, Math.PI * 0.5, true, true); // 前輪
    const rearWheel = addShadowMesh(bikeGroup, wheelGeo, tireMat, 0, 0.36, -0.72, 0, 0, Math.PI * 0.5, true, true); // 後輪
    addShadowMesh(bikeGroup, new THREE.BoxGeometry(0.14, 0.14, 1.35), bikeFrameMat, 0, 0.58, 0, -0.12, 0, 0, true, true); // 車架主樑方塊
    addShadowMesh(bikeGroup, new THREE.BoxGeometry(0.72, 0.08, 0.08), tireMat, 0, 0.96, 0.48, 0, 0, 0, true, true); // 車把橫桿方塊
    bikeGroup.add(rider.rig); // 將騎士角色放上腳踏車
    const startIdx = (i * 6 + 2) % navPoints.length; // 計算起始點索引
    const startPt = navPoints[startIdx].clone(); // 取得起始點座標
    bikeGroup.position.copy(startPt); // 放置腳踏車於起點
    scene.add(bikeGroup); // 將腳踏車群組加入場景
    const next = pickNextTarget(startPt, startIdx); // 挑選下一個前往的目標點
    cyclists.push({ // 將騎腳踏車路人加入陣列
      group: bikeGroup, // 腳踏車整體群組
      rider, // 騎士角色骨架
      frontWheel, // 前輪網格
      rearWheel, // 後輪網格
      targetIdx: next.idx, // 目前目標點索引
      targetPos: next.point, // 目前目標點座標
      speed: random(4.6, 6.2), // 騎行速度
      phase: random(TWO_PI) // 踩踏動畫相位
    }); // 結束物件加入
  } // 結束騎車路人迴圈
} // 結束 spawnPedestriansAndCyclists 函式

function moveEntityTowardPoint(entityObj, currentPos, targetPos, speed, dt) { // 讓路人或腳踏車平滑轉向並朝目標點移動
  const toTarget = new THREE.Vector3().subVectors(targetPos, currentPos); // 計算目前位置到目標點的向量
  const dist = toTarget.length(); // 計算剩餘距離
  if (dist < 0.35) { // 若已接近目標點
    return true; // 回傳 true 表示已抵達目標點
  } // 結束抵達判斷
  const step = min(speed * dt, dist); // 計算本幀移動距離
  toTarget.normalize(); // 正規化移動方向向量
  currentPos.addScaledVector(toTarget, step); // 更新目前座標
  const desiredYaw = atan2(toTarget.x, toTarget.z); // 計算面朝目標方向的水平旋轉角
  let diff = desiredYaw - entityObj.rotation.y; // 計算角度差
  while (diff > PI) diff -= TWO_PI; // 正規化角度差至 [-PI, PI]
  while (diff < -PI) diff += TWO_PI; // 正規化角度差至 [-PI, PI]
  entityObj.rotation.y += diff * min(1, dt * 8); // 平滑轉向目標方向
  return false; // 回傳 false 表示仍在移動中
} // 結束 moveEntityTowardPoint 函式

function updateWalkers(dt) { // 更新所有走路路人的點對點移動與走路動畫
  for (const w of walkers) { // 走訪每位走路路人
    const arrived = moveEntityTowardPoint(w.rig, w.rig.position, w.targetPos, w.speed, dt); // 向目標點移動
    if (arrived) { // 若已抵達目標點
      const next = pickNextTarget(w.rig.position, w.targetIdx); // 挑選下一個目標點
      w.targetIdx = next.idx; // 更新目標索引
      w.targetPos = next.point; // 更新目標座標
    } // 結束抵達處理
    w.phase += dt * w.speed * 3.2; // 更新步伐相位
    const swing = sin(w.phase) * 0.55; // 計算腿部擺動角度
    w.leftLeg.rotation.x = swing; // 左腿前後擺動
    w.rightLeg.rotation.x = -swing; // 右腿反向擺動
    w.leftArm.rotation.x = -swing * 0.8; // 左臂配合擺動
    w.rightArm.rotation.x = swing * 0.8; // 右臂配合擺動
    w.pivot.position.y = abs(cos(w.phase)) * 0.05; // 模擬走路時的輕微上下起伏
  } // 結束走路路人迴圈
} // 結束 updateWalkers 函式

function updateCyclists(dt) { // 更新所有騎腳踏車路人的點對點移動、車輪轉動與踩踏動畫
  for (const c of cyclists) { // 走訪每位騎腳踏車路人
    const arrived = moveEntityTowardPoint(c.group, c.group.position, c.targetPos, c.speed, dt); // 向目標點騎行
    if (arrived) { // 若已抵達目標點
      const next = pickNextTarget(c.group.position, c.targetIdx); // 挑選下一個目標點
      c.targetIdx = next.idx; // 更新目標索引
      c.targetPos = next.point; // 更新目標座標
    } // 結束抵達處理
    c.phase += dt * c.speed * 2.6; // 更新踩踏相位
    const wheelSpin = c.speed * dt * 2.8; // 計算車輪轉動角度
    c.frontWheel.rotation.x += wheelSpin; // 轉動前輪
    c.rearWheel.rotation.x += wheelSpin; // 轉動後輪
    c.rider.leftLeg.rotation.x = -0.2 + sin(c.phase) * 0.55; // 左腿踩踏擺動
    c.rider.rightLeg.rotation.x = -0.2 - sin(c.phase) * 0.55; // 右腿反向踩踏擺動
    c.group.position.y = platformTopY + sin(c.phase * 2) * 0.008; // 保持貼合道路高度並加入輕微騎行律動
  } // 結束騎車路人迴圈
} // 結束 updateCyclists 函式

function updateVehicles(dt) { // 更新街道上汽車與機車的位置並在端點循環行駛
  const bound = 34; // 道路循環邊界距離
  for (const v of vehicles) { // 走訪每輛車
    const delta = v.dir * v.speed * dt; // 計算本幀位移量
    if (v.axis === "x") { // 若沿 X 軸行駛
      v.mesh.position.x += delta; // 更新 X 座標
      v.mesh.position.z = v.laneZ; // 固定在對應的 X 軸車道 Z 座標
      v.mesh.rotation.y = (v.dir > 0) ? Math.PI * 0.5 : -Math.PI * 0.5; // 轉向行駛方向
      if (v.mesh.position.x > bound) v.mesh.position.x = -bound; // 超出右端點則回到左端點
      if (v.mesh.position.x < -bound) v.mesh.position.x = bound; // 超出左端點則回到右端點
    } else { // 若沿 Z 軸行駛
      v.mesh.position.z += delta; // 更新 Z 座標
      v.mesh.position.x = v.laneX; // 固定在對應的 Z 軸車道 X 座標
      v.mesh.rotation.y = (v.dir > 0) ? 0 : Math.PI; // 轉向行駛方向
      if (v.mesh.position.z > bound) v.mesh.position.z = -bound; // 超出下端點則回到上端點
      if (v.mesh.position.z < -bound) v.mesh.position.z = bound; // 超出上端點則回到下端點
    } // 結束軸向判斷
  } // 結束車輛迴圈
} // 結束 updateVehicles 函式

function updateTrafficLights(elapsedSec) { // 依時間週期切換紅綠燈號誌亮度
  const cycle = elapsedSec % 9; // 每 9 秒為一個號誌週期
  const activeState = cycle < 4 ? "green" : (cycle < 5.5 ? "yellow" : "red"); // 判斷目前亮燈狀態
  for (const tl of trafficLights) { // 走訪所有紅綠燈
    tl.greenBulb.material.emissiveIntensity = (activeState === "green") ? 1.4 : 0.1; // 更新綠燈亮度
    tl.yellowBulb.material.emissiveIntensity = (activeState === "yellow") ? 1.4 : 0.1; // 更新黃燈亮度
    tl.redBulb.material.emissiveIntensity = (activeState === "red") ? 1.4 : 0.1; // 更新紅燈亮度
  } // 結束紅綠燈迴圈
} // 結束 updateTrafficLights 函式