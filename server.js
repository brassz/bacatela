'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const db = require('./lib/db');
const evo = require('./lib/evolution');
const automacao = require('./lib/automacao');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const MIME_OK = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']);
const CAMPOS_ARQ = new Set(['rg_frente', 'rg_verso', 'cpf_foto', 'comprovante_endereco', 'ctps_identificacao', 'ctps_historico']);
const SESSION_SECRET = process.env.SESSION_SECRET || process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE || 'gestaoemprestimosalex';
const IS_PROD = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
const SESSION_HOURS = 12;
const ON_VERCEL = Boolean(process.env.VERCEL);

function signSession(user, expira) {
  const payload = Buffer.from(JSON.stringify({ user, expira })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return payload + '.' + sig;
}
function parseSessionToken(token) {
  try {
    const i = String(token).lastIndexOf('.');
    if (i < 1) return null;
    const payload = token.slice(0, i);
    const sig = token.slice(i + 1);
    const expect = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expect);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data || !data.user || Number(data.expira) < Date.now()) return null;
    return data;
  } catch { return null; }
}

function hashSenha(senha, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(senha), salt, 64).toString('hex');
  return { salt, hash };
}
function senhaConfere(senha, rec) {
  try {
    const hash = crypto.scryptSync(String(senha), rec.salt, 64);
    const salvo = Buffer.from(rec.hash, 'hex');
    return hash.length === salvo.length && crypto.timingSafeEqual(hash, salvo);
  } catch { return false; }
}

const loginAttempts = new Map();

