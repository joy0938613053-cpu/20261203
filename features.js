// 快捷鍵設定、Tab 星星選單、熱氣球隱藏結局（需在其他遊戲腳本之前載入）
const Keys = (() => {
  const L = { w: ["前進", "KeyW"], s: ["後退", "KeyS"], a: ["向左", "KeyA"], d: ["向右", "KeyD"], act: ["互動／乘坐", "KeyF"], exit: ["離開", "ControlLeft"], view: ["切換視角", "KeyR"], unstuck: ["脫困", "KeyM"], up: ["飛行上升", "Space"], down: ["飛行下降", "ShiftLeft"], home: ["回主頁面", "KeyH"], star: ["星星選單", "Tab"], next: ["繼續（對話／說明）", "Space"], c1: ["對話選項 1", "Digit1"], c2: ["對話選項 2", "Digit2"], c3: ["對話選項 3", "Digit3"], c4: ["對話選項 4", "Digit4"] };
  const SK = "crisisKeys_v1", defs = () => Object.fromEntries(Object.entries(L).map(([k, v]) => [k, v[1]]));
  let map = defs(), wait = null;
  try { Object.assign(map, JSON.parse(localStorage.getItem(SK))); } catch (e) {}
  const norm = c => c.replace(/(Control|Shift|Alt|Meta)Right/, "$1Left").replace(/^Numpad(\d)/, "Digit$1");
  const name = c => ({ Space: "空白鍵", ControlLeft: "Ctrl", ShiftLeft: "Shift", AltLeft: "Alt" })[c] || c.replace(/^(Key|Digit)/, "");
  const label = id => name(map[id]), box = () => document.getElementById("keys");
  function render() {
    box().innerHTML = Object.keys(L).map(id => `<div class="set"><span>${L[id][0]}</span><button class="btn alt" data-id="${id}">${wait === id ? "請按新按鍵…" : label(id)}</button></div>`).join("");
    document.getElementById("keyHint").innerHTML = `${["w", "a", "s", "d"].map(label).join(" ")} 移動｜${label("act")} 互動／乘坐｜${label("exit")} 離開｜${label("view")} 第一人稱｜${label("unstuck")} 脫困<br>滑鼠環視、滾輪遠近｜${label("up")}／${label("down")} 飛行升降｜${label("star")} 星星選單`;
  }
  const save = () => { try { localStorage.setItem(SK, JSON.stringify(map)); } catch (e) {} render(); };
  box().onclick = e => { const b = e.target.closest("button"); if (b) { wait = b.dataset.id; render(); } };
  document.getElementById("keyReset").onclick = () => { map = defs(); wait = null; save(); };
  addEventListener("keydown", e => {
    if (!wait) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const c = norm(e.code), dlg = k => /^(next|c\d)$/.test(k);
    if (c !== "Escape" && c !== "Enter") { // 同一組內重複就互換
      const o = Object.keys(map).find(k => k !== wait && map[k] === c && dlg(k) === dlg(wait));
      if (o) map[o] = map[wait];
      map[wait] = c;
    }
    wait = null; save();
  }, true);
  addEventListener("click", e => { if (wait && !box().contains(e.target)) { wait = null; render(); } }, true); // 點別處就取消等待按鍵
  render();
  return { label, is: (e, id) => norm(e.code) === map[id], used: c => Object.values(map).includes(c) };
})();

