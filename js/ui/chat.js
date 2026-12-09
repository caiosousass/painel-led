/* Chat da equipe — fica fora das telas: um botão redondo no canto (com as não lidas) que abre o painel da conversa,
 * e recolhe de novo. Uma conversa só, com todo mundo do app. O sino manda a mensagem como ALERTA, para todos ou para
 * uma pessoa: na tela de quem recebe aparece um aviso por cima de tudo (com som e vibração) até tocar "Ciente"; quem
 * mandou vê quem já deu ciente e quem falta. Só chega com o app aberto (mesmo em segundo plano); quem estava com o
 * app fechado vê o alerta quando abrir. As contas ficam em js/chat.js. */
import * as C from '../chat.js';

let raizChat = null;
let ctxC = null;
let aberto = false;        // o painel está aberto (lembra neste aparelho)
let modoAlerta = false;    // o sino está ligado: a próxima mensagem vai como alerta
let paraSel = 'todos';
let alertaNaTela = null;   // id do alerta mostrado por cima de tudo
const tocados = new Set(); // alertas que já tocaram o som neste aparelho
const LIMITE = 200;        // mensagens mostradas (as mais novas)

const lerAberto = () => { try { return localStorage.getItem('led-chat') === 'aberto'; } catch (e) { return false; } };
const gravarAberto = v => { try { localStorage.setItem('led-chat', v ? 'aberto' : 'fechado'); } catch (e) { /* vale até recarregar */ } };
// quem sou eu no chat: na nuvem, o id do login; no modo local (sem login), o nome
function eu(ctx) {
  const u = ctx.usuario;
  if (!u) return null;
  return { id: ctx.D.modo === 'nuvem' ? u.id : 'local:' + u.nome, nome: u.nome };
}
const hora = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
const diaLocal = iso => { const d = new Date(iso); return isNaN(d) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ehMeu = (m, e) => !!e && (m.de_id ? m.de_id === e.id : m.de === e.nome);

export function montar(ctx) {
  ctxC = ctx;
  if (!ctx.usuario) return;
  if (raizChat) raizChat.remove();
  const { B } = ctx;
  aberto = lerAberto();
  raizChat = document.createElement('div');
  raizChat.className = 'chat-raiz';
  raizChat.innerHTML = `
    <button class="chat-bolha" title="Chat da equipe" aria-label="Abrir o chat da equipe">${B.ico('chat')}<span class="chat-badge" hidden></span></button>
    <section class="chat-painel" aria-label="Chat da equipe" hidden>
      <header class="chat-topo"><div class="cresce"><b>Chat da equipe</b><small class="chat-sub"></small></div>
        <button class="icon-btn chat-fechar" title="Recolher" aria-label="Recolher o chat">${B.ico('x')}</button></header>
      <div class="chat-aviso" hidden></div>
      <div class="chat-lista"></div>
      <div class="chat-op-alerta" hidden><span>${B.ico('sino')} Alerta para</span><select class="chat-para"></select>
        <small>aparece na tela da pessoa até ela tocar "Ciente"</small></div>
      <div class="chat-escrever">
        <button class="icon-btn chat-sino" title="Mandar como alerta (para todos ou uma pessoa)" aria-label="Mandar como alerta" aria-pressed="false">${B.ico('sino')}</button>
        <textarea class="chat-texto" rows="1" maxlength="${C.MAX_TEXTO}" placeholder="Mensagem para a equipe…" aria-label="Mensagem"></textarea>
        <button class="btn pri chat-enviar" title="Enviar" aria-label="Enviar">${B.ico('enviar')}</button>
      </div>
    </section>
    <div class="chat-alerta-fundo" hidden></div>`;
  document.body.appendChild(raizChat);
  ligar();
  desenhar({ rolar: true });
}

/* Os dados mudaram (outro aparelho, ou eu): redesenha a conversa e vê se chegou alerta */
export function mudou(ctx, origem) {
  ctxC = ctx;
  if (!raizChat || origem === 'sync') return;
  desenhar({});
}

function ligar() {
  const q = s => raizChat.querySelector(s);
  q('.chat-bolha').onclick = () => abrir(true);
  q('.chat-fechar').onclick = () => abrir(false);
  q('.chat-sino').onclick = () => { modoAlerta = !modoAlerta; desenharEscrever(); if (modoAlerta) q('.chat-para').focus(); else q('.chat-texto').focus(); };
  q('.chat-para').onchange = e => { paraSel = e.target.value; desenharEscrever(); };
  const ta = q('.chat-texto');
  const ajustar = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'; };
  ta.oninput = ajustar;
  // Enter envia; Shift+Enter quebra a linha
  ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); enviar(); } };
  q('.chat-enviar').onclick = () => enviar();
  // ciente direto na conversa (o alerta que veio para mim)
  q('.chat-lista').onclick = e => { const b = e.target.closest('[data-ciente]'); if (b) darCiente(b.dataset.ciente); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') desenhar({}); });
}

