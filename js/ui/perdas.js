/* Tela: Perdas — o histórico de tudo o que sumiu: o que não voltou de evento (fechar o retorno) e o ajuste de
 * inventário para menos ("sumiu no galpão"). Nada disso se apaga: o que aparecer depois fica registrado junto
 * ("Apareceu", com quem e quando), e a perda guarda o nome do evento mesmo se a lista for excluída.
 * Mostra: quanto sumiu, quanto apareceu, o que ainda está sumido, por mês, o que mais some, onde sumiu e tudo
 * em ordem de data. */
import { COR, colunas, legenda, n } from './graficos.js';

let periodo = 'tudo';    // 'tudo' | '12m' | '3m' | '30d'
let origem = 'todas';    // 'todas' | 'evento' | 'inventario'
let busca = '';
let soSumidos = false;
let verTudo = false;
const PERIODOS = [['tudo', 'Desde o começo'], ['12m', '12 meses'], ['3m', '3 meses'], ['30d', '30 dias']];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/* de onde sumiu: o nome do evento (da lista, ou o gravado na perda se a lista foi excluída) ou o ajuste */
export function origemDe(ctx, mv) {
  const { B } = ctx;
  if (mv.tipo !== 'perda') return { nome: 'Ajuste de inventário' + (mv.obs ? ': ' + mv.obs : ''), ir: null };
  const l = mv.lista ? ctx.lista(mv.lista) : null;
  if (l) return { nome: B.nomeLista(l) + (l.os ? ' · OS ' + l.os : ''), ir: 'retorno/' + l.id, quando: l.ida };
  const o = mv.origem;
  if (o && (o.evento || o.sala || o.os)) return { nome: B.nomeLista(o) + (o.os ? ' · OS ' + o.os : '') + ' (lista excluída)', ir: null, quando: o.ida };
  return { nome: 'Lista excluída', ir: null };
}

function inicioDoPeriodo(M, hoje) {
  if (periodo === '30d') return M.D.mais(hoje, -29);
  if (periodo === '3m') return M.D.mais(hoje, -91);
  if (periodo === '12m') return M.D.mais(hoje, -364);
  return null;
}

