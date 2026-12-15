# Resposta dos comandos: Suave · Normal · Ágil (V12.4)

Pedido: deixar o avião "mais responsivo". Antes de mexer, medi com a física real (bancada em `tools/testes-fisica`): **a aerodinâmica já responde rápido**.
Com comando total a 90 kt, em manche analógico, o avião inclina 30° em 0,63 s e sobe 10° de nariz em 0,32 s (taxa de arfagem de pico de ~70°/s, muito acima de um C172 real).
Então o que parece "lento" está no **caminho do comando**:

- **Teclado:** o comando entra em rampa (profundor 0,7 do curso por segundo: 1,4 s até o curso total; aileron 1,8/s; pedal 2,2/s).
- **Toque (celular):** o manche virtual usa uma curva que suaviza pequenos desvios (expoente 1,25) e precisa do curso inteiro para o comando total.
  A "Sensibilidade" das Configurações valia só para o mouse e a "Zona morta" só para controle (gamepad).

## O que foi feito
**Configurações › Controles › Resposta dos comandos** (SUAVE · NORMAL · ÁGIL) e **Sensibilidade do toque** (50–200%). O padrão é **NORMAL** = exatamente como era.
A aerodinâmica e o modo analógico (manche, controle) **não mudam** com a escolha.

| | Suave | Normal | Ágil |
|---|---|---|---|
| Rampa do teclado: profundor / aileron / pedal (por s) | 0,5 / 1,2 / 1,6 | 0,7 / 1,8 / 2,2 | 1,6 / 3,2 / 3,6 |
| Volta ao centro (por s) | 2 / 3 / 3 | 2,5 / 4 / 4 | 4 / 6 / 6 |
| Toque: ganho do manche virtual | 0,85× | 1× | 1,3× |
| Toque: curva (1 = linear) | 1,5 | 1,25 | 1,05 |

## Efeito medido (90 kt, comando total)
| | Analógico (qualquer preset) | Teclado Suave | Teclado Normal | Teclado Ágil |
|---|---|---|---|---|
| Inclinar 30° | 0,63 s | 0,96 s | 0,82 s | 0,71 s |
| +10° de nariz | 0,32 s | 0,91 s | 0,76 s | 0,52 s |

O analógico é o limite aerodinâmico; o Ágil fecha a maior parte da distância do teclado até ele.

## Se continuar lento
Me diga o aparelho e o eixo: celular (toque), teclado, mouse ou controle; e se o atraso é na arfagem, na inclinação ou no leme.
Se for atraso entre o dedo e o avião (e não a velocidade do avião), o próximo suspeito é a taxa de quadros no celular. Posso medir com o botão de diagnóstico.
