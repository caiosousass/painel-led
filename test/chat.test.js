// Testes do chat da equipe — `node --test`
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/chat.js';

let n = 0;
const novoId = () => 'c' + (++n);
const ana = { id: 'u-ana', nome: 'Ana' }, bruno = { id: 'u-bruno', nome: 'Bruno' }, caio = { id: 'u-caio', nome: 'Caio' };
const equipe = { pessoas: [caio, ana, bruno] };

test('mensagem: texto vazio não vai; corta no máximo; alerta leva para quem', () => {
  assert.equal(C.novaMensagem({ texto: '   ', eu: ana, agora: '2026-12-09T10:00:00.000Z', novoId }), null);
  const m = C.novaMensagem({ texto: ' oi\n', eu: ana, agora: '2026-12-09T10:00:00.000Z', novoId });
  assert.deepEqual([m.tipo, m.texto, m.de, m.de_id], ['msg', 'oi', 'Ana', 'u-ana']);
  assert.equal(C.novaMensagem({ texto: 'x'.repeat(5000), eu: ana, agora: 't', novoId }).texto.length, C.MAX_TEXTO);
  const a = C.novaMensagem({ texto: 'case 12 no caminhão!', eu: caio, agora: 't', novoId, alerta: { para: 'u-bruno', nome: 'Bruno' } });
  assert.deepEqual([a.tipo, a.para, a.para_nome], ['alerta', 'u-bruno', 'Bruno']);
  const t = C.novaMensagem({ texto: 'reunião', eu: caio, agora: 't', novoId, alerta: { para: 'todos' } });
  assert.deepEqual([t.para, t.para_nome], ['todos', 'Todos']);
});

test('alerta: aparece para quem recebe até dar ciente; quem mandou não recebe; velho não aparece', () => {
  const agora = '2026-12-09T12:00:00.000Z';
  const chat = [
    { id: 'a1', tipo: 'alerta', texto: 'para todos', de: 'Caio', de_id: 'u-caio', em: '2026-12-09T10:00:00.000Z', para: 'todos', para_nome: 'Todos' },
    { id: 'a2', tipo: 'alerta', texto: 'só Bruno', de: 'Caio', de_id: 'u-caio', em: '2026-12-09T10:05:00.000Z', para: 'u-bruno', para_nome: 'Bruno' },
    { id: 'a3', tipo: 'alerta', texto: 'velho', de: 'Caio', de_id: 'u-caio', em: '2026-11-20T10:00:00.000Z', para: 'todos', para_nome: 'Todos' },
    { id: 'm1', tipo: 'msg', texto: 'bom dia', de: 'Ana', de_id: 'u-ana', em: '2026-12-09T09:00:00.000Z' }
  ];
  assert.deepEqual(C.alertasPendentes(chat, ana, { agora }).map(a => a.id), ['a1']);
  assert.deepEqual(C.alertasPendentes(chat, bruno, { agora }).map(a => a.id), ['a1', 'a2']);
  assert.deepEqual(C.alertasPendentes(chat, caio, { agora }), []);                       // quem mandou
  chat.push(C.novoCiente({ alerta: chat[0], eu: bruno, agora: '2026-12-09T10:10:00.000Z', novoId }));
  assert.deepEqual(C.alertasPendentes(chat, bruno, { agora }).map(a => a.id), ['a2']);
  // quem mandou acompanha: ciente de Bruno, falta Ana (no "todos"); no da pessoa, falta ela
  const conv = C.conversa(chat);
  assert.deepEqual(conv.map(m => m.id), ['a3', 'm1', 'a1', 'a2']);                        // em ordem, sem os "ciente"
  const a1 = conv.find(m => m.id === 'a1');
  assert.deepEqual(a1.cientes.map(c => c.de), ['Bruno']);
  assert.deepEqual(C.aguardandoCiente(a1, equipe, chat).map(p => p.nome), ['Ana']);
  assert.deepEqual(C.aguardandoCiente(conv.find(m => m.id === 'a2'), equipe, chat).map(p => p.nome), ['Bruno']);
  // ciente repetido (dois aparelhos) conta uma vez
  chat.push(C.novoCiente({ alerta: chat[0], eu: bruno, agora: '2026-12-09T10:11:00.000Z', novoId }));
  assert.equal(C.conversa(chat).find(m => m.id === 'a1').cientes.length, 1);
});

test('não lidas: só dos outros, depois do que li', () => {
  const chat = [
    { id: '1', tipo: 'msg', texto: 'a', de: 'Ana', de_id: 'u-ana', em: '2026-12-09T09:00:00.000Z' },
    { id: '2', tipo: 'msg', texto: 'b', de: 'Bruno', de_id: 'u-bruno', em: '2026-12-09T09:05:00.000Z' },
    { id: '3', tipo: 'alerta', texto: 'c', de: 'Bruno', de_id: 'u-bruno', em: '2026-12-09T09:10:00.000Z', para: 'todos' },
    { id: '4', tipo: 'ciente', alerta: '3', de: 'Ana', de_id: 'u-ana', em: '2026-12-09T09:11:00.000Z' }
  ];
  assert.equal(C.naoLidas(chat, ana, ''), 2);
  assert.equal(C.naoLidas(chat, ana, '2026-12-09T09:05:00.000Z'), 1);
  assert.equal(C.naoLidas(chat, bruno, ''), 1);
});

test('destinatários: a equipe + quem já escreveu, sem mim, por nome', () => {
  const chat = [{ id: '1', tipo: 'msg', texto: 'a', de: 'Zé', de_id: 'u-ze', em: 't' }];
  assert.deepEqual(C.destinatarios(equipe, chat, ana).map(p => p.nome), ['Bruno', 'Caio', 'Zé']);
  assert.deepEqual(C.destinatarios(null, chat, ana).map(p => p.nome), ['Zé']);
});
