/* Tela: o projeto inteiro do evento — todas as folhas de todas as salas numa tela só, na ordem do PDF
 * (cada sala com o título e as técnicas, numeração corrida, e no fim as listas). Dá para ver tudo sem trocar de
 * sala; cada folha abre na sala dela para editar, ou sai do projeto (Excluir). "+ Folha" de cada sala abre a sala
 * já com a janela de acrescentar. */
import { folhasDoEvento, folhasDaLista, svgDaFolha, NOME_FOLHA } from './projeto.js';
import { abrirNaFolha, tirarFolha, ordenarFolhas, folhasExcluidas, restaurarFolhas } from './projsala.js';
import { editavel } from './lista.js';
import { pdfDoEvento } from './evento.js';

const TAM = ['p', 'm', 'g'];   // folhas pequenas (3 por linha), médias (2), grandes (1)
const tamanho = () => (TAM.includes(localStorage.getItem('pj-ev-tam')) ? localStorage.getItem('pj-ev-tam') : 'm');

export function render(ctx, [grupo]) {
  const { B, M } = ctx;
  const salas = M.salasDoEvento(ctx.est.listas, grupo);
  if (!salas.length) return `<button class="voltar" data-ir="listas">${B.ico('back')} Listas</button><div class="card vazio">Evento não encontrado (as salas podem ter sido excluídas).</div>`;
  const vivas = salas.filter(l => l.status !== 'cancelada'), l0 = salas[0];
  const ev = folhasDoEvento(ctx, vivas);
  const pode = l => editavel(l) && ctx.pode('listas');
  const tam = tamanho();
  const nome = f => (f.nome || NOME_FOLHA[f.tipo] || 'Folha') + (f.partes > 1 ? ' ' + f.parte : '');
  const num = o => (o.n == null ? 'Título' : `Folha ${String(o.n).padStart(2, '0')}/${String(ev.total).padStart(2, '0')}`);
  // alca: dá para arrastar a folha entre as da sala dela (a ordem da sala)
  const cartao = (o, k, alca) => { const { folha, lista } = o; return `<div class="pe-folha" data-k="${k}">
      <div class="proj-prev pe-ver" data-k="${k}" title="Abrir para editar">${svgDaFolha(ctx, lista, folha)}</div>
      <div class="pe-rod">${alca ? B.alcaHtml('Arraste para mudar a folha de lugar na sala (ou use ← →)') : ''}<span class="cresce">${o.n == null ? "<b>Folha de título</b>" : `<b>${B.esc(num(o))}</b> · ${B.esc(nome(folha))}`}${vivas.length > 1 ? ` <span class="mut2">· ${B.esc(lista.sala || 'Sem sala')}</span>` : ''}</span>
        <button class="btn sm pe-editar" data-k="${k}">${pode(lista) ? 'Editar' : 'Abrir'}</button>${pode(lista) ? `<button class="btn sm danger pe-tirar" data-k="${k}" title="Tirar esta folha do projeto">Excluir</button>` : ''}</div></div>`; };

  // por sala (as técnicas) e, no fim, as listas — como no PDF
  const blocos = [];
  vivas.forEach(l => {
    const fs = ev.folhas.map((o, k) => [o, k]).filter(([o]) => o.lista === l && !o.fim);
    blocos.push(`<div class="card"><h2><span class="sala-tag">SALA</span>${B.esc(l.sala || 'Sem sala')} <span class="conta">${fs.length}</span>
      <span class="dir">${pode(l) && fs.length > 1 ? `<button class="btn sm pe-ordem" data-id="${B.esc(l.id)}" title="Mudar a ordem das folhas desta sala">⇅ Ordem</button>` : ''}${pode(l) ? `<button class="btn sm pe-nova" data-id="${B.esc(l.id)}" title="Acrescentar uma folha nesta sala (em branco, com imagem ou cópia) — ou pôr de volta uma excluída">+ Folha</button>` : ''}${pode(l) && folhasExcluidas(l).length ? `<button class="btn sm pe-restaurar" data-id="${B.esc(l.id)}" title="Pôr de volta as folhas excluídas: ${B.esc(folhasExcluidas(l).join(', '))}">↺ Restaurar folhas</button>` : ''}<button class="btn sm" data-ir="projeto/${B.esc(l.id)}">Abrir o projeto da sala</button></span></h2>
      ${fs.length ? `<div class="pe-grade pe-${tam}" data-id="${B.esc(l.id)}">${fs.map(([o, k]) => cartao(o, k, pode(l) && fs.length > 1)).join('')}</div>` : folhasExcluidas(l).length ? `<p class="muted">As folhas de desenho desta sala foram excluídas. A lista dela continua igual (e vai no fim do PDF, se não foi excluída também).${pode(l) ? ' Para trazer de volta: <b>↺ Restaurar folhas</b>.' : ''}</p>` : '<p class="muted">Sem folhas de desenho: ponha um painel com modelo e medida (L × A).</p>'}</div>`);
  });
  const listas = ev.folhas.map((o, k) => [o, k]).filter(([o]) => o.fim);
  if (listas.length) blocos.push(`<div class="card"><h2>Listas de material <span class="conta">${listas.length}</span><span class="dir peq mut2">no fim do PDF</span></h2>
    <div class="pe-grade pe-${tam}">${listas.map(([o, k]) => cartao(o, k)).join('')}</div></div>`);
  const canceladas = salas.length - vivas.length;

  return `
  <button class="voltar" data-ir="evento/${B.esc(grupo)}">${B.ico('back')} Evento: ${B.esc(l0.evento || 'sem nome')}</button>
  <div class="cab"><div class="cresce"><h1><span class="sala-tag">PROJETO</span>${B.esc(l0.evento || 'Evento sem nome')}</h1>
    <div class="sub">${l0.os ? 'OS ' + B.esc(l0.os) + ' · ' : ''}${ev.folhas.length} folha${ev.folhas.length === 1 ? '' : 's'} · ${vivas.length} sala${vivas.length === 1 ? '' : 's'}${canceladas ? ` <span class="mut2">(${canceladas} cancelada${canceladas === 1 ? '' : 's'} fora)</span>` : ''}</div></div>
    <div class="acoes"><button class="btn pri pe-pdf">${B.ico('print')} PDF de todas as salas</button></div></div>
  <div class="linha-flex pe-barra" style="gap:6px;flex-wrap:wrap;margin-bottom:12px">
    <span class="peq mut2">Tamanho das folhas:</span>
    ${[['p', 'Pequenas'], ['m', 'Médias'], ['g', 'Grandes']].map(([v, t]) => `<button class="btn sm pe-tam ${v === tam ? 'on' : ''}" data-tam="${v}">${t}</button>`).join('')}
    <span class="cresce"></span><span class="peq mut2">Toque numa folha para editar na sala dela · segure a alça ⠿ e arraste para mudar a ordem.</span>
  </div>
  ${ev.folhas.length || vivas.some(l => folhasExcluidas(l).length) ? blocos.join('') : '<div class="card vazio">Nenhuma folha ainda: ponha painéis com modelo e medida nas salas.</div>'}`;
}

