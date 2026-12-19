import { useState } from 'react';
import { useStore } from '../store';
import { Card, Btn } from '../components/Card';
import { uid } from '../utils';
import { Plus, Pencil, Trash2 } from 'lucide-react';

export default function Cidades() {
  const { db, setDb } = useStore();
  const [editing, setEditing] = useState(null);
  const [nome, setNome] = useState('');

  const cidades = (db.cidades || []).slice().sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));

  function salvar() {
    if (!nome.trim()) return alert('Nome obrigatorio.');
    setDb(prev => {
      const next = { ...prev };
      if (editing === 'new') {
        next.cidades = [...(prev.cidades || []), { id: uid(), nome: nome.trim() }];
      } else {
        next.cidades = (prev.cidades || []).map(c => c.id === editing ? { ...c, nome: nome.trim() } : c);
      }
      return next;
    });
    setEditing(null);
    setNome('');
  }

  function excluir(id) {
    const temCliente = db.clientes.some(c => c.cidadeId === id);
    if (temCliente) return alert('Nao e possivel excluir. Existem clientes nesta cidade.');
    if (!confirm('Excluir esta cidade?')) return;
    setDb(prev => ({ ...prev, cidades: (prev.cidades || []).filter(c => c.id !== id) }));
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <h2 className="text-lg font-bold text-white">Cidades</h2>
        <Btn size="sm" onClick={() => { setNome(''); setEditing('new'); }} className="flex items-center gap-1">
          <Plus size={14} /> Nova
        </Btn>
      </div>

      {editing !== null && (
        <Card>
          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <label className="block text-xs text-slate-400 mb-1">Nome da cidade</label>
              <input value={nome} onChange={e => setNome(e.target.value)} autoFocus onKeyDown={e => e.key === 'Enter' && salvar()} />
            </div>
            <Btn onClick={salvar}>Salvar</Btn>
            <Btn variant="ghost" onClick={() => setEditing(null)}>Cancelar</Btn>
          </div>
        </Card>
      )}

      <div className="space-y-2">
        {cidades.map(c => {
          const qtd = db.clientes.filter(x => x.cidadeId === c.id).length;
          return (
            <div key={c.id} className="flex items-center justify-between bg-[#0d1b2e]/80 border border-[#1e293b] rounded-xl p-3">
              <div>
                <span className="text-sm text-white font-medium">{c.nome}</span>
                <span className="text-xs text-slate-500 ml-2">({qtd} cliente{qtd !== 1 ? 's' : ''})</span>
              </div>
              <div className="flex gap-1">
                <button onClick={() => { setNome(c.nome); setEditing(c.id); }} className="p-1.5 text-slate-400 hover:text-sky-400 transition"><Pencil size={14} /></button>
                <button onClick={() => excluir(c.id)} className="p-1.5 text-slate-400 hover:text-red-400 transition"><Trash2 size={14} /></button>
              </div>
            </div>
          );
        })}
        {cidades.length === 0 && <p className="text-sm text-slate-500 text-center py-8">Nenhuma cidade cadastrada.</p>}
      </div>
    </div>
  );
}
