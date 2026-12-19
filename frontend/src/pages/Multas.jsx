import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Card, Btn } from '../components/Card';
import { brl, uid, hoje, dataBR, ehMulta } from '../utils';
import { Plus, Trash2, Search } from 'lucide-react';

export default function Multas() {
  const { db, setDb, scopedData } = useStore();
  const [busca, setBusca] = useState('');
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({});
  const { clientes, emprestimos, pagamentos } = useMemo(() => scopedData(), [scopedData]);
  const nomeCli = id => clientes.find(c => String(c.id) === String(id))?.nome || 'Removido';

  const multas = useMemo(() => {
    const q = busca.toLowerCase();
    return pagamentos
      .filter(p => ehMulta(p))
      .filter(p => {
        if (!q) return true;
        const emp = emprestimos.find(e => String(e.id) === String(p.empId));
        const c = emp && clientes.find(x => String(x.id) === String(emp.clienteId));
        return c && (c.nome || '').toLowerCase().includes(q);
      })
      .sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  }, [pagamentos, emprestimos, clientes, busca]);

  function salvarMulta() {
    const valor = Number(form.valor);
    if (!form.empId || !valor) return alert('Preencha todos os campos.');
    const pag = { id: uid(), empId: form.empId, parcId: null, valor, data: form.data || hoje(), forma: 'Multa', obs: form.obs || '', tipo: 'multa' };
    setDb(prev => ({ ...prev, pagamentos: [...prev.pagamentos, pag] }));
    setAdding(false);
  }

  function excluir(pid) {
    if (!confirm('Excluir esta multa?')) return;
    setDb(prev => ({ ...prev, pagamentos: prev.pagamentos.filter(p => p.id !== pid) }));
  }

  if (adding) {
    return (
      <Card>
        <h2 className="text-lg font-bold text-white mb-4">Nova multa</h2>
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Emprestimo</label>
            <select value={form.empId || ''} onChange={e => setForm(f => ({ ...f, empId: e.target.value }))}>
              <option value="">Selecione...</option>
              {emprestimos.map(e => <option key={e.id} value={e.id}>{nomeCli(e.clienteId)} - {brl(e.principal)}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Valor (R$)</label>
              <input type="number" step="0.01" value={form.valor || ''} onChange={e => setForm(f => ({ ...f, valor: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Data</label>
              <input type="date" value={form.data || hoje()} onChange={e => setForm(f => ({ ...f, data: e.target.value }))} />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Observacao</label>
            <input value={form.obs || ''} onChange={e => setForm(f => ({ ...f, obs: e.target.value }))} />
          </div>
          <div className="flex gap-2 pt-2">
            <Btn onClick={salvarMulta}>Salvar</Btn>
            <Btn variant="ghost" onClick={() => setAdding(false)}>Cancelar</Btn>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar..." className="pl-9 w-full" />
        </div>
        <Btn onClick={() => { setForm({ data: hoje() }); setAdding(true); }} className="flex items-center gap-1.5 justify-center">
          <Plus size={16} /> Nova multa
        </Btn>
      </div>
      <p className="text-xs text-slate-500">{multas.length} multa(s) · Total: {brl(multas.reduce((a, p) => a + Number(p.valor), 0))}</p>
      <div className="space-y-2">
        {multas.map(p => {
          const emp = emprestimos.find(e => String(e.id) === String(p.empId));
          return (
            <div key={p.id} className="flex items-center justify-between gap-2 bg-[#0d1b2e]/80 border border-[#1e293b] rounded-xl p-3">
              <div className="min-w-0 flex-1 text-xs">
                <span className="text-white font-medium">{emp ? nomeCli(emp.clienteId) : '?'}</span>
                <span className="text-slate-500 ml-2">{dataBR(p.data)}</span>
                {p.obs && <span className="text-slate-600 ml-2">{p.obs}</span>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-sm font-semibold text-red-400">{brl(p.valor)}</span>
                <button onClick={() => excluir(p.id)} className="p-1 text-slate-500 hover:text-red-400 transition"><Trash2 size={12} /></button>
              </div>
            </div>
          );
        })}
        {multas.length === 0 && <p className="text-sm text-slate-500 text-center py-8">Nenhuma multa.</p>}
      </div>
    </div>
  );
}
