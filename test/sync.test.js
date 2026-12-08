// Sincronização com um Supabase de mentira: dois aparelhos, fila offline, reenvio e exclusão.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirDados } from '../js/dados.js';

function servidorFalso() {
  const linhas = new Map(); // 'tabela:id' → row
  let relogio = Date.parse('2026-10-13T10:00:00Z');
  const canais = [];
  const ordem = (x, y) => x.atualizado_em.localeCompare(y.atualizado_em) || x.tabela.localeCompare(y.tabela) || x.id.localeCompare(y.id);
  const srv = {
    online: true, linhas,
    aoServirPagina: null,   // gancho: algo grava no servidor entre uma página e outra do download
    // o servidor regrava um doc (outro aparelho, ou o próprio, gravou de novo): ele vai para o fim da fila
    regravar(k) { relogio += 1000; const row = Object.assign({}, linhas.get(k), { atualizado_em: new Date(relogio).toISOString() }); linhas.set(k, row); },
    semear(n, inicio) {   // n docs de linhas, um por segundo a partir de inicio
      let t = Date.parse(inicio);
      for (let i = 0; i < n; i++) {
        const id = 'l' + String(i).padStart(4, '0');
        linhas.set('linhas:' + id, { tabela: 'linhas', id, dados: { id, lista: 'JD', item: 'x' + i, qtd: 1 }, excluido: false, atualizado_em: new Date(t += 1000).toISOString() });
      }
      relogio = Math.max(relogio, t);
    },
    criar(userId) {
      const cliente = {
        auth: {
          getSession: async () => ({ data: { session: { user: { id: userId, email: userId + '@x' } } } }),
          signOut: async () => ({})
        },
        from(tabela) {
          if (tabela === 'led_membros') return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { user_id: userId, nome: userId, papel: 'tecnico', ativo: true } }) }) }) };
          return {
            upsert: async (rows, opc) => {
              if (!srv.online) return { error: { message: 'offline', code: 'net' } };
              for (const r of rows) {
                const k = r.tabela + ':' + r.id;
                if (opc && opc.ignoreDuplicates && linhas.has(k)) continue;
                if (r.tabela === 'atividade' && linhas.has(k)) return { error: { message: 'RLS', code: '42501' } };
                relogio += 1000;
                const row = Object.assign({}, r, { atualizado_em: new Date(relogio).toISOString(), atualizado_por: userId });
                linhas.set(k, row);
                for (const c of canais) c(row);
              }
              return { error: null };
            },
            select: () => {
              let desde = '', inclusivo = false;
              const q = {
                gt: (_c, v) => { desde = v; inclusivo = false; return q; },
                gte: (_c, v) => { desde = v; inclusivo = true; return q; },
                order: () => q,
                limit: async n => {
                  const data = [...linhas.values()].filter(r => (inclusivo ? r.atualizado_em >= desde : r.atualizado_em > desde)).sort(ordem).slice(0, n);
                  if (srv.aoServirPagina) srv.aoServirPagina();
                  return { data, error: null };
                }
              };
              return q;
            }
          };
        },
        channel: () => ({ on: (_e, _f, fn) => { canais.push(row => fn({ new: row })); return { subscribe: () => ({}) }; } })
      };
      return { createClient: () => cliente };
    }
  };
  return srv;
}

const espera = ms => new Promise(r => setTimeout(r, ms));