(() => {
  const $ = s => document.querySelector(s), el = (html, parent) => { parent.insertAdjacentHTML("beforeend", html); return parent.lastElementChild; };

  // ── 奶蛙劇情與音效（看完三個場景後，事件裡會出現隱藏選項）──
  const snd = new Audio("assets/naiwa.mp3"); snd.loop = true;
  let met = false; // 只記在本次遊玩，不寫入存檔
  const bgm = new Audio("assets/bgm.mp3"); bgm.loop = true; bgm.volume = 0.4;
  const startBgm = () => { if (bgm.paused && snd.paused && !$("#cut video")) bgm.play().catch(() => {}); };
  ["pointerdown", "keydown"].forEach(t => addEventListener(t, startBgm, true)); // 瀏覽器需先點擊或按鍵才能播放
  startBgm();
  window.Frog = { reset() { met = false; }, play() { bgm.pause(); snd.currentTime = 0; snd.play().catch(() => {}); }, stop() { snd.pause(); startBgm(); }, pause() { bgm.pause(); snd.pause(); },
    get met() { return met; } };
  const lines = ["奶蛙看到女主角正在撿髮夾。", "奶蛙蹲下來幫忙。", "奶蛙大笑！"];
  let scene = -1;
  const story = el(`<div id="story"><img alt=""><p></p></div>`, document.body);
  function showScene(i) {
    scene = i; story.style.display = "block"; story.querySelector("img").src = `assets/frog${i + 1}.jpg`;
    story.querySelector("p").textContent = `${lines[i]}（按${Keys.label("next")}${i < 2 ? "繼續" : "結束"} ▶）`;
    if (i === 2) Frog.play();
  }
  function nextScene() {
    if (scene < 2) return showScene(scene + 1);
    scene = -1; story.style.display = "none"; Frog.stop();
    met = true;
    exitActive();
  }
  story.onclick = nextScene;
  addEventListener("keydown", e => {
    if (scene < 0) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat && (Keys.is(e, "next") || e.code === "Enter")) nextScene();
  }, true);
  const frogWait = setInterval(() => {
    if (typeof ready === "undefined" || !ready) return;
    clearInterval(frogWait);
    const w = walkers.find(x => x.isMascot); if (!w) return;
    interactables.push({ type: "play", label: "奶蛙", pos: () => w.inVehicle ? new THREE.Vector3(9999, 0, 9999) : w.rig.position,
      exit: () => player.rig.position.clone(), msg: () => { showScene(0); return "🐸 遇到奶蛙"; } });
  }, 300);
  let starOn = false, cut = false, timer;
  const menu = el(`<div id="tabMenu" class="ctrl-box" style="display:none"><button class="pill" data-p="4">⚙️ 設定</button><button class="pill" data-p="ach">🎖️ 成就</button><button class="pill" data-p="3">🏆 排行榜</button></div>`, $("#top-right"));
  menu.querySelectorAll("button").forEach(b => { b.classList.remove("pill"); b.classList.add("tm"); b.onclick = () => { const p = b.dataset.p; toggle(false); Crisis.open(p === "4" ? 4 : 3); if (p === "ach") $("#ach").scrollIntoView(); }; });
  const stars = ["me", "maple", "mrt", "chat"].map((id, i) => ({ id, el: el(`<div class="star"><svg viewBox="0 0 100 100"><path d="M50 0Q56 42 90 50Q56 58 50 100Q44 58 10 50Q44 42 50 0Z"/></svg><span>${["你", "楓之谷約架", "捷運站", "街頭搭訕"][i]}</span></div>`, document.body) }));
  function toggle(v = !starOn) {
    starOn = v; menu.style.display = v ? "flex" : "none";
    if (v) { if (document.exitPointerLock) document.exitPointerLock(); frame(); }
    else stars.forEach(s => s.el.style.display = "none");
  }
  function frame() {
    if (!starOn) return;
    if ($("#intro").classList.contains("on")) return toggle(false);
    stars.forEach(({ id, el }) => {
      const pos = id === "me" ? player.rig.position : window.Spots && Spots[id]();
      if (!pos) return el.style.display = "none";
      const v = pos.clone(); v.y += 3.2; v.project(camera);
      if (v.z > 1) { v.x = -v.x; v.y = -1; } // 在鏡頭後方時貼在畫面邊緣
      const clamp = n => Math.max(-0.9, Math.min(0.85, n));
      el.style.display = "block"; el.style.left = (clamp(v.x) + 1) * 50 + "%"; el.style.top = (1 - clamp(v.y)) * 50 + "%";
    });
    requestAnimationFrame(frame);
  }
  addEventListener("keydown", e => {
    if (cut) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (Keys.is(e, "star") && !$("#intro").classList.contains("on") && !$("#ev").classList.contains("on")) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) toggle(); }
  }, true);

  // ── 熱氣球（照原本方式在天上飛）：開特斯拉飛到旁邊，按互動鍵乘坐 ──
  function nearBalloon() {
    const v = typeof activeAct !== "undefined" && activeAct && activeAct.v;
    if (!v || !v.canFly || !hotBalloon) return false;
    const a = v.mesh.position, b = hotBalloon.position;
    return Math.hypot(a.x - b.x, a.z - b.z) < 9 && Math.abs(a.y - b.y) < 9;
  }
  window.nearBalloon = nearBalloon;
  function board() {
    const v = activeAct.v;
    v.driver = null; v.state = "parked"; v.drvSpd = v.curSpd = 0; v.seat.visible = false; v.mesh.rotation.x = 0; // 特斯拉停在半空
    activeAct = { type: "ride", balloon: true, label: "熱氣球", obj: hotBalloon, off: [0, -1.75, 0],
      exit: () => { v.mesh.position.y = TOP_Y; return safeExitPos(v); } };
    setSeated(true); syncHUD(); clearTimeout(timer); timer = setTimeout(play, 1500);
  }
  addEventListener("keydown", e => {
    if (cut || e.repeat || $("#intro").classList.contains("on") || $("#ev").classList.contains("on")) return;
    if (Keys.is(e, "act") && nearBalloon()) { e.preventDefault(); e.stopImmediatePropagation(); board(); }
  }, true);
  function play() {
    if (!activeAct || !activeAct.balloon || window.menuMode) return;
    bgm.pause(); cut = true; toggle(false); if (document.exitPointerLock) document.exitPointerLock();
    $("#cut").innerHTML = `<video src="assets/ending.mp4" playsinline></video>`; $("#cut").style.display = "block";
    const v = $("#cut video"); v.onended = v.onerror = theEnd;
    v.play().catch(() => { v.muted = true; v.play().catch(theEnd); });
  }
  function theEnd() {
    if ($("#cut img")) return;
    $("#cut").innerHTML = `<img src="assets/end.webp" alt="THE END">`;
    startBgm();
    setTimeout(() => { cut = false; $("#cut").style.display = "none"; exitActive(); Crisis.ending(); }, 4000);
  }
  let was = false; // 進出熱氣球範圍時更新下方提示
  setInterval(() => { if (typeof ready !== "undefined" && ready && nearBalloon() !== was) { was = !was; syncHUD(); } }, 150);
})();
