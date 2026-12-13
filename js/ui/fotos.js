/* Fotos — tirar ou escolher (reduzidas no próprio celular antes de subir), a galeria em miniaturas e o visor em tela
 * cheia (passa de uma para outra, baixa, apaga). Usado na lista/evento, no chat e na manutenção; toda foto pode ficar
 * ligada a um evento e aparece no evento, venha de onde vier. As contas ficam em js/fotos.js. */
import * as F from '../fotos.js';

/* quem sou eu: na nuvem, o id do login (o banco confere); no modo local, o nome */
export function eu(ctx) {
  const u = ctx.usuario;
  if (!u) return null;
  return { id: ctx.D.modo === 'nuvem' ? u.id : 'local:' + u.nome, nome: u.nome };
}
export const podeApagar = (ctx, f) => F.podeApagar(f, eu(ctx), ctx.admin());

/* ---------------- reduzir no aparelho ---------------- */
async function abrirImagem(arq) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(arq, { imageOrientation: 'from-image' }); } catch (e) { /* tenta pelo <img> */ }
  }
  return new Promise((ok, erro) => {
    const url = URL.createObjectURL(arq), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); erro(new Error('não deu para abrir esta imagem (formato não aceito pelo navegador)')); };
    img.src = url;
  });
}
function paraJpg(img, max, qualidade) {
  const { largura, altura } = F.medidas(img.width || img.naturalWidth, img.height || img.naturalHeight, max);
  const c = document.createElement('canvas');
  c.width = largura; c.height = altura;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, largura, altura);   // PNG transparente não fica preto
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, largura, altura);
  return new Promise((ok, erro) => c.toBlob(b => (b ? ok({ blob: b, largura, altura }) : erro(new Error('não deu para reduzir a foto'))), 'image/jpeg', qualidade));
}

/* Reduz, guarda no aparelho (a fila sobe o arquivo e depois o documento) e grava os documentos. Devolve as fotos. */
export async function enviarFotos(ctx, arquivos, { origem, evento = null, legenda = '' }) {
  const e = eu(ctx), docs = [], erros = [];
  for (const arq of arquivos) {
    try {
      const img = await abrirImagem(arq);
      const grande = await paraJpg(img, F.LADO_MAX, F.QUALIDADE);
      const mini = await paraJpg(img, F.LADO_MINI, F.QUALIDADE_MINI);
      if (img.close) img.close();
      const doc = F.novaFoto({ id: ctx.novoId(), eu: e, agora: ctx.agora(), origem, evento, legenda, largura: grande.largura, altura: grande.altura, bytes: grande.blob.size });
      await ctx.D.guardarArquivo(doc.caminho, grande.blob);
      await ctx.D.guardarArquivo(doc.mini, mini.blob);
      docs.push(doc);
    } catch (err) { erros.push((arq.name || 'foto') + ': ' + (err.message || err)); }
  }
  if (docs.length) await ctx.D.salvar('fotos', docs);
  if (erros.length) ctx.B.toast('Não entrou: ' + erros.join(' · '), { tipo: 'erro', tempo: 7000 });
  return docs;
}

/* ---------------- escolher (modal) ----------------
 * evento: o evento já escolhido (a lista/evento aberto); pedirEvento: mostra a escolha do evento (opcional);
 * soEste: a escolha fica só nas salas deste evento (a chave). Devolve { fotos, evento, legenda } ou null. */
