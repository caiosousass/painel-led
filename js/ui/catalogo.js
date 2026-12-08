/* Tela: Catálogo — os itens do setor (a "lista zerada"), com quantidade de inventário e dados do painel. */
import { ID_CATEGORIAS } from '../dados.js';

let busca = '';

/* "05/12/2026 14:32" */
function dataHora(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/* Histórico de um item: o que foi salvo no Catálogo e as contagens do Estoque (registro de atividade, que não se apaga) */
const ACOES_ITEM = ['catalogo', 'inventario'];
function historicoDo(ctx, id) {
  return ctx.est.atividade.filter(a => a.ref === id && ACOES_ITEM.includes(a.acao)).sort((a, b) => String(b.em).localeCompare(String(a.em)));
}
/* última vez que cada item mudou: { em, por } — do histórico; item que nunca foi mexido mostra quando foi gravado */
function ultimas(ctx) {
  const m = new Map();
  for (const a of ctx.est.atividade) {
    if (!a.ref || !ACOES_ITEM.includes(a.acao)) continue;
    const x = m.get(a.ref);
    if (!x || String(a.em) > String(x.em)) m.set(a.ref, { em: a.em, por: a.por });
  }
  for (const c of ctx.est.catalogo) if (!m.has(c.id) && c.atualizado_em) m.set(c.id, { em: c.atualizado_em, por: c.atualizado_por || '' });
  return m;
}

export function render(ctx, [abrir]) {
  const { B, M } = ctx;
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const q = norm(busca);
  const atual = M.estoqueAtual(ctx.est.catalogo, ctx.est.movimentos);
  const ult = ultimas(ctx);
  // a última mudança no catálogo inteiro (qual item, quando, quem)
  let maisRecente = null;
  for (const c of ctx.est.catalogo) { const u = ult.get(c.id); if (u && (!maisRecente || String(u.em) > String(maisRecente.em))) maisRecente = Object.assign({ nome: c.nome }, u); }
  // sem busca, mostra também a categoria ainda vazia (acabou de ser criada)
  const grupos = ctx.ORDEM_CAT.map(k => [k, ctx.est.catalogo.filter(c => c.cat === k && (!q || norm(c.nome).includes(q))).sort((a, b) => (a.ordem || 0) - (b.ordem || 0))]).filter(g => g[1].length || !q);
  const sup = ctx.pode('catalogo');
  if (abrir) setTimeout(() => { const c = ctx.item(abrir); if (c) editarItem(ctx, c); history.replaceState(null, '', '#/catalogo'); }, 50);
  return `
  <div class="cab"><div><h1>Catálogo</h1><div class="sub">A lista zerada do setor, na ordem do galpão. ${ctx.est.catalogo.length} itens.${maisRecente ? `<br>Última atualização: <b>${dataHora(maisRecente.em)}</b>${maisRecente.por ? ' — ' + B.esc(maisRecente.por) : ''} <span class="mut2">(${B.esc(maisRecente.nome)})</span>` : ''}</div></div>
    ${sup ? `<div class="acoes"><button class="btn categorias" title="Criar, renomear, excluir e mudar a ordem das categorias — a ordem vale na lista">${B.ico('listas')} Categorias</button><button class="btn pri novo">${B.ico('add')} Novo item</button></div>` : ''}</div>
  <div class="busca-linha"><input type="search" class="buscar" placeholder="Buscar item…" value="${B.esc(busca)}"></div>
  ${grupos.map(([k, its]) => `<div class="card" style="padding:10px 12px"><h2>${B.esc(ctx.CATEGORIAS[k])} <span class="conta">${its.length}</span></h2>
    ${its.map(c => `<div class="lin" data-c="${B.esc(c.id)}" style="${c.ativo === false ? 'opacity:.5' : ''};cursor:pointer">
      <div class="nome">${B.esc(c.nome)}<small>${c.painel ? B.esc(c.painel.modelo || '') + ` · ${c.painel.por_case} gab/case · ${c.painel.por_circuito ? c.painel.por_circuito + ' gab/circuito' : 'circuito pelo consumo'}` : ''}${c.obs ? (c.painel ? ' · ' : '') + B.esc(c.obs) : ''}${c.ativo === false ? ' · inativo' : ''}${(c.patrimonios || []).length ? `${c.painel || c.obs ? ' · ' : ''}${c.patrimonios.length} patrimônio${c.patrimonios.length === 1 ? '' : 's'}` : ''}${ult.get(c.id) ? `<span class="atualiz">atualizado ${dataHora(ult.get(c.id).em)}${ult.get(c.id).por ? ' · ' + B.esc(ult.get(c.id).por) : ''}</span>` : ''}</small></div>
      <span class="num ${c.qtd == null ? 'mut2' : ''}" style="font-weight:800">${c.qtd == null ? 'não contado' : B.num(atual.get(c.id))}</span>
      <span>${B.ico('chev')}</span></div>`).join('') || '<p class="muted peq" style="margin:4px 2px">Nenhum item ainda — escolha esta categoria ao cadastrar ou editar um item.</p>'}</div>`).join('') || '<div class="card vazio">Nada encontrado.</div>'}`;
}

export function ligar(el, ctx) {
  const bus = el.querySelector('.buscar');
  bus.addEventListener('input', () => { busca = bus.value; clearTimeout(bus._t); bus._t = setTimeout(() => { ctx.atualizar(); const b2 = document.querySelector('.buscar'); if (b2) { b2.focus(); b2.setSelectionRange(b2.value.length, b2.value.length); } }, 300); });
  const novo = el.querySelector('.novo');
  if (novo) novo.onclick = () => editarItem(ctx, null);
  const cats = el.querySelector('.categorias');
  if (cats) cats.onclick = () => editarCategorias(ctx);
  el.querySelectorAll('[data-c]').forEach(r => { r.onclick = () => editarItem(ctx, ctx.item(r.dataset.c)); });
}

async function editarItem(ctx, c) {
  const { B, M } = ctx;
  const sup = ctx.pode('catalogo');
  const novo = !c;
  const it = Object.assign({ id: ctx.novoId(), nome: '', cat: 'energia', un: 'un', qtd: null, peso_kg: null, ordem: 2000, ativo: true, obs: '', painel: null, patrimonios: [] }, c ? JSON.parse(JSON.stringify(c)) : {});
  const p = it.painel || {};
  const v = x => (x == null ? '' : String(x).replace('.', ','));
  const ro = sup ? '' : 'disabled';
  // histórico do item: o que mudou, quando e quem (do registro de atividade)
  const hist = novo ? [] : historicoDo(ctx, it.id);
  const ult = hist[0] || (it.atualizado_em ? { em: it.atualizado_em, por: it.atualizado_por || '' } : null);
  const linhaHist = a => `<div class="hist-lin"><span class="mut2">${dataHora(a.em)}${a.por ? ' · ' + B.esc(a.por) : ''}</span>
    <div>${a.mudancas && a.mudancas.length ? B.esc((a.texto || '').startsWith('cadastrou') ? 'Cadastrou — ' + M.textoMudancas(a.mudancas) : M.textoMudancas(a.mudancas)) + (a.via ? ` <span class="mut2">(pela lista ${B.esc(a.via)})</span>` : '') : B.esc(a.texto || '')}</div></div>`;
  const histHtml = novo ? '' : `<div class="hist-item">
      <div class="peq">Última atualização: ${ult ? `<b>${dataHora(ult.em)}</b>${ult.por ? ' — ' + B.esc(ult.por) : ''}` : '—'}</div>
      ${hist.length ? `<details style="margin-top:6px"><summary class="peq">Histórico de alterações (${hist.length})</summary>${hist.map(linhaHist).join('')}</details>`
        : '<div class="peq mut2" style="margin-top:4px">Nenhuma alteração registrada ainda.</div>'}</div>`;
  const r = await B.modal({
    titulo: novo ? 'Novo item' : it.nome, largo: true,
    corpo: `${histHtml}<label class="campo"><span>Nome</span><input class="f-nome" value="${B.esc(it.nome)}" ${ro}></label>
      <div class="grade g4 m1" style="margin-top:10px">
        <label class="campo"><span>Categoria</span><select class="f-cat" ${ro}>${ctx.ORDEM_CAT.map(k => `<option value="${k}" ${k === it.cat ? 'selected' : ''}>${B.esc(ctx.CATEGORIAS[k])}</option>`).join('')}</select></label>
        <label class="campo"><span>Unidade</span><select class="f-un" ${ro}>${['un', 'm', 'par', 'kg', 'rolo', 'conjunto', 'case'].map(u => `<option ${u === it.un ? 'selected' : ''}>${u}</option>`).join('')}</select></label>
        <label class="campo"><span>Inventário (contagem)</span><input class="f-qtd" inputmode="decimal" value="${v(it.qtd)}" placeholder="não contado" ${ro}></label>
        <label class="campo"><span>Peso unit. (kg)</span><input class="f-peso" inputmode="decimal" value="${v(it.peso_kg)}" ${ro}></label>
        <label class="campo"><span>Ordem no galpão</span><input class="f-ord" inputmode="numeric" value="${v(it.ordem)}" ${ro}></label>
        <label class="campo"><span>Ativo</span><select class="f-at" ${ro}><option value="1" ${it.ativo !== false ? 'selected' : ''}>Sim</option><option value="0" ${it.ativo === false ? 'selected' : ''}>Não (some das listas novas)</option></select></label>
      </div>
      <label class="campo" style="margin-top:10px"><span>Observação</span><input class="f-obs" value="${B.esc(it.obs || '')}" ${ro}></label>
      <label class="campo" style="margin-top:10px"><span>Números de patrimônio <small class="mut2">— só se o item tem; um por linha ou separados por vírgula</small></span>
        <textarea class="f-pat" rows="2" placeholder="Ex.: 0012, 0015, 0021" ${ro}>${B.esc((it.patrimonios || []).join('\n'))}</textarea></label>
      <div class="f-painel" ${it.cat === 'led' ? '' : 'hidden'}>
        <h3 style="font-size:14px;margin:16px 0 8px">Dados do painel (por gabinete)</h3>
        <div class="grade g4 m1">
          <label class="campo"><span>Modelo</span><input class="p-modelo" value="${B.esc(p.modelo || '')}" ${ro}></label>
          <label class="campo"><span>Largura (m)</span><input class="p-l" inputmode="decimal" value="${v(p.larg_m || 0.5)}" ${ro}></label>
          <label class="campo"><span>Altura (m)</span><input class="p-a" inputmode="decimal" value="${v(p.alt_m || 0.5)}" ${ro}></label>
          <label class="campo"><span>Peso (kg)</span><input class="p-kg" inputmode="decimal" value="${v(p.kg)}" ${ro}></label>
          <label class="campo"><span>Pixels largura</span><input class="p-pl" inputmode="numeric" value="${v(p.px_l)}" ${ro}></label>
          <label class="campo"><span>Pixels altura</span><input class="p-pa" inputmode="numeric" value="${v(p.px_a)}" ${ro}></label>
          <label class="campo"><span>Consumo máx (W)</span><input class="p-wm" inputmode="decimal" value="${v(p.w_max)}" ${ro}></label>
          <label class="campo"><span>Consumo médio (W)</span><input class="p-wd" inputmode="decimal" value="${v(p.w_med)}" ${ro}></label>
          <label class="campo"><span>Gabinetes por case</span><input class="p-pc" inputmode="numeric" value="${v(p.por_case || 6)}" ${ro}></label>
          <label class="campo"><span>Máx. gabinetes por circuito</span><input class="p-ci" inputmode="numeric" value="${v(p.por_circuito || '')}" placeholder="pelo consumo" ${ro}></label>
          <label class="campo"><span>Pixels por porta</span><input class="p-pp" inputmode="numeric" value="${v(p.px_porta || 650000)}" ${ro}></label>
        </div>
        <p class="dica">Pixels por porta decide os blocos do sinal; cada bloco é um circuito de energia (um cabo), dividido se passar do limite por cabo — 4,4 kW, ajustável no projeto (ou do máximo de gabinetes por circuito, se preenchido — o NT 50×100 usa 3). Isso muda os cabos RJ45 20 m e powercon 10 m.</p>
      </div>
      ${!novo ? `<p class="dica">Quantidade atual considera perdas, descartes e ajustes registrados. Para recontar, use "Ajustar inventário" na tela do item no Estoque.</p>` : ''}`,
    botoes: sup ? [{ txt: 'Cancelar', valor: null }].concat(!novo ? [{ txt: 'Ver no estoque', valor: 'estoque' }] : []).concat([{
      txt: 'Salvar', cls: 'pri',
      validar: el => { if (!el.querySelector('.f-nome').value.trim()) { el.querySelector('.f-nome').classList.add('erro'); return false; } return true; },
      valor: el => {
        const n = s => B.lerNum(el.querySelector(s).value);
        const out = Object.assign({}, it, {
          nome: el.querySelector('.f-nome').value.trim(), cat: el.querySelector('.f-cat').value, un: el.querySelector('.f-un').value,
          qtd: n('.f-qtd'), peso_kg: n('.f-peso'), ordem: n('.f-ord') || 0, ativo: el.querySelector('.f-at').value === '1', obs: el.querySelector('.f-obs').value.trim(),
          patrimonios: M.lerPatrimonios(el.querySelector('.f-pat').value)
        });
        out.painel = out.cat === 'led' ? {
          modelo: el.querySelector('.p-modelo').value.trim(), larg_m: n('.p-l') || 0.5, alt_m: n('.p-a') || 0.5, kg: n('.p-kg') || 0,
          px_l: n('.p-pl') || 0, px_a: n('.p-pa') || 0, w_max: n('.p-wm') || 0, w_med: n('.p-wd') || 0,
          por_case: n('.p-pc') || 6, por_circuito: n('.p-ci') || null, px_porta: n('.p-pp') || 650000
        } : null;
        return out;
      }
    }]) : [{ txt: 'Fechar', valor: null }, { txt: 'Ver no estoque', valor: 'estoque', cls: 'pri' }],
    aoAbrir: el => { const s = el.querySelector('.f-cat'); s.onchange = () => { el.querySelector('.f-painel').hidden = s.value !== 'led'; }; }
  });
  if (!r) return;
  if (r === 'estoque') return ctx.ir('item/' + it.id);
  // o que mudou, campo a campo — vai para o histórico do item
  // (o "antes" passa pelos mesmos padrões do formulário: campo vazio que o formulário preenche não conta como mudança)
  const pp = c && c.painel;
  const antes = novo ? null : Object.assign({}, c, { ordem: c.ordem || 0, painel: pp && r.cat === 'led' ? {
    modelo: pp.modelo || '', larg_m: pp.larg_m || 0.5, alt_m: pp.alt_m || 0.5, kg: pp.kg || 0, px_l: pp.px_l || 0, px_a: pp.px_a || 0,
    w_max: pp.w_max || 0, w_med: pp.w_med || 0, por_case: pp.por_case || 6, por_circuito: pp.por_circuito || null, px_porta: pp.px_porta || 650000 } : pp });
  const mudancas = M.mudancasItem(antes, r, ctx.CATEGORIAS);
  if (!novo && !mudancas.length) return B.toast('Nada mudou — não salvei.');
  await ctx.D.salvar('catalogo', r, { silencioso: true });
  await ctx.D.registrar('catalogo', `${novo ? 'cadastrou' : 'alterou'} o item ${r.nome}: ${M.textoMudancas(mudancas)}`, r.id, { mudancas });
  ctx.atualizar();
  B.toast(`Salvo — ${dataHora(r.atualizado_em || new Date().toISOString())}.`);
}

/* Categorias: criar, renomear, excluir (os itens dela vão para outra) e mudar a ordem.
 * A ordem daqui é a ordem dos grupos na lista, na impressão, na separação, no retorno e na folha do projeto. */
async function editarCategorias(ctx) {
  const { B, M } = ctx;
  const usam = id => ctx.est.catalogo.filter(c => c.cat === id).length;
  const itensTxt = n => n === 1 ? '1 item' : n + ' itens';
  const antes = ctx.CATS;
  const cats = antes.map(c => ({ id: c.id, nome: c.nome }));
  const sair = new Map(); // categoria excluída → { nome, destino } (para onde vão os itens dela)
  const desenhar = el => {
    for (const [, x] of sair) if (!cats.some(c => c.id === x.destino)) x.destino = cats[0] ? cats[0].id : null;
    el.querySelector('.cats').innerHTML = cats.map((c, i) => `<div class="cat-lin" data-i="${i}">
        <button class="icon-btn sm sobe" title="Subir" ${i ? '' : 'disabled'}>↑</button>
        <button class="icon-btn sm desce" title="Descer" ${i < cats.length - 1 ? '' : 'disabled'}>↓</button>
        <input class="cat-nome inp" value="${B.esc(c.nome)}" aria-label="Nome da categoria">
        <span class="mut2 peq">${itensTxt(usam(c.id))}</span>
        ${c.id === 'led' ? `<span class="icon-btn sm" title="Painel de LED não sai: é dela que o sistema tira os painéis (cases, gabinetes, projeto)">${B.ico('lock')}</span>`
          : `<button class="icon-btn sm tira" title="Excluir categoria">${B.ico('trash')}</button>`}
      </div>`).join('') + [...sair].map(([id, x]) => `<div class="cat-lin saiu" data-id="${B.esc(id)}">
        <span class="cresce"><s>${B.esc(x.nome)}</s> — sai${usam(id) ? `; os ${itensTxt(usam(id))} vão para
          <select class="cat-dest inp">${cats.map(c => `<option value="${B.esc(c.id)}" ${c.id === x.destino ? 'selected' : ''}>${B.esc(c.nome)}</option>`).join('')}</select>` : ''}</span>
        <button class="link volta">Desfazer</button></div>`).join('');
  };
  const acrescentar = el => {
    const inp = el.querySelector('.cat-nova');
    const nome = inp.value.trim();
    if (!nome) { inp.focus(); return; }
    const id = M.idCategoria(nome, cats.map(c => c.id).concat([...sair.keys()], ctx.est.catalogo.map(c => c.cat)));
    cats.push({ id, nome });
    inp.value = '';
    desenhar(el);
    inp.focus();
  };
  const ok = await B.modal({
    titulo: 'Categorias do catálogo', largo: true,
    corpo: `<p class="dica" style="margin:0 0 10px">A ordem daqui é a ordem das categorias <b>na lista</b>, na impressão, na separação e no retorno.
      Dentro de cada categoria vale a <i>Ordem no galpão</i> de cada item.</p>
      <div class="cats"></div>
      <div class="linha-flex" style="margin-top:12px"><input class="cat-nova cresce inp" placeholder="Nova categoria (ex.: Iluminação)" aria-label="Nova categoria">
        <button class="btn add-cat">${B.ico('add')} Adicionar</button></div>`,
    botoes: [{ txt: 'Cancelar', valor: null }, {
      txt: 'Salvar', cls: 'pri', valor: true,
      validar: el => {
        let bom = true;
        el.querySelectorAll('.cat-lin[data-i] .cat-nome').forEach(i => { const vazio = !i.value.trim(); i.classList.toggle('erro', vazio); if (vazio) bom = false; });
        if (!bom) B.toast('Dê um nome a cada categoria.');
        return bom;
      }
    }],
    aoAbrir: el => {
      desenhar(el);
      el.addEventListener('input', e => {
        const lin = e.target.closest('.cat-lin[data-i]');
        if (lin && e.target.classList.contains('cat-nome')) cats[+lin.dataset.i].nome = e.target.value;
      });
      el.addEventListener('change', e => {
        const lin = e.target.closest('.cat-lin.saiu');
        if (lin && e.target.classList.contains('cat-dest')) sair.get(lin.dataset.id).destino = e.target.value;
      });
      el.querySelector('.cat-nova').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); acrescentar(el); } });
      el.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.classList.contains('add-cat')) return acrescentar(el);
        const lin = b.closest('.cat-lin');
        if (!lin) return;
        if (lin.dataset.i != null) {
          const i = +lin.dataset.i;
          if (b.classList.contains('sobe') && i > 0) [cats[i - 1], cats[i]] = [cats[i], cats[i - 1]];
          else if (b.classList.contains('desce') && i < cats.length - 1) [cats[i + 1], cats[i]] = [cats[i], cats[i + 1]];
          else if (b.classList.contains('tira')) {
            const [c] = cats.splice(i, 1);
            sair.set(c.id, { nome: c.nome, destino: null });
          } else return;
          desenhar(el);
        } else if (b.classList.contains('volta')) {
          const id = lin.dataset.id, x = sair.get(id);
          sair.delete(id);
          cats.push({ id, nome: x.nome });
          desenhar(el);
        }
      });
    }
  });
  if (!ok) return;
  const novas = cats.map(c => ({ id: c.id, nome: c.nome.trim() }));
  // os itens das categorias excluídas vão para a categoria escolhida
  const mover = [], deCat = new Map();
  for (const [id, x] of sair) for (const c of ctx.est.catalogo.filter(c => c.cat === id)) { deCat.set(c.id, x.nome); mover.push(Object.assign({}, c, { cat: x.destino || novas[0].id })); }
  if (mover.length) {
    await ctx.D.salvar('catalogo', mover, { silencioso: true });
    // cada item movido ganha a mudança no histórico dele
    const nomeNovo = Object.fromEntries(novas.map(c => [c.id, c.nome]));
    for (const m of mover) {
      const mudancas = [{ campo: 'cat', rotulo: 'Categoria', de: deCat.get(m.id), para: nomeNovo[m.cat] || m.cat }];
      await ctx.D.registrar('catalogo', `alterou o item ${m.nome}: ${M.textoMudancas(mudancas)} (a categoria ${deCat.get(m.id)} foi excluída)`, m.id, { mudancas });
    }
  }
  // nome / cat / ativo: false só para um aparelho ainda na versão antiga tratar como item inativo (não aparece nos seletores)
  await ctx.D.salvar('catalogo', { id: ID_CATEGORIAS, nome: 'Categorias do catálogo (ordem)', cat: '_sistema', ativo: false, ordem: 999999, qtd: null, categorias: novas }, { silencioso: true });
  // o que mudou, para o registro de atividade
  const nomeAntes = new Map(antes.map(c => [c.id, c.nome]));
  const partes = [];
  const criadas = novas.filter(c => !nomeAntes.has(c.id)).map(c => c.nome);
  if (criadas.length) partes.push('criou ' + criadas.join(', '));
  const renomeadas = novas.filter(c => nomeAntes.has(c.id) && nomeAntes.get(c.id) !== c.nome).map(c => nomeAntes.get(c.id) + ' → ' + c.nome);
  if (renomeadas.length) partes.push('renomeou ' + renomeadas.join(', '));
  const nomeNova = new Map(novas.map(c => [c.id, c.nome]));
  if (sair.size) partes.push('excluiu ' + [...sair.values()].map(x => x.nome).join(', ') + (mover.length ? ` (${itensTxt(mover.length)} foram para outra categoria)` : ''));
  const ordemAntes = antes.map(c => c.id).filter(id => nomeNova.has(id)).join(','), ordemDepois = novas.map(c => c.id).filter(id => nomeAntes.has(id)).join(',');
  if (ordemAntes !== ordemDepois) partes.push('mudou a ordem');
  if (partes.length) await ctx.D.registrar('catalogo', 'categorias do catálogo: ' + partes.join('; '), null);
  ctx.atualizar();
  if (partes.length) B.toast('Categorias salvas — a lista já segue esta ordem.');
}