function abrir(v) {
  aberto = v;
  gravarAberto(v);
  if (v) pedirNotificacao();
  desenhar({ rolar: true });
  if (v) { const ta = raizChat.querySelector('.chat-texto'); if (ta && window.matchMedia('(min-width:900px)').matches) ta.focus(); }
}

async function enviar() {
  const ctx = ctxC, e = eu(ctx);
  const ta = raizChat.querySelector('.chat-texto');
  const dest = paraSel === 'todos' ? null : C.destinatarios(ctx.est.equipe, ctx.est.chat, e).find(p => p.id === paraSel);
  const m = C.novaMensagem({ texto: ta.value, eu: e, agora: ctx.agora(), novoId: ctx.novoId, alerta: modoAlerta ? { para: dest ? dest.id : 'todos', nome: dest ? dest.nome : 'Todos' } : null });
  if (!m) { ta.focus(); return; }
  try {
    await ctx.D.salvar('chat', m);
  } catch (err) { ctx.B.toast('Não enviou: ' + (err.message || err), { tipo: 'erro' }); return; }
  if (m.tipo === 'alerta') ctx.B.toast(`Alerta enviado para ${m.para_nome}.`);
  ta.value = ''; ta.style.height = 'auto';
  modoAlerta = false;
  desenhar({ rolar: true });
  ta.focus();
}

async function darCiente(id) {
  const ctx = ctxC, e = eu(ctx);
  const a = (ctx.est.chat || []).find(x => x.id === id);
  if (!a || !e) return;
  alertaNaTela = null;
  try { await ctx.D.salvar('chat', C.novoCiente({ alerta: a, eu: e, agora: ctx.agora(), novoId: ctx.novoId })); }
  catch (err) { ctx.B.toast('Não registrou o ciente: ' + (err.message || err), { tipo: 'erro' }); }
  desenhar({});
}

/* ---------- desenho ---------- */
function desenhar({ rolar }) {
  const ctx = ctxC;
  if (!raizChat || !ctx || !ctx.usuario) return;
  const { B } = ctx;
  const q = s => raizChat.querySelector(s);
  const e = eu(ctx), chat = ctx.est.chat || [];
  const conv = C.conversa(chat);
  const lido = ctx.D.meta('chat_lido:' + e.id) || '';
  const visivel = typeof document === 'undefined' || document.visibilityState !== 'hidden';

  // o botão e o painel
  q('.chat-bolha').hidden = aberto;
  q('.chat-painel').hidden = !aberto;
  const nl = C.naoLidas(chat, e, lido);
  const badge = q('.chat-badge');
  badge.hidden = !nl || aberto;
  badge.textContent = nl > 99 ? '99+' : String(nl);
  const eq = ctx.est.equipe && ctx.est.equipe.pessoas ? ctx.est.equipe.pessoas.length : 0;
  q('.chat-sub').textContent = eq ? `${eq} pessoa${eq === 1 ? '' : 's'} da equipe` : 'Todo mundo do app';

  // o banco ainda sem o chat (o supabase-led.sql novo não foi rodado): avisa em vez de perder mensagem calado
  const erro = ctx.D.sync && ctx.D.sync.erro;
  const semBanco = ctx.D.modo === 'nuvem' && erro && /chat/.test(erro);
  const av = q('.chat-aviso');
  av.hidden = !semBanco && ctx.D.modo === 'nuvem';
  av.innerHTML = semBanco ? `${B.ico('alerta')} O banco ainda não aceita o chat: as mensagens ficam só neste aparelho. ${ctx.admin() ? 'Rode o <b>supabase-led.sql</b> de novo no Supabase (SQL Editor → Run).' : 'Avise o administrador.'}`
    : ctx.D.modo !== 'nuvem' ? 'Modo local: o chat fica só neste aparelho.' : '';

  if (aberto) {
    const lista = q('.chat-lista');
    const pertoDoFim = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 80;
    lista.innerHTML = listaHtml(ctx, conv.slice(-LIMITE), e, conv.length > LIMITE);
    if (rolar || pertoDoFim) lista.scrollTop = lista.scrollHeight;
    // abriu e está vendo: tudo lido
    const ultimo = conv.length ? conv[conv.length - 1].em : '';
    if (visivel && ultimo && ultimo > lido) ctx.D.setMeta('chat_lido:' + e.id, ultimo).then(() => { badge.hidden = true; });
    desenharEscrever();
  }
  desenharAlerta(ctx, chat, e);
}