export async function adicionarFotos(ctx, { origem, evento = null, pedirEvento = false, soEste = null, rotuloEvento = 'Evento (opcional)', rotuloLegenda = 'Legenda (opcional)', legenda = '', enviarTxt = 'Enviar' }) {
  const { B } = ctx;
  let arquivos = [];
  let lerEvento = () => evento;
  const r = await B.modal({
    titulo: origem === 'chat' ? 'Foto no chat' : 'Pôr fotos',
    largo: true,
    corpo: `<div class="ft-add">
      <div class="ft-botoes">
        <label class="btn grande ft-pega"><input type="file" accept="image/*" capture="environment" class="ft-cam" hidden>${B.ico('foto')} Tirar foto</label>
        <label class="btn grande ft-pega"><input type="file" accept="image/*" multiple class="ft-gal" hidden>${B.ico('galeria')} Da galeria</label>
      </div>
      <div class="ft-previas"><p class="peq mut2" style="margin:0">Nenhuma foto escolhida (até ${F.MAX_POR_VEZ} de uma vez). A foto sobe reduzida — rápida até com sinal fraco.</p></div>
      <label class="campo"><span>${B.esc(rotuloLegenda)}</span><input class="ft-leg" maxlength="${F.MAX_LEGENDA}" value="${B.esc(legenda)}" placeholder="Ex.: montagem pronta, módulo queimado no canto"></label>
      ${pedirEvento || soEste ? `<div class="campo" style="margin-top:10px"><span>${B.esc(rotuloEvento)}</span><div class="ft-ev"></div></div>`
        : evento ? `<p class="peq" style="margin:10px 0 0">${B.ico('fixar')} Vai para: <b>${B.esc(evento.nome)}</b></p>` : ''}
    </div>`,
    botoes: [{ txt: 'Cancelar', valor: null }, {
      txt: enviarTxt, cls: 'pri',
      validar: el => { if (arquivos.length) return true; B.toast('Escolha ou tire pelo menos uma foto.'); el.querySelector('.ft-botoes').classList.add('pisca'); return false; },
      valor: el => ({ arquivos: arquivos.slice(), legenda: el.querySelector('.ft-leg').value.trim(), evento: lerEvento() })
    }],
    aoAbrir: el => {
      const previas = el.querySelector('.ft-previas');
      const desenhar = () => {
        previas.innerHTML = arquivos.length ? arquivos.map((a, i) => `<div class="ft-previa"><img alt="" src="${a.url}"><button class="ft-tira" data-i="${i}" title="Tirar esta" aria-label="Tirar esta foto">${B.ico('x')}</button></div>`).join('')
          : `<p class="peq mut2" style="margin:0">Nenhuma foto escolhida (até ${F.MAX_POR_VEZ} de uma vez).</p>`;
        previas.querySelectorAll('.ft-tira').forEach(b => { b.onclick = () => { URL.revokeObjectURL(arquivos[+b.dataset.i].url); arquivos.splice(+b.dataset.i, 1); desenhar(); }; });
        const ok = el.querySelector('.modal-pe .pri');
        if (ok) ok.textContent = arquivos.length > 1 ? `${enviarTxt} (${arquivos.length})` : enviarTxt;
      };
      const pegar = inp => {
        const novos = [...inp.files].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name || ''));
        if (inp.files.length && !novos.length) B.toast('Só fotos (vídeo fica para depois).', { tipo: 'erro' });
        const cabe = F.MAX_POR_VEZ - arquivos.length;
        if (novos.length > cabe) B.toast(`Até ${F.MAX_POR_VEZ} fotos de uma vez: entraram ${Math.max(0, cabe)}.`);
        for (const f of novos.slice(0, Math.max(0, cabe))) { f.url = URL.createObjectURL(f); arquivos.push(f); }
        inp.value = '';
        desenhar();
      };
      el.querySelector('.ft-cam').onchange = e => pegar(e.target);
      el.querySelector('.ft-gal').onchange = e => pegar(e.target);
      const box = el.querySelector('.ft-ev');
      if (box) lerEvento = seletorEvento(box, ctx, { inicial: evento, soEste });
      // o celular sem câmera na página (computador): "Tirar foto" abre o mesmo seletor de arquivo
    }
  });
  if (!r) return null;
  const fim = ctx.B.toast(`Preparando ${r.arquivos.length === 1 ? 'a foto' : r.arquivos.length + ' fotos'}…`, { tempo: 60000 });
  try {
    const fotos = await enviarFotos(ctx, r.arquivos, { origem, evento: r.evento, legenda: r.legenda });
    return fotos.length ? { fotos, evento: r.evento, legenda: r.legenda } : null;
  } finally {
    fim();
    for (const a of r.arquivos) if (a.url) URL.revokeObjectURL(a.url);
  }
}

/* Escolher o evento: os de agora em cima, busca por nome, OS ou sala; num evento com várias salas, o evento todo
 * ou uma sala. Devolve a função que lê a escolha ({ chave, lista_id, nome } ou null). */
