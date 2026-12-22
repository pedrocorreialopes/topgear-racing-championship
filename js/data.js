/* Dados estáticos do jogo: carros, peças, pistas, pilotos e desafios. */
window.TG = window.TG || {};

TG.POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
TG.PRIZES = [3200, 2400, 1900, 1500, 1250, 1050, 900, 750, 600, 500];

TG.CATEGORIES = {
  sport:  { name: 'Esportivos', unlock: 0 },
  muscle: { name: 'Muscle Cars', unlock: 30 },
  jdm:    { name: 'Japoneses', unlock: 60 },
  euro:   { name: 'Europeus', unlock: 110 },
  super:  { name: 'Superesportivos', unlock: 200 },
  comp:   { name: 'Competição', unlock: 300 }
};

/* top km/h · accel m/s² · power cv · stab 0-100 · grip m/s² · brake m/s² · dur 0-100 */
const car = (id, name, cat, body, price, color, top, accel, power, stab, grip, brake, dur) =>
  ({ id, name, cat, body, price, color, top, accel, power, stab, grip, brake, dur });

TG.CARS = [
  car('falcao',  'Falcão 1.6 GT',     'sport', 'hatch',   0,      0xe01e37, 205, 9.6, 130, 50, 31, 27, 55),
  car('vento',   'Vento RS Coupé',    'sport', 'coupe',   7500,   0x1565ff, 228, 11.0, 210, 56, 33, 29, 55),
  car('bisonte', 'Bisonte V8 427',    'muscle','muscle',  12000,  0xff7b00, 248, 12.8, 430, 45, 31, 27, 90),
  car('trovao',  'Trovão Boss 500',   'muscle','muscle',  19000,  0x111318, 264, 14.0, 505, 48, 32, 28, 95),
  car('kaze',    'Kaze Turbo-R',      'jdm',   'jdm',     17000,  0xf4f4f4, 258, 13.4, 330, 66, 37, 32, 60),
  car('raijin',  'Raijin Spec-Z',     'jdm',   'jdm',     26000,  0x7b2cbf, 278, 14.4, 420, 70, 39, 33, 62),
  car('adler',   'Adler M-Sport',     'euro',  'coupe',   30000,  0xb8c0cc, 282, 13.8, 450, 76, 39, 35, 75),
  car('veloce',  'Veloce Stradale',   'euro',  'super',   42000,  0xffd000, 298, 15.0, 520, 74, 40, 36, 62),
  car('aquila',  'Aquila V12',        'super', 'super',   65000,  0x00b36b, 322, 16.6, 720, 72, 42, 37, 60),
  car('fantasma','Fantasma Hyper X',  'super', 'hyper',   90000,  0x0b0b0f, 342, 18.0, 1000, 76, 43, 38, 65),
  car('lmx',     'Orion LMX Proto',   'comp',  'proto',   120000, 0x00d4ff, 348, 18.4, 850, 90, 48, 43, 70),
  car('apex1',   'Apex F-One',        'comp',  'proto',   160000, 0xff1744, 362, 19.8, 1050, 92, 50, 45, 55)
];

TG.UPGRADES = [
  { id: 'engine', name: 'Motor',        desc: 'Potência e velocidade máxima', cost: 1400 },
  { id: 'turbo',  name: 'Turbo',        desc: 'Aceleração adicional', cost: 1200 },
  { id: 'tires',  name: 'Pneus',        desc: 'Aderência nas curvas e na chuva', cost: 900 },
  { id: 'susp',   name: 'Suspensão',    desc: 'Estabilidade aprimorada', cost: 800 },
  { id: 'brakes', name: 'Freios',       desc: 'Frenagens mais eficientes', cost: 700 },
  { id: 'trans',  name: 'Transmissão',  desc: 'Retomadas e trocas rápidas', cost: 1000 },
  { id: 'aero',   name: 'Aerodinâmica', desc: 'Menos resistência do ar', cost: 1000 },
  { id: 'nitro',  name: 'Nitrogênio',   desc: 'Mais carga e força no NOS', cost: 1100 }
];
TG.LEVEL_REQ = [0, 0, 0, 0, 80, 180];

TG.upgradeCost = (up, level, carDef) =>
  Math.round(up.cost * (level + 1) * (1 + carDef.price / 120000) / 50) * 50;

/* Estatísticas efetivas: carro base + nível das melhorias. */
TG.stats = (c, up = {}) => {
  const l = k => up[k] || 0;
  return {
    top: c.top * (1 + l('engine') * .028 + l('aero') * .014),
    accel: c.accel * (1 + l('turbo') * .06 + l('engine') * .02 + l('trans') * .025),
    power: Math.round(c.power * (1 + l('engine') * .08 + l('turbo') * .04)),
    stab: Math.min(100, c.stab + l('susp') * 6 + l('aero') * 2),
    grip: c.grip * (1 + l('tires') * .045 + l('susp') * .012),
    brake: c.brake * (1 + l('brakes') * .08),
    dur: Math.min(100, c.dur + l('susp') * 3),
    trans: l('trans'),
    nitroCap: 1 + l('nitro') * .2,
    nitroPow: 1 + l('nitro') * .06,
    wet: l('tires') * .03
  };
};

