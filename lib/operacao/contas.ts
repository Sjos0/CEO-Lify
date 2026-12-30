// Contas da loja e fluxo de caixa: base da simulação e das ações.
import type { Conta, Fluxo, Funcao, Empresa, Funcionario } from '@/lib/dominio/tipos';
import { ESSENCIAIS, FUNCOES } from '@/lib/dominio/constantes';
import { centavos, salarioDe, atrasadas } from '@/lib/dominio/regras';

export function anotar(c: Empresa, rodada: number, campo: 'receita' | 'despesa', valor: number) {
  const fluxo: Fluxo = (c.fluxo ??= {});
  const r = (fluxo[rodada] ??= { receita: 0, despesa: 0 });
  r[campo] = centavos(r[campo] + valor);
  for (const k of Object.keys(fluxo)) if (Number(k) < rodada - 9) delete fluxo[k];
}

/** O salário vigente vale para toda conta em aberto que ainda não venceu; vencidas e pagas não mudam. */
export function sincronizarSalarios(c: Empresa, equipe: Funcionario[], rodada: number) {
  let mudou = false;
  for (const e of equipe)
    for (const x of (c.contas ?? []) as Conta[])
      if (x.id.startsWith(`sal_${e.funcao}_`) && x.vence >= rodada && x.valor !== salarioDe(c, e)) {
        x.valor = salarioDe(c, e);
        mudou = true;
      }
  return mudou;
}

/** Cria as contas até 3 rodadas à frente. Com conta vencida, a equipe para e não gera salário novo. */
export function gerarContas(c: Empresa, equipe: Funcionario[], rodada: number) {
  c.contas ??= [];
  c.pagas ??= [];
  if (c.divida! > 0) c.contas.push({ id: 'divida', desc: 'Salários atrasados', valor: c.divida!, vence: rodada });
  delete c.divida;
  const parada = atrasadas(c, rodada).length > 0;
  if (parada) c.contas = c.contas.filter((x: Conta) => !(x.id.startsWith('sal_') && x.vence > rodada));
  const tem = new Set([...c.pagas, ...c.contas.map((x: Conta) => x.id)]);
  const criar = (id: string, desc: string, valor: number, vence: number) => {
    if (!tem.has(id)) c.contas!.push({ id, desc, valor, vence });
  };
  for (let r = Math.min((c.geradoAte ?? rodada) + 1, rodada + 1); r <= rodada + 3; r++) {
    for (const s of ESSENCIAIS) criar(`${s.id}_${r}`, `Serviço de ${s.nome.toLowerCase()}`, s.valor, r);
    if (!parada) for (const e of equipe) criar(`sal_${e.funcao}_${r}`, `Salário + encargos de ${e.nome ?? FUNCOES[e.funcao as Funcao].nome}`, salarioDe(c, e), r);
  }
  sincronizarSalarios(c, equipe, rodada);
  c.geradoAte = rodada + 3;
  c.pagas = c.pagas.filter((id: string) => id === 'divida' ? false : Number(id.split('_').pop()) >= rodada);
}
