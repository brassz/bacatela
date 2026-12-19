import { useState, useEffect, Component } from 'react';
import { useStore } from './store';
import Login from './components/Login';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Clientes from './pages/Clientes';
import Emprestimos from './pages/Emprestimos';
import Pagamentos from './pages/Pagamentos';
import Quitados from './pages/Quitados';
import Historico from './pages/Historico';
import Multas from './pages/Multas';
import Automacoes from './pages/Automacoes';
import Saude from './pages/Saude';
import Faturamento from './pages/Faturamento';
import Despesas from './pages/Despesas';
import Cidades from './pages/Cidades';
import Acessos from './pages/Acessos';
import Backup from './pages/Backup';

const pageMap = {
  resumo: Dashboard,
  clientes: Clientes,
  emprestimos: Emprestimos,
  pagamentos: Pagamentos,
  quitados: Quitados,
  historico: Historico,
  multas: Multas,
  automacoes: Automacoes,
  saude: Saude,
  faturamento: Faturamento,
  despesas: Despesas,
  cidades: Cidades,
  acessos: Acessos,
  backup: Backup,
};

class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (this.state.error) {
      return (
        <div className="p-6 text-center">
          <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-6 max-w-md mx-auto">
            <p className="text-red-400 font-semibold mb-2">Erro inesperado</p>
            <p className="text-xs text-slate-400 mb-4">{String(this.state.error.message || '').slice(0, 200)}</p>
            <button onClick={() => this.setState({ error: null })}
              className="px-4 py-2 bg-sky-500 hover:bg-sky-400 text-white text-sm font-semibold rounded-xl transition">
              Tentar novamente
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const { user, loading, initApp } = useStore();
  const [activeTab, setActiveTab] = useState('resumo');

  useEffect(() => { initApp(); }, [initApp]);

  if (loading) {
    return (
      <div className="fixed inset-0 bg-[#050b16] flex items-center justify-center">
        <div className="text-center animate-fade-in">
          <div className="w-10 h-10 border-2 border-sky-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-sm text-slate-400">Carregando dados...</p>
          <p className="text-[11px] text-slate-600 mt-1">Conectando ao servidor</p>
        </div>
      </div>
    );
  }

  if (!user || user.sistemaPendente) {
    return <Login />;
  }

  const Page = pageMap[activeTab] || Dashboard;

  return (
    <Layout activeTab={activeTab} setActiveTab={setActiveTab}>
      <ErrorBoundary key={activeTab}>
        <Page />
      </ErrorBoundary>
    </Layout>
  );
}
