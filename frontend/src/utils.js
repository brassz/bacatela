const pad = n => String(n).padStart(2, '0');

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2);

export function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDataLocal(s) {
  if (!s) return null;
  const [a, m, d] = s.split('-').map(Number);
  return new Date(a, m - 1, d, 12, 0, 0);
}

export function dataISOlocal(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDias(s, n) {
  const d = parseDataLocal(s);
  d.setDate(d.getDate() + n);
  return dataISOlocal(d);
}

export function addMes(s, n) {
  const d = parseDataLocal(s);
  const dia = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(dia, ultimo));
  return dataISOlocal(d);
}

export function avancarData(base, freq, n) {
  const k = Math.max(0, Number(n) || 0);
  if (freq === 'daily') return addDias(base, k);
  if (freq === 'monthly') return addMes(base, k);
  return addDias(base, 7 * k);
}

export function proximoPasso(base, freq) { return avancarData(base, freq, 1); }

export function rotuloFreq(f) {
  return f === 'daily' ? 'Diario' : f === 'monthly' ? 'Mensal' : 'Semanal';
}

export function dataBR(s) {
  if (!s) return '';
  const [a, m, d] = s.split('-');
  return `${d}/${m}/${a}`;
}

export const brl = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function uniqueById(arr) {
  const m = new Map();
  for (const x of arr || []) {
    if (!x || x.id == null || x.id === '') continue;
    const o = { ...x, id: String(x.id) };
    if (o.clienteId != null) o.clienteId = String(o.clienteId);
    if (o.empId != null) o.empId = String(o.empId);
    m.set(o.id, o);
  }
  return [...m.values()];
}

export function ehMulta(p) { return p && p.tipo === 'multa'; }
export function ehMeta(p) { return p && (p.tipo === 'emp_meta' || p.forma === '_META_'); }

export function pagoEmp(pagamentos, id) {
  return pagamentos.filter(p => String(p.empId) === String(id) && !ehMulta(p) && !ehMeta(p)).reduce((a, p) => a + Number(p.valor), 0);
}

export function ehRenovacao(p) {
  return p && ((p.tipo === 'renovacao_taxa') || (p.tipo === 'renovacao_juros') || (p.tipo === 'multa') || (p.forma === 'Pagamento confirmado' && String(p.obs || '').includes('Pago pelo botao Pago / Proximo vencimento')) || (p.forma === 'Pagamento confirmado' && String(p.obs || '').includes('vencimento renovado sem quitacao')));
}

export function pagoParc(pagamentos, eid, pid) {
  return pagamentos.filter(p => p.empId === eid && p.parcId === pid && !ehRenovacao(p)).reduce((a, p) => a + Number(p.valor), 0);
}

export function restanteParcela(pagamentos, e, p) {
  return Math.max(0, Number(p.valor) - pagoParc(pagamentos, e.id, p.id));
}

export function jurosEmp(e) { return Math.max(0, +(Number(e.total || 0) - Number(e.principal || 0)).toFixed(2)); }

export function ehJurosSeparado(e) { return (e?.freq || 'weekly') === 'weekly' || (e?.freq) === 'monthly'; }
export function parcelasSoJuros(e) { return ehJurosSeparado(e) && (e.parcelasTipo === 'juros'); }
export function capitalPendente(e) { return (!parcelasSoJuros(e) || e.dataQuitacao) ? 0 : Math.max(0, Number(e.principal || 0)); }

export function saldo(pagamentos, e) {
  return +((e.parcelas || []).reduce((total, p) => total + restanteParcela(pagamentos, e, p), 0) + capitalPendente(e)).toFixed(2);
}

export function valorVencido(pagamentos, e) {
  return e.parcelas.filter(p => p.data <= hoje()).reduce((a, p) => a + restanteParcela(pagamentos, e, p), 0);
}

export function todasParcelasPagas(pagamentos, e) {
  return e.parcelas.length > 0 && e.parcelas.every(p => restanteParcela(pagamentos, e, p) <= .01);
}

export function atrasado(pagamentos, e) {
  return e.parcelas.some(p => restanteParcela(pagamentos, e, p) > .01 && p.data <= hoje());
}

export function statusEmp(pagamentos, e) {
  return (e.dataQuitacao || (todasParcelasPagas(pagamentos, e) && capitalPendente(e) <= .01)) ? 'Quitado' : atrasado(pagamentos, e) ? 'Atrasado' : 'Em aberto';
}

