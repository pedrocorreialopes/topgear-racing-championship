/* Showroom 3D: plataforma giratória usada no menu, garagem e oficina. */
(() => {
  const T = THREE;

  TG.makeEnvMap = renderer => {
    const s = new T.Scene();
    s.add(new T.Mesh(new T.SphereGeometry(50, 24, 16), new T.ShaderMaterial({
      side: T.BackSide,
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 d;void main(){vec3 c=d.y>0.?mix(vec3(.55,.62,.75),vec3(.12,.2,.45),d.y):vec3(.08,.07,.08);gl_FragColor=vec4(c,1.);}'
    })));
    const panel = (x, y, z, w, h, color) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color, side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
    };
    panel(0, 30, 0, 30, 8, 0xffffff); panel(-30, 8, 10, 6, 14, 0xffd2a0); panel(30, 8, -10, 6, 14, 0xa0d0ff); panel(0, 10, -35, 30, 3, 0xffffff);
    const gen = new T.PMREMGenerator(renderer), tex = gen.fromScene(s, .03).texture;
    gen.dispose();
    return tex;
  };

  class Showroom {
    constructor(renderer) {
      this.renderer = renderer;
      const scene = this.scene = new T.Scene();
      scene.background = new T.Color(0x0a0d1c);
      scene.fog = new T.Fog(0x0a0d1c, 18, 45);
      scene.environment = TG.envMap;
      this.camera = new T.PerspectiveCamera(42, innerWidth / innerHeight, .1, 100);
      scene.add(new T.HemisphereLight(0xbcd0ff, 0x221a22, .55));
      const key = new T.SpotLight(0xffffff, 1.4, 40, .7, .6);
      key.position.set(5, 11, 6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.001; scene.add(key);
      const rim = new T.PointLight(0xff2d55, 1.3, 22); rim.position.set(-7, 3, -4); scene.add(rim);
      const rim2 = new T.PointLight(0x19e3ff, 1.3, 22); rim2.position.set(7, 3, -4); scene.add(rim2);

      const floor = new T.Mesh(new T.CircleGeometry(30, 48), new T.MeshStandardMaterial({ color: 0x141828, roughness: .25, metalness: .6 }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = -.31; floor.receiveShadow = true; scene.add(floor);
      const disc = new T.Mesh(new T.CylinderGeometry(3.7, 3.9, .3, 64), new T.MeshStandardMaterial({ color: 0x252b44, roughness: .35, metalness: .7 }));
      disc.position.y = -.16; disc.receiveShadow = true; scene.add(disc);
      const neon = (r, color, y) => {
        const m = new T.Mesh(new T.TorusGeometry(r, .035, 8, 96), new T.MeshBasicMaterial({ color }));
        m.rotation.x = Math.PI / 2; m.position.y = y; scene.add(m);
      };
      neon(3.75, 0xff8a00, .0); neon(5.6, 0x19e3ff, -.29); neon(8.5, 0xff2d55, -.29);
      for (let i = 0; i < 24; i++) {
        const a = i / 24 * Math.PI * 2;
        const col = new T.Mesh(new T.BoxGeometry(.12, i % 3 ? 4 : 7, .12), new T.MeshBasicMaterial({ color: [0x19e3ff, 0x2b3566, 0xff2d55][i % 3] }));
        col.position.set(Math.cos(a) * 17, col.geometry.parameters.height / 2 - .3, Math.sin(a) * 17); scene.add(col);
      }
      this.yaw = .65; this.pitch = .2; this.dist = 9.2; this.auto = true; this.spin = 0; this.panel = false;
      this.key = '';
      this.bindOrbit(renderer.domElement);
    }

    bindOrbit(el) {
      let drag = null, pinch = 0;
      const pointers = new Map();
      el.addEventListener('pointerdown', e => { pointers.set(e.pointerId, e); drag = e; this.auto = false; el.setPointerCapture(e.pointerId); });
      el.addEventListener('pointermove', e => {
        if (!pointers.has(e.pointerId)) return;
        pointers.set(e.pointerId, e);
        if (pointers.size === 2) {
          const [a, b] = [...pointers.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
          if (pinch) this.dist = T.MathUtils.clamp(this.dist * pinch / d, 5, 15);
          pinch = d; return;
        }
        this.yaw -= (e.clientX - drag.clientX) * .008;
        this.pitch = T.MathUtils.clamp(this.pitch + (e.clientY - drag.clientY) * .005, .02, 1.2);
        drag = e;
      });
      ['pointerup', 'pointercancel'].forEach(t => el.addEventListener(t, e => { pointers.delete(e.pointerId); pinch = 0; }));
      el.addEventListener('wheel', e => { this.dist = T.MathUtils.clamp(this.dist + e.deltaY * .006, 5, 15); }, { passive: true });
    }

    show(def, look, up) {
      const key = JSON.stringify([def.id, look, up]);
      if (key === this.key) return;
      const same = this.key.startsWith(`["${def.id}"`);
      this.key = key;
      if (this.car) { this.scene.remove(this.car.root); this.car.root.traverse(o => o.geometry && o.geometry.dispose()); }
      this.car = TG.buildCar(def, look, up, 7);
      this.scene.add(this.car.root);
      this.intro = same ? 1 : 0;
    }

    update(dt) {
      if (this.auto) this.yaw += dt * .25;
      const cam = this.camera, w = innerWidth, h = innerHeight, narrow = w <= 820;
      if (this.car) {
        this.intro = Math.min(1, this.intro + dt * 1.8);
        const k = 1 - Math.pow(1 - this.intro, 3);
        this.car.root.position.x = 0; this.car.root.position.y = (1 - k) * 1.2;
        this.car.root.rotation.y = (1 - k) * -2.5;
        this.spin += dt;
        this.car.pivots.forEach(p => p.rotation.y = Math.sin(this.spin * .5) * .25);
      }
      const dist = this.dist * (w / h < 1 ? 1.5 : 1);
      cam.position.set(Math.sin(this.yaw) * Math.cos(this.pitch) * dist, .7 + Math.sin(this.pitch) * dist, Math.cos(this.yaw) * Math.cos(this.pitch) * dist);
      cam.lookAt(0, .7, 0);
      cam.aspect = w / h;
      if (this.panel) cam.setViewOffset(w, h, narrow ? 0 : 210, narrow ? h * .24 : 0, w, h);
      else cam.setViewOffset(w, h, narrow ? 0 : -w * .17, 0, w, h);
      cam.updateProjectionMatrix();
    }

    render() { this.renderer.shadowMap.enabled = TG.save.settings.quality !== 'low'; this.renderer.render(this.scene, this.camera); }
  }
  TG.Showroom = Showroom;
})();
