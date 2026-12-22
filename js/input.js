/* Teclado, toque e inclinação. */
(() => {
  const keys = {}, touch = {};
  let tiltValue = 0;

  TG.input = {
    onPause: null, onCamera: null,
    reset() { for (const k in keys) keys[k] = false; for (const k in touch) touch[k] = false; },
    read() {
      const k = (...c) => c.some(x => keys[x]);
      const left = k('KeyA', 'ArrowLeft') || touch.left, right = k('KeyD', 'ArrowRight') || touch.right;
      let steer = (right ? 1 : 0) - (left ? 1 : 0);
      if (!steer && TG.save.settings.tilt) steer = tiltValue;
      return {
        gas: !!(k('KeyW', 'ArrowUp') || touch.gas),
        brake: !!(k('KeyS', 'ArrowDown') || touch.brake),
        hand: !!(k('Space') || touch.hand),
        nitro: !!(k('ShiftLeft', 'ShiftRight') || touch.nitro),
        steer
      };
    },
    async enableTilt() {
      const D = window.DeviceOrientationEvent;
      if (!D) return false;
      if (typeof D.requestPermission === 'function') {
        try { return (await D.requestPermission()) === 'granted'; } catch (e) { return false; }
      }
      return true;
    }
  };

  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    keys[e.code] = true;
    if (e.code === 'Escape' || e.code === 'KeyP') TG.input.onPause && TG.input.onPause();
    if (e.code === 'KeyC') TG.input.onCamera && TG.input.onCamera();
    if (e.code === 'Space' || e.code.startsWith('Arrow')) { if (TG.race && TG.race.active) e.preventDefault(); }
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  window.addEventListener('blur', () => TG.input.reset());

  window.addEventListener('deviceorientation', e => {
    const angle = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    let v = e.gamma || 0;
    if (angle === 90) v = e.beta || 0;
    else if (angle === -90 || angle === 270) v = -(e.beta || 0);
    tiltValue = Math.abs(v) < 2 ? 0 : Math.max(-1, Math.min(1, v / 25));
  });

  document.querySelectorAll('[data-touch]').forEach(btn => {
    const name = btn.dataset.touch;
    const set = on => e => { e.preventDefault(); touch[name] = on; btn.classList.toggle('down', on); };
    btn.addEventListener('pointerdown', set(true));
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => btn.addEventListener(t, set(false)));
    btn.addEventListener('contextmenu', e => e.preventDefault());
  });

  if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
  window.addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true, passive: true });
})();
