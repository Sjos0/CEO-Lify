// Dinheiro: pagamento de contas, transferências e saque.
import { lerUsuario, lerLoja, salvarLoja, novaTransacao } from '@/lib/infra/repositorio';
import { getCurrentRound } from '@/lib/gameLoop';
import type { Conta } from '@/lib/dominio/tipos';
import { centavos } from '@/lib/dominio/regras';
import { anotar } from '@/lib/operacao/contas';
import { operar, exigir } from '@/lib/operacao/operar';

/** Assistente Financeiro: paga de uma vez o que vence até a próxima rodada, por 1 turno. */
export async function pagarTudo(userId: string, companyId: string) {
  const batch = await operar(userId, companyId, (c, rodada, equipe) => {
    exigir(equipe, 'financeiro');
    const alvo: Conta[] = c.contas!.filter((x: Conta) => x.vence <= rodada + 1);
    if (!alvo.length) throw new Error('Não há contas para pagar agora.');
    c.contas = c.contas!.filter((x: Conta) => !alvo.includes(x));
    c.pagas = [...c.pagas!, ...alvo.map((x) => x.id)];
    return centavos(alvo.reduce((a, x) => a + x.valor, 0));
  });
  await batch.confirmar();
}

/** Pagar uma conta por vez não gasta turno. */
export async function pagarConta(companyId: string, id: string) {
  const c = { ...(await lerLoja(companyId)) };
  const x: Conta | undefined = (c.contas ?? []).find((y: Conta) => y.id === id);
  if (!x) return;
  if (x.valor > (c.companyCash ?? 0)) throw new Error('Caixa da empresa insuficiente.');
  c.companyCash = centavos(c.companyCash! - x.valor);
  c.contas = c.contas!.filter((y: Conta) => y.id !== id);
  c.pagas = [...(c.pagas ?? []), id];
  anotar(c, getCurrentRound(), 'despesa', x.valor);
  await salvarLoja(companyId, c);
}

export async function transferir(userId: string, companyId: string, valor: number) {
  const u = await lerUsuario(userId);
  const c = await lerLoja(companyId);
  if (!valor || (valor > 0 ? valor > u.personalCash! : -valor > c.companyCash!)) throw new Error('Saldo insuficiente.');
  const batch = await operar(userId, companyId, (loja) => {
    loja.companyCash = centavos((loja.companyCash ?? 0) + valor);
    return 0;
  });
  batch.somarCaixaPessoal(userId, -valor);
  await batch.confirmar();
}

/** Com a conta pessoal negativa, sacar o caixa da loja não gasta turno. */
export async function sacarCaixa(userId: string, companyId: string) {
  const c = await lerLoja(companyId);
  if (!(c.companyCash! > 0)) return;
  const batch = novaTransacao();
  batch.somarCaixaPessoal(userId, c.companyCash!);
  batch.salvarLoja(companyId, { ...c, companyCash: 0 });
  await batch.confirmar();
}
