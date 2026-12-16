// 《危機意識防範》規則頁＋主頁＋玩家紀錄（紀錄存在本機瀏覽器 localStorage）
(() => {
  const KEY = "crisisGame_v1", $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
  const fmt = s => s >= 3600 ? `${s / 3600 | 0} 小時 ${(s % 3600) / 60 | 0} 分` : s >= 60 ? `${s / 60 | 0} 分 ${s % 60 | 0} 秒` : `${s | 0} 秒`;
  // 成就：[id, 圖示, 名稱, 說明, 條件(玩家, 本局結果)]
  const ACH = [
    ["first", "🌱", "初次體驗", "完成第 1 個事件", p => Object.keys(p.ev || {}).length >= 1],
    ["k1", "🍁", "約架終結者", "「楓之谷約架」拿到滿分", p => (p.ev || {}).maple === 10],
    ["k2", "🚇", "車廂守護者", "「長得像我妹妹」拿到滿分", p => (p.ev || {}).mrt === 10],
    ["k3", "🎤", "街頭防身術", "「街頭搭訕」拿到最高分", p => (p.ev || {}).chat >= 9],
    ["all", "🏅", "全部事件完成", "完成全部 3 個事件", p => Object.keys(p.ev || {}).length >= 3],
    ["perfect", "💯", "危機意識滿分", "累積分數 29 分以上", p => sumEv(p) >= 29],
    ["fast", "⚡", "神速反應", "5 分鐘內完成全部事件", (p, r) => r.done && r.t <= 300],
    ["end", "🎈", "乘風而去", "搭上熱氣球，看完隱藏結局", p => !!p.ending, true]
  ];
  const TABS = { score: ["🏆 累積分數", p => sumEv(p), v => v + " 分", 1], time: ["⚡ 最快通關", p => p.bestTime, v => v + " 秒", -1], ach: ["🎖️ 成就", p => p.ach.length, v => v + " 個", 1], play: ["⏱️ 時數", p => p.playSec, fmt, 1] };
  let db; try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  db = db || {}; db.players = db.players || {};
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} };
  let me = null, page = 0, tab = "score", playing = false, pending = null;
  let inGame = false;
  let run = {}, runT0 = performance.now();
  const sumEv = p => Object.values(p.ev || {}).reduce((a, b) => a + b, 0);
  const msg = t => { $("#msg").textContent = t; };
  const toast = t => { const d = document.createElement("div"); d.className = "ct"; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2800); };

  let flow = "start";
  function show(n) {
    page = n; document.querySelectorAll("#intro .pg").forEach((el, i) => el.classList.toggle("on", i === n));
    if (n === 0) renderClip();
    if (n === 1) $("#rHint").textContent = flow === "start" ? `按${Keys.label("next")}繼續 ▶　Esc 回主選單` : "按 Esc 或左上角「返回」回主選單";
    if (n === 2) { $("#name").value = (me || db.players[db.last] || {}).name || ""; if (matchMedia("(pointer:fine)").matches) $("#name").focus(); }
    if (n === 3) render();
    if (n === 5) renderLoad();
    document.querySelectorAll("#intro .back:not(.rback)").forEach(b => b.textContent = inGame ? "◀ 返回遊戲" : "◀ 返回主選單");
    $("#goHome").style.display = inGame ? "" : "none";
  }
  const row = (ic, k, v) => `<div class="row"><i>${ic}</i><span>${k}</span><b>${esc(v)}</b></div>`;
  function renderClip() {
    const ps = Object.values(db.players), p = me || db.players[db.last], sum = k => ps.reduce((a, x) => a + x[k], 0);
    $("#clipT").textContent = p ? (me ? "玩家資訊" : "上次的玩家") : "本機總覽";
    $("#clipB").innerHTML = p ? row("👤", "玩家", p.name) + row("⏱️", "遊玩時數", fmt(p.playSec)) + row("🏆", "累積分數", sumEv(p) + " / 30") + row("🎖️", "成就", p.ach.length + " / " + ACH.length)
      : row("👥", "玩家數", ps.length) + row("⏱️", "總時數", fmt(sum("playSec"))) + row("🎮", "總場次", sum("plays"));
  }
  function renderLoad() {
    const ps = Object.values(db.players).sort((a, b) => b.plays - a.plays || b.playSec - a.playSec);
    $("#saves").innerHTML = ps.length ? ps.map(p => `<button class="save" data-k="${esc(p.name.toLowerCase())}"><b>${esc(p.name)}</b><small>遊玩 ${p.plays} 次・${fmt(p.playSec)}・累積 ${sumEv(p)} 分</small></button>`).join("") : "<p class='hint'>還沒有存檔，請先按「開始遊戲」建立你的名字。</p>";
  }
  function render() {
    const ps = Object.values(db.players), p = me, sum = k => ps.reduce((a, x) => a + x[k], 0);
    const cells = p ? [["⏱️ 遊玩時數", fmt(p.playSec)], ["🎮 遊玩次數", p.plays], ["🏆 累積分數", sumEv(p) + " / 30"], ["⚡ 最快通關", p.bestTime == null ? "—" : p.bestTime + " 秒"], ["🎖️ 成就", p.ach.length + " / " + ACH.length]]
      : [["⏱️ 本機總時數", fmt(sum("playSec"))], ["👥 玩家數", ps.length], ["🎮 總場次", sum("plays")]];
    $("#stTitle").textContent = p ? `「${p.name}」的紀錄` : "本機總覽";
    $("#stats").innerHTML = cells.map(([k, v]) => `<div class="cell"><b>${esc(v)}</b><span>${k}</span></div>`).join("");
    const [, get, showV, dir] = TABS[tab];
    const rows = ps.filter(x => get(x) > 0).sort((a, b) => (get(b) - get(a)) * dir).slice(0, 5);
    $("#tabs").innerHTML = Object.entries(TABS).map(([k, v]) => `<button data-t="${k}" class="${k === tab ? "on" : ""}">${v[0]}</button>`).join("");
    $("#board").innerHTML = rows.length ? rows.map((x, i) => `<li class="${x === me ? "me" : ""}"><i>${["🥇", "🥈", "🥉"][i] || i + 1}</i><span>${esc(x.name)}</span><b>${showV(get(x))}</b></li>`).join("") : "<li class='empty'>還沒有紀錄，成為第一位上榜的人吧！</li>";
    $("#ach").innerHTML = ACH.map(([id, ic, nm, ds, , hidden]) => { if (hidden && !(p && p.ach.includes(id))) [ic, nm, ds] = ["❓", "隱藏成就", "？？？"]; return `<div class="a ${p && p.ach.includes(id) ? "got" : ""}"><span>${ic}</span><b>${nm}</b><small>${ds}</small></div>`; }).join("");
    $("#sim").style.display = me ? "" : "none"; renderClip();
  }
  function enter() {
    const name = $("#name").value.normalize("NFKC").trim().slice(0, 12);
    if (!name) return msg("請先輸入名字");
    const old = db.players[name.toLowerCase()];
    if (!old) return begin(db.players[name.toLowerCase()] = { name, plays: 0, playSec: 0, bestScore: 0, bestTime: null, ach: [] });
    if (old === me) return begin(old);
    pending = old;
    $("#dtx").innerHTML = `名字「${esc(old.name)}」已有紀錄<br><small>遊玩 ${old.plays} 次・累計 ${fmt(old.playSec)}</small>`;
    $("#dlg").classList.add("on");
  }
  function begin(p) {
    if (window.Frog) Frog.reset();
    Quiz.reset();
    me = p; inGame = false; db.last = p.name.toLowerCase(); save(); msg(""); run = {}; runT0 = performance.now();
    $("#intro").classList.remove("on"); playing = true;
    if (window.menuExit) menuExit();
    const c = document.getElementById("three-canvas"); if (c) c.focus();
  }
  function home() {
    inGame = false; playing = false; $("#intro").classList.add("on"); window.menuMode = true;
    if (document.exitPointerLock) document.exitPointerLock();
    show(0);
  }
  // 事件結算（由 events.js 呼叫）：每題取最高分，累積分數 = 三題最高分加總；三題都答過算完成一局
  function finishEvent(id, sc) {
    const p = me; if (!p) return;
    p.ev = p.ev || {}; p.ev[id] = Math.max(p.ev[id] || 0, sc); p.bestScore = sumEv(p); run[id] = sc;
    let done = false, t = 0;
    if (Object.keys(run).length >= 3) { done = true; t = Math.round((performance.now() - runT0) / 1000); p.plays++; if (p.bestTime == null || t < p.bestTime) p.bestTime = t; run = {}; runT0 = performance.now(); }
    check(p, { done, t });
  }
  function check(p, r) {
    ACH.filter(a => !p.ach.includes(a[0]) && a[4](p, r)).forEach(a => { p.ach.push(a[0]); toast(`🎉 解鎖${a[5] ? "隱藏" : ""}成就「${a[2]}」`); });
    save();
  }
  function ending() { if (me) { me.ending = true; check(me, {}); } home(); }
  function open(n) { inGame = true; playing = false; $("#intro").classList.add("on"); show(n); }
  function back() { if (!inGame) return show(0); inGame = false; playing = true; $("#intro").classList.remove("on"); }
  $("#goHome").onclick = home;
  const rnd = (a, b) => a + Math.random() * (b - a) | 0;

  const go = n => () => show(n);
  $("#mStart").onclick = () => { flow = "start"; show(1); }; $("#mHelp").onclick = () => { flow = "view"; show(1); };
  $("#mRank").onclick = go(3); $("#mSet").onclick = go(4); $("#mLoad").onclick = go(5); $("#clip").onclick = go(3);
  $("#mQuit").onclick = () => { try { window.close(); } catch (e) {} show(6); };
  $("#next").onclick = () => show(flow === "start" ? 2 : 0); $("#go").onclick = enter;
  document.querySelectorAll("#intro .back").forEach(b => b.onclick = back);
  $("#saves").onclick = e => { const b = e.target.closest(".save"); if (b) begin(db.players[b.dataset.k]); };
  db.cfg = db.cfg || { rot: true, speed: 3 }; window.menuCfg = db.cfg;
  $("#cRot").checked = db.cfg.rot !== false; $("#cSpd").value = db.cfg.speed;
  $("#cRot").onchange = e => { db.cfg.rot = e.target.checked; save(); }; $("#cSpd").onchange = e => { db.cfg.speed = +e.target.value; save(); };
  $("#tabs").onclick = e => { if (e.target.dataset.t) { tab = e.target.dataset.t; render(); } };
  $("#no").onclick = () => { $("#dlg").classList.remove("on"); $("#name").value = ""; $("#name").focus(); msg("這個名字已被使用，請換一個名字"); };
  $("#yes").onclick = () => { $("#dlg").classList.remove("on"); begin(pending); };
  $("#sim").onclick = () => { me.playSec += rnd(60, 240); ["maple", "mrt", "chat"].forEach(k => finishEvent(k, rnd(2, 11))); render(); };
  $("#seed").onclick = () => {
    ["小安", "阿宏", "Mia", "Leo", "小萱"].forEach(n => { db.players[n.toLowerCase()] = db.players[n.toLowerCase()] || { name: n, plays: rnd(1, 9), playSec: rnd(300, 7200), ev: { maple: rnd(0, 11), mrt: rnd(0, 11), chat: rnd(0, 10) }, bestScore: 0, bestTime: rnd(70, 300), ach: ACH.slice(0, rnd(1, 6)).map(a => a[0]) }; });
    save(); render();
  };
  $("#clr").onclick = e => {
    if (e.target.dataset.arm) { db = { players: {} }; me = null; save(); e.target.dataset.arm = ""; e.target.textContent = "🗑 清除全部紀錄"; return render(); }
    e.target.dataset.arm = "1"; e.target.textContent = "再按一次確認清除";
    setTimeout(() => { e.target.dataset.arm = ""; e.target.textContent = "🗑 清除全部紀錄"; }, 3000);
  };
  // 按鍵：空白鍵＝下一頁；介紹頁開著時不讓遊戲吃到按鍵；遊戲中按 H 回主頁
  addEventListener("keydown", e => {
    if ($("#intro").classList.contains("on")) {
      if (Keys.is(e, "next") && e.target.tagName !== "INPUT" && e.target.tagName !== "SELECT") { if (page === 0) { e.preventDefault(); flow = "start"; show(1); } else if (page === 1 && flow === "start") { e.preventDefault(); show(2); } }
      if (e.code === "Escape" && page > 0) back();
      if (e.code === "Enter" && e.target.id === "name") enter();
      e.stopImmediatePropagation();
    } else if (Keys.is(e, "home") && !e.repeat) home();
  }, true);
  setInterval(() => { if (playing && me && !document.hidden) { me.playSec++; if (me.playSec % 5 === 0) save(); } }, 1000);
  addEventListener("pagehide", save);
  window.menuMode = true; // 主選單：3D 城鎮在背景運作
  const iv = setInterval(() => { try { if (ready) { $("#intro").classList.add("live"); clearInterval(iv); } } catch (e) {} }, 200);
  setInterval(() => { // 依遊戲內時間切換月亮／太陽
    const m = /(\d\d):(\d\d)/.exec(document.getElementById("clock").textContent); if (!m) return;
    const h = +m[1] + m[2] / 60, n = h < 5.5 || h >= 19.5 ? 1 : h < 7 ? (7 - h) / 1.5 : h >= 18 ? (h - 18) / 1.5 : 0;
    $("#intro").style.setProperty("--n", n.toFixed(2));
  }, 400);
  const last = db.players[db.last]; if (last) $("#name").value = last.name;
  window.Crisis = { finishEvent, ending, open, get player() { return me; } };
  show(0);
})();

