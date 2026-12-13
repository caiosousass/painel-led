/* Projetech · Painel de LED — dados.
 *
 * Local-first: tudo é gravado primeiro no aparelho (IndexedDB) e a tela responde na hora,
 * com ou sem sinal. Com o Supabase ligado, cada gravação entra numa fila que sobe quando há
 * internet, e o que os outros fazem desce em tempo real. No galpão o sinal cai — a separação
 * não pode parar por isso.
 *
 * No Supabase é uma tabela só (led_docs: tabela, id, dados jsonb). Simples de sincronizar,
 * de proteger (RLS) e de evoluir sem migração a cada campo novo.
 */

/* As categorias do catálogo (nome e ordem) são um documento só, gravado na tabela do catálogo com este id —
 * mesma permissão do catálogo e nada a mudar no banco. Fica em estado.categorias, fora da lista de itens. */
export const ID_CATEGORIAS = '_categorias';
/* Quem é cobrado na produção (Manutenção → por técnico): outro documento da tabela do catálogo, mantido pelo app do
 * administrador a partir da Equipe (o técnico não lê a tabela da equipe). Fica em estado.equipeProducao. */
export const ID_EQUIPE_PRODUCAO = '_equipe_producao';
/* A equipe toda (id e nome de quem está ativo), para o chat mandar alerta a uma pessoa: outro documento da tabela do
 * catálogo, mantido pelo app do administrador. Fica em estado.equipe. */
export const ID_EQUIPE = '_equipe';
export const TABELAS = ['catalogo', 'regras', 'listas', 'linhas', 'manutencoes', 'manutlog', 'producao', 'movimentos', 'atividade', 'chat', 'fotos', 'presenca', 'tarefas'];
// Só se criam no banco (ninguém edita): o registro de atividade e as mensagens do chat
const SO_INSERIR = ['atividade', 'chat'];
/* Fotos: o documento fica na tabela "fotos" e o arquivo no Storage do Supabase (pasta privada, js/fotos.js). O arquivo
 * sobe ANTES do documento: quem recebe a foto já encontra o arquivo lá. No aparelho, os arquivos ficam na loja
 * "arquivos" (os que tirei e os que já abri), para abrir sem sinal e sem baixar de novo. */
const BUCKET = 'led-fotos';
/* Presença (online / visto por último): um documento por pessoa (id = o id do login), regravado de tempos em tempos
 * com o app aberto. Não trava a saída nem conta como "alteração para enviar". */
const SEM_CONTAR = ['presenca'];

// Banco do aparelho separado por modo: dados de teste do modo local nunca se misturam com os da equipe.
const NOME_DB_LOCAL = 'projetech-led';
const NOME_DB_NUVEM = 'projetech-led-nuvem';
const ESPERA_REENVIO = 15000;

/* ---------------- IndexedDB mínimo ---------------- */

const LOJAS = ['docs', 'fila', 'meta', 'arquivos'];

function idbAbrir(nome) {
  return new Promise((ok, erro) => {
    const r = indexedDB.open(nome, 2);   // 2 (v89): + arquivos (as fotos)
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const l of LOJAS) if (!db.objectStoreNames.contains(l)) db.createObjectStore(l, { keyPath: 'k' });
    };
    // outra aba ainda com a versão antiga aberta segura a troca: avisa em vez de ficar em branco
    r.onblocked = () => {
      const el = typeof document !== 'undefined' && document.getElementById('raiz');
      if (el) el.innerHTML = '<div class="login"><div class="caixa card"><h1>Quase pronto</h1><p>Feche as outras abas ou janelas do <b>Painel de LED</b> (estão na versão antiga) para terminar a atualização. Esta abre sozinha em seguida.</p></div></div>';
    };
    r.onsuccess = () => {
      const db = r.result;
      // a próxima versão precisa trocar o banco: esta aba solta e recarrega (não segura as outras)
      db.onversionchange = () => { db.close(); if (typeof location !== 'undefined') location.reload(); };
      ok(db);
    };
    r.onerror = () => erro(r.error);
  });
}
function req(r) { return new Promise((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); }); }
function tx(db, lojas, modo, fn) {
  return new Promise((ok, erro) => {
    const t = db.transaction(lojas, modo);
    let res;
    Promise.resolve(fn(t)).then(v => { res = v; });
    t.oncomplete = () => ok(res);
    t.onerror = () => erro(t.error);
    t.onabort = () => erro(t.error);
  });
}

