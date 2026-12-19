import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Card, Badge } from '../components/Card';
import { brl, dataBR, ehQuitado, saldo, recebidoEmp, pastaEmp } from '../utils';
import { Search } from 'lucide-react';

export default function Quitados() {
  const { scopedData } = useStore();
  const [busca, setBusca] = useState('');
  const { clientes, emprestimos, pagamentos } = useMemo(() => scopedData(), [scopedData]);
  const nomeCli = id => clientes.find(c => String(c.id) === String(id))?.nome || 'Removido';

  const lista = useMemo(() => {
    const q = busca.toLowerCase();
    return emprestimos
      .filter(e => ehQuitado(pagamentos, e))
      .filter(e => {
        if (!q) return true;
        const c = clientes.find(x => String(x.id) === String(e.clienteId));
        return c && (c.nome || '').toLowerCase().includes(q);
      })
      .sort((a, b) => (b.dataQuitacao || b.dataCriacao || '').localeCompare(a.dataQuitacao || a.dataCriacao || ''));
  }, [emprestimos, pagamentos, clientes, busca]);

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar..." className="pl-9 w-full" />
      </div>
      <p className="text-xs text-slate-500">{lista.length} emprestimo(s) quitado(s)</p>
      <div className="space-y-2">
        {lista.map(e => (
          <div key={e.id} className="bg-[#0d1b2e]/80 border border-[#1e293b] rounded-xl p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <span className="text-sm font-semibold text-white">{nomeCli(e.clienteId)}</span>
                <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1 text-[11px] text-slate-400">
                  <span>Principal: {brl(e.principal)}</span>
                  <span>Recebido: {brl(recebidoEmp(pagamentos, e))}</span>
                  {e.dataQuitacao && <span>Quitado: {dataBR(e.dataQuitacao)}</span>}
                </div>
              </div>
              <Badge type="paid">Quitado</Badge>
            </div>
          </div>
        ))}
        {lista.length === 0 && <p className="text-sm text-slate-500 text-center py-8">Nenhum emprestimo quitado.</p>}
      </div>
    </div>
  );
}
