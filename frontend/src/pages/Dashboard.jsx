import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Card, StatCard, Badge, Btn, Notice } from '../components/Card';
import { brl, saldo, atrasado, valorVencido, jurosRestanteEmp, jurosEmp, pastaEmp, primeiroPendente, restanteParcela, dataBR, hoje, ehPagamentoJuros, addDias, recebidoEmp, statusEmp } from '../utils';

export default function Dashboard() {
  const { db, scopedData, cidadeAtualId } = useStore();
  const [resumoAba, setResumoAba] = useState('ativo');
  const [busca, setBusca] = useState('');

  const { clientes, emprestimos, pagamentos } = useMemo(() => scopedData(), [scopedData]);

  const stats = useMemo(() => {
    const totalEmprestado = emprestimos.reduce((a, e) => a + Number(e.principal), 0);
    const jurosAtivos = emprestimos.filter(e => pastaEmp(e) === 'ativo').reduce((a, e) => a + jurosRestanteEmp(pagamentos, e), 0);
    const jurosNegociados = emprestimos.filter(e => pastaEmp(e) === 'negociado').reduce((a, e) => a + jurosRestanteEmp(pagamentos, e), 0);
    const jurosComplicados = emprestimos.filter(e => pastaEmp(e) === 'complicado').reduce((a, e) => a + jurosRestanteEmp(pagamentos, e), 0);
    const totalRecebido = pagamentos.reduce((a, p) => a + Number(p.valor), 0);
    const totalVencido = emprestimos.reduce((a, e) => a + valorVencido(pagamentos, e), 0);
    const parcelasVencidas = emprestimos.reduce((a, e) => a + e.parcelas.filter(p => restanteParcela(pagamentos, e, p) > .01 && p.data <= hoje()).length, 0);

    const ini = addDias(hoje(), -29);
    const rec30Ativo = pagamentos.filter(p => {
      const eid = emprestimos.find(e => String(e.id) === String(p.empId) && pastaEmp(e) === 'ativo');
      return eid && ehPagamentoJuros(p) && String(p.data || '') >= ini && String(p.data || '') <= hoje();
    }).reduce((a, p) => a + Number(p.valor || 0), 0);
    const rec30Neg = pagamentos.filter(p => {
      const eid = emprestimos.find(e => String(e.id) === String(p.empId) && pastaEmp(e) === 'negociado');
      return eid && ehPagamentoJuros(p) && String(p.data || '') >= ini && String(p.data || '') <= hoje();
    }).reduce((a, p) => a + Number(p.valor || 0), 0);
    const rec30Comp = pagamentos.filter(p => {
      const eid = emprestimos.find(e => String(e.id) === String(p.empId) && pastaEmp(e) === 'complicado');
      return eid && ehPagamentoJuros(p) && String(p.data || '') >= ini && String(p.data || '') <= hoje();
    }).reduce((a, p) => a + Number(p.valor || 0), 0);

    return { totalEmprestado, jurosAtivos, jurosNegociados, jurosComplicados, totalRecebido, totalVencido, parcelasVencidas, rec30Ativo, rec30Neg, rec30Comp };
  }, [emprestimos, pagamentos]);

  const listaFiltrada = useMemo(() => {
    const q = busca.toLowerCase();
    return emprestimos
      .filter(e => saldo(pagamentos, e) > .01 && pastaEmp(e) === resumoAba)
      .filter(e => {
        if (!q) return true;
        const c = clientes.find(x => String(x.id) === String(e.clienteId));
        return c && (c.nome || '').toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const ca = classificaEmp(pagamentos, a), cb = classificaEmp(pagamentos, b);
        if (ca === 'vencido' && cb !== 'vencido') return -1;
        if (cb === 'vencido' && ca !== 'vencido') return 1;
        const da = primeiroPendente(pagamentos, a)?.data || '', db_ = primeiroPendente(pagamentos, b)?.data || '';
        return da.localeCompare(db_);
      });
  }, [emprestimos, pagamentos, clientes, resumoAba, busca]);

  const hojeList = listaFiltrada.filter(e => classificaEmp(pagamentos, e) === 'hoje');
  const vencidos = listaFiltrada.filter(e => classificaEmp(pagamentos, e) === 'vencido');
  const emDia = listaFiltrada.filter(e => classificaEmp(pagamentos, e) === 'ativo');

  const nomeCli = id => clientes.find(c => String(c.id) === String(id))?.nome || 'Removido';

  function classificaEmp(pags, e) {
    if (!e || saldo(pags, e) <= .01) return 'quitado';
    const pend = (e.parcelas || []).filter(p => restanteParcela(pags, e, p) > .01);
    if (pend.some(p => p.data < hoje())) return 'vencido';
    if (pend.some(p => p.data === hoje())) return 'hoje';
    return 'ativo';
  }

  return (
    <div className="space-y-4">
      {/* Stats grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        <StatCard label="Total emprestado" value={brl(stats.totalEmprestado)} />
        <StatCard label="A receber (Ativos)" value={brl(stats.jurosAtivos)}
          sub={<>Rec. 30d: <b className="text-green-400">{brl(stats.rec30Ativo)}</b></>} />
        <StatCard label="A receber (Negociados)" value={brl(stats.jurosNegociados)}
          sub={<>Rec. 30d: <b className="text-green-400">{brl(stats.rec30Neg)}</b></>} />
        <StatCard label="A receber (Complicados)" value={brl(stats.jurosComplicados)}
          sub={<>Rec. 30d: <b className="text-green-400">{brl(stats.rec30Comp)}</b></>} />
        <StatCard label="Total recebido" value={brl(stats.totalRecebido)} />
        <StatCard label="Valor vencido" value={brl(stats.totalVencido)} />
        <StatCard label="Parcelas vencidas" value={stats.parcelasVencidas} />
      </div>

      {/* Tabs */}
      <Card>
        <div className="flex gap-2 mb-4 flex-wrap">
          {['ativo', 'negociado', 'complicado'].map(tab => (
            <button key={tab} onClick={() => setResumoAba(tab)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition
                ${resumoAba === tab ? 'bg-sky-500/20 text-sky-400 border border-sky-500/30' : 'bg-[#0b1828] text-slate-400 border border-[#334155] hover:border-sky-500/30'}`}>
              {tab === 'ativo' ? 'Ativos' : tab === 'negociado' ? 'Negociados' : 'Complicados'}
            </button>
          ))}
        </div>

        <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar cliente..."
          className="mb-4 text-sm" />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
          <StatCard label="Vencem hoje" value={hojeList.length} />
          <StatCard label="Vencidos" value={vencidos.length} />
          <StatCard label="Em dia" value={emDia.length} />
          <StatCard label="Total" value={listaFiltrada.length} />
        </div>

        {/* Sections */}
        {hojeList.length > 0 && (
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-amber-400 mb-2">Vencem hoje</h3>
            <div className="space-y-2">
              {hojeList.map(e => <EmpCard key={e.id} e={e} pagamentos={pagamentos} nomeCli={nomeCli} />)}
            </div>
          </div>
        )}

        {vencidos.length > 0 && (
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-red-400 mb-2">Vencidos</h3>
            <div className="space-y-2">
              {vencidos.map(e => <EmpCard key={e.id} e={e} pagamentos={pagamentos} nomeCli={nomeCli} />)}
            </div>
          </div>
        )}

        {emDia.length > 0 && (
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-green-400 mb-2">Em dia</h3>
            <div className="space-y-2">
              {emDia.map(e => <EmpCard key={e.id} e={e} pagamentos={pagamentos} nomeCli={nomeCli} />)}
            </div>
          </div>
        )}

        {listaFiltrada.length === 0 && (
          <p className="text-slate-500 text-sm py-4 text-center">Nenhum emprestimo encontrado.</p>
        )}
      </Card>
    </div>
  );
}

function EmpCard({ e, pagamentos, nomeCli }) {
  const pc = primeiroPendente(pagamentos, e);
  const isLate = atrasado(pagamentos, e);
  const st = statusEmp(pagamentos, e);

  return (
    <div className={`bg-[#0b1828] border rounded-xl p-3 ${isLate ? 'border-red-500/40' : 'border-[#1e293b]'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-white truncate">{nomeCli(e.clienteId)}</p>
          <p className="text-xs text-slate-400 mt-0.5">
            Saldo {brl(saldo(pagamentos, e))} {pc && <>· Venc. {dataBR(pc.data)}</>}
          </p>
        </div>
        <Badge type={st === 'Atrasado' ? 'late' : st === 'Quitado' ? 'paid' : 'open'}>
          {st}
        </Badge>
      </div>
    </div>
  );
}
