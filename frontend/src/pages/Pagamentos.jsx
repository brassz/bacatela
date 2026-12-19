import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Card, Btn, Badge } from '../components/Card';
import { brl, uid, hoje, dataBR, saldo, restanteParcela, ehQuitado, pastaEmp, ehMulta, ehMeta, primeiroPendente, atrasado, syncTotalContrato } from '../utils';
import { Plus, Search, Trash2, DollarSign } from 'lucide-react';

export default function Pagamentos() {
  const { db, setDb, scopedData } = useStore();
  const [busca, setBusca] = useState('');
  const [empSel, setEmpSel] = useState(null);
  const [form, setForm] = useState({});
  const [adding, setAdding] = useState(false);

  const { clientes, emprestimos, pagamentos } = useMemo(() => scopedData(), [scopedData]);

  const nomeCli = id => clientes.find(c => String(c.id) === String(id))?.nome || 'Removido';

  const empAtivos = useMemo(() => {
    return emprestimos
      .filter(e => saldo(pagamentos, e) > .01)
      .sort((a, b) => {
        const ca = atrasado(pagamentos, a) ? 0 : 1;
        const cb = atrasado(pagamentos, b) ? 0 : 1;
        if (ca !== cb) return ca - cb;
        const da = primeiroPendente(pagamentos, a)?.data || '9999';
        const db_ = primeiroPendente(pagamentos, b)?.data || '9999';
        return da.localeCompare(db_);
      });
  }, [emprestimos, pagamentos]);

  const listaFiltrada = useMemo(() => {
    const q = busca.toLowerCase();
    if (!q) return empAtivos;
    return empAtivos.filter(e => {
      const c = clientes.find(x => String(x.id) === String(e.clienteId));
      return c && (c.nome || '').toLowerCase().includes(q);
    });
  }, [empAtivos, clientes, busca]);

  function abrirPagar(e) {
    const pc = primeiroPendente(pagamentos, e);
    setEmpSel(e);
    setForm({
      valor: pc ? restanteParcela(pagamentos, e, pc) : '',
      parcId: pc?.id || '',
      data: hoje(),
      forma: 'Dinheiro',
      obs: ''
    });
    setAdding(true);
  }

  function registrarPag() {
    const valor = Number(form.valor);
    if (!valor || valor <= 0) return alert('Valor invalido.');
    const pag = {
      id: uid(), empId: empSel.id, parcId: form.parcId || null,
      valor, data: form.data || hoje(), forma: form.forma || 'Dinheiro', obs: form.obs || ''
    };
    setDb(prev => ({ ...prev, pagamentos: [...prev.pagamentos, pag] }));
    setAdding(false);
    setEmpSel(null);
  }

  function excluirPag(pid) {
    if (!confirm('Excluir este pagamento?')) return;
    setDb(prev => ({ ...prev, pagamentos: prev.pagamentos.filter(p => p.id !== pid) }));
  }

  const recentPags = useMemo(() => {
    return pagamentos
      .filter(p => !ehMeta(p))
      .sort((a, b) => (b.data || '').localeCompare(a.data || ''))
      .slice(0, 50);
  }, [pagamentos]);

  if (adding && empSel) {
    const parcs = (empSel.parcelas || []).filter(p => restanteParcela(pagamentos, empSel, p) > .01);
    return (
      <Card>
        <h2 className="text-lg font-bold text-white mb-1">Registrar pagamento</h2>
        <p className="text-xs text-slate-400 mb-4">{nomeCli(empSel.clienteId)} · Saldo: {brl(saldo(pagamentos, empSel))}</p>
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Parcela</label>
            <select value={form.parcId || ''} onChange={e => {
              const pid = e.target.value;
              setForm(f => ({ ...f, parcId: pid }));
              const pc = empSel.parcelas.find(p => p.id === pid);
              if (pc) setForm(f => ({ ...f, valor: restanteParcela(pagamentos, empSel, pc) }));
            }}>
              <option value="">Avulso</option>
              {parcs.map(p => (
                <option key={p.id} value={p.id}>#{p.n} - {dataBR(p.data)} - Rest: {brl(restanteParcela(pagamentos, empSel, p))}</option>
              ))}
            </select>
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
            <label className="block text-xs text-slate-400 mb-1">Forma</label>
            <select value={form.forma || 'Dinheiro'} onChange={e => setForm(f => ({ ...f, forma: e.target.value }))}>
              <option>Dinheiro</option>
              <option>Pix</option>
              <option>Transferencia</option>
              <option>Cartao</option>
              <option>Outro</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Observacao</label>
            <input value={form.obs || ''} onChange={e => setForm(f => ({ ...f, obs: e.target.value }))} />
          </div>
          <div className="flex gap-2 pt-2">
            <Btn onClick={registrarPag}>Registrar</Btn>
            <Btn variant="ghost" onClick={() => setAdding(false)}>Cancelar</Btn>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar cliente..." className="pl-9 w-full" />
      </div>

      <Card>
        <h3 className="text-sm font-semibold text-white mb-3">Emprestimos com saldo</h3>
        <div className="space-y-2">
          {listaFiltrada.map(e => {
            const isLate = atrasado(pagamentos, e);
            const pc = primeiroPendente(pagamentos, e);
            return (
              <div key={e.id} className={`flex items-center justify-between gap-2 bg-[#0b1828] border rounded-xl p-3 ${isLate ? 'border-red-500/40' : 'border-[#1e293b]'}`}>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-white truncate">{nomeCli(e.clienteId)}</p>
                  <p className="text-[11px] text-slate-400">
                    Saldo {brl(saldo(pagamentos, e))} {pc && <>· Venc. {dataBR(pc.data)} · {brl(restanteParcela(pagamentos, e, pc))}</>}
                  </p>
                </div>
                <Btn size="sm" onClick={() => abrirPagar(e)} className="shrink-0 flex items-center gap-1">
                  <DollarSign size={14} /> Pagar
                </Btn>
              </div>
            );
          })}
          {listaFiltrada.length === 0 && <p className="text-xs text-slate-500 text-center py-4">Nenhum emprestimo com saldo.</p>}
        </div>
      </Card>

      <Card>
        <h3 className="text-sm font-semibold text-white mb-3">Ultimos pagamentos</h3>
        <div className="space-y-1.5">
          {recentPags.map(p => {
            const emp = emprestimos.find(e => String(e.id) === String(p.empId));
            return (
              <div key={p.id} className="flex items-center justify-between gap-2 bg-[#0b1828] border border-[#1e293b] rounded-lg p-2.5">
                <div className="min-w-0 flex-1 text-xs">
                  <span className="text-white font-medium">{emp ? nomeCli(emp.clienteId) : '?'}</span>
                  <span className="text-slate-500 ml-2">{dataBR(p.data)}</span>
                  <span className="text-slate-500 ml-2">{p.forma}</span>
                  {p.obs && <span className="text-slate-600 ml-2">{p.obs}</span>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-semibold text-green-400">{brl(p.valor)}</span>
                  <button onClick={() => excluirPag(p.id)} className="p-1 text-slate-500 hover:text-red-400 transition">
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            );
          })}
          {recentPags.length === 0 && <p className="text-xs text-slate-500 text-center py-4">Nenhum pagamento registrado.</p>}
        </div>
      </Card>
    </div>
  );
}
