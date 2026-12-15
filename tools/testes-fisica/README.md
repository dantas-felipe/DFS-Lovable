# Testes de física e interface (sem navegador)

Rodam a **física real** do simulador (`public/sim/js/aviao/frota.js`, motor, atmosfera, peso e balanceamento) dentro do Node, com terreno plano,
sem vento e sem desenho, e checam propriedades do voo. Servem para mudar o jogo sem quebrar o que já funciona.

```sh
npm run test:fisica            # todos (~20 s)
node tools/testes-fisica/run-all.cjs motor      # só os que contêm "motor" no nome
node tools/testes-fisica/estabilidade.test.cjs  # um arquivo
```

| Arquivo | O que verifica |
|---|---|
| `motor.test.cjs` | Motor do C172: RPM por equilíbrio de torque, partida, marcha lenta, mistura, altitude, magnetos, falhas, hélice em moinho, desempenho (velocidades, subida, aproximação, autonomia), modo `?motor=classico` |
| `vento.test.cjs` | Vento em altitude: leitura da Open-Meteo, perfil vertical, interpolação, mistura de perfis, sintético, rajada |
| `clima-e2e.test.cjs` | `weather.js` ponta a ponta com `fetch` simulado (inclui falha da requisição de altitude) |
| `magnetismo.test.cjs` | Declinação magnética por posição (UTM × Mercator), temperatura ao nível do mar, vento magnético do ATC |
| `estabilidade.test.cjs` | **Bancada de física**: compensa o avião por Newton e prova estabilidade sem assistências (manche solto, fugóide, curva, arremetida) |
| `resposta.test.cjs` | Resposta dos comandos (Suave · Normal · Ágil): tempo até 30° de inclinação e +10° de nariz no teclado; o analógico não muda |
| `interface.test.cjs` | Menu lateral e teclas (jsdom): mistura, magnetos e modo de voo |

## A bancada (`hil.cjs`)
Carrega os scripts do jogo em ordem num contexto `vm` e troca por "stubs" tudo que é navegador (DOM, áudio, modelos 3D).
- `makeSim()` cria uma simulação; `sim.step(n)` avança `n` passos de 1/120 s; `sim.state()` lê pitch, inclinação, IAS, altitude, β...
- `sim.input({ pitch, roll, yaw, thrAbs })` age como o manche; `sim.assists(assistenteDeNariz, lemeAutomatico)` liga/desliga as assistências.
- `trimNewton(sim, iasKt)` resolve (ângulo de ataque, manete, compensador) que zeram as três acelerações e deixa o avião compensado.
Use o three.js de `public/sim/vendor`; a única dependência extra é o `jsdom` (já em `devDependencies`) para `interface.test.cjs`.
