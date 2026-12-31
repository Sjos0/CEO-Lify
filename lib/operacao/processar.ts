// Processa as vendas de todas as lojas desde a última vez, inclusive o período fora do jogo.
import { listarLojas, listarItens, listarFuncionarios, salvarLoja, novaTransacao } from '@/lib/infra/repositorio';
import { getCurrentRound } from '@/lib/gameLoop';
import { INTERVALO_VISITA, LIMITE_OFFLINE_H, MAX_VISITAS, DIA } from '@/lib/dominio/constantes';
import { reais, normalizar, atrasadas } from '@/lib/dominio/regras';
import { gerarContas, sincronizarSalarios } from '@/lib/operacao/contas';
import { bonusDaRede } from '@/lib/dominio/rede';
import { gerou } from '@/lib/aprendizado';
import { lerRede, lerLoja } from '@/lib/infra/repositorio';
import { simularLeva } from '@/lib/operacao/leva';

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
    // Os gerentes trabalham para toda a rede, a menos que a matriz tenha conta atrasada.
    const rede = c.redeId ? await lerRede(c.redeId) : undefined;
    let bonus = { mkt: 0, fin: 0 };
    if (rede) {
      const matriz = rede.matrizId === d.id ? c : await lerLoja(rede.matrizId);
      if (matriz && !atrasadas(matriz, rodada).length) bonus = bonusDaRede((await listarFuncionarios(rede.matrizId)).map((x) => x.dados));
    }
    const caloteAntes = c.calotes ?? 0;
    delete c.mudancasSalario;
    const diasAtras = (t: number) => Math.round((new Date(agora).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / DIA);
    const inicio = c.lastSaleAt ?? agora;
    const soma = { visitantes: 0, unidades: 0, receita: 0, recebido: 0 };
    const primeira = Math.max(1, visitas - MAX_VISITAS + 1); // fora por mais de 24h: vale o período recente
    for (let v = primeira; v <= visitas; v++) {
      const t = inicio + v * INTERVALO_VISITA;
      const r = simularLeva(c, itens, equipe, t, Math.max(1, rodada - diasAtras(t)), Math.random, bonus);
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
    if (rede) await creditarGerentes(d.id, rede.matrizId);
  }
}


/** Leva para a matriz o que os gerentes geraram numa loja da rede. */
export async function creditarGerentes(lojaId: string, matrizId: string) {
  const loja = await lerLoja(lojaId);
  const ganho = loja.ganhoRede;
  if (!ganho) return;
  delete loja.ganhoRede;
  await salvarLoja(lojaId, loja);
  const matriz = await lerLoja(matrizId);
  if (ganho.mkt) gerou(matriz, 'gerenteMarketing', ganho.mkt);
  if (ganho.fin) gerou(matriz, 'gerenteFinanceiro', ganho.fin);
  await salvarLoja(matrizId, matriz);
}