/* Personalização visual */
TG.PAINTS = [
  { c: 0xe01e37 }, { c: 0x1565ff }, { c: 0xffd000 }, { c: 0x00b36b }, { c: 0xff7b00 },
  { c: 0xf4f4f4 }, { c: 0x111318 }, { c: 0x7b2cbf }, { c: 0xb8c0cc }, { c: 0xff4fa3 },
  { c: 0x00d4ff, req: 50 }, { c: 0x6b0f1a, req: 120 }, { c: 0xd4af37, req: 250 }, { c: 0x39ff14, req: 400 }
];
TG.OPTIONS = {
  finish:  { name: 'Acabamento', items: [['gloss','Brilhante',0],['metal','Metálico',600],['matte','Fosco',900],['chrome','Cromado',5000,200]] },
  wheel:   { name: 'Rodas', items: [['five','5 raios',0],['multi','Multiraios',800],['turbo','Turbofan',1200],['star','Estrela',1500]] },
  rim:     { name: 'Cor das rodas', items: [['silver','Prata',0],['black','Preta',300],['gold','Dourada',800],['red','Vermelha',800]] },
  decal:   { name: 'Adesivos', items: [['none','Nenhum',0],['stripes','Faixas',500],['number','Número',400],['nitromax','NitroMax',700],['volta','Volta Oil',700],['turbina','Turbina Cola',700]] },
  spoiler: { name: 'Aerofólio', items: [['stock','Original',0],['lip','Lábio',600],['wing','Asa GT',1800],['big','Asa Extrema',3000,100]] },
  bumper:  { name: 'Para-choques', items: [['stock','Original',0],['sport','Esportivo',900],['race','Competição',2000,60]] },
  lights:  { name: 'Faróis', items: [['white','Halógeno',0],['xenon','Xênon azul',600],['yellow','Amarelo rali',500],['neon','Neon + luz inferior',2500,80]] },
  exhaust: { name: 'Escapamentos', items: [['single','Simples',0],['dual','Duplo',700],['quad','Quádruplo',1500],['side','Lateral',1200]] }
};

TG.SEASONS = [
  { name: 'Copa Nacional', top: 212, accel: 10.2, grip: 31, brake: 27, mult: 1, up: 0, cars: ['falcao','vento','bisonte'] },
  { name: 'Liga Continental', top: 265, accel: 13.6, grip: 36.5, brake: 32, mult: 1.7, up: 2, cars: ['bisonte','trovao','kaze','raijin','adler'] },
  { name: 'Mundial de Corrida', top: 320, accel: 16.8, grip: 42, brake: 37.5, mult: 2.6, up: 4, cars: ['adler','veloce','aquila','fantasma','lmx'] }
];

TG.DIFFICULTY = {
  easy:   { name: 'Fácil', f: .91, prize: .8 },
  normal: { name: 'Normal', f: .965, prize: 1 },
  hard:   { name: 'Difícil', f: 1.015, prize: 1.25 },
  champ:  { name: 'Lendário', f: 1.055, prize: 1.5 }
};

TG.DRIVERS = [
  ['Rafa "Turbo" Lima', 1.035], ['Yuki Tanaka', 1.025], ['Marco Ferri', 1.015], ['Lena Vogt', 1.005], ['Jake Carter', .995],
  ['Inês Duarte', .985], ['Pierre Morel', .975], ['Diego Salas', .965], ['Nina Kovač', .955]
];

