import { useStore } from '../store';
import { Card, Btn } from '../components/Card';
import { Download, Upload } from 'lucide-react';

export default function Backup() {
  const { db } = useStore();

  function exportar() {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup-gestao-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-white">Backup</h2>
      <Card>
        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white mb-2">Exportar dados</h3>
            <p className="text-xs text-slate-400 mb-3">Baixe uma copia de todos os dados em formato JSON.</p>
            <Btn onClick={exportar} className="flex items-center gap-1.5">
              <Download size={16} /> Exportar backup
            </Btn>
          </div>
          <div className="border-t border-[#1e293b] pt-4">
            <h3 className="text-sm font-semibold text-white mb-2">Resumo</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="bg-[#0b1828] rounded-lg p-2.5 text-center">
                <span className="text-slate-400 block">Clientes</span>
                <b className="text-white">{(db.clientes || []).length}</b>
              </div>
              <div className="bg-[#0b1828] rounded-lg p-2.5 text-center">
                <span className="text-slate-400 block">Emprestimos</span>
                <b className="text-white">{(db.emprestimos || []).length}</b>
              </div>
              <div className="bg-[#0b1828] rounded-lg p-2.5 text-center">
                <span className="text-slate-400 block">Pagamentos</span>
                <b className="text-white">{(db.pagamentos || []).length}</b>
              </div>
              <div className="bg-[#0b1828] rounded-lg p-2.5 text-center">
                <span className="text-slate-400 block">Cidades</span>
                <b className="text-white">{(db.cidades || []).length}</b>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