export function seletorEvento(box, ctx, { inicial, soEste, oque = 'a foto' }) {
  const { B } = ctx;
  const todos = F.eventosParaFoto(ctx.est.listas, ctx.hoje());
  const eventos = soEste ? todos.filter(e => e.chave === soEste) : todos;
  let sel = inicial && inicial.chave ? { chave: inicial.chave, lista_id: inicial.lista_id || null } : null;
  box.innerHTML = `${soEste ? '' : `<div class="ft-ev-topo"><input type="search" class="ft-ev-busca" placeholder="Buscar evento, OS ou sala…" aria-label="Buscar evento"><button class="btn sm ft-ev-nenhum">Sem evento</button></div>`}
    <div class="ft-ev-lista"></div>`;
  const busca = box.querySelector('.ft-ev-busca');
  const desenhar = () => {
    const q = busca ? busca.value : '';
    let lista = F.filtrarEventos(eventos, q);
    const escolhido = sel && eventos.find(x => x.chave === sel.chave);
    if (escolhido) lista = [escolhido].concat(lista.filter(x => x !== escolhido));
    const mostra = lista.slice(0, q ? 25 : 8);
    const datas = e => (e.ida ? B.dataBR(e.ida) + (e.volta && e.volta !== e.ida ? ' → ' + B.dataBR(e.volta) : '') : 'sem data');
    box.querySelector('.ft-ev-lista').innerHTML = (sel ? '' : `<p class="peq mut2" style="margin:2px 0 6px">Sem evento — toque num evento para ligar ${B.esc(oque)} a ele.</p>`)
      + mostra.map(e => {
        const on = sel && sel.chave === e.chave;
        const salas = e.grupo && e.salas.length > 1 ? `<div class="chips ft-ev-salas">${[{ id: '', sala: 'Evento todo' }].concat(e.salas).map(s => `<button class="chip ${on && (sel.lista_id || '') === s.id ? 'on' : ''}" data-ev="${B.esc(e.chave)}" data-sala="${B.esc(s.id)}">${B.esc(s.sala || 'Sem sala')}</button>`).join('')}</div>` : '';
        return `<div class="ft-ev-item ${on ? 'on' : ''}"><button class="ft-ev-nome" data-ev="${B.esc(e.chave)}" data-sala="${B.esc(e.grupo ? '' : (e.salas[0] || {}).id || '')}">
          <b>${B.esc(e.nome)}</b><small>${e.os ? 'OS ' + B.esc(e.os) + ' · ' : ''}${datas(e)}${e.agora ? ' · <span class="verde">agora</span>' : ''}</small></button>${salas}</div>`;
      }).join('') + (lista.length > mostra.length ? `<p class="peq mut2" style="margin:6px 0 0">+ ${lista.length - mostra.length} evento${lista.length - mostra.length === 1 ? '' : 's'}: busque pelo nome.</p>` : '')
      + (!lista.length ? '<p class="peq mut2" style="margin:0">Nenhum evento com esse nome.</p>' : '');
    box.querySelectorAll('[data-ev]').forEach(b => {
      b.onclick = () => {
        const igual = sel && sel.chave === b.dataset.ev && (sel.lista_id || '') === b.dataset.sala;
        sel = igual && !soEste ? null : { chave: b.dataset.ev, lista_id: b.dataset.sala || null };
        desenhar();
      };
    });
  };
  if (busca) busca.oninput = desenhar;
  const nenhum = box.querySelector('.ft-ev-nenhum');
  if (nenhum) nenhum.onclick = () => { sel = null; desenhar(); };
  desenhar();
  return () => {
    if (!sel) return null;
    const ref = F.refDaEscolha(eventos, sel.chave, sel.lista_id);
    // o evento escolhido antes não está na lista (cancelado): fica o que veio
    return ref || (inicial && inicial.chave === sel.chave ? inicial : null);
  };
}

/* ---------------- galeria ---------------- */
const dataCurta = iso => { const d = new Date(iso); return isNaN(d) ? '' : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
const quandoFoto = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }) + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };

/* Miniaturas (até max; a última vira "+N"). legenda: 'autor' (quem e quando), 'evento' (o evento) ou nada.
 * salas: o evento aberto, para mostrar a sala de cada foto. */
export function galeriaHtml(ctx, fotos, { max = 0, legenda = 'autor', salas = null, vazio = '' } = {}) {
  const { B } = ctx;
  if (!fotos.length) return vazio ? `<p class="muted ft-vazio">${vazio}</p>` : '';
  const corte = max && fotos.length > max ? max - 1 : fotos.length;
  const sala = f => { const s = salas && salas.length > 1 ? F.salaDaFoto(f, salas) : null; return s ? s.sala || 'Sem sala' : ''; };
  const tag = f => (f.origem === 'chat' ? 'chat' : f.origem === 'manutencao' ? 'manut.' : '');
  return `<div class="ft-grade">${fotos.slice(0, corte).map((f, i) => {
    const url = ctx.D.urlArquivoJa(f.mini);
    const leg = legenda === 'evento' ? (f.evento ? f.evento.nome : 'Sem evento') : `${f.de || '—'} · ${dataCurta(f.em)}`;
    return `<button class="ft-mini" data-foto-i="${i}" title="${B.esc(f.legenda || leg)}">
      <img alt="${B.esc(f.legenda || 'Foto')}" data-mini="${B.esc(f.mini)}" ${url ? `src="${url}"` : ''} loading="lazy">
      ${tag(f) || sala(f) ? `<span class="ft-tag">${B.esc([sala(f), tag(f)].filter(Boolean).join(' · '))}</span>` : ''}
      ${legenda ? `<span class="ft-leg-m">${f.legenda ? `<b>${B.esc(f.legenda)}</b>` : ''}<small>${B.esc(leg)}</small></span>` : ''}</button>`;
  }).join('')}${corte < fotos.length ? `<button class="ft-mini ft-mais" data-foto-i="${corte}"><b>+${fotos.length - corte}</b><small>ver todas</small></button>` : ''}</div>`;
}

