// Caixa de entrada: relatórios por rodada, avisos, marcos do Pai e novidades da versão.
import { db, collection, doc, getDoc, getDocs, query, where, writeBatch } from '@/lib/localdb';
import { atrasadas, noEstoque, naLoja, normalizar } from '@/lib/dominio/regras';
import type { Conta } from '@/lib/dominio/tipos';
import { getCurrentRound } from '@/lib/gameLoop';

export const VERSAO = '1.10.2';
const NOVIDADES = 'Estoque por qualidade: unidades antigas e novas não se misturam mais. Um produto pode mostrar ★ 3/4, a qualidade menor vende primeiro e, quando acaba, os clientes passam a avaliar a melhor. Também chegaram a devolução ao fornecedor (ele paga 60% do custo) e a Rede de Negócios, no topo da tela Negócios.';
const GUARDAR = 7; // rodadas de relatórios e avisos lidos
const brl = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
const lista = async (col: string, campo: string, valor: string) =>
  (await getDocs(query(collection(db, col), where(campo, '==', valor)))).docs;

export async function atualizarCorreio(userId: string) {
  const u: any = (await getDoc(doc(db, 'users', userId))).data();
  if (!u) return;
  const rodada = getCurrentRound();
  const batch = writeBatch(db);
  let mudou = false;
  const marcos: Record<string, boolean> = { ...u.marcos };
  const enviar = (id: string, sender: string, subject: string, content: string, extra: object) => {
    mudou = true;
    batch.set(doc(db, 'emails', id), { ownerId: userId, sender, subject, content, isRead: false, hasAttachment: false, timestamp: Date.now(), ...extra });
  };
  const marco = (id: string, assunto: string, texto: string) => {
    if (marcos[id]) return;
    marcos[id] = true;
    enviar(`marco_${id}`, 'Pai', assunto, `Filho,\n\n${texto}\n\nCom carinho,\nPai`, { tipo: 'marco' });
  };

  const lojas = await lista('companies', 'ownerId', userId);
  if (lojas.length >= 2) marco('segunda_loja', 'Duas lojas!', 'Agora você tem duas lojas. Cuide bem das duas: crescer é bom, manter é melhor.');

  for (const d of lojas) {
    const c: any = d.data();
    const nome = c.name || 'Sua loja';
    if ((c.horas ?? []).some((h: any) => h.vendas > 0)) marco('primeira_venda', 'Sua primeira venda', 'Soube que você fez sua primeira venda. Todo grande negócio começou assim.');

    // Um relatório por rodada encerrada (no máximo as 3 últimas, se o app ficou fechado).
    const feito: number = c.relatorioAte ?? rodada - 2;
    for (let r = Math.max(1, feito + 1, rodada - 3); r < rodada; r++) {
      const f = c.fluxo?.[r];
      if (!f) continue;
      const saldo = f.receita - f.despesa;
      const antes = c.fluxo?.[r - 1];
      const dif = antes ? saldo - (antes.receita - antes.despesa) : undefined;
      enviar(`rel_${d.id}_${r}`, nome, `Relatório da Rodada ${r}`,
        `Receita: ${brl(f.receita)}\nDespesas: ${brl(f.despesa)}\n${saldo < 0 ? 'Prejuízo' : 'Lucro'}: ${brl(Math.abs(saldo))}` +
        (dif === undefined ? '' : `\n\nEm relação à rodada ${r - 1}: ${dif < 0 ? '-' : '+'}${brl(Math.abs(dif))}`),
        { tipo: 'relatorio', rodada: r });
      if (saldo > 0) marco('primeiro_lucro', 'Primeiro lucro', 'Sua loja fechou uma rodada no lucro. Estou orgulhoso de você.');
    }

    const itens = (await lista('inventory', 'companyId', d.id)).map((x) => normalizar(x.data(), x.id));
    const equipe = await lista('employees', 'companyId', d.id);
    const atraso = atrasadas(c, rodada);
    const hoje: Conta[] = (c.contas ?? []).filter((x: Conta) => x.vence === rodada);
    const total = (l: Conta[]) => l.reduce((a, x) => a + x.valor, 0);
    const unidades = noEstoque(itens) + itens.reduce((a, i) => a + naLoja(i), 0);
    const contas = { rotulo: 'Ver contas', href: `/empresa?loja=${d.id}&tela=contas` };
    const problemas = [
      { id: 'atraso', ativo: atraso.length > 0, assunto: equipe.length ? 'Equipe parada' : 'Conta atrasada', acao: contas,
        texto: `Há ${brl(total(atraso))} em contas atrasadas.${equipe.length ? ' A equipe só volta a trabalhar depois do pagamento.' : ''}` },
      { id: 'vence', ativo: !atraso.length && hoje.length > 0, assunto: total(hoje) > (c.companyCash ?? 0) ? 'Caixa insuficiente para as contas' : 'Contas vencem nesta rodada', acao: contas,
        texto: `Vencem nesta rodada ${brl(total(hoje))}. Caixa da loja: ${brl(c.companyCash ?? 0)}.` },
      { id: 'estoque', ativo: itens.length > 0 && unidades < 15, assunto: 'Estoque acabando', acao: { rotulo: 'Ver estoque', href: `/empresa?loja=${d.id}&tela=estoque` },
        texto: `Restam ${unidades} unidades somando estoque e áreas de venda.` },
    ];
    // Cada problema avisa uma vez; só volta a avisar depois de resolvido.
    const antigos = c.alertas ?? {};
    const alertas: Record<string, boolean> = {};
    for (const p of problemas) {
      if (!p.ativo) continue;
      alertas[p.id] = true;
      if (!antigos[p.id]) enviar(`aviso_${d.id}_${p.id}_${rodada}`, nome, p.assunto, p.texto, { tipo: 'alerta', rodada, acao: p.acao });
    }
    if (c.relatorioAte !== rodada - 1 || JSON.stringify(antigos) !== JSON.stringify(alertas)) {
      mudou = true;
      batch.update(d.ref, { relatorioAte: rodada - 1, alertas });
    }
  }

  if (u.versaoVista !== VERSAO) enviar(`versao_${VERSAO}`, 'Counter', `Novidades da versão ${VERSAO}`, NOVIDADES, { tipo: 'novidade' });
  if (u.versaoVista !== VERSAO || JSON.stringify(u.marcos ?? {}) !== JSON.stringify(marcos)) {
    mudou = true;
    batch.update(doc(db, 'users', userId), { versaoVista: VERSAO, marcos });
  }

  for (const d of await lista('emails', 'ownerId', userId)) {
    const e: any = d.data();
    const velho = e.rodada < rodada - GUARDAR && (e.tipo === 'relatorio' || (e.tipo === 'alerta' && e.isRead));
    if (velho) { mudou = true; batch.delete(d.ref); }
  }
  if (mudou) await batch.commit();
}
