// Avaliações dos visitantes e o que a equipe aprende com elas.
import { CATALOGO, type Loja, type Produto } from '@/lib/produtos';
import { aprender, registrar, resumir, type Lote, type Motivo, type Sinal } from '@/lib/aprendizado';
import type { Evento, AreaId, Item, Avaliacao, Empresa, EquipeAtiva } from '@/lib/dominio/tipos';
import { AREAS } from '@/lib/dominio/constantes';
import { reais, naLoja } from '@/lib/dominio/regras';
import { reorganizar } from '@/lib/operacao/funcionarios';

/** Coleta o que cada visitante da leva disse, sentiu falta e sinalizou. */
export function coletor(loja: Loja, itens: Item[], t: number) {
  const feedbacks: string[] = [];
  const avaliacoes: Avaliacao[] = [];
  // O que o visitante sentiu falta: primeiro o que esgotou, depois o que a loja não expõe.
  const sinais: Sinal[] = [];
  const faltando = (v: number) => {
    const tem = new Set(itens.filter((i) => naLoja(i) > 0).map((i) => i.productId));
    const esgotados = itens.filter((i) => Object.keys(i.areas).length && !tem.has(i.productId)).map((i) => i.productId);
    const fora = esgotados.length ? esgotados : (CATALOGO[loja] ?? []).map((p) => p.id).filter((id) => !tem.has(id));
    const id = fora[v % fora.length];
    const nome = CATALOGO[loja]?.find((p) => p.id === id)?.nome;
    return { id: esgotados.includes(id) ? id : undefined, texto: nome ? `Sentiu falta de ${nome} no mostruário.` : 'Nada: encontrou o que queria ver.' };
  };
  const visitante = (v: number) => {
    const nome = `Visitante ${v + 1}`;
    const avaliar = (a: Omit<Avaliacao, 't' | 'visitante' | 'faltou'> & { faltou?: string }, sinal: Omit<Sinal, 'comprou' | 'produto'> = {}) => {
      const f = faltando(v);
      avaliacoes.push({ t, visitante: nome, faltou: f.texto, ...a });
      sinais.push({ comprou: a.comprou, produto: a.produto, faltou: f.id, ...sinal });
    };
    return {
      nome,
      vazio() {
        feedbacks.push('Não encontrou produtos.');
        avaliar({ comprou: false, gostou: 'Nada em especial.', naoGostou: 'O mostruário estava vazio.', motivo: 'Não havia nenhum produto exposto.' }, { motivo: 'falta' });
      },
      semInteresse({ produto, vaga, percebida, preco, maxima, minima, caro, onde, area }: { produto: Produto; vaga: { margem: number }; percebida: number; preco: number; maxima: number; minima: number; caro: boolean; onde: string; area: AreaId }) {
        feedbacks.push('Não teve interesse pelos produtos.');
        const motivo = caro ? `${produto.nome} estava caro: ${reais(preco)}, com margem de ${vaga.margem}% (sugerida até ${maxima}%).`
          : percebida > (minima + maxima) / 2 ? `Achou ${reais(preco)} um pouco caro por ${produto.nome}.`
          : produto.estrelas < 3.5 ? `Não gostou da qualidade de ${produto.nome} (★ ${produto.estrelas}).`
          : `Olhou ${produto.nome}, mas não decidiu levar.`;
        const tipo: Motivo = caro || percebida > (minima + maxima) / 2 ? 'preço' : produto.estrelas < 3.5 ? 'qualidade' : 'não gostou';
        avaliar({ comprou: false, produto: produto.id, gostou: caro ? `Viu ${produto.nome} em ${onde}.` : `O preço de ${produto.nome} e a exposição em ${onde}.`, naoGostou: motivo, motivo }, { motivo: tipo, critica: tipo, area });
      },
      desistiu(produto: Produto, item: string, cheio: number, motivo: string) {
        feedbacks.push(`Cancelou a compra de ${item} (${reais(cheio)}): ${motivo}.`);
        avaliar({ comprou: false, produto: produto.id, gostou: `Gostou de ${produto.nome} (★ ${produto.estrelas}).`, naoGostou: `Não conseguiu pagar como queria: ${motivo}.`, motivo: `Desistiu no caixa: ${motivo}.` }, { motivo: 'pagamento' });
      },
      comprou({ produto, vaga, item, forma, preco, caro, convencido, recusa, faltouUnidade, area }: { produto: Produto; vaga: { margem: number }; item: string; forma: string; preco: number; caro: boolean; convencido: boolean; recusa: string; faltouUnidade: boolean; area: AreaId }) {
        feedbacks.push(`Comprou ${item} · ${forma}.`);
        avaliar({
          comprou: true, produto: produto.id,
          gostou: `Gostou de ${produto.nome} (★ ${produto.estrelas}), ${caro ? 'mesmo pagando caro' : `pelo preço de ${reais(preco)}`}, e pagou com ${forma}.${convencido ? ' O atendimento ajudou a decidir.' : ''}`,
          naoGostou: recusa ? `Não pôde parcelar: ${recusa}.` : caro ? `O preço estava acima do normal (margem de ${vaga.margem}%).` : 'Nada a reclamar.',
          ...(faltouUnidade && { faltou: `Só havia 1 unidade de ${produto.nome} exposta.` }),
        }, { area, ...(caro && { critica: 'preço' as Motivo }), ...(faltouUnidade && { faltou: produto.id }) });
      },
    };
  };
  return { feedbacks, avaliacoes, sinais, visitante };
}

/** A cada 100 avaliações: resumo, aprendizado da equipe e reorganização. */
export function processarSinais(c: Empresa, loja: Loja, itens: Item[], ativa: EquipeAtiva, sinais: Sinal[], t: number, sorte: () => number, eventos: Evento[]) {
  for (const sinal of sinais) {
    const lote: Lote | undefined = registrar(c, sinal);
    if (!lote) continue;
    const resumo = resumir(lote, (id) => CATALOGO[loja].find((p) => p.id === id)?.nome ?? id, (id) => AREAS.find((a) => a.id === id)!.nome);
    const alunos = aprender(c, lote, ativa, sorte);
    const movidos = ativa.has('repositor') ? reorganizar(c, itens, ativa.get('repositor')!.nivel ?? 0) : [];
    eventos.push({ t, msg: '📊 Resumo de 100 avaliações dos clientes', detalhes: [...resumo, alunos.length ? `Entregue a: ${alunos.join(' e ')}.` : 'Sem Comprador nem Repositor para aprender.', ...movidos] });
  }
}