/* Carrega as miniaturas que ainda não estão na memória e abre o visor ao tocar. fotos: a mesma lista da galeria
 * (ou uma função que a devolve na hora). */
export function ligarGaleria(el, ctx, fotos) {
  if (!el) return;
  carregarMinis(el, ctx);
  el.querySelectorAll('[data-foto-i]').forEach(b => {
    b.onclick = () => abrirVisor(ctx, typeof fotos === 'function' ? fotos() : fotos, +b.dataset.fotoI);
  });
}
export function carregarMinis(el, ctx) {
  el.querySelectorAll('img[data-mini]:not([src])').forEach(img => {
    const box = img.closest('.ft-mini, .chat-ft');
    if (box) box.classList.add('carregando');
    ctx.D.urlArquivo(img.dataset.mini).then(url => {
      if (box) box.classList.remove('carregando');
      if (url) img.src = url; else if (box) box.classList.add('sem');
    });
  });
}

/* ---------------- visor (tela cheia) ---------------- */
export function abrirVisor(ctx, fotos, i0 = 0) {
  const { B } = ctx;
  if (!fotos || !fotos.length) return;
  let i = Math.max(0, Math.min(i0, fotos.length - 1));
  const v = document.createElement('div');
  v.className = 'ft-visor';
  v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true'); v.setAttribute('aria-label', 'Foto');
  v.innerHTML = `<div class="ft-v-topo"><span class="ft-v-conta"></span><span class="cresce"></span>
      <a class="icon-btn ft-v-baixar" title="Baixar a foto" aria-label="Baixar a foto">${B.ico('baixar')}</a>
      <button class="icon-btn ft-v-apagar" title="Apagar a foto" aria-label="Apagar a foto">${B.ico('trash')}</button>
      <button class="icon-btn ft-v-fechar" title="Fechar (Esc)" aria-label="Fechar">${B.ico('x')}</button></div>
    <div class="ft-v-palco"><img class="ft-v-img" alt=""><div class="ft-v-msg" hidden></div>
      <button class="ft-v-seta ft-v-ant" aria-label="Foto anterior">‹</button><button class="ft-v-seta ft-v-prox" aria-label="Próxima foto">›</button></div>
    <div class="ft-v-info"></div>`;
  document.body.appendChild(v);
  const q = s => v.querySelector(s);
  const img = q('.ft-v-img'), msg = q('.ft-v-msg');
  let vez = 0;
  const mostrar = () => {
    const f = fotos[i], minha = ++vez;
    q('.ft-v-conta').textContent = fotos.length > 1 ? `${i + 1} de ${fotos.length}` : '';
    q('.ft-v-ant').hidden = i === 0; q('.ft-v-prox').hidden = i === fotos.length - 1;
    q('.ft-v-apagar').hidden = !podeApagar(ctx, f);
    const baixar = q('.ft-v-baixar');
    baixar.removeAttribute('href'); baixar.classList.add('off');
    baixar.download = `foto-${(f.evento && f.evento.nome ? f.evento.nome : 'led').replace(/[^\wÀ-ſ-]+/g, '-').slice(0, 40)}-${String(f.em || '').slice(0, 10)}.jpg`;
    const rota = F.rotaDoEvento(f, ctx.est.listas);
    q('.ft-v-info').innerHTML = `${f.legenda ? `<b>${B.esc(f.legenda)}</b>` : ''}
      <small>${B.esc(f.de || '—')} · ${B.esc(quandoFoto(f.em))}${f.origem !== 'lista' ? ' · ' + B.esc(f.origem === 'chat' ? 'no chat' : 'na manutenção') : ''}</small>
      ${f.evento ? (rota ? `<button class="link ft-v-ev">${B.ico('fixar')} ${B.esc(f.evento.nome)}</button>` : `<small>${B.ico('fixar')} ${B.esc(f.evento.nome)}</small>`) : ''}`;
    const ev = q('.ft-v-ev');
    if (ev) ev.onclick = () => { fechar(); ctx.ir(rota); };
    // primeiro a miniatura (se já tem), depois a foto grande
    const mini = ctx.D.urlArquivoJa(f.mini);
    msg.hidden = true;
    img.hidden = false;
    if (mini) img.src = mini; else img.removeAttribute('src');
    v.classList.add('carregando');
    ctx.D.urlArquivo(f.caminho).then(url => {
      if (minha !== vez) return;
      v.classList.remove('carregando');
      if (url) { img.src = url; baixar.href = url; baixar.classList.remove('off'); return; }
      if (!mini) { img.hidden = true; msg.hidden = false; msg.textContent = ctx.D.sync && ctx.D.sync.online === false ? 'Sem sinal: a foto aparece quando a internet voltar.' : 'A foto ainda está chegando (quem tirou pode estar sem sinal).'; }
    });
  };
  const ir = d => { const n = i + d; if (n < 0 || n >= fotos.length) return; i = n; mostrar(); };
  const tecla = e => { if (document.querySelector('.modal-fundo')) return; if (e.key === 'Escape') fechar(); else if (e.key === 'ArrowLeft') ir(-1); else if (e.key === 'ArrowRight') ir(1); };
  let apagou = false;
  function fechar() { v.remove(); document.removeEventListener('keydown', tecla, true); if (apagou) ctx.atualizar(); }
  document.addEventListener('keydown', tecla, true);
  q('.ft-v-fechar').onclick = fechar;
  q('.ft-v-ant').onclick = () => ir(-1);
  q('.ft-v-prox').onclick = () => ir(1);
  q('.ft-v-palco').addEventListener('click', e => { if (e.target === e.currentTarget) fechar(); });
  // arrastar para o lado passa a foto
  let x0 = null;
  q('.ft-v-palco').addEventListener('touchstart', e => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  q('.ft-v-palco').addEventListener('touchend', e => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 50) ir(dx < 0 ? 1 : -1);
  });
  q('.ft-v-apagar').onclick = async () => {
    const f = fotos[i];
    if (!(await B.confirmar('Apagar esta foto?', `${f.origem === 'chat' ? 'Ela some também da mensagem do chat. ' : ''}Some para todo mundo${f.evento ? ' e do evento <b>' + B.esc(f.evento.nome) + '</b>' : ''}.`, { sim: 'Apagar', perigo: true }))) return;
    try {
      await apagarFoto(ctx, f);
    } catch (e) { B.toast('Não apagou: ' + (e.message || e), { tipo: 'erro' }); return; }
    apagou = true;
    fotos = fotos.filter(x => x.id !== f.id);
    if (!fotos.length) return fechar();
    i = Math.min(i, fotos.length - 1);
    mostrar();
  };
  mostrar();
}

