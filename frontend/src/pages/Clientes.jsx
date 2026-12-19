import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Card, Btn, Badge } from '../components/Card';
import { brl, uid, saldo, atrasado, pastaEmp, ehQuitado, dataBR } from '../utils';
import { Plus, Search, Pencil, Trash2, User, Phone, MapPin } from 'lucide-react';

export default function Clientes() {
  const { db, setDb, scopedData } = useStore();
  const [busca, setBusca] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});

  const { clientes, emprestimos, pagamentos } = useMemo(() => scopedData(), [scopedData]);

  const lista = useMemo(() => {
    const q = busca.toLowerCase();
    return clientes
      .filter(c => !q || (c.nome || '').toLowerCase().includes(q) || (c.telefone || '').includes(q) || (c.cpf || '').includes(q))
      .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
  }, [clientes, busca]);

  const empsByCliente = useMemo(() => {
    const m = {};
    emprestimos.forEach(e => {
      const cid = String(e.clienteId);
      if (!m[cid]) m[cid] = [];
      m[cid].push(e);
    });
    return m;
  }, [emprestimos]);

  function openNew() {
    setForm({ nome: '', telefone: '', cpf: '', endereco: '', obs: '', cidadeId: '' });
    setEditing('new');
  }

  function openEdit(c) {
    setForm({ ...c });
    setEditing(c.id);
  }

  function salvar() {
    if (!form.nome?.trim()) return alert('Nome obrigatorio.');
    setDb(prev => {
      const next = { ...prev };
      if (editing === 'new') {
        const novo = { ...form, id: uid(), nome: form.nome.trim().toUpperCase() };
        next.clientes = [...prev.clientes, novo];
      } else {
        next.clientes = prev.clientes.map(c => c.id === editing ? { ...c, ...form, nome: form.nome.trim().toUpperCase() } : c);
      }
      return next;
    });
    setEditing(null);
  }

  function excluir(id) {
    if (!confirm('Excluir este cliente?')) return;
    const temEmp = emprestimos.some(e => String(e.clienteId) === String(id));
    if (temEmp) return alert('Nao e possivel excluir. Este cliente tem emprestimos.');
    setDb(prev => ({ ...prev, clientes: prev.clientes.filter(c => c.id !== id) }));
  }

  if (editing !== null) {
    return (
      <Card>
        <h2 className="text-lg font-bold text-white mb-4">{editing === 'new' ? 'Novo cliente' : 'Editar cliente'}</h2>
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Nome *</label>
            <input value={form.nome || ''} onChange={e => setForm(f => ({ ...f, nome: e.target.value }))} autoFocus />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Telefone</label>
              <input value={form.telefone || ''} onChange={e => setForm(f => ({ ...f, telefone: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">CPF</label>
              <input value={form.cpf || ''} onChange={e => setForm(f => ({ ...f, cpf: e.target.value }))} />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Endereco</label>
            <input value={form.endereco || ''} onChange={e => setForm(f => ({ ...f, endereco: e.target.value }))} />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Cidade</label>
            <select value={form.cidadeId || ''} onChange={e => setForm(f => ({ ...f, cidadeId: e.target.value }))}>
              <option value="">Nenhuma</option>
              {(db.cidades || []).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Observacoes</label>
            <textarea rows={2} value={form.obs || ''} onChange={e => setForm(f => ({ ...f, obs: e.target.value }))} />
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
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por nome, telefone ou CPF..."
            className="pl-9 w-full" />
        </div>
        <Btn onClick={openNew} className="flex items-center gap-1.5 justify-center">
          <Plus size={16} /> Novo cliente
        </Btn>
      </div>

      <p className="text-xs text-slate-500">{lista.length} cliente(s)</p>

      <div className="space-y-2">
        {lista.map(c => {
          const emps = empsByCliente[String(c.id)] || [];
          const ativos = emps.filter(e => !ehQuitado(pagamentos, e) && saldo(pagamentos, e) > .01);
          const hasLate = ativos.some(e => atrasado(pagamentos, e));
          const totalSaldo = ativos.reduce((a, e) => a + saldo(pagamentos, e), 0);

          return (
            <div key={c.id} className={`bg-[#0d1b2e]/80 border rounded-xl p-3 sm:p-4 ${hasLate ? 'border-red-500/40' : 'border-[#1e293b]'}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-white">{c.nome}</span>
                    {ativos.length > 0 && (
                      <Badge type={hasLate ? 'late' : 'ativo'}>
                        {ativos.length} emp · {brl(totalSaldo)}
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1 text-[11px] text-slate-400">
                    {c.telefone && <span className="flex items-center gap-1"><Phone size={11} />{c.telefone}</span>}
                    {c.cpf && <span>{c.cpf}</span>}
                    {c.endereco && <span className="flex items-center gap-1"><MapPin size={11} />{c.endereco}</span>}
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  <button onClick={() => openEdit(c)} className="p-1.5 text-slate-400 hover:text-sky-400 transition rounded-lg hover:bg-white/5">
                    <Pencil size={14} />
                  </button>
                  <button onClick={() => excluir(c.id)} className="p-1.5 text-slate-400 hover:text-red-400 transition rounded-lg hover:bg-white/5">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {lista.length === 0 && (
        <p className="text-sm text-slate-500 text-center py-8">Nenhum cliente encontrado.</p>
      )}
    </div>
  );
}
