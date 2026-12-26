// 文字を、丸ゴシックを低い解像度で描いて拡大した「ゲーム風の荒い文字」にする。
const GameText = (() => {
  const FONT = '"M PLUS Rounded 1c", sans-serif';
  const DOT = 2; // 文字の 1 ドットを、画面の何ピクセルにするか
  const shown = new Map(); // 要素ごとの、表示中の文字と大きさ

  function draw(el) {
    const { text, size } = shown.get(el);
    const [fill, edge] = size.color === 'red' ? ['#d81f26', '#fff'] : ['#fff', '#1c2433']; // 文字の色とふちの色
    el.setAttribute('aria-label', text);
    el.textContent = '';
    if (!text) return;
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
    // size は画面上の文字の大きさ。画面の幅が狭いときは、その割合に合わせて小さくする
    const low = Math.max(8, Math.round(Math.min(size.max, innerWidth * size.vw / 100) / DOT));
    const lines = text.split('\n'), height = Math.round(low * 1.45);
    g.font = `${low}px ${FONT}`;
    canvas.width = Math.ceil(Math.max(...lines.map(l => g.measureText(l).width))) + 4;
    canvas.height = height * lines.length + 3;
    g.font = `${low}px ${FONT}`; // 大きさを変えると設定が消えるので、もう一度指定する
    g.textAlign = 'center'; g.textBaseline = 'top';
    lines.forEach((line, i) => {
      const x = canvas.width / 2, y = 2 + i * height;
      g.fillStyle = edge; // 雪の上でも読めるように、ふちを付ける
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1]]) g.fillText(line, x + dx, y + dy);
      g.fillStyle = fill;
      g.fillText(line, x, y);
    });
    canvas.style.cssText = `display:block;margin:0 auto;image-rendering:pixelated;width:${canvas.width * DOT}px;height:${canvas.height * DOT}px`;
    el.appendChild(canvas);
  }

  function set(el, text, size) {
    shown.set(el, { text, size });
    draw(el);
    // フォントの読み込みが終わったら、描き直す
    if (text && document.fonts) document.fonts.load(`16px ${FONT}`, text).then(() => { if (shown.get(el).text === text) draw(el); });
  }

  addEventListener('resize', () => shown.forEach((_, el) => draw(el)));
  return { set };
})();
