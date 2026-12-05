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
    for (const p of M.lerPatrimonios(inp.value)) { if (!todos.includes(p)) todos.push(p); marcados.add(p); }
    inp.value = '';
    atualizar(el);
    inp.focus();
  };
  const ok = await B.modal({
    titulo: 'Patrimônio — ' + nome,
    corpo: `<p class="peq" style="margin:0 0 8px">Vão <b>${B.num(+linha.qtd || 0)}</b> nesta lista · <span class="pat-conta"></span>. Toque nos números das peças que vão.</p>
      <div class="chips pat-chips"></div>
      <p class="amarelo peq pat-aviso" hidden style="margin:8px 0 0"></p>
      <div class="linha-flex" style="margin-top:12px"><input class="pat-novo inp cresce" placeholder="Outro número (ex.: 0021)" aria-label="Outro número de patrimônio">
        <button type="button" class="btn pat-add">${B.ico('add')} Adicionar</button></div>
      ${podeCat ? '<label class="linha-flex peq" style="margin-top:10px;gap:8px"><input type="checkbox" class="pat-cat" checked> Cadastrar no Catálogo os números novos deste item</label>' : ''}`,
    botoes: [{ txt: 'Cancelar', valor: null }, {
      txt: 'Salvar', cls: 'pri',
      valor: el => {
        // digitado e não confirmado com "Adicionar" também conta
        for (const p of M.lerPatrimonios(el.querySelector('.pat-novo').value)) { if (!todos.includes(p)) todos.push(p); marcados.add(p); }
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
