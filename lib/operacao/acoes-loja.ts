// Loja: regras de prazo, ampliação, nome e encerramento.
import { lerUsuario, lerLoja, listarItens, listarFuncionarios, salvarLoja, novaTransacao } from '@/lib/infra/repositorio';
import { getCurrentRound } from '@/lib/gameLoop';
import type { Conta, Item, Prazo, Empresa, Funcionario } from '@/lib/dominio/tipos';
import { CAMPANHAS } from '@/lib/dominio/constantes';
import { centavos, somaCusto, lotesDe, normalizar, custoAmpliar, ativos, patrimonioDe, regrasPrazo, custoRenomear } from '@/lib/dominio/regras';
import { gerarContas } from '@/lib/operacao/contas';
import { sairDaRede } from '@/lib/operacao/acoes-rede';
import { operar } from '@/lib/operacao/operar';

export async function configurarPrazo(companyId: string, aPrazo: boolean) {
  const c = await lerLoja(companyId);
  await salvarLoja(companyId, { ...c, aPrazo });
}
export async function configurarRegras(companyId: string, regras: Partial<Prazo>) {
  const c = await lerLoja(companyId);
  await salvarLoja(companyId, { ...c, prazo: { ...regrasPrazo(c), ...regras } });
}

export async function ampliar(userId: string, companyId: string, campo: 'nivelEstoque' | 'nivelMostruario' | 'nivelEquipe') {
  const batch = await operar(userId, companyId, (c) => {
    const nivel = c[campo] ?? 1;
    if (nivel >= 3) throw new Error('Nível máximo.');
    c[campo] = nivel + 1;
    return custoAmpliar(c, nivel);
  });
  await batch.confirmar();
}

export async function renomear(userId: string, companyId: string, nome: string) {
  const u = await lerUsuario(userId);
  const c = await lerLoja(companyId);
  const novo = nome.trim().slice(0, 30);
  if (!novo || novo === c.name) throw new Error('Digite um nome diferente.');
  const custo = custoRenomear(c);
  if (custo > (u.personalCash ?? 0)) throw new Error('Saldo pessoal insuficiente.');
  const batch = novaTransacao();
  batch.salvarLoja(companyId, { ...c, name: novo, renomeacoes: (c.renomeacoes ?? 0) + 1 });
  batch.somarCaixaPessoal(userId, -custo);
  await batch.confirmar();
}

/** Declaração de encerramento: o que volta para a conta pessoal e o que é cobrado. */
export function declaracao(loja: Empresa, itens: Item[], equipe: Funcionario[], rodada: number) {
  const c = structuredClone(loja);
  gerarContas(c, equipe, rodada);
  const soma = (l: { valor: number }[]) => centavos(l.reduce((a, x) => a + x.valor, 0));
  const investido = patrimonioDe(c);
  const imovel = centavos(investido * 0.7);
  const estoque = centavos(itens.reduce((a, i) => a + somaCusto(lotesDe(i)), 0) * 0.5);
  const caixa = centavos(c.companyCash ?? 0);
  const receber = soma(c.receber ?? []);
  const contas = soma((c.contas ?? []).filter((x: Conta) => x.vence <= rodada));
  const multas = centavos(ativos(c, rodada).reduce((a, k) => a + CAMPANHAS.find((s) => s.id === k.id)!.multa, 0));
  return { investido, taxas: centavos(investido - imovel), imovel, estoque, caixa, receber, contas, multas, total: centavos(imovel + estoque + caixa + receber - contas - multas) };
}

/** Fecha a loja: quita as dívidas e credita (ou debita) o saldo na conta pessoal. */
export async function fecharLoja(userId: string, companyId: string) {
  if (!(await lerLoja(companyId))) return;
  await sairDaRede(companyId);
  const c = await lerLoja(companyId);
  if (!c) return;
  const inventario = await listarItens(companyId);
  const equipe = await listarFuncionarios(companyId);
  const d = declaracao(c, inventario.map((x) => normalizar(x.dados, x.id)), equipe.map((x) => x.dados), getCurrentRound());
  const batch = novaTransacao();
  batch.apagarLoja(companyId);
  for (const x of inventario) batch.apagarItem(x.id);
  for (const x of equipe) batch.apagarFuncionario(x.id);
  batch.somarCaixaPessoal(userId, d.total);
  await batch.confirmar();
}

export async function fecharResumo(companyId: string) {
  const c = await lerLoja(companyId);
  delete c.resumo;
  await salvarLoja(companyId, c);
}