/* Circuitos. pts = traçado fechado; ranges em fração da volta. hour = hora inicial. */
TG.TRACKS = [
  { id: 'coast', name: 'Costa Tropical', desc: 'Litoral com curvas rápidas', req: 0, hour: 10, span: 3, ground: 0xd9c27e, scenery: 'palm', sea: true, hills: [4, 2], sky: 0x2b8de0, haze: 0xbfe8ff, weather: ['clear', 'clear'],
    pts: [[0,-60],[0,60],[0,180],[60,300],[180,330],[280,270],[290,160],[380,80],[360,-60],[240,-140],[120,-110],[40,-140]] },
  { id: 'neon', name: 'Cidade Noturna', desc: 'Circuito urbano em neon', req: 0, hour: 22, span: 2, ground: 0x15161d, scenery: 'city', hills: [0, 1], sky: 0x0b0630, haze: 0x3b1466, weather: ['clear', 'rain'],
    pts: [[0,0],[0,150],[0,260],[40,310],[150,310],[190,260],[190,180],[250,140],[360,140],[400,90],[400,-60],[350,-110],[200,-110],[150,-170],[50,-175],[0,-120]] },
  { id: 'desert', name: 'Deserto Extremo', desc: 'Dunas e montanhas', req: 0, hour: 15, span: 4.5, ground: 0xc98a4b, scenery: 'desert', hills: [7, 3], sky: 0x3f86c9, haze: 0xf2c48d, weather: ['clear', 'sand'],
    pts: [[0,0],[0,200],[50,340],[170,360],[240,280],[340,300],[460,260],[470,140],[370,80],[390,-50],[310,-170],[160,-150],[60,-200],[0,-140]] },
  { id: 'alps', name: 'Alpes Europeus', desc: 'Sinuosa entre montanhas', req: 25, hour: 9, span: 3, ground: 0x6f9a58, scenery: 'alps', hills: [10, 2], tunnels: [[.55,.62]], sky: 0x3d7fd6, haze: 0xd5e6f5, weather: ['clear', 'snow'],
    pts: [[0,0],[0,140],[-50,230],[-10,330],[90,340],[130,250],[220,230],[270,320],[370,310],[400,210],[320,130],[330,30],[420,-50],[360,-150],[230,-100],[130,-190],[20,-150]] },
  { id: 'forest', name: 'Floresta Radical', desc: 'Curvas cercadas de mata', req: 60, hour: 7, span: 3, ground: 0x2f5c2c, scenery: 'forest', hills: [6, 3], sky: 0x5c97c9, haze: 0xbdd6c4, weather: ['fog', 'rain'],
    pts: [[0,0],[0,130],[60,220],[50,330],[150,390],[250,330],[220,230],[300,160],[390,180],[450,90],[380,0],[260,30],[190,-60],[210,-160],[100,-200],[10,-130]] },
  { id: 'autodrome', name: 'Autódromo Internacional', desc: 'Pista de alta velocidade', req: 100, hour: 13, span: 2, ground: 0x4d8a3c, scenery: 'circuit', hills: [2, 1], sky: 0x2f7fe0, haze: 0xcfe4ff, weather: ['clear', 'clear'],
    pts: [[0,-100],[0,100],[0,350],[40,430],[140,440],[200,370],[180,260],[240,190],[340,200],[400,120],[400,-150],[340,-240],[230,-220],[180,-130],[110,-150],[90,-250],[20,-230]] },
  { id: 'pacific', name: 'Estrada do Pacífico', desc: 'Túneis e pontes costeiras', req: 150, hour: 16, span: 3.5, ground: 0x7d8a55, scenery: 'pacific', sea: true, hills: [8, 2], tunnels: [[.18,.27],[.74,.8]], bridges: [[.42,.56]], sky: 0x3773c4, haze: 0xffd2a8, weather: ['clear', 'rain'],
    pts: [[0,0],[0,220],[40,350],[130,430],[260,430],[330,350],[290,250],[320,150],[450,110],[500,0],[440,-110],[320,-120],[230,-200],[90,-220],[10,-130]] },
  { id: 'finale', name: 'Grande Final', desc: 'O circuito dos campeões', req: 220, hour: 17, span: 5, ground: 0x232a3d, scenery: 'finale', hills: [8, 3], tunnels: [[.63,.69]], bridges: [[.3,.37]], sky: 0x233a8a, haze: 0xff9a6b, weather: ['clear', 'storm'],
    pts: [[0,0],[0,250],[-60,360],[-20,470],[110,480],[180,390],[280,400],[390,480],[500,420],[490,300],[390,250],[380,160],[500,90],[520,-60],[420,-150],[310,-80],[220,-130],[240,-240],[120,-280],[10,-180]] }
];

TG.CHALLENGES = [
  { id: 'climb', name: 'Do fundo ao pódio', desc: 'Largue em último e chegue entre os 3 primeiros.', track: 0, laps: 2, opp: 9, reward: 2500, test: r => r.pos <= 3 },
  { id: 'overtake', name: 'Ultrapassador', desc: 'Faça 14 ultrapassagens em 2 voltas.', track: 2, laps: 2, opp: 9, reward: 3000, test: r => r.overtakes >= 14 },
  { id: 'drift', name: 'Rei da derrapagem', desc: 'Some 1.500 pontos de drift em 2 voltas.', track: 4, laps: 2, opp: 3, reward: 3500, test: r => r.drift >= 1500 },
  { id: 'clean', name: 'Pilotagem limpa', desc: 'Termine no top 5 com no máximo 3 batidas.', track: 3, laps: 2, opp: 9, reward: 4000, test: r => r.pos <= 5 && r.hits <= 3 },
  { id: 'muscle', name: 'Força bruta', desc: 'Vença usando um Muscle Car.', track: 5, laps: 3, opp: 7, cat: 'muscle', reward: 6000, test: r => r.pos === 1 },
  { id: 'jdm', name: 'Lenda do Oriente', desc: 'Vença na Cidade Noturna com um carro japonês.', track: 1, laps: 3, opp: 9, cat: 'jdm', reward: 8000, test: r => r.pos === 1 },
  { id: 'duel', name: 'Duelo final', desc: 'Vença o campeão Rafa em um duelo 1x1 difícil.', track: 7, laps: 2, opp: 1, diff: 'champ', reward: 10000, test: r => r.pos === 1 }
];
