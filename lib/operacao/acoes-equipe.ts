// Ações sobre a equipe.
import { lerLoja, lerFuncionario, salvarLoja, novaTransacao } from '@/lib/infra/repositorio';
import { getCurrentRound } from '@/lib/gameLoop';
import type { Funcoes, Conta, Funcao } from '@/lib/dominio/tipos';
import { CANDIDATOS } from '@/lib/dominio/constantes';
import { maxEquipe, ajustes, salarioDe } from '@/lib/dominio/regras';
import { ehGerente, daLoja } from '@/lib/dominio/rede';
import { lerRede } from '@/lib/infra/repositorio';
import { gerarContas } from '@/lib/operacao/contas';
import { operar } from '@/lib/operacao/operar';

/** O primeiro salário é pago na contratação; os próximos viram contas a pagar. */
export async function contratar(userId: string, companyId: string, funcao: Funcao, nivel: number) {
  const nome = CANDIDATOS[funcao][nivel];
  const novo = { companyId, ownerId: userId, funcao, nivel, nome };
  if (ehGerente(funcao)) {
    const redeId = (await lerLoja(companyId)).redeId;
    if (!redeId || (await lerRede(redeId))?.matrizId !== companyId) throw new Error('Gerente de rede só pode ser contratado pela matriz.');
  }
  const batch = await operar(userId, companyId, (c, rodada, equipe) => {
    if (equipe.some((e) => e.funcao === funcao)) throw new Error('Essa função já está ocupada.');
    if (!ehGerente(funcao) && daLoja(equipe).length >= maxEquipe(c)) throw new Error('Sem vaga. Amplie Funcionários em Estrutura.');
    c.pagas = c.pagas!.filter((id: string) => !id.startsWith(`sal_${funcao}_`));
    gerarContas(c, [...equipe, novo], rodada);
    if (c.retorno) delete c.retorno[funcao];
    return salarioDe(c, novo);
  });
  batch.salvarFuncionario(`${companyId}_${funcao}`, novo);
  await batch.confirmar();
}

/** Demitir não gasta turno; salários ainda não vencidos são cancelados. */
export async function demitir(id: string) {
  const e = await lerFuncionario(id);
  const c = { ...(await lerLoja(e.companyId)) };
  const rodada = getCurrentRound();
  if (e.funcao === 'comprador') c.funcoes = { ...c.funcoes, comprador: ajustes(c, [e]).comprador };
  c.contas = (c.contas ?? []).filter((x: Conta) => !(x.id.startsWith(`sal_${e.funcao}_`) && x.vence > rodada));
  if (c.retorno) delete c.retorno[e.funcao];
  const batch = novaTransacao();
  batch.salvarLoja(e.companyId, c);
  batch.apagarFuncionario(id);
  await batch.confirmar();
}

/** Muda um ajuste de função. Não gasta turno. */
export async function ajustar<K extends keyof Funcoes>(companyId: string, funcao: K, valor: Funcoes[K]) {
  const c = await lerLoja(companyId);
  await salvarLoja(companyId, { ...c, funcoes: { ...c.funcoes, [funcao]: valor } });
}