function json(res, status, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

async function readBody(req, limit = 5 * 1024 * 1024) {
  if (req.body != null) {
    if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString('utf8') || '{}');
    if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
    if (typeof req.body === 'object') return req.body;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('BODY_TOO_LARGE');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

function cookieMap(req) {
  const out = {};
  String(req.headers.cookie || '').split(';').forEach(part => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

function getSession(req) {
  const token = cookieMap(req).sessao;
  if (!token) return null;
  const s = parseSessionToken(token);
  if (!s) return null;
  return { token, user: s.user, expira: s.expira };
}

async function resolveSession(req) {
  const session = getSession(req);
  if (!session) return null;
  const users = await db.readUsers();
  const u = users.find(x => x.id === session.user.id);
  if (!u || u.ativo === false) return null;
  const fresh = safeUser(u);
  if (session.user.portal) fresh.portal = session.user.portal;
  if (session.user.sistemaPendente) fresh.sistemaPendente = session.user.sistemaPendente;
  session.user = fresh;
  return session;
}

function safeUser(u) {
  return {
    id: u.id,
    usuario: u.usuario,
    nome: u.nome,
    papel: u.papel,
    ativo: u.ativo !== false,
    cidadesIds: Array.isArray(u.cidadesIds) ? u.cidadesIds.map(String) : null
  };
}
function uniqueById(arr) {
  const m = new Map();
  for (const x of arr || []) {
    if (!x || x.id == null || x.id === '') continue;
    m.set(String(x.id), Object.assign({}, x, { id: String(x.id) }));
  }
  return Array.from(m.values());
}
function erroMigracaoCidadesIds() {
  return 'Coluna cidades_ids ausente no Supabase. No SQL Editor execute: ALTER TABLE public.gestaoemprestimosalex_users ADD COLUMN IF NOT EXISTS cidades_ids JSONB DEFAULT NULL; NOTIFY pgrst, \'reload schema\';';
}
function normalizarCidadesIds(raw) {
  if (!Array.isArray(raw)) return null;
  const ids = [...new Set(raw.map(x => String(x || '').trim()).filter(Boolean))];
  return ids.length ? ids : null;
}
function usuarioTemCidadesRestritas(user) {
  return Boolean(user && Array.isArray(user.cidadesIds) && user.cidadesIds.length);
}
function filtrarDadosPorCidades(data, cidadesIds) {
  const ids = new Set((cidadesIds || []).map(String));
  const cidades = (data.cidades || []).filter(z => ids.has(String(z.id)));
  const clientes = (data.clientes || []).filter(c => {
    if (c.cidadeId && ids.has(String(c.cidadeId))) return true;
    const porNome = cidades.find(z => z.nome === c.unidade || z.nome === c.cidade);
    return Boolean(porNome);
  });
  const idsCli = new Set(clientes.map(c => String(c.id)));
  const emprestimos = (data.emprestimos || []).filter(e => idsCli.has(String(e.clienteId)));
  const eids = new Set(emprestimos.map(e => String(e.id)));
  const pagamentos = (data.pagamentos || []).filter(p => eids.has(String(p.empId)));
  const despesas = (data.despesas || []).filter(d => !d.cidadeId || ids.has(String(d.cidadeId)));
  return { clientes, emprestimos, pagamentos, cidades, despesas };
}
function mesclarDadosPorCidades(atual, recebido, cidadesIds) {
  const ids = new Set((cidadesIds || []).map(String));
  const outrosCli = (atual.clientes || []).filter(c => {
    if (c.cidadeId && ids.has(String(c.cidadeId))) return false;
    const porNome = (atual.cidades || []).find(z => ids.has(String(z.id)) && (z.nome === c.unidade || z.nome === c.cidade));
    return !porNome;
  });
  const idsOutrosCli = new Set(outrosCli.map(c => String(c.id)));
  const cliEscopo = uniqueById(recebido.clientes || []).filter(c => !idsOutrosCli.has(String(c.id)));
  const clientes = uniqueById(outrosCli.concat(cliEscopo));
  const idsEscopoCli = new Set(cliEscopo.map(c => String(c.id)));
  const outrosEmp = (atual.emprestimos || []).filter(e => idsOutrosCli.has(String(e.clienteId)));
  const empEscopo = uniqueById(recebido.emprestimos || []).filter(e => idsEscopoCli.has(String(e.clienteId)));
  const emprestimos = uniqueById(outrosEmp.concat(empEscopo));
  const idsOutrosEmp = new Set(outrosEmp.map(e => String(e.id)));
  const outrosPag = (atual.pagamentos || []).filter(p => idsOutrosEmp.has(String(p.empId)));
  const pagEscopo = uniqueById(recebido.pagamentos || []).filter(p => !idsOutrosEmp.has(String(p.empId)));
  const pagamentos = uniqueById(outrosPag.concat(pagEscopo));
  const outrasDesp = (atual.despesas || []).filter(d => d.cidadeId && !ids.has(String(d.cidadeId)));
  const despEscopo = uniqueById(recebido.despesas || []).filter(d => !d.cidadeId || ids.has(String(d.cidadeId)));
  const despesas = uniqueById(outrasDesp.concat(despEscopo));
  return { clientes, emprestimos, pagamentos, cidades: atual.cidades || [], despesas };
}
function podeGerenciarAcessos(user) { return user && (user.papel === 'admin' || user.papel === 'socio') && !ehPortalFranca(user); }
function podeUsarAutomacao(user) { return Boolean(user && !ehPortalFranca(user)); }
function podeConectarWhatsApp(user) { return podeGerenciarAcessos(user) || String(user && user.usuario || '').toLowerCase() === 'alex'; }
const FRANCA_LOGIN_IDS = new Set([
  '7d3ed049-067a-4013-ae90-48bc55ca9cdb',
  '07f8eab9-2122-47df-88d2-bd12b5739c51'
]);
/** Somente admin e alex escolhem entre Franca Privado e os demais sistemas. */
function podeEscolherSistema(u) {
  const user = String(u && u.usuario || '').toLowerCase();
  return user === 'admin' || user === 'alex';
}
function podePortalFranca(u) {
  return Boolean(u && (podeEscolherSistema(u) || FRANCA_LOGIN_IDS.has(String(u.id))));
}
function ehPortalFranca(user) {
  return Boolean(user && user.portal === 'franca');
}
function cookieSessao(token, maxAgeSec) {
  return `sessao=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}${IS_PROD ? '; Secure' : ''}`;
}
function cidadeFranca(cidades) {
  return (cidades || []).find(z => String(z.nome || '').toLowerCase().includes('franca')) || null;
}
function clienteNaFranca(c, fid) {
  if (fid && String(c.cidadeId || '') === String(fid)) return true;
  return /franca/i.test(String(c.unidade || c.cidade || ''));
}
function filtrarDadosFranca(data) {
  const z = cidadeFranca(data.cidades);
  const fid = z ? String(z.id) : '';
  const clientes = (data.clientes || []).filter(c => clienteNaFranca(c, fid));
  const ids = new Set(clientes.map(c => String(c.id)));
  const emprestimos = (data.emprestimos || []).filter(e => ids.has(String(e.clienteId)));
  const eids = new Set(emprestimos.map(e => String(e.id)));
  const pagamentos = (data.pagamentos || []).filter(p => eids.has(String(p.empId)));
  return {
    clientes,
    emprestimos,
    pagamentos,
    cidades: z ? [z] : []
  };
}
function mesclarDadosFranca(atual, recebido) {
  const z = cidadeFranca(atual.cidades);
  const fid = z ? String(z.id) : '';
  const outrosCli = (atual.clientes || []).filter(c => !clienteNaFranca(c, fid));
  const idsOutrosCli = new Set(outrosCli.map(c => String(c.id)));
  const cliFranca = uniqueById(recebido.clientes || []).filter(c => !idsOutrosCli.has(String(c.id))).map(c => ({
    ...c,
    cidadeId: fid || c.cidadeId,
    unidade: z ? z.nome : (c.unidade || 'Franca')
  }));
  const clientes = uniqueById(outrosCli.concat(cliFranca));
  const idsFrancaCli = new Set(cliFranca.map(c => String(c.id)));
  const outrosEmp = (atual.emprestimos || []).filter(e => idsOutrosCli.has(String(e.clienteId)));
  const empFranca = uniqueById(recebido.emprestimos || []).filter(e => idsFrancaCli.has(String(e.clienteId)));
  const emprestimos = uniqueById(outrosEmp.concat(empFranca));
  const idsOutrosEmp = new Set(outrosEmp.map(e => String(e.id)));
  const outrosPag = (atual.pagamentos || []).filter(p => idsOutrosEmp.has(String(p.empId)));
  const pagFranca = uniqueById(recebido.pagamentos || []).filter(p => !idsOutrosEmp.has(String(p.empId)));
  const pagamentos = uniqueById(outrosPag.concat(pagFranca));
  return { clientes, emprestimos, pagamentos, cidades: atual.cidades || [], despesas: atual.despesas || [] };
}
function timingEqual(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

function indexOfBuf(buf, needle, from) {
  return buf.indexOf(needle, from);
}
function parseMultipart(req, limit = ON_VERCEL ? 4 * 1024 * 1024 : 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const ct = String(req.headers['content-type'] || '');
    const bm = ct.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
    if (!bm) return reject(new Error('NO_BOUNDARY'));
    const delim = Buffer.from('--' + (bm[1] || bm[2]).trim());
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > limit) {
        req.destroy();
        reject(new Error('BODY_TOO_LARGE'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('error', reject);
    req.on('end', () => {
      try {
        const buf = Buffer.concat(chunks);
        const fields = {};
        const files = [];
        let start = indexOfBuf(buf, delim, 0);
        if (start < 0) throw new Error('BAD_MULTIPART');
        start += delim.length;
        while (start < buf.length) {
          if (buf[start] === 0x2d && buf[start + 1] === 0x2d) break;
          if (buf[start] === 0x0d) start++;
          if (buf[start] === 0x0a) start++;
          const headerEnd = indexOfBuf(buf, Buffer.from('\r\n\r\n'), start);
          if (headerEnd < 0) break;
          const header = buf.slice(start, headerEnd).toString('utf8');
          const next = indexOfBuf(buf, delim, headerEnd + 4);
          if (next < 0) break;
          const body = buf.slice(headerEnd + 4, next - 2);
          const nameM = header.match(/name="([^"]+)"/i);
          const fileM = header.match(/filename="([^"]*)"/i);
          const mimeM = header.match(/Content-Type:\s*([^\r\n]+)/i);
          if (nameM) {
            if (fileM && fileM[1]) {
              files.push({
                campo: nameM[1],
                nome: path.basename(fileM[1].replace(/\\/g, '/')),
                mime: (mimeM && mimeM[1].trim().toLowerCase()) || 'application/octet-stream',
                data: body
              });
            } else {
              fields[nameM[1]] = body.toString('utf8');
            }
          }
          start = next + delim.length;
        }
        resolve({ fields, files });
      } catch (e) { reject(e); }
    });
  });
}
function extDeMime(mime, nome) {
  const e = path.extname(nome || '').toLowerCase();
  if (e && ['.jpg', '.jpeg', '.png', '.webp', '.pdf', '.heic', '.heif'].includes(e)) return e;
  if (mime.includes('png')) return '.png';
  if (mime.includes('webp')) return '.webp';
  if (mime.includes('pdf')) return '.pdf';
  if (mime.includes('heic') || mime.includes('heif')) return '.heic';
  return '.jpg';
}
function publicCadastro(item) {
  return {
    id: item.id,
    criadoEm: item.criadoEm,
    nome: item.nome,
    telefone: item.telefone,
    endereco: item.endereco,
    cpf: item.cpf,
    rg: item.rg,
    status: item.status,
    observacao: item.observacao || '',
    clienteId: item.clienteId || null,
    arquivos: (item.arquivos || []).map(a => ({ id: a.id, campo: a.campo, nome: a.nome, mime: a.mime }))
  };
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function processarCobrancaAutomatica() {
  const cfg = automacao.ler();
  if (!cfg.ativo) return { ok: true, enviados: 0, motivo: 'desligada' };
  const hoje = automacao.hojeISO();
  if (hoje < String(cfg.dataInicio || '') || hoje > String(cfg.dataFim || '')) {
    return { ok: true, enviados: 0, motivo: 'fora_periodo' };
  }
  const st = await evo.status();
  if (!st.conectado) return { ok: false, enviados: 0, motivo: 'desconectado' };
  const atual = await db.readDb();
  const lista = automacao.candidatos(atual.data || {}, cfg);
  let enviados = 0;
  let falhas = 0;
  for (const item of lista) {
    if (automacao.enviadoHoje(item.empId)) continue;
    try {
      await evo.enviarTexto(item.telefone, item.texto);
      automacao.registrarEnvio({ ok: true, cliente: item.cliente, telefone: item.telefone, empId: item.empId });
      enviados += 1;
      await sleep(1500);
    } catch (e) {
      falhas += 1;
      automacao.registrarEnvio({ ok: false, cliente: item.cliente, telefone: item.telefone, empId: item.empId, erro: e.message || 'Falha no envio' });
    }
  }
  const depois = automacao.ler();
  automacao.salvar({ ...depois, ultimaExecucao: new Date().toISOString() });
  return { ok: true, enviados, falhas, total: lista.length };
}

let autoTimer = null;
function iniciarLoopAutomacao() {
  if (ON_VERCEL || autoTimer) return;
  autoTimer = setInterval(() => {
    const cfg = automacao.ler();
    if (!cfg.ativo) return;
    processarCobrancaAutomatica().catch(err => console.error('automacao', err.message || err));
  }, 5 * 60 * 1000);
}

function securityHeaders() {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'self'; frame-ancestors 'none'"
  };
}

function serveStatic(req, res) {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath === '/favicon.ico') {
    res.writeHead(204, securityHeaders());
    return res.end();
  }
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR)) return json(res, 403, { erro: 'Acesso negado' });
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return json(res, 404, { erro: 'Não encontrado' });
    const ext = path.extname(file).toLowerCase();
    const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };
    res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream', ...securityHeaders() });
    fs.createReadStream(file).pipe(res);
  });
}