/* Fallback para navegador sem IndexedDB (modo privado antigo): memória pura. */
function lojaMemoria() {
  const m = Object.fromEntries(LOJAS.map(l => [l, new Map()]));
  return {
    async todos(l) { return [...m[l].values()]; },
    async um(l, k) { return m[l].get(k) || null; },
    async gravar(l, vs) { for (const v of vs) m[l].set(v.k, v); },
    async apagar(l, ks) { for (const k of ks) m[l].delete(k); },
    async limpar() { for (const l of LOJAS) m[l].clear(); },
    persistente: false
  };
}
async function lojaIdb(nome) {
  const db = await idbAbrir(nome);
  return {
    async todos(l) { return tx(db, [l], 'readonly', t => req(t.objectStore(l).getAll())); },
    async um(l, k) { return tx(db, [l], 'readonly', t => req(t.objectStore(l).get(k))).then(v => v || null); },
    async gravar(l, vs) { return tx(db, [l], 'readwrite', t => { const s = t.objectStore(l); for (const v of vs) s.put(v); }); },
    async apagar(l, ks) { return tx(db, [l], 'readwrite', t => { const s = t.objectStore(l); for (const k of ks) s.delete(k); }); },
    async limpar() { return tx(db, LOJAS, 'readwrite', t => { for (const l of LOJAS) t.objectStore(l).clear(); }); },
    persistente: true
  };
}

/* ---------------- ids e horas ---------------- */

