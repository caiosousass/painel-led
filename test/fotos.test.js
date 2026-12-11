// Fotos: medidas, ligação com o evento (salas, evento todo, lista que virou evento), escolha do evento e quem apaga.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/fotos.js';

const eu = { id: 'u-ana', nome: 'Ana' };
const foto = (id, evento, extra) => Object.assign(F.novaFoto({ id, eu, agora: '2026-12-11T14:00:00Z', origem: 'lista', evento }), extra || {});

test('foto reduzida no celular: lado maior até 1600 px, sem aumentar foto pequena', () => {
  assert.deepEqual(F.medidas(4000, 3000), { largura: 1600, altura: 1200 });
  assert.deepEqual(F.medidas(3024, 4032), { largura: 1200, altura: 1600 });
  assert.deepEqual(F.medidas(800, 600), { largura: 800, altura: 600 });
  assert.deepEqual(F.medidas(4000, 3000, F.LADO_MINI), { largura: 360, altura: 270 });
});

test('foto nova: caminho por mês, miniatura ao lado, legenda e evento', () => {
  const f = F.novaFoto({ id: 'f1', eu, agora: '2026-12-11T14:00:00Z', origem: 'chat', legenda: '  montagem pronta ', evento: { chave: 'g1', lista_id: null, nome: 'Syngenta' }, largura: 1600, altura: 1200, bytes: 300000 });
  assert.equal(f.caminho, 'fotos/2026-12/f1.jpg');
  assert.equal(f.mini, 'fotos/2026-12/f1-p.jpg');
  assert.equal(f.legenda, 'montagem pronta');
  assert.deepEqual(f.evento, { chave: 'g1', lista_id: null, nome: 'Syngenta' });
  assert.deepEqual([f.de, f.de_id, f.origem], ['Ana', 'u-ana', 'chat']);
  assert.equal(F.novaFoto({ id: 'x', eu, agora: 'a', origem: 'outra' }), null);
  assert.equal(F.novaFoto({ id: 'x', eu: null, agora: 'a', origem: 'chat' }), null);
});

test('evento com várias salas: fotos da sala, do evento todo, e a lista que virou evento depois', () => {
  const plen = { id: 'L1', evento: 'Syngenta', sala: 'Plenária', grupo: 'G' };
  const foyer = { id: 'L2', evento: 'Syngenta', sala: 'Foyer', grupo: 'G' };
  const outra = { id: 'L9', evento: 'John Deere' };
  assert.deepEqual(F.refEvento(plen), { chave: 'G', lista_id: 'L1', nome: 'Syngenta · Plenária' });
  assert.deepEqual(F.refEvento(plen, { soEvento: true }), { chave: 'G', lista_id: null, nome: 'Syngenta' });
  assert.deepEqual(F.refEvento(outra), { chave: 'L9', lista_id: 'L9', nome: 'John Deere' });
  const fotos = [
    foto('a', F.refEvento(plen), { em: '2026-12-11T10:00:00Z' }),
    foto('b', F.refEvento(foyer), { em: '2026-12-11T11:00:00Z' }),
    foto('c', F.refEvento(plen, { soEvento: true }), { em: '2026-12-11T12:00:00Z' }),
    foto('d', F.refEvento(outra)),
    foto('e', null),
    // tirada quando a Plenária ainda era uma lista solta (sem grupo): continua no evento
    foto('f', { chave: 'L1', lista_id: 'L1', nome: 'Syngenta' }, { em: '2026-12-01T09:00:00Z' })
  ];
  assert.deepEqual(F.fotosDoEvento(fotos, [plen, foyer]).map(f => f.id), ['c', 'b', 'a', 'f']);   // mais nova primeiro
  assert.deepEqual(F.fotosDaLista(fotos, plen, [plen, foyer]).map(f => f.id), ['c', 'a', 'f']);   // a sala + o evento todo
  assert.deepEqual(F.fotosDaLista(fotos, foyer, [plen, foyer]).map(f => f.id), ['c', 'b']);
  assert.deepEqual(F.fotosDaLista(fotos, outra, []).map(f => f.id), ['d']);
  assert.equal(F.salaDaFoto(fotos[1], [plen, foyer]), foyer);
  assert.equal(F.salaDaFoto(fotos[2], [plen, foyer]), null);
  assert.equal(F.rotaDoEvento(fotos[0], [plen, foyer, outra]), 'lista/L1');
  assert.equal(F.rotaDoEvento(fotos[2], [plen, foyer, outra]), 'evento/G');
  assert.equal(F.rotaDoEvento(fotos[3], [plen, foyer, outra]), 'lista/L9');
  assert.equal(F.rotaDoEvento(fotos[4], [plen]), null);
  assert.equal(F.rotaDoEvento(fotos[3], [plen]), null);   // a lista sumiu: só o nome
});

