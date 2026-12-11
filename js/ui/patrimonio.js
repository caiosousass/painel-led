/* Patrimônio na lista: quais peças (pelo número de patrimônio) vão neste evento.
 * Os números de cada item ficam no Catálogo; aqui se marca quais saem nesta lista. Número que ainda não está
 * no Catálogo pode ser digitado (e, para quem pode mexer no catálogo, já fica cadastrado). Avisa se a mesma peça
 * já está em outra lista no mesmo período. */

/* "Patrimônio: 0012, 0015" para mostrar na linha (lista, separação, retorno, impressão) */
export function textoPatrimonio(B, linha) {
  const ps = Array.isArray(linha && linha.patrimonios) ? linha.patrimonios : [];
  return ps.length ? 'Patrimônio: ' + ps.map(p => B.esc(p)).join(', ') : '';
}

/* O item tem número de patrimônio no Catálogo (ou a linha já tem algum)? Então a linha mostra o botão. */
export function temPatrimonio(ctx, linha) {
  const c = ctx.item(linha.item);
  return !!((c && Array.isArray(c.patrimonios) && c.patrimonios.length) || (Array.isArray(linha.patrimonios) && linha.patrimonios.length));
}

export async function escolherPatrimonios(ctx, lista, linha) {
  const { B, M } = ctx;
  const c = ctx.item(linha.item);
  const nome = c ? c.nome : linha.item;
  const doCat = M.lerPatrimonios(c && c.patrimonios);
  const marcados = new Set(M.lerPatrimonios(linha.patrimonios));
  const todos = doCat.concat([...marcados].filter(p => !doCat.includes(p)));
  const uso = M.patrimoniosEmUso(lista, linha.item, ctx.est.listas, ctx.est.linhas);
  const podeCat = ctx.pode('catalogo');
  const periodo = l => (l.ida ? ' (' + B.dataBR(l.ida) + (l.volta && l.volta !== l.ida ? ' a ' + B.dataBR(l.volta) : '') + ')' : '');
  const chip = p => {
    const u = uso.get(p);
    return `<button type="button" class="chip pat ${marcados.has(p) ? 'on' : ''} ${u ? 'uso' : ''}" data-p="${B.esc(p)}"
      title="${u ? 'Já está em: ' + B.esc(u.map(l => B.nomeLista(l)).join(', ')) : 'Tocar para marcar / desmarcar'}">${B.esc(p)}${u ? ' ⚠' : ''}</button>`;
  };
  const atualizar = el => {
    el.querySelector('.pat-chips').innerHTML = todos.length ? todos.map(chip).join('')
      : '<span class="mut2 peq">Nenhum número cadastrado no Catálogo para este item — digite abaixo.</span>';
    const n = marcados.size, q = +linha.qtd || 0;
    el.querySelector('.pat-conta').innerHTML = `<b>${n}</b> marcado${n === 1 ? '' : 's'}${q && n && n !== q ? ` <span class="amarelo">(a lista tem ${B.num(q)})</span>` : ''}`;
    const avisos = [...marcados].filter(p => uso.has(p)).map(p => `<b>${B.esc(p)}</b> já está em ${uso.get(p).map(l => B.esc(B.nomeLista(l)) + periodo(l)).join(', ')}`);
    const av = el.querySelector('.pat-aviso');
    av.innerHTML = avisos.join('<br>');
    av.hidden = !avisos.length;
  };
  const acrescentar = el => {
    const inp = el.querySelector('.pat-novo');
    for (const p of M.expandirPatrimonios(inp.value)) { if (!todos.includes(p)) todos.push(p); marcados.add(p); }
    inp.value = '';
    atualizar(el);
    inp.focus();
  };
  const ok = await B.modal({
    titulo: 'Patrimônio — ' + nome,
    corpo: `<p class="peq" style="margin:0 0 8px">Vão <b>${B.num(+linha.qtd || 0)}</b> nesta lista · <span class="pat-conta"></span>. Toque nos números das peças que vão.</p>
      <div class="chips pat-chips"></div>
      <p class="amarelo peq pat-aviso" hidden style="margin:8px 0 0"></p>
      <div class="linha-flex" style="margin-top:12px"><input class="pat-novo inp cresce" placeholder="Outro número ou faixa (ex.: 0021 ou 0021 a 0030)" aria-label="Outro número de patrimônio">
        <button type="button" class="btn pat-add">${B.ico('add')} Adicionar</button></div>
      ${podeCat ? '<label class="linha-flex peq" style="margin-top:10px;gap:8px"><input type="checkbox" class="pat-cat" checked> Cadastrar no Catálogo os números novos deste item</label>' : ''}`,
    botoes: [{ txt: 'Cancelar', valor: null }, {
      txt: 'Salvar', cls: 'pri',
      valor: el => {
        // digitado e não confirmado com "Adicionar" também conta
        for (const p of M.expandirPatrimonios(el.querySelector('.pat-novo').value)) { if (!todos.includes(p)) todos.push(p); marcados.add(p); }
        return { cat: !!(el.querySelector('.pat-cat') || {}).checked };
      }
    }],
    aoAbrir: el => {
      atualizar(el);
      el.querySelector('.pat-chips').addEventListener('click', e => {
        const b = e.target.closest('[data-p]');
        if (!b) return;
        const p = b.dataset.p;
        marcados.has(p) ? marcados.delete(p) : marcados.add(p);
        atualizar(el);
      });
      el.querySelector('.pat-add').onclick = () => acrescentar(el);
      el.querySelector('.pat-novo').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); acrescentar(el); } });
    }
  });
  if (!ok) return false;
  const escolhidos = todos.filter(p => marcados.has(p));
  const antes = M.lerPatrimonios(linha.patrimonios);
  if (escolhidos.join('\n') !== antes.join('\n')) {
    await ctx.D.salvar('linhas', Object.assign({}, linha, { patrimonios: escolhidos }), { silencioso: true });
    await ctx.D.registrar('patrimonio', `${B.nomeLista(lista)}: ${nome} — patrimônio ${escolhidos.length ? escolhidos.join(', ') : '(nenhum)'}`, lista.id);
  }
  // números novos entram no Catálogo do item (com histórico)
  const novos = escolhidos.filter(p => !doCat.includes(p));
  if (ok.cat && podeCat && c && novos.length) {
    const depois = Object.assign({}, c, { patrimonios: doCat.concat(novos) });
    const mudancas = M.mudancasItem(c, depois, ctx.CATEGORIAS);
    await ctx.D.salvar('catalogo', depois, { silencioso: true });
    await ctx.D.registrar('catalogo', `alterou o item ${c.nome}: ${M.textoMudancas(mudancas)} (pela lista ${B.nomeLista(lista)})`, c.id, { mudancas, via: B.nomeLista(lista) });
  }
  return true;
}

