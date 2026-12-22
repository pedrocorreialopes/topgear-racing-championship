/* Corrida: física, IA, colisões, câmera, HUD, clima, replay e cinemática. */
(() => {
  const T = THREE;
  const clamp = T.MathUtils.clamp, lerp = T.MathUtils.lerp, rand = (a, b) => a + Math.random() * (b - a);
  const $ = id => document.getElementById(id);
  const WEATHER_NAMES = { clear: '☀ Tempo limpo', rain: '🌧 Chuva', storm: '⛈ Tempestade', snow: '❄ Neve', fog: '🌫 Neblina', sand: '🏜 Tempestade de areia' };

  TG.fmtTime = t => {
    if (!isFinite(t)) return '--';
    const m = Math.floor(t / 60), s = t - m * 60;
    return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
  };

  class Race {
    /* cfg: {mode, trackIndex, laps, opponents:[{id,name,car,skill}], season, difficulty, weather, mirror, grid, onEnd} */
    constructor(renderer, cfg) {
      this.renderer = renderer; this.cfg = cfg; this.active = true;
      this.scene = new T.Scene();
      this.camera = new T.PerspectiveCamera(68, innerWidth / innerHeight, .3, 2200);
      this.def = TG.TRACKS[cfg.trackIndex];
      this.track = new TG.Track(this.scene, this.def, cfg.mirror);
      this.sky = new TG.Sky(this.scene, this.def);
      this.weather = new TG.Weather(this.scene);
      this.smoke = new TG.Particles(this.scene, 700, T.NormalBlending);
      this.sparks = new TG.Particles(this.scene, 500, T.AdditiveBlending);
      const q = TG.save.settings.quality;
      renderer.shadowMap.enabled = q !== 'low';
      this.sky.sun.castShadow = q !== 'low';
      this.scene.environment = TG.envMap;

      this.time = 0; this.clock = -3.6; this.state = 'countdown'; this.lastCount = 4;
      this.shake = 0; this.toastT = 0; this.msgT = 0; this.hudT = 0;
      this.frames = []; this.events = []; this.recT = 0;
      this.stats = { overtakes: 0, drift: 0, hits: 0, maxSpeed: 0 };
      this.cars = [];
      this.createCars();
      this.headlight = new T.SpotLight(0xfff1d0, 0, 70, .55, .6, 1.2);
      this.scene.add(this.headlight, this.headlight.target);
      this.ghost = null;
      if (cfg.mode === 'time') this.createGhost();
      this.initHud();
      $('h-weather').textContent = WEATHER_NAMES.clear;
      this.camPos = new T.Vector3(); this.camLook = new T.Vector3(); this.snapCam = true;
      TG.audio.startEngine();
      TG.audio.music('race' + (1 + cfg.trackIndex % 3));
      this.toast(`${this.def.name} — ${cfg.laps} voltas`);
    }

    createCars() {
      const cfg = this.cfg, save = TG.save, season = TG.SEASONS[cfg.season], diff = TG.DIFFICULTY[cfg.difficulty].f;
      const myDef = TG.carDef(save.current), mine = save.garage[save.current];
      const myStats = TG.stats(myDef, mine.up);
      const list = cfg.opponents.map(o => {
        const def = TG.carDef(o.car);
        const up = {}; TG.UPGRADES.forEach(u => up[u.id] = season.up);
        // ritmo: referência da temporada com leve adaptação ao carro do jogador
        const mix = k => lerp(season[k], myStats[k], .35) * diff;
        const st = Object.assign(TG.stats(def, up), { top: mix('top'), accel: mix('accel'), grip: mix('grip'), brake: mix('brake') });
        const look = Object.assign(TG.newCarState(def).look, { color: TG.PAINTS[(+o.id.slice(1) * 3 + 1) % 10].c, decal: ['stripes', 'number', 'nitromax', 'volta', 'turbina'][+o.id.slice(1) % 5], spoiler: +o.id.slice(1) % 2 ? 'wing' : 'stock' });
        return { id: o.id, name: o.name, def, look, up, stats: st, skill: o.skill, player: false };
      });
      const me = { id: 'player', name: save.settings.name, def: myDef, look: mine.look, up: mine.up, stats: myStats, skill: 1, player: true };
      const slot = cfg.grid === undefined ? Math.min(list.length, 6) : cfg.grid;
      list.splice(Math.min(slot, list.length), 0, me);
      list.forEach((c, i) => {
        const model = TG.buildCar(c.def, c.look, c.up, c.player ? 7 : 11 + i * 3);
        this.scene.add(model.root);
        const row = Math.floor(i / 2), d = i % 2 ? 3 : -3, progress = -8 - row * 8 - (i % 2) * 3;
        const f = this.track.frame(progress, d);
        Object.assign(c, {
          model, progress, s: f.i * this.track.step, d, v: 0, vx: 0, vz: 0, x: f.x, y: f.y, z: f.z, heading: f.ang, idx: f.i,
          steer: 0, spin: 0, nitro: 1, boosting: false, health: 1, lap: 1, finished: false, finishTime: 0,
          lapStart: 0, bestLap: Infinity, lastLap: 0, check: 0, gear: 1, rpm: .1, slip: 0, oil: 0, hitCd: 0, roll: 0, pitch: 0, bounce: 0,
          aiD: d, mistake: 0, mistakeT: rand(5, 15), ahead: true, launched: false, react: rand(.05, .45)
        });
        this.cars.push(c);
        this.poseCar(c, 0);
      });
      this.player = this.cars.find(c => c.player);
      this.cars.forEach(c => c.ahead = c.progress > this.player.progress);
    }

    createGhost() {
      const data = TG.save.ghosts[this.def.id];
      if (!data) return;
      const model = TG.buildCar(TG.carDef(data.car), TG.newCarState(TG.carDef(data.car)).look);
      const mat = new T.MeshBasicMaterial({ color: 0x8ff, transparent: true, opacity: .25, depthWrite: false });
      model.root.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = false; } });
      this.scene.add(model.root);
      this.ghost = { model, data };
    }

    /* ---------- simulação ---------- */
    update(dt) {
      if (this.state === 'paused' || this.state === 'over') return;
      if (this.state === 'replay') return this.updateReplay(dt);
      this.time += dt; this.clock += dt;
      if (this.state === 'countdown') this.countdown();
      const input = TG.input.read();
      const racing = this.state !== 'countdown';

      this.updateWeather(dt);
      if (this.state === 'finished') this.cars.forEach(c => this.driveAI(c, dt));
      else {
        this.drivePlayer(this.player, input, dt, racing);
        if (racing) this.cars.forEach(c => { if (!c.player) this.driveAI(c, dt); });
      }
      if (racing) {
        this.collisions(dt);
        this.cars.forEach(c => this.progressCar(c));
        this.trackOvertakes();
      }
      this.cars.forEach(c => { this.poseCar(c, dt); this.effects(c, dt); });
      this.record(dt);
      this.updateGhost();
      this.finishFlow(dt);
      this.commonUpdate(dt);
      this.updateCamera(dt);
      if (this.state !== 'finished') this.updateHud(dt, input);
      const p = this.player;
      TG.audio.update(p.rpm, input.gas ? 1 : 0, p.slip > 4 && p.v > 8 ? p.slip * .018 : 0, p.v, p.boosting);
    }

    commonUpdate(dt) {
      this.track.update(this.time, dt, this.state === 'finished' ? 1 : .2);
      this.smoke.update(dt); this.sparks.update(dt);
      this.weather.update(dt, this.camera.position, this.time);
    }

    countdown() {
      const n = Math.ceil(this.clock * -1);
      if (n < this.lastCount && n > 0 && n <= 3) { this.lastCount = n; this.message(n); TG.audio.sfx('beep'); }
      if (TG.input.read().gas) { if (this.gasSince === undefined) this.gasSince = this.clock; } else this.gasSince = undefined;
      if (this.clock >= 0) {
        this.state = 'racing'; this.message('VAI!'); TG.audio.sfx('go');
        if (this.gasSince !== undefined && this.gasSince > -.5) { this.player.v = 14; this.player.vx = Math.sin(this.player.heading) * 14; this.player.vz = Math.cos(this.player.heading) * 14; this.toast('LARGADA PERFEITA!'); }
      }
    }

    updateWeather(dt) {
      const [first, second] = this.cfg.weather ? [this.cfg.weather, this.cfg.weather] : this.def.weather;
      const lapFrac = clamp(this.player.progress / (this.track.length * this.cfg.laps), 0, 1);
      const type = lapFrac > .42 ? second : first;
      if (type !== this.weather.type) {
        this.weather.amount -= dt * .5;
        if (this.weather.amount <= 0) { this.weather.type = type; this.weather.amount = 0; $('h-weather').textContent = WEATHER_NAMES[type]; if (this.clock > 0) this.toast('Mudança no clima: ' + WEATHER_NAMES[type]); }
      } else this.weather.amount = Math.min(1, this.weather.amount + dt * .25);
      const a = this.weather.amount, t = this.weather.type, set = this.track.roadMat;
      this.wet = (t === 'rain' || t === 'storm') ? a : 0;
      this.gripFactor = 1 - ({ rain: .16, storm: .2, snow: .2, sand: .08 }[t] || 0) * a;
      set.roughness = .85 - this.wet * .65; set.metalness = this.wet * .35;
      const gloom = ({ rain: .55, storm: .75, snow: .45, fog: .5, sand: .3 }[t] || 0) * a;
      const near = lerp(130, ({ fog: 25, sand: 25, storm: 40, snow: 45, rain: 60 }[t] || 130), a);
      const far = lerp(800, ({ fog: 240, sand: 260, storm: 330, snow: 350, rain: 450 }[t] || 800), a);
      const hour = this.def.hour + lapFrac * this.def.span;
      const focus = new T.Vector3(this.player.x, this.player.y, this.player.z);
      this.day = this.sky.set(hour, gloom, near, far, focus);
      this.flash = Math.max(0, (this.flash || 0) - dt * 4);
      if (t === 'storm' && Math.random() < dt * .12) { this.flash = 1; TG.audio.sfx('crash', .25); }
      this.sky.hemi.intensity += this.flash * 1.6;
    }

    drivePlayer(c, input, dt, racing) {
      const st = c.stats, tr = this.track;
      const fx = Math.sin(c.heading), fz = Math.cos(c.heading), rx = -fz, rz = fx;
      let vf = c.vx * fx + c.vz * fz, vl = c.vx * rx + c.vz * rz;
      const proj0 = tr.project(c.x, c.z, c.idx);
      const offroad = Math.abs(proj0.d) > tr.half + .9;
      let grip = this.gripFactor + st.wet * (1 - this.gripFactor) * 3;
      if (offroad) grip *= .75;
      if (c.oil > 0) { c.oil -= dt; grip *= .35; }

      const top = st.top / 3.6 * (.88 + .12 * c.health);
      const wantsNitro = input.nitro && c.nitro > .02 && vf > 4 && racing;
      if (wantsNitro && !c.boosting) TG.audio.sfx('nitro');
      c.boosting = wantsNitro;
      if (c.boosting) c.nitro = Math.max(0, c.nitro - dt * .34 / st.nitroCap);
      else c.nitro = Math.min(1, c.nitro + dt * (.022 + (c.slip > 4 ? .08 : 0)));

      const limit = top * (c.boosting ? 1.17 : 1) * (offroad ? .6 : 1);
      if (racing && (input.gas || c.boosting)) {
        const ratio = Math.max(0, vf / limit), lowBoost = 1 + st.trans * .03 * (1 - ratio);
        if (vf < limit) vf += st.accel * lowBoost * (1 - ratio * ratio * .82) * (c.boosting ? 1.6 * st.nitroPow : 1) * (c.shiftT > 0 ? .5 : 1) * dt;
      }
      if (vf > limit) vf -= (vf - limit) * Math.min(1, dt * 1.6);
      if (input.brake && racing) {
        if (vf > 1) { if (!c.braking && vf > 30) TG.audio.sfx('brake'); vf -= st.brake * (.55 + .45 * grip) * dt; }
        else if (!input.gas) vf = Math.max(-11, vf - 8 * dt);
      }
      c.braking = input.brake;
      if (!input.gas && !input.brake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), (3 + Math.abs(vf) * .04) * dt);
      if (input.hand) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 6 * dt);

      c.steer += clamp(input.steer - c.steer, -dt * 5.5, dt * 5.5);
      const speed = Math.abs(vf);
      let yaw = Math.min(2.1 / (1 + speed / 70), st.grip * grip * (input.hand ? 1.55 : 1.08) / Math.max(speed, 1)) * Math.min(1, speed / 9);
      let turn = -c.steer * yaw * Math.sign(vf || 1);
      // assistência: alinha suavemente o carro ao traçado
      if (TG.save.settings.assist && !input.hand && speed > 8 && vf > 0) {
        let diff = proj0.p.ang - c.heading; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        if (Math.abs(diff) < 1.2) turn += diff * (Math.abs(input.steer) > .1 ? .25 : .9) + proj0.p.k * speed * .45;
      }
      if (racing) c.heading += turn * dt;

      const hold = input.hand ? 1.3 : (4 + st.stab * .08) * grip;
      const nfx = Math.sin(c.heading), nfz = Math.cos(c.heading), nrx = -nfz, nrz = nfx;
      let wx = fx * vf + rx * vl, wz = fz * vf + rz * vl;
      vf = wx * nfx + wz * nfz; vl = wx * nrx + wz * nrz;
      const lost = vl * (1 - Math.exp(-hold * dt));
      vl -= lost; vf += Math.abs(lost) * (input.hand ? .12 : .35) * Math.sign(vf);
      c.slip = Math.abs(vl);
      c.vx = nfx * vf + nrx * vl; c.vz = nfz * vf + nrz * vl;
      c.x += c.vx * dt; c.z += c.vz * dt;
      c.v = vf;

      // muros
      const proj = tr.project(c.x, c.z, c.idx);
      c.idx = proj.i; c.d = proj.d; c.s = proj.s; c.y = proj.y;
      const lim = proj.p.limit;
      if (Math.abs(c.d) > lim) {
        const side = Math.sign(c.d), excess = Math.abs(c.d) - lim, p = proj.p;
        c.x -= p.rx * excess * side; c.z -= p.rz * excess * side; c.d = lim * side;
        const out = (c.vx * p.rx + c.vz * p.rz) * side;
        if (out > 0) {
          c.vx -= p.rx * out * side * 1.3; c.vz -= p.rz * out * side * 1.3;
          const loss = clamp(out / 60, .01, .35); c.vx *= 1 - loss; c.vz *= 1 - loss;
          let diff = p.ang - c.heading; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          if (Math.abs(diff) < 1.5) c.heading += diff * .35;
          if (out > 6.5) this.impact(c, out, c.x + p.rx * side, c.z + p.rz * side);
        }
      }
      if (offroad && speed > 10 && Math.random() < dt * 30) this.smoke.emit(c.x - nfx * 2 + rand(-1, 1), c.y + .2, c.z - nfz * 2 + rand(-1, 1), rand(-1, 1), rand(.5, 2), rand(-1, 1), this.def.ground, 1.5, .8, .5, 3);

      const gears = [0, .17, .31, .46, .63, .8, 1.3], r = Math.max(0, vf / top);
      let gear = 1; while (gear < 6 && r > gears[gear]) gear++;
      if (gear !== c.gear) { if (gear > c.gear) { c.shiftT = .16 - st.trans * .025; TG.audio.sfx('shift'); } c.gear = gear; }
      c.shiftT = Math.max(0, (c.shiftT || 0) - dt);
      c.rpm = racing ? clamp(.25 + .75 * (r - gears[gear - 1]) / (gears[gear] - gears[gear - 1]), .12, 1.05) : (input.gas ? .7 + Math.sin(this.time * 30) * .05 : .15);
      if (c.slip > 4 && speed > 15 && !offroad) this.stats.drift += c.slip * speed * dt * .12;
      this.stats.maxSpeed = Math.max(this.stats.maxSpeed, speed * 3.6);
      if (proj.p.ang !== undefined && speed > 8) {
        const dot = nfx * proj.p.tx + nfz * proj.p.tz;
        if (dot < -.4 && vf > 0) this.toast('⚠ CONTRAMÃO', .3);
      }
    }

    driveAI(c, dt) {
      const tr = this.track, st = c.stats, p = this.player;
      if (this.clock < c.react && this.state !== 'finished') return;
      const grip = st.grip * (this.gripFactor || 1) * .95 * c.skill;
      const gap = c.progress - p.progress;
      const rubber = c.player ? .75 : 1 - clamp(gap / 500, -.075, .085);
      let target = st.top / 3.6 * c.skill * rubber;
      const range = c.v * c.v / (2 * st.brake) + 30, i0 = Math.floor((((c.progress % tr.length) + tr.length) % tr.length) / tr.step);
      for (let j = 0; j * tr.step < range; j += 2) {
        const k = Math.abs(tr.at(i0 + j).k);
        if (k < .002) continue;
        target = Math.min(target, Math.sqrt(grip / k * 1.15 + 2 * st.brake * .65 * j * tr.step));
      }
      // erros ocasionais de pilotagem
      c.mistakeT -= dt;
      if (c.mistakeT <= 0 && !c.player) {
        c.mistake = rand(.5, 1.4); c.mistakeT = rand(7, 22) * c.skill * (this.cfg.difficulty === 'champ' ? 1.8 : 1);
        c.mistakeType = Math.random() < .5 ? 'late' : 'wide'; c.mistakeDir = Math.random() < .5 ? -1 : 1;
      }
      let line = clamp(-tr.at(i0 + 8).k * 260, -4.8, 4.8) + Math.sin(c.progress * .011 + c.skill * 90) * 1.4;
      if (c.mistake > 0) {
        c.mistake -= dt;
        if (c.mistakeType === 'late') { target *= 1.1; line += c.mistakeDir * 3.5; }
        else { target *= .84; line += c.mistakeDir * 3; }
      }
      // ultrapassar e defender
      for (const o of this.cars) {
        if (o === c) continue;
        const ds = o.progress - c.progress, dd = o.d - c.aiD;
        if (ds > 0 && ds < 6 + c.v * .35 && Math.abs(dd) < 2.8 && o.v < c.v + 4) {
          line = o.d > 0 ? o.d - 3.4 : o.d + 3.4;
          if (ds < 6 && Math.abs(o.d - c.d) < 1.9) target = Math.min(target, o.v * .97);
        } else if (ds < -4 && ds > -16 && o.v > c.v - 1 && !o.finished && c.skill > .97) {
          line = lerp(line, o.d, .55);
        }
      }
      // desvia de cones e barris à frente
      for (const o of tr.obstacles) {
        if (o.kind === 'oil' || o.fly > 0 || c.mistake > 0) continue;
        const ds = ((o.s - c.progress) % tr.length + tr.length) % tr.length;
        if (ds < 10 + c.v * .6 && Math.abs(line - o.d) < 2.4) line = o.d - Math.sign(o.d) * 2.6;
      }
      line = clamp(line, -(tr.half - 1.2), tr.half - 1.2);
      const lim = tr.at(i0).limit - 1.2;
      const oldD = c.d;
      c.aiD = line;
      c.d += clamp(line - c.d, -dt * 5, dt * 5) * clamp(c.v / 12, 0, 1);
      c.d = clamp(c.d, -lim, lim);
      // nitro em retas
      if (c.boostT > 0) c.boostT -= dt;
      else if (!c.player && c.nitro > .5 && Math.abs(tr.at(i0 + 15).k) < .003 && Math.random() < dt * (gap < 0 ? .5 : .15)) { c.boostT = 1.4; c.nitro = 0; }
      c.nitro = Math.min(1, c.nitro + dt * .05);
      c.boosting = c.boostT > 0;
      if (c.boosting) target *= 1.1;
      const top = st.top / 3.6 * 1.12;
      if (c.v < target) c.v += st.accel * (1 - Math.min(.82, (c.v / top) ** 2 * .9)) * (c.boosting ? 1.5 : 1) * (.9 + c.skill * .1) * dt;
      else c.v -= Math.min(c.v - target, st.brake * dt);
      c.progress += c.v * dt;
      const f = tr.frame(c.progress, c.d);
      c.x = f.x; c.y = f.y; c.z = f.z; c.idx = f.i; c.s = f.i * tr.step;
      const lat = dt > 0 ? (c.d - oldD) / dt : 0;
      const heading = f.ang - Math.atan2(lat, Math.max(8, c.v));
      c.steer = clamp(-f.p.k * 30 + lat * .15, -1, 1);
      c.slip = Math.max(0, Math.abs(f.k) * c.v * c.v - grip * .8) * .25;
      c.heading = heading;
      c.vx = Math.sin(heading) * c.v; c.vz = Math.cos(heading) * c.v;
    }

    collisions(dt) {
      const tr = this.track, L = tr.length, cars = this.cars;
      for (const c of cars) c.hitCd = Math.max(0, c.hitCd - dt);
      for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i], b = cars[j];
        let ds = a.progress - b.progress; ds = ((ds % L) + L * 1.5) % L - L / 2;
        const dd = a.d - b.d;
        if (Math.abs(ds) > 4.4 || Math.abs(dd) > 2.05) continue;
        const ox = 4.4 - Math.abs(ds), oy = 2.05 - Math.abs(dd), impact = Math.abs(a.v - b.v);
        if (oy < ox * .8) { // lado a lado
          const s = Math.sign(dd) || 1;
          this.shift(a, 0, s * oy * .5); this.shift(b, 0, -s * oy * .5);
          a.v *= 1 - dt * .4; b.v *= 1 - dt * .4;
        } else { // traseira
          const front = ds > 0 ? a : b, back = ds > 0 ? b : a;
          this.shift(front, ox * .5, 0); this.shift(back, -ox * .5, 0);
          if (back.v > front.v) {
            const dv = back.v - front.v;
            this.setSpeed(front, front.v + dv * .45); this.setSpeed(back, back.v - dv * .6);
          }
        }
        // encostões leves não contam como batida nem causam dano
        if ((a.player || b.player) && impact > 4 && this.player.hitCd <= 0 && this.state === 'racing')
          this.impact(this.player, 5 + impact, (a.x + b.x) / 2, (a.z + b.z) / 2);
      }
      for (const o of tr.obstacles) {
        if (o.fly > 0) continue;
        for (const c of cars) {
          let ds = c.progress - o.s; ds = ((ds % L) + L * 1.5) % L - L / 2;
          if (Math.abs(ds) > 2.2 || Math.abs(c.d - o.d) > (o.kind === 'oil' ? 2 : 1.5)) continue;
          if (o.kind === 'oil') { if (c.player && c.oil <= 0 && c.v > 15) { c.oil = .9; this.toast('ÓLEO NA PISTA!'); c.vx += rand(-4, 4); } continue; }
          o.fly = 4; o.vel.set(c.vx * .8 + rand(-5, 5), rand(6, 10), c.vz * .8 + rand(-5, 5));
          this.setSpeed(c, c.v * (o.kind === 'barrel' ? .6 : .9));
          if (c.player) this.impact(c, o.kind === 'barrel' ? 16 : 6, c.x, c.z);
        }
      }
    }

    shift(c, ds, dd) {
      const f = this.track.frame(c.progress, c.d);
      if (c.player) {
        c.x += f.p.tx * ds + f.p.rx * dd; c.z += f.p.tz * ds + f.p.rz * dd;
      } else { c.progress += ds; }
      c.d = clamp(c.d + dd, -f.p.limit + (c.player ? 0 : 1), f.p.limit - (c.player ? 0 : 1));
    }
    setSpeed(c, v) {
      if (c.player) {
        if (Math.abs(c.v) > 2) { const k = v / c.v; c.vx *= k; c.vz *= k; }
        else { c.vx = Math.sin(c.heading) * v; c.vz = Math.cos(c.heading) * v; }
      }
      c.v = v;
    }

    impact(c, force, x, z) {
      if (c.hitCd > 0) return;
      c.hitCd = .9;
      const power = clamp(force / 30, .1, 1);
      for (let i = 0; i < 10 + power * 30; i++) this.sparks.emit(x, c.y + .6, z, rand(-9, 9) + c.vx * .6, rand(1, 8), rand(-9, 9) + c.vz * .6, i % 3 ? 0xffb020 : 0xffffff, rand(.15, .35), rand(.2, .6), 1, 0, 22);
      if (!c.player) return;
      c.health = Math.max(.1, c.health - power * .055 * (1.4 - c.stats.dur / 100));
      c.bounce = power;
      this.shake = power; this.stats.hits++;
      TG.audio.sfx('crash', power);
      this.event(power * 3, 'Colisão');
      // o navegador só permite vibrar depois que o usuário interagiu com a página
      if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(40 + power * 80);
    }

    progressCar(c) {
      const tr = this.track, L = tr.length;
      if (c.player && this.state !== 'finished') {
        let ds = c.s - (((c.progress % L) + L) % L);
        ds = ((ds % L) + L * 1.5) % L - L / 2;
        if (Math.abs(ds) < 40) c.progress += ds;
      }
      if (c.finished) return;
      const lapsDone = Math.floor(c.progress / L);
      const check = Math.floor(c.progress / (L / 4));
      if (check > c.check) {
        c.check = check;
        if (c.player && check % 4 !== 0) { c.nitro = Math.min(1, c.nitro + .15); this.toast(`CHECKPOINT ${check % 4}/3 · ${TG.fmtTime(this.clock - c.lapStart)}`); TG.audio.sfx('check'); }
      }
      if (lapsDone >= c.lap) {
        const t = this.clock - c.lapStart;
        c.lastLap = t; c.lapStart = this.clock;
        const best = t < c.bestLap; if (best) c.bestLap = t;
        c.lap = lapsDone + 1;
        if (c.player) this.playerLap(t, c.lap);
        if (lapsDone >= this.cfg.laps) { c.finished = true; c.finishTime = this.clock; if (c.player) this.finishPlayer(); }
      }
    }

    playerLap(t, lap) {
      const rec = TG.save.records[this.def.id];
      const record = !rec || t < rec.time;
      if (record) {
        TG.save.records[this.def.id] = { time: t, car: this.player.def.name };
        if (this.lapTrace && this.lapTrace.length > 20) TG.save.ghosts[this.def.id] = { car: this.player.def.id, mirror: !!this.cfg.mirror, pts: this.lapTrace };
        TG.persist();
      }
      this.lapTrace = [];
      TG.audio.sfx('check');
      if (lap <= this.cfg.laps) this.toast((record ? '★ NOVO RECORDE ' : 'VOLTA ') + TG.fmtTime(t) + (lap === this.cfg.laps ? ' · ÚLTIMA VOLTA!' : ''), 2.5);
    }

    updateGhost() {
      const p = this.player;
      // grava o trajeto da volta atual (10 Hz)
      this.lapTrace = this.lapTrace || [];
      if (this.state === 'racing' && this.cfg.mode === 'time') {
        const idx = Math.floor((this.clock - p.lapStart) * 10);
        while (this.lapTrace.length <= idx && idx < 3000) this.lapTrace.push([+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1), +p.heading.toFixed(2)]);
      }
      if (!this.ghost) return;
      const g = this.ghost, pt = g.data.pts[Math.floor(Math.max(0, this.clock - p.lapStart) * 10)];
      g.model.root.visible = !!pt && g.data.mirror === !!this.cfg.mirror && this.clock > 0;
      if (pt) { g.model.root.position.set(pt[0], pt[1], pt[2]); g.model.root.rotation.y = pt[3]; }
    }

    ranking() {
      return this.cars.slice().sort((a, b) => {
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        if (a.finished !== b.finished) return a.finished ? -1 : 1;
        return b.progress - a.progress;
      });
    }

    trackOvertakes() {
      const p = this.player;
      for (const c of this.cars) {
        if (c.player) continue;
        const ahead = c.progress > p.progress;
        if (c.ahead && !ahead && this.clock > 3 && this.state === 'racing') {
          this.stats.overtakes++; p.nitro = Math.min(1, p.nitro + .08);
          this.toast('ULTRAPASSAGEM! +NOS'); TG.audio.sfx('pass'); this.event(2.5, 'Ultrapassagem');
        }
        c.ahead = ahead;
      }
    }

    event(score, label) {
      const last = this.events[this.events.length - 1];
      if (last && this.clock - last.t < 4) { last.score += score; return; }
      this.events.push({ frame: this.frames.length, t: this.clock, score, label });
    }

    poseCar(c, dt) {
      const m = c.model, f = this.track.at(c.idx);
      const along = Math.cos(c.heading - f.ang);
      m.root.position.set(c.x, c.y + .02, c.z);
      m.root.rotation.order = 'YXZ';
      m.root.rotation.set(-Math.atan(f.slope) * along, c.heading, 0);
      if (!dt) return;
      c.spin += c.v * dt / .38;
      m.wheels.forEach(w => w.rotation.x = c.spin);
      m.pivots.forEach(p => p.rotation.y = -c.steer * .42);
      // suspensão: rolagem em curvas, mergulho em frenagem e trepidação
      const accel = (c.v - (c.prevV || 0)) / dt; c.prevV = c.v;
      const soft = 1.3 - (c.stats.stab / 100);
      c.roll += (clamp(c.steer * c.v * .0022, -.09, .09) * soft - c.roll) * Math.min(1, dt * 7);
      c.pitch += (clamp(-accel * .0028, -.05, .06) * soft - c.pitch) * Math.min(1, dt * 6);
      c.bounce *= Math.exp(-dt * 4);
      m.chassis.rotation.set(c.pitch, 0, c.roll);
      m.chassis.position.y = -m.drop + Math.sin(this.time * 38 + c.x) * .004 * Math.min(1, c.v / 30) + Math.sin(this.time * 24) * c.bounce * .12;
      m.tail.emissiveIntensity = c.braking || accel < -6 ? 2.2 : .5;
      m.flames.forEach(fl => { fl.visible = c.boosting; fl.scale.set(1, rand(.7, 1.4), 1); });
    }

    effects(c, dt) {
      if (Math.abs(c.x - this.camera.position.x) > 90 || Math.abs(c.z - this.camera.position.z) > 90) return;
      const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
      const burnout = c.player && this.clock < 1.2 && this.clock > 0 && c.v < 18;
      const drifting = (c.slip > 3.5 && c.v > 10) || burnout;
      const spray = this.wet > .3 && c.v > 20;
      if ((drifting || spray) && Math.random() < dt * 45) for (const side of [-.85, .85]) {
        const x = c.x - fx * 1.5 - fz * side, z = c.z - fz * 1.5 + fx * side;
        this.smoke.emit(x, c.y + .25, z, c.vx * .2 + rand(-1, 1), rand(.4, 1.8), c.vz * .2 + rand(-1, 1), drifting ? 0xd8dbe2 : 0xaac4dd, 1, drifting ? .9 : .5, drifting ? .45 : .3, 3.5);
      }
      if (c.boosting) this.sparks.emit(c.x - fx * 2.6, c.y + .4, c.z - fz * 2.6, c.vx * .7, rand(-.5, .8), c.vz * .7, 0x3399ff, .9, .18, .9);
      if (c.player && c.health < .5 && Math.random() < dt * 12) this.smoke.emit(c.x + fx * 1.6, c.y + 1, c.z + fz * 1.6, rand(-.5, .5), 2, rand(-.5, .5), 0x333338, 1, 1.2, .5, 2);
    }

    finishPlayer() {
      this.state = 'finished'; this.finishT = 0; this.player.d = clamp(this.player.d, -6, 6);
      this.player.aiD = this.player.d;
      const pos = this.ranking().indexOf(this.player) + 1;
      this.finalPos = pos;
      this.message(this.cfg.mode === 'time' ? 'FIM!' : pos === 1 ? '🏁 VITÓRIA!' : `🏁 ${pos}º LUGAR`);
      $('h-toast').textContent = ''; $('h-near').innerHTML = '';
      TG.audio.sfx(pos <= 3 ? 'win' : 'check');
      this.event(10, 'Bandeirada');
    }

    finishFlow(dt) {
      if (this.state !== 'finished') return;
      this.finishT += dt;
      const p = this.player;
      if (this.finalPos <= 3 && this.cfg.mode !== 'time' && Math.random() < dt * 40) {
        const color = [0xff2d55, 0xffd60a, 0x19e3ff, 0x34e36b][Math.floor(Math.random() * 4)];
        this.sparks.emit(p.x + rand(-6, 6), p.y + rand(4, 8), p.z + rand(-6, 6), p.vx * .7, rand(-2, 0), p.vz * .7, color, .45, 2, 1, 0, 2);
      }
      if (this.finishT > 6) this.end();
    }

    end() {
      if (this.ended) return;
      this.ended = true;
      const L = this.track.length, total = L * this.cfg.laps, me = this.player;
      const order = this.ranking();
      const results = order.map((c, i) => ({
        id: c.id, name: c.name, car: c.def.name, pos: i + 1, player: c.player,
        time: c.finished ? c.finishTime : this.clock + (total - c.progress) / Math.max(25, c.stats.top / 3.6 * .8)
      }));
      this.state = 'over';
      TG.audio.stopEngine();
      this.cfg.onEnd({ results, pos: me && this.finalPos, time: me.finishTime, bestLap: me.bestLap, health: me.health, ...this.stats, drift: Math.round(this.stats.drift) });
    }

    /* ---------- replay ---------- */
    record(dt) {
      this.recT += dt;
      if (this.recT < .05 || this.state === 'countdown' || this.frames.length > 7000) return;
      this.recT = 0;
      this.frames.push(this.cars.map(c => [c.x, c.y, c.z, c.heading, c.v, c.idx, c.steer, c.boosting ? 1 : 0]));
    }

    startReplay(done) {
      const picks = this.events.slice().sort((a, b) => b.score - a.score).slice(0, 4).sort((a, b) => a.frame - b.frame);
      if (!picks.length) picks.push({ frame: Math.max(0, this.frames.length - 160), label: 'Chegada' });
      this.replay = { clips: picks.map(e => ({ from: Math.max(0, e.frame - 60), to: Math.min(this.frames.length - 2, e.frame + 70), label: e.label })), clip: 0, f: -1, done };
      this.state = 'replay'; this.snapCam = true;
      $('hud').classList.add('hidden');
      TG.audio.startEngine();
    }

    updateReplay(dt) {
      const r = this.replay, clip = r.clips[r.clip];
      if (!clip) return this.stopReplay();
      if (r.f < 0) r.f = clip.from;
      r.f += dt * 20 * .85; this.time += dt;
      if (r.f >= clip.to) { r.clip++; r.f = -1; this.snapCam = true; return; }
      const i = Math.floor(r.f), k = r.f - i, a = this.frames[i], b = this.frames[i + 1];
      this.cars.forEach((c, n) => {
        const A = a[n], B = b[n];
        c.x = lerp(A[0], B[0], k); c.y = lerp(A[1], B[1], k); c.z = lerp(A[2], B[2], k);
        let dh = B[3] - A[3]; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        c.heading = A[3] + dh * k; c.v = lerp(A[4], B[4], k); c.idx = A[5]; c.steer = A[6]; c.boosting = !!A[7]; c.slip = 0;
        this.poseCar(c, dt); this.effects(c, dt);
      });
      this.commonUpdate(dt);
      const sunOffset = this.sky.sun.position.clone().sub(this.sky.sun.target.position);
      this.sky.sun.target.position.set(this.player.x, this.player.y, this.player.z);
      this.sky.sun.position.copy(this.sky.sun.target.position).add(sunOffset);
      const p = this.player, mode = r.clip % 3, cam = this.camera;
      const target = new T.Vector3(p.x, p.y + 1, p.z);
      if (mode === 0) { // câmera de pista
        if (this.snapCam) { const f = this.track.frame(this.track.at(this.frames[Math.max(0, Math.min(clip.to - 30, this.frames.length - 1))][this.cars.indexOf(p)][5]).s, 9); this.camPos.set(f.x, f.y + 4, f.z); this.snapCam = false; }
        cam.position.copy(this.camPos); cam.fov = clamp(1400 / cam.position.distanceTo(target), 22, 65);
      } else if (mode === 1) { // órbita
        const ang = this.time * .7; cam.position.set(p.x + Math.sin(ang) * 8, p.y + 2.4, p.z + Math.cos(ang) * 8); cam.fov = 58;
      } else { // helicóptero
        cam.position.set(p.x - Math.sin(p.heading) * 16, p.y + (this.track.at(p.idx).tunnel ? 4 : 15), p.z - Math.cos(p.heading) * 16); cam.fov = 55;
      }
      cam.lookAt(target); cam.updateProjectionMatrix();
      this.sky.dome.position.copy(cam.position);
      const label = $('replay-label');
      if (label) label.textContent = '🎬 ' + clip.label.toUpperCase();
      TG.audio.update(clamp((p.v % 18) / 18 + .2, 0, 1), 1, 0, p.v, p.boosting);
    }

    stopReplay() {
      const done = this.replay && this.replay.done;
      this.replay = null; this.state = 'over';
      TG.audio.stopEngine();
      done && done();
    }

    /* ---------- câmera ---------- */
    updateCamera(dt) {
      const p = this.player, cam = this.camera, mode = TG.save.settings.camera;
      const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
      let pos, look, stiff = 9;
      if (this.state === 'finished') {
        const a = p.heading + Math.PI * .15 + this.finishT * .75, r = 7.5 - Math.min(2, this.finishT * .4);
        pos = new T.Vector3(p.x + Math.sin(a) * r, p.y + 1.6 + Math.sin(this.finishT) * .5, p.z + Math.cos(a) * r);
        look = new T.Vector3(p.x, p.y + .8, p.z); stiff = 30;
      } else if (this.state === 'countdown' && this.clock < -1.2) {
        const k = clamp((-1.2 - this.clock) / 2.4, 0, 1), a = p.heading + Math.PI + k * 2.6;
        pos = new T.Vector3(p.x + Math.sin(a) * (7 + k * 5), p.y + 2.7 + k * 4, p.z + Math.cos(a) * (7 + k * 5));
        look = new T.Vector3(p.x, p.y + 1, p.z); stiff = 30;
      } else if (mode === 2) {
        pos = new T.Vector3(p.x + fx * .3, p.y + 1.5, p.z + fz * .3);
        look = new T.Vector3(p.x + fx * 20, p.y + 1.1, p.z + fz * 20); stiff = 60;
      } else {
        const dist = mode === 1 ? 10.5 : 7.2, h = mode === 1 ? 4.3 : 2.9;
        const velA = p.v > 6 ? Math.atan2(p.vx, p.vz) : p.heading;
        let diff = velA - p.heading; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        const a = p.heading + diff * .5;
        pos = new T.Vector3(p.x - Math.sin(a) * dist, p.y + h, p.z - Math.cos(a) * dist);
        look = new T.Vector3(p.x + Math.sin(a) * 4, p.y + 1.1, p.z + Math.cos(a) * 4);
      }
      if (this.snapCam) { this.camPos.copy(pos); this.camLook.copy(look); this.snapCam = false; }
      const k = 1 - Math.exp(-stiff * dt);
      this.camPos.lerp(pos, k); this.camLook.lerp(look, 1 - Math.exp(-18 * dt));
      // compensa o atraso em alta velocidade
      this.camPos.x += p.vx * dt * (1 - k); this.camPos.z += p.vz * dt * (1 - k);
      cam.position.copy(this.camPos);
      this.shake *= Math.exp(-dt * 6);
      cam.position.x += rand(-1, 1) * this.shake * .4; cam.position.y += rand(-1, 1) * this.shake * .3;
      cam.lookAt(this.camLook);
      const portrait = innerHeight > innerWidth ? 12 : 0;
      const fov = 62 + portrait + clamp(p.v / 100, 0, 1) * 14 + (p.boosting ? 9 : 0);
      cam.fov = lerp(cam.fov, this.state === 'finished' ? 55 : fov, Math.min(1, dt * 5));
      cam.updateProjectionMatrix();
      this.sky.dome.position.copy(cam.position);
      const night = 1 - this.day;
      this.headlight.intensity = night * 2.2 + (this.track.at(p.idx).tunnel ? 1.2 : 0);
      this.headlight.position.set(p.x + fx * 2, p.y + 1.1, p.z + fz * 2);
      this.headlight.target.position.set(p.x + fx * 25, p.y, p.z + fz * 25);
    }

    /* ---------- HUD ---------- */
    initHud() {
      $('hud').classList.remove('hidden');
      $('h-msg').textContent = ''; $('h-toast').textContent = ''; $('h-near').innerHTML = '';
      $('h-board').innerHTML = '';
      const S = this.track.samples, xs = S.map(p => -p.x), zs = S.map(p => p.z);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
      const scale = 190 / Math.max(maxX - minX, maxZ - minZ);
      this.map = (x, z) => [110 + (-x - (minX + maxX) / 2) * scale, 110 - (z - (minZ + maxZ) / 2) * scale];
      this.speedfx = $('speedfx'); this.speedfx.width = innerWidth; this.speedfx.height = innerHeight;
    }

    message(text) {
      const el = $('h-msg'); el.textContent = text; el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse');
      this.msgT = 1.1;
    }
    toast(text, dur = 1.6) { $('h-toast').textContent = text; this.toastT = dur; }

    updateHud(dt) {
      const p = this.player;
      if (this.msgT > 0 && (this.msgT -= dt) <= 0) $('h-msg').textContent = '';
      if (this.toastT > 0 && (this.toastT -= dt) <= 0) $('h-toast').textContent = '';
      this.drawSpeedLines();
      $('h-nitro').style.transform = `scaleX(${p.nitro})`;
      $('h-health').style.transform = `scaleX(${p.health})`;
      $('h-time').textContent = TG.fmtTime(Math.max(0, this.clock));
      this.hudT -= dt;
      if (this.hudT > 0) return;
      this.hudT = .05;
      const order = this.ranking(), pos = order.indexOf(p) + 1;
      $('h-pos').textContent = pos; $('h-total').textContent = '/' + this.cars.length;
      $('h-lap').textContent = `${Math.min(p.lap, this.cfg.laps)}/${this.cfg.laps}`;
      const rec = TG.save.records[this.def.id];
      $('h-best').textContent = this.cfg.mode === 'time' && rec ? 'REC ' + TG.fmtTime(rec.time) : TG.fmtTime(p.bestLap);
      const start = Math.max(0, Math.min(pos - 3, order.length - 5));
      $('h-board').innerHTML = this.cars.length < 2 ? '' : order.slice(start, start + 5).map((c, i) => {
        const gap = (c.progress - p.progress) / Math.max(20, p.v);
        return `<li class="${c.player ? 'me' : ''}"><span>${start + i + 1}. ${c.name.replace(/[<>&]/g, '').split(' ')[0]}</span><span>${c.player ? '' : (gap > 0 ? '+' : '') + gap.toFixed(1)}</span></li>`;
      }).join('');

      // adversários próximos
      let near = '';
      const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
      for (const c of this.cars) {
        if (c === p) continue;
        const dx = c.x - p.x, dz = c.z - p.z, ahead = dx * fx + dz * fz, right = -dx * fz + dz * fx;
        if (ahead < 1.5 && ahead > -22 && Math.abs(right) < 10) near += `<b style="left:${clamp(50 + right * 5, 8, 92)}%;opacity:${clamp(1.1 + ahead / 22, .25, 1)}">▲</b>`;
      }
      $('h-near').innerHTML = near;
      this.drawSpeedo(); this.drawMap();
    }

    drawSpeedo() {
      const g = $('speedo').getContext('2d'), p = this.player, kmh = Math.round(Math.abs(p.v) * 3.6);
      g.clearRect(0, 0, 300, 300);
      g.fillStyle = 'rgba(6,9,20,.78)'; g.beginPath(); g.arc(150, 150, 142, 0, 7); g.fill();
      const a0 = Math.PI * .75, span = Math.PI * 1.5;
      g.lineWidth = 16; g.strokeStyle = '#ffffff20'; g.beginPath(); g.arc(150, 150, 122, a0, a0 + span); g.stroke();
      const grad = g.createLinearGradient(0, 300, 300, 0); grad.addColorStop(0, '#19e3ff'); grad.addColorStop(.6, '#ffd60a'); grad.addColorStop(1, '#ff2d55');
      g.strokeStyle = grad; g.beginPath(); g.arc(150, 150, 122, a0, a0 + span * clamp(p.rpm, 0, 1)); g.stroke();
      g.textAlign = 'center'; g.fillStyle = '#fff';
      g.font = '900 70px Orbitron, sans-serif'; g.fillText(kmh, 150, 162);
      g.font = '700 18px Orbitron, sans-serif'; g.fillStyle = '#9fb0d0'; g.fillText('KM/H', 150, 190);
      g.font = '900 36px Orbitron, sans-serif'; g.fillStyle = '#ffd60a'; g.fillText(p.v < -.5 ? 'R' : kmh < 1 ? 'N' : p.gear, 150, 242);
      // indicador de velocidade relativa ao máximo do carro
      g.fillStyle = '#ffffff22'; g.fillRect(90, 80, 120, 8);
      g.fillStyle = p.boosting ? '#19e3ff' : '#ff8a00'; g.fillRect(90, 80, 120 * clamp(kmh / (p.stats.top * 1.17), 0, 1), 8);
    }

    drawMap() {
      const g = $('minimap').getContext('2d');
      g.clearRect(0, 0, 220, 220);
      g.lineJoin = 'round';
      [[11, 'rgba(0,0,0,.65)'], [4, '#dfe6ff']].forEach(([w, c]) => {
        g.lineWidth = w; g.strokeStyle = c; g.beginPath();
        this.track.samples.forEach((p, i) => { const [x, y] = this.map(p.x, p.z); i ? g.lineTo(x, y) : g.moveTo(x, y); });
        g.closePath(); g.stroke();
      });
      const [sx, sy] = this.map(this.track.samples[0].x, this.track.samples[0].z);
      g.fillStyle = '#34e36b'; g.fillRect(sx - 5, sy - 5, 10, 10);
      for (const c of this.cars.slice().sort((a, b) => a.player - b.player)) {
        const [x, y] = this.map(c.x, c.z);
        g.fillStyle = c.player ? '#ffd60a' : '#ff2d55'; g.beginPath(); g.arc(x, y, c.player ? 7 : 4.5, 0, 7); g.fill();
      }
    }

    drawSpeedLines() {
      const cv = this.speedfx, g = cv.getContext('2d'), p = this.player;
      g.clearRect(0, 0, cv.width, cv.height);
      const k = clamp((p.v - 45) / 45, 0, 1) + (p.boosting ? .8 : 0);
      if (k <= 0) return;
      const cx = cv.width / 2, cy = cv.height / 2, R = Math.hypot(cx, cy);
      g.strokeStyle = p.boosting ? 'rgba(120,220,255,.4)' : 'rgba(255,255,255,.2)'; g.lineWidth = 2;
      g.beginPath();
      for (let i = 0; i < 40 * k; i++) {
        const a = Math.random() * Math.PI * 2, r = R * rand(.6, .95), l = R * rand(.05, .2) * k;
        g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.lineTo(cx + Math.cos(a) * (r + l), cy + Math.sin(a) * (r + l));
      }
      g.stroke();
    }

    resize() {
      this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
      this.speedfx.width = innerWidth; this.speedfx.height = innerHeight;
    }

    render() { this.renderer.render(this.scene, this.camera); }

    dispose() {
      this.active = false;
      TG.audio.stopEngine();
      $('hud').classList.add('hidden');
      // libera memória de vídeo (o three reenvia recursos compartilhados se forem reutilizados)
      this.scene.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          ['map', 'emissiveMap'].forEach(k => o.material[k] && o.material[k].dispose());
          o.material.dispose();
        }
      });
      if (this.sky.sun.shadow.map) this.sky.sun.shadow.map.dispose();
      this.renderer.renderLists.dispose();
    }
  }
  TG.Race = Race;
})();
