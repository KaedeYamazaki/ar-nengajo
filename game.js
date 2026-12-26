// 角だけ色を濃くする。角は、ほかの部分とつながっていない、顔の左右の上にある 2 つのかたまり。
function darkenHorns(geometry) {
  const pos = geometry.attributes.position, col = geometry.attributes.color, index = geometry.index;
  if (!col || !index) return;
  const parent = new Map();
  const find = k => {
    if (!parent.has(k)) parent.set(k, k);
    while (parent.get(k) !== k) { parent.set(k, parent.get(parent.get(k))); k = parent.get(k); }
    return k;
  };
  const key = i => [pos.getX(i), pos.getY(i), pos.getZ(i)].map(v => v.toFixed(4)).join();
  for (let t = 0; t < index.count; t += 3) {
    const [a, b, c] = [0, 1, 2].map(n => find(key(index.getX(t + n))));
    parent.set(b, a); parent.set(find(c), find(a));
  }
  const parts = new Map(); // かたまりごとの、いちばん低い高さと、左右の一番外側
  for (let i = 0; i < pos.count; i++) {
    const root = find(key(i)), p = parts.get(root) || { low: Infinity, side: 0, front: Infinity };
    p.low = Math.min(p.low, pos.getY(i)); p.front = Math.min(p.front, pos.getZ(i)); p.side = Math.max(p.side, Math.abs(pos.getX(i)));
    parts.set(root, p);
  }
  let changed = 0;
  for (let i = 0; i < pos.count; i++) {
    const p = parts.get(find(key(i)));
    if (p.low > 0.98 && p.front > 0.8 && p.side > 0.45) {
      col.setXYZ(i, col.getX(i) * 0.6, col.getY(i) * 0.46, col.getZ(i) * 0.34);
      changed++;
    }
  }
  col.needsUpdate = true;
  geometry.userData.hornVertices = changed;
}