export function render(ctx) {
  const { B, M } = ctx;
  const hoje = ctx.hoje(), de = inicioDoPeriodo(M, hoje);
  const q = norm(busca);
  const filtrados = ctx.est.movimentos.filter(mv => !M.ehSumico(mv) || (
    (origem === 'todas' || (origem === 'evento') === (mv.tipo === 'perda')) &&
    (!q || norm(ctx.nomeItem(mv.item)).includes(q))));
  const h = M.historicoSumicos(filtrados, { de });
  const regs = soSumidos ? h.registros.filter(r => r.resta > 0) : h.registros;

  // quantos retornos fechados no período tiveram perda
  const retornos = ctx.est.listas.filter(l => l.status === 'retornada' && l.ret && l.ret.em && (!de || l.ret.em.slice(0, 10) >= de));
  const comPerda = retornos.filter(l => h.porLista.has(l.id)).length;

  const stats = `<div class="stats">
    <div class="stat ${h.qtd ? 'vermelho' : ''}"><div class="rot">Sumiram</div><b>${n(h.qtd)}</b><div class="sub">peças em ${h.registros.length} registro${h.registros.length === 1 ? '' : 's'}</div></div>
    <div class="stat verde"><div class="rot">Apareceram depois</div><b>${n(h.apareceu)}</b><div class="sub">voltaram ao inventário</div></div>
    <div class="stat ${h.resta ? 'vermelho' : 'verde'}"><div class="rot">Ainda sumidas</div><b>${n(h.resta)}</b><div class="sub">peças</div></div>
    <div class="stat"><div class="rot">Eventos com perda</div><b>${retornos.length ? comPerda + ' de ' + retornos.length : n(h.porLista.size)}</b><div class="sub">${retornos.length ? 'retornos fechados · ' + Math.round(comPerda / retornos.length * 100) + '%' : 'eventos'}</div></div>
  </div>`;

  // por mês: do primeiro mês com registro (ou do começo do período) até este, no máximo 24
  let porMes = '';
  const meses = [...h.porMes.keys()].sort();
  if (meses.length) {
    const ini = de ? de.slice(0, 7) : meses[0], fim = hoje.slice(0, 7);
    const lista = [];
    for (let [a, m] = ini.split('-').map(Number); (a * 12 + m) <= (+fim.slice(0, 4) * 12 + +fim.slice(5, 7)) && lista.length < 400; m === 12 ? (a++, m = 1) : m++) lista.push(a + '-' + String(m).padStart(2, '0'));
    const mostrar = lista.slice(-24);
    if (mostrar.length > 1) {
      const series = [
        { nome: 'Ainda sumidas', cor: COR.critico, valores: mostrar.map(k => (h.porMes.get(k) || {}).resta || 0) },
        { nome: 'Apareceram depois', cor: COR.agua, valores: mostrar.map(k => (h.porMes.get(k) || {}).apareceu || 0) }
      ];
      porMes = `<section class="mn-sec"><h3>Por mês <small>peças que sumiram</small></h3>${legenda(series)}
        <div class="g-quadro">${colunas({ rotulos: mostrar.map(k => MESES[+k.slice(5) - 1] + (mostrar.length > 12 || k.slice(5) === '01' ? '/' + k.slice(2, 4) : '')), dicas: mostrar.map(k => MESES[+k.slice(5) - 1] + ' de ' + k.slice(0, 4)), series, altura: 180, largura: 720 })}</div></section>`;
    }
  }

  // o que mais some
  const porItem = [...h.porItem.entries()].filter(([, v]) => !soSumidos || v.resta > 0);
  const tabItens = porItem.length ? `<section class="mn-sec"><h3>O que mais some <small>toque para ver o item</small></h3>
    <table class="tab resp"><thead><tr><th>Item</th><th class="n">Sumiram</th><th class="n">Apareceram</th><th class="n">Ainda sumidos</th><th class="n">Eventos</th><th class="n">Última vez</th></tr></thead><tbody>
    ${porItem.map(([id, v]) => `<tr class="clic" data-item="${B.esc(id)}"><td class="primeira">${B.esc(ctx.nomeItem(id))}</td>
      <td class="n" data-r="sumiram"><b>${n(v.qtd)}</b>${v.vezes > 1 ? ` <span class="mut2 peq">(${v.vezes}×)</span>` : ''}</td>
      <td class="n" data-r="apareceram">${v.apareceu ? `<span class="verde">${n(v.apareceu)}</span>` : '—'}</td>
      <td class="n" data-r="ainda sumidos">${v.resta ? `<b class="vermelho">${n(v.resta)}</b>` : '<span class="verde">0</span>'}</td>
      <td class="n" data-r="eventos">${v.listas.size || '—'}</td>
      <td class="n" data-r="última vez">${B.dataBR(v.ultima, true)}</td></tr>`).join('')}
    </tbody></table></section>` : '';

  // onde sumiu (eventos)
  const porLista = [...h.porLista.entries()].filter(([, v]) => !soSumidos || v.resta > 0);
  const eventos = porLista.length ? `<section class="mn-sec"><h3>Onde sumiu <small>eventos, do mais recente</small></h3>
    ${porLista.slice(0, verTudo ? 9999 : 12).map(([lid, v]) => {
      const o = origemDe(ctx, v.itens[0].mov);
      return `<button class="alerta-it ${v.resta ? 'alto' : ''}" ${o.ir ? `data-ir="${B.esc(o.ir)}"` : 'disabled style="cursor:default"'}>${B.ico('listas')}<span class="cresce"><b>${B.esc(o.nome)}</b> — ${n(v.qtd)} peça${v.qtd === 1 ? '' : 's'}${v.apareceu ? ` <span class="verde">· ${n(v.apareceu)} apareceram</span>` : ''}
        <small>${B.esc(v.itens.map(r => n(r.qtd) + ' × ' + ctx.nomeItem(r.item)).join(', '))}</small>
        <small>retorno fechado ${B.dataBR(v.ultima, true)}${v.itens[0].mov.por ? ' por ' + B.esc(v.itens[0].mov.por) : ''}</small></span></button>`;
    }).join('<div style="height:6px"></div>')}
    ${porLista.length > 12 && !verTudo ? `<button class="link ver-tudo" style="margin-top:8px">Ver os ${porLista.length} eventos</button>` : ''}</section>` : '';

  // tudo em ordem de data
  const podeVoltar = ctx.pode('estoque') || ctx.pode('retorno');
  const historico = regs.length ? `<section class="mn-sec"><h3>Histórico completo <small>${regs.length} registro${regs.length === 1 ? '' : 's'} · nunca se apaga</small></h3>
    ${regs.slice(0, verTudo ? 99999 : 60).map(r => {
      const o = origemDe(ctx, r.mov);
      return `<div class="linha-flex" style="padding:8px 0;border-bottom:1px solid var(--line)">
        <span class="cresce peq"><b class="vermelho">${n(r.qtd)} ×</b> <a href="#/item/${B.esc(r.item)}"><b>${B.esc(ctx.nomeItem(r.item))}</b></a>
          ${r.apareceu ? ` <span class="verde">· ${n(r.apareceu)} apareceram</span>` : ''}${r.resta === 0 ? ' ' + B.pill('recuperado', 'verde') : ''}<br>
          <span class="mut2">${B.dataBR(r.data, true)} · ${o.ir ? `<a href="#/${B.esc(o.ir)}">${B.esc(o.nome)}</a>` : B.esc(o.nome)}${r.mov.por ? ' · ' + B.esc(r.mov.por) : ''}</span></span>
        ${r.resta > 0 && podeVoltar ? `<button class="btn sm apareceu" data-id="${B.esc(r.mov.id)}" data-resta="${r.resta}">Apareceu</button>` : ''}</div>`;
    }).join('')}
    ${regs.length > 60 && !verTudo ? `<button class="link ver-tudo" style="margin-top:8px">Ver os ${regs.length} registros</button>` : ''}</section>` : '';

  const vazio = !h.registros.length ? `<div class="card vazio">${busca || origem !== 'todas' || periodo !== 'tudo' ? 'Nada sumiu com esse filtro.' : 'Nada sumiu até agora. 👏<br><span class="peq mut2">Quando um retorno fecha com falta, ou alguém ajusta o inventário para menos, aparece aqui.</span>'}</div>` : '';

  return `
  <button class="voltar" data-ir="estoque">${B.ico('back')} Estoque</button>
  <div class="cab"><div><h1>Perdas</h1><div class="sub">Tudo o que não voltou dos eventos ou sumiu do inventário. O histórico nunca se apaga: o que aparecer depois fica registrado junto.</div></div></div>
  <div class="card">
    <div class="chips">${PERIODOS.map(([k, t]) => `<button class="chip ${periodo === k ? 'on' : ''}" data-per="${k}">${t}</button>`).join('')}</div>
    <div class="grade g2 m1" style="margin-top:10px">
      <label class="campo"><span>De onde</span><select class="f-orig"><option value="todas" ${origem === 'todas' ? 'selected' : ''}>Eventos e inventário</option><option value="evento" ${origem === 'evento' ? 'selected' : ''}>Só o que não voltou de evento</option><option value="inventario" ${origem === 'inventario' ? 'selected' : ''}>Só ajuste de inventário (sumiu no galpão)</option></select></label>
      <label class="campo"><span>Buscar item</span><input type="search" class="f-busca" value="${B.esc(busca)}" placeholder="Ex.: RJ45, powercon…"></label>
    </div>
    <div class="chips" style="margin-top:10px"><button class="chip ${soSumidos ? 'on' : ''} f-sumidos">Só o que ainda está sumido</button></div>
  </div>
  ${vazio || `<div class="card mn-acomp">${stats}${porMes}${tabItens}${eventos}${historico}</div>`}`;
}

