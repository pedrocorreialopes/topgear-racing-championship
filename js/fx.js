/* Partículas, céu com ciclo de dia/noite e clima. */
(() => {
  const T = THREE, rand = (a, b) => a + Math.random() * (b - a);

  class Particles {
    constructor(scene, max, blending) {
      this.max = max; this.i = 0;
      this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
      this.size = new Float32Array(max); this.alpha = new Float32Array(max);
      this.data = Array.from({ length: max }, () => ({ life: 0 }));
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(this.pos, 3));
      g.setAttribute('pcolor', new T.BufferAttribute(this.col, 3));
      g.setAttribute('size', new T.BufferAttribute(this.size, 1));
      g.setAttribute('alpha', new T.BufferAttribute(this.alpha, 1));
      const m = new T.ShaderMaterial({
        transparent: true, depthWrite: false, blending,
        uniforms: { map: { value: TG.glowTexture() } },
        vertexShader: 'attribute float size;attribute float alpha;attribute vec3 pcolor;varying float vA;varying vec3 vC;void main(){vA=alpha;vC=pcolor;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=min(256.,size*500./-mv.z);gl_Position=projectionMatrix*mv;}',
        fragmentShader: 'uniform sampler2D map;varying float vA;varying vec3 vC;void main(){float a=texture2D(map,gl_PointCoord).a*vA;if(a<.01)discard;gl_FragColor=vec4(vC,a);}'
      });
      this.points = new T.Points(g, m); this.points.frustumCulled = false; scene.add(this.points);
    }
    emit(x, y, z, vx, vy, vz, color, size, life, alpha = .6, grow = 0, grav = 0) {
      const i = this.i; this.i = (i + 1) % this.max;
      Object.assign(this.data[i], { life, max: life, vx, vy, vz, grow, grav, a: alpha });
      this.pos.set([x, y, z], i * 3);
      this.col.set([(color >> 16 & 255) / 255, (color >> 8 & 255) / 255, (color & 255) / 255], i * 3);
      this.size[i] = size; this.alpha[i] = alpha;
    }
    update(dt) {
      for (let i = 0; i < this.max; i++) {
        const d = this.data[i];
        if (d.life <= 0) { this.alpha[i] = 0; continue; }
        d.life -= dt; d.vy -= d.grav * dt;
        this.pos[i * 3] += d.vx * dt; this.pos[i * 3 + 1] += d.vy * dt; this.pos[i * 3 + 2] += d.vz * dt;
        this.size[i] += d.grow * dt;
        this.alpha[i] = Math.max(0, d.life / d.max) * d.a;
      }
      const at = this.points.geometry.attributes;
      at.position.needsUpdate = at.pcolor.needsUpdate = at.size.needsUpdate = at.alpha.needsUpdate = true;
    }
  }
  TG.Particles = Particles;

  /* Céu + luzes. Interpola entre noite, amanhecer, dia e entardecer. */
  class Sky {
    constructor(scene, theme) {
      this.theme = theme; this.scene = scene;
      this.uni = { top: { value: new T.Color() }, horizon: { value: new T.Color() }, sunDir: { value: new T.Vector3(0, 1, 0) }, sunColor: { value: new T.Color() }, night: { value: 0 } };
      this.dome = new T.Mesh(new T.SphereGeometry(900, 24, 16), new T.ShaderMaterial({
        side: T.BackSide, depthWrite: false, uniforms: this.uni,
        vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `uniform vec3 top,horizon,sunDir,sunColor;uniform float night;varying vec3 d;
          float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
          void main(){vec3 c=mix(horizon,top,pow(clamp(d.y,0.,1.),.55));
          float s=max(dot(normalize(d),sunDir),0.);c+=sunColor*(pow(s,900.)*1.6+pow(s,12.)*.25);
          if(night>.3&&d.y>.05){float st=h(floor(d*260.));c+=vec3(step(.996,st))*night;}
          gl_FragColor=vec4(c,1.);}`
      }));
      this.dome.renderOrder = -10; this.dome.frustumCulled = false; scene.add(this.dome);
      this.hemi = new T.HemisphereLight(0xffffff, 0x444444, .6); scene.add(this.hemi);
      this.sun = new T.DirectionalLight(0xffffff, 1.2);
      const s = this.sun.shadow;
      s.mapSize.set(1024, 1024); s.camera.left = s.camera.bottom = -45; s.camera.right = s.camera.top = 45; s.camera.far = 220; s.bias = -.0008;
      scene.add(this.sun, this.sun.target);
      scene.fog = new T.Fog(0xaaccee, 90, 650);
    }
    set(hour, gloom, fogNear, fogFar, focus) {
      const h = ((hour % 24) + 24) % 24, t = this.theme;
      const day = T.MathUtils.clamp((Math.sin((h - 6) / 12 * Math.PI) + .15) * 1.6, 0, 1);
      const dusk = Math.max(0, 1 - Math.abs(h - 18.3) / 2, 1 - Math.abs(h - 6.3) / 1.6);
      const top = new T.Color(0x040620).lerp(new T.Color(t.sky), day).lerp(new T.Color(0x3b2a66), dusk * .6);
      const hor = new T.Color(t.scenery === 'city' ? t.haze : 0x141c3c).lerp(new T.Color(t.haze), day).lerp(new T.Color(0xff7b45), dusk * .75);
      const grey = new T.Color(0x6b7480).multiplyScalar(.25 + day * .75);
      top.lerp(grey, gloom); hor.lerp(grey, gloom);
      this.uni.top.value.copy(top); this.uni.horizon.value.copy(hor);
      const sunColor = new T.Color(day > .05 ? 0xfff1d6 : 0x8fa8ff).lerp(new T.Color(0xff8a40), dusk);
      this.uni.sunColor.value.copy(sunColor).multiplyScalar(1 - gloom);
      const ang = (h - 6) / 12 * Math.PI;
      const dir = new T.Vector3(Math.cos(ang) * .8, Math.max(.18, Math.abs(Math.sin(ang))), .45).normalize();
      this.uni.sunDir.value.copy(dir); this.uni.night.value = (1 - day) * (1 - gloom);
      this.sun.color.copy(sunColor); this.sun.intensity = (.35 + day * 1.25) * (1 - gloom * .55);
      this.hemi.color.copy(top).lerp(new T.Color(0xffffff), .5); this.hemi.groundColor.set(t.ground).multiplyScalar(.5);
      this.hemi.intensity = .4 + day * .45;
      this.scene.fog.color.copy(hor); this.scene.fog.near = fogNear; this.scene.fog.far = fogFar;
      this.sun.position.copy(focus).addScaledVector(dir, 90); this.sun.target.position.copy(focus);
      this.dome.position.copy(focus);
      return day;
    }
  }
  TG.Sky = Sky;

  /* Chuva, neve e areia ao redor da câmera. */
  class Weather {
    constructor(scene) {
      this.n = 1400; this.type = 'clear'; this.amount = 0;
      this.pos = new Float32Array(this.n * 6);
      this.seed = Array.from({ length: this.n }, () => [rand(-35, 35), rand(0, 22), rand(-35, 35)]);
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.pos, 3));
      this.lines = new T.LineSegments(g, new T.LineBasicMaterial({ color: 0xaaccff, transparent: true, opacity: .5 }));
      this.points = new T.Points(g, new T.PointsMaterial({ color: 0xffffff, size: .16, transparent: true, opacity: .9 }));
      this.lines.frustumCulled = this.points.frustumCulled = false;
      scene.add(this.lines, this.points);
    }
    update(dt, center, time) {
      const t = this.type, rain = t === 'rain' || t === 'storm';
      this.lines.visible = rain && this.amount > .05;
      this.points.visible = (t === 'snow' || t === 'sand') && this.amount > .05;
      if (!this.lines.visible && !this.points.visible) return;
      if (t === 'sand') this.points.material.color.set(0xd9a066); else this.points.material.color.set(0xffffff);
      const count = Math.floor(this.n * this.amount);
      for (let i = 0; i < this.n; i++) {
        const s = this.seed[i];
        s[1] -= dt * (rain ? 30 : t === 'snow' ? 3 : .6);
        if (t === 'sand') { s[0] += dt * 24; if (s[0] > 35) s[0] -= 70; }
        if (t === 'snow') s[0] += Math.sin(time + i) * dt;
        if (s[1] < 0) s[1] += 22;
        const x = center.x + s[0], y = i < count ? center.y - 3 + s[1] : -999, z = center.z + s[2], k = i * 6;
        // pontos usam os dois vértices; as linhas formam os riscos de chuva
        this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z;
        this.pos[k + 3] = x + (rain ? .08 : 0); this.pos[k + 4] = y + (rain ? .9 : 0); this.pos[k + 5] = z;
      }
      this.lines.geometry.attributes.position.needsUpdate = true;
    }
  }
  TG.Weather = Weather;
})();
