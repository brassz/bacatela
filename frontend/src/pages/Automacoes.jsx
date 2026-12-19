import { Card, Notice } from '../components/Card';
import { MessageSquare } from 'lucide-react';

export default function Automacoes() {
  return (
    <div className="space-y-4">
      <Notice type="info">
        <p className="text-white font-medium">Automacoes WhatsApp</p>
        <p className="text-slate-400 text-xs mt-1">As automacoes de envio WhatsApp via Evolution API estao disponiveis no sistema principal. Esta funcionalidade sera migrada em breve.</p>
      </Notice>
      <Card>
        <div className="flex flex-col items-center py-8 text-center">
          <MessageSquare size={40} className="text-slate-600 mb-3" />
          <p className="text-sm text-slate-400">Modulo de automacoes em construcao.</p>
          <p className="text-xs text-slate-500 mt-1">Use o sistema original para envios automaticos.</p>
        </div>
      </Card>
    </div>
  );
}
