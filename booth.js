// 拍貼機：城鎮即時背景、固定視角、四格拍照（換裝／道具／動作）
const Booth = (() => {
  const $ = s => document.querySelector(s), B = window.BOOTH_DATA, PW = 340;
  const NAMES = [["紅金旗袍","萬聖惡魔","櫻花和服","聖誕裝","奶蛙裝"], ["空手","獄髓劍","鑽石鎬","牛排","金蘋果","弓"], ["站好","比愛心","抱頭耍帥","揮手嗨","舉道具","拉弓瞄準"]];
  // 上衣, 飾邊, 裙, 袖, 腿, 鞋, 披擺
  const OUT = [["#9e2b2b","#e8c36a","#a83232","#f6d3d6","#fbeee8","#8e2222","#efb6c0"],["#2b2236","#e77fb5","#6d3b83","#2b2236","#5a4652","#221b29","#4a2860"],["#fbeee4","#e89aa8","#a9bd8b","#f8e3e0","#a9bd8b","#d98a95","#f3c1c8"],["#fff4e6","#2f6b45","#a8242c","#fff4e6","#f7efe0","#9d1f27","#a8242c"],["#ffd94f","#9ab35a","#ffd94f","#ffd94f","#ffd94f","#f5c93c",""]];
  // 右手, 左手, [頭y, 頭z], 身體轉向, 左腳
  const POSES = [[[0,0,-.08],[0,0,.08],[0,0],0,0], [[0,0,-2.5],[-.5,0,.3],[0,.18],-.15,-.25], [[.5,0,-2.6],[-.7,0,-.35],[0,-.1],.6,-.35], [[0,0,-2.4],[0,0,.15],[0,-.1],0,0], [[-1.4,0,0],[0,0,.1],[.4,0],-.55,-.3], [[-1.55,0,.15],[-1.55,0,-.55],[.8,0],-.9,-.35]];
  const sel = [0,0,0], mats = {};
  const M = c => mats[c] || (mats[c] = new THREE.MeshBasicMaterial({ color: c, fog: false }));
  function box(p, w, h, d, x, y, z, c, rz = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [.84,.84,1,.7,.96,.78].map(k => M("#" + new THREE.Color(c).multiplyScalar(k).getHexString())));
    m.position.set(x, y, z); m.rotation.z = rz; p.add(m); return m;
  }
  const group = (p, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
  let on = false, hooked, cam, root, body, head, arms, legL, hand, item, heart, shots, i, left, freeze, last, ac;
  function voxels(it, s, ax, ay) {
    const g = new THREE.Group(); it.px.forEach(([x, y, c]) => box(g, s, s, s, (x - ax * it.w) * s, (ay * it.h - y) * s, 0, c)); g.rotation.y = Math.PI; return g;
  }
  function build() {
    if (root) scene.remove(root, item, heart);
    const o = sel[0], [top, trim, skirt, sleeve, leg, shoe, cape] = OUT[o], skin = "#ffe0cc", hair = "#b9d860", pink = "#f2a7b8";
    root = group(scene, 11, TOP_Y, 15); body = group(root, 0, 0, 0); body.scale.setScalar(1 / 16);
    const legs = [-2, 2].map(x => { const l = group(body, x, 12, 0); box(l, 3.8, 12, 3.8, 0, -6, 0, leg); box(l, 4.2, 3, 5, 0, -10.6, .4, shoe); if (o === 4) [-1, 1].forEach(e => box(l, 1, 1, .5, e, -9.5, 3, "#2f4a22")); return l; }); legL = legs[1];
    box(body, 8, 12, 4, 0, 18, 0, top); box(body, 8.6, 1.4, 4.6, 0, 16, 0, trim);
    if (o === 4) box(body, 5.4, 9, .4, 0, 17, 2.3, "#fbeccc");
    else if (o === 2) { box(body, 10, 12, 6, 0, 9.5, 0, skirt); box(body, 4, 3, 1.2, 0, 17.5, 2.6, trim); }
    else { box(body, 11, 5, 7, 0, 13.5, 0, skirt); box(body, 11.4, 1, 7.4, 0, 11, 0, o === 3 ? "#ffffff" : trim); }
    if (cape) [-1, 1].forEach(s => box(body, 4, 14, .6, s * 7, 11, -2.8, cape, s * .25));
    arms = [-5.6, 5.6].map(x => { const a = group(body, x, 23, 0); box(a, 3.2, 8, 4.2, 0, -3, 0, sleeve); box(a, 3, 4, 4, 0, -9, 0, skin); if (o === 0 || o === 2) box(a, 4.4, 5, 5.2, 0, -5.5, -.6, sleeve); box(a, 3.6, 1, 4.6, 0, -7, 0, trim); return a; });
    hand = group(arms[0], 0, -11, 0);
    head = group(body, 0, 24, 0); const h = group(head, 0, 4, 0);
    box(h, 8, 8, 8, 0, 0, 0, skin); box(h, 8.8, 2, 8.8, 0, 3.7, 0, hair); box(h, 8.8, 2, .8, 0, 2.2, 4.2, hair);
    box(h, 9, 16, 1.8, 0, -4, -4.4, hair); box(h, 9, 4, 1.8, 0, -14, -4.4, pink);
    [-1, 1].forEach(s => { box(h, 1, 7, 8, s * 4.4, .5, -.4, hair); box(h, 1.3, 14, 1.3, s * 4, -4.5, 4.2, hair); box(h, 3.4, 1.4, 1, s * 6, 0, 0, skin, s * .35);
      box(h, 1.8, 2, .3, s * 1.9, -.4, 4.1, "#6f9c2e"); box(h, .9, 1, .3, s * 1.9, -.6, 4.25, "#24330f"); box(h, 1.4, .7, .2, s * 2.7, -2.1, 4.1, pink); });
    box(h, 1.2, .4, .2, 0, -2.6, 4.1, "#b0605a");
    if (o === 0 || o === 2) { box(h, 3.4, 3.4, 1.6, 3.6, 3.6, 4.3, o ? pink : "#b5292f"); box(h, 1.2, 1.2, .6, 3.6, 3.6, 5.3, "#ffe27a"); box(h, .7, 5, .7, 4.8, .2, 4.6, o ? "#e89aa8" : "#b5292f"); }
    if (o === 0) { box(body, 3.2, 3.2, 3.2, 5.2, 11, 4, "#c9302c"); box(body, 2, .7, 2, 5.2, 12.9, 4, trim); box(body, .8, 4, .8, 5.2, 7.8, 4, "#b5292f"); }
    if (o === 1) { [-1, 1].forEach(s => { box(h, 1.3, 3.4, 1.3, s * 3.2, 5.8, 0, "#7b3a9c", -s * .35); [[8,21,5,6],[11.5,22,3,8],[14.5,23,3,5]].forEach(([x,y,w,t]) => box(body, w, t, .7, s * x, y, -3.4, "#7d3f7a", s * .2)); }); box(body, 3.2, 2.8, 2.4, -3.5, 14.5, 4.2, "#f08a24"); box(body, .8, 1, .8, -3.5, 16.3, 4.2, "#4b7a2a"); }
    if (o === 3) { box(h, 9.6, 1.8, 9.6, 0, 4.8, 0, "#ffffff"); box(h, 7.6, 2.6, 7.6, 0, 6.8, 0, "#b8242c"); box(h, 4.5, 2.2, 4.5, 2, 9, 0, "#b8242c"); box(h, 2.4, 2.4, 2.4, 5, 9, 0, "#ffffff"); box(body, 4.6, 1.6, 1, 0, 22, 2.6, "#2f6b45"); box(body, 2, 2.2, 1.2, 0, 20.3, 2.8, "#f2c14e"); }
    if (o === 4) { box(h, 10.4, 3.2, 10, 0, 5.2, 0, top); box(h, 10.4, 10, 1.4, 0, -.5, -5.6, top); [-1, 1].forEach(s => { box(h, 1.2, 10, 9, s * 5.3, -.5, -.3, top); box(h, 2.4, 2.4, 1, s * 2.6, 5.8, 5.2, "#7fae3d"); box(h, 1.2, 1.2, .4, s * 2.6, 5.8, 5.9, "#1c2a10"); }); }
    const k = sel[1], A = [[.2,.8],[.2,.8],[.5,.7],[.5,.8],[.5,.5]][k - 1];
    item = k ? voxels(B.items[k - 1], .055, ...A) : new THREE.Group(); scene.add(item);
    const rows = ["0110110","1111111","1111111","0111110","0011100","0001000"];
    heart = voxels({ w: 7, h: 6, px: rows.flatMap((r, y) => [...r].flatMap((v, x) => v === "1" ? [[x, y, "#ff3b56"]] : [])) }, .06, .5, .5); heart.visible = sel[2] === 1; scene.add(heart);
  }
  function animate(t) {
    const [R, L, H, yaw, leg] = POSES[sel[2]];
    root.rotation.y = Math.PI + yaw; arms[0].rotation.set(...R); arms[1].rotation.set(...L);
    if (sel[2] === 3) arms[0].rotation.z += Math.sin(t / 140) * .3;
    head.rotation.set(0, H[0], H[1]); legL.rotation.x = leg; root.updateMatrixWorld(true);
    hand.getWorldPosition(item.position); item.position.z -= .2;
    hand.getWorldPosition(heart.position); heart.position.y += .4; heart.position.z -= .1;
  }
  document.head.insertAdjacentHTML("beforeend", `<style>
    #booth{position:fixed;inset:0;z-index:170;display:none;overflow:hidden;font-family:sans-serif;color:#fff}
    #bGuide{position:absolute;border:5px solid #cdb8ff;border-radius:18px;box-shadow:0 0 0 4000px rgba(40,28,74,.6);overflow:hidden}
    #bGuide canvas{width:100%;height:100%;display:none}#bTime{position:absolute;top:8px;left:0;right:0;text-align:center;font:900 22px sans-serif;text-shadow:0 2px 6px #000}
    #bPanel{position:absolute;right:0;top:0;bottom:0;width:${PW}px;box-sizing:border-box;padding:12px;overflow:auto;background:rgba(58,44,92,.95);text-align:center}
    #booth button{margin:3px;padding:6px 9px;border:2px solid transparent;border-radius:10px;background:#fff;color:#3b2a66;font:800 13px sans-serif;cursor:pointer;vertical-align:top}
    #booth button.sel{border-color:#ffb703;background:#fff0b8}#booth button img{display:block;width:44px;height:60px;object-fit:cover;object-position:top;margin:0 auto 3px}
    #bStrip{width:170px;display:block;margin:6px auto}#bDone{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;background:rgba(40,28,74,.95)}#bDone canvas{height:80%}
  </style>`);
  const el = document.body.appendChild(Object.assign(document.createElement("div"), { id: "booth" }));
  el.innerHTML = `<div id="bGuide"><canvas id="bShot"></canvas><div id="bTime"></div></div><div id="bPanel"><div id="bOpt"></div><canvas id="bStrip"></canvas><button id="bSnap">📸 拍照（空白鍵）</button><button class="bX">✕ 離開</button></div><div id="bDone"><canvas id="bOut"></canvas><div><button id="bSave">⬇ 下載照片</button><button id="bAgain">重新拍</button><button class="bX">離開</button></div></div>`;
  const comp = document.createElement("canvas"), frame = new Image(); frame.src = B.frame;
  function compose() {
    comp.width = B.w; comp.height = B.h; const c = comp.getContext("2d");
    B.slots.forEach(([x, y, w, h], n) => { if (shots[n]) c.drawImage(shots[n], x - 4, y - 4, w + 8, h + 8); else { c.fillStyle = "#e6dcff"; c.fillRect(x - 4, y - 4, w + 8, h + 8); } });
    c.drawImage(frame, 0, 0, B.w, B.h);
    ["#bStrip", "#bOut"].forEach(id => { const d = $(id); d.width = B.w; d.height = B.h; d.getContext("2d").drawImage(comp, 0, 0); });
  }
  function rect() {
    const [, , sw, sh] = B.slots[0], ar = sw / sh; let h = innerHeight * .82, w = h * ar; const max = innerWidth - PW - 30;
    if (w > max) { w = max; h = w / ar; }
    return { x: (innerWidth - PW - w) / 2, y: (innerHeight - h) / 2, w, h };
  }
  function layout() {
    const r = rect(), W = innerWidth, H = innerHeight;
    Object.assign($("#bGuide").style, { left: r.x - 5 + "px", top: r.y - 5 + "px", width: r.w + "px", height: r.h + "px" });
    cam.aspect = W / H; cam.fov = 2 * Math.atan(1.45 * H / r.h / 4.9) * 180 / Math.PI; cam.setViewOffset(W, H, PW / 2, 0, W, H); cam.updateProjectionMatrix();
  }
  function options() {
    $("#bOpt").innerHTML = ["服裝", "道具", "動作"].map((t, g) => `<div><b>${t}（按 ${g + 1} 切換）</b><br>${NAMES[g].map((n, k) => `<button data-g="${g}" data-k="${k}" class="${sel[g] === k ? "sel" : ""}">${g ? "" : `<img src="assets/booth/o${k + 1}.jpg">`}${n}</button>`).join("")}</div>`).join("");
  }
  function pick(g, k) { sel[g] = k; if (g === 2 && k === 5) sel[1] = 5; build(); options(); }
  function kacha() {
    ac = ac || new AudioContext(); ac.resume();
    [0, .12].forEach((t, n) => { const len = ac.sampleRate * .07 | 0, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
      for (let j = 0; j < len; j++) d[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / len, 3);
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(); f.type = "highpass"; f.frequency.value = n ? 900 : 2500; s.buffer = buf; s.connect(f).connect(ac.destination); s.start(ac.currentTime + t); });
  }
  function next() { i++; left = 20; if (i >= 4) $("#bDone").style.display = "flex"; }
  function snap() {
    if (freeze > 0 || i >= 4) return;
    animate(performance.now()); renderer.render(scene, cam);
    const src = renderer.domElement, s = src.width / src.clientWidth, r = rect(), c = $("#bShot"), [, , w, h] = B.slots[i];
    c.width = w; c.height = h; c.getContext("2d").drawImage(src, r.x * s, r.y * s, r.w * s, r.h * s, 0, 0, w, h);
    shots[i] = Object.assign(document.createElement("canvas"), { width: w, height: h }); shots[i].getContext("2d").drawImage(c, 0, 0);
    c.style.display = "block"; freeze = 1.5; kacha(); compose();
    $("#bGuide").animate([{ filter: "brightness(3)" }, { filter: "brightness(1)" }], 350);
  }
  function tick(now) {
    if (!on) return; requestAnimationFrame(tick);
    const dt = Math.min(.1, (now - last) / 1000); last = now; animate(now);
    if (freeze > 0) { freeze -= dt; if (freeze <= 0) { $("#bShot").style.display = "none"; next(); } }
    else if (i < 4) { left -= dt; if (left <= 0) { next(); compose(); } }
    $("#bTime").textContent = i < 4 ? (freeze > 0 ? "📸 定格！" : `第 ${i + 1} / 4 格　⏱ ${Math.ceil(left)} 秒`) : "";
  }
  const restart = () => { shots = []; i = 0; left = 20; freeze = 0; $("#bShot").style.display = $("#bDone").style.display = "none"; compose(); };
  function open() {
    if (!hooked) { hooked = true; const o = renderer.render.bind(renderer); renderer.render = (s, c) => { if (on && s === scene) { player.rig.visible = false; c = cam; } o(s, c); }; }
    if (document.exitPointerLock) document.exitPointerLock();
    cam = new THREE.PerspectiveCamera(40, 1, .1, 1000); cam.position.set(11, TOP_Y + 1.7, 10.1); cam.lookAt(11, TOP_Y + 1.15, 15);
    on = true; window.camLock = true; if (window.arcade) arcade.visible = false;
    el.style.display = "block"; build(); options(); layout(); restart(); last = performance.now(); requestAnimationFrame(tick);
  }
  function close() { on = false; el.style.display = "none"; scene.remove(root, item, heart); root = null; window.camLock = false; if (window.arcade) arcade.visible = true; player.rig.visible = true; exitActive(); }
  frame.onload = () => on && compose();
  el.onmousedown = e => e.preventDefault();
  el.onclick = e => { const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.g) pick(+b.dataset.g, +b.dataset.k); else if (b.id === "bSnap") snap(); else if (b.id === "bAgain") restart(); else if (b.classList.contains("bX")) close();
    else if (b.id === "bSave") Object.assign(document.createElement("a"), { href: comp.toDataURL("image/png"), download: "拍貼.png" }).click(); };
  addEventListener("resize", () => on && layout());
  addEventListener("keydown", e => {
    if (!on) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
    if (Keys.is(e, "next")) snap(); else if (Keys.is(e, "exit") || e.code === "Escape") close();
    else [0, 1, 2].forEach(g => { if (Keys.is(e, "c" + (g + 1))) pick(g, (sel[g] + 1) % NAMES[g].length); });
  }, true);
  return { open };
})();
