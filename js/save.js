/* Salvamento automático em localStorage (por navegador). */
(() => {
  const KEY = 'tgrc_save_v1';
  const fresh = () => ({
    v: 1, coins: 1500, points: 0, wins: 0, races: 0, titles: [],
    current: 'falcao',
    garage: { falcao: TG.newCarState(TG.CARS[0]) },
    champ: null, season: 0, maxSeason: 0,
    records: {}, ghosts: {}, challenges: {},
    settings: { difficulty: 'normal', music: .5, sfx: .8, quality: 'high', tilt: false, assist: true, camera: 0, name: 'Você' }
  });

  TG.newCarState = c => ({
    up: {}, owned: {},
    look: { color: c.color, finish: 'gloss', wheel: 'five', rim: 'silver', decal: 'none', spoiler: 'stock', bumper: 'stock', lights: 'white', exhaust: 'single' }
  });

  TG.load = () => {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { return fresh(); }
    if (!raw) return fresh();
    try {
      const d = JSON.parse(raw), base = fresh();
      return Object.assign(base, d, { settings: Object.assign(base.settings, d.settings) });
    } catch (e) {
      // Nunca descarta um salvamento ilegível: guarda uma cópia antes de recomeçar.
      try { localStorage.setItem(KEY + '_backup_' + Date.now(), raw); } catch (_) {}
      return fresh();
    }
  };

  TG.persist = () => {
    try { localStorage.setItem(KEY, JSON.stringify(TG.save)); }
    catch (e) { console.warn('Não foi possível salvar o progresso', e); }
  };

  TG.resetSave = () => { TG.save = fresh(); TG.persist(); };

  TG.carDef = id => TG.CARS.find(c => c.id === id) || TG.CARS[0];

  TG.newChampionship = season => ({
    season, race: 0, done: false,
    table: [{ id: 'player', name: TG.save.settings.name, car: TG.save.current }]
      .concat(TG.DRIVERS.map((d, i) => {
        const pool = TG.SEASONS[season].cars;
        return { id: 'd' + i, name: d[0], car: pool[i % pool.length] };
      }))
      .map(r => Object.assign(r, { races: 0, wins: 0, podiums: 0, points: 0 }))
  });

  TG.standings = champ => champ.table.slice().sort((a, b) => b.points - a.points || b.wins - a.wins || b.podiums - a.podiums);
})();
