const TIMEOUT_MS = 15000;
const MAX_RETRIES = 3;
const RETRY_DELAYS = [800, 2000, 5000];

export async function api(url, opt = {}) {
  let lastErr;
  const retries = opt._noRetry ? 0 : (opt.method === 'PUT' || opt.method === 'POST') ? MAX_RETRIES : 1;

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) {
      await new Promise(r => setTimeout(r, RETRY_DELAYS[attempt - 1] || 2000));
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opt.timeout || TIMEOUT_MS);

    try {
      const r = await fetch(url, {
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...(opt.headers || {}) },
        ...opt,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (r.status === 401) throw new ApiError('AUTH', 401);
      if (r.status === 0 || r.status >= 502) {
        throw new ApiError('Servidor indisponivel (status ' + r.status + ')', r.status, true);
      }

      const body = await r.json().catch(() => ({}));
      if (!r.ok) {
        const msg = (body.erro || 'Erro no servidor') + (body.detalhe ? ' [' + body.detalhe + ']' : '');
        const retriable = r.status >= 500 || r.status === 429;
        throw new ApiError(msg, r.status, retriable);
      }
      return body;
    } catch (e) {
      clearTimeout(timer);
      if (e instanceof ApiError) {
        lastErr = e;
        if (!e.retriable || attempt >= retries) throw e;
        continue;
      }
      if (e.name === 'AbortError') {
        lastErr = new ApiError('Tempo esgotado - servidor nao respondeu', 0, true);
        if (attempt >= retries) throw lastErr;
        continue;
      }
      if (e instanceof TypeError || e.message?.includes('fetch')) {
        lastErr = new ApiError('Sem conexao com o servidor', 0, true);
        if (attempt >= retries) throw lastErr;
        continue;
      }
      throw e;
    }
  }
  throw lastErr || new Error('Erro desconhecido');
}

export class ApiError extends Error {
  constructor(message, status = 0, retriable = false) {
    super(message);
    this.status = status;
    this.retriable = retriable;
  }
}