export async function marcarApareceu(ctx, idPerda, resta) {
  const { B, M } = ctx;
  const perda = ctx.est.movimentos.find(m => m.id === idPerda);
  if (!perda) return;
  const v = await B.pedirNumero('Quantos apareceram?', { rotulo: ctx.nomeItem(perda.item), valor: resta, max: resta });
  if (!v) return;
  const mv = M.recuperarPerda(perda, { novoId: ctx.novoId, hoje: ctx.hoje(), por: ctx.quem(), qtd: Math.min(v, resta) });
  await ctx.D.salvar('movimentos', mv, { silencioso: true });
  const o = origemDe(ctx, perda);
  await ctx.D.registrar('perda_recuperada', `registrou que ${mv.qtd} × ${ctx.nomeItem(perda.item)} apareceram (${o.nome})`, perda.lista || perda.item);
  ctx.atualizar();
}

export function ligar(el, ctx) {
  el.querySelectorAll('[data-ir]').forEach(b => { b.onclick = () => ctx.ir(b.dataset.ir); });
  el.querySelectorAll('[data-per]').forEach(b => { b.onclick = () => { periodo = b.dataset.per; verTudo = false; ctx.atualizar(); }; });
  el.querySelector('.f-orig').onchange = e => { origem = e.target.value; ctx.atualizar(); };
  const bu = el.querySelector('.f-busca');
  bu.addEventListener('input', () => { busca = bu.value; clearTimeout(bu._t); bu._t = setTimeout(ctx.atualizar, 250); });
  el.querySelector('.f-sumidos').onclick = () => { soSumidos = !soSumidos; ctx.atualizar(); };
  el.querySelectorAll('.ver-tudo').forEach(b => { b.onclick = () => { verTudo = true; ctx.atualizar(); }; });
  el.querySelectorAll('tr[data-item]').forEach(tr => { tr.onclick = () => ctx.ir('item/' + tr.dataset.item); });
  el.querySelectorAll('.apareceu').forEach(b => { b.onclick = () => marcarApareceu(ctx, b.dataset.id, +b.dataset.resta); });
}
