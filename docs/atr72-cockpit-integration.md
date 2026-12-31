# DFS — ATR 72-500 completo

## Modelo e origem

O ATR foi reconstruído como um único GLB contendo exterior e Flight Deck, ambos provenientes do mesmo projeto FlightGear:

- Projeto: FGMEMBERS/ATR72
- Commit fixado: `8ad22e6490293b90660bc442cfd110860d18d61a`
- Exterior: `Models/ATR72-500.ac`
- Cockpit: `Models/FlightDeck/flightdeck.ac`
- Asset carregado pelo DFS: `public/sim/assets/aircraft/atr72-complete.glb`
- Licença: GPL-3.0 (ver `public/sim/assets/aircraft/GPL-3.0.txt`)

O antigo exterior separado `atr72.glb` foi retirado do diretório público do simulador. O cockpit convertido usado como fonte de construção fica em `tools/source-assets/atr72-flightdeck.glb`; ele não é carregado separadamente pelo jogo.

## Referencial de coordenadas

O referencial AC3D usado pelo modelo FlightGear é: X longitudinal (positivo para trás), Y vertical e Z lateral (positivo para a esquerda). O DFS usa X lateral (positivo para a direita), Y vertical e Z longitudinal (positivo para trás). A transformação aplicada ao conjunto completo é:

- DFS X = -origem Z
- DFS Y = origem Y
- DFS Z = origem X

A matriz anterior trocava incorretamente os eixos vertical e lateral, fazendo componentes como as asas aparecerem na orientação errada. A correção mantém o eixo vertical Y e inverte o sinal do eixo lateral para preservar esquerda/direita.

A transformação é aplicada uma única vez ao grupo completo, mantendo exterior e cockpit no mesmo referencial. A posição de câmera do piloto no DFS permanece `[-0.55, 0.45, -9.6]`, correspondente ao lado esquerdo da cabine.

## Peças mapeadas para o DFS

A etapa de conversão renomeia os nós do modelo original para os prefixos usados pelo carregador genérico da frota:

- Hélices esquerda e direita: `prop1_*`, `prop2_*`
- Rodas: `wheel_L_*`, `wheel_R_*`, `wheel_N_*`
- Estruturas do trem: `gear_L_*`, `gear_R_*`, `gear_N_*`
- Superfícies: ailerons, profundores, leme, flaps e flaps auxiliares

Os pivôs e eixos das superfícies foram cadastrados em `public/sim/js/boot/frota-dados.js`. O carregador usa esses nomes e pivôs para aplicar as animações do DFS.

## Conversão e otimização

O pipeline `.github/workflows/atr72-complete-model.yml`:

1. Baixa o código-fonte no commit fixado.
2. Converte o exterior com texturas incorporadas.
3. Reutiliza o cockpit convertido e versionado como fonte.
4. Une as duas cenas GLB sem deslocar suas coordenadas locais.
5. Mapeia nomes de peças e compacta imagens duplicadas.
6. Valida estrutura GLB, referências, texturas, importação Assimp e nós necessários às animações.

Última construção validada: 541 nós, 515 malhas, 527 materiais e 33 imagens incorporadas. A otimização reduziu o arquivo de 47.131.256 para 18.105.072 bytes (61,59%).

## Limitações e validação pendente

O GLB de origem não contém animações embutidas. As partes móveis são acionadas pelo código do DFS, não por clipes de animação do arquivo. Os instrumentos do cockpit ainda precisam ser conectados aos dados de voo do simulador.

A conversão e a estrutura do GLB passaram pela validação automatizada. A conferência visual de alinhamento, posição do piloto e sentido dos comandos ainda precisa ser feita no navegador/Android.
