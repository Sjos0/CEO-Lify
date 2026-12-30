// A venda que está acontecendo agora: forma de pagamento, parcelamento e taxas.
import type { Boleto, Prazo, Empresa, Funcionario } from '@/lib/dominio/tipos';
import { FOLGA_TETO } from '@/lib/dominio/constantes';
import { centavos, reais, regrasPrazo, taxaCartao } from '@/lib/dominio/regras';

export type AReceber = Map<number, { valor: number; itens: string[]; boletos: Boleto[] }>;

/** Regras em vigor nesta leva e o efeito do parcelamento no movimento. */
export function condicoesPrazo(c: Empresa, operador: Funcionario | undefined) {
  const prazo = !!(operador && c.aPrazo && (regrasPrazo(c).parcCartao || regrasPrazo(c).boleto));
  const regras = regrasPrazo(c);
  // Extra de movimento e de procura pelo parcelamento; o acréscimo afasta um pouco.
  const acrescimo = regras.juros + (regras.parcCartao && !regras.boleto ? taxaCartao(regras) : 0);
  const atracao = 1 + Math.max(0, 0.08 + 0.02 * regras.parcelas - 0.006 * acrescimo);
  const procura = Math.min(0.75, Math.max(0.05, 0.32 + 0.08 * regras.parcelas - 0.02 * acrescimo - regras.entrada / 500));
  return { prazo, regras, atracao, procura };
}
export type Condicoes = ReturnType<typeof condicoesPrazo>;

/** Como o cliente tenta pagar. A ordem dos sorteios aqui é parte do comportamento. */
export function escolherPagamento(c: Empresa, { prazo, regras, procura }: Condicoes, cheio: number, sorte: () => number) {
    // Quem quer parcelar passa pela parcela mínima, pelo teto e pela análise de crédito.
    const financiado = cheio * (1 - regras.entrada / 100);
    const parcelas = regras.minima ? Math.min(regras.parcelas, Math.floor(financiado / regras.minima)) : regras.parcelas;
    let depois = prazo && sorte() < procura;
    let recusa = '';
    const noCartao = depois && regras.parcCartao && (!regras.boleto || sorte() < 0.6);
    if (depois) {
      let chance = 0;
      if (parcelas < 1) [recusa, chance] = [`valor abaixo da parcela mínima de ${reais(regras.minima)}`, 0.2];
      else if (c.doPrazo!.prazo + cheio > ((c.doPrazo!.total + cheio) * regras.limite) / 100 + FOLGA_TETO) [recusa, chance] = [`teto de ${regras.limite}% de vendas a prazo atingido`, 0.2];
      else if (!noCartao && regras.analise === 'rigorosa' && sorte() >= 0.7) [recusa, chance] = ['crédito não aprovado', 0.4];
      if (recusa) {
        depois = false;
        if (sorte() < chance) { return { desistiu: recusa }; }
      }
    }
    let forma = '', valor = cheio, taxaVista = 0;
    if (!depois) {
      const escolha = sorte();
      const pix = 0.5 + regras.descontoPix * 0.02;
      const quer = escolha < pix ? 'Pix' : escolha < pix + 0.15 ? 'Débito' : escolha < pix + 0.3 ? 'Crédito à vista' : 'Dinheiro';
      const aceitas = { Dinheiro: regras.dinheiro, Pix: regras.pix, 'Débito': regras.debito, 'Crédito à vista': regras.credito };
      const outra = (Object.keys(aceitas) as (keyof typeof aceitas)[]).find((f) => aceitas[f]);
      if (!outra) return { desistiu: 'a loja não aceita pagamento à vista' };
      if (!aceitas[quer] && sorte() < 0.15) return { desistiu: `a loja não aceita ${quer}` };
      forma = aceitas[quer] ? quer : outra;
      if (forma === 'Pix') valor = centavos(cheio * (1 - regras.descontoPix / 100));
      taxaVista = forma === 'Débito' ? regras.taxaDebito : forma === 'Crédito à vista' ? regras.taxaCredito : 0;
      // Quanto maior a taxa cobrada, mais cliente muda de forma ou desiste.
      if (taxaVista && sorte() < taxaVista / 50) {
        const semTaxa = regras.pix ? 'Pix' : regras.dinheiro ? 'Dinheiro' : '';
        if (!semTaxa) return { desistiu: `achou alta a taxa de ${taxaVista}% no cartão` };
        forma = semTaxa; taxaVista = 0;
        if (forma === 'Pix') valor = centavos(cheio * (1 - regras.descontoPix / 100));
      }
    }
    return { desistiu: undefined, depois, noCartao, recusa, forma, valor, taxaVista, financiado, parcelas };
}
export type Pagamento = Extract<ReturnType<typeof escolherPagamento>, { desistiu: undefined }>;

