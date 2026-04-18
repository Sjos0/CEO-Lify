# Registro de Incidentes (INCIDENTS.md)

Este arquivo documenta bugs, falhas de protocolo sistêmico e resoluções cirúrgicas, prevenindo a reincidência de erros.

- **Data:** 17/04/2026
- **Gatilho:** Retomada do Desenvolvimento (Modo Developer) e Timeout 
- **Causa Raiz:** O agente sofreu uma interrupção inesperada e precisou continuar a criação do `Developer Mode` para o e-mail administrador (`amenooc@gmail.com`). 
- **Ação Corretiva:** Finalizada a implementação do componente `DeveloperMode.tsx`, ajustadas as regras do `firestore.rules` (adicionada função `isAdmin`), modificado o `getCurrentRound` no `lib/gameLoop.ts` para capturar override do Local Storage. O componente foi inserido no `GameLayout` visível apenas para o administrador.
- **Prevenção:** Utilizar validação de ciclo completo antes do envio e salvar progresso incremental.

- **Data:** 17/04/2026
- **Gatilho:** Falta de Sincronia Instantânea no Timer de Turnos (Bug 00:00)
- **Causa Raiz:** O motor de background que regenerava turnos (`useTurns.ts`) utilizava um `setInterval` com loop cego de 60 segundos (`60000ms`), que também disparava leituras (`getDoc`) custosas. Isso causava um defeito de delay onde o timer "visual" chegava a zerar em 0 minutos/segundos, mas o Banco de Dados não se atualizava magicamente, ficando aguardando o cronômetro do loop interno dar a volta. Como consequência, a UI via o tempo zerar, "piscava", reiniciava, mas o número de turnos não subia. 
- **Ação Corretiva:** O core `useTurns.ts` foi completamente reescrito para utilizar Padrão de Reatividade com Cronômetros Exatos. Ele abandonou o Polling de 60s. Agora aciona `onSnapshot` caindo o custo e multiplicando a reatividade tática. Se uma regeneração está pendente atracada na barra visual de tempo, ele atrela um `setTimeout` para executar exatamente nos milissegundos restantes, sincronizando o piscar da interface (00:00) do `useTurnTimer` com o injetor do Banco de Dados (+100ms tático pra anti-colisão).
- **Prevenção:** Usar `onSnapshot` em hooks contínuos com recálculos via `setTimeout` exatos em vez de `setInterval` com polling tardio para engines baseadas no tempo real global.

- **Data:** 17/04/2026
- **Gatilho:** Análise de Regras Offline (Feedback e Revisão) apontou Dissonância de Variáveis
- **Causa Raiz:** Acidente Arquitetural de Tipagem e Colisão de Namespace ("Namespace Collision"). A variável `lastTurnUpdate` estava sendo tratada na página `Dashboard` como a rodada atual do dia (inteiro como "5") pelo motor de Eventos Offline da Empresa. No entanto, o `useTurns` global de recarga considerava `lastTurnUpdate` um carimbo universal de milissegundos do Epoch (`Date.now()` estilo "1700430000000"). Quando ambos atualizavam a mesma chave no Firebase, bloqueavam o cálculo um do outro, inibindo as simulações offline de existirem na inicialização e explodindo a recarga de turnos via dashboard. 
- **Ação Corretiva:** Criada a propriedade `lastRoundUpdate` (Integer) puramente separada para lidar com simulações offlines na tabela inteira. O `Dashboard` e o `Login` agora utilizam a medição de rounds com base nessa variável, preservando perfeitamente o tempo dos Turnos de 5-em-5 Minutos regidos só pelo `lastTurnUpdate` (Timestamp). Adicionado às Regras de Segurança e Schema TypeScript.
- **Prevenção:** Variáveis que misturam Medidas Temporais relativas (Rounds vs Milisegundos) necessitam sempre ter nomenclatura explícita na árvore semântica do projeto (ex: `Round` vs `Timestamp`).