export function ligar(el, ctx, [grupo]) {
  const { M } = ctx;
  el.querySelectorAll('[data-ir]').forEach(b => { b.onclick = () => ctx.ir(b.dataset.ir); });
  const vivas = M.salasDoEvento(ctx.est.listas, grupo).filter(l => l.status !== 'cancelada');
  if (!vivas.length) return;
  const ev = folhasDoEvento(ctx, vivas);
  const pdf = el.querySelector('.pe-pdf');
  if (pdf) pdf.onclick = () => pdfDoEvento(ctx, grupo, pdf);
  el.querySelectorAll('.pe-tam').forEach(b => { b.onclick = () => { localStorage.setItem('pj-ev-tam', b.dataset.tam); ctx.atualizar(); }; });
  const abrir = k => { const o = ev.folhas[+k]; if (o) abrirNaFolha(ctx, o.lista.id, o.i); };
  el.querySelectorAll('.pe-ver, .pe-editar').forEach(b => { b.onclick = () => abrir(b.dataset.k); });
  el.querySelectorAll('.pe-tirar').forEach(b => {
    b.onclick = () => {
      const o = ev.folhas[+b.dataset.k];
      if (!o) return;
      const lista = o.lista, fs0 = folhasDaLista(ctx, lista, { hoje: ctx.hoje() });
      return tirarFolha(ctx, lista, o.folha, fs0, async pj => {
        lista.projeto = pj;
        await ctx.D.salvar('listas', lista, { silencioso: true });
        ctx.atualizar();
      }, { desfaz: false });
    };
  });
  // arrastar uma folha na grade da sala: a ordem nova da sala (a lista que está no fim do PDF continua no fim)
  el.querySelectorAll('.pe-grade[data-id]').forEach(g => ctx.B.arrastavel(g, {
    caixa: '.pe-grade', item: '.pe-folha', alca: '.alca',
    aoSoltar: async () => {
      const l = ctx.lista(g.dataset.id);
      if (!l) return;
      const chaves = [];
      for (const c of g.querySelectorAll('.pe-folha[data-k]')) { const o = ev.folhas[+c.dataset.k]; if (o && !chaves.includes(o.folha.tipo)) chaves.push(o.folha.tipo); }
      if (ev.folhas.some(o => o.lista === l && o.fim) && !chaves.includes('lista')) chaves.push('lista');
      l.projeto = Object.assign({}, l.projeto, { ordem: chaves });
      await ctx.D.salvar('listas', l, { silencioso: true });
      ctx.atualizar();
    }
  }));
  el.querySelectorAll('.pe-restaurar').forEach(b => {
    b.onclick = () => {
      const l = ctx.lista(b.dataset.id);
      if (l) restaurarFolhas(ctx, l, async pj => { l.projeto = pj; await ctx.D.salvar('listas', l, { silencioso: true }); ctx.atualizar(); });
    };
  });
  el.querySelectorAll('.pe-ordem').forEach(b => {
    b.onclick = () => {
      const l = ctx.lista(b.dataset.id);
      if (l) ordenarFolhas(ctx, l, async pj => { l.projeto = pj; await ctx.D.salvar('listas', l, { silencioso: true }); ctx.atualizar(); });
    };
  });
  el.querySelectorAll('.pe-nova').forEach(b => {
    b.onclick = () => {
      // abre a sala na última folha de desenho dela, com a janela de acrescentar
      const l = ctx.lista(b.dataset.id);
      if (!l) return;
      const fs = folhasDaLista(ctx, l, { hoje: ctx.hoje() });
      let i = fs.length - 1;
      while (i > 0 && (fs[i].tipo === 'lista')) i--;
      abrirNaFolha(ctx, l.id, i, { nova: true });
    };
  });
}
