# Top Gear Racing Championship

Jogo de corrida arcade 3D (Three.js r149 via CDN), com carros, cenários, sons e trilha gerados por código.
Entrada: `index.html`. Não há parâmetros de URL nem URL pública (ainda não publicado).

## Funcionalidades
- 12 carros em 6 categorias, com showroom 3D (girar e zoom).
- Oficina: 8 melhorias (5 níveis) e personalização (pintura, acabamento, rodas, adesivos, aerofólio, para-choques, faróis, escapamentos).
- Campeonato: 3 temporadas × 8 circuitos (a 2ª é espelhada), tabela de pontos 25-18-15-12-10-8-6-4-2-1.
- Corrida rápida, contra o relógio (com carro fantasma) e 7 desafios especiais.
- Até 10 competidores; IA com ultrapassagem, defesa, erros e adaptação; 4 dificuldades.
- Clima dinâmico, passagem do tempo, túneis, pontes, obstáculos, público animado.
- HUD com velocímetro, marcha, posição, voltas, cronômetro, NOS, dano, minimapa e radar.
- Replay dos melhores momentos, comemorações e cerimônia de campeão.
- Teclado, toque e inclinação.

## Controles
W/↑ acelerar · S/↓ frear/ré · A D/← → direção · Espaço freio de mão · Shift NOS · C câmera · Esc/P pausa.

## Armazenamento
`localStorage`, chave `tgrc_save_v1` (moedas, pontos, garagem, campeonato, recordes, fantasmas, ajustes).
O progresso vale só para o mesmo navegador e endereço. Mudanças de formato precisam preservar essa chave.

## Estrutura
`js/data.js` (carros, pistas, regras) · `save.js` · `audio.js` · `input.js` · `models.js` (carros 3D) ·
`fx.js` (partículas, céu, clima) · `track.js` (circuitos) · `race.js` (física, IA, HUD, replay) ·
`showroom.js` · `ui.js` (menus e economia) · `main.js`.

## Pendências e limitações
- Testado só de forma automatizada (corrida nas 8 pistas, replay, 1ª etapa do campeonato, oficina, compra, menus e pausa).
- Falta jogar manualmente e ajustar dirigibilidade, dificuldade, dano por batida e economia.
- Não testados: celular real (toque/inclinação), áudio, contra o relógio e desafios do início ao fim, temporada completa.
- Modelos e cenários são estilizados (procedurais), não fotorrealistas.
- O replay só está disponível logo após a corrida.
- Sem ranking online nem multiplayer.