function listaHtml(ctx, conv, e, cortou) {
  const { B } = ctx;
  if (!conv.length) return '<p class="chat-vazio">Nenhuma mensagem ainda. Escreva para a equipe toda — e use o sino para mandar um alerta.</p>';
  let html = cortou ? `<p class="chat-vazio">Mostrando as ${LIMITE} mensagens mais recentes.</p>` : '';
  let diaAnt = '', autorAnt = '', emAnt = 0;
  const hoje = diaLocal(new Date().toISOString());
  for (const m of conv) {
    const dia = diaLocal(m.em);
    if (dia !== diaAnt) { html += `<div class="chat-dia">${dia === hoje ? 'Hoje' : B.esc(B.dataSemana(dia))}</div>`; diaAnt = dia; autorAnt = ''; }
    const meu = ehMeu(m, e), t = new Date(m.em).getTime();
    const mostraNome = !meu && (autorAnt !== (m.de_id || m.de) || t - emAnt > 5 * 60000 || m.tipo === 'alerta');
    autorAnt = m.de_id || m.de; emAnt = t;
    const texto = B.esc(m.texto).replace(/\n/g, '<br>');
    if (m.tipo !== 'alerta') {
      html += `<div class="chat-msg ${meu ? 'meu' : ''}">${mostraNome ? `<b class="chat-nome">${B.esc(m.de)}</b>` : ''}<div class="chat-balao">${texto}<span class="chat-hora">${hora(m.em)}</span></div></div>`;
      continue;
    }
    // alerta: quem mandou (e o administrador) acompanha quem deu ciente; quem recebeu dá ciente aqui também
    const paraMim = C.alertaPara(m, e), meuCiente = m.cientes.find(c => ehMeu(c, e));
    let rodape = '';
    if (meu || ctx.admin()) {
      const falta = C.aguardandoCiente(m, ctx.est.equipe, ctx.est.chat);
      rodape = `${m.cientes.length ? `<span class="ok">Ciente: ${m.cientes.map(c => B.esc(c.de) + ' ' + hora(c.em)).join(', ')}</span>` : ''}${falta.length ? `<span class="falta">${m.cientes.length ? ' · ' : ''}aguardando: ${falta.map(p => B.esc(p.nome)).join(', ')}</span>` : m.cientes.length ? '' : '<span class="falta">aguardando ciente</span>'}`;
    } else if (paraMim) {
      rodape = meuCiente ? `<span class="ok">Você deu ciente às ${hora(meuCiente.em)}</span>` : `<button class="btn sm pri" data-ciente="${B.esc(m.id)}">Ciente</button>`;
    }
    html += `<div class="chat-msg alerta ${meu ? 'meu' : ''}">${mostraNome ? `<b class="chat-nome">${B.esc(m.de)}</b>` : ''}<div class="chat-balao">
      <div class="chat-alerta-tit">${B.ico('sino')} Alerta para ${B.esc(m.para === 'todos' ? 'todos' : m.para_nome || '—')}</div>${texto}<span class="chat-hora">${hora(m.em)}</span>
      ${rodape ? `<div class="chat-ciente">${rodape}</div>` : ''}</div></div>`;
  }
  return html;
}

