// Vendas a prazo do passado: vencimento, calote e atraso.
import type { Boleto, Evento } from '@/lib/dominio/tipos';
import { centavos, reais, atrasadas } from '@/lib/dominio/regras';

/** Cobra o que venceu: calote, atraso e pagamento. Devolve o total recebido. */
export function receberVencidos(c: any, rodada: number, t: number, sorte: () => number, eventos: Evento[]) {
  // O que já venceu entra no caixa mesmo sem funcionário ou com contas atrasadas.
  const vencidas = (c.receber ?? []).filter((x: any) => x.vence <= rodada);
  let recebido = 0;
  if (vencidas.length) {
    c.receber = c.receber.filter((x: any) => !vencidas.includes(x));
    const pagos: string[] = [];
    const perdidos = new Set<string>();
    const atrasos: Boleto[] = [];
    for (const x of vencidas) {
      const boletos: Boleto[] = x.boletos ?? [];
      const certo = x.valor - boletos.reduce((a, k) => a + k.v, 0);
      if (certo > 0.005) {
        recebido += certo;
        pagos.push(...(x.itens ?? (boletos.length ? [] : [`Saldo anterior: ${reais(certo)}`])));
      }
      for (const k of boletos) {
        // O calote só aparece no vencimento e derruba as parcelas seguintes da mesma venda.
        const dado = perdidos.has(k.venda) ? 0 : sorte();
        if (dado < k.risco) {
          perdidos.add(k.venda);
          c.calotes = centavos((c.calotes ?? 0) + k.v);
          eventos.push({ t, msg: `⚠️ Calote: ${k.d} não foi paga (${reais(k.v)})` });
        } else if (!k.atrasado && dado < k.risco + 0.08) {
          atrasos.push({ ...k, v: centavos(k.v * 1.02), risco: k.risco * 3, atrasado: true });
          eventos.push({ t, msg: `⏳ Atraso: ${k.d} (${reais(k.v)}) ficou para a próxima rodada, com 2% de multa` });
        } else {
          recebido += k.v;
          pagos.push(`${k.d}${k.atrasado ? ', paga com atraso' : ''}: ${reais(k.v)}`);
        }
      }
    }
    // Parcelas futuras de quem deu calote também se perdem.
    for (const x of c.receber) {
      for (const k of (x.boletos ?? []).filter((k: Boleto) => perdidos.has(k.venda))) {
        x.valor = centavos(x.valor - k.v);
        c.calotes = centavos((c.calotes ?? 0) + k.v);
      }
      if (x.boletos) x.boletos = x.boletos.filter((k: Boleto) => !perdidos.has(k.venda));
    }
    c.receber = c.receber.filter((x: any) => x.valor > 0.005);
    for (const k of atrasos) {
      let conta = c.receber.find((x: any) => x.vence === rodada + 1);
      if (!conta) c.receber.push((conta = { vence: rodada + 1, valor: 0, itens: [] }));
      conta.valor = centavos(conta.valor + k.v);
      (conta.boletos ??= []).push(k);
    }
    c.receber.sort((a: any, b: any) => a.vence - b.vence);
    recebido = centavos(recebido);
    if (recebido) eventos.push({ t, msg: `Recebido ${reais(recebido)} de vendas a prazo`, detalhes: pagos });
  }
  return recebido;
}
