/* Geração de circuitos: traçado, pista, túneis, pontes, cenário e público. */
(() => {
  const T = THREE, rand = (a, b) => a + Math.random() * (b - a);
  const HALF = 7.5;

  function canvasTex(w, h, draw, repeat = true) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    draw(cv.getContext('2d'), w, h);
    const t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; t.anisotropy = 8;
    if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  }

  const speckle = (g, w, h, base, n, shades) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { g.fillStyle = shades[i % shades.length]; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  };

  class Track {
    constructor(scene, def, mirror) {
      this.def = def; this.scene = scene; this.half = HALF;
      const pts = def.pts.map(p => new T.Vector3((mirror ? -p[0] : p[0]) * 1.2, 0, p[1] * 1.2));
      const curve = new T.CatmullRomCurve3(pts, true, 'centripetal');
      const length = curve.getLength(), n = Math.round(length / 3);
      const raw = curve.getSpacedPoints(n); raw.pop();
      this.n = raw.length; this.length = length; this.step = length / this.n;
      const [amp, freq] = def.hills;
      this.samples = raw.map((p, i) => {
        const u = i / this.n;
        p.y = amp * (1 - Math.cos(u * freq * Math.PI * 2)) / 2;
        return { x: p.x, y: p.y, z: p.z, s: i * this.step, u };
      });
      this.samples.forEach((p, i) => {
        const a = this.at(i - 1), b = this.at(i + 1), dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
        p.tx = dx / l; p.tz = dz / l; p.rx = -p.tz; p.rz = p.tx;
        p.ang = Math.atan2(p.tx, p.tz); p.slope = (b.y - a.y) / l;
      });
      this.samples.forEach((p, i) => {
        let d = this.at(i + 3).ang - this.at(i - 3).ang;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        p.k = d / (6 * this.step);
        p.tunnel = this.inRange(p.u, def.tunnels); p.bridge = this.inRange(p.u, def.bridges);
        p.limit = p.tunnel || p.bridge ? HALF + 1 : HALF + 3.6;
      });
      this.coarse = this.samples.filter((_, i) => i % 3 === 0);
      this.obstacles = []; this.spectators = null;
      this.build();
    }

    inRange(u, ranges) { return !!ranges && ranges.some(r => u >= r[0] && u <= r[1]); }
    at(i) { return this.samples[((i % this.n) + this.n) % this.n]; }

    /* Posição no mundo a partir de (distância s, deslocamento lateral d). */
    frame(s, d) {
      const f = (((s % this.length) + this.length) % this.length) / this.step;
      const i = Math.floor(f), t = f - i, a = this.at(i), b = this.at(i + 1);
      let da = b.ang - a.ang; da = Math.atan2(Math.sin(da), Math.cos(da));
      return {
        x: a.x + (b.x - a.x) * t + (a.rx + (b.rx - a.rx) * t) * d,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t + (a.rz + (b.rz - a.rz) * t) * d,
        ang: a.ang + da * t, slope: a.slope, k: a.k, i, p: a
      };
    }

    /* Projeta um ponto no traçado, buscando perto do índice anterior. */
    project(x, z, hint) {
      let best = hint, bd = Infinity;
      for (let j = hint - 10; j <= hint + 10; j++) {
        const p = this.at(j), d = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d < bd) { bd = d; best = j; }
      }
      const i = ((best % this.n) + this.n) % this.n, p = this.samples[i];
      const along = (x - p.x) * p.tx + (z - p.z) * p.tz;
      return { i, p, s: p.s + along, d: (x - p.x) * p.rx + (z - p.z) * p.rz, y: p.y + p.slope * along };
    }

    distToRoad(x, z) {
      let m = Infinity;
      for (const p of this.coarse) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < m) m = d; }
      return Math.sqrt(m);
    }

    /* Faixa de triângulos ao longo do traçado entre duas bordas (deslocamento, altura). */
    ribbon(a, b, material, vLen, filter) {
      const pos = [], uv = [], idx = [];
      let v = 0;
      for (let i = 0; i < this.n; i++) {
        const p = this.at(i), q = this.at(i + 1);
        if (filter && !filter(p, i)) continue;
        [p, q].forEach((s, k) => {
          [a, b].forEach((edge, j) => {
            const off = edge[0], y = typeof edge[1] === 'function' ? edge[1](s) : s.y + edge[1];
            pos.push(s.x + s.rx * off, y, s.z + s.rz * off);
            uv.push(j, (i + k) * this.step / vLen);
          });
        });
        idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); v += 4;
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      const m = new T.Mesh(g, material); m.receiveShadow = true; this.scene.add(m);
      return m;
    }

    lambert(color, extra) { return new T.MeshLambertMaterial(Object.assign({ color, side: T.DoubleSide }, extra)); }

    build() {
      const def = this.def, sc = this.scene;
      const groundTex = canvasTex(256, 256, (g, w, h) => speckle(g, w, h, '#ddd', 2500, ['#fff', '#bbb', '#ccc']));
      groundTex.repeat.set(160, 160);
      const ground = new T.Mesh(new T.PlaneGeometry(2400, 2400), this.lambert(def.ground, { map: groundTex }));
      ground.rotation.x = -Math.PI / 2; ground.position.set(200, -.25, 100); ground.receiveShadow = true; sc.add(ground);

      const road = canvasTex(256, 256, (g, w, h) => {
        speckle(g, w, h, '#4a4d55', 4000, ['#55585f', '#3f4249', '#5f626a']);
        g.fillStyle = '#f2f2f2'; g.fillRect(6, 0, 5, h); g.fillRect(w - 11, 0, 5, h);
        g.fillRect(w / 3 - 2, 0, 3, h * .45); g.fillRect(w * 2 / 3 - 2, 0, 3, h * .45);
      });
      this.roadMat = new T.MeshStandardMaterial({ map: road, roughness: .85, metalness: 0, side: T.DoubleSide });
      this.ribbon([-HALF, .02], [HALF, .02], this.roadMat, 12);
      const kerb = canvasTex(8, 64, (g, w, h) => { g.fillStyle = '#e8132e'; g.fillRect(0, 0, w, h / 2); g.fillStyle = '#fff'; g.fillRect(0, h / 2, w, h / 2); });
      const kerbMat = this.lambert(0xffffff, { map: kerb });
      this.ribbon([-HALF - .9, .05], [-HALF, .05], kerbMat, 6);
      this.ribbon([HALF, .05], [HALF + .9, .05], kerbMat, 6);
      const verge = this.lambert(new T.Color(def.ground).multiplyScalar(.8));
      [-1, 1].forEach(s => {
        this.ribbon([s * (HALF + .9), 0], [s * (HALF + 3.8), -.02], verge, 8, p => !p.bridge);
        // talude até o nível do solo
        this.ribbon([s * (HALF + 3.8), -.02], [s * (HALF + 20), () => -.22], this.lambert(def.ground), 8, p => !p.bridge && p.y > .05);
      });

      const rail = canvasTex(64, 64, (g, w, h) => {
        if (def.scenery === 'city' || def.scenery === 'finale') {
          g.fillStyle = '#10122a'; g.fillRect(0, 0, w, h); g.fillStyle = '#19e3ff'; g.fillRect(0, 6, w, 8); g.fillStyle = '#ff2d9b'; g.fillRect(0, 40, w / 2, 6);
        } else { g.fillStyle = '#c8ced6'; g.fillRect(0, 0, w, h); g.fillStyle = '#7b828c'; g.fillRect(0, 26, w, 12); g.fillStyle = '#e8132e'; g.fillRect(0, 0, w / 2, 10); }
      });
      const railMat = def.scenery === 'city' || def.scenery === 'finale'
        ? new T.MeshBasicMaterial({ map: rail, side: T.DoubleSide }) : this.lambert(0xffffff, { map: rail });
      [-1, 1].forEach(s => this.samples.length && this.ribbonWall(s, railMat));

      this.buildTunnels(); this.buildBridges(); this.buildStart(); this.buildProps();
      this.buildScenery(); this.buildCrowd(); this.buildObstacles();
    }

    ribbonWall(side, material) {
      const pos = [], uv = [], idx = [];
      let v = 0;
      for (let i = 0; i < this.n; i++) {
        const p = this.at(i), q = this.at(i + 1);
        [p, q].forEach((s, k) => {
          const off = side * (s.limit + 1.05);
          pos.push(s.x + s.rx * off, s.y, s.z + s.rz * off, s.x + s.rx * off, s.y + .95, s.z + s.rz * off);
          uv.push((i + k) * this.step / 4, 0, (i + k) * this.step / 4, 1);
        });
        idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); v += 4;
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      this.scene.add(new T.Mesh(g, material));
    }

    place(mesh, s, d, y = 0) {
      const f = this.frame(s, d);
      mesh.position.set(f.x, f.y + y, f.z); mesh.rotation.y = f.ang;
      this.scene.add(mesh);
      return mesh;
    }

    buildTunnels() {
      if (!this.def.tunnels) return;
      const mat = this.lambert(0x5a5f6b, { emissive: 0x15161c }), lamp = new T.MeshBasicMaterial({ color: 0xffd27a });
      const r = HALF + 2.3, arch = [];
      for (let k = 0; k <= 8; k++) { const a = k / 8 * Math.PI; arch.push([-Math.cos(a) * r, .1 + Math.sin(a) * 7]); }
      for (let k = 0; k < 8; k++) this.ribbon(arch[k], arch[k + 1], mat, 6, p => p.tunnel).receiveShadow = false;
      const lampGeo = new T.BoxGeometry(.5, .12, 2.2), portal = new T.TorusGeometry(r, .9, 6, 20, Math.PI);
      this.samples.forEach((p, i) => {
        if (!p.tunnel) return;
        if (i % 4 === 0) [-3, 3].forEach(d => this.place(new T.Mesh(lampGeo, lamp), p.s, d, 6.4));
        if (!this.at(i - 1).tunnel || !this.at(i + 1).tunnel) {
          const m = this.place(new T.Mesh(portal, this.lambert(0x8a7f70)), p.s, 0, .1); m.scale.y = 7 / r;
        }
      });
    }

    buildBridges() {
      if (!this.def.bridges) return;
      const water = this.lambert(0x1673a8, { emissive: 0x06283d }), steel = this.lambert(0xd8402f), pillar = this.lambert(0x9aa0a8);
      this.ribbon([-24, () => -.12], [24, () => -.12], water, 20, p => p.bridge);
      this.ribbon([-HALF - 2.3, -.05], [HALF + 2.3, -.05], pillar, 8, p => p.bridge);
      this.def.bridges.forEach(([u0, u1]) => {
        const s0 = u0 * this.length, s1 = u1 * this.length;
        for (let s = s0 + 10; s < s1; s += 24) {
          const f = this.frame(s, 0);
          [-1, 1].forEach(side => this.place(new T.Mesh(new T.BoxGeometry(1.4, f.y + .4, 1.4), pillar), s, side * (HALF + 1.6), -f.y / 2 - .2));
        }
        [s0 + (s1 - s0) * .25, s0 + (s1 - s0) * .75].forEach(s => {
          [-1, 1].forEach(side => this.place(new T.Mesh(new T.BoxGeometry(1.2, 22, 1.2), steel), s, side * (HALF + 2.8), 11));
          this.place(new T.Mesh(new T.BoxGeometry((HALF + 2.8) * 2, 1, 1), steel), s, 0, 20);
        });
        for (let s = s0; s < s1; s += 6) {
          const k = (s - s0) / (s1 - s0), h = 6 + 15 * Math.abs(Math.sin((k * 2 - .5) * Math.PI / 1.0));
          [-1, 1].forEach(side => this.place(new T.Mesh(new T.BoxGeometry(.12, h * .7, .12), steel), s, side * (HALF + 2.8), h * .35));
        }
      });
    }

    buildStart() {
      const check = canvasTex(128, 32, (g) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 8, y * 8, 8, 8); } }, false);
      const line = new T.Mesh(new T.PlaneGeometry(HALF * 2, 3), new T.MeshBasicMaterial({ map: check, polygonOffset: true, polygonOffsetFactor: -4 }));
      line.rotation.x = -Math.PI / 2;
      const holder = new T.Group(); holder.add(line); this.place(holder, 0, 0, .06);
      const gantry = new T.Group(), metal = this.lambert(0x232838);
      [-1, 1].forEach(s => { const p = new T.Mesh(new T.BoxGeometry(.7, 7.5, .7), metal); p.position.set(s * (HALF + 2), 3.75, 0); gantry.add(p); });
      const sign = canvasTex(1024, 128, (g, w, h) => {
        g.fillStyle = '#0b0e1c'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff2d55'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
        g.fillStyle = '#ffd60a'; g.font = 'italic 900 60px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TOP GEAR RACING CHAMPIONSHIP', w / 2, h / 2, w - 40);
      }, false);
      const face = new T.MeshBasicMaterial({ map: sign });
      [-1, 1].forEach(s => { const b = new T.Mesh(new T.PlaneGeometry((HALF + 2) * 2, 2), face); b.position.set(0, 7, s * .36); if (s < 0) b.rotation.y = Math.PI; gantry.add(b); });
      this.place(gantry, 4, 0);
      // checkpoints
      const cp = new T.MeshBasicMaterial({ color: 0x19e3ff });
      [.25, .5, .75].forEach(u => {
        const p = this.frame(u * this.length, 0).p;
        [-1, 1].forEach(s => this.place(new T.Mesh(new T.CylinderGeometry(.18, .18, 4, 6), cp), u * this.length, s * (p.limit + .5), 2));
      });
    }

    buildProps() {
      const brands = [['NITROMAX', '#0a2a6b', '#19e3ff'], ['VOLTA OIL', '#111', '#ffd60a'], ['TURBINA COLA', '#a80f2a', '#fff'], ['APEX TYRES', '#f4f4f4', '#111'], ['RAIO ENERGY', '#1c6b2a', '#ffe600']];
      const mats = brands.map(([t, bg, fg]) => new T.MeshBasicMaterial({ side: T.DoubleSide, map: canvasTex(512, 128, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = 'italic 900 68px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h / 2, w - 30); }, false) }));
      const board = new T.PlaneGeometry(10, 2.5), arrow = new T.PlaneGeometry(2.4, 1.4);
      const arrowTex = dir => new T.MeshBasicMaterial({ side: T.DoubleSide, map: canvasTex(128, 76, (g) => { g.fillStyle = '#ffd60a'; g.fillRect(0, 0, 128, 76); g.fillStyle = '#111'; g.font = '900 64px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(dir, 64, 40); }, false) });
      const left = arrowTex('«'), right = arrowTex('»');
      let lastArrow = -99;
      this.samples.forEach((p, i) => {
        if (p.tunnel || p.bridge) return;
        if (i % 47 === 20) {
          const side = i % 94 === 20 ? 1 : -1, m = new T.Mesh(board, mats[i % mats.length]);
          this.place(m, p.s, side * (HALF + 6.5), 3); m.rotation.y += side * Math.PI / 2;
        }
        if (Math.abs(p.k) > .012 && i - lastArrow > 9) {
          lastArrow = i;
          const m = new T.Mesh(arrow, p.k < 0 ? right : left);
          this.place(m, p.s, (p.k < 0 ? -1 : 1) * (p.limit + 1.2), 1.9); m.rotation.y += Math.PI;
        }
      });
    }

    /* Espalha instâncias longe da pista. parts = [geometria, material, altura, deslocamento x] */
    scatter(count, parts, minD, maxD, scale = [.8, 1.3], tint) {
      const meshes = parts.map(p => new T.InstancedMesh(p[0], p[1], count));
      const o = new T.Object3D(), col = new T.Color();
      let placed = 0, tries = 0;
      while (placed < count && tries++ < count * 8) {
        const p = this.at(Math.floor(Math.random() * this.n)), side = Math.random() < .5 ? -1 : 1, off = rand(minD, maxD) * side;
        const x = p.x + p.rx * off, z = p.z + p.rz * off;
        if (p.bridge || this.distToRoad(x, z) < minD - 1) continue;
        if (this.def.sea && this.isSea(x)) continue;
        const s = rand(scale[0], scale[1]), rot = Math.random() * Math.PI * 2;
        const near = Math.abs(off) < HALF + 20 && p.y > .05 ? p.y * (1 - (Math.abs(off) - HALF - 3.8) / 16.2) : 0;
        parts.forEach((part, k) => {
          o.position.set(x, part[2] * s + Math.max(0, near) - .25, z); o.rotation.set(0, rot, 0); o.scale.setScalar(s); o.updateMatrix();
          meshes[k].setMatrixAt(placed, o.matrix);
          if (tint && k === 0) meshes[k].setColorAt(placed, col.set(tint[placed % tint.length]));
        });
        placed++;
      }
      meshes.forEach(m => { m.count = placed; m.frustumCulled = false; this.scene.add(m); });
    }

    isSea(x) { return this.seaEdge !== undefined && x < this.seaEdge; }

    buildScenery() {
      const def = this.def, L = c => this.lambert(c), type = def.scenery;
      const xs = this.samples.map(p => p.x), zs = this.samples.map(p => p.z);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
      if (def.sea) {
        this.seaEdge = Math.min(...xs) - 32;
        const sea = new T.Mesh(new T.PlaneGeometry(900, 2400), new T.MeshStandardMaterial({ color: 0x1286b5, roughness: .15, metalness: .5 }));
        sea.rotation.x = -Math.PI / 2; sea.position.set(this.seaEdge - 450, -.18, cz); this.scene.add(sea);
      }
      const trunk = new T.CylinderGeometry(.18, .3, 5, 6), fronds = new T.ConeGeometry(2.6, 1.1, 7);
      const pineA = new T.ConeGeometry(2.1, 4.5, 7), stem = new T.CylinderGeometry(.3, .4, 2, 6);
      const crown = new T.IcosahedronGeometry(2.2, 0), rock = new T.DodecahedronGeometry(1.6, 0);
      const palms = n => this.scatter(n, [[trunk, L(0x8a6238), 2.5], [fronds, L(0x1f9e4a), 5.3]], 15, 55);
      const pines = (n, c, a = 14, b = 80) => this.scatter(n, [[pineA, L(c), 3.8], [stem, L(0x5a3a20), 1]], a, b);
      const trees = (n, c) => this.scatter(n, [[crown, L(0xffffff), 3.4], [stem, L(0x5a3a20), 1]], 14, 70, [.7, 1.4], c);
      const rocks = (n, c) => this.scatter(n, [[rock, L(c), .8]], 14, 90, [.5, 2.4]);

      // montanhas no horizonte, sempre fora da área da pista
      const reach = Math.max(...this.samples.map(p => Math.hypot(p.x - cx, p.z - cz)));
      const ring = (color, hMin, hMax, snow) => {
        for (let i = 0; i < 34; i++) {
          const a = i / 34 * Math.PI * 2, h = rand(hMin, hMax), r = reach + h * 1.3 + rand(50, 140), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
          if (def.sea && x < this.seaEdge - 30) continue;
          const m = new T.Mesh(new T.ConeGeometry(h * 1.3, h, 7), L(color)); m.position.set(x, h / 2 - 3, z); m.rotation.y = a; this.scene.add(m);
          if (snow) { const s = new T.Mesh(new T.ConeGeometry(h * .46, h * .35, 7), L(0xf5f9ff)); s.position.set(x, h * .83 - 2.6, z); s.rotation.y = a; this.scene.add(s); }
        }
      };

      if (type === 'palm') { palms(170); rocks(50, 0x9a8a70); trees(40, [0x2aa84f, 0x46b83a]); ring(0x3f8f6a, 40, 90); }
      if (type === 'desert') {
        const cactus = new T.CylinderGeometry(.4, .45, 4, 7), arm = new T.BoxGeometry(2, .4, .4);
        this.scatter(100, [[cactus, L(0x3f7d3a), 2], [arm, L(0x3f7d3a), 2.4]], 14, 60);
        rocks(140, 0xa4542f);
        this.scatter(60, [[new T.SphereGeometry(10, 10, 6, 0, 7, 0, 1.2), L(0xd99a55), -4]], 45, 160, [.8, 2]);
        ring(0x9c4f2c, 45, 110);
      }
      if (type === 'alps') { pines(320, 0x1f5c3a); rocks(70, 0x8b9098); ring(0x55657a, 90, 200, true); }
      if (type === 'forest') { pines(360, 0x1d5a2a, 13, 60); trees(260, [0x2f7a2a, 0x4a8f25, 0x1f6a3a]); ring(0x27543a, 50, 90); }
      if (type === 'pacific') { pines(150, 0x2e6b40); palms(70); rocks(90, 0x77706a); ring(0x5d6f55, 60, 140); }
      if (type === 'circuit') { trees(130, [0x2f8a3a, 0x57a63a]); pines(60, 0x26663a, 30, 90); this.stands(10); ring(0x4d7a62, 30, 70); }
      if (type === 'city' || type === 'finale') {
        const win = canvasTex(64, 128, (g, w, h) => {
          g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
          for (let y = 4; y < h; y += 9) for (let x = 4; x < w; x += 10) { const r = Math.random(); if (r > .45) { g.fillStyle = r > .85 ? '#19e3ff' : r > .7 ? '#ff4fd8' : '#ffd98a'; g.fillRect(x, y, 5, 4); } }
        });
        const b = new T.MeshLambertMaterial({ color: 0x1b1f33, emissive: 0xffffff, emissiveMap: win, emissiveIntensity: .9 });
        const geo = new T.BoxGeometry(10, 26, 10);
        this.scatter(type === 'city' ? 210 : 90, [[geo, b, 13]], 22, 110, [.6, 2]);
        const pole = new T.CylinderGeometry(.12, .12, 7, 5), bulb = new T.SphereGeometry(.45, 8, 6);
        this.scatter(100, [[pole, L(0x333844), 3.5], [bulb, new T.MeshBasicMaterial({ color: 0xffe9b0 }), 7]], 13, 14, [1, 1]);
        ['#ff2d9b', '#19e3ff', '#ffd60a'].forEach(c => this.scatter(14, [[new T.TorusGeometry(2.4, .18, 6, 24), new T.MeshBasicMaterial({ color: c }), 9]], 17, 24));
        ring(0x151a35, 40, 130);
        if (type === 'finale') { this.stands(12); palms(50); }
      }
    }

    stands(count) {
      this.standList = this.standList || [];
      for (let i = 0; i < count; i++) {
        const s = (i / count * this.length + 25) % this.length, p = this.frame(s, 0).p;
        if (!p.tunnel && !p.bridge) this.standList.push([s, i % 2 ? 1 : -1]);
      }
    }

    buildCrowd() {
      this.standList = this.standList || [];
      this.standList.push([15, -1], [15, 1], [this.length - 30, 1]);
      const seatsX = 16, rows = 4, total = this.standList.length * seatsX * rows;
      const people = new T.InstancedMesh(new T.BoxGeometry(.45, .8, .35), new T.MeshLambertMaterial(), total);
      const colors = [0xff2d55, 0xffd60a, 0x19e3ff, 0xffffff, 0x34c759, 0xff8a00, 0x8e5cff];
      const conc = this.lambert(0x777d8a), roof = this.lambert(0xe01e37), o = new T.Object3D(), col = new T.Color();
      const list = [];
      this.standList.forEach(([s, side]) => {
        const f = this.frame(s, side * (HALF + 8)), stand = new T.Group();
        for (let r = 0; r < rows; r++) {
          const step = new T.Mesh(new T.BoxGeometry(1.4, .7 + r * .8, 15), conc);
          step.position.set(r * 1.4, (.7 + r * .8) / 2 - .2, 0); stand.add(step);
        }
        const top = new T.Mesh(new T.BoxGeometry(6, .25, 15.5), roof); top.position.set(2.6, 6.2, 0); stand.add(top);
        [-7.4, 7.4].forEach(z => { const p = new T.Mesh(new T.BoxGeometry(.25, 6.2, .25), conc); p.position.set(5, 3.1, z); stand.add(p); });
        const rx = f.p.rx * side, rz = f.p.rz * side;
        stand.position.set(f.x, f.y, f.z); stand.rotation.y = Math.atan2(-rz, rx); this.scene.add(stand);
        stand.updateMatrixWorld();
        for (let r = 0; r < rows; r++) for (let k = 0; k < seatsX; k++) {
          const v = new T.Vector3(r * 1.4, 1.1 + r * .8, -7 + k * .93).applyMatrix4(stand.matrixWorld);
          list.push({ x: v.x, y: v.y - .2, z: v.z, phase: Math.random() * 6 });
        }
      });
      list.forEach((p, i) => {
        o.position.set(p.x, p.y, p.z); o.updateMatrix(); people.setMatrixAt(i, o.matrix);
        people.setColorAt(i, col.set(colors[Math.floor(Math.random() * colors.length)]));
      });
      people.frustumCulled = false; this.scene.add(people);
      this.spectators = { mesh: people, list, dummy: o };
    }

    buildObstacles() {
      const cone = new T.ConeGeometry(.38, 1, 10), barrel = new T.CylinderGeometry(.55, .55, 1.2, 10);
      const orange = this.lambert(0xff6a00), blue = this.lambert(0x1565c0);
      const oil = new T.MeshStandardMaterial({ color: 0x05060a, roughness: .05, metalness: .9, transparent: true, opacity: .85, polygonOffset: true, polygonOffsetFactor: -3 });
      const spots = 9;
      for (let i = 0; i < spots; i++) {
        const s = this.length * (.1 + i * .095), p = this.frame(s, 0).p, side = i % 2 ? 1 : -1;
        const kind = i % 3 === 2 ? 'oil' : i % 3 === 1 ? 'barrel' : 'cone';
        const d = side * (kind === 'oil' ? rand(1, 4) : HALF - 1.1);
        let mesh;
        if (kind === 'oil') { mesh = new T.Mesh(new T.CircleGeometry(1.5, 18), oil); mesh.rotation.x = -Math.PI / 2; const h = new T.Group(); h.add(mesh); mesh = this.place(h, s, d, .05); }
        else mesh = this.place(new T.Mesh(kind === 'cone' ? cone : barrel, kind === 'cone' ? orange : blue), s, d, kind === 'cone' ? .5 : .6);
        if (!p.tunnel || kind !== 'barrel') this.obstacles.push({ s, d, kind, mesh, home: mesh.position.clone(), fly: 0, vel: new T.Vector3() });
      }
    }

    update(time, dt, excitement) {
      const c = this.spectators;
      if (c) {
        for (let i = 0; i < c.list.length; i++) {
          const p = c.list[i];
          c.dummy.position.set(p.x, p.y + Math.max(0, Math.sin(time * (5 + excitement * 3) + p.phase)) * (.12 + excitement * .2), p.z);
          c.dummy.updateMatrix(); c.mesh.setMatrixAt(i, c.dummy.matrix);
        }
        c.mesh.instanceMatrix.needsUpdate = true;
      }
      for (const o of this.obstacles) {
        if (o.fly <= 0) continue;
        o.fly -= dt; o.vel.y -= 20 * dt;
        o.mesh.position.addScaledVector(o.vel, dt); o.mesh.rotation.x += dt * 9; o.mesh.rotation.z += dt * 6;
        if (o.fly <= 0) { o.mesh.position.copy(o.home); o.mesh.rotation.set(0, 0, 0); }
      }
    }
  }
  TG.Track = Track;
})();
