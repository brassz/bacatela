import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Card, StatCard } from '../components/Card';
import { brl, dataBR, hoje, addDias, ehPagamentoJuros, ehMulta, ehMeta, pastaEmp, ehQuitado } from '../utils';

export default function Faturamento() {
  const { scopedData } = useStore();
  const [periodo, setPeriodo] = useState('30');
  const { clientes, emprestimos, pagamentos } = useMemo(() => scopedData(), [scopedData]);

  const stats = useMemo(() => {
    const dias = Number(periodo);
    const ini = addDias(hoje(), -(dias - 1));
    const pags = pagamentos.filter(p => !ehMeta(p) && p.data >= ini && p.data <= hoje());
    const juros = pags.filter(ehPagamentoJuros).reduce((a, p) => a + Number(p.valor), 0);
    const multas = pags.filter(ehMulta).reduce((a, p) => a + Number(p.valor), 0);
    const total = pags.reduce((a, p) => a + Number(p.valor), 0);

    const porDia = {};
    pags.forEach(p => { porDia[p.data] = (porDia[p.data] || 0) + Number(p.valor); });
    const diasList = Object.entries(porDia).sort((a, b) => b[0].localeCompare(a[0]));

    return { juros, multas, total, diasList, totalPags: pags.length };
  }, [pagamentos, periodo]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <h2 className="text-lg font-bold text-white">Faturamento</h2>
        <select value={periodo} onChange={e => setPeriodo(e.target.value)} className="!w-auto text-xs">
          <option value="7">7 dias</option>
          <option value="15">15 dias</option>
          <option value="30">30 dias</option>
          <option value="60">60 dias</option>
          <option value="90">90 dias</option>
        </select>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        <StatCard label="Total recebido" value={brl(stats.total)} />
        <StatCard label="Juros" value={brl(stats.juros)} />
        <StatCard label="Multas" value={brl(stats.multas)} />
        <StatCard label="Pagamentos" value={stats.totalPags} />
      </div>

      <Card>
        <h3 className="text-sm font-semibold text-white mb-3">Por dia</h3>
        <div className="space-y-1.5">
          {stats.diasList.map(([data, valor]) => (
            <div key={data} className="flex items-center justify-between bg-[#0b1828] border border-[#1e293b] rounded-lg p-2.5">
              <span className="text-xs text-slate-300">{dataBR(data)}</span>
              <span className="text-sm font-semibold text-green-400">{brl(valor)}</span>
            </div>
          ))}
          {stats.diasList.length === 0 && <p className="text-xs text-slate-500 text-center py-4">Nenhum recebimento no periodo.</p>}
        </div>
      </Card>
    </div>
  );
}