async function handleApi(req, res) {
  const route = (req.url || '').split('?')[0];
  const ip = req.socket.remoteAddress || 'ip';

  if (route === '/api/cadastro' && req.method === 'POST') {
    try {
      const { fields, files } = await parseMultipart(req);
      const nome = String(fields.nome || '').trim();
      const telefone = String(fields.telefone || '').trim();
      const endereco = String(fields.endereco || '').trim();
      const cpf = String(fields.cpf || '').trim();
      const rg = String(fields.rg || '').trim();
      if (nome.length < 2 || !telefone || !endereco || !cpf || !rg) {
        return json(res, 400, { erro: 'Preencha nome, WhatsApp, endereço, CPF e RG.' });
      }
      if (String(fields.consentimento || '') !== 'on' && String(fields.consentimento || '') !== 'true') {
        return json(res, 400, { erro: 'É necessário autorizar o uso dos dados.' });
      }
      const validos = files.filter(f => CAMPOS_ARQ.has(f.campo) && f.data.length > 0);
      if (!validos.some(f => f.campo === 'rg_frente') || !validos.some(f => f.campo === 'comprovante_endereco')) {
        return json(res, 400, { erro: 'Anexe RG (frente) e comprovante de endereço.' });
      }
      for (const f of validos) {
        if (f.data.length > 8 * 1024 * 1024) return json(res, 413, { erro: 'Um dos arquivos ultrapassa 8 MB.' });
        if (!MIME_OK.has(f.mime) && !/\.(jpe?g|png|webp|pdf|heic|heif)$/i.test(f.nome)) {
          return json(res, 400, { erro: 'Envie somente imagens ou PDF.' });
        }
      }
      const id = crypto.randomUUID();
      const arquivos = validos.map((f, i) => {
        const arqId = crypto.randomUUID();
        const ext = extDeMime(f.mime, f.nome);
        const stored = `${String(i).padStart(2, '0')}_${f.campo}${ext}`;
        return { id: arqId, campo: f.campo, nome: f.nome, mime: f.mime, arquivo: stored, data: f.data };
      });
      const item = {
        id, criadoEm: new Date().toISOString(), nome, telefone, endereco, cpf, rg,
        status: 'pendente', observacao: '', arquivos: []
      };
      await db.insertVerif(item, arquivos);
      return json(res, 201, { ok: true, id });
    } catch (e) {
      if (e.message === 'BODY_TOO_LARGE') return json(res, 413, { erro: 'Arquivos muito grandes.' });
      return json(res, 400, { erro: 'Não foi possível enviar o cadastro.' });
    }
  }

  if (route === '/api/login' && req.method === 'POST') {
    const a = loginAttempts.get(ip) || { n: 0, desde: Date.now() };
    if (Date.now() - a.desde > 15 * 60 * 1000) { a.n = 0; a.desde = Date.now(); }
    if (a.n >= 20) return json(res, 429, { erro: 'Muitas tentativas. Tente novamente mais tarde.' });
    try {
      const body = await readBody(req, 50 * 1024);
      const u = (await db.readUsers()).find(x => String(x.usuario || '').toLowerCase() === String(body.usuario || '').trim().toLowerCase() && x.ativo !== false);
      if (!u || !senhaConfere(String(body.senha || ''), u)) {
        a.n += 1; loginAttempts.set(ip, a);
        return json(res, 401, { erro: 'Usuário ou senha inválidos.' });
      }
      loginAttempts.delete(ip);
      if (String(body.portal || '') === 'franca' && !podePortalFranca(u)) {
        a.n += 1; loginAttempts.set(ip, a);
        return json(res, 401, { erro: 'Usuário ou senha inválidos.' });
      }
      const user = String(body.portal || '') === 'franca'
        ? Object.assign({}, safeUser(u), { portal: 'franca' })
        : Object.assign({}, safeUser(u), podeEscolherSistema(u) ? { sistemaPendente: true } : {});
      const expira = Date.now() + SESSION_HOURS * 3600 * 1000;
      const token = signSession(user, expira);
      return json(res, 200, user, { 'Set-Cookie': cookieSessao(token, SESSION_HOURS * 3600) });
    } catch (e) {
      console.error('login', e);
      return json(res, 400, { erro: 'Dados inválidos.' });
    }
  }

  const session = await resolveSession(req);
  if (!session) return json(res, 401, { erro: 'Sessão encerrada.' });

  if (route === '/api/me' && req.method === 'GET') return json(res, 200, session.user);
  if (route === '/api/escolher-sistema' && req.method === 'POST') {
    if (!podeEscolherSistema(session.user)) return json(res, 403, { erro: 'Sem permissão para escolher o sistema.' });
    try {
      const body = await readBody(req, 50 * 1024);
      const portal = String(body.portal || '').trim().toLowerCase();
      if (portal === 'franca') {
        if (!podePortalFranca(session.user)) return json(res, 403, { erro: 'Sem permissão para Franca Privado.' });
        const user = Object.assign({}, safeUser(session.user), { portal: 'franca' });
        const token = signSession(user, session.expira);
        return json(res, 200, user, { 'Set-Cookie': cookieSessao(token, Math.max(0, Math.floor((session.expira - Date.now()) / 1000))) });
      }
      if (portal === '' || portal === 'imperatriz' || portal === 'outros') {
        const user = safeUser(session.user);
        const token = signSession(user, session.expira);
        return json(res, 200, user, { 'Set-Cookie': cookieSessao(token, Math.max(0, Math.floor((session.expira - Date.now()) / 1000))) });
      }
      return json(res, 400, { erro: 'Sistema inválido.' });
    } catch (e) {
      return json(res, 400, { erro: 'Não foi possível escolher o sistema.' });
    }
  }
  if (route === '/api/revision' && req.method === 'GET') {
    try {
      return json(res, 200, { revision: await db.readRevision() });
    } catch (e) {
      return json(res, 500, { erro: e.message || 'Falha ao ler revisão.' });
    }
  }
  if (route === '/api/logout' && req.method === 'POST') {
    return json(res, 200, { ok: true }, { 'Set-Cookie': 'sessao=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0' });
  }
  if (route === '/api/automacao/status' && req.method === 'GET') {
    if (!podeUsarAutomacao(session.user)) return json(res, 403, { erro: 'Sem permissão.' });
    try {
      const st = await evo.status();
      const cfg = automacao.ler();
      return json(res, 200, {
        ...st,
        podeConectar: podeConectarWhatsApp(session.user),
        campanha: {
          ativo: cfg.ativo,
          pastas: cfg.pastas,
          dataInicio: cfg.dataInicio,
          dataFim: cfg.dataFim,
          soVencidos: cfg.soVencidos,
          intervaloMinutos: cfg.intervaloMinutos,
          ultimaExecucao: cfg.ultimaExecucao
        },
        log: (cfg.log || []).slice(0, 40)
      });
    } catch (e) {
      return json(res, 500, { erro: e.message || 'Falha ao consultar o WhatsApp.' });
    }
  }
  if (route === '/api/automacao/qr' && req.method === 'GET') {
    if (!podeConectarWhatsApp(session.user)) return json(res, 403, { erro: 'Somente administrador e sócio podem conectar o WhatsApp.' });
    try {
      return json(res, 200, await evo.qrcode());
    } catch (e) {
      return json(res, 500, { erro: e.message || 'Não foi possível gerar o QR Code.' });
    }
  }
  if (route === '/api/automacao/desconectar' && req.method === 'POST') {
    if (!podeConectarWhatsApp(session.user)) return json(res, 403, { erro: 'Somente administrador e sócio podem desconectar o WhatsApp.' });
    try {
      return json(res, 200, await evo.desconectar());
    } catch (e) {
      return json(res, 500, { erro: e.message || 'Não foi possível desconectar.' });
    }
  }
  if (route === '/api/automacao/enviar' && req.method === 'POST') {
    if (!podeUsarAutomacao(session.user)) return json(res, 403, { erro: 'Sem permissão.' });
    try {
      const body = await readBody(req, 80 * 1024);
      try {
        const r = await evo.enviarTexto(body.numero || body.telefone, body.texto);
        automacao.registrarEnvio({
          ok: true,
          cliente: body.cliente || body.clienteNome || '',
          telefone: r.numero,
          empId: body.empId || ''
        });
        return json(res, 200, r);
      } catch (e) {
        automacao.registrarEnvio({
          ok: false,
          cliente: body.cliente || body.clienteNome || '',
          telefone: String(body.numero || body.telefone || ''),
          empId: body.empId || '',
          erro: e.message || 'Falha no envio'
        });
        return json(res, e.status === 400 ? 400 : 500, { erro: e.message || 'Não foi possível enviar a cobrança.' });
      }
    } catch (e) {
      return json(res, 400, { erro: e.message || 'Não foi possível enviar a cobrança.' });
    }
  }
  if (route === '/api/automacao/campanha' && req.method === 'PUT') {
    if (!podeConectarWhatsApp(session.user)) return json(res, 403, { erro: 'Somente administrador e sócio podem alterar a campanha automática.' });
    try {
      const body = await readBody(req, 50 * 1024);
      const atual = automacao.ler();
      const pastas = Array.isArray(body.pastas) ? body.pastas.filter(p => p === 'ativo' || p === 'negociado' || p === 'complicado') : atual.pastas;
      const salvo = automacao.salvar({
        ...atual,
        ativo: Boolean(body.ativo),
        pastas: pastas.length ? pastas : ['ativo'],
        dataInicio: String(body.dataInicio || atual.dataInicio).slice(0, 10),
        dataFim: String(body.dataFim || atual.dataFim).slice(0, 10),
        soVencidos: body.soVencidos !== false,
        intervaloMinutos: Math.max(30, Math.min(1440, Number(body.intervaloMinutos) || atual.intervaloMinutos || 180))
      });
      return json(res, 200, {
        ativo: salvo.ativo,
        pastas: salvo.pastas,
        dataInicio: salvo.dataInicio,
        dataFim: salvo.dataFim,
        soVencidos: salvo.soVencidos,
        intervaloMinutos: salvo.intervaloMinutos,
        ultimaExecucao: salvo.ultimaExecucao
      });
    } catch (e) {
      return json(res, 400, { erro: e.message || 'Não foi possível salvar a campanha.' });
    }
  }
  if (route === '/api/automacao/tick' && req.method === 'POST') {
    if (!podeConectarWhatsApp(session.user)) return json(res, 403, { erro: 'Sem permissão.' });
    try {
      return json(res, 200, await processarCobrancaAutomatica());
    } catch (e) {
      return json(res, 500, { erro: e.message || 'Falha ao processar a cobrança automática.' });
    }
  }
  if (session.user.sistemaPendente && !session.user.portal) {
    return json(res, 403, { erro: 'Escolha o sistema para continuar.' });
  }
  if (route === '/api/usuarios' && req.method === 'GET') {
    if (!podeGerenciarAcessos(session.user)) return json(res, 403, { erro: 'Somente administrador e sócio podem gerenciar acessos.' });
    return json(res, 200, (await db.readUsers()).map(safeUser));
  }
  if (route === '/api/usuarios' && req.method === 'POST') {
    if (!podeGerenciarAcessos(session.user)) return json(res, 403, { erro: 'Somente administrador e sócio podem adicionar usuários.' });
    try {
      const body = await readBody(req, 50 * 1024);
      const usuario = String(body.usuario || '').trim().toLowerCase();
      const nome = String(body.nome || '').trim();
      const senha = String(body.senha || '');
      if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return json(res, 400, { erro: 'Usuário deve ter 3 a 30 caracteres: letras, números, ponto, traço ou sublinhado.' });
      if (nome.length < 2) return json(res, 400, { erro: 'Informe o nome do usuário.' });
      if (senha.length < 8) return json(res, 400, { erro: 'A senha deve ter pelo menos 8 caracteres.' });
      const cidadesIds = db.hasCidadesIds() ? normalizarCidadesIds(body.cidadesIds) : null;
      if (db.hasCidadesIds() && (!cidadesIds || !cidadesIds.length)) return json(res, 400, { erro: 'Selecione ao menos uma cidade de acesso.' });
      const arr = await db.readUsers();
      if (arr.some(x => x.usuario.toLowerCase() === usuario)) return json(res, 409, { erro: 'Este usuário já existe.' });
      const cred = hashSenha(senha);
      const papel = body.papel === 'funcionario' ? 'funcionario' : 'socio';
      const novo = { id: crypto.randomUUID(), usuario, nome, papel, ativo: true, criadoEm: new Date().toISOString(), cidadesIds, ...cred };
      arr.push(novo); await db.writeUsers(arr);
      return json(res, 201, safeUser(novo));
    } catch (e) {
      console.error('criar usuario', e);
      if (/cidades_ids|42703|cidades_ids_missing/i.test(String(e.message || e.code || ''))) {
        return json(res, 500, { erro: erroMigracaoCidadesIds() });
      }
      return json(res, 400, { erro: 'Não foi possível criar o sócio.' });
    }
  }
  if (route.startsWith('/api/usuarios/') && req.method === 'PUT') {
    if (!podeGerenciarAcessos(session.user)) return json(res, 403, { erro: 'Somente administrador e sócio podem alterar usuários.' });
    try {
      const id = decodeURIComponent(route.split('/').pop());
      const body = await readBody(req, 50 * 1024);
      const arr = await db.readUsers(); const u = arr.find(x => x.id === id);
      if (!u) return json(res, 404, { erro: 'Usuário não encontrado.' });
      if (u.papel === 'admin' && session.user.papel !== 'admin') return json(res, 403, { erro: 'O administrador principal não pode ser alterado.' });
      if (u.papel === 'admin' && body.ativo === false) return json(res, 400, { erro: 'O administrador principal não pode ser desativado.' });
      const patch = {};
      if (typeof body.nome === 'string' && body.nome.trim().length >= 2) patch.nome = body.nome.trim();
      if (typeof body.usuario === 'string' && body.usuario.trim()) {
        const usuario = body.usuario.trim().toLowerCase();
        if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return json(res, 400, { erro: 'Usuário deve ter 3 a 30 caracteres: letras, números, ponto, traço ou sublinhado.' });
        if (arr.some(x => x.id !== u.id && x.usuario.toLowerCase() === usuario)) return json(res, 409, { erro: 'Este usuário já existe.' });
        patch.usuario = usuario;
      }
      if (body.papel === 'funcionario' || body.papel === 'socio') {
        if (u.papel === 'admin') return json(res, 400, { erro: 'O tipo de acesso do administrador não pode ser alterado.' });
        patch.papel = body.papel;
      }
      if (typeof body.ativo === 'boolean') patch.ativo = body.ativo;
      if (typeof body.senha === 'string' && body.senha) {
        if (body.senha.length < 8) return json(res, 400, { erro: 'A nova senha deve ter pelo menos 8 caracteres.' });
        Object.assign(patch, hashSenha(body.senha));
      }
      if (body.cidadesIds !== undefined && u.papel !== 'admin') {
        if (!db.hasCidadesIds()) return json(res, 500, { erro: erroMigracaoCidadesIds() });
        const cidadesIds = normalizarCidadesIds(body.cidadesIds);
        if (!cidadesIds || !cidadesIds.length) return json(res, 400, { erro: 'Selecione ao menos uma cidade de acesso.' });
        patch.cidadesIds = cidadesIds;
      }
      const updated = await db.updateUser(id, patch);
      if (!updated) return json(res, 404, { erro: 'Usuário não encontrado.' });
      return json(res, 200, safeUser(updated));
    } catch (e) {
      console.error('alterar usuario', e);
      if (/cidades_ids|42703|cidades_ids_missing/i.test(String(e.message || e.code || ''))) {
        return json(res, 500, { erro: erroMigracaoCidadesIds() });
      }
      return json(res, 400, { erro: 'Não foi possível alterar o usuário.' });
    }
  }

  if (route === '/api/data' && req.method === 'GET') {
    try {
      const atual = await db.readDb();
      if (ehPortalFranca(session.user)) {
        return json(res, 200, { revision: atual.revision, data: filtrarDadosFranca(atual.data || {}) });
      }
      if (usuarioTemCidadesRestritas(session.user)) {
        return json(res, 200, { revision: atual.revision, data: filtrarDadosPorCidades(atual.data || {}, session.user.cidadesIds) });
      }
      if (session.user.papel === 'funcionario') {
        return json(res, 200, { revision: atual.revision, data: { clientes: atual.data.clientes, emprestimos: atual.data.emprestimos || [], pagamentos: atual.data.pagamentos || [], cidades: atual.data.cidades || [], despesas: atual.data.despesas || [] } });
      }
      return json(res, 200, atual);
    } catch (e) {
      console.error('GET /api/data', e);
      return json(res, 500, { erro: 'Falha ao ler os dados no banco.', detalhe: e.message || String(e) });
    }
  }
  if (route === '/api/data' && (req.method === 'PUT' || (req.method === 'POST' && (req.url||'').includes('_method=PUT')))) {
    try {
      const body = await readBody(req);
      const data = body.data;
      console.log('PUT /api/data usuario=%s papel=%s rev_enviada=%s', session.user.usuario, session.user.papel, body.revision);
      if (!data || !Array.isArray(data.clientes) || !Array.isArray(data.emprestimos) || !Array.isArray(data.pagamentos)) return json(res, 400, { erro: 'Banco inválido.' });
      data.clientes = uniqueById(data.clientes);
      data.emprestimos = uniqueById(data.emprestimos);
      data.pagamentos = uniqueById(data.pagamentos);
      if (Array.isArray(data.cidades)) data.cidades = uniqueById(data.cidades);
      if (Array.isArray(data.despesas)) data.despesas = uniqueById(data.despesas);
      const atual = await db.readDb();
      if (!Array.isArray(data.cidades)) data.cidades = atual.data.cidades || [];
      if (!Array.isArray(data.despesas)) data.despesas = atual.data.despesas || [];
      if (Number(body.revision) !== Number(atual.revision)) return json(res, 409, { erro: 'Outro usuário alterou os dados. Atualize a página antes de salvar.' });
      let dadosSalvar = data;
      if (ehPortalFranca(session.user)) {
        dadosSalvar = mesclarDadosFranca(atual.data || {}, data);
      } else if (usuarioTemCidadesRestritas(session.user)) {
        dadosSalvar = mesclarDadosPorCidades(atual.data || {}, data, session.user.cidadesIds);
      } else if (session.user.papel === 'funcionario') {
        const idsAtuais = new Set(atual.data.clientes.map(c => String(c.id)));
        const existentesBody = data.clientes.filter(c => idsAtuais.has(String(c.id)));
        if (existentesBody.length !== atual.data.clientes.length) return json(res, 403, { erro: 'Funcionário não pode excluir clientes.' });
        const porId = new Map(data.clientes.map(c => [String(c.id), c]));
        const novos = data.clientes.filter(c => !idsAtuais.has(String(c.id))).map(c => ({ ...c, responsavel: session.user.nome || session.user.usuario, usuarioResponsavel: session.user.usuario, papelResponsavel: 'funcionario' }));
        const clientesFinais = atual.data.clientes.map(antigo => {
          const recebido = porId.get(String(antigo.id));
          if (!recebido) return antigo;
          return { ...recebido, id: antigo.id, responsavel: antigo.responsavel, usuarioResponsavel: antigo.usuarioResponsavel, papelResponsavel: antigo.papelResponsavel, criadoEm: antigo.criadoEm, criadoHora: antigo.criadoHora, cidadeId: antigo.cidadeId, unidade: antigo.unidade };
        }).concat(novos);
        const idsEmp = new Set((atual.data.emprestimos || []).map(e => String(e.id)));
        const empBody = uniqueById(data.emprestimos);
        const empPorId = new Map(empBody.map(e => [String(e.id), e]));
        const novosEmp = empBody.filter(e => !idsEmp.has(String(e.id)));
        const idsClientes = new Set(clientesFinais.map(c => String(c.id)));
        if (novosEmp.some(e => !idsClientes.has(String(e.clienteId)))) return json(res, 400, { erro: 'Empréstimo sem cliente válido.' });
        const idsEmpBody = new Set(empBody.map(e => String(e.id)));
        const emprestimosFinais = uniqueById(
          (atual.data.emprestimos || [])
            .filter(antigo => idsEmpBody.has(String(antigo.id)))
            .map(antigo => empPorId.get(String(antigo.id)) || antigo)
            .concat(novosEmp)
        );
        const idsPag = new Set((atual.data.pagamentos || []).map(p => p.id));
        const pagBody = Array.isArray(data.pagamentos) ? data.pagamentos : [];
        const pagPorId = new Map(pagBody.map(p => [p.id, p]));
        const novosPag = pagBody.filter(p => !idsPag.has(p.id));
        const idsEmpOk = new Set(emprestimosFinais.map(e => e.id));
        const idsPagBody = new Set(pagBody.map(p => p.id));
        const pagamentosFinais = (atual.data.pagamentos || []).filter(antigo => idsPagBody.has(antigo.id) && idsEmpOk.has(antigo.empId)).map(antigo => pagPorId.get(antigo.id) || antigo).concat(novosPag.filter(p => idsEmpOk.has(p.empId)));
        dadosSalvar = { clientes: clientesFinais, emprestimos: emprestimosFinais, pagamentos: pagamentosFinais, cidades: atual.data.cidades || [], despesas: atual.data.despesas || [] };
      }
      const next = { revision: Number(atual.revision), data: dadosSalvar, atualizadoEm: new Date().toISOString(), atualizadoPor: session.user.usuario };
      const saved = await db.writeDb(next);
      return json(res, 200, { ok: true, revision: saved.revision });
    } catch (e) {
      if (e.message === 'revision_conflict') return json(res, 409, { erro: 'Outro usuário alterou os dados. Atualize a página antes de salvar.' });
      console.error('PUT /api/data', e);
      return json(res, e.message === 'BODY_TOO_LARGE' ? 413 : 400, { erro: 'Não foi possível salvar os dados.', detalhe: e.message || String(e) });
    }
  }

  if (route === '/api/verificacoes' && req.method === 'GET') {
    if (session.user.papel === 'funcionario' || ehPortalFranca(session.user)) return json(res, 403, { erro: 'Sem permissão.' });
    return json(res, 200, (await db.readVerifs()).map(publicCadastro));
  }
  const arqMatch = route.match(/^\/api\/verificacoes\/([^/]+)\/arquivo\/([^/]+)$/);
  if (arqMatch && req.method === 'GET') {
    if (session.user.papel === 'funcionario' || ehPortalFranca(session.user)) return json(res, 403, { erro: 'Sem permissão.' });
    const item = (await db.readVerifs()).find(x => x.id === decodeURIComponent(arqMatch[1]));
    if (!item) return json(res, 404, { erro: 'Cadastro não encontrado.' });
    const arq = (item.arquivos || []).find(a => a.id === decodeURIComponent(arqMatch[2]));
    if (!arq) return json(res, 404, { erro: 'Arquivo não encontrado.' });
    try {
      const buf = await db.downloadArquivo(arq.arquivo);
      res.writeHead(200, { 'Content-Type': arq.mime || 'application/octet-stream', 'Content-Length': buf.length, 'Content-Disposition': 'inline; filename="' + encodeURIComponent(arq.nome) + '"', ...securityHeaders() });
      return res.end(buf);
    } catch {
      return json(res, 404, { erro: 'Arquivo não encontrado.' });
    }
  }
  const verMatch = route.match(/^\/api\/verificacoes\/([^/]+)$/);
  if (verMatch && req.method === 'DELETE') {
    if (session.user.papel === 'funcionario' || ehPortalFranca(session.user)) return json(res, 403, { erro: 'Sem permissão.' });
    const item = (await db.readVerifs()).find(x => x.id === decodeURIComponent(verMatch[1]));
    if (!item) return json(res, 404, { erro: 'Cadastro não encontrado.' });
    try {
      await db.deleteVerif(item);
      return json(res, 200, { ok: true });
    } catch {
      return json(res, 400, { erro: 'Não foi possível excluir a verificação.' });
    }
  }
  if (verMatch && req.method === 'PUT') {
    if (session.user.papel === 'funcionario' || ehPortalFranca(session.user)) return json(res, 403, { erro: 'Sem permissão.' });
    try {
      const body = await readBody(req, 50 * 1024);
      const arr = await db.readVerifs();
      const item = arr.find(x => x.id === decodeURIComponent(verMatch[1]));
      if (!item) return json(res, 404, { erro: 'Cadastro não encontrado.' });
      if (body.status === 'aprovado' || body.status === 'rejeitado' || body.status === 'pendente') item.status = body.status;
      if (typeof body.observacao === 'string') item.observacao = body.observacao.slice(0, 500);
      if (body.status === 'aprovado' && !item.clienteId) {
        const atual = await db.readDb();
        const agora = new Date();
        const pad = n => String(n).padStart(2, '0');
        const criadoEm = `${agora.getFullYear()}-${pad(agora.getMonth() + 1)}-${pad(agora.getDate())}`;
        const cliente = {
          id: crypto.randomUUID(),
          nome: item.nome,
          tel: item.telefone,
          doc: item.cpf,
          end: item.endereco,
          obs: 'Cadastro enviado pelo cliente (RG: ' + item.rg + ').',
          responsavel: session.user.nome || session.user.usuario,
          unidade: String(body.unidade || '').trim() || 'Sem cidade',
          cidadeId: String(body.cidadeId || '').trim() || null,
          criadoEm,
          criadoHora: `${pad(agora.getHours())}:${pad(agora.getMinutes())}:${pad(agora.getSeconds())}`
        };
        atual.data.clientes.push(cliente);
        atual.atualizadoPor = session.user.usuario;
        await db.writeDb(atual);
        item.clienteId = cliente.id;
      }
      await db.updateVerif(item);
      return json(res, 200, publicCadastro(item));
    } catch { return json(res, 400, { erro: 'Não foi possível atualizar a verificação.' }); }
  }

  return json(res, 404, { erro: 'Rota não encontrada.' });
}

