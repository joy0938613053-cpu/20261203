def sub(f,a,b):
    s=open(f,encoding='utf-8',newline='').read()
    assert s.count(a)==1,(f,a,s.count(a))
    open(f,'w',encoding='utf-8',newline='').write(s.replace(a,b))
S='sketch.js'; L='window.Police && Police.locked'
sub(S,'for (let i = 0, n = 0; i < 900 && n < 80; i++) {','if (window.Police) Police.build();\n  for (let i = 0, n = 0; i < 900 && n < 80; i++) {')
sub(S,'updatePlayer(dt, sec);\n  if (fpv)','updatePlayer(dt, sec);\n  if (window.Police) Police.update(dt);\n  if (fpv)')
sub(S,'else if (activeAct && activeAct.v) {',f'else if ((activeAct && activeAct.v) || ({L})) {{')
sub(S,'if (!player) return;\n  if (invulnTimer',f'if (!player) return;\n  if ({L}) return;\n  if (invulnTimer')
sub(S,'v.state === "npc" && !activeAct &&',f'v.state === "npc" && !activeAct && !({L}) &&')
sub(S,'const is = id => Keys.is(e, id), alt',f'if (down && {L} && !Keys.is(e, "view")) return;\n    const is = id => Keys.is(e, id), alt')
sub(S,'o.air = new THREE.Vector3(x * 5, 13, z * 5);','{\n      o.air = new THREE.Vector3(x * 5, 13, z * 5);\n      if (v.state === "player" && window.Police) Police.alert();\n    }')
sub(S,'kicked.inVehicle = null;','if (window.Police) Police.alert();\n          kicked.inVehicle = null;')
# 原駕駛提示之後再顯示警車提示
sub(S,'原駕駛已下車！`, "rgba(230,57,70,0.92)");','原駕駛已下車！警車出動了！`, "rgba(230,57,70,0.92)");')
sub('events.js','if (open || activeAct ||',f'if (open || activeAct || ({L}) ||')
sub('features.js','stop() { snd.pause(); startBgm(); },','stop() { snd.pause(); startBgm(); }, pause() { bgm.pause(); snd.pause(); },')
sub('index.html','<script src="sketch.js"></script>','<script src="sketch.js"></script>\n  <script src="police.js"></script>')
