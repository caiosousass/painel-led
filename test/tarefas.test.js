// Testes das tarefas agendadas — `node --test`
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../js/tarefas.js';

let n = 0;
const novoId = () => 't' + (++n);
const ana = { id: 'u-ana', nome: 'Ana' }, caio = { id: 'u-caio', nome: 'Caio' };
const agora = '2026-12-14T12:00:00.000Z';
// 14/12/2026 é segunda-feira

test('repetição: dia útil pula o fim de semana; dias da semana; texto', () => {
  assert.equal(T.proximaOcorrencia({ tipo: 'dia' }, '2026-12-18'), '2026-12-21');   // sex → seg
  assert.equal(T.proximaOcorrencia({ tipo: 'dia' }, '2026-12-14'), '2026-12-15');
  assert.equal(T.proximaOcorrencia({ tipo: 'semana', dias: [1, 4] }, '2026-12-14'), '2026-12-17');   // seg → qui
  assert.equal(T.proximaOcorrencia({ tipo: 'semana', dias: [1, 4] }, '2026-12-17'), '2026-12-21');   // qui → seg
  assert.equal(T.proximaOcorrencia({ tipo: 'semana', dias: [1] }, '2026-12-14'), '2026-12-21');
  assert.equal(T.textoRepete({ tipo: 'semana', dias: [4, 1] }), 'toda seg e qui');
  assert.equal(T.textoRepete({ tipo: 'semana', dias: [5] }), 'toda sex');
  assert.equal(T.textoRepete({ tipo: 'dia' }), 'todo dia útil');
  assert.equal(T.textoRepete(null), '');
  assert.equal(T.normalizarRepete({ tipo: 'semana', dias: [] }), null);
});

test('repetição mensal: mesmo dia; mês curto cai no último dia e não escorrega', () => {
  assert.equal(T.proximaOcorrencia({ tipo: 'mes', dia: 15 }, '2026-12-15'), '2027-01-15');
  assert.equal(T.proximaOcorrencia({ tipo: 'mes', dia: 31 }, '2027-01-31'), '2027-02-28');
  assert.equal(T.proximaOcorrencia({ tipo: 'mes', dia: 31 }, '2027-02-28'), '2027-03-31');
  const t = T.novaTarefa({ titulo: 'Inventário', area: 'galpao', data: '2027-01-31', repete: { tipo: 'mes' }, eu: caio, agora, novoId });
  assert.deepEqual(t.repete, { tipo: 'mes', dia: 31 });
});

test('nova tarefa: precisa do quê e da data; a série começa no primeiro dia que cai na repetição', () => {
  assert.equal(T.novaTarefa({ titulo: ' ', data: '2026-12-14', eu: caio, agora, novoId }), null);
  assert.equal(T.novaTarefa({ titulo: 'x', data: '', eu: caio, agora, novoId }), null);
  const t = T.novaTarefa({ titulo: ' Testar cases P2.9 ', area: 'teste', data: '2026-12-15', para: ana, repete: { tipo: 'semana', dias: [4] }, eu: caio, agora, novoId });
  assert.deepEqual([t.titulo, t.area, t.data, t.para, t.para_id, t.status, t.criada_por, t.serie], ['Testar cases P2.9', 'teste', '2026-12-17', 'Ana', 'u-ana', 'aberta', 'Caio', t.id]);
  const u = T.novaTarefa({ titulo: 'Limpar', area: 'xyz', data: '2026-12-14', eu: caio, agora, novoId });
  assert.deepEqual([u.area, u.para, u.para_id, u.repete, u.data], ['outro', '', null, null, '2026-12-14']);
});

test('concluir: uma vez só fecha; repetida nasce a próxima; vencida há tempo não acumula', () => {
  const unica = T.novaTarefa({ titulo: 'Calibrar V10', area: 'manutencao', data: '2026-12-14', eu: caio, agora, novoId });
  const r1 = T.concluir(unica, { eu: ana, agora, hoje: '2026-12-14', novoId, registro: { tabela: 'manutlog', id: 'm1' } });
  assert.equal(r1.proxima, null);
  assert.deepEqual([r1.fechada.status, r1.fechada.feita_por, r1.fechada.registro.id], ['feita', 'Ana', 'm1']);

  const seg = T.novaTarefa({ titulo: 'Teste dos painéis', area: 'teste', data: '2026-12-14', repete: { tipo: 'semana', dias: [1] }, eu: caio, agora, novoId });
  const r2 = T.concluir(seg, { eu: caio, agora, hoje: '2026-12-14', novoId });
  assert.equal(r2.proxima.data, '2026-12-21');
  assert.equal(r2.proxima.serie, seg.id);
  assert.notEqual(r2.proxima.id, seg.id);
  assert.equal(r2.proxima.status, 'aberta');
  // ficou 3 semanas sem fazer: a próxima é a primeira segunda a partir de hoje
  const r3 = T.concluir(seg, { eu: caio, agora, hoje: '2027-01-06', novoId });
  assert.equal(r3.proxima.data, '2027-01-11');
  const r4 = T.concluir(seg, { eu: caio, agora, hoje: '2027-01-11', novoId, pulada: true });
  assert.deepEqual([r4.fechada.status, r4.proxima.data], ['pulada', '2027-01-11']);
});

test('minhas, grupos e o número do menu', () => {
  const mk = (titulo, data, para) => T.novaTarefa({ titulo, data, para, eu: caio, agora, novoId });
  const ts = [mk('a', '2026-12-10', ana), mk('b', '2026-12-14', null), mk('c', '2026-12-16', caio), mk('d', '2027-01-20', ana), mk('e', '2026-12-13', caio)];
  ts.push(Object.assign(mk('f', '2026-12-01', ana), { status: 'feita', feita_em: '2026-12-12T10:00:00Z' }));
  const g = T.agrupar(ts, '2026-12-14');
  assert.deepEqual([g.atrasadas, g.hoje, g.semana, g.depois].map(x => x.map(t => t.titulo).join('')), ['ae', 'b', 'c', 'd']);
  assert.equal(T.pendentesMinhas(ts, ana, '2026-12-14'), 2);   // a (dela) + b (qualquer um)
  assert.equal(T.pendentesMinhas(ts, caio, '2026-12-14'), 2);  // b + e
  assert.equal(T.ehMinha(ts[1], ana, { qualquer: false }), false);
  assert.deepEqual(T.feitasRecentes(ts, '2026-12-14').map(t => t.titulo), ['f']);
  assert.equal(T.podeMexer(ts[0], ana, false), true);    // é dela
  assert.equal(T.podeMexer(ts[0], caio, false), true);   // criou
  assert.equal(T.podeMexer(ts[0], { id: 'u-x', nome: 'X' }, false), false);
  assert.equal(T.podeMexer(ts[0], { id: 'u-x', nome: 'X' }, true), true);
});

test('registro da área e aviso do chat', () => {
  assert.deepEqual(T.registroDaArea('manutencao'), { tabela: 'manutlog' });
  assert.deepEqual(T.registroDaArea('teste'), { tabela: 'producao', tipo: 'teste' });
  assert.deepEqual(T.registroDaArea('bancada'), { tabela: 'producao', tipo: 'outro' });
  const t = T.novaTarefa({ titulo: 'Testar cases', area: 'teste', data: '2026-12-17', para: ana, repete: { tipo: 'semana', dias: [4] }, eu: caio, agora, novoId });
  assert.equal(T.textoAviso(t, { dataTxt: 'qui 17/12' }), '📋 Tarefa para Ana: Testar cases — qui 17/12 (toda qui) · Teste');
});
