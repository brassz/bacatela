import { useState } from 'react';
import { useStore } from '../store';

export default function Login() {
  const { login, chooseSystem, enterApp, user, setUser } = useStore();
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [erroSistema, setErroSistema] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setErro('');
    setLoading(true);
    try {
      await login(usuario.trim(), senha);
    } catch (err) {
      setErro(err.message === 'AUTH' ? 'Usuario ou senha invalidos.' : err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleChoose = async (portal) => {
    setErroSistema('');
    setLoading(true);
    try {
      await chooseSystem(portal);
      await enterApp();
    } catch (err) {
      setErroSistema(err.message === 'AUTH' ? 'Sessao encerrada.' : err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    setUser(null);
    setSenha('');
    setErroSistema('');
  };

  if (user?.sistemaPendente) {
    return (
      <div className="fixed inset-0 bg-[#050b16]/90 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#142238]/95 border border-[#334155] rounded-2xl p-6 shadow-2xl">
          <h1 className="text-2xl font-bold text-white mb-2">Escolha o sistema</h1>
          <p className="text-sm text-slate-400 mb-6">
            Ola, <b className="text-white">{user.nome || user.usuario}</b>. Em qual sistema deseja entrar?
          </p>
          <div className="flex flex-col gap-3">
            <button onClick={() => handleChoose('franca')} disabled={loading}
              className="w-full py-3 px-4 bg-sky-500 hover:bg-sky-400 text-white font-bold rounded-xl transition disabled:opacity-50">
              FRANCA PRIVADO
            </button>
            <button onClick={() => handleChoose('imperatriz')} disabled={loading}
              className="w-full py-3 px-4 bg-green-600 hover:bg-green-500 text-white font-bold rounded-xl transition disabled:opacity-50">
              Imperatriz / demais cidades
            </button>
            <button onClick={handleBack} disabled={loading}
              className="w-full py-3 px-4 bg-slate-600 hover:bg-slate-500 text-white font-bold rounded-xl transition disabled:opacity-50">
              Voltar
            </button>
          </div>
          {erroSistema && <p className="text-red-400 text-sm mt-3">{erroSistema}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-[#050b16]/90 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <form onSubmit={handleLogin} className="w-full max-w-md bg-[#142238]/95 border border-[#334155] rounded-2xl p-6 shadow-2xl">
        <h1 className="text-2xl font-bold text-white mb-1">Gestao de Emprestimos</h1>
        <p className="text-sm text-slate-400 mb-6">Entre com seu usuario e senha.</p>
        <div className="space-y-4">
          <div>
            <label className="block text-sm text-slate-400 mb-1">Usuario</label>
            <input value={usuario} onChange={e => setUsuario(e.target.value)} autoComplete="username"
              className="w-full" autoFocus />
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">Senha</label>
            <input type="password" value={senha} onChange={e => setSenha(e.target.value)} autoComplete="current-password"
              className="w-full" />
          </div>
          <button type="submit" disabled={loading}
            className="w-full py-3 bg-sky-500 hover:bg-sky-400 text-white font-bold rounded-xl transition disabled:opacity-50">
            {loading ? 'Entrando...' : 'Entrar'}
          </button>
        </div>
        {erro && <p className="text-red-400 text-sm mt-3">{erro}</p>}
      </form>
    </div>
  );
}
