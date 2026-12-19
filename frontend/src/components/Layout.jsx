import { useState, useEffect } from 'react';
import { useStore } from '../store';
import { Home, Users, Banknote, CreditCard, History, MessageSquare, BarChart3, FileText, Settings, LogOut, Menu, X, Building2, Shield, PiggyBank, AlertTriangle, Download, Wifi, WifiOff, CloudOff, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';

const tabs = [
  { id: 'resumo', label: 'Resumo', icon: Home, mobile: true },
  { id: 'clientes', label: 'Clientes', icon: Users, mobile: true },
  { id: 'emprestimos', label: 'Emprest.', labelFull: 'Emprestimos', icon: Banknote, mobile: true },
  { id: 'pagamentos', label: 'Pagam.', labelFull: 'Pagamentos', icon: CreditCard, mobile: true },
  { id: 'quitados', label: 'Quitados', icon: Shield },
  { id: 'historico', label: 'Historico', icon: History },
  { id: 'multas', label: 'Multas', icon: AlertTriangle },
  { id: 'automacoes', label: 'Automacoes', icon: MessageSquare },
  { id: 'saude', label: 'Saude', icon: BarChart3 },
  { id: 'faturamento', label: 'Faturamento', icon: PiggyBank },
  { id: 'despesas', label: 'Despesas', icon: FileText },
  { id: 'cidades', label: 'Cidades', icon: Building2 },
  { id: 'acessos', label: 'Acessos', icon: Settings },
  { id: 'backup', label: 'Backup', icon: Download },
];

function SyncIndicator({ syncStatus, dirty }) {
  if (syncStatus.saving) {
    return (
      <span className="flex items-center gap-1.5 text-yellow-400">
        <Loader2 size={13} className="animate-spin" />
        <span className="text-[11px] sm:text-xs">{syncStatus.text || 'Salvando...'}</span>
      </span>
    );
  }
  if (syncStatus.error) {
    return (
      <span className="flex items-center gap-1.5 text-red-400">
        <AlertCircle size={13} />
        <span className="text-[11px] sm:text-xs truncate max-w-[180px] sm:max-w-[280px]">{syncStatus.text}</span>
      </span>
    );
  }
  if (syncStatus.offline) {
    return (
      <span className="flex items-center gap-1.5 text-amber-400">
        <WifiOff size={13} />
        <span className="text-[11px] sm:text-xs">Offline</span>
      </span>
    );
  }
  if (syncStatus.text === 'Salvo' || syncStatus.color === 'text-green-400') {
    return (
      <span className="flex items-center gap-1.5 text-green-400 animate-fade-in">
        <CheckCircle2 size={13} />
        <span className="text-[11px] sm:text-xs">Salvo</span>
      </span>
    );
  }
  if (syncStatus.text) {
    return (
      <span className={`flex items-center gap-1.5 ${syncStatus.color || 'text-slate-500'}`}>
        <span className="text-[11px] sm:text-xs">{syncStatus.text}</span>
      </span>
    );
  }
  if (dirty) {
    return (
      <span className="flex items-center gap-1.5 text-slate-500">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse-dot" />
        <span className="text-[11px] hidden sm:inline">Alteracoes pendentes</span>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1 text-slate-600">
      <span className="w-1.5 h-1.5 rounded-full bg-green-500/60" />
      <span className="text-[11px] hidden sm:inline">Conectado</span>
    </span>
  );
}

export default function Layout({ activeTab, setActiveTab, children }) {
  const { user, logout, db, cidadeAtualId, chooseCidade, syncStatus, dirty } = useStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const mobileTabs = tabs.filter(t => t.mobile);
  const cidadesPermitidas = db.cidades?.slice().sort((a, b) => a.nome?.localeCompare(b.nome, 'pt-BR')) || [];

  const isAdmin = user?.papel === 'admin' || user?.papel === 'socio';

  const visibleTabs = tabs.filter(t => {
    if ((t.id === 'faturamento' || t.id === 'despesas' || t.id === 'acessos') && !isAdmin) return false;
    return true;
  });

  useEffect(() => {
    if (menuOpen) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [menuOpen]);

  return (
    <div className="flex flex-col min-h-[100dvh]">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#0a1628]/95 backdrop-blur-md border-b border-[#1e293b]">
        <div className="max-w-7xl mx-auto px-3 sm:px-4">
          <div className="flex items-center justify-between h-13 sm:h-14">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-base sm:text-lg font-bold text-white tracking-tight">Gestao</span>
              <SyncIndicator syncStatus={syncStatus} dirty={dirty} />
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              {cidadesPermitidas.length > 0 && (
                <select value={cidadeAtualId} onChange={e => chooseCidade(e.target.value)}
                  className="!w-auto !text-xs bg-[#0f1d32] !border-[#334155] !rounded-lg !px-2 !py-1.5 max-w-[110px] sm:max-w-[180px]">
                  <option value="">Todas</option>
                  {cidadesPermitidas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              )}
              <button onClick={() => setMenuOpen(!menuOpen)}
                className="lg:hidden p-2 -mr-1 text-slate-400 hover:text-white active:bg-white/5 rounded-lg transition">
                {menuOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
              <button onClick={logout}
                className="hidden lg:flex items-center gap-1.5 text-xs text-slate-400 hover:text-red-400 transition px-2 py-1.5 rounded-lg hover:bg-white/5">
                <LogOut size={14} /> Sair
              </button>
            </div>
          </div>
        </div>

        {/* Desktop tabs */}
        <div className="hidden lg:block border-t border-[#1e293b]">
          <div className="max-w-7xl mx-auto px-4">
            <nav className="flex gap-0.5 overflow-x-auto scrollbar-thin py-1">
              {visibleTabs.map(t => (
                <button key={t.id} onClick={() => setActiveTab(t.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg whitespace-nowrap transition
                    ${activeTab === t.id ? 'bg-sky-500/15 text-sky-400 shadow-[inset_0_-2px_0_0_rgb(56,189,248)]' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}>
                  <t.icon size={14} />
                  {t.labelFull || t.label}
                </button>
              ))}
            </nav>
          </div>
        </div>
      </header>

      {/* Mobile slide menu */}
      {menuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 animate-fade-in">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMenuOpen(false)} />
          <div className="absolute right-0 top-0 bottom-0 w-72 bg-[#0a1628] border-l border-[#1e293b] overflow-y-auto animate-slide-up">
            <div className="p-4 border-b border-[#1e293b]">
              <p className="text-sm font-semibold text-white">{user?.nome || user?.usuario}</p>
              <p className="text-xs text-slate-500 mt-0.5">{user?.papel === 'admin' ? 'Administrador' : user?.papel === 'socio' ? 'Socio' : 'Funcionario'}</p>
            </div>
            <nav className="p-2 space-y-0.5">
              {visibleTabs.map(t => (
                <button key={t.id} onClick={() => { setActiveTab(t.id); setMenuOpen(false); }}
                  className={`flex items-center gap-3 w-full px-3 py-3 text-sm rounded-xl transition active:scale-[0.98]
                    ${activeTab === t.id ? 'bg-sky-500/15 text-sky-400' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}>
                  <t.icon size={18} />
                  {t.labelFull || t.label}
                </button>
              ))}
            </nav>
            <div className="p-2 border-t border-[#1e293b] mt-2">
              <button onClick={() => { logout(); setMenuOpen(false); }}
                className="flex items-center gap-3 w-full px-3 py-3 text-sm text-red-400 hover:bg-red-500/10 rounded-xl transition active:scale-[0.98]">
                <LogOut size={18} /> Sair
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error banner */}
      {syncStatus.error && syncStatus.text && syncStatus.text.startsWith('FALHA') && (
        <div className="bg-red-500/10 border-b border-red-500/30 px-4 py-2.5 animate-fade-in">
          <div className="max-w-7xl mx-auto flex items-center gap-3 justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle size={16} className="text-red-400 shrink-0" />
              <p className="text-xs text-red-300 truncate">{syncStatus.text}</p>
            </div>
          </div>
        </div>
      )}

      {/* Content */}
      <main className="flex-1 pb-20 lg:pb-6">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-3 sm:py-4 animate-fade-in" key={activeTab}>
          {children}
        </div>
      </main>

      {/* Mobile bottom navigation */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0a1628]/98 backdrop-blur-md border-t border-[#1e293b] safe-area-pb">
        <div className="flex justify-around items-center h-[60px] px-1">
          {mobileTabs.map(t => (
            <button key={t.id} onClick={() => setActiveTab(t.id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl min-w-[52px] transition active:scale-95
                ${activeTab === t.id ? 'text-sky-400' : 'text-slate-500'}`}>
              <t.icon size={20} strokeWidth={activeTab === t.id ? 2.5 : 1.5} />
              <span className="text-[10px] font-medium leading-tight">{t.label}</span>
            </button>
          ))}
          <button onClick={() => setMenuOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl min-w-[52px] text-slate-500 active:scale-95 transition">
            <Menu size={20} strokeWidth={1.5} />
            <span className="text-[10px] font-medium leading-tight">Mais</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