// 画面の演出と操作。場面は intro → ready → battle → result の順に進む。
AFRAME.registerComponent('hitsuji-goma', {
  init() {
    const THREE = AFRAME.THREE;
    this.preview = new URLSearchParams(location.search).has('preview');
    this.visible = this.preview;
    this.phase = 'intro';
    this.drag = null;
    this.ui = id => document.getElementById(id);

    const stage = this.stage = new THREE.Group();
    this.zoom = 3.2; // 最初は羊に寄っていて、タップすると全体まで引く
    this.introMix = 1; // 1 が最初の構図、0 がそれ以外。間はなめらかに移る
    this.focus = { x: 0, z: 0 }; // 寄るときに、画面の中央にする場所
    this.resultTime = 0;
    this.el.object3D.add(stage);

    // ローポリの雪の地面
    const geo = new THREE.CylinderGeometry(Battle.ARENA + 0.04, Battle.ARENA - 0.02, 0.09, 11, 1);
    const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xc9d9ee, flatShading: true, roughness: 1 }));
    ground.position.y = -0.047;
    stage.add(ground);
    for (let i = 0; i < 9; i++) { // ふちの雪のかたまり
      const a = i / 9 * Math.PI * 2 + 0.3, r = 0.02 + (i % 3) * 0.012;
      const lump = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), ground.material);
      lump.position.set(Math.cos(a) * (Battle.ARENA + 0.01), 0, Math.sin(a) * (Battle.ARENA + 0.01));
      stage.add(lump);
    }

    // 土俵のふちの雪だるま（雪玉 2 つと、目・鼻・ぼうし）
    const paint = color => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 1 });
    const snow = paint(0xffffff), coal = paint(0x22262b), carrot = paint(0xf08a24), hat = paint(0xa32d2d);
    this.snowmen = Battle.SNOWMEN.map(([x, z]) => {
      const man = new THREE.Group();
      const part = (g, m, px, py, pz) => { const mesh = new THREE.Mesh(g, m); mesh.position.set(px, py, pz); man.add(mesh); return mesh; };
      part(new THREE.IcosahedronGeometry(0.065, 1), snow, 0, 0.055, 0);
      part(new THREE.IcosahedronGeometry(0.045, 1), snow, 0, 0.145, 0);
      for (const side of [-1, 1]) part(new THREE.IcosahedronGeometry(0.008, 0), coal, side * 0.017, 0.158, 0.042);
      part(new THREE.ConeGeometry(0.01, 0.045, 6), carrot, 0, 0.142, 0.062).rotation.x = Math.PI / 2;
      part(new THREE.CylinderGeometry(0.024, 0.032, 0.04, 8), hat, 0, 0.2, 0);
      man.position.set(x, 0, z);
      stage.add(man);
      return man;
    });

    // ぶつかったときに飛び散る雪のかけら
    this.shards = [];
    this.shardGeo = new THREE.IcosahedronGeometry(0.018, 0);
    this.shardMat = snow;
    this.shake = 0;

    // 引っ張っている間に出す、打ち出す向きの矢印
    const arrow = this.arrow = new THREE.Group();
    const red = new THREE.MeshBasicMaterial({ color: 0xd9452f });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.008, 1), red);
    shaft.position.z = 0.5;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.11, 3), red);
    tip.rotation.x = Math.PI / 2; tip.scale.z = 0.2;
    arrow.add(shaft, tip);
    arrow.userData = { shaft, tip };
    arrow.visible = false;
    stage.add(arrow);

    stage.add(makeNewYearDecor(THREE));

    // 降る雪
    const flakes = new Float32Array(180 * 3);
    for (let i = 0; i < 180; i++) flakes.set([Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5], i * 3);
    this.snowGeo = new THREE.BufferGeometry();
    this.snowGeo.setAttribute('position', new THREE.BufferAttribute(flakes, 3));
    stage.add(new THREE.Points(this.snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.009 })));

    // 羊（0 番があなた、1〜3 番が相手）
    this.sheep = [0xffffff, 0xff9db5, 0x8fc7ff, 0xffd84d].map(color => {
      const holder = new THREE.Group(), tilt = new THREE.Group(), spinner = new THREE.Group();
      holder.add(tilt); tilt.add(spinner); stage.add(holder);
      return { holder, tilt, spinner, color };
    });
    new THREE.GLTFLoader().load('./sheep.glb', gltf => {
      gltf.scene.traverse(o => { if (o.isMesh) darkenHorns(o.geometry); }); // コピーする前に 1 回だけ色を変える
      this.sheep.forEach((s, i) => {
        const model = gltf.scene.clone(true);
        model.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.multiply(new THREE.Color(s.color)); } });
        // モデルの大きさがどうであっても、高さをそろえて足元を原点にする
        const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
        const scale = (i ? 0.19 : 0.23) / size.y;
        model.scale.setScalar(scale);
        model.position.set(-mid.x * scale, -box.min.y * scale, -mid.z * scale);
        s.spinner.add(model);
        PSX.apply(s.spinner);
      });
    }, undefined, () => { GameText.set(this.ui('message'), '羊を読み込めませんでした。\nページを開き直してください', { vw: 5.5, max: 26 }); });

    PSX.apply(stage); // ここまでに置いたもの（地面・雪だるま・飾りなど）を荒い見た目にする

    this.el.addEventListener('targetFound', () => { this.visible = true; this.render(); });
    this.el.addEventListener('targetLost', () => { this.visible = false; this.drag = null; this.render(); });
    addEventListener('pointerdown', e => this.down(e));
    addEventListener('pointermove', e => { if (this.drag) { this.drag.x = e.clientX; this.drag.y = e.clientY; } });
    addEventListener('pointerup', e => this.up(e));
    addEventListener('pointercancel', () => { this.drag = null; });
    this.ui('again').addEventListener('click', () => this.setPhase('ready'));
    this.setPhase('intro');
  },

  setPhase(phase) {
    this.phase = phase;
    this.resultTime = 0;
    this.drag = null;
    if (phase === 'intro' || phase === 'ready') {
      this.battle = null;
      this.snowmen.forEach(m => { m.visible = true; });
      this.sheep.forEach((s, i) => {
        s.holder.visible = i === 0;
        s.holder.position.set(0, 0, Battle.START);
        s.tilt.rotation.set(0, 0, 0);
        s.spinner.rotation.y = i === 0 ? -0.25 : 0; // 顔がほぼ正面を向く（少し斜めで、体も見える）
      });
    }
    this.render();
  },

  render() {
    const names = ['あなたの羊', 'ももいろの羊', 'そらいろの羊', 'きいろの羊'];
    const text = {
      intro: ['あけまして\nおめでとうございます。\n今年もよろしく\nお願いします。', '羊をタップ'],
      ready: ['', '羊を引っ張る'],
      battle: ['', ''],
      result: this.battle && this.battle.winner !== null
        ? [this.battle.winner === 0 ? 'あなたの勝ち！' : `${names[this.battle.winner]}の勝ち`, this.battle.winner === 0 ? '' : this.battle.sheep[0].out ? '場外に落ちちゃった' : 'もう一回どうぞ'] : ['', ''],
    }[this.phase];
    GameText.set(this.ui('message'), this.visible ? text[0] : '', this.phase === 'intro' ? { vw: 7.6, max: 34 } : { vw: 9.6, max: 46 });
    const won = this.phase === 'result' && this.battle && this.battle.winner === 0;
    GameText.set(this.ui('sub'), this.visible && won ? '素敵な一年でありますように' : '', { vw: 6, max: 30 });
    GameText.set(this.ui('hint'), this.visible ? text[1] : (this.preview ? '' : '年賀状にカメラを向けてね'), { vw: 6.4, max: 32 });
    GameText.set(this.ui('again'), 'もう一回', { vw: 8, max: 36, color: 'red' });
    this.ui('again').hidden = !(this.visible && this.phase === 'result');
  },

  // あなたの羊が、画面のどこに映っているか
  sheepOnScreen() {
    const p = new AFRAME.THREE.Vector3(0, 0.1, 0);
    this.sheep[0].holder.localToWorld(p);
    p.project(this.el.sceneEl.camera);
    const r = this.el.sceneEl.canvas.getBoundingClientRect();
    return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height };
  },

  down(e) {
    Sound.unlock();
    if (!this.visible || (this.phase !== 'intro' && this.phase !== 'ready')) return;
    const s = this.sheepOnScreen();
    if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > Math.max(70, innerWidth * 0.18)) return;
    if (this.phase === 'intro') this.setPhase('ready');
    else this.drag = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
  },

  up(e) {
    Sound.unlock();
    if (!this.drag) return;
    const dx = e.clientX - this.drag.x0, dy = e.clientY - this.drag.y0;
    this.drag = null;
    const power = Math.min(1, Math.hypot(dx, dy) / (innerHeight * 0.3));
    if (power < 0.15) return; // 引っ張りが短いときは、やり直し
    this.battle = Battle.createBattle(power, [-dx, -dy]); // 引っ張った向きと反対に飛ぶ
    this.sheep.forEach(s => { s.holder.visible = true; s.tilt.rotation.set(0, 0, 0); });
    this.setPhase('battle');
    Sound.playBleat();
  },

  burst({ x, y, z, size, out }) {
    if (!out) Sound.playClang(size > 1 ? 1.4 : 1); // ぶつかった音（場外に出た瞬間は鳴らさない）
    this.shake = Math.max(this.shake, 0.012 * size);
    for (let i = 0; i < 9 * size; i++) {
      const mesh = new AFRAME.THREE.Mesh(this.shardGeo, this.shardMat);
      const a = Math.random() * Math.PI * 2, v = 0.2 + Math.random() * 0.5 * size;
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(0.5 + Math.random() * size * 0.7);
      this.stage.add(mesh);
      this.shards.push({ mesh, vx: Math.cos(a) * v, vy: 0.3 + Math.random() * 0.8, vz: Math.sin(a) * v, life: 0.7 });
    }
  },

  tick(time, ms) {
    const dt = Math.min(ms, 50) / 1000;
    if (this.el.sceneEl.renderer) PSX.renderer(this.el.sceneEl.renderer);
    if (!this.visible || !dt) return; // 年賀状が映っていない間は止める
    const p = this.snowGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) - dt * (0.07 + (i % 5) * 0.012);
      if (y < 0) y += 0.8;
      p.setY(i, y);
      p.setX(i, p.getX(i) + Math.sin(time / 700 + i) * dt * 0.02);
    }
    p.needsUpdate = true;

    // 寄り引き。AR ではカメラを動かせないので、ステージの方を拡大して位置をずらす
    if (this.phase === 'result') this.resultTime += dt;
    // 決着して少し間を置いたら、勝った羊の顔に寄る
    const winner = this.phase === 'result' && this.resultTime > 1.5 ? this.battle.sheep[this.battle.winner] : null;
    const closeUp = this.phase === 'intro' || (winner && !winner.out);
    if (closeUp) {
      const to = winner ? { x: winner.x, z: winner.z } : { x: 0, z: 0 };
      const k = this.zoom < 1 ? 1 : Math.min(1, dt * 4); // 全体を映している間は、中心をすぐに移せる
      this.focus.x += (to.x - this.focus.x) * k; this.focus.z += (to.z - this.focus.z) * k;
    }
    // 勝った羊に寄る間は、手前に倒れた羊が顔を隠さないように、ほかの羊を消す
    if (winner && !winner.out) this.sheep.forEach((s, i) => { if (i !== this.battle.winner) s.holder.visible = false; });
    this.zoom += ((this.phase === 'intro' ? 3.2 : closeUp ? 2.6 : 0.77) - this.zoom) * Math.min(1, dt * 4);
    const near = Math.min(1, Math.max(0, (this.zoom - 0.77) / 1.83)); // 1 が寄り、0 が全体
    this.introMix += ((this.phase === 'intro' ? 1 : 0) - this.introMix) * Math.min(1, dt * 4);
    const mix = (a, b) => a + (b - a) * this.introMix;
    this.stage.scale.setScalar(this.zoom);
    this.stage.rotation.x = mix(-0.36 * near, -0.489); // 寄っている間は低い角度から見る。最初は地面を真横に近い角度にする
    this.stage.position.set(-this.focus.x * this.zoom * near, mix(-0.12 * this.zoom * near, -0.81), -this.focus.z * this.zoom * near);

    const me = this.sheep[0];
    this.arrow.visible = false;
    if (this.drag) { // 引っ張っている向きに、羊がのびて傾く
      const dx = this.drag.x - this.drag.x0, dy = this.drag.y - this.drag.y0;
      const k = Math.min(1, Math.hypot(dx, dy) / (innerHeight * 0.3)), len = Math.hypot(dx, dy) || 1;
      me.holder.position.set(dx / len * k * 0.14, 0, Battle.START + dy / len * k * 0.14);
      me.tilt.rotation.set(dy / len * k * 0.5, 0, -dx / len * k * 0.5);
      if (k >= 0.15) { // 矢印は、引っ張った向きの反対（進む向き）を指す。長いほど強い
        const { shaft, tip } = this.arrow.userData, length = 0.2 + k * 0.5;
        this.arrow.visible = true;
        this.arrow.position.set(me.holder.position.x, 0.012, me.holder.position.z);
        this.arrow.rotation.y = Math.atan2(-dx, -dy);
        shaft.scale.z = length; shaft.position.z = length / 2; tip.position.z = length;
      }
    } else if (this.phase === 'intro' || this.phase === 'ready') {
      me.holder.position.set(0, 0, Battle.START * (1 - this.introMix)); // 最初は土俵の中央。タップすると打ち出す位置へ下がる
      me.tilt.rotation.set(0, 0, Math.sin(time / 500) * 0.06);
    }

    this.shards = this.shards.filter(q => { // 飛び散った雪を落として、時間がたったら消す
      q.life -= dt; q.vy -= 2.6 * dt;
      q.mesh.position.x += q.vx * dt; q.mesh.position.y += q.vy * dt; q.mesh.position.z += q.vz * dt;
      if (q.life <= 0) this.stage.remove(q.mesh);
      return q.life > 0;
    });
    this.shake *= Math.max(0, 1 - 9 * dt); // ぶつかった直後は、土俵が揺れる
    this.stage.position.x += (Math.random() - 0.5) * this.shake;
    this.stage.position.y += (Math.random() - 0.5) * this.shake;

    if (!this.battle) return;
    Battle.step(this.battle, dt);
    this.battle.events.splice(0).forEach(e => this.burst(e));
    this.battle.snowmen.forEach((m, i) => { this.snowmen[i].visible = m.alive; });
    this.battle.sheep.forEach((b, i) => {
      const s = this.sheep[i];
      if (this.battle.winner === i) { // 勝った羊は、手前の中央へ歩いて出てくる
        const k = Math.min(1, dt * 3);
        b.x += (0 - b.x) * k; b.y -= b.y * k; b.z += (0.3 - b.z) * k;
      }
      if (b.out) { // 場外に飛び出した羊は、回りながら下へ落ちていく
        b.vy -= 2.6 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        s.spinner.rotation.y += 20 * dt; s.tilt.rotation.x += 14 * dt;
        s.holder.position.set(b.x, b.y, b.z);
        s.holder.visible = b.y > -1.2;
        return;
      }
      s.holder.position.set(b.x, b.y, b.z);
      if (this.battle.winner === i) { // 勝った羊は回るのをやめて、顔をこちらに向ける
        const turn = Math.atan2(Math.sin(-s.spinner.rotation.y), Math.cos(-s.spinner.rotation.y));
        s.spinner.rotation.y += turn * Math.min(1, dt * 4);
        s.tilt.rotation.set(0, 0, 0);
      } else if (b.alive) {
        const wobble = Math.max(0, 1 - b.spin / 30) * 0.45; // 回転が弱るとふらつく
        s.spinner.rotation.y += (16 + Math.max(0, b.spin) * 0.65) * dt;
        s.tilt.rotation.set(Math.sin(time / 110 + i) * wobble, 0, Math.cos(time / 110 + i) * wobble);
      } else {
        s.tilt.rotation.z += (Math.PI / 2 - s.tilt.rotation.z) * Math.min(1, dt * 8); // 倒れる
        s.tilt.rotation.x *= 1 - Math.min(1, dt * 8);
      }
    });
    if (this.phase === 'battle' && this.battle.winner !== null) this.setPhase('result');
  },
});
