// 夾娃娃機（滿版）：WASD 四方向移動爪子、空白鍵下抓、空白鍵／左鍵下抓、固定第一視角、Esc 離開（座標以機台圖 1448×1086 為準）
const Claw = (() => {
  const $ = s => document.querySelector(s), D = "assets/claw/";
  const X0 = 215, X1 = 1235, HOLE = 280, RAIL = 275, TOP = 330, HH = 250, OY = 70, N = 13; // 左右範圍、出口、滑軌、爪子高度、上方裁掉的高度、娃娃數量
  const NAMES = ["灰色小車", "星星精靈", "小新抱枕", "多面體小熊", "捲髮帥哥", "指指大叔", "黑外套男孩", "比心奶蛙", "趴趴奶蛙", "螺旋奶蛙", "蛋蛋奶蛙", "功夫奶蛙", "精靈趴趴"]; // 依序對應 p1~p13.png
  const sc = z => 0.8 + 0.3 * z, floorY = z => 735 + 55 * z, restY = z => TOP + 40 * z, downY = z => floorY(z) - 63 * sc(z) - HH * sc(z); // z：0＝最裡面，1＝最前面
  document.head.insertAdjacentHTML("beforeend", `<style>
    #claw{position:fixed;inset:0;z-index:160;display:none;overflow:hidden}
    #cStage{position:absolute;left:0;top:0;width:1448px;height:1086px;transform-origin:0 0}
    #cStage>*{position:absolute}.cm{left:0;top:0;width:1448px;height:1086px;pointer-events:none}.cf{clip-path:inset(795px 0 0 0)}
    .pl{position:absolute;max-width:170px;max-height:165px;width:auto;height:auto;pointer-events:none;transform-origin:50% 100%;filter:drop-shadow(0 6px 4px rgba(0,0,0,.25))}
    #cCable{top:275px;background:linear-gradient(90deg,#6b6475,#c4bccd 45%,#6b6475);border:3px solid #4b3a62;border-radius:8px}
    #cHead{left:0;top:0;transform-origin:0 0}.h{left:-115px;top:0;width:230px;position:absolute}
    .hb{clip-path:polygon(0 0,100% 0,100% 45%,64% 45%,64% 63%,36% 63%,36% 45%,0 45%)}
    .hl{clip-path:polygon(0 45%,36% 45%,36% 100%,0 100%);transform-origin:35.7% 50.6%}
    .hr{clip-path:polygon(64% 45%,100% 45%,100% 100%,64% 100%);transform-origin:63.2% 50.6%}
    #cNum{left:1192px;top:113px;width:148px;height:59px;background:rgb(209,172,246);border-radius:12px;font:900 46px/59px sans-serif;color:#3b2a66;text-align:center}
    #cMsg{left:724px;top:230px;transform:translateX(-50%);padding:14px 32px;border-radius:32px;background:#fff;color:#4a2f8a;font:900 40px sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3);white-space:nowrap;display:none}
    #cPanel{position:fixed;right:18px;bottom:70px;min-width:270px;padding:12px 18px 14px;border-radius:20px;background:rgba(58,44,92,.93);border:3px solid #cdb8ff;color:#fff;font:700 15px sans-serif}
    #cPanel i{font-style:normal}#cPanel h4{margin:0 0 8px;text-align:center;font:900 20px sans-serif;color:#ffe27a}
    #cPanel div{display:flex;align-items:center;justify-content:space-between;gap:14px;margin:7px 0}#cPanel span{text-align:right}
    #cPanel b{display:inline-block;min-width:26px;margin:1px;padding:3px 7px;border-radius:7px;background:#fff;color:#3b2a66;text-align:center;font-size:13px}
    #cX{position:fixed;right:16px;top:16px;padding:8px 16px;border:0;border-radius:12px;background:#fff;font:800 15px sans-serif;cursor:pointer}
  </style>`);
  const root = document.body.appendChild(Object.assign(document.createElement("div"), { id: "claw" }));
  root.innerHTML = `<div id="cStage"><img class="cm" src="${D}machine.png"><div id="cPl"></div><div id="cCable"></div>
    <div id="cHead">${["b", "l", "r"].map(k => `<img class="h h${k}" src="${D}head.png">`).join("")}</div>
    <img class="cm cf" src="${D}machine.png"><div id="cNum"></div><div id="cMsg"></div></div><div id="cPanel"></div><button id="cX">✕ 離開</button>`;
  let on = false, tries, st, x, y, z, c, t, last, grab, slip, plush = [], held = {}, msgT, vx = 0, vy = 0, cv;
  function layout() { // 機台放大到鋪滿畫面（上方裁掉一點），並隨滑鼠做視差
    const s = Math.max(innerWidth / 1448, innerHeight / 1086), ex = 1086 * s - innerHeight;
    $("#cStage").style.transform = `translate(${(innerWidth - 1448 * s) / 2}px,${-Math.min(ex, OY * s)}px) scale(${s})`;
  }
  const msg = (s, ms) => { const m = $("#cMsg"); m.textContent = s; m.style.display = "block"; clearTimeout(msgT); if (ms) msgT = setTimeout(() => m.style.display = "none", ms); };
  const sortDom = () => plush.slice().sort((a, b) => a.z - b.z).forEach(p => $("#cPl").append(p.im)); // 裡面的先畫，前面的蓋在上面
  function fill() { // 娃娃堆成一堆（有深度、會互相遮住）
    $("#cPl").innerHTML = "";
    plush = Array.from({ length: N }, (_, i) => { const im = new Image(); im.src = `${D}p${i % NAMES.length + 1}.png`; im.className = "pl";
      const p = { n: NAMES[i % NAMES.length], im, x: 470 + Math.random() * 750, z: Math.random(), y: 0, base: 0, s: 1, vy: 0, fall: 0, rot: 0 }; p.s = sc(p.z); p.base = p.y = floorY(p.z); return p; });
    sortDom();
  }
  const go = (k, to, sp) => { const d = to - k; return Math.abs(d) <= sp ? [to, true] : [k + Math.sign(d) * sp, false]; };
  function pick() { // 每次夾取固定 1/2 中獎：中獎就夾走最近的娃娃且不會滑掉
    let b = null, bd = Infinity; plush.forEach(p => { const d = Math.hypot((p.x - x) / 55, (p.z - z) / 0.25); if (!p.fall && d < bd) { b = p; bd = d; } });
    const lucky = Math.random() < 0.5;
    grab = b && (lucky || bd < 1) ? b : null; // 沒中但有對準時：夾起來再滑掉
    slip = grab && !lucky ? (restY(z) + downY(z)) / 2 : 0; st = "up";
  }
  const done = () => { st = "idle"; if (!tries) msg(`次數用完了，按 Esc 離開`); };
  function win(p) { p.im.remove(); plush = plush.filter(q => q !== p); msg(`🧸 獲得「${p.n}」！`, 2600); if (!plush.length) fill(); }
  function drop() { if (on && st === "idle" && tries) { tries--; $("#cNum").textContent = tries; st = "down"; } }
  function tick(now) {
    if (!on) return; requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    if (st === "idle") {
      x = Math.max(X0, Math.min(X1, x + ((held.r ? 1 : 0) - (held.l ? 1 : 0)) * 420 * dt)); z = Math.max(0, Math.min(1, z + ((held.d ? 1 : 0) - (held.u ? 1 : 0)) * 0.9 * dt)); y = restY(z);
    } else if (st === "down") { y += 520 * dt; if (y >= downY(z)) { y = downY(z); st = "close"; } }
    else if (st === "close") { c = Math.min(1, c + dt / 0.45); if (c >= 1) pick(); }
    else if (st === "up") {
      y -= 420 * dt; if (grab && slip && y < slip) { grab.fall = "back"; grab.vy = 0; grab.x = x; grab.z = z; grab.base = floorY(z); grab = null; }
      if (y <= restY(z)) { y = restY(z); st = grab ? "carry" : "open"; }
    } else if (st === "carry") { const a = go(x, HOLE, 380 * dt), b = go(z, 1, 0.9 * dt); x = a[0]; z = b[0]; y = restY(z); if (a[1] && b[1]) st = "release"; }
    else if (st === "release" || st === "open") {
      c = Math.max(0, c - dt / 0.35); y = restY(z);
      if (c === 0) { if (st === "release") { grab.fall = "hole"; grab.vy = 0; grab = null; st = "home"; } else done(); }
    } else if (st === "home") { const a = go(x, 724, 420 * dt), b = go(z, 0.5, 0.9 * dt); x = a[0]; z = b[0]; y = restY(z); if (a[1] && b[1]) done(); }
    const s = sc(z);
    if (grab) { const k = Math.min(1, dt * 12); grab.x += (x - grab.x) * k; grab.z += (z - grab.z) * k; grab.s += (s - grab.s) * k; grab.y += (y + (HH + 25) * s - grab.y) * k; grab.rot = Math.sin(t * 7) * 4; }
    plush.slice().forEach(p => {
      if (!p.fall) return; p.vy += 2600 * dt; p.y += p.vy * dt; if (p.fall === "hole") p.rot += 240 * dt;
      if (p.fall === "back" && p.y >= p.base) { p.y = p.base; p.fall = 0; p.rot = 0; sortDom(); }
      else if (p.fall === "hole" && p.y - (p.im.offsetHeight || 150) * p.s > 800) win(p);
    });
    $("#cHead").style.transform = `translate(${x}px,${y}px) scale(${s})`;
    $("#cCable").style.left = x - 26 * s + "px"; $("#cCable").style.width = 52 * s + "px"; $("#cCable").style.height = Math.max(0, y - RAIL + 8) + "px";
    $(".hl").style.transform = `rotate(${-c * 26}deg)`; $(".hr").style.transform = `rotate(${c * 26}deg)`;
    plush.forEach(p => { p.im.style.left = p.x + "px"; p.im.style.top = p.y + "px"; p.im.style.transform = `translate(-50%,-100%) rotate(${p.rot}deg) scale(${p.s})`; });
  }
  const cam = {};
  function lockCam() { // 固定成機台正前方的第一視角（面向 -z），暫時隱藏遊樂場模型，讓玻璃後面是乾淨、會動的城鎮畫面
    if (document.exitPointerLock) document.exitPointerLock();
    cam.s = { fpv, fpvYaw, fpvPitch, fpvDist };
    if (activeAct && activeAct.pos) player.rig.position.copy(activeAct.pos());
    fpv = true; fpvYaw = Math.PI; fpvPitch = 0.02; fpvDist = 0; window.camLock = true;
    if (window.arcade) arcade.visible = false;
  }
  function unlockCam() {
    window.camLock = false; if (window.arcade) arcade.visible = true;
    if (cam.s) { ({ fpv, fpvYaw, fpvPitch, fpvDist } = cam.s); cam.s = null; if (!fpv) updateCamera(); syncHUD(); }
  }
  function open() {
    on = true; tries = 10; x = 724; z = 0.5; y = restY(z); c = 0; t = 0; st = "idle"; grab = null; held = {}; last = performance.now(); vx = vy = 0;
    lockCam();
    root.style.display = "block"; $("#cNum").textContent = tries; $("#cMsg").style.display = "none"; layout(); fill();
    const K = id => `<b>${Keys.label(id)}</b>`;
    $("#cPanel").innerHTML = `<h4>操作說明</h4><div><i>${["w", "a", "s", "d"].map(K).join("")}</i><span>移動爪子<br>（上／左／下／右）</span></div><div>${K("next")}<span>降下夾取</span></div><div><b>🖱左鍵</b><span>降下夾取</span></div><div><b>ESC</b><span>離開遊戲</span></div>`;
    requestAnimationFrame(tick);
  }
  function close() { on = false; root.style.display = "none"; unlockCam(); exitActive(); }
  $("#cX").onclick = close; addEventListener("resize", () => on && layout());
  root.addEventListener("mousedown", e => { if (e.button === 0 && !e.target.closest("#cX")) drop(); });
  root.addEventListener("wheel", e => e.preventDefault(), { passive: false });
  const map = { a: "l", d: "r", w: "u", s: "d" };
  addEventListener("keydown", e => {
    if (!on) return; e.preventDefault(); e.stopImmediatePropagation();
    const k = Object.keys(map).find(id => Keys.is(e, id));
    if (k) held[map[k]] = 1; else if (Keys.is(e, "next")) { if (!e.repeat) drop(); } else if (Keys.is(e, "exit") || e.code === "Escape") close();
  }, true);
  addEventListener("keyup", e => { Object.keys(map).forEach(id => { if (Keys.is(e, id)) held[map[id]] = 0; }); });
  return { open };
})();
