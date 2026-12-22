/* Telas, menus, economia, campeonato e resultados. */
(() => {
  const root = document.getElementById('ui'), fxl = document.getElementById('fxlayer');
  const S = () => TG.save;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => Math.round(n).toLocaleString('pt-BR');
  const MODE_REQ = { time: 10, challenge: 25 };

  let current = 'home', viewCar = null, catTab = 'sport', shopTab = 'perf';
  const quick = { track: 0, opp: 9, laps: 3, weather: '' };

  function notice(text) {
    const n = document.createElement('div'); n.className = 'notice'; n.textContent = text; fxl.appendChild(n);
    setTimeout(() => n.remove(), 2800);
  }
  function banner(text, delay = 0) {
    setTimeout(() => {
      const n = document.createElement('div'); n.className = 'banner'; n.textContent = text; fxl.appendChild(n);
      setTimeout(() => n.remove(), 3000);
    }, delay);
  }
  function confetti(n = 140) {
    const colors = ['#ff2d55', '#ffd60a', '#19e3ff', '#34e36b', '#fff', '#ff8a00'];
    for (let i = 0; i < n; i++) {
      const c = document.createElement('i'); c.className = 'confetti';
      c.style.cssText = `left:${Math.random() * 100}%;background:${colors[i % 6]};animation-duration:${2 + Math.random() * 2.5}s;animation-delay:${Math.random() * 1.5}s`;
      fxl.appendChild(c); setTimeout(() => c.remove(), 6200);
    }
  }
  function fireworks(times = 8) {
    for (let k = 0; k < times; k++) setTimeout(() => {
      const x = 10 + Math.random() * 80, y = 10 + Math.random() * 50, hue = Math.random() * 360;
      for (let i = 0; i < 36; i++) {
        const p = document.createElement('i'), a = i / 36 * 6.283, r = 60 + Math.random() * 120;
        p.className = 'firework';
        p.style.cssText = `left:${x}%;top:${y}%;background:hsl(${hue},100%,65%);--x:${Math.cos(a) * r}px;--y:${Math.sin(a) * r}px`;
        fxl.appendChild(p); setTimeout(() => p.remove(), 1300);
      }
      TG.audio.sfx('crash', .2);
    }, k * 550);
  }

  const wallet = () => `<div class="wallet"><span class="chip">💰 <b>${money(S().coins)}</b></span><span class="chip">🏆 <b>${S().points}</b> pts</span></div>`;
  const header = (title, back = 'home') => `<header class="top"><button class="back" data-act="go" data-v="${back}">◀ Voltar</button><h2>${title}</h2>${wallet()}</header>`;
  const optButtons = (act, list, selected) => `<div class="opts">${list.map(([v, label, locked]) => `<button class="opt ${String(v) === String(selected) ? 'on' : ''} ${locked ? 'locked' : ''}" data-act="${act}" data-v="${v}">${locked ? '🔒 ' : ''}${label}</button>`).join('')}</div>`;
  const trackUnlocked = i => S().points >= TG.TRACKS[i].req || (S().champ && i <= S().champ.race) || S().maxSeason > 0;

  function statBars(def, up) {
    const now = TG.stats(def, up), base = TG.stats(def, {});
    const rows = [['Velocidade', 'top', 420, 'km/h'], ['Aceleração', 'accel', 28, 'm/s²'], ['Potência', 'power', 1500, 'cv'], ['Estabilidade', 'stab', 100, ''], ['Curvas', 'grip', 62, ''], ['Frenagem', 'brake', 63, ''], ['Resistência', 'dur', 100, '']];
    return rows.map(([n, k, max, unit]) => `<div class="stat"><span>${n}</span><div class="meter"><i style="width:${Math.min(100, now[k] / max * 100)}%"></i><u style="width:${Math.min(100, base[k] / max * 100)}%"></u></div><span>${Math.round(now[k])} ${unit}</span></div>`).join('');
  }

  function standingsTable(champ, limit) {
    const rows = TG.standings(champ).slice(0, limit || 10);
    return `<div class="scroll-x"><table><thead><tr><th>#</th><th>PILOTO</th><th>VEÍCULO</th><th>CORR.</th><th>VIT.</th><th>PÓD.</th><th>PTS</th></tr></thead><tbody>${rows.map((r, i) =>
      `<tr class="${r.id === 'player' ? 'me' : ''}" style="animation-delay:${i * 60}ms"><td>${i + 1}º</td><td>${esc(r.name)}</td><td>${TG.carDef(r.id === 'player' ? S().current : r.car).name}</td><td>${r.races}</td><td>${r.wins}</td><td>${r.podiums}</td><td class="gold">${r.points}</td></tr>`).join('')}</tbody></table></div>`;
  }

  /* ---------- telas ---------- */
  const screens = {
    home() {
      const locked = m => S().points < MODE_REQ[m];
      const item = (go, title, sub, lock) => `<button class="${lock ? 'locked' : ''}" data-act="go" data-v="${go}">${lock ? '🔒 ' : ''}${title}<small>${lock ? `Desbloqueia com ${MODE_REQ[go]} pontos` : sub}</small></button>`;
      const champ = S().champ;
      return `<section class="screen home"><div class="logo"><h1>TOP GEAR<br>RACING</h1><p>CHAMPIONSHIP</p></div>
        <nav class="menu" aria-label="Menu principal">
          ${item('champ', 'Iniciar campeonato', champ && !champ.done ? `${TG.SEASONS[champ.season].name} · etapa ${champ.race + 1}/8` : 'Rumo ao título mundial')}
          ${item('quick', 'Corrida rápida', 'Escolha pista e adversários')}
          ${item('time', 'Contra o relógio', 'Supere seu próprio recorde', locked('time'))}
          ${item('challenge', 'Desafio especial', 'Objetivos e prêmios extras', locked('challenge'))}
          ${item('cars', 'Selecionar veículo', TG.carDef(S().current).name)}
          ${item('shop', 'Garagem e oficina', 'Melhorias e personalização')}
          ${item('ranking', 'Classificação', 'Tabela e recordes')}
          ${item('settings', 'Configurações', 'Som, gráficos e controles')}
        </nav>
        <div class="foot">${wallet()}${S().titles.includes(2) ? '<span class="chip">👑 <b>CAMPEÃO MUNDIAL</b></span>' : ''}<span class="muted">W A S D / setas · Espaço: freio de mão · Shift: NOS · C: câmera · Esc: pausa</span></div></section>`;
    },

    cars() {
      const def = TG.carDef(viewCar), owned = S().garage[def.id], cat = TG.CATEGORIES[def.cat];
      const locked = S().points < cat.unlock && !owned;
      const action = owned
        ? (S().current === def.id ? '<button class="primary" disabled>✔ Selecionado</button>' : '<button class="primary" data-act="select">Selecionar este carro</button>')
        : locked ? `<button class="primary" disabled>🔒 Requer ${cat.unlock} pontos</button>`
          : `<button class="primary" data-act="buy" ${S().coins < def.price ? 'disabled' : ''}>Comprar · 💰 ${money(def.price)}</button>`;
      return `<section class="screen dock">${header('SELEÇÃO DE VEÍCULOS')}<div class="body"><div class="panel side">
        <div class="tabs">${Object.entries(TG.CATEGORIES).map(([k, c]) => `<button class="${k === catTab ? 'on' : ''}" data-act="cat" data-v="${k}">${S().points < c.unlock ? '🔒' : ''}${c.name}</button>`).join('')}</div>
        <div class="cards" style="grid-template-columns:1fr 1fr">${TG.CARS.filter(c => c.cat === catTab).map(c => `<button class="card ${c.id === def.id ? 'on' : ''}" data-act="view" data-v="${c.id}">${TG.carSVG(c, S().garage[c.id] ? S().garage[c.id].look.color : c.color)}<div><h3>${c.name}</h3><span class="muted">${S().garage[c.id] ? '✔ Na garagem' : '💰 ' + money(c.price)}</span></div></button>`).join('')}</div>
        <h3>${def.name}</h3><div>${statBars(def, owned ? owned.up : {})}</div>
        ${action}<div class="row"><button class="ghost" data-act="go" data-v="shop">🔧 Oficina</button><span class="muted">Arraste para girar · role/pinça para zoom</span></div>
      </div></div></section>`;
    },

    shop() {
      const def = TG.carDef(S().current), st = S().garage[def.id];
      let content;
      if (shopTab === 'perf') {
        content = TG.UPGRADES.map(u => {
          const lv = st.up[u.id] || 0, req = TG.LEVEL_REQ[lv + 1], cost = TG.upgradeCost(u, lv, def);
          const btn = lv >= 5 ? '<span class="gold">MÁXIMO</span>'
            : S().points < req ? `<span class="muted">🔒 ${req} pts</span>`
              : `<button class="opt ${S().coins >= cost ? 'on' : 'locked'}" data-act="upgrade" data-v="${u.id}">💰 ${money(cost)}</button>`;
          return `<div class="up"><div><b>${u.name}</b> <span class="muted">${u.desc}</span></div>${btn}<div class="pips">${[0, 1, 2, 3, 4].map(i => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div></div>`;
        }).join('') + `<h3 style="margin:12px 0 4px">Desempenho atual</h3>${statBars(def, st.up)}`;
      } else {
        content = `<h3>Pintura</h3><div class="opts">${TG.PAINTS.map(p => `<button class="swatch ${st.look.color === p.c ? 'on' : ''} ${p.req && S().points < p.req ? 'locked' : ''}" style="background:#${p.c.toString(16).padStart(6, '0')}" data-act="paint" data-v="${p.c}" aria-label="Cor" title="${p.req ? p.req + ' pontos' : ''}"></button>`).join('')}</div>` +
          Object.entries(TG.OPTIONS).map(([key, group]) => `<h3>${group.name}</h3><div class="opts">${group.items.map(([v, label, price, req]) => {
            const owned = price === 0 || st.owned[key + ':' + v], locked = !owned && req && S().points < req;
            return `<button class="opt ${st.look[key] === v ? 'on' : ''} ${locked ? 'locked' : ''}" data-act="part" data-k="${key}" data-v="${v}">${locked ? '🔒 ' : ''}${label}${owned ? '' : locked ? ` · ${req} pts` : ` · 💰${money(price)}`}</button>`;
          }).join('')}</div>`).join('');
      }
      return `<section class="screen dock">${header('GARAGEM E OFICINA')}<div class="body"><div class="panel side">
        <div class="row"><h3 style="flex:1">${def.name}</h3><button class="ghost" data-act="go" data-v="cars">Trocar carro</button></div>
        <div class="tabs"><button class="${shopTab === 'perf' ? 'on' : ''}" data-act="shoptab" data-v="perf">⚙ Desempenho</button><button class="${shopTab === 'look' ? 'on' : ''}" data-act="shoptab" data-v="look">🎨 Visual</button></div>
        <div>${content}</div></div></div></section>`;
    },

    champ() {
      const s = S(), champ = s.champ;
      if (!champ || champ.done) {
        return `<section class="screen dim">${header('CAMPEONATO')}<div class="body"><div class="panel full">
          <p>Três temporadas com 8 etapas cada. Seja campeão para avançar até o título mundial.</p>
          <div class="cards">${TG.SEASONS.map((se, i) => `<button class="card ${i > s.maxSeason ? 'locked' : ''}" data-act="newchamp" data-v="${i}"><div><h3>${i > s.maxSeason ? '🔒 ' : s.titles.includes(i) ? '🏆 ' : ''}Temporada ${i + 1}</h3><b class="gold">${se.name}</b><br><span class="muted">${i > s.maxSeason ? 'Vença a temporada anterior' : `Prêmios ×${se.mult} · ${i === 1 ? 'circuitos espelhados' : '8 circuitos'}`}</span></div></button>`).join('')}</div>
          <h3>Dificuldade</h3>${optButtons('difficulty', Object.entries(TG.DIFFICULTY).map(([k, d]) => [k, d.name]), s.settings.difficulty)}
        </div></div></section>`;
      }
      const next = TG.TRACKS[champ.race];
      const pos = TG.standings(champ).findIndex(r => r.id === 'player') + 1;
      return `<section class="screen dim">${header(`${TG.SEASONS[champ.season].name.toUpperCase()} · ETAPA ${champ.race + 1}/8`)}<div class="body"><div class="panel full">
        <div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(160px,1fr))">${TG.TRACKS.map((t, i) => `<div class="card ${i === champ.race ? 'on' : i > champ.race ? 'locked' : ''}">${trackSVG(t, champ.season === 1)}<div><h3>${i + 1}. ${t.name}</h3><span class="muted">${i < champ.race ? '✔ disputada' : i === champ.race ? 'PRÓXIMA' : t.desc}</span></div></div>`).join('')}</div>
        <div class="row"><button class="primary" data-act="champrace">LARGAR EM ${next.name.toUpperCase()} ▶</button><button class="ghost" data-act="go" data-v="shop">🔧 Oficina</button><button class="ghost" data-act="go" data-v="cars">🚗 Trocar carro</button><button class="ghost" data-act="abandon">Abandonar temporada</button></div>
        <p class="muted" style="margin:8px 0">Seu carro: ${TG.carDef(s.current).name} · Posição atual: ${champ.race ? pos + 'º' : '—'} · Dificuldade: ${TG.DIFFICULTY[s.settings.difficulty].name}</p>
        <h3>Dificuldade</h3>${optButtons('difficulty', Object.entries(TG.DIFFICULTY).map(([k, d]) => [k, d.name]), s.settings.difficulty)}
        ${standingsTable(champ)}</div></div></section>`;
    },

    quick() { return raceSetup('quick'); },
    time() { return raceSetup('time'); },

    challenge() {
      return `<section class="screen dim">${header('DESAFIOS ESPECIAIS')}<div class="body"><div class="panel full"><div class="cards">${TG.CHALLENGES.map(c => {
        const done = S().challenges[c.id], wrong = c.cat && TG.carDef(S().current).cat !== c.cat;
        return `<button class="card" data-act="challenge" data-v="${c.id}"><div><h3>${done ? '✅' : '🎯'} ${c.name}</h3><p>${c.desc}</p><p class="muted">${TG.TRACKS[c.track].name} · ${c.laps} voltas</p><b class="gold">${done ? 'Concluído' : '💰 ' + money(c.reward)}</b>${wrong ? `<p class="muted">⚠ Exige ${TG.CATEGORIES[c.cat].name}</p>` : ''}</div></button>`;
      }).join('')}</div></div></div></section>`;
    },

    ranking() {
      const s = S();
      return `<section class="screen dim">${header('CLASSIFICAÇÃO')}<div class="body"><div class="panel full">
        ${s.champ ? `<h3>${TG.SEASONS[s.champ.season].name} — ${s.champ.done ? 'final' : `após ${s.champ.race} etapa(s)`}</h3>${standingsTable(s.champ)}` : '<p>Inicie um campeonato para gerar a classificação.</p>'}
        <h3 style="margin-top:18px">Carreira</h3><p>Corridas: <b>${s.races}</b> · Vitórias: <b>${s.wins}</b> · Pontos: <b class="gold">${s.points}</b> · Títulos: <b>${s.titles.length}</b></p>
        <h3 style="margin-top:18px">Recordes de volta</h3><table><tbody>${TG.TRACKS.map(t => `<tr><td>${t.name}</td><td class="gold">${s.records[t.id] ? TG.fmtTime(s.records[t.id].time) : '--'}</td><td>${s.records[t.id] ? esc(s.records[t.id].car) : ''}</td></tr>`).join('')}</tbody></table>
      </div></div></section>`;
    },

    settings() {
      const c = S().settings;
      return `<section class="screen dim">${header('CONFIGURAÇÕES')}<div class="body"><div class="panel full" style="max-width:720px">
        <h3>Nome do piloto</h3><div class="opts"><input id="s-name" maxlength="18" value="${esc(c.name)}" aria-label="Nome do piloto" style="padding:8px;border-radius:8px;background:#0006;color:#fff;border:1px solid var(--line);font:700 16px Rajdhani"></div>
        <h3>Volume da música</h3><div class="opts"><input type="range" min="0" max="1" step=".05" value="${c.music}" data-vol="music" aria-label="Volume da música"></div>
        <h3>Volume dos efeitos</h3><div class="opts"><input type="range" min="0" max="1" step=".05" value="${c.sfx}" data-vol="sfx" aria-label="Volume dos efeitos"></div>
        <h3>Dificuldade</h3>${optButtons('difficulty', Object.entries(TG.DIFFICULTY).map(([k, d]) => [k, d.name]), c.difficulty)}
        <h3>Qualidade gráfica</h3>${optButtons('quality', [['low', 'Desempenho'], ['medium', 'Média'], ['high', 'Alta']], c.quality)}
        <h3>Câmera</h3>${optButtons('camera', [[0, 'Traseira'], [1, 'Distante'], [2, 'Capô']], c.camera)}
        <h3>Assistência de direção</h3>${optButtons('assist', [['1', 'Ligada'], ['0', 'Desligada']], c.assist ? '1' : '0')}
        <h3>Direção por inclinação (celular)</h3>${optButtons('tilt', [['1', 'Ligada'], ['0', 'Desligada']], c.tilt ? '1' : '0')}
        <div class="row"><button class="ghost" data-act="fullscreen">⛶ Tela cheia</button><button class="ghost" data-act="reset">🗑 Apagar progresso</button></div>
        <p class="muted" style="margin-top:10px">O progresso é salvo automaticamente neste navegador.</p>
      </div></div></section>`;
    }
  };

  function trackSVG(t, mirror) {
    const xs = t.pts.map(p => mirror ? p[0] : -p[0]), ys = t.pts.map(p => -p[1]);
    const minX = Math.min(...xs) - 30, minY = Math.min(...ys) - 30;
    const hex = '#' + t.haze.toString(16).padStart(6, '0'), sky = '#' + t.sky.toString(16).padStart(6, '0');
    return `<svg viewBox="${minX} ${minY} ${Math.max(...xs) - minX + 30} ${Math.max(...ys) - minY + 30}" style="background:linear-gradient(${sky},${hex})" aria-hidden="true"><polygon points="${xs.map((x, i) => x + ',' + ys[i]).join(' ')}" fill="none" stroke="#111" stroke-width="34" stroke-linejoin="round"/><polygon points="${xs.map((x, i) => x + ',' + ys[i]).join(' ')}" fill="none" stroke="#fff" stroke-width="9" stroke-linejoin="round"/></svg>`;
  }

  function raceSetup(mode) {
    const solo = mode === 'time';
    if (!trackUnlocked(quick.track)) quick.track = 0;
    return `<section class="screen dim">${header(solo ? 'CONTRA O RELÓGIO' : 'CORRIDA RÁPIDA')}<div class="body"><div class="panel full">
      <div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(170px,1fr))">${TG.TRACKS.map((t, i) => {
        const ok = trackUnlocked(i), rec = S().records[t.id];
        return `<button class="card ${i === quick.track ? 'on' : ''} ${ok ? '' : 'locked'}" data-act="qtrack" data-v="${i}">${trackSVG(t)}<div><h3>${ok ? '' : '🔒 '}${t.name}</h3><span class="muted">${ok ? (solo && rec ? '⏱ ' + TG.fmtTime(rec.time) : t.desc) : t.req + ' pontos'}</span></div></button>`;
      }).join('')}</div>
      <div class="row" style="align-items:flex-start;gap:24px">
        ${solo ? '' : `<div><h3>Adversários</h3>${optButtons('qopp', [[1, '1'], [3, '3'], [5, '5'], [7, '7'], [9, '9']], quick.opp)}</div>`}
        <div><h3>Voltas</h3>${optButtons('qlaps', [[1, '1'], [2, '2'], [3, '3'], [5, '5']], quick.laps)}</div>
        ${solo ? '' : `<div><h3>Dificuldade</h3>${optButtons('difficulty', Object.entries(TG.DIFFICULTY).map(([k, d]) => [k, d.name]), S().settings.difficulty)}</div>`}
        <div><h3>Clima</h3>${optButtons('qweather', [['', 'Dinâmico'], ['clear', 'Limpo'], ['rain', 'Chuva'], ['fog', 'Neblina'], ['snow', 'Neve'], ['storm', 'Tempestade']], quick.weather)}</div>
      </div>
      <div class="row"><button class="primary" data-act="qstart" data-v="${mode}">LARGAR ▶</button><button class="ghost" data-act="go" data-v="cars">🚗 ${TG.carDef(S().current).name}</button></div>
    </div></div></section>`;
  }

  /* ---------- corrida ---------- */
  const seasonForCar = () => {
    const top = TG.stats(TG.carDef(S().current), S().garage[S().current].up).top;
    return top < 240 ? 0 : top < 300 ? 1 : 2;
  };
  const rivals = (n, season, fixedCar) => TG.DRIVERS.slice(0, n).map((d, i) => ({ id: 'd' + i, name: d[0], skill: d[1], car: fixedCar || TG.SEASONS[season].cars[i % TG.SEASONS[season].cars.length] }));

  function launch(cfg) {
    TG.ui.lastCfg = cfg;
    if (S().settings.tilt) TG.input.enableTilt(); // iOS exige pedir a permissão após um toque
    TG.ui.clear();
    TG.startRace(Object.assign({}, cfg, { onEnd: data => finishRace(cfg, data) }));
  }

  function champRace() {
    const c = S().champ;
    const opponents = c.table.filter(r => r.id !== 'player').map(r => ({ id: r.id, name: r.name, car: r.car, skill: TG.DRIVERS[+r.id.slice(1)][1] }));
    launch({ mode: 'champ', trackIndex: c.race, laps: 3, opponents, season: c.season, difficulty: S().settings.difficulty, mirror: c.season === 1 });
  }

  function finishRace(cfg, d) {
    const s = S(), solo = cfg.mode === 'time', notes = [];
    const before = { points: s.points, lead: s.champ && s.champ.race > 0 && TG.standings(s.champ)[0].id === 'player' };
    const diff = TG.DIFFICULTY[cfg.difficulty];
    let coins = 0, gained = 0, seasonEnd = null, leaderNow = false;
    s.races++;
    if (!solo && d.pos === 1) s.wins++;

    if (cfg.mode === 'champ') {
      gained = TG.POINTS[d.pos - 1];
      coins = TG.PRIZES[d.pos - 1] * TG.SEASONS[cfg.season].mult * diff.prize;
      const c = s.champ;
      d.results.forEach(r => {
        const row = c.table.find(x => x.id === r.id);
        row.races++; row.points += TG.POINTS[r.pos - 1];
        if (r.pos === 1) row.wins++;
        if (r.pos <= 3) row.podiums++;
      });
      c.table.find(x => x.id === 'player').car = s.current;
      c.race++;
      const table = TG.standings(c);
      leaderNow = table[0].id === 'player' && !before.lead;
      if (c.race >= TG.TRACKS.length) {
        c.done = true;
        const final = table.findIndex(x => x.id === 'player') + 1;
        const bonus = Math.round([20000, 12000, 8000, 4000, 3000, 2000, 1500, 1200, 1000, 800][final - 1] * TG.SEASONS[c.season].mult);
        coins += bonus;
        if (final === 1) {
          if (!s.titles.includes(c.season)) s.titles.push(c.season);
          s.maxSeason = Math.max(s.maxSeason, Math.min(2, c.season + 1));
        }
        seasonEnd = { pos: final, season: c.season, bonus };
      }
    } else if (cfg.mode === 'quick') {
      // corrida avulsa rende menos; o campeonato é a principal fonte de pontos
      gained = d.pos <= 3 ? Math.ceil(TG.POINTS[d.pos - 1] / 5) : 1;
      if (cfg.opponents.length < 5) gained = d.pos === 1 ? 2 : 1;
      coins = TG.PRIZES[d.pos - 1] * .35 * diff.prize * Math.min(1, cfg.laps / 3) * Math.min(1, .3 + cfg.opponents.length / 12);
    } else if (cfg.mode === 'time') {
      coins = 120 * cfg.laps;
    } else if (cfg.mode === 'challenge') {
      const ch = TG.CHALLENGES.find(x => x.id === cfg.challenge), ok = ch.test(d);
      if (ok && !s.challenges[ch.id]) { coins = ch.reward; gained = 10; s.challenges[ch.id] = true; }
      else coins = ok ? ch.reward * .15 : 200;
      notes.push(ok ? '✅ DESAFIO CONCLUÍDO!' : '❌ Objetivo não alcançado. Tente novamente!');
    }

    const bonus = solo ? 0 : d.overtakes * 40 + Math.min(600, Math.floor(d.drift / 5)) + (d.hits === 0 ? 500 : 0);
    coins = Math.round(coins + bonus);
    s.coins += coins; s.points += gained;

    // desbloqueios
    Object.values(TG.CATEGORIES).forEach(c => { if (before.points < c.unlock && s.points >= c.unlock) notes.push(`🔓 Nova categoria: ${c.name}`); });
    TG.TRACKS.forEach(t => { if (before.points < t.req && s.points >= t.req) notes.push(`🔓 Novo circuito: ${t.name}`); });
    TG.PAINTS.forEach(p => { if (p.req && before.points < p.req && s.points >= p.req) notes.push('🔓 Pintura exclusiva liberada'); });
    Object.values(TG.OPTIONS).forEach(g => g.items.forEach(([, label, , req]) => { if (req && before.points < req && s.points >= req) notes.push(`🔓 Peça especial: ${label}`); }));
    TG.LEVEL_REQ.forEach((req, lv) => { if (req && before.points < req && s.points >= req) notes.push(`🔓 Melhorias de nível ${lv}`); });
    if (before.points < MODE_REQ.time && s.points >= MODE_REQ.time) notes.push('🔓 Modo Contra o Relógio');
    if (before.points < MODE_REQ.challenge && s.points >= MODE_REQ.challenge) notes.push('🔓 Modo Desafio Especial');
    TG.persist();

    TG.ui.result = { cfg, d, coins, gained, bonus, notes, seasonEnd };
    TG.ui.showResults();
    TG.audio.music('menu');
    if (!solo && d.pos === 1) { confetti(180); banner('🏆 VOCÊ VENCEU A CORRIDA!'); TG.audio.sfx('win'); }
    else if (!solo && d.pos <= 3) { confetti(90); banner('🥂 PÓDIO!'); }
    if (leaderNow && !seasonEnd) banner('⭐ VOCÊ ASSUMIU A LIDERANÇA!', 3100);
  }

  function resultsHTML() {
    const { cfg, d, coins, gained, bonus, notes, seasonEnd } = TG.ui.result;
    const solo = cfg.mode === 'time';
    const rec = S().records[TG.TRACKS[cfg.trackIndex].id];
    const podium = !solo && d.pos <= 3;
    return `<section class="screen dim"><div class="body" style="padding-top:16px"><div class="panel full">
      <div class="headline">${solo ? 'TEMPO ' + TG.fmtTime(d.time) : d.pos === 1 ? 'VITÓRIA!' : d.pos + 'º LUGAR'}</div>
      ${podium ? `<div class="trophy">${['🏆', '🥈', '🥉'][d.pos - 1]}</div>` : ''}
      <p style="text-align:center;margin:8px 0"><span class="chip">💰 +<b>${money(coins)}</b>${bonus ? ` (bônus ${money(bonus)})` : ''}</span> <span class="chip">🏆 +<b>${gained}</b> pts</span></p>
      <p style="text-align:center" class="muted">Melhor volta ${TG.fmtTime(d.bestLap)}${rec ? ' · Recorde ' + TG.fmtTime(rec.time) : ''}${solo ? '' : ` · ${d.overtakes} ultrapassagens · drift ${d.drift} · ${d.hits} batidas`} · ${Math.round(d.maxSpeed)} km/h máx.</p>
      ${notes.map(n => `<p style="text-align:center" class="gold"><b>${n}</b></p>`).join('')}
      <div class="row" style="justify-content:center;margin:14px 0">
        ${seasonEnd ? '<button class="primary" data-act="seasonend">CERIMÔNIA FINAL ▶</button>' : cfg.mode === 'champ' ? '<button class="primary" data-act="go" data-v="champ">CONTINUAR ▶</button>' : '<button class="primary" data-act="again">CORRER NOVAMENTE ↻</button>'}
        <button class="ghost" data-act="replay">🎬 Replay</button><button class="ghost" data-act="go" data-v="shop">🔧 Oficina</button><button class="ghost" data-act="go" data-v="home">Menu</button></div>
      ${solo ? '' : `<h3>Resultado da prova</h3><table><thead><tr><th>#</th><th>PILOTO</th><th>VEÍCULO</th><th>TEMPO</th><th>PTS</th></tr></thead><tbody>${d.results.map((r, i) => `<tr class="${r.player ? 'me' : ''}" style="animation-delay:${i * 70}ms"><td>${r.pos}º</td><td>${esc(r.name)}</td><td>${r.car}</td><td>${TG.fmtTime(r.time)}</td><td class="gold">${cfg.mode === 'champ' ? '+' + TG.POINTS[r.pos - 1] : '—'}</td></tr>`).join('')}</tbody></table>`}
      ${cfg.mode === 'champ' ? `<h3 style="margin-top:16px">Classificação do campeonato</h3>${standingsTable(S().champ)}` : ''}
    </div></div></section>`;
  }

  function seasonHTML() {
    const e = TG.ui.result.seasonEnd, world = e.pos === 1 && e.season === 2;
    return `<section class="screen dim"><div class="body" style="padding-top:16px"><div class="panel full" style="text-align:center">
      <div class="trophy">${e.pos === 1 ? (world ? '👑' : '🏆') : '🏁'}</div>
      <div class="headline">${world ? 'CAMPEÃO MUNDIAL DE CORRIDA!' : e.pos === 1 ? 'CAMPEÃO DA ' + TG.SEASONS[e.season].name.toUpperCase() : `TEMPORADA ENCERRADA · ${e.pos}º`}</div>
      <p>${e.pos === 1 ? (world ? `Parabéns, ${esc(S().settings.name)}! Você conquistou o mundo.` : 'A próxima temporada foi desbloqueada!') : 'Melhore seu carro e tente o título novamente.'}</p>
      <p class="chip" style="display:inline-block;margin:10px">Prêmio da temporada: 💰 <b>${money(e.bonus)}</b></p>
      ${standingsTable(S().champ)}
      <div class="row" style="justify-content:center;margin-top:14px"><button class="primary" data-act="go" data-v="champ">CONTINUAR ▶</button></div></div></div></section>`;
  }

  /* ---------- ações ---------- */
  const actions = {
    go(v) {
      if (MODE_REQ[v] && S().points < MODE_REQ[v]) return notice(`Modo bloqueado: conquiste ${MODE_REQ[v]} pontos em corridas.`);
      TG.endRace();
      if (v === 'cars') { viewCar = S().current; catTab = TG.carDef(viewCar).cat; }
      TG.ui.show(v);
    },
    cat(v) { catTab = v; viewCar = (TG.CARS.find(c => c.cat === v && c.id === S().current) || TG.CARS.find(c => c.cat === v)).id; TG.ui.refresh(); },
    view(v) { viewCar = v; TG.ui.refresh(); },
    select() { S().current = viewCar; TG.persist(); notice('Carro selecionado!'); TG.ui.refresh(); },
    buy() {
      const def = TG.carDef(viewCar);
      if (S().garage[def.id] || S().coins < def.price || S().points < TG.CATEGORIES[def.cat].unlock) return;
      S().coins -= def.price; S().garage[def.id] = TG.newCarState(def); S().current = def.id;
      TG.persist(); TG.audio.sfx('buy'); confetti(60); notice(`${def.name} é seu!`); TG.ui.refresh();
    },
    shoptab(v) { shopTab = v; TG.ui.refresh(); },
    upgrade(v) {
      const def = TG.carDef(S().current), st = S().garage[def.id], u = TG.UPGRADES.find(x => x.id === v);
      const lv = st.up[v] || 0, cost = TG.upgradeCost(u, lv, def);
      if (lv >= 5 || S().points < TG.LEVEL_REQ[lv + 1]) return;
      if (S().coins < cost) return notice('Moedas insuficientes. Dispute mais corridas!');
      S().coins -= cost; st.up[v] = lv + 1; TG.persist(); TG.audio.sfx('buy'); notice(`${u.name} nível ${lv + 1} instalado!`); TG.ui.refresh();
    },
    paint(v) {
      const p = TG.PAINTS.find(x => x.c === +v);
      if (p.req && S().points < p.req) return notice(`Pintura exclusiva: ${p.req} pontos.`);
      S().garage[S().current].look.color = p.c; TG.persist(); TG.ui.refresh();
    },
    part(v, el) {
      const key = el.dataset.k, st = S().garage[S().current];
      const [, label, price, req] = TG.OPTIONS[key].items.find(i => i[0] === v);
      if (price && !st.owned[key + ':' + v]) {
        if (req && S().points < req) return notice(`${label}: requer ${req} pontos.`);
        if (S().coins < price) return notice('Moedas insuficientes.');
        S().coins -= price; st.owned[key + ':' + v] = true; TG.audio.sfx('buy');
      }
      st.look[key] = v; TG.persist(); TG.ui.refresh();
    },
    difficulty(v) { S().settings.difficulty = v; TG.persist(); TG.ui.refresh(); },
    quality(v) { S().settings.quality = v; TG.persist(); TG.applyQuality(); TG.ui.refresh(); },
    camera(v) { S().settings.camera = +v; TG.persist(); TG.ui.refresh(); },
    assist(v) { S().settings.assist = v === '1'; TG.persist(); TG.ui.refresh(); },
    async tilt(v) {
      let on = v === '1';
      if (on && !(await TG.input.enableTilt())) { on = false; notice('Sensor de inclinação indisponível ou sem permissão.'); }
      S().settings.tilt = on; document.body.classList.toggle('tilt', on); TG.persist(); TG.ui.refresh();
    },
    fullscreen() {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => notice('Tela cheia indisponível.'));
      else notice('Tela cheia indisponível neste navegador.');
    },
    reset() { if (confirm('Apagar TODO o progresso salvo (carros, moedas, pontos e recordes)?')) { TG.resetSave(); TG.audio.volumes(); TG.applyQuality(); notice('Progresso apagado.'); TG.ui.show('home'); } },
    newchamp(v) {
      const i = +v;
      if (i > S().maxSeason) return notice('Vença a temporada anterior para desbloquear.');
      S().champ = TG.newChampionship(i); TG.persist(); TG.ui.refresh();
    },
    abandon() { if (confirm('Abandonar a temporada atual? A classificação será zerada.')) { S().champ = null; TG.persist(); TG.ui.refresh(); } },
    champrace: champRace,
    qtrack(v) { if (!trackUnlocked(+v)) return notice(`Circuito liberado com ${TG.TRACKS[+v].req} pontos.`); quick.track = +v; TG.ui.refresh(); },
    qopp(v) { quick.opp = +v; TG.ui.refresh(); },
    qlaps(v) { quick.laps = +v; TG.ui.refresh(); },
    qweather(v) { quick.weather = v; TG.ui.refresh(); },
    qstart(mode) {
      const season = seasonForCar(), solo = mode === 'time';
      launch({ mode, trackIndex: quick.track, laps: quick.laps, opponents: solo ? [] : rivals(quick.opp, season), season, difficulty: S().settings.difficulty, weather: quick.weather || null });
    },
    challenge(v) {
      const c = TG.CHALLENGES.find(x => x.id === v), mine = TG.carDef(S().current);
      if (c.cat && mine.cat !== c.cat) return notice(`Selecione um carro da categoria ${TG.CATEGORIES[c.cat].name}.`);
      const season = seasonForCar();
      launch({ mode: 'challenge', challenge: c.id, trackIndex: c.track, laps: c.laps, opponents: rivals(c.opp, season), season, difficulty: c.diff || 'normal', grid: c.opp });
    },
    again() { TG.endRace(); launch(TG.ui.lastCfg); },
    replay() {
      if (!TG.race) return notice('Replay disponível logo após a corrida.');
      TG.ui.clear();
      root.innerHTML = '<section class="screen dock"><header class="top"><h2 id="replay-label">🎬 MELHORES MOMENTOS</h2><button class="back" data-act="skipreplay">Encerrar replay</button></header></section>';
      TG.race.startReplay(() => TG.ui.showResults());
    },
    skipreplay() { TG.race && TG.race.stopReplay(); },
    seasonend() {
      const e = TG.ui.result.seasonEnd;
      TG.endRace(); root.innerHTML = seasonHTML(); TG.showroom.panel = false;
      if (e.pos === 1) { fireworks(e.season === 2 ? 18 : 9); confetti(220); TG.audio.sfx('win'); banner(e.season === 2 ? '👑 CAMPEÃO MUNDIAL!' : '🏆 CAMPEÃO!'); }
    },
    resume() { TG.ui.pause(false); },
    restart() { TG.endRace(); launch(TG.ui.lastCfg); },
    quit() { TG.endRace(); TG.ui.show('home'); TG.audio.music('menu'); }
  };

  root.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    TG.audio.init(); TG.audio.sfx('click');
    actions[el.dataset.act](el.dataset.v, el);
  });
  root.addEventListener('input', e => {
    if (e.target.dataset.vol) { S().settings[e.target.dataset.vol] = +e.target.value; TG.audio.init(); TG.audio.volumes(); TG.persist(); }
    if (e.target.id === 's-name') {
      S().settings.name = e.target.value.trim() || 'Você';
      if (S().champ) S().champ.table.find(r => r.id === 'player').name = S().settings.name;
      TG.persist();
    }
  });

  TG.ui = {
    result: null, lastCfg: null,
    clear() { root.innerHTML = ''; },
    render() {
      root.innerHTML = screens[current]();
      const dock = current === 'cars' || current === 'shop';
      TG.showroom.panel = dock;
      const id = current === 'cars' ? viewCar : S().current, def = TG.carDef(id), st = S().garage[id] || TG.newCarState(def);
      TG.showroom.show(def, st.look, st.up);
    },
    show(name) {
      current = name;
      const w = document.getElementById('wipe'); w.classList.remove('go'); void w.offsetWidth; w.classList.add('go');
      TG.showroom.auto = true;
      this.render();
    },
    refresh() {
      const scroller = root.querySelector('.side') || root.querySelector('.panel'), top = scroller ? scroller.scrollTop : 0;
      this.render();
      const next = root.querySelector('.side') || root.querySelector('.panel');
      if (next) next.scrollTop = top;
      const screen = root.querySelector('.screen'); if (screen) screen.style.animation = 'none';
    },
    showResults() { root.innerHTML = resultsHTML(); },
    pause(on) {
      const r = TG.race;
      if (!r || !['racing', 'countdown', 'paused'].includes(r.state)) return;
      if (on === undefined) on = r.state !== 'paused';
      if (on && r.state !== 'paused') {
        r.resumeState = r.state; r.state = 'paused'; TG.audio.update(0, 0, 0, 0, false); TG.audio.stopEngine();
        root.innerHTML = `<section class="screen dim" style="justify-content:center;align-items:center"><div class="panel" style="display:flex;flex-direction:column;gap:10px;width:min(340px,90vw)">
          <h2 style="text-align:center">PAUSA</h2><button class="primary" data-act="resume">Continuar</button><button class="ghost" data-act="restart">Reiniciar corrida</button><button class="ghost" data-act="quit">Sair para o menu</button>
          <p class="muted">W/↑ acelera · S/↓ freia e ré · A D/← → direção · Espaço freio de mão · Shift NOS · C câmera</p></div></section>`;
      } else if (!on && r.state === 'paused') {
        r.state = r.resumeState; this.clear(); TG.input.reset(); TG.audio.startEngine();
      }
    }
  };
})();
