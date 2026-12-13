/* Projetech · Painel de LED — quem pode o quê.
 *
 * Só o administrador tem acesso total e gerencia a equipe. Para cada outra pessoa ele escolhe,
 * módulo por módulo: sem acesso, ver ou editar. O app esconde e trava pela mesma tabela que o
 * banco (supabase-led.sql) usa para recusar gravação — os dois precisam andar juntos.
 * Puro: sem DOM, sem storage (roda no Node com `node --test`).
 */

export const NIVEIS = ['nao', 'ver', 'editar'];
export const NOME_NIVEL = { nao: 'Sem acesso', ver: 'Ver', editar: 'Editar' };

// [chave, nome, o que libera, níveis possíveis]
export const MODULOS = [
  ['inicio', 'Início e alertas', 'Painel com alertas, próximas cargas e atividade da equipe', ['nao', 'ver']],
  ['listas', 'Listas', 'Criar e montar listas, telas, projeto técnico, importar OS', NIVEIS],
  ['separacao', 'Separação', 'Ticar itens no galpão, fechar a separação, conferência e saída', NIVEIS],
  ['retorno', 'Retorno', 'Conferir o que voltou do evento (falta sai do inventário)', NIVEIS],
  ['estoque', 'Estoque', 'Ver disponibilidade; editar = ajustar inventário', NIVEIS],
  ['manutencao', 'Manutenção', 'Controle semanal dos módulos e fila de conserto', NIVEIS],
  ['bancada', 'Bancada', 'Registro do trabalho de galpão', NIVEIS],
  ['regras', 'Regras', 'As regras que montam a lista sozinha', NIVEIS],
  ['catalogo', 'Catálogo', 'Itens do setor e quantidades do inventário', NIVEIS]
];
export const CHAVES = MODULOS.map(m => m[0]);

const todos = n => Object.fromEntries(MODULOS.map(([k, , , niveis]) => [k, niveis.includes(n) ? n : niveis[niveis.length - 1]]));

/* Modelos prontos — o administrador escolhe um e ajusta o que quiser. */
export const PERFIS = {
  tecnico: {
    nome: 'Técnico do galpão',
    permissoes: { inicio: 'ver', listas: 'editar', separacao: 'editar', retorno: 'editar', estoque: 'ver', manutencao: 'editar', bancada: 'editar', regras: 'ver', catalogo: 'ver' }
  },
  separacao: {
    nome: 'Só separação e retorno',
    permissoes: { inicio: 'nao', listas: 'ver', separacao: 'editar', retorno: 'editar', estoque: 'nao', manutencao: 'editar', bancada: 'editar', regras: 'nao', catalogo: 'nao' }
  },
  consulta: { nome: 'Só consulta', permissoes: todos('ver') }
};

export function ehAdmin(u) {
  return !!u && (u.papel === 'admin' || u.papel === 'supervisor'); // "supervisor" = nome antigo do admin
}

/* Permissões efetivas: admin pode tudo; quem ainda não tem nada configurado cai no modelo de técnico. */
export function permissoesDe(u) {
  if (!u) return Object.fromEntries(CHAVES.map(k => [k, 'nao']));
  if (ehAdmin(u)) return Object.fromEntries(MODULOS.map(([k, , , n]) => [k, n[n.length - 1]]));
  const p = u.permissoes && Object.keys(u.permissoes).length ? u.permissoes : PERFIS.tecnico.permissoes;
  return Object.fromEntries(MODULOS.map(([k, , , niveis]) => [k, niveis.includes(p[k]) ? p[k] : 'nao']));
}

export const nivel = (u, modulo) => permissoesDe(u)[modulo] || 'nao';
export const podeVer = (u, modulo) => nivel(u, modulo) !== 'nao';
export const podeEditar = (u, modulo) => nivel(u, modulo) === 'editar';

/* Que tela usa qual permissão. A lista abre para quem separa ou confere retorno também
 * (é por ela que se chega na separação), mas só edita quem tem "Listas: editar". */
export const MODULO_DA_ROTA = {
  inicio: ['inicio'], listas: ['listas', 'separacao', 'retorno'], lista: ['listas', 'separacao', 'retorno'], evento: ['listas', 'separacao', 'retorno'], projeto: ['listas', 'separacao', 'retorno'], projevento: ['listas', 'separacao', 'retorno'], receber: ['listas'],
  separar: ['separacao'], retorno: ['retorno'], estoque: ['estoque'], item: ['estoque'], perdas: ['estoque'],
  manutencao: ['manutencao'], bancada: ['bancada'], regras: ['regras'], catalogo: ['catalogo']
};
export function podeAbrir(u, rota) {
  if (rota === 'ajustes') return true;
  if (rota === 'equipe') return ehAdmin(u);
  const ms = MODULO_DA_ROTA[rota];
  return !ms || ms.some(m => podeVer(u, m));
}
/* Primeira tela que a pessoa pode abrir (para quem não vê o Início). */
export function telaInicial(u) {
  return ['inicio', 'listas', 'separar', 'manutencao', 'bancada', 'estoque', 'regras', 'catalogo'].find(r => r !== 'separar' && podeAbrir(u, r)) || 'ajustes';
}