function desenharEscrever() {
  const ctx = ctxC, { B } = ctx;
  const q = s => raizChat.querySelector(s);
  const dests = C.destinatarios(ctx.est.equipe, ctx.est.chat, eu(ctx));
  if (paraSel !== 'todos' && !dests.some(p => p.id === paraSel)) paraSel = 'todos';
  const sel = q('.chat-para');
  sel.innerHTML = `<option value="todos">Todos</option>${dests.map(p => `<option value="${B.esc(p.id)}">${B.esc(p.nome)}</option>`).join('')}`;
  sel.value = paraSel;
  q('.chat-op-alerta').hidden = !modoAlerta;
  q('.chat-sino').classList.toggle('on', modoAlerta);
  q('.chat-sino').setAttribute('aria-pressed', String(modoAlerta));
  q('.chat-escrever').classList.toggle('alerta', modoAlerta);
  const nome = paraSel === 'todos' ? 'todos' : (dests.find(p => p.id === paraSel) || {}).nome;
  q('.chat-texto').placeholder = modoAlerta ? `Alerta para ${nome}…` : 'Mensagem para a equipe…';
  q('.chat-enviar').title = modoAlerta ? `Enviar alerta para ${nome}` : 'Enviar';
}

/* O alerta por cima de tudo: o mais antigo que ainda espera o meu ciente */
function desenharAlerta(ctx, chat, e) {
  const { B } = ctx;
  const fundo = raizChat.querySelector('.chat-alerta-fundo');
  const pend = C.alertasPendentes(chat, e, { agora: ctx.agora() });
  if (!pend.length) { fundo.hidden = true; alertaNaTela = null; return; }
  const a = pend[0];
  if (alertaNaTela === a.id && !fundo.hidden) return;
  alertaNaTela = a.id;
  fundo.hidden = false;
  fundo.innerHTML = `<div class="chat-alerta-caixa" role="alertdialog" aria-labelledby="chat-alerta-t">
    <div class="chat-alerta-ico">${B.ico('sino')}</div>
    <h3 id="chat-alerta-t">Alerta de ${B.esc(a.de)}</h3>
    <p class="chat-alerta-txt">${B.esc(a.texto).replace(/\n/g, '<br>')}</p>
    <small>${a.para === 'todos' ? 'Para todos' : 'Para você'} · ${B.esc(B.dataSemana(diaLocal(a.em)))} às ${hora(a.em)}${pend.length > 1 ? ` · mais ${pend.length - 1} alerta${pend.length > 2 ? 's' : ''} depois deste` : ''}</small>
    <button class="btn pri grande cheio chat-ok">${B.ico('check')} Ciente</button>
    <button class="link chat-responder">Ciente e responder no chat</button></div>`;
  fundo.querySelector('.chat-ok').onclick = () => darCiente(a.id);
  fundo.querySelector('.chat-responder').onclick = async () => { await darCiente(a.id); abrir(true); };
  if (!tocados.has(a.id)) {
    tocados.add(a.id);
    tocar();
    if (document.visibilityState === 'hidden') notificar(`Alerta de ${a.de}`, a.texto);
  }
}

/* som (3 bipes) e vibração; o navegador pode bloquear o som até a pessoa tocar na tela uma vez */
function tocar() {
  try { if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 300]); } catch (e) { /* sem vibração */ }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = new AC();
    [0, 0.35, 0.7].forEach(t => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'square'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ac.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ac.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.25);
      o.connect(g); g.connect(ac.destination);
      o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.26);
    });
    setTimeout(() => ac.close().catch(() => {}), 1500);
  } catch (e) { /* sem som */ }
}
function pedirNotificacao() {
  try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {}); } catch (e) { /* sem notificação */ }
}
function notificar(titulo, corpo) {
  try { if ('Notification' in window && Notification.permission === 'granted') new Notification(titulo, { body: corpo, icon: 'icons/icon-192.png', tag: 'led-alerta' }); } catch (e) { /* sem notificação */ }
}