test('escolher o evento: os de agora em cima, busca sem acento por nome, OS ou sala, cancelado fora', () => {
  const listas = [
    { id: 'A1', evento: 'Congresso Médico', os: '32001', ida: '2026-10-01', volta: '2026-10-04' },
    { id: 'B1', evento: 'Syngenta', sala: 'Plenária', grupo: 'G', ordem_sala: 0, os: '32465', ida: '2026-12-09', volta: '2026-12-13' },
    { id: 'B2', evento: 'Syngenta', sala: 'Foyer', grupo: 'G', ordem_sala: 1, os: '32465', ida: '2026-12-10', volta: '2026-12-12' },
    { id: 'C1', evento: 'Feira Agro', ida: '2026-11-20', volta: '2026-11-23' },
    { id: 'D1', evento: 'Cancelado', status: 'cancelada', ida: '2026-12-10' }
  ];
  const ev = F.eventosParaFoto(listas, '2026-12-11');
  assert.deepEqual(ev.map(e => [e.nome, e.agora]), [['Syngenta', true], ['Feira Agro', false], ['Congresso Médico', false]]);
  assert.deepEqual(ev[0].salas.map(s => s.sala), ['Plenária', 'Foyer']);
  assert.deepEqual([ev[0].ida, ev[0].volta], ['2026-12-09', '2026-12-13']);
  assert.deepEqual(F.filtrarEventos(ev, 'congresso medico').map(e => e.chave), ['A1']);
  assert.deepEqual(F.filtrarEventos(ev, '32465').map(e => e.chave), ['G']);
  assert.deepEqual(F.filtrarEventos(ev, 'foyer').map(e => e.chave), ['G']);
  assert.equal(F.filtrarEventos(ev, '').length, 3);
  // voltou há 10 dias ou menos ainda é "agora" (a manutenção fotografa o que voltou)
  assert.equal(F.eventosParaFoto(listas, '2026-12-03').find(e => e.chave === 'C1').agora, true);
  assert.equal(F.eventosParaFoto(listas, '2026-12-04').find(e => e.chave === 'C1').agora, false);
  assert.deepEqual(F.refDaEscolha(ev, 'G', null), { chave: 'G', lista_id: null, nome: 'Syngenta' });
  assert.deepEqual(F.refDaEscolha(ev, 'G', 'B2'), { chave: 'G', lista_id: 'B2', nome: 'Syngenta · Foyer' });
  assert.deepEqual(F.refDaEscolha(ev, 'C1', null), { chave: 'C1', lista_id: 'C1', nome: 'Feira Agro' });
  assert.equal(F.refDaEscolha(ev, 'nao-existe', null), null);
});

test('quem apaga a foto: quem mandou ou o administrador; a manutenção vê só as dela', () => {
  const f = foto('a', null);
  assert.equal(F.podeApagar(f, eu, false), true);
  assert.equal(F.podeApagar(f, { id: 'u-bruno', nome: 'Bruno' }, false), false);
  assert.equal(F.podeApagar(f, { id: 'u-bruno', nome: 'Bruno' }, true), true);
  const m = Object.assign(foto('m', null), { origem: 'manutencao' });
  assert.deepEqual(F.fotosDe([f, m], 'manutencao').map(x => x.id), ['m']);
  assert.equal(F.tamanhoTxt(300 * 1024), '300 KB');
  assert.equal(F.tamanhoTxt(2.5 * 1048576), '2,5 MB');
});
