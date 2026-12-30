// Regras da loja: compra -> estoque -> áreas de venda -> venda automática, com equipe, contas e publicidade.
import { listarLojas, listarItens, listarFuncionarios, salvarLoja, novaTransacao } from '@/lib/infra/repositorio';
import { getCurrentRound } from '@/lib/gameLoop';
export type { Reposicao, Funcoes, Boleto, Conta, Contrato, Evento, Hora, Fluxo, AreaId, Vaga, Item, Avaliacao, Funcao, Estrategia, Prazo } from '@/lib/dominio/tipos';
import { INTERVALO_VISITA, LIMITE_OFFLINE_H, MAX_VISITAS, DIA } from '@/lib/dominio/constantes';
export { CAPACIDADE, INTERVALO_VISITA, LIMITE_OFFLINE_H, BASE_VISITAS, ESSENCIAIS, CAMPANHAS, NIVEIS, ATRIBUTOS, CANDIDATOS, FUNCOES, ESTRATEGIAS_COMPRA, ESTRATEGIAS_REPOSICAO, INTERVALO_FUNCIONARIO, AREAS, FOLGA_TETO } from '@/lib/dominio/constantes';
import { reais, normalizar, atrasadas } from '@/lib/dominio/regras';
export { maxEquipe, ajustes, ordenados, precoVenda, naLoja, naArea, noEstoque, margemDe, expostos, normalizar, chanceDeCompra, nivelDe, salarioDe, capEstoque, capArea, custoAmpliar, atrasadas, ativos, patrimonioDe, regrasPrazo, taxaCartao, custoRenomear } from '@/lib/dominio/regras';
import { gerarContas, sincronizarSalarios } from '@/lib/operacao/contas';
export { gerarContas, sincronizarSalarios } from '@/lib/operacao/contas';
export { reorganizar } from '@/lib/operacao/funcionarios';
import { simularLeva } from '@/lib/operacao/leva';
export { simularLeva } from '@/lib/operacao/leva';
export { comprar, expor, ajustarMargem } from '@/lib/operacao/acoes-estoque';
export { contratar, demitir, ajustar } from '@/lib/operacao/acoes-equipe';
export { cuidarPublicidade, contratarServico, cancelarServico } from '@/lib/operacao/acoes-servicos';
export { pagarTudo, pagarConta, transferir, sacarCaixa } from '@/lib/operacao/acoes-contas';
export { configurarPrazo, configurarRegras, ampliar, renomear, declaracao, fecharLoja, fecharResumo } from '@/lib/operacao/acoes-loja';

/** Processa tudo que aconteceu desde a última vez. */
export async function processarVendas(userId: string) {
  for (const d of await listarLojas(userId)) {
    const c = { ...d.dados };
    const agora = Date.now();
    const visitas = Math.floor((agora - (c.lastSaleAt ?? agora)) / INTERVALO_VISITA);
    const itens = (await listarItens(d.id)).map((x) => normalizar(x.dados, x.id));
    const equipe = (await listarFuncionarios(d.id)).map((x) => x.dados);
    c.companyCash ??= 0;
    const rodada = getCurrentRound();
    // Sem leva nova, só grava se havia salário desatualizado (saves antigos).
    if (c.lastSaleAt && visitas < 1 && c.contas) {
      if (sincronizarSalarios(c, equipe, rodada)) await salvarLoja(d.id, c);
      continue;
    }
    const caloteAntes = c.calotes ?? 0;
    delete c.mudancasSalario;
    const diasAtras = (t: number) => Math.round((new Date(agora).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / DIA);
    const inicio = c.lastSaleAt ?? agora;
    const soma = { visitantes: 0, unidades: 0, receita: 0, recebido: 0 };
    const primeira = Math.max(1, visitas - MAX_VISITAS + 1); // fora por mais de 24h: vale o período recente
    for (let v = primeira; v <= visitas; v++) {
      const t = inicio + v * INTERVALO_VISITA;
      const r = simularLeva(c, itens, equipe, t, Math.max(1, rodada - diasAtras(t)));
      soma.visitantes += r.visitantes; soma.unidades += r.unidades; soma.receita += r.receita; soma.recebido += r.recebido;
    }
    gerarContas(c, equipe, rodada);
    // Ausência de 5 minutos ou mais vira um resumo, mesmo sem nenhuma venda.
    if (visitas * INTERVALO_VISITA >= 5 * 60_000) {
      const vencido = atrasadas(c, rodada).reduce((a, x) => a + x.valor, 0);
      const calote = (c.calotes ?? 0) - caloteAntes;
      c.resumo = { t: agora, msg: [
        `Enquanto você esteve fora: ${soma.visitantes} visitantes, ${soma.unidades} unidades vendidas e ${reais(soma.receita)} em vendas.`,
        soma.recebido ? `Recebido de vendas a prazo: ${reais(soma.recebido)}.` : '',
        calote > 0 ? `Calotes: ${reais(calote)}.` : '',
        ...(c.mudancasSalario ?? []),
        vencido ? `Contas atrasadas: ${reais(vencido)}.${equipe.length ? ' A equipe está parada até o pagamento.' : ''}` : '',
        visitas > MAX_VISITAS ? `As vendas contam só as últimas ${LIMITE_OFFLINE_H}h fora.` : '',
      ].filter(Boolean).join('\n') };
    }
    delete c.mudancasSalario;
    c.lastSaleAt = inicio + visitas * INTERVALO_VISITA;
    delete c.paidAt;

    const batch = novaTransacao();
    for (const { id, ...dados } of itens) batch.salvarItem(id, dados);
    batch.salvarLoja(d.id, c);
    await batch.confirmar();
  }
}

