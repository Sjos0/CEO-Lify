'use client';

import { ATRIBUTOS, CAMPANHAS, FUNCOES } from '@/lib/dominio/constantes';
import { ajustar } from '@/lib/operacao/acoes-equipe';
import { ajustes, maxEquipe, nivelDe, salarioDe } from '@/lib/dominio/regras';
import { daLoja } from '@/lib/dominio/rede';
import type { Funcao } from '@/lib/dominio/tipos';
import FotoFuncionario from '@/components/loja/FotoFuncionario';
import { Botao, Cartao, Linha, brl } from '@/components/loja/ui';

const CORES: Record<Funcao, string> = { comprador: '#2980B9', repositor: '#E67E22', vendedor: '#D35400', financeiro: '#16A085', marketing: '#8E44AD', caixa: '#2C3E50', gerenteFinanceiro: '#1F6FB2', gerenteMarketing: '#B0306A' };
const campo = 'w-full rounded-xl border border-gray-200 bg-white p-3 text-lg';

interface Props {
  empresa: any; equipe: any[]; aba: 'pessoas' | 'funcoes'; setAba: (a: 'pessoas' | 'funcoes') => void;
  contratar: () => void; demitir: (id: string) => void; abrir: (tela: 'fcomprar' | 'frepor') => void;
}

export default function Equipe({ empresa, equipe, contratar, demitir, abrir, aba, setAba }: Props) {
  
  const cfg = ajustes(empresa, equipe);
  const tem = (f: Funcao) => equipe.some((e) => e.funcao === f);
  const alternar = (lista: string[], id: string) => (lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id]);
  const marketing = (m: object) => ajustar(empresa.id, 'marketing', { ...cfg.marketing, ...m });
  const telas: Partial<Record<Funcao, 'fcomprar' | 'frepor'>> = { comprador: 'fcomprar', repositor: 'frepor' };
  const marca = (id: string, rotulo: string, marcado: boolean, mudar: () => void, travado = false) => (
    <label key={id} className="flex gap-3 py-1"><input type="checkbox" checked={marcado} disabled={travado} onChange={mudar} className="h-5 w-5 accent-[#9C27B0]" />{rotulo}</label>
  );

  const ajuste = (f: Funcao) => {
    if (f === 'marketing') return (
      <div className="mt-3">
        {CAMPANHAS.filter((c) => c.tipo === 'Publicidade').map((c) => marca(c.id, `${c.nome} (sinal ${brl(c.sinal)})`, cfg.marketing.campanhas.includes(c.id), () => marketing({ campanhas: alternar(cfg.marketing.campanhas, c.id) })))}
        <label className="block">Prazo
          <select className={campo} value={cfg.marketing.prazo} onChange={(e) => marketing({ prazo: Number(e.target.value) })}>
            {[1, 2, 3].map((n) => <option key={n} value={n}>{n} rodada(s)</option>)}
          </select>
        </label>
      </div>
    );
    return null;
  };

  return (
    <>
      <div className="flex gap-3">
        <Botao leve={aba !== 'pessoas'} onClick={() => setAba('pessoas')}>Funcionários</Botao>
        <Botao leve={aba !== 'funcoes'} onClick={() => setAba('funcoes')}>Funções</Botao>
      </div>
      {aba === 'pessoas' ? (
        <>
          <button onClick={contratar} className="w-full rounded-xl border-2 border-dashed border-gray-300 py-6 text-lg text-gray-500">+ Contratar Funcionário</button>
          <p className="text-center text-gray-500">{equipe.length}/{maxEquipe(empresa)} vagas</p>
          {equipe.map((e) => {
            const n = nivelDe(e);
            const quem: string = e.nome ?? FUNCOES[e.funcao as Funcao].nome;
            return (
              <Cartao key={e.id}>
                <p className="flex justify-between text-xl font-bold">{quem}<span className="text-[#FFA500]">★ {n.estrelas.toFixed(1).replace('.', ',')}</span></p>
                <div className="my-3 flex gap-3">
                  <div className="flex w-28 flex-col items-center justify-center rounded-lg border border-gray-200 p-2 text-center text-sm">
                    {e.nome
                      ? <span className="mb-2"><FotoFuncionario nome={e.nome} /></span>
                      : <span className="mb-2 flex h-16 w-16 items-center justify-center rounded text-2xl text-white" style={{ background: CORES[e.funcao as Funcao] }}>{quem.slice(0, 2).toUpperCase()}</span>}
                    {FUNCOES[e.funcao as Funcao].nome}
                  </div>
                  <div className="flex-1 text-sm">{ATRIBUTOS.map((a, i) => <Linha key={a} rotulo={a} valor={n.atributos[i]} />)}</div>
                </div>
                <Linha rotulo="Salário por rodada:" valor={<span className="text-green-600">{brl(salarioDe(empresa, e))}</span>} />
                {salarioDe(empresa, e) < n.custo && <p className="text-sm text-gray-500">Jovem aprendiz até provar retorno (cheio: {brl(n.custo)}).</p>}
                {empresa.retorno?.[e.funcao]?.ultimo !== undefined && <Linha rotulo="Gerou na última rodada:" valor={brl(empresa.retorno[e.funcao].ultimo)} />}
                {(empresa.retorno?.[e.funcao]?.ruins ?? 0) >= 2 && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">⚠️ Rende menos que o salário. Você decide: manter, trocar ou demitir.</p>}
                <button className="mt-2 self-start text-sm text-red-700 underline" onClick={() => demitir(e.id)}>Demitir</button>
              </Cartao>
            );
          })}
        </>
      ) : (
        <>
          {daLoja((Object.keys(FUNCOES) as Funcao[]).map((funcao) => ({ funcao }))).map(({ funcao }) => funcao).map((f) => (
            <Cartao key={f} onClick={telas[f] && (() => abrir(telas[f]!))}>
              <p className="flex justify-between text-xl font-bold">{FUNCOES[f].nome}{telas[f] && <span>›</span>}</p>
              <p className="text-gray-500">{FUNCOES[f].faz}</p>
              <p className={tem(f) ? 'text-green-600' : 'text-gray-400'}>{tem(f) ? 'Contratado' : 'Vaga aberta'}</p>
              {ajuste(f)}
            </Cartao>
          ))}
          <Cartao><p className="text-xl font-bold">Gerentes de Rede</p><p className="text-gray-500">Ficam na tela Gerenciar Rede, em Negócios.</p></Cartao>
        </>
      )}
    </>
  );
}
