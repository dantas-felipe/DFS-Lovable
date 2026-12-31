# DFS — Mapeamento técnico do cockpit ATR 72-500

Origem: FGMEMBERS/ATR72, commit 8ad22e6490293b90660bc442cfd110860d18d61a
Arquivo convertido: Models/FlightDeck/flightdeck.ac
Asset no DFS: public/sim/assets/aircraft/atr72-cockpit.glb
Licença: GPL-3.0 (ver ../assets/aircraft/GPL-3.0.txt e ATR72-COCKPIT-NOTICE.txt)

## Transformação de coordenadas

O cockpit é carregado como filho de AV.root com rotação Y = -90 graus.
Mapeamento: DFS X = -source Z; DFS Y = source Y; DFS Z = source X.
O ponto de câmera cadastrado no DFS para o ATR72 é [-0.55, 0.45, -9.6].
O pivô do conjunto do manche no GLB está na origem source [-10.9156, 0.4828, 0.5680], que após transformação fica aproximadamente [-0.5680, 0.4828, -10.9156]. Isso é uma boa referência geométrica para a posição do piloto; ainda requer conferência visual no simulador.

## Nós identificados no GLB

- Manche / conjunto de controle: yokepitch, yokeroll1, yokeroll0, yokepitch_node.
- Pedais: pedal0, pedal1.
- Alavancas: flapsLever, gearlever.
- Indicações/controles nomeados: ias, alt, nav, fuel1, fuel2, sat_pilot, tat_tas_pilot.
- Luzes/indicadores de trem: ldgL, ldgR, ldgN.
- Avisos nomeados: masterWarning_Pilot, masterCaution_Pilot, ccas_fuel, ccas_flaps_unlk, ccas_ldg_gear_not_down.

## Limitações verificadas

- O GLB tem 411 nodes, 406 meshes, 408 materials e zero animações embutidas.
- Os nomes acima são candidatos de integração, não confirmação de função, eixo ou faixa de movimento.
- Antes de animar qualquer peça, confirmar pivô/eixo/sentido no Three.js e relacionar aos estados reais do DFS.
- Os instrumentos ainda não estão ligados aos dados de voo. O modelo está integrado como geometria estática.
- A validação automatizada de conversão, estrutura GLB, importação Assimp e sintaxe JS passou. Não houve ainda teste visual no navegador/Android.

## Próxima etapa

Criar módulo dedicado para animações do cockpit ATR72 e ligação gradual dos instrumentos. Primeiro validar manche/pedais e alavancas com movimentos limitados; depois instrumentos e avisos. Não alterar a física global nem o Cessna 172.
