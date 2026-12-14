# Modo de voo: Assistido × Realista (V12.3)

O simulador tem duas assistências que escondem a física do avião. Agora você escolhe entre usá-las (**ASSISTIDO**, o comportamento de sempre
e o padrão) ou voar sem elas (**REALISTA**).

| Assistência | Tecla | O que faz | O que esconde |
|---|---|---|---|
| Assistente de nariz | `T` | Mexe no compensador sozinho para segurar o ângulo do nariz quando você solta o manche | A necessidade de compensar depois de mudar potência ou velocidade |
| Leme automático | `K` | Aplica pedal sozinho para zerar a derrapagem nas curvas e nas subidas | Guinada adversa, torque do motor e fator P (a cauda "puxa" para a esquerda com potência alta) |

**REALISTA** = as duas desligadas. **ASSISTIDO** = as duas ligadas. Com só uma ligada o modo aparece como **PARCIAL**.

## Como escolher
- **Configurações › Controles › Modo de voo** (a escolha fica salva).
- **Menu lateral › MODO** (o botão mostra ASSIST, REAL ou PARCIAL e acende no modo realista).
- Etiqueta no canto superior direito do HUD: ASSISTIDO, REALISTA ou ASSIST. PARCIAL.
- As teclas `T` e `K` continuam ligando e desligando cada assistência separadamente.

## Pilotando no modo realista
O avião é estável: compensado, ele segura velocidade e atitude sozinho. O trabalho é **compensar** depois de cada mudança.
- **Compensador:** `PgUp` / `PgDn` (ou `[` e `]`). `PgDn` = mais nariz para cima. O HUD mostra ▲ (nariz para cima) ou ▼ e o valor em %.
- **Pedais:** `Q` / `E`. Na arremetida e na subida com potência alta o nariz tende à esquerda: pedal direito (`E`).
- Valores de referência (voo nivelado, ~5000 ft, flaps recolhidos, 1043 kg):

| IAS | Manete | Compensador | Ângulo de ataque |
|---|---|---|---|
| 70 kt | 53% | ▲48 | 5,3° |
| 80 kt | 60% | ▲28 | 3,1° |
| 90 kt | 68% | ▲9 | 1,6° |
| 105 kt | 86% | ▼6 | 0,2° |

Quanto mais devagar, mais compensador para cima: é a estabilidade estática do avião funcionando.
Ao mudar a potência a velocidade muda e o avião oscila em "fugóide" (nariz sobe e desce com período de ~30 s); ela amortece sozinha,
mas recompensar acelera a calma. O assistente de nariz fazia isso por você.

## O que os testes mostram (física real, sem nenhuma assistência)
| Teste | Resultado |
|---|---|
| Manche solto por 120 s a 90 kt, compensado | pitch 1,6° a 2,0°, velocidade 87,8 a 88,2 kt, +90 ft de altitude |
| Pulso de manche de 1 s | oscilação de 13,8° nos primeiros 60 s cai para 0,4° entre 120 e 180 s e volta ao equilíbrio |
| Curva a 90 kt (aileron 0,35 por 1,5 s) | guinada adversa de pico 4,7° (4,1° com leme automático), derrapagem 0,5° depois de 6 s, a espiral é estável |
| Arremetida a 75 kt com potência cheia, pedais soltos | derrapagem máx. 3,1°, inclinação máx. 5,4°, nariz até 16°, IAS mín. 65 kt, rumo desvia ~23° para a esquerda em 40 s |
| Voo reto compensado | derrapagem ≈ 0° mesmo sem leme automático |

Ou seja: o assistente de nariz **não é necessário para estabilidade**; ele é conforto. O leme automático faz pouca diferença no cruzeiro e
mais nas transições (potência alta, baixa velocidade).

## Notas
- O padrão continua ASSISTIDO; nada na física foi alterado neste item. Quem já tinha as opções salvas mantém o que escolheu.
- Reproduzir os números: `npm run test:fisica` (ver `tools/testes-fisica/README.md`).