export function ehQuitado(pagamentos, e) {
  return !!e && (statusEmp(pagamentos, e) === 'Quitado' || saldo(pagamentos, e) <= .01);
}

export function pastaEmp(e) {
  return (e && (e.pasta === 'negociado' || e.pasta === 'complicado')) ? e.pasta : 'ativo';
}

export function primeiroPendente(pagamentos, e) {
  return (e.parcelas || []).filter(p => restanteParcela(pagamentos, e, p) > .01).sort((a, b) => a.data.localeCompare(b.data))[0];
}

export function dataProxVenc(pagamentos, e) {
  const pend = (e.parcelas || []).filter(p => restanteParcela(pagamentos, e, p) > .01).map(p => p.data).filter(Boolean).sort();
  if (pend.length) return pend[0];
  const todas = (e.parcelas || []).map(p => p.data).filter(Boolean).sort();
  if (todas.length) return todas[0];
  return e.primeiroVencimento || '9999-12-31';
}

export function recebidoEmp(pagamentos, e) {
  return pagamentos.filter(p => String(p.empId) === String(e.id) && !ehMulta(p) && !ehMeta(p)).reduce((a, p) => a + Number(p.valor || 0), 0);
}

export function clienteCidadeId(cidades, c) {
  if (c.cidadeId && cidades.some(z => z.id === c.cidadeId)) return c.cidadeId;
  const porNome = cidades.find(z => z.nome === c.unidade || z.nome === c.cidade);
  return porNome ? porNome.id : '';
}

export function montarParcelas(total, qtd, dataInicio, freq) {
  const v = +(total / qtd).toFixed(2);
  let soma = 0;
  return Array.from({ length: qtd }, (_, i) => {
    const valor = i === qtd - 1 ? +(total - soma).toFixed(2) : v;
    if (i < qtd - 1) soma += valor;
    return { id: uid(), n: i + 1, valor, data: avancarData(dataInicio, freq, i) };
  });
}

export function ehPagamentoJuros(p) {
  if (!p || ehMulta(p) || ehMeta(p)) return false;
  if (p.tipo === 'pagamento_capital' || p.tipo === 'quitacao_capital' || p.tipo === 'abatimento' || p.tipo === 'renovacao_taxa' || p.tipo === 'renovacao_juros') return false;
  return true;
}

export function jurosRestanteEmp(pagamentos, e) {
  const rest = (e.parcelas || []).reduce((a, p) => a + restanteParcela(pagamentos, e, p), 0);
  const juros = jurosEmp(e);
  const somaParc = (e.parcelas || []).reduce((a, p) => a + Number(p.valor || 0), 0);
  if (parcelasSoJuros(e) && somaParc <= juros + 0.05) return +rest.toFixed(2);
  const base = Math.max(Number(e.total || 0), somaParc);
  if (base <= 0) return 0;
  return +(rest * (juros / base)).toFixed(2);
}

export function syncTotalContrato(e) {
  const soma = (e.parcelas || []).reduce((a, p) => a + Number(p.valor || 0), 0);
  e.total = parcelasSoJuros(e) ? +(Number(e.principal || 0) + soma).toFixed(2) : +soma.toFixed(2);
}

export function snapshotFase(pagamentos, e) {
  const ids = new Set((e.parcelas || []).map(p => String(p.id)));
  const pags = pagamentos.filter(p => String(p.empId) === String(e.id) && ((p.parcId && ids.has(String(p.parcId))) || (!p.parcId && !ehMulta(p) && !ehMeta(p))));
  return {
    id: uid(), em: hoje(), fechado: true, pasta: pastaEmp(e),
    principal: Number(e.principal || 0), total: Number(e.total || 0),
    freq: e.freq, primeiroVencimento: e.primeiroVencimento,
    parcelas: (e.parcelas || []).map(p => ({ id: p.id, n: p.n, valor: p.valor, data: p.data })),
    pagamentos: pags.map(p => ({ id: p.id, empId: p.empId, parcId: p.parcId, valor: p.valor, data: p.data, forma: p.forma, obs: p.obs, tipo: p.tipo })),
    recebido: pags.filter(p => !ehMulta(p)).reduce((a, p) => a + Number(p.valor || 0), 0),
    saldo: saldo(pagamentos, e)
  };
}
