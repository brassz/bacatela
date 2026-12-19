import { useState, useEffect, useCallback } from 'react';
import { Card, Btn, Badge } from '../components/Card';
import { api } from '../api';
import { Pencil, UserPlus, Shield, ShieldOff } from 'lucide-react';

export default function Acessos() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api('/api/usuarios');
      setUsers(r.usuarios || r || []);
    } catch (e) {
      console.error('Erro ao carregar usuarios:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  function openNew() {
    setForm({ usuario: '', senha: '', nome: '', papel: 'funcionario', ativo: true });
    setEditing('new');
  }

  function openEdit(u) {
    setForm({ ...u, senha: '' });
    setEditing(u.id);
  }

  async function salvar() {
    if (!form.usuario?.trim()) return alert('Usuario obrigatorio.');
    try {
      if (editing === 'new') {
        if (!form.senha) return alert('Senha obrigatoria para novo usuario.');
        await api('/api/usuarios', { method: 'POST', body: JSON.stringify(form) });
      } else {
        const body = { ...form };
        if (!body.senha) delete body.senha;
        await api('/api/usuarios/' + editing, { method: 'PUT', body: JSON.stringify(body) });
      }
      setEditing(null);
      loadUsers();
    } catch (e) {
      alert('Erro: ' + e.message);
    }
  }

  async function toggleAtivo(u) {
    try {
      await api('/api/usuarios/' + u.id, { method: 'PUT', body: JSON.stringify({ ...u, ativo: !u.ativo }) });
      loadUsers();
    } catch (e) {
      alert('Erro: ' + e.message);
    }
  }

  if (editing !== null) {
    return (
      <Card>
        <h2 className="text-lg font-bold text-white mb-4">{editing === 'new' ? 'Novo usuario' : 'Editar usuario'}</h2>
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Usuario *</label>
            <input value={form.usuario || ''} onChange={e => setForm(f => ({ ...f, usuario: e.target.value }))} autoFocus />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Nome</label>
            <input value={form.nome || ''} onChange={e => setForm(f => ({ ...f, nome: e.target.value }))} />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">{editing === 'new' ? 'Senha *' : 'Nova senha (vazio = manter)'}</label>
            <input type="password" value={form.senha || ''} onChange={e => setForm(f => ({ ...f, senha: e.target.value }))} />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Papel</label>
            <select value={form.papel || 'funcionario'} onChange={e => setForm(f => ({ ...f, papel: e.target.value }))}>
              <option value="admin">Administrador</option>
              <option value="socio">Socio</option>
              <option value="funcionario">Funcionario</option>
            </select>
          </div>
          <div className="flex gap-2 pt-2">
            <Btn onClick={salvar}>Salvar</Btn>
            <Btn variant="ghost" onClick={() => setEditing(null)}>Cancelar</Btn>
          </div>
        </div>
      </Card>
    );
  }

  if (loading) return <p className="text-sm text-slate-400 text-center py-8">Carregando...</p>;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <h2 className="text-lg font-bold text-white">Acessos</h2>
        <Btn size="sm" onClick={openNew} className="flex items-center gap-1"><UserPlus size={14} /> Novo</Btn>
      </div>
      <div className="space-y-2">
        {users.map(u => (
          <div key={u.id} className="flex items-center justify-between bg-[#0d1b2e]/80 border border-[#1e293b] rounded-xl p-3">
            <div>
              <span className="text-sm text-white font-medium">{u.nome || u.usuario}</span>
              <span className="text-xs text-slate-500 ml-2">@{u.usuario}</span>
              <div className="flex gap-1.5 mt-1">
                <Badge type={u.papel === 'admin' ? 'ativo' : u.papel === 'socio' ? 'negociado' : 'open'}>{u.papel}</Badge>
                {!u.ativo && <Badge type="late">Inativo</Badge>}
              </div>
            </div>
            <div className="flex gap-1">
              <button onClick={() => openEdit(u)} className="p-1.5 text-slate-400 hover:text-sky-400 transition"><Pencil size={14} /></button>
              <button onClick={() => toggleAtivo(u)} className="p-1.5 text-slate-400 hover:text-amber-400 transition">
                {u.ativo ? <ShieldOff size={14} /> : <Shield size={14} />}
              </button>
            </div>
          </div>
        ))}
        {users.length === 0 && <p className="text-sm text-slate-500 text-center py-8">Nenhum usuario.</p>}
      </div>
    </div>
  );
}
