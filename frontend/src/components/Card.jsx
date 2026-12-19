export function Card({ children, className = '' }) {
  return (
    <div className={`bg-[#0d1b2e]/80 backdrop-blur border border-[#1e293b] rounded-2xl p-3.5 sm:p-5 ${className}`}>
      {children}
    </div>
  );
}

export function StatCard({ label, value, sub, className = '', onClick }) {
  return (
    <div onClick={onClick}
      className={`bg-[#0b1828] border border-[#1e293b] rounded-xl p-3 sm:p-4 text-center ${onClick ? 'cursor-pointer hover:border-sky-500/30 active:scale-[0.98] transition' : ''} ${className}`}>
      <span className="text-[11px] sm:text-xs text-slate-400 block leading-tight">{label}</span>
      <b className="text-base sm:text-lg text-white block mt-1 font-semibold tracking-tight">{value}</b>
      {sub && <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block">{sub}</span>}
    </div>
  );
}

export function Badge({ type, children }) {
  const colors = {
    paid: 'bg-green-500/15 text-green-400 border border-green-500/20',
    late: 'bg-red-500/15 text-red-400 border border-red-500/20',
    open: 'bg-blue-500/15 text-blue-400 border border-blue-500/20',
    negociado: 'bg-blue-500/15 text-blue-400 border border-blue-500/20',
    complicado: 'bg-red-500/15 text-red-400 border border-red-500/20',
    ativo: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20',
    warning: 'bg-amber-500/15 text-amber-400 border border-amber-500/20',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold leading-tight whitespace-nowrap ${colors[type] || colors.open}`}>
      {children}
    </span>
  );
}

export function Btn({ onClick, children, variant = 'primary', size = 'md', disabled, className = '', type = 'button', loading: isLoading }) {
  const base = 'font-semibold rounded-xl transition-all active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none inline-flex items-center justify-center gap-1.5';
  const sizes = {
    sm: 'px-3 py-1.5 text-xs min-h-[32px]',
    md: 'px-4 py-2.5 text-sm min-h-[40px]',
    lg: 'px-5 py-3 text-sm min-h-[44px]',
  };
  const variants = {
    primary: 'bg-sky-500 hover:bg-sky-400 text-white shadow-sm shadow-sky-500/20',
    danger: 'bg-red-500 hover:bg-red-400 text-white shadow-sm shadow-red-500/20',
    success: 'bg-emerald-500 hover:bg-emerald-400 text-white shadow-sm shadow-emerald-500/20',
    ghost: 'bg-slate-700/40 hover:bg-slate-600/40 text-slate-300 border border-[#334155]',
    outline: 'border border-[#334155] hover:border-sky-500/50 text-slate-300 hover:text-sky-400',
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled || isLoading}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}>
      {isLoading && <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />}
      {children}
    </button>
  );
}

export function Notice({ children, type = 'info', className = '' }) {
  const styles = {
    info: 'border-l-sky-500 bg-sky-500/5',
    late: 'border-l-red-500 bg-red-500/5',
    success: 'border-l-green-500 bg-green-500/5',
    warning: 'border-l-amber-500 bg-amber-500/5',
  };
  return (
    <div className={`border-l-4 ${styles[type]} rounded-lg p-3 text-sm ${className}`}>
      {children}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className={`relative w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} bg-[#0d1b2e] border border-[#1e293b] rounded-t-2xl sm:rounded-2xl p-4 sm:p-6 max-h-[85dvh] overflow-y-auto animate-slide-up`}>
        {title && (
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-white">{title}</h2>
            <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-white transition rounded-lg hover:bg-white/5">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export function Empty({ icon: Icon, text, sub }) {
  return (
    <div className="flex flex-col items-center py-10 text-center">
      {Icon && <Icon size={36} className="text-slate-700 mb-3" />}
      <p className="text-sm text-slate-500">{text}</p>
      {sub && <p className="text-xs text-slate-600 mt-1">{sub}</p>}
    </div>
  );
}

export function Skeleton({ lines = 3 }) {
  return (
    <div className="space-y-3 py-2">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="skeleton h-12 w-full" />
      ))}
    </div>
  );
}