/** Fecha a venda: preenche os detalhes e diz o que entra agora, o que fica fiado e o extra cobrado. */
export function fecharPagamento(c: Empresa, p: Pagamento, regras: Prazo, venda: { cheio: number; item: string; t: number; visitante: string; rodada: number; detalhes: string[]; aReceber: AReceber }) {
  const { depois, noCartao, recusa, valor, taxaVista, financiado, parcelas } = p;
  const { cheio, item, t, visitante, rodada, detalhes, aReceber } = venda;
  let { forma } = p;
  let fiado = 0, extra = 0;
  const entradas: number[] = [];
    if (depois) {
      c.doPrazo!.prazo += cheio;
      fiado = valor;
      const entrada = valor - financiado;
      const pct = regras.juros;
      const taxaPct = noCartao ? taxaCartao(regras, parcelas) : 0;
      const juros = (financiado * pct) / 100;
      // A taxa é cobrada do cliente e fica com a loja.
      const taxa = (financiado * taxaPct) / 100;
      const liquido = financiado + juros + taxa;
      const parcela = liquido / parcelas;
      entradas.push(entrada);
      extra = juros + taxa;
      forma = `${noCartao ? 'Cartão de crédito' : 'Crediário / boleto'} ${parcelas}x de ${reais(parcela)}`;
      if (entrada) detalhes.push(`Entrada: ${reais(entrada)}`);
      if (juros) detalhes.push(`Acréscimo de ${pct.toLocaleString('pt-BR')}%: ${reais(juros)}`);
      if (taxa) detalhes.push(`Taxa da maquininha (${taxaPct.toLocaleString('pt-BR')}%) paga pelo cliente: ${reais(taxa)}`);
      if (noCartao && regras.antecipar) {
        entradas.push(liquido);
        detalhes.push(`Antecipado: ${reais(liquido)} entrou no caixa agora.`);
      } else for (let k = 1; k <= parcelas; k++) {
        const conta = aReceber.get(rodada + k) ?? { valor: 0, itens: [], boletos: [] };
        const v = centavos(liquido / parcelas);
        const d = `Parcela ${k}/${parcelas} de ${item} (${noCartao ? 'cartão' : 'boleto'})`;
        conta.valor += v;
        if (noCartao) conta.itens.push(`${d}: ${reais(v)}`);
        else conta.boletos.push({ venda: `${t}_${visitante}`, d, v, risco: (regras.analise === 'todos' ? 0.08 : 0.01) / parcelas });
        aReceber.set(rodada + k, conta);
        detalhes.push(`Parcela ${k}/${parcelas}: ${reais(v)} na rodada ${rodada + k}`);
      }
    } else {
      if (recusa) detalhes.push(`Não parcelou (${recusa}); pagou à vista.`);
      if (valor < cheio) detalhes.push(`Desconto no Pix: ${reais(cheio - valor)}`);
      const taxa = centavos((valor * taxaVista) / 100);
      if (taxa) detalhes.push(`Taxa da maquininha (${taxaVista.toLocaleString('pt-BR')}%) paga pelo cliente: ${reais(taxa)}`);
      entradas.push(taxa);
      extra = taxa;
      detalhes.push(`Recebido agora: ${reais(valor + taxa)}`);
    }
  return { forma, fiado, extra, entradas };
}

/** Junta as parcelas novas ao que já havia a receber. */
export function agendarParcelas(c: Empresa, aReceber: AReceber) {
  for (const [vence, { valor: v, itens: novos, boletos }] of aReceber) {
    c.receber ??= [];
    const conta = c.receber.find((x) => x.vence === vence);
    if (conta) {
      conta.itens = [...(conta.itens ?? [`Saldo anterior: ${reais(conta.valor)}`]), ...novos].slice(-60);
      conta.valor = centavos(conta.valor + v);
    } else c.receber.push({ vence, valor: centavos(v), itens: novos.slice(-60) });
    if (boletos.length) (c.receber.find((x) => x.vence === vence)!.boletos ??= []).push(...boletos);
  }
  c.receber?.sort((a, b) => a.vence - b.vence);
}
