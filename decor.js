// お正月の飾り（富士山・初日の出・門松）。土俵の奥の外側に置くので、対戦には当たらない。
function makeNewYearDecor(THREE) {
  const decor = new THREE.Group();
  const paint = color => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 1 });
  const flat = color => new THREE.MeshBasicMaterial({ color });
  const add = (parent, geometry, material, x, y, z) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z); parent.add(m);
    return m;
  };

  // 初日の出：富士山のうしろの赤い太陽と、放射状の光
  add(decor, new THREE.CircleGeometry(0.34, 24), flat(0xe8402a), 0, 0.52, -1.95);
  for (let i = 0; i < 9; i++) {
    const a = i / 8 * Math.PI;
    const ray = add(decor, new THREE.CircleGeometry(0.42, 1, -0.07, 0.14), flat(0xffd23f),
      Math.cos(a) * 0.38, 0.52 + Math.sin(a) * 0.38, -1.96);
    ray.rotation.z = a;
  }

  // 富士山：青い山と、白い雪のぼうし
  add(decor, new THREE.CylinderGeometry(0.14, 0.72, 0.5, 10), paint(0x3d5c9e), 0, 0.25, -1.75);
  add(decor, new THREE.CylinderGeometry(0.135, 0.28, 0.13, 10), paint(0xffffff), 0, 0.44, -1.73);

  // 門松：斜めに切った 3 本の竹、松の葉、わらの土台、赤い帯
  const bamboo = paint(0x5f9e3a), cut = paint(0xe8e0a8), pine = paint(0x1f6b3a), straw = paint(0xc9a45a), red = paint(0xb8252f);
  for (const side of [-1, 1]) {
    const kadomatsu = new THREE.Group();
    [[0, 0.36, -0.01], [-0.045, 0.29, 0.02], [0.045, 0.23, 0.025]].forEach(([x, h, z]) => {
      add(kadomatsu, new THREE.CylinderGeometry(0.028, 0.028, h, 8), bamboo, x, 0.1 + h / 2, z);
      add(kadomatsu, new THREE.CylinderGeometry(0.028, 0.028, 0.012, 8), cut, x, 0.1 + h, z).rotation.x = 0.6;
    });
    for (const [x, z] of [[-0.09, 0.02], [0.09, 0.02], [-0.05, 0.07], [0.05, 0.07], [0, 0.08]])
      add(kadomatsu, new THREE.ConeGeometry(0.05, 0.13, 6), pine, x, 0.16, z);
    add(kadomatsu, new THREE.CylinderGeometry(0.09, 0.08, 0.12, 10), straw, 0, 0.06, 0.01);
    add(kadomatsu, new THREE.CylinderGeometry(0.092, 0.09, 0.025, 10), red, 0, 0.07, 0.01);
    kadomatsu.position.set(side * 0.45, 0, -0.98);
    decor.add(kadomatsu);
  }
  return decor;
}
