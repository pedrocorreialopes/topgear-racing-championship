/* Inicialização e laço principal. */
(() => {
  const ui = document.getElementById('ui');
  if (!window.THREE) {
    ui.innerHTML = '<p style="padding:40px;pointer-events:auto">Não foi possível carregar o motor 3D. Verifique a conexão e recarregue a página.</p>';
    return;
  }
  TG.save = TG.load();

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    ui.innerHTML = '<p style="padding:40px;pointer-events:auto">Este jogo precisa de WebGL. Ative a aceleração gráfica ou use outro navegador.</p>';
    return;
  }
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  let scale = 1, slow = 0, frames = 0;
  TG.applyQuality = () => {
    const q = TG.save.settings.quality;
    const ratio = Math.min(devicePixelRatio || 1, q === 'high' ? 1.75 : q === 'medium' ? 1.25 : .85);
    renderer.setPixelRatio(ratio * scale);
    renderer.setSize(innerWidth, innerHeight, false);
  };
  TG.applyQuality();
  TG.envMap = TG.makeEnvMap(renderer);
  TG.showroom = new TG.Showroom(renderer);
  TG.race = null;

  TG.startRace = cfg => {
    TG.endRace();
    TG.input.reset();
    document.activeElement && document.activeElement.blur();
    scale = 1; TG.applyQuality();
    TG.race = new TG.Race(renderer, cfg);
  };
  TG.endRace = () => {
    if (!TG.race) return;
    TG.race.dispose();
    TG.race = null;
  };

  TG.input.onPause = () => TG.ui.pause();
  TG.input.onCamera = () => {
    TG.save.settings.camera = (TG.save.settings.camera + 1) % 3; TG.persist();
  };
  document.getElementById('h-pause').addEventListener('click', () => TG.ui.pause(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) TG.ui.pause(true); });
  addEventListener('resize', () => { TG.applyQuality(); TG.race && TG.race.resize(); });

  // o navegador só libera áudio após a primeira interação
  const unlock = () => TG.audio.init();
  addEventListener('pointerdown', unlock);
  addEventListener('keydown', unlock);
  TG.audio.music('menu');

  document.body.classList.toggle('tilt', !!TG.save.settings.tilt);
  TG.ui.show('home');

  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(.05, Math.max(0, (now - last) / 1000));
    last = now;
    const race = TG.race;
    if (race) {
      race.update(dt);
      if (TG.race) TG.race.render();
      // reduz a resolução se o aparelho não acompanhar
      frames++; if (dt > .033) slow++;
      if (frames >= 120) {
        if (slow > 70 && scale > .6) { scale -= .15; TG.applyQuality(); }
        frames = slow = 0;
      }
    } else {
      TG.showroom.update(dt);
      TG.showroom.render();
    }
  }
  requestAnimationFrame(loop);
})();
