// Campanhas e serviços contratados.
import type { Conta, Contrato } from '@/lib/dominio/tipos';
import { CAMPANHAS } from '@/lib/dominio/constantes';
import { ajustes, ativos } from '@/lib/dominio/regras';
import { operar, exigir } from '@/lib/operacao/operar';

/** Assistente de Marketing: contrata o que falta e renova o que acaba nesta rodada, por 1 turno. */
export async function cuidarPublicidade(userId: string, companyId: string) {
  const batch = await operar(userId, companyId, (c, rodada, equipe) => {
    exigir(equipe, 'marketing');
    const { campanhas, prazo } = ajustes(c).marketing;
    c.contratos = ativos(c, rodada);
    let custo = 0;
    for (const id of campanhas) {
      const s = CAMPANHAS.find((x) => x.id === id)!;
      let k: Contrato | undefined = c.contratos.find((x: Contrato) => x.id === id);
      const renova = k && k.inicio + k.prazo - 1 === rodada;
      if (k && !renova) continue;
      const base = k ? k.inicio + k.prazo : rodada;
      if (k) k.prazo += prazo;
      else c.contratos.push({ id, inicio: rodada, prazo });
      for (let n = 1; n <= prazo; n++) c.contas!.push({ id: `${id}${renova ? 'r' : ''}${n}_${base + n}`, desc: `${s.nome} (parcela ${n} de ${prazo})`, valor: s.parcela, vence: base + n });
      custo += s.sinal;
    }
    if (!custo) throw new Error('Nada a contratar. Escolha as campanhas em Funções.');
    return custo;
  });
  await batch.confirmar();
}

export async function contratarServico(userId: string, companyId: string, id: string, prazo: number) {
  const s = CAMPANHAS.find((x) => x.id === id)!;
  const batch = await operar(userId, companyId, (c, rodada) => {
    if (ativos(c, rodada).some((k) => k.id === id)) throw new Error('Esse contrato já está ativo.');
    c.contratos = [...ativos(c, rodada), { id, inicio: rodada, prazo }];
    for (let n = 1; n <= prazo; n++) c.contas!.push({ id: `${id}${n}_${rodada + n}`, desc: `${s.nome} (parcela ${n} de ${prazo})`, valor: s.parcela, vence: rodada + n });
    return s.sinal;
  });
  await batch.confirmar();
}

export async function cancelarServico(userId: string, companyId: string, id: string) {
  const s = CAMPANHAS.find((x) => x.id === id)!;
  const batch = await operar(userId, companyId, (c, rodada) => {
    c.contratos = (c.contratos ?? []).filter((k: Contrato) => k.id !== id);
    c.contas = c.contas!.filter((x: Conta) => !(x.id.startsWith(id) && x.vence > rodada));
    return s.multa;
  });
  await batch.confirmar();
}
