import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Card } from '../components/Card';
import { brl, dataBR, ehMeta, ehMulta } from '../utils';
import { Search } from 'lucide-react';

export default function Historico() {
  const { scopedData } = useStore();
  const [busca, setBusca] = useState('');
  const { clientes, emprestimos, pagamentos } = useMemo(() => scopedData(), [scopedData]);
  const nomeCli = id => clientes.find(c => String(c.id) === String(id))?.nome || 'Removido';

  const lista = useMemo(() => {
    const q = busca.toLowerCase();
    return pagamentos
      .filter(p => !ehMeta(p))
      .filter(p => {
        if (!q) return true;
        const emp = emprestimos.find(e => String(e.id) === String(p.empId));
        const c = emp && clientes.find(x => String(x.id) === String(emp.clienteId));
        return c && (c.nome || '').toLowerCase().includes(q);
      })
      .sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  }, [pagamentos, emprestimos, clientes, busca]);

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar..." className="pl-9 w-full" />
      </div>
      <p className="text-xs text-slate-500">{lista.length} registro(s)</p>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-slate-500 border-b border-[#1e293b]">
                <th className="text-left py-2 pr-3">Data</th>
                <th className="text-left py-2 pr-3">Cliente</th>
                <th className="text-right py-2 pr-3">Valor</th>
                <th className="text-left py-2 pr-3">Forma</th>
                <th className="text-left py-2">Obs</th>
              </tr>
            </thead>
            <tbody>
              {lista.slice(0, 200).map(p => {
                const emp = emprestimos.find(e => String(e.id) === String(p.empId));
                return (
                  <tr key={p.id} className="border-b border-[#1e293b]/50">
                    <td className="py-2 pr-3 text-slate-300 whitespace-nowrap">{dataBR(p.data)}</td>
                    <td className="py-2 pr-3 text-white whitespace-nowrap">{emp ? nomeCli(emp.clienteId) : '?'}</td>
                    <td className={`py-2 pr-3 text-right font-medium whitespace-nowrap ${ehMulta(p) ? 'text-red-400' : 'text-green-400'}`}>{brl(p.valor)}</td>
                    <td className="py-2 pr-3 text-slate-400">{p.forma || '-'}</td>
                    <td className="py-2 text-slate-500 max-w-[200px] truncate">{p.obs || '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {lista.length === 0 && <p className="text-sm text-slate-500 text-center py-8">Nenhum registro.</p>}
        {lista.length > 200 && <p className="text-xs text-slate-500 text-center pt-3">Mostrando 200 de {lista.length}</p>}
      </Card>
    </div>
  );
}
