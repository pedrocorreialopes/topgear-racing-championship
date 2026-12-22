/* Modelos 3D procedurais dos carros. Frente = +Z. */
(() => {
  const T = THREE;

  /* Perfis laterais [comprimento, altura], da frente para a traseira. */
  const BODIES = {
    hatch:  { top: [[2.05,.5],[1.95,.74],[1.0,.92],[-1.7,1.0],[-2.05,.9],[-2.08,.5]], cab: [[.95,.9],[.25,1.42],[-1.25,1.46],[-1.85,.96]], w: 1.9 },
    coupe:  { top: [[2.25,.46],[2.15,.68],[.95,.9],[-1.55,.96],[-2.2,.9],[-2.25,.5]], cab: [[.9,.88],[.05,1.32],[-.85,1.34],[-1.7,.94]], w: 1.98 },
    muscle: { top: [[2.35,.5],[2.3,.82],[.7,.98],[-1.3,.98],[-2.3,.96],[-2.35,.55]], cab: [[.55,.96],[-.05,1.38],[-1.1,1.38],[-1.75,.96]], w: 2.05 },
    jdm:    { top: [[2.22,.44],[2.12,.66],[1.0,.88],[-1.5,.98],[-2.18,.94],[-2.22,.5]], cab: [[.95,.86],[.1,1.34],[-.9,1.34],[-1.75,.96]], w: 1.98 },
    super:  { top: [[2.3,.38],[2.1,.54],[1.1,.8],[-.9,.92],[-2.15,.9],[-2.22,.5]], cab: [[1.15,.76],[.1,1.16],[-.6,1.17],[-1.6,.9]], w: 2.1 },
    hyper:  { top: [[2.38,.34],[2.15,.52],[1.45,.82],[1.0,.72],[-1.0,.86],[-1.5,.96],[-2.25,.9],[-2.3,.46]], cab: [[1.05,.72],[.15,1.12],[-.5,1.13],[-1.45,.9]], w: 2.14 },
    proto:  { top: [[2.45,.32],[2.3,.46],[1.45,.84],[.95,.6],[-.7,.66],[-1.3,.94],[-2.2,.86],[-2.3,.44]], cab: [[.75,.6],[.15,1.05],[-.35,1.07],[-1.25,.8]], w: 2.12 }
  };

  const mat = (color, rough = .5, metal = 0, extra) =>
    new T.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, extra));

  const shared = {};
  function common() {
    if (shared.tyre) return shared;
    shared.tyre = mat(0x0c0c0e, .92);
    shared.dark = mat(0x14151a, .7, .2);
    shared.glass = mat(0x0a1420, .04, .9, { envMapIntensity: 1.6 });
    shared.chrome = mat(0xdde3ea, .12, 1);
    shared.rims = { silver: mat(0xd5dae2, .22, 1), black: mat(0x1c1d22, .3, .9), gold: mat(0xd9a520, .25, 1), red: mat(0xc0122c, .3, .7) };
    return shared;
  }

  function paint(color, finish) {
    const p = { gloss: [.28, .35, 1], metal: [.25, .75, 1], matte: [.75, .2, 0], chrome: [.06, 1, 1] }[finish] || [.28, .35, 1];
    return new T.MeshPhysicalMaterial({ color, roughness: p[0], metalness: p[1], clearcoat: p[2], clearcoatRoughness: .08, envMapIntensity: 1.15 });
  }

  function slab(points, width, material, bevel = 0, arches) {
    const s = new T.Shape();
    if (arches) {
      const rear = points[points.length - 1][0], front = points[0][0], y = .3, r = .41;
      s.moveTo(rear, y);
      s.lineTo(-1.42 - r, y); s.absarc(-1.42, y, r, Math.PI, 0, true);
      s.lineTo(1.42 - r, y); s.absarc(1.42, y, r, Math.PI, 0, true);
      s.lineTo(front, y);
      points.forEach(p => s.lineTo(p[0], p[1]));
    } else {
      s.moveTo(points[0][0], points[0][1]);
      points.slice(1).forEach(p => s.lineTo(p[0], p[1]));
    }
    const depth = Math.max(.02, width - bevel * 2);
    const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * .7, bevelOffset: -bevel * .7, bevelSegments: 3, curveSegments: 10 });
    g.translate(0, 0, -depth / 2);
    g.rotateY(-Math.PI / 2);
    const m = new T.Mesh(g, material);
    m.castShadow = true;
    return m;
  }

  function box(w, h, d, material, x, y, z, parent) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), material);
    m.position.set(x, y, z); m.castShadow = true; parent.add(m);
    return m;
  }

  function makeWheel(style, rimMat, wide) {
    const c = common(), wheel = new T.Group(), w = .3 + wide;
    const tyre = new T.Mesh(new T.CylinderGeometry(.38, .38, w, 22), c.tyre);
    tyre.rotation.z = Math.PI / 2; tyre.castShadow = true; wheel.add(tyre);
    const dish = new T.Mesh(new T.CylinderGeometry(.27, .27, w + .006, 20), c.dark);
    dish.rotation.z = Math.PI / 2; wheel.add(dish);
    const lip = new T.Mesh(new T.TorusGeometry(.265, .025, 8, 24), rimMat);
    lip.rotation.y = Math.PI / 2;
    [-1, 1].forEach(side => {
      const ring = lip.clone(); ring.position.x = side * (w / 2 + .008); wheel.add(ring);
      const n = { five: 5, multi: 12, turbo: 16, star: 6 }[style] || 5;
      for (let i = 0; i < n; i++) {
        const sw = style === 'multi' ? .028 : style === 'turbo' ? .055 : style === 'star' ? .05 : .075;
        const holder = new T.Group(); holder.rotation.x = i / n * Math.PI * 2;
        const spoke = box(.025, .25, sw, rimMat, side * (w / 2 + .012), .13, 0, holder);
        if (style === 'turbo') spoke.rotation.y = .7 * side;
        spoke.castShadow = false; wheel.add(holder);
      }
      const hub = new T.Mesh(new T.CylinderGeometry(.07, .07, .04, 10), rimMat);
      hub.rotation.z = Math.PI / 2; hub.position.x = side * (w / 2 + .02); wheel.add(hub);
    });
    return wheel;
  }

  const texCache = {};
  function decalTexture(type, number) {
    const key = type + number;
    if (texCache[key]) return texCache[key];
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
    const g = cv.getContext('2d');
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (type === 'number') {
      g.fillStyle = '#fff'; g.beginPath(); g.arc(256, 64, 62, 0, 7); g.fill();
      g.fillStyle = '#111'; g.font = '900 80px Arial'; g.fillText(number, 256, 70);
    } else {
      const s = { nitromax: ['NITROMAX', '#19e3ff'], volta: ['VOLTA OIL', '#ffd60a'], turbina: ['TURBINA COLA', '#ff2d55'] }[type] || ['APEX', '#fff'];
      g.font = 'italic 900 62px Arial'; g.lineWidth = 9; g.strokeStyle = '#000';
      g.strokeText(s[0], 256, 64, 490); g.fillStyle = s[1]; g.fillText(s[0], 256, 64, 490);
    }
    const t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; t.anisotropy = 4;
    return (texCache[key] = t);
  }

  TG.buildCar = (def, look, up = {}, number = 7) => {
    const c = common(), B = BODIES[def.body], root = new T.Group(), chassis = new T.Group();
    root.add(chassis);
    const body = paint(look.color, look.finish), rimMat = c.rims[look.rim] || c.rims.silver;
    const front = B.top[0][0], rear = B.top[B.top.length - 1][0], W = B.w;

    chassis.add(slab(B.top, W, body, .14, true));
    box(W - .7, .3, front - rear - .5, c.dark, 0, .42, (front + rear) / 2, chassis);
    chassis.add(slab(B.cab, W * .76, c.glass, .07));
    const a = B.cab[1], b = B.cab[2];
    chassis.add(slab([[a[0] + .06, a[1] - .02], [a[0] - .06, a[1] + .06], [b[0] + .06, b[1] + .06], [b[0] - .08, b[1] - .02]], W * .73, body, .04));

    // faróis e lanternas
    const lightColor = { white: 0xfff3d0, xenon: 0x8fd0ff, yellow: 0xffcc00, neon: 0x39ffd5 }[look.lights];
    const head = mat(lightColor, .2, 0, { emissive: lightColor, emissiveIntensity: .9 });
    const tail = mat(0x880010, .3, 0, { emissive: 0xff0022, emissiveIntensity: .5 });
    const fy = B.top[1][1] - .09;
    [-1, 1].forEach(s => {
      box(.46, .1, .12, head, s * (W / 2 - .42), fy, B.top[1][0] - .01, chassis);
      box(.52, .12, .06, tail, s * (W / 2 - .42), B.top[B.top.length - 2][1] - .14, rear - .005, chassis);
      box(.2, .12, .26, body, s * (W / 2 + .1), 1.0, B.cab[0][0] - .25, chassis);
    });
    box(W * .45, .14, .06, c.dark, 0, .5, front, chassis);

    // para-choques
    if (look.bumper !== 'stock') {
      box(W * .98, .07, .42, c.dark, 0, .28, front - .05, chassis);
      box(W * .96, .14, .3, c.dark, 0, .34, rear + .1, chassis);
      [-1, 1].forEach(s => box(.1, .12, 2.0, body, s * (W / 2 - .02), .32, 0, chassis));
    }
    if (look.bumper === 'race') {
      box(W * 1.08, .04, .34, c.dark, 0, .24, front + .12, chassis);
      [-1, 1].forEach(s => box(.04, .22, .34, body, s * W * .54, .35, front - .02, chassis));
    }
    if (look.bumper === 'race' || up.aero >= 3) for (let i = -2; i <= 2; i++) box(.04, .16, .4, c.dark, i * .28, .26, rear + .12, chassis);

    // aerofólio
    const deck = B.top[B.top.length - 2][1];
    let spoiler = look.spoiler;
    if (spoiler === 'stock' && def.cat === 'comp') spoiler = 'wing';
    if (spoiler === 'lip') box(W * .86, .07, .24, body, 0, deck + .04, rear + .16, chassis);
    if (spoiler === 'wing' || spoiler === 'big') {
      const h = spoiler === 'big' ? .58 : .34;
      [-1, 1].forEach(s => box(.07, h, .14, c.dark, s * .6, deck + h / 2, rear + .3, chassis));
      box(W * (spoiler === 'big' ? 1.08 : .94), .06, .44, body, 0, deck + h, rear + .26, chassis).rotation.x = -.1;
      [-1, 1].forEach(s => box(.05, .26, .5, c.dark, s * W * (spoiler === 'big' ? .54 : .47), deck + h, rear + .26, chassis));
    }

    // peças visíveis das melhorias
    if (up.turbo >= 2) box(.62, .1 + up.turbo * .012, .8, c.dark, 0, B.top[2][1] - .02, B.top[2][0] + .45, chassis);
    if (up.nitro >= 1) {
      const blue = mat(0x1060ff, .25, .8);
      [-1, 1].forEach(s => {
        const t = new T.Mesh(new T.CylinderGeometry(.09, .09, .5, 10), blue);
        t.rotation.z = Math.PI / 2; t.position.set(s * .32, deck + .06, rear + .62); chassis.add(t);
      });
    }

    // escapamentos + chamas do NOS
    const flames = [], flameMat = new T.MeshBasicMaterial({ color: 0x55bbff, transparent: true, opacity: .85, blending: T.AdditiveBlending, depthWrite: false });
    const pipes = { single: [[.55, 0]], dual: [[.55, 0], [-.55, 0]], quad: [[.65, 0], [.42, 0], [-.42, 0], [-.65, 0]], side: [[W / 2 + .02, 1], [-W / 2 - .02, 1]] }[look.exhaust];
    pipes.forEach(([x, side]) => {
      const pipe = new T.Mesh(new T.CylinderGeometry(.08, .09, .3, 10), c.chrome);
      pipe.rotation.x = Math.PI / 2; pipe.position.set(x, .36, side ? -.55 : rear + .02); chassis.add(pipe);
      const f = new T.Mesh(new T.ConeGeometry(.11, .9, 8), flameMat);
      f.rotation.x = -Math.PI / 2; f.position.set(x, .36, (side ? -1.1 : rear - .55)); f.visible = false; chassis.add(f);
      flames.push(f);
    });

    // adesivos
    if (look.decal === 'stripes') {
      const white = mat(look.color === 0xf4f4f4 ? 0x1b2a6b : 0xffffff, .35, .2);
      const top = B.top.filter(p => p[0] < front && p[0] > rear);
      const band = top.map(p => [p[0], p[1] + .015]).concat(top.slice().reverse().map(p => [p[0], p[1] - .03]));
      [-.22, .22].forEach(x => { const m = slab(band, .2, white); m.position.x = x; chassis.add(m); });
    } else if (look.decal !== 'none') {
      const dm = new T.MeshBasicMaterial({ map: decalTexture(look.decal, number), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
      [-1, 1].forEach(s => {
        const p = new T.Mesh(new T.PlaneGeometry(1.5, .375), dm);
        p.position.set(s * (W / 2 + .012), .62, -.1); p.rotation.y = s * Math.PI / 2; chassis.add(p);
      });
    }

    if (look.lights === 'neon') {
      const glow = new T.Mesh(new T.PlaneGeometry(W + .9, front - rear + .5), new T.MeshBasicMaterial({ map: TG.glowTexture(), color: 0x39ffd5, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
      glow.rotation.x = -Math.PI / 2; glow.position.y = .06; root.add(glow);
    }

    // rodas
    const wheels = [], pivots = [], wide = (up.tires || 0) * .022;
    [[1, 1.42], [-1, 1.42], [1, -1.42], [-1, -1.42]].forEach(([s, z]) => {
      const pivot = new T.Group(); pivot.position.set(s * (W / 2 - .14), .38, z);
      const wheel = makeWheel(look.wheel, rimMat, wide); pivot.add(wheel); root.add(pivot);
      wheels.push(wheel); if (z > 0) pivots.push(pivot);
    });
    const drop = (up.susp || 0) * .016;
    chassis.position.y = -drop;

    return { root, chassis, wheels, pivots, flames, tail, head, drop, rearZ: rear, width: W };
  };

  TG.glowTexture = () => {
    if (shared.glow) return shared.glow;
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return (shared.glow = new T.CanvasTexture(cv));
  };

  /* Silhueta SVG para os cartões de carro. */
  TG.carSVG = (def, color) => {
    const B = BODIES[def.body], hex = '#' + color.toString(16).padStart(6, '0');
    const P = p => `${60 - p[0] * 22},${62 - p[1] * 34}`;
    const bodyPts = [[-2.25, .3]].concat([[B.top[0][0], .3]], B.top).map(P).join(' ');
    return `<svg viewBox="0 0 120 70" aria-hidden="true"><ellipse cx="60" cy="61" rx="54" ry="4" fill="#0008"/><polygon points="${B.cab.map(P).join(' ')}" fill="#14233a" stroke="${hex}" stroke-width="2"/><polygon points="${bodyPts}" fill="${hex}"/>${[28.8, 91.2].map(x => `<circle cx="${x}" cy="50" r="10" fill="#0b0b0d"/><circle cx="${x}" cy="50" r="5" fill="#c9d1dc"/>`).join('')}</svg>`;
  };
})();
