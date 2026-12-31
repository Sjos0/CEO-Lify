# Counter — design e arquitetura como estão

Documento descritivo da arquitetura presente no repositório (versão 1.10.2), para quem chega saber onde cada coisa mora, o que os testes garantem e como build/release funcionam hoje.

## Estrutura

- **`app/`** — telas Next.js (App Router). Rotas do jogo em `app/(game)/`: dashboard, empresa (a tela principal da loja), equipe, ceo, logs, menu, selecionar-modo. `app/(auth)/` existe da estrutura original, mas o jogo atual não tem login.
- **`components/`** — componentes de UI; os da loja ficam em `components/loja/` (Contas, Pagamento, Equipe, Estratégias, Avaliações, Fluxo, Declaração etc.), além de drawers (e-mail, wiki, assistente financeiro), painel de backup e aviso de atualização.
- **`lib/dominio/`** — centro do jogo, sem banco e sem UI: `tipos.ts` (tipos centrais: Empresa, Funcionario, Item, Prazo etc.), `constantes.ts` (capacidades, campanhas, níveis, funções, áreas, melhoria de qualidade) e `regras.ts` (cálculos puros: preço, chance de compra, qualidade, patrimônio). Conteúdo de jogo (produto, campanha, função) é dado em constante/catálogo, não lógica espalhada.
- **`lib/operacao/`** — simulação e ações do jogador, um módulo por responsabilidade: `leva.ts` orquestra a simulação chamando `visitantes`, `clientes`, `pagamentos`, `recebimentos`, `feedbacks`, `funcionarios` e `contas`; ações do jogador em `acoes-estoque`, `acoes-equipe`, `acoes-contas`, `acoes-servicos`, `acoes-loja`; `operar.ts` é a base transacional das ações e `processar.ts` processa o tempo decorrido (incluindo ausência).
- **Rede de Negócios** — documento na coleção `redes` (nome, ramo, `matrizId`, `filiaisIds`); lojas ganham `redeId` opcional e os gerentes são documentos de `employees` da matriz. Regras em `lib/dominio/rede.ts`, ações em `lib/operacao/acoes-rede.ts`, telas em `components/rede/`.
- **`lib/infra/repositorio.ts`** — acesso aos dados do núcleo com nomes do domínio (lerLoja, listarItens, novaTransacao etc.), sem vazar tipos do banco para quem chama.
- **Arquivos soltos em `lib/`** — anteriores à divisão em camadas e ainda em uso: `localdb.ts` (banco local), `aprendizado.ts` (lote de feedbacks), `correio.ts`, `gameLoop.ts`/`turnos.ts` (rodadas e turnos), `produtos.ts` (catálogo), `gameData.ts`, `newGame.ts`, `atualizacao.ts`. Algumas telas e hooks ainda importam `localdb` diretamente, fora do repositório.
- **`android/`** — projeto Capacitor/Android com plugins Kotlin próprios: `BackupPlugin.kt` (exportar/importar save por arquivo) e `UpdatePlugin.kt` (baixar e instalar APK de atualização, restrito a URLs do GitHub do projeto).
- **`docs/referencia-v1.1.md`** — referência do jogo que inspirou o Counter. **`INCIDENTS.md`** — registro de bugs antigos e causas (ex.: colisão de variável temporal entre rodada e timestamp).

## Convenções observáveis no código

- TypeScript em todo o app; no núcleo (`lib/dominio`, `lib/operacao`, `lib/infra`) não há `any` — ele permanece na borda do banco (`localdb.ts`) e em arquivos soltos como `aprendizado.ts` e `correio.ts`.
- Campos novos de save são opcionais com padrão igual ao comportamento anterior; há testes de save antigo carregando e convertendo (dívida virando conta, loja antiga convertida, compra padrão sem mudança).
- Simulação determinística sob teste: relógio e sorteio são injetáveis; a ordem dos sorteios e das somas em centavos faz parte do comportamento congelado pelos testes de referência.
- Valores monetários arredondados em centavos nas regras (`centavos` em `lib/dominio/regras.ts`).

## Testes e o que eles garantem

`npm test` roda 7 arquivos com o test runner do Node via `tsx` :

- **`tests/comercio.test.mts`** — comportamento dos sistemas: contratação e salários, contas vencidas, serviços, assistentes, margem, pagamentos a prazo, calote/atraso, avaliações, lote de 100, aprendizado, salário por retorno, recarga de turnos, ausência longa, save antigo.
- **`tests/simulacao.test.mts`** — caracterização: 10 testes com relógio e sorteio fixos comparando o estado final completo com resultados gravados em `tests/referencia/*.json` (leva comum, loja vazia, à vista, crediário, análise/teto, equipe, conta vencida, publicidade + lote, assistentes, ausência). Qualquer mudança de valor, ordem de sorteio ou evento quebra o teste.
- **`tests/qualidade.test.mts`** — qualidade desbloqueada: níveis, custo, caixa, teto, migração de save e Comprador.
- **`tests/rede.test.mts`** — criação e recusas, dissolução, save sem rede, financeiro consolidado, gerentes e teto.
- **`tests/devolucao.test.mts`** — caixa, limite do estoque, mostruário, qualidade, Comprador e save antigo.
- **`tests/lotes.test.mts`** — lotes por qualidade, ordem de venda, devolução por lote e conversão de save.
- **`tests/quantidade.test.mts`** — limites de quantidade na compra e no mostruário (estoque cheio, espaço parcial, folga no estoque).

Não verificado: não há testes de UI/tela nem teste automatizado no aparelho; o comportamento visual só é conferido manualmente no celular.

## CI, build e release como funcionam hoje

Um único workflow, `.github/workflows/android.yml` ("Android APK"), disparado em push na `main`, em tags `v*` e manualmente (`workflow_dispatch`):

1. `npm ci`, `npm test` e `npm run build` (Next.js, saída estática para o Capacitor).
2. `npx cap sync android` e compilação do APK release assinado com keystore vindo dos secrets do GitHub Actions.
3. O APK é publicado como artefato `Counter-apk` em toda execução; em tag `v*`, o workflow também cria um release (pré-release) no GitHub com o APK anexado.

Versão do app é definida em `android/app/build.gradle` (`versionName`/`versionCode`); o `package.json` permanece em `0.1.0` e não é a fonte da versão do jogo.
