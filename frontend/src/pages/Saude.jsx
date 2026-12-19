import { useMemo } from 'react';
import { useStore } from '../store';
import { Card, StatCard } from '../components/Card';
import { brl, saldo, atrasado, ehQuitado, pastaEmp, jurosRestanteEmp, recebidoEmp, ehPagamentoJuros, addDias, hoje, valorVencido } from '../utils';

export default function Saude() {
  const { scopedData } = useStore();
  const { clientes, emprestimos, pagamentos } = useMemo(() => scopedData(), [scopedData]);

  const stats = useMemo(() => {
    const ativos = emprestimos.filter(e => pastaEmp(e) === 'ativo' && !ehQuitado(pagamentos, e));
    const negociados = emprestimos.filter(e => pastaEmp(e) === 'negociado' && !ehQuitado(pagamentos, e));
    const complicados = emprestimos.filter(e => pastaEmp(e) === 'complicado' && !ehQuitado(pagamentos, e));
    const quitados = emprestimos.filter(e => ehQuitado(pagamentos, e));

    const totalCapital = emprestimos.reduce((a, e) => a + Number(e.principal || 0), 0);
    const capitalNaRua = ativos.reduce((a, e) => a + Number(e.principal || 0), 0) +
                         negociados.reduce((a, e) => a + Number(e.principal || 0), 0) +
                         complicados.reduce((a, e) => a + Number(e.principal || 0), 0);

    const totalJurosAtivos = ativos.reduce((a, e) => a + jurosRestanteEmp(pagamentos, e), 0);
    const totalJurosNeg = negociados.reduce((a, e) => a + jurosRestanteEmp(pagamentos, e), 0);
    const totalJurosComp = complicados.reduce((a, e) => a + jurosRestanteEmp(pagamentos, e), 0);

    const totalVencido = emprestimos.reduce((a, e) => a + valorVencido(pagamentos, e), 0);
    const clientesAtrasados = new Set(
      emprestimos.filter(e => atrasado(pagamentos, e) && !ehQuitado(pagamentos, e)).map(e => String(e.clienteId))
    ).size;

    const ini = addDias(hoje(), -29);
    const rec30 = pagamentos.filter(p => ehPagamentoJuros(p) && p.data >= ini && p.data <= hoje()).reduce((a, p) => a + Number(p.valor), 0);
    const rec7 = pagamentos.filter(p => ehPagamentoJuros(p) && p.data >= addDias(hoje(), -6) && p.data <= hoje()).reduce((a, p) => a + Number(p.valor), 0);

    return {
      totalClientes: clientes.length, totalEmprestimos: emprestimos.length,
      ativos: ativos.length, negociados: negociados.length, complicados: complicados.length, quitados: quitados.length,
      totalCapital, capitalNaRua, totalJurosAtivos, totalJurosNeg, totalJurosComp,
      totalVencido, clientesAtrasados, rec30, rec7
    };
  }, [clientes, emprestimos, pagamentos]);

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-white">Saude da empresa</h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        <StatCard label="Clientes" value={stats.totalClientes} />
        <StatCard label="Emprestimos" value={stats.totalEmprestimos} />
        <StatCard label="Ativos" value={stats.ativos} />
        <StatCard label="Negociados" value={stats.negociados} />
        <StatCard label="Complicados" value={stats.complicados} />
        <StatCard label="Quitados" value={stats.quitados} />
        <StatCard label="Capital total" value={brl(stats.totalCapital)} />
        <StatCard label="Capital na rua" value={brl(stats.capitalNaRua)} />
      </div>

      <Card>
        <h3 className="text-sm font-semibold text-white mb-3">Juros a receber</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <StatCard label="Ativos" value={brl(stats.totalJurosAtivos)} />
          <StatCard label="Negociados" value={brl(stats.totalJurosNeg)} />
          <StatCard label="Complicados" value={brl(stats.totalJurosComp)} />
        </div>
      </Card>

      <Card>
        <h3 className="text-sm font-semibold text-white mb-3">Recebimentos</h3>
        <div className="grid grid-cols-2 gap-2">
          <StatCard label="Ultimos 7 dias" value={brl(stats.rec7)} />
          <StatCard label="Ultimos 30 dias" value={brl(stats.rec30)} />
        </div>
      </Card>

      <Card>
        <h3 className="text-sm font-semibold text-white mb-3">Inadimplencia</h3>
        <div className="grid grid-cols-2 gap-2">
          <StatCard label="Valor vencido" value={brl(stats.totalVencido)} />
          <StatCard label="Clientes em atraso" value={stats.clientesAtrasados} />
        </div>
      </Card>
    </div>
  );
}
