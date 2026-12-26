// 昔のゲーム機（プレステ 1）風の、ガビガビした見た目にする。
//  1. 低い解像度で描いて、ドットのまま拡大する
//  2. 色の段階を減らして、網目（ディザ）で混ぜる
//  3. 頂点の位置を粗い格子に合わせて、形を少しカクカク揺らす
const PSX = {
  HEIGHT: 384, // 描く画面の高さ（ドット数）。小さいほど荒い

  renderer(renderer) {
    const ratio = this.HEIGHT / window.innerHeight;
    if (Math.abs(renderer.getPixelRatio() - ratio) > 0.001) renderer.setPixelRatio(ratio);
    renderer.domElement.style.imageRendering = 'pixelated';
  },

  material(material) {
    if (material.userData.psx) return;
    material.userData.psx = true;
    material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec2 grid = vec2(132.0, 192.0);
        gl_Position.xy = floor(gl_Position.xy / gl_Position.w * grid + 0.5) / grid * gl_Position.w;`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
        vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
        vec2 a = mod(cell, 2.0), b = floor(cell / 2.0);
        float bayer = (4.0 * mod(2.0 * a.x + 3.0 * a.y, 4.0) + mod(2.0 * b.x + 3.0 * b.y, 4.0)) / 16.0;
        gl_FragColor.rgb = floor(gl_FragColor.rgb * 14.0 + bayer) / 14.0;`);
    };
    material.needsUpdate = true;
  },

  apply(object) {
    object.traverse(o => { if (o.material) this.material(o.material); });
  },
};
