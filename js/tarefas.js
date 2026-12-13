/* Projetech · Painel de LED — tarefas agendadas (as contas; a tela fica em js/ui/tarefas.js).
 *
 * Qualquer um da equipe cria tarefa, para si, para outra pessoa ou para "qualquer um": o quê, a área (Bancada,
 * Manutenção, Teste, Galpão, Outro), o dia e, se quiser, a repetição (todo dia útil, em dias da semana, todo mês)
 * e o evento ligado. Cada tarefa é um documento da tabela 'tarefas'. A repetição é uma série: ao concluir (ou pular)
 * uma vez, aquela fica no histórico e nasce a próxima, com a data seguinte — vencida há tempo não acumula: a próxima
 * é a primeira data a partir de hoje. Concluir pode virar registro de produção (Manutenção ou Bancada): a tarefa
 * guarda qual registro gerou.
 * Puro: sem DOM, sem storage (roda no Node com `node --test`). */
import { D } from './motor.js';

export const AREAS = [
  ['bancada', 'Bancada'], ['manutencao', 'Manutenção'], ['teste', 'Teste'], ['galpao', 'Galpão'], ['outro', 'Outro']
];
export const NOME_AREA = Object.fromEntries(AREAS);
export const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const MAX_TITULO = 200;

/* Onde a tarefa concluída vira registro: Manutenção (manutlog) ou Bancada (producao), e o tipo de bancada sugerido */
export function registroDaArea(area) {
  if (area === 'manutencao') return { tabela: 'manutlog' };
  return { tabela: 'producao', tipo: area === 'teste' ? 'teste' : area === 'galpao' ? 'limpeza' : 'outro' };
}

/* Repetição: null (uma vez só) | { tipo: 'dia' } (dias úteis, seg a sex) | { tipo: 'semana', dias: [1, 4] }
 * (0 = domingo) | { tipo: 'mes' } (no mesmo dia do mês; mês mais curto, no último dia). Inválida vira null. */