/* ---------- Catálogo: o editor dos números de patrimônio do item ----------
 * Cada número é uma etiqueta (com × para tirar); para acrescentar: um número, vários (0012, 0015) ou uma faixa
 * ("R9-001 a R9-040" vira 40). Mostra quantos são × o inventário e quais estão agora em alguma lista.
 * Os números ficam em ordem natural; o valor vai num campo escondido (.f-pat) que o Salvar do item lê. */
export function editorPatrimoniosHtml(ctx, it, ro) {
  const { B } = ctx;
  return `<div class="campo pat-ed" style="margin-top:10px">
    <span>Números de patrimônio <small class="mut2" style="text-transform:none;letter-spacing:0">— só se o item tem</small> <b class="pat-n" style="text-transform:none;letter-spacing:0"></b></span>
    <input class="pat-filtro" placeholder="Procurar um número" hidden>
    <div class="chips pat-lista"></div>
    ${ro ? '' : `<div class="linha-flex" style="gap:8px;flex-wrap:nowrap"><input class="pat-in cresce" style="min-width:0" placeholder="Número, vários (0012, 0015) ou faixa (R9-001 a R9-040)" aria-label="Acrescentar números de patrimônio">
      <button type="button" class="btn pat-add" style="flex:none">${B.ico('add')} Adicionar</button></div>
    <div class="peq mut2 pat-previa"></div>
    <button type="button" class="link pat-limpa" hidden style="align-self:flex-start">Remover todos</button>`}
    <textarea class="f-pat" hidden>${B.esc((it.patrimonios || []).join('\n'))}</textarea>
  </div>`;
}

