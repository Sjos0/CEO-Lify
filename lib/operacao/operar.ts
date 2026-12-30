// Base das ações do jogador: gasto de turno, caixa e exigência de função.
import { lerUsuario, lerLoja, listarFuncionarios, novaTransacao } from '@/lib/infra/repositorio';
import { getCurrentRound } from '@/lib/gameLoop';
import type { Funcao, Empresa, Funcionario } from '@/lib/dominio/tipos';
import { FUNCOES } from '@/lib/dominio/constantes';
import { centavos } from '@/lib/dominio/regras';
import { anotar, gerarContas } from '@/lib/operacao/contas';

/** Gasta 1 turno e aplica a mudança na loja, tudo de uma vez. A função devolve o custo, pago do caixa. */
export async function operar(userId: string, companyId: string, mudar: (c: Empresa, rodada: number, equipe: Funcionario[]) => number) {
  const u = await lerUsuario(userId);
  if ((u?.turns ?? 0) < 1) throw new Error('Sem turnos. Um novo turno chega a cada 5 minutos.');
  const c = { ...(await lerLoja(companyId)) };
  const equipe = (await listarFuncionarios(companyId)).map((d) => d.dados);
  const rodada = getCurrentRound();
  gerarContas(c, equipe, rodada);
  const custo = mudar(c, rodada, equipe);
  if (custo > (c.companyCash ?? 0)) throw new Error('Caixa da empresa insuficiente.');
  c.companyCash = centavos((c.companyCash ?? 0) - custo);
  if (custo) anotar(c, rodada, 'despesa', custo);
  const batch = novaTransacao();
  batch.gastarTurno(userId, u.turns! >= 50);
  batch.salvarLoja(companyId, c);
  return batch;
}

export const exigir = (equipe: Funcionario[], funcao: Funcao) => {
  if (!equipe.some((e) => e.funcao === funcao)) throw new Error(`Contrate um ${FUNCOES[funcao].nome}.`);
};
