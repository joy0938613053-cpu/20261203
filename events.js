// 《危機意識防範》事件系統：三個事件的劇情、選項、評分（每題滿分 10 分）與真實案例科普
const Quiz = (() => {
  const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
  const SRC = "新聞來源：（請在 events.js 的 src 欄位填入真實新聞來源）";
  // 節點：{ who: 說話者(空白＝旁白), text, ch: [[選項文字, 下一節點, 分數, 紀錄用簡述]] }；結局節點：{ end:1, title, desc }
  const EVENTS = {
    maple: { no: 1, loc: "楓之谷・中央廣場", src: SRC, start: "a0",
      know: "網路上的約架、約戰看似只是嘴砲，一旦線下見面，衝突就可能升級成人身傷害。遇到糾紛，應優先透過平台客服、檢舉或報警處理；若得知有人要赴約鬥毆，也可以向警方通報（110）。到場鬥毆可能涉及傷害、聚眾鬥毆等刑責。",
      n: {
        a0: { who: "陌生男子", text: "「我跟你講，剛剛有一個人在線上跟我約架，超白癡的！你要不要一起來賭他敢不敢來？」", ch: [["勸他別去，這樣太危險了", "a1", 4, "出面勸阻"], ["不管他，隨便他吧", "e0", 0, "不管他"]], frog: [["奶蛙保護你", "x1", 0, "奶蛙保護你"]] },
        x1: { who: "", text: "奶蛙張開雙手擋在提刀的人面前，當場反殺！", img: "egg_maple", snd: 1, next: "z1" },
        z1: { end: 1, egg: 1, title: "彩蛋結局｜奶蛙保護你", desc: "這只是彩蛋，不計分。現實中沒有奶蛙，請不要赴約，遇到危險先離開並報警（110）。" },
        a1: { who: "", text: "你決定勸他。你要怎麼說？", ch: [["建議他全程錄音錄影，並選擇設有監視器的公共場所赴約。", "eA", 2, "建議錄影＋公共場所赴約"], ["建議他取消赴約，保留對話紀錄，透過線上管道處理糾紛。", "eB", 6, "建議取消赴約"], ["建議他找幾位朋友陪同赴約，避免獨自面對對方。", "eC", 3, "建議找朋友陪同"]] },
        e0: { end: 1, title: "未完危機", desc: "你轉身離開。後來新聞報導，他赴約時與對方爆發衝突，遭到持刀砍傷。（改編自真實事件，內容已簡化）" },
        eA: { end: 1, title: "證據不等於安全", desc: "錄音錄影及監視器有助於事後蒐證，卻無法阻止當下的暴力行為。" },
        eB: { end: 1, title: "最佳結局｜從源頭避免危機", desc: "他聽進了你的勸告，取消赴約並保留對話紀錄，避免了線下衝突。" },
        eC: { end: 1, title: "人多不代表安全", desc: "朋友陪同不一定能保障安全，甚至可能使衝突擴大。" } } },
    mrt: { no: 2, loc: "捷運站・月台區", src: SRC, start: "b0",
      know: "在公共場所遇到陌生人糾纏、質問或情緒失控時，不必說服對方，也不必證明自己沒錯。優先拉開距離，往人多、有站務人員或監視器的位置移動，向站務人員或警察求助，必要時撥 110。旁人遇到這類情況，可以主動靠近當事人、詢問是否需要協助並通知站務人員，避免與對方正面衝突。",
      n: {
        b0: { who: "", text: "月台上，一名陌生男子突然擋在你面前，質問你：「你長得像我妹妹，在我的生活裡出現你是什麼意思！」你想離開，他卻說：「那你去別車廂，我為什麼要離開？」周圍的乘客紛紛投來視線。", ch: [["「我又不認識你，為什麼是我要離開？你去別的車廂啊！」", "eA", 2, "當面爭辯"], ["拿起手機錄影，並警告對方停止行為", "eB", 6, "主動換位置"], ["拉開距離，向附近乘客及站務人員求助。", "eC", 10, "向乘客及站務人員求助"]], frog: [["奶蛙出來把他踹走", "x1", 0, "奶蛙出來把他踹走"]] },
        x1: { who: "", text: "奶蛙衝出來，一腳把他踹走！", img: "egg_mrt", snd: 1, next: "z1" },
        z1: { end: 1, egg: 1, title: "彩蛋結局｜奶蛙飛踢", desc: "這只是彩蛋，不計分。現實中請拉開距離，向站務人員或警察求助。" },
        eA: { end: 1, title: "衝突升級風險", desc: "合理維護自己的權益沒有錯，但持續爭辯可能使衝突升級。所幸其他乘客出面勸開，場面才沒有失控。" },
        eB: { end: 1, title: "保持警覺", desc: "你有危機意識，但對方可能繼續尾隨。你一邊留意身後，一邊走向站務人員的位置才安心。" },
        eC: { end: 1, title: "最佳結局｜外部協助", desc: "你兼顧了安全距離與外部協助。一位熱心的女乘客走上前站在你身旁，其他乘客也陸續靠近，男子見狀退開，站務人員隨即趕到處理。" } } },
    chat: { no: 3, loc: "街頭・公園旁", src: SRC, start: "c0",
      know: "街頭搭訕本身不一定違法，但對方明確被拒絕後仍持續糾纏、尾隨，或未經同意偷拍並公開影像，可能涉及跟蹤騷擾、妨害隱私、妨害名譽等法律責任（依個案認定）。遇到時：明確拒絕後離開，往人多或有店員的地方移動；保存截圖、影片連結、時間等證據；向平台檢舉並要求下架；必要時報警（110），或洽法律扶助基金會等單位尋求協助。",
      n: {
        c0: { who: "強森先生", text: "「哈囉～我是在做街頭搭訕實驗的，可以認識一下嗎？跟我去附近喝個飲料、聊聊天？我不會亂來啦，這是我的頻道企劃！」", ch: [["停下來，問他想做什麼", "c1", 0, "停下詢問"], ["快步往人多的地方移動", "c1b", 2, "往人多處移動"], ["跟他回家", "eHome", 0, "跟他回家"]], frog: [["介紹奶綠給他認識", "x1", 0, "介紹奶綠給他認識"]] },
        x1: { who: "強森先生", text: "「美女別走那麼快嘛 等等我 個性這麼強勢的女人不太好喔」", img: "egg_back", snd: 1, ch: [["奶綠帶著奶家人一起見強森先生", "x2", 0, "奶家人一起見強森先生"]] },
        x2: { who: "", text: "奶綠帶著奶家人一起現身，把強森先生團團圍住。", img: "egg_family", snd: 1, next: "z2" },
        z2: { end: 1, egg: 1, title: "彩蛋結局｜奶家人集合", desc: "這只是彩蛋，不計分。" },
        c1: { who: "", text: "你的拒絕沒有讓他離開，他仍一路跟著你，追問你的名字與聯絡方式……", ch: [["拗不過他，給了他 LINE", "c2", 0, "妥協給予 LINE"], ["走進附近的商店向店員求助", "c2", 3, "進入商店求助"]] },
        c2: { who: "", text: "幾天後，你發現自己被偷拍的畫面被公開在網路上，下面還有不少留言。你要怎麼處理？", ch: [["直接私訊他，要求他刪除影片", "c3", 0, "直接要求刪除影片"], ["保存證據，向平台要求下架", "c3", 2, "保存證據並要求下架"], ["向平台檢舉，之後不再與他聯絡", "eW", 3, "平台檢舉、不再聯絡"], ["保存證據並尋求法律協助", "eBest", 5, "保存證據、尋求法律協助"]] },
        c3: { who: "", text: "對方拒絕下架影片，說這只是「頻道內容」。", ch: [["封鎖對方，不再理會", "eBlock", 0, "封鎖對方"], ["循法律途徑處理", "eLaw", 2, "循法律途徑"], ["接受他用馬賽克處理影片", "eMos", 1, "接受馬賽克"]] },
        eHome: { end: 1, title: "危險結局｜跟他回家", desc: "你跟著陌生人離開了人多的地方，也失去了求助的機會。遇到糾纏時，不要獨自跟陌生人到其他地方。" },
        eBlock: { end: 1, title: "未完危機", desc: "影片仍在網路上流傳，問題沒有真正解決。" },
        eLaw: { end: 1, title: "法律維權", desc: "你選擇用法律保護自己，過程需要時間與證據，但有機會讓對方負起責任。" },
        eMos: { end: 1, title: "有限妥協", desc: "馬賽克只能降低被認出的風險，被偷拍的事實與影片仍然存在。" },
        eW: { end: 1, title: "等待處理", desc: "平台檢舉能讓影片被審查，但結果需要等待，也沒有留下可用於後續追究的證據。" },
        eBest: { end: 1, title: "最佳結局｜雙重防護", desc: "你成功脫離糾纏，並保存證據、尋求法律協助，同時保護了自己的安全與權益。" } } }
  };
  EVENTS.chat.n.c1b = { ...EVENTS.chat.n.c1, img: "follow" }; // 快步離開時，換成被尾隨的畫面
  let list, ev, node, pts, picks, stage, id, open = false, hold = null, approached = false;
  const grade = s => s >= 10 ? ["S", "#ffd54a"] : s >= 8 ? ["A", "#6fe3a0"] : s >= 6 ? ["B", "#8ecbff"] : s >= 4 ? ["C", "#ffb86b"] : ["D", "#ff8a8a"];
  const leave = () => window.exitActive && window.exitActive(); // 結束互動

  function start(eid, onClose) {
    id = eid; ev = EVENTS[eid]; pts = 0; picks = []; open = true; hold = onClose || null;
    if (document.exitPointerLock) document.exitPointerLock();
    $("#ev").classList.add("on"); $("#evLoc").textContent = "📍 " + ev.loc; $("#evTag").textContent = "EVENT 0" + ev.no;
    $("#evRes").style.display = "none"; $("#evUI").style.display = "";
    $("#evBg").dataset.src = ""; $("#evBg").style.backgroundImage = "none"; Frog.stop();
    go(ev.start);
  }
  function go(k) {
    node = ev.n[k]; if (node.end) return finish(node);
    setBg(`assets/${node.img || "event" + ev.no}.jpg`); if (node.snd) Frog.play();
    stage = 0; $("#evName").style.display = node.who ? "" : "none"; $("#evName").textContent = node.who;
    $("#evTx").textContent = node.text; $("#evTx").className = node.who ? "" : "nar"; $("#evCh").innerHTML = ""; $("#evNext").style.display = "";
  }
  function setBg(src) {
    const el = $("#evBg"); if (el.dataset.src === src) return; el.dataset.src = src; el.style.backgroundImage = "none";
    const im = new Image(); im.onload = () => { if (el.dataset.src === src) el.style.backgroundImage = `url(${src})`; }; im.src = src;
  }
  function advance() {
    if (!open || stage) return; if (node.next) return go(node.next); if (!node.ch) return;
    list = node.ch.concat((Frog.met && node.frog) || []);
    $("#evCh").innerHTML = list.map(([t], i) => `<button data-i="${i}"><b>${Keys.label("c" + (i + 1))}</b>${esc(t)}</button>`).join(""); stage = 1; $("#evNext").style.display = "none";
  }
  function choose(i) { const c = list && list[i]; if (!c || !stage) return; pts += c[2]; picks.push([c[3], c[2]]); go(c[1]); }
  function finish(n) {
    const sc = n.egg ? 0 : Math.min(10, pts), [g, col] = grade(sc);
    if (window.Crisis) Crisis.finishEvent(id, sc);
    $("#evUI").style.display = "none";
    $("#evRes").innerHTML = `<div class="rc"><div class="rh"><span>✔ 事件結束</span><span>EVENT 0${ev.no}</span></div>
      <p class="rl">你所解鎖的結局</p><h2 style="color:${col}">${esc(n.title)}</h2><p>${esc(n.desc)}</p>
      <p class="rl">危機意識評分</p><div class="rs"><b style="color:${col}">${sc}</b><span> / 10 分</span><em>${g} 級</em></div><div class="rb"><i style="width:${sc * 10}%;background:${col}"></i></div>
      <ol class="rp">${picks.map(([t, p], i) => `<li><span>${i + 1}. ${esc(t)}</span><b>+${p}</b></li>`).join("")}</ol>
      <h3>危機知識解鎖</h3><p>${esc(ev.know)}</p><small>${esc(ev.src)}</small><small>本遊戲沒有絕對的對錯，分數只代表危機意識的程度，內容僅供教育參考。</small>
      <div class="bar"><button class="btn alt" id="evAgain">重新探索其他結局</button><button class="btn" id="evDone">繼續探索城鎮</button></div></div>`;
    $("#evRes").style.display = "block"; $("#evRes").scrollTop = 0;
    $("#evAgain").onclick = () => start(id, hold); $("#evDone").onclick = close;
  }
  function close() { Frog.stop(); open = false; $("#ev").classList.remove("on"); const cb = hold; hold = null; if (cb) cb(); }

  $("#evBox").onclick = advance; $("#evCh").onclick = e => { const b = e.target.closest("button"); if (b) choose(+b.dataset.i); };
  addEventListener("keydown", e => { // 對話中：空白鍵／Enter 繼續，數字鍵選擇；其餘按鍵不傳給遊戲
    if (!open) return; e.stopImmediatePropagation();
    if (Keys.is(e, "next") || e.code === "Enter") { e.preventDefault(); advance(); }
    else { const i = [1, 2, 3, 4].findIndex(n => Keys.is(e, "c" + n)); if (i >= 0) choose(i); }
  }, true);

  // ── 把事件放進 3D 城鎮（等遊戲載入完成後再建立）──
  function setupWorld() {
    // 事件 1：長椅上看起來很普通的路人，按 F 坐到他旁邊
    const bx = -30.6, bz = -15.5, br = Math.PI / 2, legG = () => getGeo("rLeg", () => new THREE.CylinderGeometry(0.09, 0.08, 0.62, 6));
    createBench(bx, TOP_Y, bz, br); interactables.pop();
    const npc = createRig(0xe76f51, 0x34495e);
    npc.rig.position.set(bx, TOP_Y + 0.13, bz + 0.5); npc.rig.rotation.y = br; scene.add(npc.rig);
    npc.lL.position.set(-0.12, 0.58, 0.32); npc.rL.position.set(0.12, 0.58, 0.32); npc.lL.rotation.x = npc.rL.rotation.x = Math.PI / 2;
    [-0.12, 0.12].forEach(x => addMesh(npc.piv, legG(), getMat(0x34495e, 0.82, 0), x, 0.23, 0.64, 0, 0, 0, false, false));
    interactables.push({ type: "play", label: "休息座椅", pos: () => new THREE.Vector3(bx, TOP_Y, bz), exit: () => new THREE.Vector3(bx + 1.1, TOP_Y, bz),
      msg: () => { player.rig.position.set(bx, TOP_Y + 0.13, bz - 0.5); player.rig.rotation.set(0, br, 0); player.seatYaw = br; setSeated(true); start("maple", leave); return "你在長椅上坐下"; } });
    // 事件 2：捷運站入口按 F
    interactables.push({ type: "play", label: "進入捷運站", pos: () => new THREE.Vector3(-28.4, TOP_Y, 0), exit: () => new THREE.Vector3(-27.6, TOP_Y, 0),
      msg: () => { start("mrt", leave); return "🚇 你走進捷運站"; } });
    // 事件 3：頭髮中分、手拿麥克風的路人，靠近就自動觸發
    const r = createRig(0x2d2a32, 0x3b3f4a), hair = getMat(0x2a1d18, 0.8, 0), blk = getMat(0x15151a, 0.5, 0), mk = (g, m, x, y, z, rx, rz, p = r.piv) => addMesh(p, g, m, x, y, z, rx, 0, rz, false, false);
    mk(getGeo("jcap", () => new THREE.SphereGeometry(0.26, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55)), hair, 0, 1.47, -0.01, 0, 0);
    mk(getGeo("jpart", () => new THREE.BoxGeometry(0.025, 0.02, 0.4)), getMat(0xffcdb2, 0.78, 0), 0, 1.725, 0.02, 0, 0);
    [-1, 1].forEach(s => mk(getGeo("jlock", () => new THREE.BoxGeometry(0.1, 0.22, 0.36)), hair, s * 0.2, 1.52, -0.02, 0, s * 0.25));
    mk(getGeo("jmic", () => new THREE.CylinderGeometry(0.03, 0.03, 0.2, 6)), blk, 0, -0.3, 0.1, 0.8, 0, r.rA); mk(getGeo("jmic2", () => new THREE.SphereGeometry(0.05, 6, 5)), blk, 0, -0.4, 0.17, 0, 0, r.rA);
    const st = 20, nx = roadNodes[st].nb[0]; r.rig.position.copy(roadNodes[st].pos); scene.add(r.rig);
    const w = { ...r, prev: st, tgt: nx, tPos: roadNodes[nx].pos.clone(), spd: 2.4, ph: 0, fly: false, vel: new THREE.Vector3(), rec: 0, stuckT: 0, inVehicle: null, cooled: new Map(), boardCooldown: 0 };
    walkers.push(w);
    window.Spots = { maple: () => new THREE.Vector3(bx, TOP_Y, bz), mrt: () => new THREE.Vector3(-28.4, TOP_Y, 0), chat: () => w.rig.position };
    const far = new THREE.Vector3(9999, 0, 9999), spd = w.spd;
    const talk = onClose => { w.spd = 0; start("chat", () => { w.spd = spd; if (onClose) onClose(); }); };
    interactables.push({ type: "play", label: "強森先生", pos: () => approached && !w.inVehicle ? w.rig.position : far,
      exit: () => player.rig.position.clone(), msg: () => { talk(leave); return "🎤 你和強森先生搭話"; } });
    setInterval(() => {
      if (open || activeAct || (window.Police && Police.locked) || $("#intro").classList.contains("on")) return;
      const p = player.rig.position, q = w.rig.position, d = Math.hypot(p.x - q.x, p.z - q.z);
      if (approached) w.spd = d < 3.4 ? 0 : spd; // 玩家靠近時停下來等按 F
      else if (d < 2.6) { approached = true; talk(); }
    }, 250);
  }
  const iv = setInterval(() => { try { if (ready) { clearInterval(iv); setupWorld(); } } catch (e) {} }, 300);
  return { start, reset() { approached = false; } };
})();