export function ligarEditorPatrimonios(el, ctx, it) {
  const { B, M } = ctx;
  const box = el.querySelector('.pat-ed');
  if (!box) return;
  const campo = box.querySelector('.f-pat'), lista = box.querySelector('.pat-lista'), inp = box.querySelector('.pat-in');
  const filtro = box.querySelector('.pat-filtro'), previa = box.querySelector('.pat-previa'), limpa = box.querySelector('.pat-limpa');
  const ro = !inp;
  let ps = M.ordenarPatrimonios(campo.value);
  // onde cada número está agora (listas que não voltaram nem foram canceladas)
  const uso = it.id ? M.patrimoniosEmUso(null, it.id, ctx.est.listas, ctx.est.linhas) : new Map();
  let confirmaLimpar = false;
  // o que está digitado e ainda não foi "Adicionado" também vai no Salvar
  const grava = () => { campo.value = M.ordenarPatrimonios(ps.concat(inp ? M.expandirPatrimonios(inp.value) : [])).join('\n'); };
  const desenha = () => {
    const q = (filtro.value || '').trim().toLowerCase();
    const vis = q ? ps.filter(p => p.toLowerCase().includes(q)) : ps;
    lista.innerHTML = vis.length ? vis.map(p => {
      const u = uso.get(p);
      return `<span class="chip pat-ed-chip ${u ? 'uso' : ''}" ${u ? `title="Agora em: ${B.esc(u.map(l => B.nomeLista(l)).join(', '))}"` : ''}>${u ? '<i class="pat-ponto" aria-hidden="true"></i>' : ''}${B.esc(p)}${ro ? '' : `<button type="button" class="pat-x" data-x="${B.esc(p)}" aria-label="Tirar ${B.esc(p)}" title="Tirar">×</button>`}</span>`;
    }).join('') : `<span class="peq mut2">${ps.length ? 'Nenhum número com isso.' : 'Nenhum número cadastrado.'}</span>`;
    const inv = B.lerNum((el.querySelector('.f-qtd') || {}).value || '');
    const emUso = ps.filter(p => uso.has(p)).length;
    box.querySelector('.pat-n').innerHTML = ps.length
      ? `· ${ps.length} número${ps.length === 1 ? '' : 's'}${inv != null && inv !== ps.length ? ` <span class="amarelo">(inventário ${B.num(inv)})</span>` : ''}${emUso ? ` · <span class="pat-uso-txt">${emUso} em lista agora</span>` : ''}` : '';
    filtro.hidden = ps.length <= 24;
    if (limpa) { limpa.hidden = ps.length < 2; limpa.textContent = confirmaLimpar ? `Toque de novo para remover os ${ps.length}` : 'Remover todos'; limpa.classList.toggle('vermelho', confirmaLimpar); }
  };
  const mostraPrevia = () => {
    if (!previa) return;
    const novos = M.expandirPatrimonios(inp.value).filter(p => !ps.includes(p));
    const todos = M.expandirPatrimonios(inp.value);
    previa.innerHTML = !todos.length ? '' : !novos.length ? 'Já estão todos na lista.'
      : `Vai acrescentar <b>${novos.length}</b>${novos.length > 1 ? `: ${B.esc(novos[0])} … ${B.esc(novos[novos.length - 1])}` : ''}${todos.length > novos.length ? ` <span class="mut2">(${todos.length - novos.length} já estavam)</span>` : ''}`;
  };
  const acrescenta = () => {
    const novos = M.expandirPatrimonios(inp.value).filter(p => !ps.includes(p));
    if (!inp.value.trim()) return inp.focus();
    ps = M.ordenarPatrimonios(ps.concat(novos));
    inp.value = ''; confirmaLimpar = false;
    grava(); desenha(); mostraPrevia(); inp.focus();
    if (novos.length) B.toast(novos.length === 1 ? `${novos[0]} acrescentado.` : `${novos.length} números acrescentados.`);
  };
  desenha();
  filtro.addEventListener('input', desenha);
  const q = el.querySelector('.f-qtd');
  if (q) q.addEventListener('input', desenha);
  if (ro) return;
  inp.addEventListener('input', () => { mostraPrevia(); grava(); });
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); acrescenta(); } });
  box.querySelector('.pat-add').onclick = acrescenta;
  lista.addEventListener('click', e => {
    const b = e.target.closest('[data-x]');
    if (!b) return;
    const p = b.dataset.x;
    ps = ps.filter(x => x !== p); confirmaLimpar = false;
    grava(); desenha();
    B.toast(`${p} tirado.`, { acao: 'Desfazer', onAcao: () => { ps = M.ordenarPatrimonios(ps.concat([p])); grava(); desenha(); } });
  });
  limpa.onclick = () => {
    if (!confirmaLimpar) { confirmaLimpar = true; return desenha(); }
    const antes = ps;
    ps = []; confirmaLimpar = false;
    grava(); desenha();
    B.toast(`${antes.length} números tirados.`, { acao: 'Desfazer', onAcao: () => { ps = antes; grava(); desenha(); } });
  };
}
