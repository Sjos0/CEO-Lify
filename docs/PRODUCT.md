# Counter — o produto como ele é

Documento descritivo do estado atual do projeto (versão 1.9.1, `versionCode 23` em `android/app/build.gradle`), para quem chega ao repositório saber do que se trata antes de ler código. Descreve o que está implementado; não registra intenções futuras.

## O que é

Counter é um simulador de gestão de empresas para Android, em português, sem login e sem servidor: todo o estado do jogo fica no aparelho (ver `README.md` e `SECURITY.md`). O jogador funda lojas de comércio, compra produtos, expõe no mostruário, define margens, contrata funcionários e acompanha caixa, contas e avaliações de clientes ao longo de rodadas.

Stack: Next.js 15 + React 19 empacotado com Capacitor 7 para Android (`capacitor.config.ts`, appId `com.sjos0.ceolify`), com plugins nativos em Kotlin para backup e atualização (`android/app/src/main/java/com/sjos0/ceolify/`). Não há backend próprio; a única chamada de rede do app é a consulta de releases no GitHub para avisar de atualização (`lib/atualizacao.ts`).

## Como se joga (sistemas presentes)

- **Lojas e produtos.** Três tipos de loja (bijuterias, ferragens, roupas — `BASE_VISITAS` em `lib/dominio/constantes.ts`), cada uma com catálogo próprio de produtos com custo e qualidade em estrelas (`lib/produtos.ts`). É possível ter mais de uma loja, ampliar estrutura e renomear (custo crescente).
- **Estoque e mostruário.** Capacidade de estoque de 150 unidades por nível (`CAPACIDADE`); mostruário dividido em 4 áreas (vitrine, frente, centro, fundos) com capacidades e pesos de atenção diferentes (`AREAS`). Só produto exposto vende; margem é por produto e vale em todas as áreas.
- **Visitantes e vendas.** Visitantes chegam em levas a cada 20 segundos de simulação (`INTERVALO_VISITA`), em quantidade que depende do tipo de loja e de campanhas de publicidade contratadas (panfletagem a TV regional e website, `CAMPANHAS`). A chance de compra combina preço percebido e qualidade do item (`lib/dominio/regras.ts`, `lib/operacao/visitantes.ts`).
- **Fornecedores e qualidade.** Cada compra pode vir de três fornecedores — Econômico (custo ×0,75, −1 estrela), Padrão (×1,0) e Premium (×1,4, +1 estrela), definidos em `FORNECEDORES`. Custo e qualidade do item em estoque são médias ponderadas das compras (`misturarCompra` em `lib/dominio/regras.ts`), e a qualidade altera o preço que o cliente considera justo (`VALOR_ESTRELA`).
- **Pagamentos.** Venda à vista (dinheiro, Pix com desconto configurável, débito e crédito com taxas da maquininha) e a prazo (cartão parcelado, boleto/crediário), com regras configuráveis de parcelas, teto, análise de crédito, juros, entrada e antecipação (`Prazo` em `lib/dominio/tipos.ts`, `lib/operacao/pagamentos.ts`). Parcelas vencem em rodadas futuras e podem atrasar ou virar calote (`lib/operacao/recebimentos.ts`).
- **Contas e caixa.** Salários, serviços, campanhas e essenciais (energia e água) geram contas a pagar por rodada; conta vencida para a equipe. Há caixa da loja e caixa pessoal, com transferência e saque, declaração e fluxo de caixa (`components/loja/`, `lib/operacao/contas.ts`).
- **Funcionários.** Seis funções — Comprador, Repositor, Vendedor, Assistente Financeiro, Assistente de Marketing e Operador de Caixa (`FUNCOES`) — em três níveis (Iniciante, Intermediário, Especialista) com salário e desempenho próprios (`NIVEIS`). Comprador e Repositor agem automaticamente a cada 4 minutos (`INTERVALO_FUNCIONARIO`) conforme estratégias configuráveis; o salário de funções medidas pode ser ajustado pelo retorno entregue, começando em faixa reduzida.
- **Avaliações e aprendizado.** Todo visitante deixa avaliação coerente com a visita (comprou ou não, motivo, o que faltou). A cada 100 avaliações o placar fecha um lote, publica resumo nas atividades e alimenta o aprendizado do Comprador e do Repositor, que ajustam compras e reposição; dados recentes pesam mais (`lib/aprendizado.ts`, `lib/operacao/feedbacks.ts`).
- **Turnos, rodadas e tempo.** Ações do jogador custam turnos (máximo 50, recarga de 1 a cada 5 minutos — `lib/turnos.ts`). O mundo continua com o jogador fora: ao voltar, vendas, recebimentos e vencimentos do período ausente são processados até o limite de 24 horas de simulação (`LIMITE_OFFLINE_H`), com resumo de ausência.
- **Correio e wiki.** E-mails internos relatam marcos e novidades de versão (`lib/correio.ts`); há uma wiki dentro do jogo (`components/WikiDrawer.tsx`) e referência histórica do jogo que inspirou o projeto em `docs/referencia-v1.1.md`.

## Estado atual

- Versão 1.9.1 na `main`; releases Android publicados pelo GitHub Actions a partir de tags `v*` (ver `DESIGN.md`).
- Save local no aparelho, com backup e restauração por arquivo (seletor do Android, incluindo Google Drive) na tela "Selecionar Modo".
- Sem contas de usuário, sem sincronização entre aparelhos e sem compras dentro do app — nada disso existe no código atual.
