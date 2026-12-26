// 効果音。音声ファイルを使わず、ブラウザの中で音を合成する。
const Sound = (() => {
  let ctx = null, lastClang = 0;

  // スマホは、指で触れた操作の中でしか音を出し始められないので、最初のタップで呼ぶ
  function unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = ctx || new AC();
    if (ctx.state === 'suspended') ctx.resume();
  }

  // 羊の鳴き声「メェー」：のこぎり波を細かく震わせて、口の響きに近い帯域だけを通す
  function bleat(c, at) {
    const voice = c.createOscillator(), shake = c.createOscillator(), depth = c.createGain(), out = c.createGain();
    voice.type = 'sawtooth';
    voice.frequency.setValueAtTime(370, at);
    voice.frequency.linearRampToValueAtTime(320, at + 0.7);
    shake.frequency.value = 11; depth.gain.value = 22;
    shake.connect(depth).connect(voice.frequency);
    const tremble = c.createGain(), amount = c.createGain();
    tremble.gain.value = 0.7; amount.gain.value = 0.3;
    shake.connect(amount).connect(tremble.gain);
    out.gain.setValueAtTime(0.0001, at);
    out.gain.exponentialRampToValueAtTime(0.5, at + 0.05);
    out.gain.setValueAtTime(0.5, at + 0.45);
    out.gain.exponentialRampToValueAtTime(0.0001, at + 0.75);
    for (const [frequency, q] of [[800, 5], [1800, 7]]) {
      const band = c.createBiquadFilter();
      band.type = 'bandpass'; band.frequency.value = frequency; band.Q.value = q;
      voice.connect(band).connect(tremble);
    }
    tremble.connect(out).connect(c.destination);
    for (const o of [voice, shake]) { o.start(at); o.stop(at + 0.8); }
  }

  // 金属の接触音「キィン」：整数倍でない高さの音を重ねて、高い音ほど早く消す
  function clang(c, at, strength = 1) {
    const base = 520 * (0.9 + Math.random() * 0.25);
    [1, 2.76, 5.4, 8.93].forEach((ratio, i) => {
      const o = c.createOscillator(), g = c.createGain(), end = at + 0.45 / (1 + i * 0.6);
      o.type = i ? 'sine' : 'triangle';
      o.frequency.value = base * ratio;
      g.gain.setValueAtTime(0.22 * strength / (1 + i * 0.5), at);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      o.connect(g).connect(c.destination);
      o.start(at); o.stop(end);
    });
  }

  return {
    unlock, bleat, clang,
    playBleat() { if (ctx) bleat(ctx, ctx.currentTime); },
    playClang(strength) {
      if (!ctx || ctx.currentTime - lastClang < 0.08) return; // 続けてぶつかったときは、音を重ねすぎない
      lastClang = ctx.currentTime;
      clang(ctx, ctx.currentTime, strength);
    },
  };
})();
