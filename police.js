// 警察追捕系統：搶車／撞車 → 出動 → 逮捕 → 帶回警局 → 播放影片
window.Police = (() => {
  const CAR_SPD = 6.6, CHASE_SEC = 15; // 警車速度（同路上一般汽車）、追捕秒數
  const H = { x: 36, z: 23 }, N = { x: 0, z: 1 }; // 警局前的道路點、道路往警局的方向
  const at = d => ({ x: H.x + N.x * d, z: H.z + N.z * d });
  const DOOR = at(9.9), HOME = { ...H, v: false }, HOME_HEAD = Math.atan2(N.z, -N.x), BLUE = 0x1d4ed8;
  const $ = s => document.querySelector(s);
  let mode = null, time = 0, car = null, cop = null, prisoner = null, out = false, P = { ...H }, head = 0;
  const locked = () => ["escort", "ride", "door", "video"].includes(mode);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const box = (p, w, h, d, c, x, y, z) => addMesh(p, getGeo(`po${w}_${h}_${d}`, () => new THREE.BoxGeometry(w, h, d)), getMat(c), x, y, z);
  const hat = (p, y) => { box(p, 0.5, 0.07, 0.58, 0x0b1f4d, 0, y, 0.05); box(p, 0.4, 0.2, 0.4, 0x0b1f4d, 0, y + 0.12, 0); };

  function spawn() {
    car = createVehicleMesh("car", 0xf8f9fa);
    car.seat.userData.torso.material = getMat(BLUE, 0.8, 0); hat(car.seat, 1.34);
    box(car.mesh, 1.63, 0.18, 3.03, BLUE, 0, 0.55, 0);
    box(car.mesh, 0.55, 0.18, 0.3, 0xff3040, -0.3, 1.31, -0.5); box(car.mesh, 0.55, 0.18, 0.3, 0x2b6cff, 0.3, 1.31, -0.5);
    prisoner = box(car.mesh, 0.36, 0.34, 0.34, 0xb9f02f, 0, 1.05, -0.75); prisoner.visible = false;
    cop = createRig(BLUE, 0x1d3a8a); cop.lA.material = cop.rA.material = getMat(BLUE, 0.8, 0); hat(cop.piv, 1.64);
    cop.rig.visible = false; cop.ph = 0; out = false;
    P = { ...H }; head = HOME_HEAD;
    const s = at(2.7); car.mesh.position.set(s.x, TOP_Y, s.z); car.mesh.rotation.y = head;
    scene.add(car.mesh, cop.rig);
  }

  // ── 道路行駛 ──
  const near = v => RD.reduce((a, c) => Math.abs(c - v) < Math.abs(a - v) ? c : a);
  const clamp = v => _constrain(v, -66, 66);
  const snap = (x, z) => Math.abs(x - near(x)) < Math.abs(z - near(z)) ? { x: near(x), z: clamp(z), v: true } : { x: clamp(x), z: near(z), v: false };
  function waypoint(t) {
    const onV = RD.includes(P.x), onH = RD.includes(P.z), k = t.v ? "x" : "z", o = t.v ? "z" : "x";
    if (P[k] === t[k]) return t;
    if (t.v ? onH : onV) return { [k]: t[k], [o]: P[o] };
    return { [k]: P[k], [o]: near((P[o] + t[o]) / 2) };
  }
  function drive(t, dt) {
    const w = waypoint(t), dx = w.x - P.x, dz = w.z - P.z, d = Math.abs(dx) + Math.abs(dz), step = CAR_SPD * dt;
    if (d > 0.001) {
      head = Math.atan2(Math.sign(dx), Math.sign(dz));
      if (step >= d) { P.x = w.x; P.z = w.z; } else { P.x += Math.sign(dx) * step; P.z += Math.sign(dz) * step; }
    }
    return dist(P, t) < 0.1;
  }
  function place(off, dt) { // off：離道路中線距離（1.75 行駛車道、2.7 路旁）
    const p = car.mesh.position, k = Math.min(1, dt * 8);
    p.x += (P.x - Math.cos(head) * off - p.x) * k; p.z += (P.z + Math.sin(head) * off - p.z) * k;
    car.mesh.rotation.y = head;
  }

  // ── 警員與主角走路 ──
  const side = () => ({ x: car.mesh.position.x - Math.cos(head) * 1.5, z: car.mesh.position.z + Math.sin(head) * 1.5 });
  function swing(r, dt) { r.ph += dt * 14; const s = Math.sin(r.ph) * 0.65; r.lL.rotation.x = s; r.rL.rotation.x = -s; }
  function walk(t, dt) {
    const p = cop.rig.position;
    if (dist(p, t) < 0.5) { cop.lL.rotation.x = cop.rL.rotation.x = 0; return true; }
    const a = Math.atan2(t.x - p.x, t.z - p.z), step = Math.min(player.spd * dt, dist(p, t));
    let moved = false;
    for (const off of [0, 0.7, -0.7, 1.35, -1.35]) {
      const x = p.x + Math.sin(a + off) * step, z = p.z + Math.cos(a + off) * step;
      if (cop.ghost > 0 || walkable(x, z, 0.3)) { p.x = x; p.z = z; moved = true; break; }
    }
    cop.ghost = Math.max(0, (cop.ghost || 0) - dt);
    cop.stuck = (cop.stuck || 0) + (moved ? 0 : dt);
    if (cop.stuck > 0.4) { cop.ghost = 1.2; cop.stuck = 0; }
    cop.rig.rotation.y = a; swing(cop, dt); return false;
  }
  function follow(dt) {
    const p = player.rig.position, q = cop.rig.position, d = dist(p, q);
    p.y = TOP_Y; player.rig.visible = showMe();
    if (d <= 0.9) { player.lL.rotation.x = player.rL.rotation.x = 0; return; }
    const step = Math.min(player.spd * dt, d - 0.9);
    p.x += (q.x - p.x) / d * step; p.z += (q.z - p.z) / d * step;
    player.rig.rotation.set(0, Math.atan2(q.x - p.x, q.z - p.z), 0); swing(player, dt);
  }
  function getOut() { const s = side(); cop.rig.position.set(s.x, TOP_Y, s.z); cop.rig.visible = out = true; }
  function getIn() { cop.rig.visible = out = false; }

  // ── 劇情流程 ──
  function alert() {
    if (locked() || window.menuMode) return; // 一次只有一輛警車、一名警員
    if (!car) spawn();
    mode = "chase"; time = CHASE_SEC; // 重新計時，不疊加
    toast("🚓 警車出動！快逃！", "rgba(29,99,184,0.94)");
  }
  function arrest() {
    window.exitActive(); mode = "escort";
    faintTimer = invulnTimer = 0; nearAct = null;
    player.piv.rotation.set(0, 0, 0); player.rig.rotation.set(0, 0, 0); setSeated(false);
    for (const k in keys) keys[k] = false;
    toast("👮 你被逮捕了！"); syncHUD();
  }
  function video() {
    mode = "video";
    player.rig.position.set(DOOR.x, TOP_Y, DOOR.z); player.rig.rotation.set(0, 0, 0);
    cop.rig.position.set(DOOR.x + 1.2, TOP_Y, DOOR.z);
    if (document.exitPointerLock) document.exitPointerLock();
    Frog.pause();
    $("#cut").innerHTML = `<video src="assets/arrest.mp4" playsinline></video>`; $("#cut").style.display = "block";
    const v = $("#cut video"); v.onended = v.onerror = () => { if (mode === "video") clear(); };
    v.play().catch(() => { v.muted = true; v.play().catch(clear); });
  }
  function clear() { // 警車與警員消失，主角恢復自由
    mode = null;
    if (car) scene.remove(car.mesh, cop.rig);
    car = cop = null;
    if ($("#cut video[src*=arrest]")) { $("#cut").innerHTML = ""; $("#cut").style.display = "none"; Frog.stop(); }
    for (const k in keys) keys[k] = false;
    player.rig.visible = showMe(); syncHUD();
  }

  function update(dt) {
    if (!mode) return;
    if (window.menuMode) return clear();
    // 介面、對話、小遊戲開著時暫停追捕
    if ($("#intro").classList.contains("on") || $("#ev").classList.contains("on") || $("#story")?.style.display === "block" || activeAct?.type === "play") return;
    const p = player.rig.position;
    if (mode === "chase") {
      if ((time -= dt) <= 0) { mode = "leave"; return toast("😮‍💨 甩掉警察了！", "rgba(19,115,51,0.94)"); }
      const t = snap(p.x, p.z);
      if (!out) {
        const arrived = drive(t, dt); place(1.75, dt);
        if (arrived || dist(car.mesh.position, p) < 7) getOut();
      } else {
        place(2.7, dt);
        if (dist(t, P) > 16) { if (walk(side(), dt)) getIn(); } // 主角跑遠了，回車上追
        else {
          walk(p, dt);
          if (dist(cop.rig.position, p) < (activeAct ? 2.4 : 1.2) && p.y < TOP_Y + 2) arrest();
        }
      }
    } else if (mode === "leave") {
      if (out) { place(2.7, dt); if (walk(side(), dt)) getIn(); }
      else if (drive(HOME, dt)) clear();
      else place(1.75, dt);
    } else if (mode === "escort") {
      place(2.7, dt);
      const there = walk(side(), dt); follow(dt);
      if (there && dist(p, cop.rig.position) < 1.3) { getIn(); player.rig.visible = false; prisoner.visible = true; mode = "ride"; }
    } else if (mode === "ride") {
      const arrived = drive(HOME, dt);
      if (arrived) head = HOME_HEAD;
      place(arrived ? 2.7 : 1.75, dt);
      p.copy(car.mesh.position); player.rig.visible = false;
      if (arrived && dist(p, at(2.7)) < 0.2) {
        prisoner.visible = false; getOut();
        p.copy(cop.rig.position); player.rig.visible = showMe(); mode = "door"; yawDeg = 180; updateCamera(); // 鏡頭轉到警局正門
      }
    } else if (mode === "door") {
      const there = walk(DOOR, dt); follow(dt);
      if (there && dist(p, DOOR) < 1.8) video();
    }
  }
  addEventListener("keydown", e => { if (mode === "video") { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  return { alert, update, get locked() { return locked(); } };
})();