export async function apagarFoto(ctx, f) {
  await ctx.D.excluir('fotos', f.id);
  await ctx.D.apagarArquivos([f.caminho, f.mini]);
  await ctx.D.registrar('foto_apagada', `apagou uma foto de ${f.de || '—'}${f.evento ? ' (' + f.evento.nome + ')' : ''}${f.legenda ? ': "' + f.legenda + '"' : ''}`, f.id);
}

/* O cartão "Fotos" da lista / do evento: + Foto e a galeria. salas: as salas do evento (a página do evento) ou a
 * lista aberta. */
export function cartaoHtml(ctx, fotos, { titulo = 'Fotos', dica = '', salas = null, filtro = '', filtros = null } = {}) {
  const { B } = ctx;
  return `<div class="card ft-cartao"><h2>${B.ico('foto')} ${B.esc(titulo)} <span class="conta">${fotos.length}</span>
      <span class="dir"><button class="btn sm ft-novo">${B.ico('add')} Foto</button></span></h2>
    ${filtros ? `<div class="chips" style="margin:0 0 10px">${filtros.map(([k, t]) => `<button class="chip ${k === filtro ? 'on' : ''}" data-ft-filtro="${B.esc(k)}">${B.esc(t)}</button>`).join('')}</div>` : ''}
    ${galeriaHtml(ctx, fotos, { max: 12, salas, vazio: dica || 'Nenhuma foto ainda. Tire na montagem, no evento ou na volta — fica guardada aqui para a equipe.' })}
  </div>`;
}
