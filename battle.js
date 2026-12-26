// 羊ゴマの動きと勝ち負け。画面に依存しないので、node でも動かして確かめられる。
(function (root) {
  const ARENA = 0.88;   // 雪の土俵の半径
  const RADIUS = 0.085; // 羊 1 匹の当たりの半径
  const START = 0.52;   // あなたの羊が打ち出される位置（手前側）
  const GRAVITY = 2.6;  // 吹っ飛んだ羊が落ちる速さ
  const BLAST = 2.0;    // 雪だるまに触れたときに吹き飛ぶ速さ
  const PULL = 4.8;     // 中央へ引き寄せる強さ
  const AIM_TIME = 0.6; // 打ち出した直後は、引っ張った向きへまっすぐ進む時間（この間は場外に落ちない）
  const BOOST = 18;     // 雪だるまに触れると増える回転
  const MIN_FLY = 0.8;  // 回転がどれだけ多くても、ぶつかるとこの割合では飛ぶ
  const OUT_SPEED = 1.8; // ふちに向かう速さがこれより大きいと、土俵から飛び出す

  const SNOWMAN = 0.065; // 雪だるまの当たりの半径
  // 土俵のふちの 4 か所（打ち出す位置と重ならない斜めの方向）
  const SNOWMEN = [1, 3, 5, 7].map(i => [Math.cos(i * Math.PI / 4) * (ARENA - 0.07), Math.sin(i * Math.PI / 4) * (ARENA - 0.07)]);

  // power は引っ張りの強さ（0〜1）、dir は打ち出す向き [x, z]
  function createBattle(power, dir, random = Math.random) {
    const len = Math.hypot(dir[0], dir[1]) || 1;
    const sheep = [{ x: 0, z: START, vx: dir[0] / len * (0.8 + power * 1.0), vz: dir[1] / len * (0.8 + power * 1.0), aim: AIM_TIME,
                     spin: 76 + power * 26 }];
    for (const [x, z] of [[-0.62, -0.05], [0, -0.65], [0.62, -0.05]]) {
      sheep.push({ x, z, vx: -x * 1.2 + (random() - 0.5) * 0.3, vz: -z * 1.2 + (random() - 0.5) * 0.3,
                   spin: 65 + random() * 25 });
    }
    sheep.forEach(s => { s.alive = true; s.out = false; s.y = 0; s.vy = 0; });
    const snowmen = SNOWMEN.map(([x, z]) => ({ x, z, alive: true }));
    // events は、ぶつかった場所の記録。画面の演出が読み取って空にする
    return { sheep, snowmen, events: [], winner: null, time: 0 };
  }

  function step(b, dt, random = Math.random) {
    if (b.winner !== null) return;
    b.time += dt;
    const alive = b.sheep.filter(s => s.alive);
    for (const s of alive) {
      // すり鉢のように中心へ引き寄せ、少し横にも流して円を描かせる
      const aiming = s.aim > 0;
      if (aiming) s.aim -= dt;
      else {
        s.vx += (-s.x * PULL - s.z * 0.6) * dt;
        s.vz += (-s.z * PULL + s.x * 0.6) * dt;
        s.vx *= 1 - 0.9 * dt; s.vz *= 1 - 0.9 * dt;
      }
      s.x += s.vx * dt; s.z += s.vz * dt;
      s.spin -= 5.5 * dt;
      s.vy -= GRAVITY * dt; s.y += s.vy * dt;
      if (s.y <= 0) { s.y = 0; s.vy = 0; }
      for (const m of b.snowmen) { // 雪だるまに触れると、雪だるまは砕け、羊は吹き飛ぶ
        if (!m.alive || s.y > 0.2 || Math.hypot(s.x - m.x, s.z - m.z) >= RADIUS + SNOWMAN) continue;
        m.alive = false;
        s.aim = 0;
        const a = Math.atan2(s.z - m.z, s.x - m.x) + (random() - 0.5) * 2;
        s.vx = Math.cos(a) * BLAST; s.vz = Math.sin(a) * BLAST; s.vy = 1.3; s.y = Math.max(s.y, 0.01); s.spin += BOOST; // 回転が増えて勢いづく
        b.events.push({ x: m.x, y: 0.1, z: m.z, size: 2 });
      }
      const d = Math.hypot(s.x, s.z), max = ARENA - RADIUS;
      if (d > ARENA && !aiming) { // 場外に出たら負け。大きく空へ吹っ飛ばす
        s.alive = false; s.out = true; b.hit = true;
        const boost = Math.max(2.2, Math.hypot(s.vx, s.vz) * 1.6) / (Math.hypot(s.vx, s.vz) || 1);
        s.vx *= boost; s.vz *= boost; s.vy = 2.4;
        b.events.push({ x: s.x, y: 0.1, z: s.z, size: 3, out: true });
        continue;
      }
      if (d > max) {
        const nx = s.x / d, nz = s.z / d, v = s.vx * nx + s.vz * nz;
        if (v > 0 && (v < OUT_SPEED || aiming)) { // 勢いが弱ければ、ふちで跳ね返る
          s.x = nx * max; s.z = nz * max;
          s.vx -= 1.8 * v * nx; s.vz -= 1.8 * v * nz; s.spin -= 0.6;
        }
      }
    }
    for (let i = alive.length - 1; i >= 0; i--) if (!alive[i].alive) alive.splice(i, 1);
    for (let i = 0; i < alive.length; i++) {
      for (let j = i + 1; j < alive.length; j++) {
        const p = alive[i], q = alive[j];
        const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
        if (d >= RADIUS * 2 || d === 0 || Math.abs(p.y - q.y) > RADIUS) continue; // 頭の上を飛んでいる間は当たらない
        const nx = dx / d, nz = dz / d, push = (RADIUS * 2 - d) / 2;
        p.x -= nx * push; p.z -= nz * push; q.x += nx * push; q.z += nz * push;
        p.aim = q.aim = 0; // ぶつかったら、まっすぐ進む時間は終わり
        const closing = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz;
        if (closing <= 0) continue;
        const kick = closing * 1.3 + 0.85; // ぶつかると大きく吹っ飛ばす
        // 回転の弱い方ほど大きく飛ぶ（相手の回転の 2 乗に比例して分け合う。同じ回転なら 1 と 1）
        const power = p.spin * p.spin + q.spin * q.spin || 1;
        const wp = Math.max(MIN_FLY, 2 * q.spin * q.spin / power), wq = Math.max(MIN_FLY, 2 * p.spin * p.spin / power);
        p.vx -= kick * wp * nx; p.vz -= kick * wp * nz; q.vx += kick * wq * nx; q.vz += kick * wq * nz;
        // 回転の弱い羊ほど、高く跳ね上がる
      p.vy = 0.5 + 0.8 * q.spin / (p.spin + q.spin); q.vy = 0.5 + 0.8 * p.spin / (p.spin + q.spin);
      // 回転の弱い羊ほど、多く回転を失う
        const total = p.spin + q.spin, loss = 1 + closing * 1.6;
        const lp = loss * q.spin / total, lq = loss * p.spin / total;
        p.spin -= lp; q.spin -= lq; b.hit = true;
        b.events.push({ x: (p.x + q.x) / 2, y: 0.1 + p.y, z: (p.z + q.z) / 2, size: 1 });
      }
    }
    const strongest = (alive.length ? alive : b.sheep).reduce((a, c) => (c.spin > a.spin ? c : a));
    for (const s of alive) if (s.spin <= 0) s.alive = false;
    const left = b.sheep.filter(s => s.alive);
    if (left.length <= 1) b.winner = b.sheep.indexOf(left[0] || strongest);
  }

  const api = { createBattle, step, ARENA, RADIUS, START, SNOWMEN };
  if (typeof module !== 'undefined') module.exports = api; else root.Battle = api;
})(this);