function handleRequest(req, res) {
  Object.entries(securityHeaders()).forEach(([k, v]) => {
    try { res.setHeader(k, v); } catch {}
  });
  if ((req.url || '').startsWith('/api/')) {
    handleApi(req, res).catch(err => {
      console.error(err);
      if (!res.headersSent) json(res, 500, { erro: 'Erro interno.' });
    });
  } else {
    serveStatic(req, res);
  }
}

const server = http.createServer(handleRequest);

let readyPromise = null;
function ensureReady() {
  if (!readyPromise) {
    readyPromise = (async () => {
      await db.pingSchema();
      await db.initUsers(hashSenha);
      await db.ensureAlexAdmin(hashSenha);
    })();
  }
  return readyPromise.catch(err => {
    readyPromise = null;
    throw err;
  });
}

ensureReady().then(() => {
  if (ON_VERCEL) return;
  server.listen(PORT, HOST, () => {
    console.log(`Empréstimos Imperatriz online em http://${HOST}:${PORT}`);
    console.log('Dados salvos no Supabase (tabelas gestaoemprestimosalex_*).');
    if (!IS_PROD) console.log('Teste local: admin/Admin123! ou alex/ALEX123. Após o login, escolha o sistema.');
    iniciarLoopAutomacao();
  });
}).catch(e => {
  console.error('Supabase indisponível ou schema não aplicado.');
  console.error(e.message);
  if (!ON_VERCEL) process.exit(1);
});

async function vercelHandler(req, res) {
  const route = (req.url || '').split('?')[0];
  if (route === '/api/health' || route === '/health') {
    const st = db.envStatus();
    try {
      await db.pingSchema();
      return json(res, 200, { ok: true, ...st });
    } catch (e) {
      return json(res, 500, { ok: false, ...st, detalhe: e.message || String(e) });
    }
  }
  try {
    await ensureReady();
  } catch (e) {
    console.error(e);
    if (!res.headersSent) {
      const st = db.envStatus();
      json(res, 500, {
        erro: st.temUrl && st.temKey
          ? ('Falha ao conectar no Supabase: ' + (e.message || 'erro desconhecido'))
          : 'As variáveis existem no painel, mas este deploy não as está lendo. Marque Production e Preview, salve, e faça Redeploy (Redeploy with existing Build Cache desmarcado).',
        temUrl: st.temUrl,
        temKey: st.temKey,
        detalhe: e.message || String(e)
      });
    }
    return;
  }
  handleRequest(req, res);
}

module.exports = vercelHandler;