export function novoId() {
  if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
export function agora() { return new Date().toISOString(); }
export function hoje() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/* ---------------- a base ---------------- */

export async function abrirDados({ supabaseUrl, supabaseKey, supabase } = {}) {
  let loja;
  try { loja = await lojaIdb(supabaseUrl && supabaseKey && supabase ? NOME_DB_NUVEM : NOME_DB_LOCAL); } catch (e) { loja = lojaMemoria(); }

  const estado = Object.fromEntries(TABELAS.map(t => [t, []]));
  estado.categorias = null;
  estado.equipeProducao = null;
  estado.equipe = null;
  const ouvintes = new Set();
  const meta = new Map();
  const pendentes = new Map(); // k → registro da fila

  const D = {
    estado, novoId, agora, hoje,
    modo: supabaseUrl && supabaseKey && supabase ? 'nuvem' : 'local',
    persistente: loja.persistente,
    usuario: null,           // { id, nome, papel, email }
    // pronto: já baixou o que mudou no servidor nesta sessão · puxando: baixando agora · adiou: uma lista
    // esperou o download para recalcular (a tela redesenha quando ele termina)
    sync: { online: typeof navigator === 'undefined' || navigator.onLine !== false, enviando: false, ultima: null, erro: null, pronto: false, puxando: false, adiou: false },
    sb: null
  };

  const k = (t, id) => t + ':' + id;
  const avisar = (origem, tabelas) => { for (const fn of ouvintes) { try { fn(origem, tabelas); } catch (e) { console.error(e); } } };
  D.aoMudar = fn => { ouvintes.add(fn); return () => ouvintes.delete(fn); };

  function aplicarNaMemoria(t, doc, excluido) {
    if (t === 'catalogo' && doc && doc.id === ID_CATEGORIAS) { estado.categorias = excluido ? null : doc; return; }
    if (t === 'catalogo' && doc && doc.id === ID_EQUIPE_PRODUCAO) { estado.equipeProducao = excluido ? null : doc; return; }
    if (t === 'catalogo' && doc && doc.id === ID_EQUIPE) { estado.equipe = excluido ? null : doc; return; }
    const lista = estado[t];
    if (!lista) return;
    const i = lista.findIndex(x => x.id === doc.id);
    if (excluido) { if (i >= 0) lista.splice(i, 1); return; }
    if (i >= 0) lista[i] = doc; else lista.push(doc);
    // catálogo sempre na ordem do galpão (é a ordem de todos os seletores e da separação)
    if (t === 'catalogo') lista.sort((a, b) => (+a.ordem || 0) - (+b.ordem || 0));
  }

  /* carga inicial do aparelho */
  for (const r of await loja.todos('docs')) if (!r.del) aplicarNaMemoria(r.t, r.d, false);
  for (const r of await loja.todos('fila')) pendentes.set(r.k, r);
  for (const r of await loja.todos('meta')) meta.set(r.k, r.v);
  const subir = new Set();   // caminhos de arquivos que ainda não subiram para o Storage
  try { for (const r of await loja.todos('arquivos')) if (r.subir) subir.add(r.k); } catch (e) { /* aparelho sem a loja: nada pendente */ }

  D.meta = key => meta.get(key);
  D.setMeta = async (key, v) => { meta.set(key, v); await loja.gravar('meta', [{ k: key, v }]); };

  /* Gravar: memória → aparelho → fila. Aceita um doc ou vários (em lote, um round-trip só). */
  const semPermissao = t => { const e = new Error('Seu acesso não permite gravar isso (' + t + '). Fale com o administrador.'); e.semPermissao = true; return e; };
  D.salvar = async (t, docs, { silencioso } = {}) => {
    const arr = Array.isArray(docs) ? docs : [docs];
    if (!arr.length) return arr;
    if (D.podeGravar && !D.podeGravar(t)) throw semPermissao(t);
    const quem = D.usuario ? D.usuario.nome : null;
    const regs = arr.map(d => {
      if (!d.id) d.id = novoId();
      d.atualizado_em = agora();
      if (quem) d.atualizado_por = quem;
      aplicarNaMemoria(t, d, false);
      return { k: k(t, d.id), t, id: d.id, d, del: false };
    });
    await loja.gravar('docs', regs);
    if (D.modo === 'nuvem') {
      await loja.gravar('fila', regs);
      for (const r of regs) pendentes.set(r.k, r);
      agendarEnvio();
    }
    if (!silencioso) avisar('eu', [t]);
    return arr;
  };

  D.excluir = async (t, ids, { silencioso } = {}) => {
    const arr = Array.isArray(ids) ? ids : [ids];
    if (!arr.length) return;
    if (D.podeGravar && !D.podeGravar(t)) throw semPermissao(t);
    const regs = [];
    for (const id of arr) {
      const doc = estado[t].find(x => x.id === id) || { id };
      aplicarNaMemoria(t, doc, true);
      regs.push({ k: k(t, id), t, id, d: Object.assign({}, doc, { atualizado_em: agora() }), del: true });
    }
    await loja.gravar('docs', regs);
    if (D.modo === 'nuvem') {
      await loja.gravar('fila', regs);
      for (const r of regs) pendentes.set(r.k, r);
      agendarEnvio();
    }
    if (!silencioso) avisar('eu', [t]);
  };

  /* Registro de atividade — é o que o supervisor lê para saber quem fez o quê. */
  D.registrar = async (acao, texto, ref, extra) => {
    // extra: dados a mais do registro (ex.: { mudancas } — o que mudou num item do catálogo, campo a campo)
    const doc = Object.assign({ id: novoId(), em: agora(), por: D.usuario ? D.usuario.nome : '—', acao, texto, ref: ref || null }, extra || {});
    await D.salvar('atividade', doc, { silencioso: true });
    return doc;
  };

  // o que ainda vai subir (a presença não conta: é regravada sozinha); arquivos de foto contam
  D.pendentes = () => [...pendentes.values()].filter(r => !SEM_CONTAR.includes(r.t)).length + subir.size;

  /* ---------------- arquivos (fotos) ---------------- */
  const urls = new Map();          // caminho → object URL (vale enquanto o app está aberto)
  const falhou = new Map();        // caminho → quando o download falhou (tenta de novo depois de 20 s)
  const baixando = new Map();      // caminho → Promise
  const temURL = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
  const paraURL = (caminho, blob) => { if (!temURL || !blob) return null; if (!urls.has(caminho)) urls.set(caminho, URL.createObjectURL(blob)); return urls.get(caminho); };
  /* Guarda um arquivo no aparelho; com a nuvem, entra na fila para subir (sobe antes do documento que aponta para ele) */
  D.guardarArquivo = async (caminho, blob, { tipo = 'image/jpeg' } = {}) => {
    const sobe = D.modo === 'nuvem';
    await loja.gravar('arquivos', [{ k: caminho, blob, tipo, subir: sobe, em: agora() }]);
    if (sobe) { subir.add(caminho); agendarEnvio(); }
    paraURL(caminho, blob);
    return caminho;
  };
  /* O endereço para mostrar o arquivo: da memória, do aparelho ou baixado do Storage. null = ainda não dá (subindo
   * no aparelho de quem tirou, sem sinal, ou apagado). */
  D.urlArquivo = caminho => {
    if (!caminho) return Promise.resolve(null);
    if (urls.has(caminho)) return Promise.resolve(urls.get(caminho));
    if (baixando.has(caminho)) return baixando.get(caminho);
    const p = (async () => {
      const r = await loja.um('arquivos', caminho).catch(() => null);
      if (r && r.blob) return paraURL(caminho, r.blob);
      if (D.modo !== 'nuvem' || !D.sb || !D.sync.online) return null;
      if (falhou.has(caminho) && Date.now() - falhou.get(caminho) < 20000) return null;
      try {
        const { data, error } = await D.sb.storage.from(BUCKET).download(caminho);
        if (error || !data) throw error || new Error('sem arquivo');
        await loja.gravar('arquivos', [{ k: caminho, blob: data, tipo: data.type || 'image/jpeg', subir: false, em: agora() }]).catch(() => {});
        falhou.delete(caminho);
        return paraURL(caminho, data);
      } catch (e) { falhou.set(caminho, Date.now()); return null; }
    })().finally(() => baixando.delete(caminho));
    baixando.set(caminho, p);
    return p;
  };
  D.urlArquivoJa = caminho => urls.get(caminho) || null;   // sem esperar (para desenhar a tela de uma vez)
  /* Apaga os arquivos do aparelho e (na nuvem, se der) do Storage — o documento é excluído à parte */
  D.apagarArquivos = async caminhos => {
    const cs = (caminhos || []).filter(Boolean);
    for (const c of cs) { subir.delete(c); if (urls.has(c) && temURL) URL.revokeObjectURL(urls.get(c)); urls.delete(c); }
    await loja.apagar('arquivos', cs).catch(() => {});
    if (D.modo === 'nuvem' && D.sb && D.sync.online) { try { await D.sb.storage.from(BUCKET).remove(cs); } catch (e) { /* fica no Storage: não atrapalha */ } }
  };
  // um documento de foto só sobe depois dos arquivos dele; a mensagem do chat com foto, depois das fotos dela
  const fotoEspera = r => r.t === 'fotos' && !r.del && r.d && (subir.has(r.d.caminho) || subir.has(r.d.mini));
  const esperaArquivo = r => fotoEspera(r) || (r.t === 'chat' && r.d && Array.isArray(r.d.fotos) && r.d.fotos.some(id => { const f = pendentes.get(k('fotos', id)); return !!f && fotoEspera(f); }));

  async function subirArquivos() {
    if (!subir.size) return null;
    let erro = null;
    for (const caminho of [...subir]) {
      const r = await loja.um('arquivos', caminho).catch(() => null);
      if (!r || !r.blob) { subir.delete(caminho); continue; }
      const { error } = await D.sb.storage.from(BUCKET).upload(caminho, r.blob, { contentType: r.tipo || 'image/jpeg', upsert: false });
      // já está lá (a resposta se perdeu no galpão e tentou de novo): conta como subido
      if (error && !/exist|duplicate|409/i.test(String(error.message || '') + ' ' + String(error.statusCode || error.status || ''))) {
        erro = /bucket not found|not found/i.test(error.message || '') ? 'O Supabase ainda não tem a pasta das fotos: rode o supabase-led.sql de novo (fotos).'
          : /row-level|security|policy|unauthorized|403/i.test(String(error.message || '') + ' ' + String(error.statusCode || '')) ? 'Sem permissão para subir fotos: rode o supabase-led.sql de novo (fotos).'
          : 'Fotos: ' + (error.message || String(error));
        if (/rode o supabase/.test(erro)) break;
        continue;
      }
      subir.delete(caminho);
      await loja.gravar('arquivos', [Object.assign({}, r, { subir: false })]).catch(() => {});
    }
    return erro;
  }

  D.exportar = () => ({ app: 'projetech-led', versao: 1, exportado_em: agora(), dados: estado });
  D.importar = async (json, { substituir } = {}) => {
    const dados = json && json.dados;
    if (!dados) throw new Error('Arquivo não é um backup do Painel de LED.');
    for (const t of TABELAS) {
      if (t === 'presenca') continue;   // quem está online não se restaura
      const docs = Array.isArray(dados[t]) ? dados[t] : [];
      if (substituir) await D.excluir(t, estado[t].map(x => x.id).filter(id => !docs.some(d => d.id === id)), { silencioso: true });
      await D.salvar(t, docs.map(d => Object.assign({}, d)), { silencioso: true });
    }
    if (dados.categorias && Array.isArray(dados.categorias.categorias)) await D.salvar('catalogo', Object.assign({}, dados.categorias, { id: ID_CATEGORIAS }), { silencioso: true });
    if (dados.equipeProducao && Array.isArray(dados.equipeProducao.pessoas)) await D.salvar('catalogo', Object.assign({}, dados.equipeProducao, { id: ID_EQUIPE_PRODUCAO }), { silencioso: true });
    avisar('eu', TABELAS);
  };
  D.apagarAparelho = async () => { await loja.limpar(); };

  /* O que ficou do MODO LOCAL neste aparelho (antes de ligar a nuvem), para levar para a nuvem.
   * O modo local usa outro banco no aparelho ('projetech-led'); nada é apagado de lá. */
  D.lerModoLocal = async () => {
    if (D.modo !== 'nuvem' || typeof indexedDB === 'undefined') return null;
    try {
      if (indexedDB.databases) {
        const dbs = await indexedDB.databases();
        if (!dbs.some(d => d.name === NOME_DB_LOCAL)) return null;
      }
      const antiga = await lojaIdb(NOME_DB_LOCAL);
      // fotos (os arquivos ficaram só naquele aparelho) e presença não vão para a nuvem
      const dados = Object.fromEntries(TABELAS.filter(t => !['fotos', 'presenca'].includes(t)).map(t => [t, []]));
      for (const r of await antiga.todos('docs')) if (!r.del && r.d && dados[r.t]) dados[r.t].push(r.d);
      return dados;
    } catch (e) { return null; }
  };

  /* ======================= nuvem (Supabase) ======================= */

  let timerEnvio = null;
  function agendarEnvio(ms) {
    if (D.modo !== 'nuvem') return;
    clearTimeout(timerEnvio);
    timerEnvio = setTimeout(enviar, ms == null ? 400 : ms);
  }

  async function enviar() {
    if (!D.sb || !D.usuario || D.sync.enviando || (!pendentes.size && !subir.size)) return;
    if (!D.sync.online) return;
    D.sync.enviando = true; avisar('sync', []);
    let erroArq = null;
    try {
      erroArq = await subirArquivos();
      const lote = [...pendentes.values()].filter(r => !esperaArquivo(r)).slice(0, 400);
      const linha = r => ({ tabela: r.t, id: r.id, dados: r.d, excluido: !!r.del });
      // atividade e chat são só-inserção no banco: reenviar o mesmo (resposta perdida no galpão) não pode travar a fila.
      // As tabelas que dependem do supabase-led.sql mais novo (chat, fotos, presença) vão cada uma no seu envio: se o
      // banco ainda recusa uma delas, a recusa não leva junto o resto (o lote é um insert só no banco).
      const SEPARADAS = ['atividade', 'fotos', 'chat', 'presenca', 'tarefas'];   // a foto antes da mensagem que aponta para ela
      const grupos = SEPARADAS.map(t => [lote.filter(r => r.t === t), { onConflict: 'tabela,id', ignoreDuplicates: SO_INSERIR.includes(t) }])
        .concat([[lote.filter(r => !SEPARADAS.includes(r.t)), { onConflict: 'tabela,id' }]]);
      const tirar = [];
      let negado = null;
      for (const [regs, opc] of grupos) {
        if (!regs.length) continue;
        const { error } = await D.sb.from('led_docs').upsert(regs.map(linha), opc);
        if (error && error.code === '42501') { negado = regs; tirar.push(...regs); continue; } // sem permissão: não adianta repetir
        if (error) throw error;
        tirar.push(...regs);
      }
      // só tira da fila o que não mudou de novo enquanto subia
      const enviados = tirar.filter(r => pendentes.get(r.k) === r).map(r => r.k);
      await loja.apagar('fila', enviados);
      for (const kk of enviados) pendentes.delete(kk);
      D.sync.erro = negado ? 'Sem permissão para gravar ' + [...new Set(negado.map(r => r.t))].join(', ') + (negado.some(r => ['fotos', 'presenca', 'tarefas'].includes(r.t)) ? ' (rode o supabase-led.sql de novo).' : ' (só o supervisor).') : erroArq;
      D.sync.ultima = agora();
      // o que ficou esperando arquivo tenta de novo mais tarde (o Storage recusou ou caiu: não gira à toa)
      if ([...pendentes.values()].some(r => !esperaArquivo(r))) agendarEnvio(50);
      else if (pendentes.size || subir.size) agendarEnvio(ESPERA_REENVIO);
    } catch (e) {
      D.sync.erro = e.message || String(e);
      agendarEnvio(ESPERA_REENVIO);
    } finally {
      D.sync.enviando = false; avisar('sync', []);
    }
  }
  D.enviarAgora = () => enviar();

  function receber(row) {
    if (!row || !TABELAS.includes(row.tabela)) return false;
    const kk = k(row.tabela, row.id);
    if (pendentes.has(kk)) return false; // a minha versão ainda vai subir e vence
    const doc = row.dados || { id: row.id };
    doc.id = row.id;
    aplicarNaMemoria(row.tabela, doc, row.excluido);
    return { k: kk, t: row.tabela, id: row.id, d: doc, del: !!row.excluido };
  }

  /* Baixa o que mudou no servidor, em ordem de atualizado_em, página a página a partir do ÚLTIMO REGISTRO
   * VISTO (não da posição). Por posição, o que era gravado no meio do download ia para o fim da fila e a
   * página seguinte pulava registros que nunca mais vinham — o próprio aparelho grava no meio (as regras
   * padrão). John Deere, 08/12/2026: um aparelho sem uso desde 05/12 ficou sem 3 linhas da Plenária e a
   * lista recriou as 3 (NT Reto 9 + 9). Um download de cada vez. */
  const PAGINA = 1000;
  const SYNC_VERSAO = 2; // 2 (v78): cada aparelho baixa tudo de novo uma vez — recupera o que o download por posição pulou
  let filaPuxar = Promise.resolve();
  function puxar() {
    const p = filaPuxar.catch(() => {}).then(puxarAgora);
    filaPuxar = p;
    return p;
  }
  async function puxarAgora() {
    if (!D.sb) return;
    D.sync.puxando = true;
    try {
      const tudo = meta.get('sync_versao') !== SYNC_VERSAO;
      const desde = (!tudo && meta.get('ultimo_servidor')) || '1970-01-01T00:00:00Z';
      // 5 s de sobreposição: transação que comitou fora de ordem não escapa (reaplicar é inofensivo)
      let cursor = new Date(new Date(desde).getTime() - 5000).toISOString(), noCursor = new Set(), maior = desde;
      const mudou = new Set();
      for (;;) {
        const { data, error } = await D.sb.from('led_docs').select('*').gte('atualizado_em', cursor)
          .order('atualizado_em', { ascending: true }).order('tabela', { ascending: true }).order('id', { ascending: true }).limit(PAGINA);
        if (error) throw error;
        const regs = [];
        let novos = 0;
        for (const row of data) {
          if (row.atualizado_em === cursor && noCursor.has(row.tabela + ':' + row.id)) continue; // já veio na página anterior
          novos++;
          const r = receber(row);
          if (r) { regs.push(r); mudou.add(row.tabela); }
          if (row.atualizado_em > maior) maior = row.atualizado_em;
        }
        if (regs.length) await loja.gravar('docs', regs);
        if (data.length < PAGINA || !novos) break; // !novos: página inteira no mesmo instante, já vista (não acontece na prática)
        const ult = data[data.length - 1].atualizado_em;
        const doUltimo = data.filter(r => r.atualizado_em === ult).map(r => r.tabela + ':' + r.id);
        noCursor = new Set(ult === cursor ? [...noCursor, ...doUltimo] : doUltimo);
        cursor = ult;
      }
      await D.setMeta('ultimo_servidor', maior);
      if (tudo) await D.setMeta('sync_versao', SYNC_VERSAO);
      const primeira = !D.sync.pronto;
      D.sync.pronto = true;
      if (mudou.size) avisar('outro', [...mudou]);
      if (primeira) avisar('pronto', []);
    } finally {
      D.sync.puxando = false;
      if (D.sync.adiou) { D.sync.adiou = false; avisar('outro', []); }
    }
  }
  D.puxar = puxar;

  D.conectar = async () => {
    if (D.modo !== 'nuvem') return D;
    D.sb = supabase.createClient(supabaseUrl, supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'projetech-led-auth' } });
    const { data } = await D.sb.auth.getSession();
    if (data && data.session) await carregarMembro(data.session.user);
    return D;
  };

  async function carregarMembro(user) {
    const { data, error } = await D.sb.from('led_membros').select('*').eq('user_id', user.id).maybeSingle();
    if (error) {
      if (['42P01', 'PGRST205', 'PGRST202'].includes(error.code) || /led_membros|does not exist|schema cache/i.test(error.message || ''))
        throw new Error('O banco do Painel de LED ainda não foi criado no Supabase. Rode o arquivo supabase-led.sql no SQL Editor (passo a passo no README) e entre de novo.');
      throw error;
    }
    // projeto novo, sem nenhum administrador ainda: quem entra primeiro vira o administrador (função do SQL)
    if (!data && !carregarMembro.tentouPrimeiro) {
      carregarMembro.tentouPrimeiro = true;
      try {
        const { data: virou } = await D.sb.rpc('led_primeiro_admin');
        if (virou) return carregarMembro(user);
      } catch (e) { /* SQL antigo, sem a função: segue como "sem acesso" */ }
    }
    if (!data || data.ativo === false) {
      D.usuario = null;
      D.semAcesso = { email: user.email };
      return null;
    }
    D.semAcesso = null;
    D.usuario = { id: user.id, email: user.email, nome: data.nome || user.email, papel: data.papel || 'membro', permissoes: data.permissoes || {} };
    await D.setMeta('usuario', D.usuario);
    return D.usuario;
  }

  /* O administrador mudou o acesso de alguém: vale quando a pessoa volta ao app. */
  async function recarregarPerfil() {
    if (!D.sb || !D.usuario || !D.sync.online) return;
    const antes = JSON.stringify([D.usuario.papel, D.usuario.permissoes, D.usuario.nome]);   // o nome também (o administrador pode trocar)
    try {
      const { data } = await D.sb.auth.getSession();
      if (!data || !data.session) return;
      await carregarMembro(data.session.user);
      if (!D.usuario) return location.reload(); // foi desativado
      if (JSON.stringify([D.usuario.papel, D.usuario.permissoes, D.usuario.nome]) !== antes) avisar('perfil', []);
    } catch (e) { /* sem sinal: segue com o que tem */ }
  }
  D.recarregarPerfil = recarregarPerfil;

  D.entrar = async (email, senha) => {
    const { data, error } = await D.sb.auth.signInWithPassword({ email, password: senha });
    if (error) throw error;
    return carregarMembro(data.user);
  };

  D.sair = async () => {
    if (D.pendentes()) throw new Error(`Há ${D.pendentes()} alteração(ões) deste aparelho que ainda não subiram. Conecte à internet e espere "Sincronizado" antes de sair.`);
    clearTimeout(timerEnvio);
    pendentes.clear();
    if (D.sb) { try { await D.sb.auth.signOut(); } catch (e) { /* offline: sai local */ } }
    D.usuario = null;
    // quem sai não deixa os dados do setor no aparelho
    await loja.limpar();
  };

  /* Sem sinal ao abrir o app: entra com o último usuário que logou neste aparelho. */
  D.usuarioOffline = () => meta.get('usuario') || null;

  D.iniciarSync = async () => {
    if (D.modo !== 'nuvem' || !D.sb) return;
    try { await puxar(); } catch (e) { D.sync.erro = e.message || String(e); }
    agendarEnvio(0);
    let conectou = false;
    D.sb.channel('led-docs').on('postgres_changes', { event: '*', schema: 'public', table: 'led_docs' }, async payload => {
      const r = receber(payload.new);
      if (!r) return;
      await loja.gravar('docs', [r]);
      if (payload.new.atualizado_em > (meta.get('ultimo_servidor') || '')) await D.setMeta('ultimo_servidor', payload.new.atualizado_em);
      avisar('outro', [payload.new.tabela]);
    }).subscribe(status => {
      // reconectou (aba que ficou em segundo plano, sinal que caiu): baixa o que passou enquanto estava fora
      if (status !== 'SUBSCRIBED') return;
      if (conectou) puxar().catch(() => {});
      conectou = true;
    });
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => { D.sync.online = true; avisar('sync', []); puxar().catch(() => {}); agendarEnvio(0); });
      window.addEventListener('offline', () => { D.sync.online = false; avisar('sync', []); });
      document.addEventListener('visibilitychange', () => { if (!document.hidden) { puxar().catch(() => {}); agendarEnvio(0); recarregarPerfil(); } });
    }
  };

  /* Membros (só supervisor, via função segura no banco). */
  D.membros = async () => {
    const { data, error } = await D.sb.from('led_membros').select('*').order('nome');
    if (error) throw error;
    return data;
  };
  D.adicionarMembro = async (email, nome, permissoes) => {
    const { error } = await D.sb.rpc('led_adicionar_membro', { p_email: email, p_nome: nome, p_permissoes: permissoes || {} });
    if (error) throw error;
  };
  D.alterarMembro = async (userId, campos) => {
    const { error } = await D.sb.from('led_membros').update(campos).eq('user_id', userId);
    if (error) throw error;
  };

  /* ---- acesso pelo próprio app (sem abrir o Supabase) ---- */
  const semFuncao = e => /led_pedidos_acesso|led_recusar_acesso|led_definir_senha|schema cache|PGRST202/i.test((e && (e.message || e.code)) || '');
  const avisoSql = 'Falta rodar a parte 5 do supabase-led.sql no Supabase (acesso pelo próprio app).';
  // o técnico cria a própria conta; fica "pedindo acesso" até o administrador liberar
  D.cadastrar = async (nome, email, senha) => {
    const { data, error } = await D.sb.auth.signUp({ email, password: senha, options: { data: { nome } } });
    if (error) {
      if (/already|registered|exists/i.test(error.message)) throw new Error('Esse e-mail já tem conta. Volte e use "Entrar" (esqueceu a senha? peça uma provisória ao supervisor).');
      if (/signups? not allowed|disabled/i.test(error.message)) throw new Error('O cadastro pelo app está desligado no Supabase. Avise o supervisor (Authentication → "Allow new users to sign up").');
      if (/password/i.test(error.message)) throw new Error('Senha fraca: use pelo menos 6 caracteres.');
      throw error;
    }
    if (!data.session) throw new Error('Conta criada, mas o Supabase pediu confirmação por e-mail. Avise o supervisor para desligar "Confirm email" no Supabase.');
    return carregarMembro(data.user);
  };
  // já foi liberado? (quem estava esperando toca "Já fui liberado")
  D.conferirAcesso = async () => {
    const { data } = await D.sb.auth.getSession();
    if (!data || !data.session) return null;
    return carregarMembro(data.session.user);
  };
  D.pedidosAcesso = async () => {
    const { data, error } = await D.sb.rpc('led_pedidos_acesso');
    if (error) throw semFuncao(error) ? new Error(avisoSql) : error;
    return data || [];
  };
  D.recusarAcesso = async userId => {
    const { error } = await D.sb.rpc('led_recusar_acesso', { p_user: userId });
    if (error) throw semFuncao(error) ? new Error(avisoSql) : error;
  };
  D.definirSenha = async (userId, senha) => {
    const { error } = await D.sb.rpc('led_definir_senha', { p_user: userId, p_senha: senha });
    if (error) throw semFuncao(error) ? new Error(avisoSql) : error;
  };
  D.trocarMinhaSenha = async senha => {
    const { error } = await D.sb.auth.updateUser({ password: senha });
    if (error) throw new Error(/password/i.test(error.message) ? 'Senha fraca ou igual à anterior: use pelo menos 6 caracteres.' : error.message);
  };

  return D;
}