export function normalizarRepete(r) {
  if (!r || !r.tipo) return null;
  if (r.tipo === 'dia') return { tipo: 'dia' };
  if (r.tipo === 'mes') return { tipo: 'mes', dia: r.dia >= 1 && r.dia <= 31 ? Math.floor(r.dia) : null };
  if (r.tipo === 'semana') {
    const dias = [...new Set((r.dias || []).map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
    return dias.length ? { tipo: 'semana', dias } : null;
  }
  return null;
}

export function textoRepete(r) {
  r = normalizarRepete(r);
  if (!r) return '';
  if (r.tipo === 'dia') return 'todo dia útil';
  if (r.tipo === 'mes') return 'todo mês' + (r.dia ? ' no dia ' + r.dia : '');
  if (r.dias.length === 7) return 'todo dia';
  if (r.dias.join() === '1,2,3,4,5') return 'todo dia útil';
  const nomes = r.dias.map(d => DIAS_CURTOS[d]);
  return 'toda ' + (nomes.length === 1 ? nomes[0] : nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1]);
}

const ultimoDiaDoMes = (a, m) => new Date(a, m, 0).getDate();   // m de 1 a 12

/* A primeira data da repetição DEPOIS de `iso` (sem contar ela). */
export function proximaOcorrencia(rep, iso) {
  const r = normalizarRepete(rep);
  if (!r || !D.valida(iso)) return null;
  if (r.tipo === 'mes') {
    const [a, m, d] = iso.split('-').map(Number);
    const dia = r.dia || d;
    let ano = a, mes = m;
    // o mesmo mês, se o dia ainda não passou; senão o seguinte
    if (Math.min(dia, ultimoDiaDoMes(ano, mes)) <= d) { mes += 1; if (mes > 12) { mes = 1; ano += 1; } }
    return `${ano}-${String(mes).padStart(2, '0')}-${String(Math.min(dia, ultimoDiaDoMes(ano, mes))).padStart(2, '0')}`;
  }
  const dias = r.tipo === 'dia' ? [1, 2, 3, 4, 5] : r.dias;
  for (let i = 1; i <= 7; i++) {
    const x = D.mais(iso, i);
    if (dias.includes(D.diaSemana(x))) return x;
  }
  return null;
}

/* A data da próxima vez, depois de concluir/pular a de `data`: a seguinte, e se ela já passou (tarefa vencida há
 * tempo), a primeira a partir de hoje — as vezes perdidas não se acumulam. */
export function proximaData(rep, data, hoje) {
  let x = proximaOcorrencia(rep, data);
  for (let i = 0; x && hoje && x < hoje && i < 1000; i++) x = proximaOcorrencia(rep, x);
  return x;
}

/* A primeira data da série a partir de um dia escolhido (o dia escolhido conta, se cair na repetição) */
export function primeiraData(rep, desde) {
  const r = normalizarRepete(rep);
  if (!r || !D.valida(desde)) return desde;
  return proximaOcorrencia(r, D.mais(desde, -1));
}

/* Nova tarefa (null se faltar o quê ou a data). para: { id, nome } ou null = qualquer um. */
export function novaTarefa({ titulo, area, data, para, repete, evento, obs, eu, agora, novoId }) {
  const t = String(titulo || '').trim().slice(0, MAX_TITULO);
  if (!t || !D.valida(data) || !eu) return null;
  const rep = normalizarRepete(repete);
  // todo mês: fixa o dia escolhido (o 31 vira 30 em abril e volta a 31 em maio, sem escorregar)
  if (rep && rep.tipo === 'mes' && !rep.dia) rep.dia = Number(data.slice(8));
  const id = novoId();
  return {
    id, serie: id, titulo: t, area: NOME_AREA[area] ? area : 'outro', data: rep ? primeiraData(rep, data) : data, repete: rep,
    para_id: para && para.id ? para.id : null, para: para && para.nome ? para.nome : '',
    evento: evento && evento.chave ? { chave: evento.chave, lista_id: evento.lista_id || null, nome: evento.nome || '' } : null,
    obs: String(obs || '').trim(), status: 'aberta', criada_por: eu.nome, criada_por_id: eu.id, criada_em: agora
  };
}

/* Concluir (ou pular, numa repetição): a desta vez fecha e, se repete, nasce a próxima. registro: { tabela, id }
 * do que a conclusão gerou na produção. Devolve { fechada, proxima } (proxima = null se não repete). */
export function concluir(t, { eu, agora, hoje, novoId, registro = null, pulada = false }) {
  const fechada = Object.assign({}, t, { status: pulada ? 'pulada' : 'feita', feita_em: agora, feita_por: eu.nome, feita_por_id: eu.id, registro: registro || null });
  const quando = t.repete ? proximaData(t.repete, t.data, hoje) : null;
  const proxima = quando ? Object.assign({}, t, {
    id: novoId(), serie: t.serie || t.id, data: quando, status: 'aberta',
    feita_em: null, feita_por: null, feita_por_id: null, registro: null, criada_em: agora
  }) : null;
  return { fechada, proxima };
}

export const aberta = t => !!t && t.status === 'aberta';

/* É minha? A tarefa para mim (pelo id; sem id, pelo nome) — e a "para qualquer um" também, se qualquer = true. */
export function ehMinha(t, eu, { qualquer = true } = {}) {
  if (!t || !eu) return false;
  if (!t.para_id && !t.para) return qualquer;
  return t.para_id ? t.para_id === eu.id : t.para === eu.nome;
}

/* As abertas em grupos, por data: atrasadas, hoje, próximos 7 dias, mais para frente. */
export function agrupar(tarefas, hoje) {
  const g = { atrasadas: [], hoje: [], semana: [], depois: [] };
  const lim = D.mais(hoje, 7);
  for (const t of (tarefas || []).filter(aberta).sort(ordem)) {
    if (t.data < hoje) g.atrasadas.push(t);
    else if (t.data === hoje) g.hoje.push(t);
    else if (t.data <= lim) g.semana.push(t);
    else g.depois.push(t);
  }
  return g;
}
export const ordem = (a, b) => String(a.data).localeCompare(String(b.data)) || String(a.titulo).localeCompare(String(b.titulo), 'pt-BR');

/* Feitas (e puladas) mais novas primeiro, dos últimos `dias` dias */
export function feitasRecentes(tarefas, hoje, dias = 14) {
  const desde = D.mais(hoje, -dias);
  return (tarefas || []).filter(t => t && (t.status === 'feita' || t.status === 'pulada') && String(t.feita_em || '').slice(0, 10) >= desde)
    .sort((a, b) => String(b.feita_em).localeCompare(String(a.feita_em)));
}

/* Quantas tarefas minhas pedem atenção agora (atrasadas + de hoje) — o número no menu */
export function pendentesMinhas(tarefas, eu, hoje) {
  return (tarefas || []).filter(t => aberta(t) && t.data <= hoje && ehMinha(t, eu)).length;
}

/* Pode mexer (editar, excluir, parar de repetir)? Quem criou, a pessoa da tarefa ou o administrador. Concluir:
 * qualquer um (a tarefa pode ter sido feita por outra pessoa). */
export function podeMexer(t, eu, admin) {
  if (!t || !eu) return false;
  return !!admin || (t.criada_por_id ? t.criada_por_id === eu.id : t.criada_por === eu.nome) || ehMinha(t, eu, { qualquer: false });
}

/* O texto da mensagem do chat que avisa a pessoa da tarefa nova */
export function textoAviso(t, { dataTxt } = {}) {
  return `📋 Tarefa para ${t.para || 'qualquer um'}: ${t.titulo} — ${dataTxt || t.data}${t.repete ? ' (' + textoRepete(t.repete) + ')' : ''} · ${NOME_AREA[t.area] || ''}`;
}
