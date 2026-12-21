import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Card, StatCard, Btn, Badge } from '../components/Card';
import { brl, uid, hoje, dataBR, saldo, atrasado, pastaEmp, ehQuitado, primeiroPendente, restanteParcela, montarParcelas, statusEmp, recebidoEmp, jurosEmp, rotuloFreq, snapshotFase, syncTotalContrato, capitalPendente, parcelasSoJuros } from '../utils';
import { Plus, Search, ChevronDown, ChevronUp, Pencil, Trash2, ArrowRightLeft, AlertTriangle, RefreshCw, DollarSign, CheckCircle } from 'lucide-react';

export default function Emprestimos() {
  const { db, setDb, scopedData } = useStore();
  const [pasta, setPasta] = useState('ativo');
  const [busca, setBusca] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [expandedId, setExpandedId] = useState(null);
  const [modal, setModal] = useState(null);
  const [quitarModal, setQuitarModal] = useState(null);
  const [quitarValor, setQuitarValor] = useState('');

  const { clientes, emprestimos, pagamentos } = useMemo(() => scopedData(), [scopedData]);

  const lista = useMemo(() => {
    const q = busca.toLowerCase();
    return emprestimos
      .filter(e => pastaEmp(e) === pasta && !ehQuitado(pagamentos, e) && saldo(pagamentos, e) > .01)
      .filter(e => {
        if (!q) return true;
        const c = clientes.find(x => String(x.id) === String(e.clienteId));
        return c && (c.nome || '').toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const pa = primeiroPendente(pagamentos, a)?.data || '9999';
        const pb = primeiroPendente(pagamentos, b)?.data || '9999';
        return pa.localeCompare(pb);
      });
  }, [emprestimos, pagamentos, clientes, pasta, busca]);

  const nomeCli = id => clientes.find(c => String(c.id) === String(id))?.nome || 'Removido';

  function openNew() {
    setForm({ clienteId: '', principal: '', juros: '', qtdParcelas: 4, freq: 'weekly', primeiroVencimento: hoje(), parcelasTipo: '' });
    setEditing('new');
  }

  function openEdit(e) {
    setForm({ ...e, principal: e.principal, juros: jurosEmp(e), qtdParcelas: (e.parcelas || []).length, freq: e.freq || 'weekly', primeiroVencimento: e.primeiroVencimento || hoje() });
    setEditing(e.id);
  }

  function salvar() {
    const principal = Number(form.principal);
    const juros = Number(form.juros || 0);
    if (!form.clienteId) return alert('Escolha um cliente.');
    if (!principal || principal <= 0) return alert('Valor do principal invalido.');

    const total = principal + juros;
    const parcs = montarParcelas(
      form.parcelasTipo === 'juros' ? juros : total,
      Number(form.qtdParcelas) || 4,
      form.primeiroVencimento || hoje(),
      form.freq || 'weekly'
    );

    setDb(prev => {
      const next = { ...prev };
      if (editing === 'new') {
        const emp = {
          id: uid(), clienteId: form.clienteId, principal, total, juros, parcelas: parcs,
          freq: form.freq || 'weekly', primeiroVencimento: form.primeiroVencimento || hoje(),
          pasta: 'ativo', historico: [], parcelasTipo: form.parcelasTipo || '', dataCriacao: hoje()
        };
        next.emprestimos = [...prev.emprestimos, emp];
      } else {
        next.emprestimos = prev.emprestimos.map(e => {
          if (e.id !== editing) return e;
          return { ...e, clienteId: form.clienteId, principal, total, juros, parcelas: parcs, freq: form.freq, primeiroVencimento: form.primeiroVencimento, parcelasTipo: form.parcelasTipo || '' };
        });
      }
      return next;
    });
    setEditing(null);
  }

  function excluir(id) {
    if (!confirm('Excluir emprestimo? Os pagamentos deste emprestimo tambem serao removidos.')) return;
    setDb(prev => ({
      ...prev,
      emprestimos: prev.emprestimos.filter(e => e.id !== id),
      pagamentos: prev.pagamentos.filter(p => String(p.empId) !== String(id))
    }));
  }

  function moverPasta(id, novaPasta) {
    setDb(prev => ({
      ...prev,
      emprestimos: prev.emprestimos.map(e => e.id === id ? { ...e, pasta: novaPasta } : e)
    }));
  }

  function abrirQuitar(e) {
    const bal = saldo(pagamentos, e);
    setQuitarValor(bal > 0 ? bal.toFixed(2) : '');
    setQuitarModal(e);
  }

  function confirmarQuitar() {
    const e = quitarModal;
    if (!e) return;
    const valor = Number(quitarValor);
    if (valor < 0) return alert('Valor invalido.');
    setDb(prev => {
      const next = { ...prev };
      if (valor > 0) {
        const pag = {
          id: uid(), empId: e.id, parcId: null,
          valor, data: hoje(), forma: 'Dinheiro', obs: 'Quitacao'
        };
        next.pagamentos = [...prev.pagamentos, pag];
      }
      next.emprestimos = prev.emprestimos.map(emp =>
        emp.id === e.id ? { ...emp, dataQuitacao: hoje() } : emp
      );
      return next;
    });
    setQuitarModal(null);
    setQuitarValor('');
  }

  if (editing !== null) {
    return (
      <Card>
        <h2 className="text-lg font-bold text-white mb-4">{editing === 'new' ? 'Novo emprestimo' : 'Editar emprestimo'}</h2>
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Cliente *</label>
            <select value={form.clienteId || ''} onChange={e => setForm(f => ({ ...f, clienteId: e.target.value }))}>
              <option value="">Selecione...</option>
              {clientes.sort((a, b) => (a.nome || '').localeCompare(b.nome || '')).map(c => (
                <option key={c.id} value={c.id}>{c.nome}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Principal (R$) *</label>
              <input type="number" step="0.01" value={form.principal || ''} onChange={e => setForm(f => ({ ...f, principal: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Juros (R$)</label>
              <input type="number" step="0.01" value={form.juros || ''} onChange={e => setForm(f => ({ ...f, juros: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Parcelas</label>
              <input type="number" min={1} max={200} value={form.qtdParcelas || ''} onChange={e => setForm(f => ({ ...f, qtdParcelas: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Frequencia</label>
              <select value={form.freq || 'weekly'} onChange={e => setForm(f => ({ ...f, freq: e.target.value }))}>
                <option value="daily">Diario</option>
                <option value="weekly">Semanal</option>
                <option value="monthly">Mensal</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">1o vencimento</label>
              <input type="date" value={form.primeiroVencimento || ''} onChange={e => setForm(f => ({ ...f, primeiroVencimento: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Tipo parcelas</label>
              <select value={form.parcelasTipo || ''} onChange={e => setForm(f => ({ ...f, parcelasTipo: e.target.value }))}>
                <option value="">Normal (total)</option>
                <option value="juros">So juros</option>
              </select>
            </div>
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
      <div className="flex gap-2 flex-wrap">
        {['ativo', 'negociado', 'complicado'].map(tab => (
          <button key={tab} onClick={() => setPasta(tab)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition
              ${pasta === tab ? 'bg-sky-500/20 text-sky-400 border border-sky-500/30' : 'bg-[#0b1828] text-slate-400 border border-[#334155] hover:border-sky-500/30'}`}>
            {tab === 'ativo' ? 'Ativos' : tab === 'negociado' ? 'Negociados' : 'Complicados'}
            <span className="ml-1.5 opacity-60">({lista.filter(() => true).length})</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por nome do cliente..." className="pl-9 w-full" />
        </div>
        <Btn onClick={openNew} className="flex items-center gap-1.5 justify-center">
          <Plus size={16} /> Novo emprestimo
        </Btn>
      </div>

      <p className="text-xs text-slate-500">{lista.length} emprestimo(s)</p>

      <div className="space-y-2">
        {lista.map(e => {
          const isLate = atrasado(pagamentos, e);
          const st = statusEmp(pagamentos, e);
          const pc = primeiroPendente(pagamentos, e);
          const bal = saldo(pagamentos, e);
          const rec = recebidoEmp(pagamentos, e);
          const isExpanded = expandedId === e.id;

          return (
            <div key={e.id} className={`bg-[#0d1b2e]/80 border rounded-xl overflow-hidden ${isLate ? 'border-red-500/40' : 'border-[#1e293b]'}`}>
              <div className="p-3 sm:p-4 cursor-pointer" onClick={() => setExpandedId(isExpanded ? null : e.id)}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-white">{nomeCli(e.clienteId)}</span>
                      <Badge type={isLate ? 'late' : 'ativo'}>{st}</Badge>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1 text-[11px] text-slate-400">
                      <span>Principal: {brl(e.principal)}</span>
                      <span>Saldo: {brl(bal)}</span>
                      <span>Recebido: {brl(rec)}</span>
                      {pc && <span>Venc: {dataBR(pc.data)}</span>}
                      <span>{rotuloFreq(e.freq)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {isExpanded ? <ChevronUp size={16} className="text-slate-500" /> : <ChevronDown size={16} className="text-slate-500" />}
                  </div>
                </div>
              </div>

              {isExpanded && (
                <div className="border-t border-[#1e293b] p-3 sm:p-4 space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div><span className="text-slate-500">Total:</span> <b className="text-white">{brl(e.total)}</b></div>
                    <div><span className="text-slate-500">Juros:</span> <b className="text-white">{brl(jurosEmp(e))}</b></div>
                    <div><span className="text-slate-500">Parcelas:</span> <b className="text-white">{(e.parcelas || []).length}</b></div>
                    <div><span className="text-slate-500">Tipo:</span> <b className="text-white">{parcelasSoJuros(e) ? 'So juros' : 'Normal'}</b></div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-slate-500 border-b border-[#1e293b]">
                          <th className="text-left py-1.5 pr-2">#</th>
                          <th className="text-left py-1.5 pr-2">Vencimento</th>
                          <th className="text-right py-1.5 pr-2">Valor</th>
                          <th className="text-right py-1.5">Restante</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(e.parcelas || []).map(p => {
                          const rest = restanteParcela(pagamentos, e, p);
                          const paid = rest <= .01;
                          const late = !paid && p.data <= hoje();
                          return (
                            <tr key={p.id} className={`border-b border-[#1e293b]/50 ${paid ? 'opacity-40' : late ? 'text-red-400' : ''}`}>
                              <td className="py-1.5 pr-2">{p.n}</td>
                              <td className="py-1.5 pr-2">{dataBR(p.data)}</td>
                              <td className="text-right py-1.5 pr-2">{brl(p.valor)}</td>
                              <td className="text-right py-1.5">{paid ? 'Pago' : brl(rest)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Btn size="sm" variant="ghost" onClick={(ev) => { ev.stopPropagation(); openEdit(e); }}>
                      <Pencil size={12} className="inline mr-1" />Editar
                    </Btn>
                    {pasta !== 'negociado' && (
                      <Btn size="sm" variant="ghost" onClick={() => moverPasta(e.id, 'negociado')}>
                        <ArrowRightLeft size={12} className="inline mr-1" />Negociado
                      </Btn>
                    )}
                    {pasta !== 'complicado' && (
                      <Btn size="sm" variant="ghost" onClick={() => moverPasta(e.id, 'complicado')}>
                        <AlertTriangle size={12} className="inline mr-1" />Complicado
                      </Btn>
                    )}
                    {pasta !== 'ativo' && (
                      <Btn size="sm" variant="ghost" onClick={() => moverPasta(e.id, 'ativo')}>
                        Voltar p/ Ativo
                      </Btn>
                    )}
                    <Btn size="sm" variant="ghost" onClick={() => abrirQuitar(e)}>
                      <CheckCircle size={12} className="inline mr-1" />Quitar
                    </Btn>
                    <Btn size="sm" variant="danger" onClick={() => excluir(e.id)}>
                      <Trash2 size={12} className="inline mr-1" />Excluir
                    </Btn>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {lista.length === 0 && (
        <p className="text-sm text-slate-500 text-center py-8">Nenhum emprestimo encontrado.</p>
      )}

      {quitarModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setQuitarModal(null)}>
          <div className="bg-[#0d1b2e] border border-[#1e293b] rounded-xl p-5 w-full max-w-sm space-y-4" onClick={ev => ev.stopPropagation()}>
            <h3 className="text-lg font-bold text-white">Quitar emprestimo</h3>
            <p className="text-xs text-slate-400">
              {nomeCli(quitarModal.clienteId)} · Saldo: {brl(saldo(pagamentos, quitarModal))}
            </p>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Valor pago (R$)</label>
              <input type="number" step="0.01" value={quitarValor} onChange={ev => setQuitarValor(ev.target.value)}
                className="w-full" autoFocus />
            </div>
            <div className="flex gap-2">
              <Btn onClick={confirmarQuitar}>Confirmar quitacao</Btn>
              <Btn variant="ghost" onClick={() => setQuitarModal(null)}>Cancelar</Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
