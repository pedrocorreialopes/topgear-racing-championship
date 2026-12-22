/* Áudio 100% sintetizado (WebAudio): motor, efeitos e trilha rock-eletrônica. */
(() => {
  let ctx, master, musicBus, sfxBus, noiseBuf, engine, skid, wind, timer, nextTime = 0, step = 0, song = null;

  const SONGS = {
    menu: { bpm: 108, roots: [45, 41, 48, 43], lead: [12, 0, 15, 0, 19, 0, 17, 15, 12, 0, 10, 0, 12, 0, 0, 0] },
    race1: { bpm: 148, roots: [40, 40, 43, 45], lead: [24, 0, 24, 27, 0, 29, 0, 31, 29, 0, 27, 24, 0, 22, 24, 0] },
    race2: { bpm: 138, roots: [45, 48, 43, 41], lead: [19, 22, 24, 0, 22, 19, 0, 17, 19, 0, 0, 15, 17, 0, 19, 0] },
    race3: { bpm: 160, roots: [38, 46, 41, 43], lead: [24, 0, 31, 0, 29, 27, 29, 0, 24, 0, 22, 0, 24, 27, 29, 31] }
  };
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createDynamicsCompressor(); master.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    volumes();
    timer = setInterval(schedule, 40);
  }

  function volumes() {
    if (!ctx) return;
    musicBus.gain.value = TG.save.settings.music * .55;
    sfxBus.gain.value = TG.save.settings.sfx;
  }

  function tone(type, freq, t, dur, vol, bus, endFreq, filter) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    let out = o;
    if (filter) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; o.connect(f); out = f; }
    out.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + .02);
  }

  function noise(t, dur, vol, type, freq, bus, endFreq) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true;
    f.type = type; f.frequency.setValueAtTime(freq, t);
    if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus); s.start(t); s.stop(t + dur + .02);
  }

  function schedule() {
    if (!ctx || !song || ctx.state !== 'running') return;
    const s = SONGS[song], len = 60 / s.bpm / 4;
    if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + .05;
    while (nextTime < ctx.currentTime + .2) {
      const t = nextTime, i = step % 16, bar = Math.floor(step / 16), root = s.roots[bar % 4];
      if (i % 4 === 0) tone('sine', 140, t, .18, .9, musicBus, 45);
      if (i === 4 || i === 12) { noise(t, .16, .45, 'highpass', 1400, musicBus); tone('triangle', 190, t, .09, .3, musicBus); }
      if (i % 2 === 0) noise(t, .04, i % 4 === 2 ? .22 : .1, 'highpass', 8000, musicBus);
      if (i % 2 === 0) tone('sawtooth', hz(root - 12 + (i === 14 ? 12 : 0)), t, len * 1.8, .28, musicBus, null, 600);
      if (i === 0 || i === 6 || i === 10) [0, 7, 12].forEach(n => tone('sawtooth', hz(root + n) * 1.004, t, len * 3, .09, musicBus, null, 2200));
      const note = s.lead[i];
      if (note && bar % 8 >= 2) tone('square', hz(root + note), t, len * 1.6, .07, musicBus, null, 3500);
      nextTime += len; step++;
    }
  }

  const loopNoise = (type, freq) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = 2; g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start();
    return { s, f, g };
  };

  TG.audio = {
    init, volumes,
    music(name) { if (song !== name) { song = name; step = 0; } },
    startEngine() {
      init(); if (!ctx || engine) return;
      const g = ctx.createGain(), f = ctx.createBiquadFilter(), a = ctx.createOscillator(), b = ctx.createOscillator(), c = ctx.createOscillator();
      a.type = 'sawtooth'; b.type = 'square'; c.type = 'sawtooth'; f.type = 'lowpass'; g.gain.value = 0;
      a.connect(f); b.connect(f); c.connect(f); f.connect(g); g.connect(sfxBus); a.start(); b.start(); c.start();
      engine = { a, b, c, f, g };
      skid = loopNoise('bandpass', 1100); wind = loopNoise('lowpass', 500);
    },
    update(rpm, throttle, skidAmt, speed, nitro) {
      if (!engine) return;
      const t = ctx.currentTime, base = 42 + rpm * 165;
      engine.a.frequency.setTargetAtTime(base, t, .04);
      engine.b.frequency.setTargetAtTime(base * .5, t, .04);
      engine.c.frequency.setTargetAtTime(base * 1.51, t, .04);
      engine.f.frequency.setTargetAtTime(350 + rpm * 1500 + throttle * 900 + (nitro ? 1200 : 0), t, .05);
      engine.g.gain.setTargetAtTime(.06 + throttle * .07, t, .08);
      skid.g.gain.setTargetAtTime(Math.min(.3, skidAmt), t, .05);
      wind.g.gain.setTargetAtTime(Math.min(.22, speed / 450), t, .1);
      wind.f.frequency.setTargetAtTime(nitro ? 2200 : 500 + speed * 6, t, .1);
    },
    stopEngine() {
      if (!engine) return;
      [engine.a, engine.b, engine.c, skid.s, wind.s].forEach(n => n.stop());
      engine.g.disconnect(); skid.g.disconnect(); wind.g.disconnect();
      engine = null;
    },
    sfx(name, v = 1) {
      if (!ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      if (name === 'click') tone('square', 660, t, .07, .12, sfxBus, 990);
      if (name === 'beep') tone('square', 440, t, .25, .25, sfxBus);
      if (name === 'go') tone('square', 880, t, .6, .3, sfxBus);
      if (name === 'crash') { noise(t, .35, .7 * v, 'lowpass', 2600, sfxBus, 120); tone('sine', 110, t, .25, .7 * v, sfxBus, 35); }
      if (name === 'pass') noise(t, .45, .35, 'bandpass', 300, sfxBus, 3200);
      if (name === 'nitro') noise(t, .9, .45, 'bandpass', 500, sfxBus, 5000);
      if (name === 'shift') noise(t, .08, .2, 'lowpass', 900, sfxBus);
      if (name === 'brake') noise(t, .3, .14, 'bandpass', 2600, sfxBus, 1500);
      if (name === 'check') { tone('sine', 880, t, .15, .2, sfxBus); tone('sine', 1320, t + .1, .2, .2, sfxBus); }
      if (name === 'win') [60, 64, 67, 72, 67, 72, 76].forEach((n, i) => tone('square', hz(n), t + i * .13, .35, .16, sfxBus));
      if (name === 'buy') { tone('triangle', 988, t, .1, .3, sfxBus); tone('triangle', 1318, t + .08, .25, .3, sfxBus); }
    }
  };
})();