test('o que o técnico tica aparece no aparelho do supervisor; sem sinal fica na fila e sobe depois', async () => {
  const srv = servidorFalso();
  const tec = await abrirDados({ supabaseUrl: 'x', supabaseKey: 'y', supabase: srv.criar('tecnico') });
  const sup = await abrirDados({ supabaseUrl: 'x', supabaseKey: 'y', supabase: srv.criar('supervisor') });
  assert.equal(tec.modo, 'nuvem');
  await tec.conectar(); await sup.conectar();
  assert.equal(tec.usuario.nome, 'tecnico');
  await tec.iniciarSync(); await sup.iniciarSync();

  await tec.salvar('listas', { id: 'L1', evento: 'Honda', status: 'separando' });
  await tec.salvar('linhas', { id: 'a', lista: 'L1', item: 'pc-1m', qtd: 90, sep_qtd: 90 });
  await espera(600);
  assert.equal(tec.pendentes(), 0);
  assert.equal(sup.estado.linhas.find(l => l.id === 'a').sep_qtd, 90); // chegou em tempo real

  // galpão sem sinal: grava no aparelho, fica na fila
  srv.online = false;
  await tec.salvar('linhas', { id: 'b', lista: 'L1', item: 'rj-1m', qtd: 90, sep_qtd: 90 });
  await tec.registrar('separou', 'separou rj', 'L1');
  await espera(600);
  assert.equal(tec.estado.linhas.length, 2);
  assert.ok(tec.pendentes() >= 2);
  assert.equal(sup.estado.linhas.some(l => l.id === 'b'), false);

  // sinal voltou
  srv.online = true;
  await tec.enviarAgora();
  await espera(100);
  assert.equal(tec.pendentes(), 0);
  assert.ok(sup.estado.linhas.some(l => l.id === 'b'));
  assert.ok(sup.estado.atividade.some(a => a.texto === 'separou rj'));

  // atividade reenviada (resposta perdida) não trava a fila
  const ativ = tec.estado.atividade[0];
  await tec.salvar('atividade', Object.assign({}, ativ));
  await espera(600);
  assert.equal(tec.pendentes(), 0);
  assert.equal(tec.sync.erro, null);

  // exclusão chega no outro aparelho
  await sup.excluir('linhas', 'a');
  await espera(600);
  assert.equal(tec.estado.linhas.some(l => l.id === 'a'), false);

  // aparelho novo puxa tudo do servidor
  const novo = await abrirDados({ supabaseUrl: 'x', supabaseKey: 'y', supabase: srv.criar('outro') });
  await novo.conectar();
  await novo.puxar();
  assert.deepEqual(novo.estado.linhas.map(l => l.id), ['b']);
  assert.equal(novo.estado.listas[0].evento, 'Honda');
});

test('download em páginas não pula o que é gravado no meio (John Deere, 08/12/2026); avisa "pronto" uma vez; baixa tudo de novo uma vez', async () => {
  const srv = servidorFalso();
  srv.semear(1500, '2026-12-05T18:00:00Z');
  // depois da 1ª página, 64 docs do começo são regravados (o próprio aparelho subindo as regras padrão):
  // vão para o fim da fila — pela posição, a 2ª página pulava os 64 que estavam logo depois dos 1000 primeiros
  let paginas = 0;
  srv.aoServirPagina = () => { if (++paginas === 1) for (let i = 0; i < 64; i++) srv.regravar('linhas:l' + String(i).padStart(4, '0')); };
  const ap = await abrirDados({ supabaseUrl: 'x', supabaseKey: 'y', supabase: srv.criar('caio') });
  await ap.conectar();
  const avisos = [];
  ap.aoMudar(o => avisos.push(o));
  assert.equal(ap.sync.pronto, false);
  await ap.puxar();
  assert.equal(ap.estado.linhas.length, 1500);
  assert.equal(ap.sync.pronto, true);
  assert.equal(ap.sync.puxando, false);
  await ap.puxar();
  assert.equal(avisos.filter(o => o === 'pronto').length, 1);   // só no primeiro download da sessão

  // aparelho que já tinha baixado pelo jeito antigo (pode ter pulado algo): a versão nova baixa tudo de novo, uma vez
  srv.aoServirPagina = null;
  const velho = await abrirDados({ supabaseUrl: 'x', supabaseKey: 'y', supabase: srv.criar('velho') });
  await velho.conectar();
  await velho.setMeta('ultimo_servidor', '2026-12-05T20:00:00Z');
  await velho.puxar();
  assert.equal(velho.estado.linhas.length, 1500);
  assert.equal(velho.meta('sync_versao'), 2);
});

test('categorias do catálogo: documento à parte (estado.categorias), fora da lista de itens, e vão no backup', async () => {
  const { ID_CATEGORIAS } = await import('../js/dados.js');
  const D = await abrirDados();
  await D.salvar('catalogo', [{ id: 'pc', nome: 'Powercon', cat: 'energia', ordem: 10 }]);
  await D.salvar('catalogo', { id: ID_CATEGORIAS, categorias: [{ id: 'energia', nome: 'Energia' }, { id: 'nova', nome: 'Nova' }] });
  assert.deepEqual(D.estado.catalogo.map(c => c.id), ['pc']);
  assert.deepEqual(D.estado.categorias.categorias.map(c => c.id), ['energia', 'nova']);
  const backup = JSON.parse(JSON.stringify(D.exportar()));
  const D2 = await abrirDados();
  await D2.importar(backup);
  assert.deepEqual(D2.estado.categorias.categorias.map(c => c.nome), ['Energia', 'Nova']);
  assert.deepEqual(D2.estado.catalogo.map(c => c.id), ['pc']);
});
