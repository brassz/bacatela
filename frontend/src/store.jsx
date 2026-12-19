import { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { api, ApiError } from './api';
import { uniqueById, ehMeta, hoje, clienteCidadeId, uid } from './utils';

const StoreContext = createContext(null);
const BACKUP_INICIAL = { clientes: [], emprestimos: [], pagamentos: [], cidades: [], despesas: [] };
const LOCAL_CACHE_KEY = 'gestao_cache_v1';
const SAVE_DEBOUNCE = 120;
const SYNC_INTERVAL = 3500;
const MAX_SAVE_RETRIES = 4;
const RETRY_ESCALATION = [500, 1500, 4000, 8000];

function readCache() {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.data && parsed.revision != null) return parsed;
  } catch {}
  return null;
}

function writeCache(data, revision) {
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify({ data, revision, ts: Date.now() }));
  } catch {}
}

function clearCache() {
  try { localStorage.removeItem(LOCAL_CACHE_KEY); } catch {}
}

export function StoreProvider({ children }) {
  const [user, setUser] = useState(null);
  const [db, setDb] = useState(BACKUP_INICIAL);
  const [revision, setRevision] = useState(0);
  const [cidadeAtualId, setCidadeAtualId] = useState(() => localStorage.getItem('cidadeAtualId') || '');
  const [syncStatus, setSyncStatus] = useState({ text: '', color: '', saving: false, error: false, offline: false });
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState(false);

  const saveSeqRef = useRef(0);
  const savingRef = useRef(false);
  const saveTimerRef = useRef(null);
  const lastSaveAtRef = useRef(0);
  const saveRetriesRef = useRef(0);
  const pendingPayloadRef = useRef(null);
  const revisionRef = useRef(0);
  const dbRef = useRef(db);
  const syncTimerRef = useRef(null);
  const userRef = useRef(null);
  const failCountRef = useRef(0);
  const onlineRef = useRef(navigator.onLine);

  useEffect(() => { dbRef.current = db; }, [db]);
  useEffect(() => { revisionRef.current = revision; }, [revision]);
  useEffect(() => { userRef.current = user; }, [user]);

  useEffect(() => {
    const goOnline = () => {
      onlineRef.current = true;
      setSyncStatus(s => s.offline ? { text: 'Reconectado', color: 'text-green-400', saving: false, error: false, offline: false } : s);
      if (pendingPayloadRef.current) {
        setTimeout(() => save(), 300);
      }
    };
    const goOffline = () => {
      onlineRef.current = false;
      setSyncStatus({ text: 'Sem internet', color: 'text-amber-400', saving: false, error: false, offline: true });
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => { window.removeEventListener('online', goOnline); window.removeEventListener('offline', goOffline); };
  }, []);

  const setStatus = useCallback((text, color, opts = {}) => {
    setSyncStatus({ text, color, saving: !!opts.saving, error: !!opts.error, offline: !onlineRef.current });
  }, []);

  const chooseCidade = useCallback((id) => {
    setCidadeAtualId(id || '');
    if (id) localStorage.setItem('cidadeAtualId', id);
    else localStorage.removeItem('cidadeAtualId');
  }, []);

  const processLoad = useCallback((x) => {
    let data = x.data && x.data.clientes ? x.data : JSON.parse(JSON.stringify(BACKUP_INICIAL));
    if (!Array.isArray(data.cidades)) data.cidades = [];
    if (!Array.isArray(data.clientes)) data.clientes = [];
    if (!Array.isArray(data.emprestimos)) data.emprestimos = [];
    if (!Array.isArray(data.pagamentos)) data.pagamentos = [];
    if (!Array.isArray(data.despesas)) data.despesas = [];
    data.clientes = uniqueById(data.clientes);
    data.emprestimos = uniqueById(data.emprestimos);
    data.pagamentos = uniqueById(data.pagamentos);
    data.despesas = uniqueById(data.despesas);

    const porMeta = new Map();
    data.pagamentos.filter(ehMeta).forEach(p => {
      try { porMeta.set(String(p.empId), JSON.parse(p.obs || '{}')); } catch {}
    });
    data.pagamentos = data.pagamentos.filter(p => !ehMeta(p));

    const nomes = new Set(data.cidades.map(z => String(z.nome || '').trim().toLowerCase()).filter(Boolean));
    data.clientes.forEach(c => {
      const n = String(c.unidade || '').trim();
      if (!n || nomes.has(n.toLowerCase())) return;
      const id = uid();
      data.cidades.push({ id, nome: n });
      nomes.add(n.toLowerCase());
      c.cidadeId = id;
    });
    data.clientes.forEach(c => { if (!c.cidadeId) c.cidadeId = clienteCidadeId(data.cidades, c); });

    data.emprestimos.forEach(e => {
      const j = porMeta.get(String(e.id));
      if (j) {
        if (j.pasta) e.pasta = j.pasta;
        if (Array.isArray(j.historico)) e.historico = j.historico;
        if (j.parcelasTipo) e.parcelasTipo = j.parcelasTipo;
      }
      if (!Array.isArray(e.parcelas)) e.parcelas = [];
      if (e.pasta !== 'negociado' && e.pasta !== 'complicado') e.pasta = 'ativo';
      if (!Array.isArray(e.historico)) e.historico = [];
    });

    const rev = Number(x.revision || 0);
    setRevision(rev);
    revisionRef.current = rev;
    setDb(data);
    dbRef.current = data;
    writeCache(data, rev);
    failCountRef.current = 0;
    return data;
  }, []);

  const load = useCallback(async () => {
    try {
      const x = await api('/api/data');
      return processLoad(x);
    } catch (e) {
      const cached = readCache();
      if (cached && cached.data) {
        console.warn('Falha ao carregar do servidor, usando cache local:', e.message);
        const data = cached.data;
        setDb(data);
        dbRef.current = data;
        setRevision(cached.revision || 0);
        revisionRef.current = cached.revision || 0;
        setStatus('Usando dados offline', 'text-amber-400', { error: true });
        return data;
      }
      throw e;
    }
  }, [processLoad, setStatus]);

  const buildPayload = useCallback(() => {
    const data = dbRef.current;
    const metas = (data.emprestimos || []).map(e => ({
      id: 'meta_' + String(e.id), empId: String(e.id), parcId: null, valor: 0, data: hoje(), forma: '_META_', tipo: 'emp_meta',
      obs: JSON.stringify({ pasta: (e.pasta === 'negociado' || e.pasta === 'complicado') ? e.pasta : 'ativo', historico: Array.isArray(e.historico) ? e.historico : [], parcelasTipo: e.parcelasTipo || null })
    }));
    const payload = {
      clientes: data.clientes, emprestimos: data.emprestimos,
      pagamentos: uniqueById((data.pagamentos || []).filter(p => !ehMeta(p)).concat(metas)),
      cidades: data.cidades || [], despesas: uniqueById(data.despesas || [])
    };
    return JSON.stringify({ data: payload, revision: revisionRef.current });
  }, []);

  const save = useCallback(() => {
    clearTimeout(saveTimerRef.current);
    pendingPayloadRef.current = buildPayload();
    const seq = ++saveSeqRef.current;
    savingRef.current = true;
    setStatus('Salvando...', 'text-yellow-400', { saving: true });
    setDirty(true);

    saveTimerRef.current = setTimeout(async () => {
      saveTimerRef.current = null;
      try {
        const r = await api('/api/data', { method: 'PUT', body: pendingPayloadRef.current, _noRetry: true });
        if (seq !== saveSeqRef.current) return;
        pendingPayloadRef.current = null;
        setRevision(r.revision);
        revisionRef.current = r.revision;
        lastSaveAtRef.current = Date.now();
        saveRetriesRef.current = 0;
        failCountRef.current = 0;
        setDirty(false);
        writeCache(dbRef.current, r.revision);
        setStatus('Salvo', 'text-green-400');
        setTimeout(() => setSyncStatus(s => s.text === 'Salvo' ? { ...s, text: '', color: '' } : s), 2500);
      } catch (e) {
        if (seq !== saveSeqRef.current) return;
        console.error('ERRO SAVE:', e.message, 'status:', e.status);

        if (String(e.message || '').includes('Outro usuario') || String(e.message || '').includes('Outro usuário')) {
          try {
            await load();
            setStatus('Atualizado por outro usuario', 'text-blue-400');
          } catch {}
          pendingPayloadRef.current = null;
          setDirty(false);
          return;
        }

        if (String(e.message || '').includes('Escolha o sistema')) {
          try {
            const portal = userRef.current?.portal || 'imperatriz';
            await api('/api/escolher-sistema', { method: 'POST', body: JSON.stringify({ portal }) });
            setTimeout(() => { if (seq === saveSeqRef.current) save(); }, 500);
          } catch {}
          return;
        }

        if (e.message === 'AUTH' || e.status === 401) {
          setStatus('Sessao expirada - faca login novamente', 'text-red-400', { error: true });
          pendingPayloadRef.current = null;
          setDirty(false);
          setUser(null);
          return;
        }

        writeCache(dbRef.current, revisionRef.current);
        saveRetriesRef.current++;
        failCountRef.current++;

        if (saveRetriesRef.current <= MAX_SAVE_RETRIES) {
          const delay = RETRY_ESCALATION[saveRetriesRef.current - 1] || 4000;
          setStatus(`Tentando novamente (${saveRetriesRef.current}/${MAX_SAVE_RETRIES})...`, 'text-yellow-400', { saving: true, error: true });
          setTimeout(() => { if (seq === saveSeqRef.current) save(); }, delay);
          return;
        }

        const msg = String(e.message || '').slice(0, 100);
        setStatus('FALHA: ' + msg, 'text-red-400', { error: true });
        alert('FALHA AO SALVAR!\n\nSuas alteracoes NAO foram gravadas no servidor.\nOs dados estao salvos localmente no navegador.\n\nErro: ' + msg + '\n\nTente novamente em alguns instantes.');
      } finally {
        if (seq === saveSeqRef.current) savingRef.current = false;
      }
    }, SAVE_DEBOUNCE);
  }, [buildPayload, load, setStatus]);

  const updateDb = useCallback((updater) => {
    setDb(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      dbRef.current = next;
      return next;
    });
    setTimeout(() => save(), 0);
  }, [save]);

  const startSync = useCallback(() => {
    if (syncTimerRef.current) clearInterval(syncTimerRef.current);
    const poll = async () => {
      if (savingRef.current || saveTimerRef.current || Date.now() - lastSaveAtRef.current < 2500) return;
      if (!onlineRef.current) return;
      try {
        const r = await api('/api/revision', { _noRetry: true, timeout: 8000 });
        const rev = Number(r.revision || 0);
        if (rev !== revisionRef.current && !pendingPayloadRef.current) {
          await load();
        }
        if (failCountRef.current > 0) {
          failCountRef.current = 0;
          setStatus('', '');
        }
      } catch (e) {
        if (e.message === 'AUTH' || e.status === 401) {
          setStatus('Sessao expirada', 'text-red-400', { error: true });
          setUser(null);
          return;
        }
        failCountRef.current++;
        if (failCountRef.current >= 3) {
          setStatus('Conexao instavel', 'text-amber-400', { error: true });
        }
      }
    };
    syncTimerRef.current = setInterval(poll, SYNC_INTERVAL);
    setTimeout(poll, 500);
  }, [load, setStatus]);

  const stopSync = useCallback(() => {
    if (syncTimerRef.current) { clearInterval(syncTimerRef.current); syncTimerRef.current = null; }
  }, []);

  const login = useCallback(async (usuario, senha) => {
    const u = await api('/api/login', { method: 'POST', body: JSON.stringify({ usuario, senha }) });
    setUser(u);
    return u;
  }, []);

  const chooseSystem = useCallback(async (portal) => {
    const u = await api('/api/escolher-sistema', { method: 'POST', body: JSON.stringify({ portal }) });
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(async () => {
    stopSync();
    try { await api('/api/logout', { method: 'POST', body: '{}' }); } catch {}
    clearCache();
    setUser(null);
    setDb(BACKUP_INICIAL);
    setDirty(false);
  }, [stopSync]);

  const initApp = useCallback(async () => {
    setLoading(true);
    try {
      const me = await api('/api/me');
      setUser(me);
      if (!me.sistemaPendente) {
        await load();
        startSync();
      }
    } catch (e) {
      const cached = readCache();
      if (cached && cached.data) {
        console.warn('Init offline, usando cache');
        setDb(cached.data);
        dbRef.current = cached.data;
        setRevision(cached.revision || 0);
        revisionRef.current = cached.revision || 0;
        setStatus('Modo offline - dados do cache', 'text-amber-400', { offline: true });
      } else {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, [load, startSync, setStatus]);

  const enterApp = useCallback(async () => {
    setLoading(true);
    try {
      await load();
      startSync();
    } finally {
      setLoading(false);
    }
  }, [load, startSync]);

  const scopedData = useCallback((cid) => {
    const id = cid || cidadeAtualId;
    if (!id) return { clientes: db.clientes, emprestimos: db.emprestimos, pagamentos: db.pagamentos };
    const clientes = db.clientes.filter(c => clienteCidadeId(db.cidades, c) === id);
    const ids = new Set(clientes.map(c => String(c.id)));
    const emprestimos = db.emprestimos.filter(e => ids.has(String(e.clienteId)));
    const eids = new Set(emprestimos.map(e => String(e.id)));
    const pagamentos = db.pagamentos.filter(p => eids.has(String(p.empId)));
    return { clientes, emprestimos, pagamentos };
  }, [db, cidadeAtualId]);

  useEffect(() => {
    const handler = (ev) => {
      if (!pendingPayloadRef.current && !saveTimerRef.current && !savingRef.current) return;
      const payload = pendingPayloadRef.current || buildPayload();
      try {
        navigator.sendBeacon('/api/data?_method=PUT', new Blob([payload], { type: 'application/json' }));
      } catch {}
      try {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', '/api/data', false);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(payload);
      } catch {}
      writeCache(dbRef.current, revisionRef.current);
      ev.preventDefault();
      ev.returnValue = 'Suas alteracoes ainda estao sendo salvas.';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [buildPayload]);

  useEffect(() => {
    const onVisChange = () => {
      if (document.visibilityState === 'visible' && userRef.current && !savingRef.current) {
        load().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, [load]);

  const value = {
    user, setUser, db, setDb: updateDb, revision, cidadeAtualId, chooseCidade, syncStatus, dirty,
    loading, login, chooseSystem, logout, initApp, enterApp, load, save, scopedData, startSync, stopSync
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  return useContext(StoreContext);
}