/* Gravação por tabela — espelho exato da função led_pode_gravar() do banco. */
export const GRAVA = {
  catalogo: ['catalogo'], regras: ['regras'],
  listas: ['listas', 'separacao', 'retorno'], linhas: ['listas', 'separacao', 'retorno'],
  manutencoes: ['manutencao', 'retorno'], manutlog: ['manutencao'], producao: ['bancada', 'manutencao'],
  movimentos: ['estoque', 'retorno', 'manutencao']
};
export function podeGravar(u, tabela) {
  if (ehAdmin(u)) return true;
  // o chat, as fotos (de eventos, do chat, da manutenção), o "online" e as tarefas são de todos
  if (['atividade', 'chat', 'fotos', 'presenca', 'tarefas'].includes(tabela)) return !!u;
  return (GRAVA[tabela] || []).some(m => podeEditar(u, m));
}

/* Quem é cobrado na produção (Manutenção → quadro por técnico): quem está ativo, não é administrador e pode editar
 * Manutenção ou Bancada. Vira um documento que todos leem (o técnico não lê a tabela da equipe no banco).
 * `desde` = quando a pessoa entrou na lista (mantém o de antes). Devolve as pessoas, ou null se nada mudou. */
export function equipeProducao(membros, atual, hoje) {
  const antes = new Map(((atual && atual.pessoas) || []).map(p => [p.nome, p]));
  const pessoas = (membros || [])
    .filter(m => m && m.ativo !== false && !ehAdmin(m) && (m.nome || m.email) && (podeEditar(m, 'manutencao') || podeEditar(m, 'bancada')))
    .map(m => { const nome = m.nome || m.email; return { nome, desde: (antes.get(nome) || {}).desde || hoje }; })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return atual && JSON.stringify(atual.pessoas || []) === JSON.stringify(pessoas) ? null : pessoas;
}

/* A equipe toda para o chat (mandar alerta a uma pessoa): quem está ativo, administrador também, por nome.
 * [{ id, nome }], ou null se nada mudou. */
export function equipeChat(membros, atual) {
  const pessoas = (membros || []).filter(m => m && m.user_id && m.ativo !== false && (m.nome || m.email))
    .map(m => ({ id: m.user_id, nome: m.nome || m.email }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return atual && JSON.stringify(atual.pessoas || []) === JSON.stringify(pessoas) ? null : pessoas;
}

/* Trocar o nome de alguém (Equipe → Trocar nome). O app guarda QUEM fez pelo nome (criou a lista, separou, conferiu,
 * o técnico da produção, quem tirou a foto…): sem levar o nome novo para os registros antigos, a pessoa perderia as
 * listas dela (excluir), a produção se partiria em duas e o projeto sairia com o nome velho. Troca só os campos de
 * pessoa (por, quem, tecnico, de, responsável, *_por) com o valor EXATO do nome antigo, em qualquer nível do documento.
 * O registro de atividade e as mensagens do chat não se editam no banco: ficam como estavam (o chat mostra o nome
 * atual pelo id). Devolve [[tabela, documento novo]] — só os que mudaram — e a lista da produção, se mudou. */
export const TABELAS_COM_NOME = ['listas', 'linhas', 'manutlog', 'producao', 'manutencoes', 'movimentos', 'fotos', 'tarefas'];
const campoDePessoa = k => ['por', 'quem', 'tecnico', 'de', 'para', 'responsavel', 'responsavel_projeto'].includes(k) || /_por$/.test(k);
export function renomearPessoa(estado, antigo, novo) {
  const a = String(antigo || '').trim(), n = String(novo || '').trim();
  if (!a || !n || a === n) return { docs: [], equipeProducao: null };
  const trocar = v => {
    if (Array.isArray(v)) { let mudou = false; const r = v.map(x => { const y = trocar(x); if (y !== x) mudou = true; return y; }); return mudou ? r : v; }
    if (!v || typeof v !== 'object') return v;
    let r = v;
    for (const [k, x] of Object.entries(v)) {
      const y = typeof x === 'string' ? (campoDePessoa(k) && x === a ? n : x) : trocar(x);
      if (y !== x) { if (r === v) r = Object.assign({}, v); r[k] = y; }
    }
    return r;
  };
  const docs = [];
  for (const t of TABELAS_COM_NOME) for (const d of (estado && estado[t]) || []) { const novoDoc = trocar(d); if (novoDoc !== d) docs.push([t, novoDoc]); }
  const ep = estado && estado.equipeProducao;
  const equipeProducao = ep && (ep.pessoas || []).some(p => p.nome === a) ? Object.assign({}, ep, { pessoas: ep.pessoas.map(p => (p.nome === a ? Object.assign({}, p, { nome: n }) : p)) }) : null;
  return { docs, equipeProducao };
}

/* O nome está faltando (é o e-mail, ou vazio)? — a Equipe pede para pôr o nome */
export const semNome = m => !m || !String(m.nome || '').trim() || String(m.nome).trim().toLowerCase() === String(m.email || '').trim().toLowerCase() || /^\S+@\S+\.\S+$/.test(String(m.nome).trim());
