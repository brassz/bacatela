import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Card, Btn, StatCard } from '../components/Card';
import { brl, uid, hoje, dataBR } from '../utils';
import { Plus, Trash2, Search, Pencil } from 'lucide-react';

export default function Despesas() {
  const { db, setDb } = useStore();
  const [busca, setBusca] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});

  const despesas = db.despesas || [];

  const lista = useMemo(() => {
    const q = busca.toLowerCase();
    return despesas
      .filter(d => !q || (d.descricao || '').toLowerCase().includes(q) || (d.categoria || '').toLowerCase().includes(q))
      .sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  }, [despesas, busca]);

  const total = lista.reduce((a, d) => a + Number(d.valor || 0), 0);

  function openNew() {
    setForm({ descricao: '', valor: '', data: hoje(), categoria: '', obs: '' });
    setEditing('new');
  }

  function openEdit(d) {
    setForm({ ...d });
    setEditing(d.id);
  }

  function salvar() {
    if (!form.descricao?.trim()) return alert('Descricao obrigatoria.');
    if (!Number(form.valor)) return alert('Valor invalido.');
    setDb(prev => {
      const next = { ...prev };
      if (editing === 'new') {
        next.despesas = [...(prev.despesas || []), { ...form, id: uid() }];
      } else {
        next.despesas = (prev.despesas || []).map(d => d.id === editing ? { ...d, ...form } : d);
      }
      return next;
    });
    setEditing(null);
  }

  function excluir(id) {
    if (!confirm('Excluir esta despesa?')) return;
    setDb(prev => ({ ...prev, despesas: (prev.despesas || []).filter(d => d.id !== id) }));
  }

  if (editing !== null) {
    return (
      <Card>
        <h2 className="text-lg font-bold text-white mb-4">{editing === 'new' ? 'Nova despesa' : 'Editar despesa'}</h2>
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Descricao *</label>
            <input value={form.descricao || ''} onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))} autoFocus />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Valor (R$)</label>
              <input type="number" step="0.01" value={form.valor || ''} onChange={e => setForm(f => ({ ...f, valor: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Data</label>
              <input type="date" value={form.data || ''} onChange={e => setForm(f => ({ ...f, data: e.target.value }))} />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Categoria</label>
            <input value={form.categoria || ''} onChange={e => setForm(f => ({ ...f, categoria: e.target.value }))} />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Observacao</label>
            <input value={form.obs || ''} onChange={e => setForm(f => ({ ...f, obs: e.target.value }))} />
          </div>
          <div className="flex gap-2 pt-2">
            <Btn onClick={salvar}>Salvar</Btn>
            <Btn variant="ghost" onClick={() => setEditing(null)}>Cancelar</Btn>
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
        <Btn onClick={openNew} className="flex items-center gap-1.5 justify-center">
          <Plus size={16} /> Nova despesa
        </Btn>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <StatCard label="Total" value={brl(total)} />
        <StatCard label="Registros" value={lista.length} />
      </div>
      <div className="space-y-2">
        {lista.map(d => (
          <div key={d.id} className="flex items-center justify-between gap-2 bg-[#0d1b2e]/80 border border-[#1e293b] rounded-xl p-3">
            <div className="min-w-0 flex-1 text-xs">
              <span className="text-white font-medium">{d.descricao}</span>
              {d.categoria && <span className="text-slate-500 ml-2">({d.categoria})</span>}
              <span className="text-slate-500 ml-2">{dataBR(d.data)}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-sm font-semibold text-red-400">{brl(d.valor)}</span>
              <button onClick={() => openEdit(d)} className="p-1 text-slate-500 hover:text-sky-400 transition"><Pencil size={12} /></button>
              <button onClick={() => excluir(d.id)} className="p-1 text-slate-500 hover:text-red-400 transition"><Trash2 size={12} /></button>
            </div>
          </div>
        ))}
        {lista.length === 0 && <p className="text-sm text-slate-500 text-center py-8">Nenhuma despesa.</p>}
      </div>
    </div>
  );
}
