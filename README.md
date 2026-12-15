# Projetech · Painel de LED

Sistema do setor de painel de LED: **listas de separação** que se montam sozinhas a partir do painel e
da medida, **checklist de separação** no celular, **conferência do retorno** (o que falta sai do
inventário), **estoque por data**, **manutenção** e **bancada** (o que foi feito no galpão) — com um
**painel de supervisão** para acompanhar tudo de longe.

HTML/CSS/JS puro, sem build. Funciona no celular, instala como app e **funciona sem sinal** (no galpão o
sinal cai e a separação não pode parar).

## Como abrir

Dois cliques em **`Abrir Painel de LED.bat`** (na pasta `pixel-map`) → abre em http://localhost:5505.

Fundo **escuro, claro ou automático** (igual ao aparelho): botão de sol/lua no topo ou em Ajustes → Aparência; vale por aparelho.

**Versão à vista** (igual ao Calculator): "Painel de LED · v98" no rodapé do menu (no celular, em *Mais*). O número
sai do `sw.js` (`painel-led-v98`) — suba ele a cada publicação. Quando sai versão nova com o app aberto, aparece
**Atualizar para vNN** no topo; abrir o app de novo já traz a nova (sem Ctrl+F5).

Sem configurar nada roda em **modo local**: os dados ficam só naquele aparelho. Serve para testar. Para a
equipe usar junto — e o administrador ver de qualquer lugar — ligue o modo online (abaixo).

## O fluxo

1. **Projeto ou lista** — pelo *Projetech Calculator*, *Novo projeto*, *Nova lista*, *Importar OS (.xlsx ou .pdf)* ou *Duplicar uma anterior* (veja "Projeto e lista: quatro portas"). Informe o painel e a medida de
   cada tela (Plenária 12 × 4 m, Foyer 3 × 2 m…). O sistema monta a lista inteira. Cada item mostra o
   **por quê** ("84 gabinetes + 5% = 88,2 → 90"). Mudou a quantidade? Ela fica **fixa** e o recálculo não
   mexe mais. Ao lado de cada quantidade, as **setas ▲ ▼** sobem e descem de 1 em 1 (vários toques seguidos gravam
   uma vez só; chegar a 0 tira o item). **+ Item** fica também no título *Itens da lista* (em cima), além do
   *Adicionar item à mão* embaixo — não precisa rolar até o fim. Tirou um item? Ele não volta sozinho.
   - **O que você põe à mão também puxa os acessórios**, pelas mesmas regras: rack posto à mão (ou a mais, mudando
     a quantidade) traz os **camlocks** (5 por rack de 9 / 12, 3 por rack de 5); régua posta à mão traz as
     **prolongas** (1,5 por régua + 2; 1 longa a cada 4). O *por quê?* mostra "Itens postos à mão: …".
   - **Lista sem painel (complemento)** — botão em *Listas* (no Início: *Sem painel*): começa vazia, para quando
     vai só um complemento (rack de energia, cabos…). Os itens entram por **Adicionar item à mão**; sem painel, as
     regras "1 por lista" (rack 5, ferramentas…) não entram, o *Costuma ir* não cobra cases e jumpers, e o item
     posto à mão não vira regra para as outras listas.
   - **Item fora do catálogo** (pedido do Caio, 08/12/2026): em **Adicionar item à mão → Item fora do catálogo**,
     você escreve o nome (o que foi digitado na busca já vem preenchido), a quantidade, a categoria e uma
     observação. O item vale só para aquela lista: aparece na separação, no retorno, na lista impressa, no PDF do
     projeto e no total do evento (o mesmo nome em duas salas soma), mas **não entra no estoque nem nas regras**.
     Nome igual a um item do catálogo não pode: escolha o do catálogo. O lápis do item muda o nome, a categoria e
     a observação. Para usar sempre, cadastre no *Catálogo*.
   - **Observação em cada item** (o lápis ✎ ao lado da quantidade; também no **rascunho**, antes da separação —
     ex.: "faltam 6, chegam amanhã"): quem monta a lista ou quem separa escreve, e o lápis fica amarelo. Sai na
     coluna **Obs.** da lista impressa e da lista no PDF do projeto. No PDF, quando algum item tem observação, a
     coluna Obs. fica mais larga (Equipamento encolhe até o nome mais comprido); se o texto não cabe numa linha,
     vai em duas, de letra menor, e o que não couber termina em "…" (a lista impressa mostra tudo).
   - **Arrastar os itens** (pedido do Caio, 08/12/2026): cada item tem a alça **⠿** à esquerda. Segure e arraste
     para mudar o lugar dele; perto da borda, a tela rola sozinha (no celular também). Solto em **outra
     categoria**, o item passa para ela só nesta lista, e o aviso tem *Desfazer*. Na alça, ↑ e ↓ do teclado
     também mudam o lugar. A ordem escolhida (`lista.ordem_itens`) vale na separação, no retorno, na lista
     impressa e no PDF do projeto. O que entra depois (recálculo, item novo) cai no lugar do galpão, ao lado do
     vizinho de sempre. **Voltar à ordem do galpão** (embaixo da lista) desfaz a ordem escolhida.
   - **Categoria só desta lista** (ex.: **Backup**, Reserva, Palco 2): **+ Categoria** embaixo da lista, com o
     nome e onde ela entra (depois de qual categoria). Não mexe no Catálogo. Os itens entram por **+ Item em
     Backup** (do catálogo, ou *Item fora do catálogo* escrito à mão), arrastando pela alça, ou pelo lápis do
     item (*Categoria nesta lista*, que também cria uma nova). Um item do catálogo que já está na lista só muda
     de categoria. *editar* (ao lado do nome) renomeia ou muda o lugar. *Apagar categoria* devolve cada item à
     categoria dele no Catálogo; os itens fora do catálogo vão para Outros. Fica em `lista.categorias` e
     `linha.cat`.
   - **Importar OS** (.xlsx ou o PDF da proposta — o PDF é lido no próprio navegador, sem biblioteca): só entram as linhas de painel de LED (iluminação, áudio, estrutura e acessórios ficam de
     fora). A **ida** fica **1 dia antes** da montagem e a **volta 1 dia depois** do último dia do evento — o
     material sai na véspera e chega no dia seguinte, e o estoque fica reservado com folga. O horário da OS
     não mexe nisso; dá para mudar as datas na hora de importar. Data sem ano ("31/07") pega o ano das
     outras datas da OS. **Cliente e agência** vêm separados, como no PDF da proposta e no carimbo do projeto:
     "Cliente: John Deere - Dealer Meeting 2026" + "Agência: Esfera" → cliente *John Deere* (o que vem antes do
     " - "), agência *Esfera*; "Direto" / "Cliente direto" = sem agência. No formato novo ("Nome do evento:" +
     "Empresa:") a empresa vai para a agência — ou para o cliente, quando o nome dela está no nome do evento
     ("TMA" em "TMA Brasil - XVIII Congresso"). Tudo editável na hora de importar.
   - **Evento com várias salas (sublistas)**: hotel grande ou mais de um hotel → **uma lista por sala**, todas
     no mesmo evento. Cada sala é separada, conferida, carregada e volta à parte (romaneio com "SALA" em
     destaque). Ao importar uma OS com mais de uma sala, o padrão é "Uma lista por sala". A tela do **evento**
     mostra o andamento de cada sala, o **total do evento** por item (o que sai do galpão), imprime todas as
     salas (uma por página) e exporta o projeto do evento inteiro num PDF. **Barra das salas** em cima dos painéis
     (na lista e no Projeto da sala): lista solta → *Outra sala / local* (pede o nome desta e da nova; vira evento);
     no evento → botões de cada sala (com o nº de painéis) e *+ Sala / local*. Cada sala pode ter vários painéis.
     No ⋯: *Mover painéis para outra sala*, *Dividir em salas* e *Pôr em outra lista ou num evento* (*Levar
     para outro evento ou lista*, se já é sala): o destino pode ser um evento com salas, uma **lista solteira**
     (as duas viram um evento na hora; o app pede o nome da sala de cada uma) ou **Num evento novo** (cria o
     evento ali, sem precisar de nada criado antes). Leva a própria lista (só antes de separar) ou uma cópia. OS, nome, cliente e agência mudam em todas
     as salas; datas e local podem ser diferentes por sala (o app pergunta). Itens "por lista" (ferramentas,
     fita, cinta, rack 5…) vão para **cada sala**, porque cada uma é carregada à parte.
     **⋯ do evento** (no cabeçalho do evento em Listas e na tela do evento): abrir o evento, projeto inteiro,
     imprimir / PDF de todas as salas, nova sala e **Excluir o evento** — todas as salas de uma vez (as canceladas
     também), com os itens e o histórico de separação; a confirmação mostra cada sala que some e avisa das que já
     separaram, estão no evento ou voltaram. Pode quem pode excluir cada sala (admin, ou quem criou e mexe em
     listas); sala criada por outra pessoa trava: só um admin apaga o evento inteiro. Perdas e manutenções ficam.
   - **Cartão da lista** (Listas, Início, evento): mostra as telas (painel e medida), cliente, agência e local, um botão
     **Projeto** e o **⋯** com as ações sem precisar entrar na lista — abrir a lista ou o projeto, imprimir,
     exportar o projeto, **fixar no topo**, dividir em salas, duplicar, cancelar e excluir. As fixadas vêm
     primeiro em Listas, com o alfinete, para a equipe toda (um evento sobe se alguma sala dele estiver fixada).
   - **Estrutura e palco (a mesma regra do Projetech Calculator)**: em cada tela no chão, marque se o painel
     está **em cima do palco** (altura, fundo e se a mão francesa apoia no palco ou sai do chão, atrás dele).
     Já dá para escolher ao **importar a OS**: *No chão*, *Sobre o palco · mão francesa no chão* ou *Sobre o palco ·
     mão francesa no palco*, com a altura do palco (se a OS diz "sobre palco de 0,60 m", já vem marcado).
     A mão francesa empilha 1,92 / 1,44 / 0,96 até o mais perto do topo sem passar; fileiras nas emendas, de
     1,5 em 1,5 m e nas pontas; **1 peso por metro** de altura por fileira; a partir de **4,5 m** a 1,92 da
     base vai em **segunda linha** (dobrada para trás).
   - **Ver em 3D**: o visor do Calculator (`vendor/ar.js`) mostra a tela com as placas, o palco, a mão
     francesa, os pesos, uma pessoa de referência e o **mapa do cabeamento** pintado na frente (cada porta
     com a sua cor). Vistas de frente, trás, lado e topo, medidas e AR no iPhone.
   - **Costuma ir e não está aqui**: compara com as listas antigas do mesmo painel.
   - **Falta no estoque**: cruza com as outras listas nas mesmas datas e com o que está na manutenção.
2. **Liberar para separação** — o sistema avisa antes o que parece esquecido.
3. **Separação** (celular, no galpão) — um toque = separado; toque no número = parcial; ⋯ = faltou / não se
   aplica / observação; **Marcar todos** (só os que ainda não têm nada; com a busca, só os encontrados) e
   *Desfazer* (desfaz o "marcar todos" inteiro). Ordem do galpão. Fechar com pendência exige justificativa.
   A coluna *Separado* na própria lista também tem **Marcar todos**.
4. **Conferência** — outra pessoa confere; fica registrado quem.
5. **Saiu para o evento.**
6. **Retorno** — **Voltou tudo — marcar todos** no topo, depois ajusta só o que faltou (*voltou*) ou quebrou
   (*avaria*). Ao fechar: **o que faltou sai do inventário** (com botão *Apareceu* se surgir depois) e **o que
   voltou quebrado abre manutenção**.
7. **Perdas** (Estoque → *Perdas*) — o histórico de tudo o que sumiu: o que não voltou de evento e o ajuste de
   inventário para menos. **Nunca se apaga**: o que aparecer depois entra como outro registro, e a perda guarda o
   nome do evento mesmo se a lista for excluída. Por mês, o que mais some, onde sumiu (eventos) e tudo em ordem de
   data; filtros de período, origem, item e "só o que ainda está sumido". No item do estoque: "já sumiram N em K
   eventos".

Tudo o que acontece vai para o **registro de atividade** (quem, o quê, quando) que aparece no Início.

## Projeto e lista: quatro portas, o mesmo lugar

Antes: olhar a OS e a implantação → fazer a lista → fazer o projeto de AC e de sinal. Agora projeto e lista são
**o mesmo registro** (a sala e as telas dela): mexeu num, o outro já está pronto.

- **Pelo Projetech Calculator**: monte a sala lá (screen única ou Múltiplas screens, palco, mão francesa,
  cabeamento) e toque **Gerar lista no Painel de LED** (no card do projeto técnico). O Painel de LED abre com a
  sala: confere os cases (o modelo do Calculator vira o case do catálogo) e escolhe **criar uma sala nova** ou
  **atualizar** a que veio de lá antes. Os dados vão no endereço, depois do `#` — não passam por servidor.
- **Novo projeto** (em Listas): desenha a sala aqui mesmo — as telas lado a lado, na ordem da folha.
- **Nova lista**: o projeto da sala já existe — botão **Projeto da sala** na lista.
- **Lista sem painel**: só a lista, para um complemento (rack de energia, cabos…) — sem projeto.
- **Importar OS**: cria a lista e o projeto de uma vez e abre o projeto (OS com várias salas: abre o evento).

## Montagem da sala (o editor, no jeito do SmartLCT da NovaStar)

No visual do Projetech Calculator: fundo escuro, painéis em azul com as emendas dos gabinetes, cotas de
largura e altura (m e px), palco praticável com os pés e a pessoa de 1,70 m para dar escala. A sala que vem do
Calculator (*Gerar lista no Painel de LED*) chega com **cada tela no lugar dela no palco** (os mesmos vãos).

No **Projeto da sala**, em cima, a sala vista de frente, em escala (zoom − / +):

1. **Painéis** — arraste as telas para o lado para posicionar (fica gravado em metros da esquerda); a ordem da
   esquerda para a direita vale para o desenho do projeto e para a divisão dos racks. Tocar numa tela mostra nome,
   largura, altura e posição; *+ Tela*, *Duplicar* e *Tirar da sala*.

   **Placas misturadas** (07/12/2026): a mesma tela com **até 4 modelos** do mesmo pixel — NT 0,5 × 0,5 com NT 0,5 × 1,
   os 3 lotes de NT (Flexível, Reto e Quina) numa tela de 45 m… Na importação da OS fica o modelo principal; depois, na
   Montagem, *+ Misturar com outro modelo* põe os outros (só aparecem os da mesma largura e do mesmo pixel de todos os
   que já estão; ✕ tira um, e as placas dele voltam para o modelo da tela). Cada modelo tem uma cor e uma linha com a
   contagem (placas e cases). Com o **pincel** de um modelo, *Placa por placa* — toque ou passe o dedo nas placas: a
   grande junta as pequenas de cima ou de baixo (alinhada a partir do chão quando dá), a pequena divide a grande — ou
   *Coluna inteira* — passe o dedo de lado e as colunas inteiras trocam de modelo (as pontas curvas de Flexível e o
   meio de Reto/Quina em duas passadas). *Tudo* enche a tela com um modelo (a fileira que sobra em cima vai com a mais
   baixa: 2,5 m de NT 0,5 × 1 = 2 grandes + 1 pequena por coluna). Cada modelo entra na **lista** com os cases e
   acessórios dele (NT: jumper de 1 m e chapinha 0,35 por placa; NT 0,5 × 1: jumper de 1,5 m e chapinha 0,7; cada lote
   com a chapinha dele), e a origem diz o lote (*Plenária · P2.9mm Absen NT Reto*). Um item que serve a mais de um
   modelo soma antes de arredondar (os 3 lotes de NT: 720 placas → 760 jumpers de 1 m, e não 350 + 210 + 210 = 770).
   O que não depende do modelo (cunha, mão francesa, réguas, cabos de 20 m…) vai pela tela inteira; o peso e o
   consumo somam placa por placa. O **cabo de sinal** corre na vertical (as
   fileiras das colunas não se alinham), uma vez por placa: no caso do NovaLCT (8 colunas × 5 m: 2 colunas com 4
   pequenas + 3 grandes, 4 de grandes e 2 de pequenas) saem 4 portas de 14, 10, 10 e 20 placas, **todas com 336 × 1.680
   px** (EDIDs iguais). Os **circuitos** de AC seguem as portas: **sobem e descem como o cabo de sinal**, sejam quais
   forem as placas (pedido do Caio, 07/12/2026 — antes o "3 NT 0,5 × 1 por circuito" cortava a coluna no meio). Só
   passando do limite por cabo (3 kW) a porta se divide, em colunas inteiras. A Plenária (NT Flexível 45 × 4 m com colunas
   de NT 0,5 × 1): 45 portas = 45 circuitos, o maior com 1.992 W. Nas folhas, a placa grande sai inteira, com a
   etiqueta *WH-168x336* e o consumo dela no AC.
2. **Sinal** — escolha o padrão do cabo de cada tela pelos desenhos (o canto onde começa e o sentido, como a NovaStar
   mostra), serpentina, "linhas inteiras" ou "enche a porta" e o limite de pixels; ou **desenhe as portas à mão**:
   toque num gabinete e passe pelos outros na ordem do cabo (tocar no meio de uma porta continua dali; num gabinete
   livre, abre uma porta nova; *Desfazer*, *Limpar*, *Voltar ao automático*). A tabela mostra os pixels de cada porta
   e avisa quando passa do limite ou quando sobra gabinete sem porta. O desenho à mão começa do que o sistema sugeriu.

3. **Energia** — os circuitos de powercon (cores e números amarelos), as **réguas** (azuis; vermelha quando passa do
   limite) e os **racks** da sala desenhados embaixo, com os fios. Toque num circuito para escolher em qual régua ele
   entra (ou numa régua nova — dá para juntar circuitos de telas diferentes), numa régua para escolher o rack (ou um
   rack novo), num rack para o tipo (5, 9 ou 12 saídas) ou para tirá-lo. O sistema sugere; na primeira mudança a
   sugestão vira a montagem da sala. Circuito sem régua e régua sem rack o sistema completa sozinho; *Voltar ao
   automático* desfaz tudo.
4. **Processamento** — embaixo do chão, as **controladoras** (cada porta ligada na sua, com saídas usadas e pixels;
   vermelha quando passa) e a **processadora**. Toque numa porta para escolher a controladora (ou uma nova: MCTRL660,
   Taurus TB60 ou TB1) e a saída (ocupada troca de lugar), numa controladora para o tipo ou para tirá-la, e dê o nome
   da processadora. No automático cada tela usa quantas controladoras precisa (cada uma até as saídas ou os pixels:
   12 portas de 592 mil px → 3 por MCTRL660) e reparte as portas **por igual** entre elas — 45 portas em 3 CVT4K-S =
   15 + 15 + 15, não 16 + 16 + 13 —, para cada uma ficar com a mesma largura de imagem (EDIDs iguais); não dando conta
   exata, as primeiras levam uma a mais (44 → 15 + 15 + 14). A folha de Sinal desenha uma caixa por controladora com
   as portas dela.

Cada mudança grava a sala: o projeto (PDF) e a lista (cabos de 20 m, powercon 10 m, réguas, racks, camlocks,
controladoras) acompanham.

## Projeto técnico (AC e sinal) — no modelo da Projetech (Syngenta, OS 32465)

O projeto técnico de cabeamento sai **daqui** (Projeto da sala → *Exportar PDF*). Num evento com várias salas, o
botão da sala diz *PDF desta sala* e o **PDF de todas as salas** (na barra *Salas do evento* e na tela do evento)
junta tudo num arquivo só: cada sala começa com a sua **folha de título** (desliga em *Folha de título*, por
sala), depois as folhas técnicas dela; a numeração é corrida e as listas de material vêm no fim.

**Projeto inteiro** (botão na barra *Salas do evento* e *Ver o projeto inteiro* na tela do evento): todas as folhas
de todas as salas numa tela só, na ordem do PDF e com a numeração dele — sem trocar de sala. Folhas pequenas (3 por
linha), médias (2) ou grandes (1). Cada folha tem **Editar** (abre a sala já nessa folha; tocar na folha faz o mesmo)
e **Excluir** (a mesma regra do *Excluir folha* da sala); cada sala tem **+ Folha** (abre a sala com a janela de
acrescentar) e **⇅ Ordem** (a ordem das folhas dela). **Arrastar:** cada folha tem a alça **⠿** no rodapé.
Segure e arraste para mudar a ordem dentro da sala (← → do teclado também). A lista de material de uma sala só
vai para o bloco *Listas de material* no fim do PDF quando é a última folha da sala; posta no meio, ela fica no
lugar dela, dentro da sala.

**Nome dos arquivos** (o padrão da equipe, sempre o nome do evento — nunca o da sala, porque o PDF já traz as
salas dentro): `Projeto Painel de LED - <OS> - <evento> - <local>` no projeto, `Lista Painel de LED - …` na lista
impressa ("Salvar como PDF" do navegador: o app põe esse nome no título da página na hora de imprimir) e
`Retorno Painel de LED - …` na folha do retorno. O que estiver vazio sai do nome.

A sala inteira numa folha 16:9, com o nome da sala, as telas e as medidas no alto e o carimbo da Projetech (nome do
projeto, local, tipo de projeto, engenheiro(a) responsável, data, escala, OS, cliente, agência e número da folha).

- **Cabeamento de AC** — cada circuito de powercon com a sua cor e o caminho do cabo (início verde, fim
  vermelho); os circuitos descem (cabo **fino**) até a ponta azul da **prolonga Steck** da régua e as prolongas
  descem (cabo **grosso**) até uma **tomada do rack de energia** da sala (as réguas da sala inteira repartidas
  nos racks). O rack é o do padrão da Projetech: caixa escura, painel cinza, tomadas Steck com disjuntor e LED,
  pés. **Rack de 9 saídas é balanceado na vertical** (cada fileira é uma fase): as réguas descem pela coluna —
  tomada de cima, do meio, de baixo — e só depois passam para a coluna seguinte, a partir do lado de onde vem a
  maioria; a régua mais de fora vai na tomada mais de baixo. **Rack de 12 é balanceado na horizontal**, uma fase
  em cada tomada — R, S, T, R / S, T, R, S / T, R, S, T: as réguas ocupam as tomadas nessa ordem (a fileira de
  cima inteira, depois a do meio), então 3 réguas seguidas ficam em 3 fases. Na fileira de cima o cabo desce por
  cima da tomada; nas de baixo, pelo vão à esquerda dela (na 1ª coluna, por fora do rack). No rack de 5: quem vem da esquerda entra pela
  coluna da esquerda, da direita pela da direita, e de cima pelo meio. Os cabos nunca se cruzam.
- **Resolução com vários painéis**: cada painel leva a dele em cima do desenho ("Central · 6 x 3 m · 2.016 × 1.008 px";
  a letra encolhe um pouco antes de cortar), e o carimbo traz a **Resolução total** — a soma das larguras pela
  altura do mais alto, como se estivessem lado a lado na saída da processadora. Pitch misturado sai com os dois
  ("3,91 / 2,98 mm"). Com um painel só, o carimbo continua "Resolução" com a dele. Os limites também saem de
  cada painel: "Limite por porta 650.000 / 520.000 px", e "Cabo de dados 2 por porta: Central" quando só uma
  tela tem redundância.
- **Cabeamento de Sinal** — cada porta com a sua cor e a etiqueta Novastar (C · P · RV · A · WH) em cada
  gabinete; as portas de cada tela descem até a **controladora** dela (MCTRL660: 4 portas e 2,3 milhões de
  pixels; ou Taurus TB60 / TB1) e as controladoras até a **processadora** da sala (Novastar H2, H5, H9 ou H15,
  escolhida em *Energia e processamento da sala*). Com a série H, a tela pode usar um **extensor de fibra** no
  lugar da controladora: **CVT10** (10 portas) ou **CVT4K-S** (16 portas) — o cabo até a H sai preto e mais
  grosso, escrito "fibra". Com uma H na sala, a controladora **automática** da tela é o CVT — **CVT10 até 8 cabos, CVT4K-S acima** (a H não usa
  sending card; MCTRL660 só escolhendo à mão). **Sem processadora escolhida e com 4 portas ou mais** na sala
  (ex.: 10 × 4 m de V10 = 8 portas), o sistema já põe uma **H2 automática** em vez de 2, 3 sending cards: as telas
  vão pelo CVT e a lista não leva MCTRL660. A caixa *Processadora* mostra "— automática: H2 (8 portas) —"; para
  ficar com as MCTRL660, escolha **Nenhuma (sem processadora)**. Até 3 portas continua a MCTRL660. Também não muda
  quando outra H foi escolhida, quando uma tela tem a controladora escolhida à mão (MCTRL660 / Taurus) ou quando
  as controladoras foram montadas no editor (`js/motor.js`, `planoSala`; o `js/cabeamento.js` não mudou).
  **Importar a OS** lê a processadora: "Processador Novastar H9" (ou
  H2/H5/H15) vira a processadora da sala dela e as telas vão pelo CVT que a OS disser (CVT10 / CVT4K-S; sem dizer,
  o automático) — a janela de importar avisa. Cada aparelho é desenhado pela frente real dele (MCTRL660, TB60, TB1, CVT10, CVT4K-S
  e a frente da série H, na altura de cada modelo e da largura da controladora/CVT — todos de rack 19"; a H15, alta, ganha mais espaço embaixo das telas), no mesmo traço do rack. A **processadora e os CVTs ficam só no
  desenho**: não entram na lista (quem separa é outro setor). O cabo **USB AB** só vai quando tem **Taurus** (TB1 /
  TB60), 1 por lista — a MCTRL660 já leva o dela no kit.
  As bolinhas levam a **ordem do cabo**: verde onde o cabo entra (1, 2…) e, com **redundância** (Cabo de dados:
  2 por porta), a vermelha do fim da corrente vira **1B, 2B…** (onde entra o cabo reserva: pelo lado contrário,
  assim uma quebra no meio da corrente não apaga nada). Cada controladora ganha a **gêmea de reserva**, o mesmo
  aparelho com as mesmas saídas — painel de 16 portas: 16 cabos no **CVT 1** e 16 no **CVT 1 BKP** (MCTRL660:
  Sending card 1 BKP…). Na folha de Sinal os cabos da reserva são **vermelhos**, e **todo cabo vai até a bolinha dele** (o preto até a
  verde, o vermelho até a 1B), sempre pelo caminho mais limpo: bolinha na fileira de baixo → sai da borda, embaixo
  dela; bolinha no alto, sozinha na coluna → desce reto pela faixa livre entre a bolinha e a borda do gabinete (passa
  ao lado das bolinhas de baixo); várias bolinhas empilhadas na coluna (faixas deitadas) → todas saem pelo lado mais
  perto, por baixo das letras, e descem por fora do painel lado a lado, no mesmo passo, sem se cruzar
  (`rotasAteBolinhas`). No editor de montagem (4 · Processamento) é igual: a BKP aparece ao lado da principal,
  tocar nela escolhe a principal, e com muitas controladoras a fileira encolhe por igual para caber; a
  reserva fica ao lado da principal (dá para arrastar) e segue o tipo e as ligações dela. A lista conta as de
  reserva (sending cards em dobro).
  **Reserva na mesma CVT** (Cabo de dados: "2 por porta · mesma CVT", para quando falta CVT no galpão): em vez da
  BKP, os cabos reserva vão nas **saídas que sobram da própria CVT/controladora**, depois das principais — a
  Piscina de 4 portas fica numa CVT10 só, saídas 1–4 principais e 5–8 as reservas 1B–4B. A legenda ganha a linha
  vermelha "P5–P8: reserva 1B–4B", o carimbo diz "2 por porta (mesma CVT)" e o automático conta os dois cabos
  na regra dos 8 (5 portas = 10 cabos → CVT4K-S). Cada porta passa a ocupar 2 saídas, mas os pixels não dobram
  (a reserva repete a mesma corrente). Ligada à mão numa CVT sem saída livre para todas as reservas, elas voltam
  para a CVT BKP e a tela avisa. O padrão continua a CVT BKP. No AC, a verde leva
  o número do circuito. A etiqueta fica em cima à esquerda do gabinete e o cabo corre no canto de baixo à direita
  (nada passa por cima das letras). O que cada letra quer dizer:
  **C** = qual sending card da sala · **P** = a saída dessa sending card onde o cabo liga ·
  **RV** = a receptora: a posição do gabinete na corrente (RV-1 é o primeiro) · **A** = ângulo (rotação) ·
  **WH** = largura × altura do gabinete em pixels.
  As controladoras têm o nome que a equipe usa, numerado por família na sala: **Sending card 1, 2…** (MCTRL660),
  **Taurus 1, 2…**, **CVT 1, 2…**. As saídas de cada uma são **sempre 1 a 4** (1 a 10 na CVT10…): a bolinha verde
  no painel leva a saída da sending card (recomeça em cada uma) e embaixo de cada aparelho sai
  "Sending card 2 · 4 portas" / "P1–P4: Central" (misturado: "P1–P2: Central · P3: Lateral").
  Na folha de **AC**, a etiqueta de cada gabinete é **R** = a régua da sala onde o circuito liga (R-1, R-2…) ·
  **CI** = o circuito (o nº da bolinha verde) · **G** = a ordem do gabinete na corrente do powercon (G-1 é o
  primeiro) · **W** = o consumo máximo do gabinete.
- Sala pequena (1 tela, 1 régua): uma folha só, **AC e Sinal**, como o Foyer — embaixo do painel, a prolonga e o
  rack na metade da esquerda e a controladora → processadora (desenhadas) na da direita. Dá para pedir sempre
  separadas ou sempre juntas em *Energia e processamento da sala*.
- **Folha de título** de cada sala (como nas implantações da Projetech): logo, o nome da sala grande, JOB, Cliente e
  Local, as faixas azul e azul-claro, as duas linhas sob o título e o símbolo em degradê no canto — medidas tiradas
  da folha de título padrão. Vem antes das folhas da sala e **não entra na numeração** (no PDF do
  evento, as folhas técnicas seguem numeradas de 1 a N; cada sala com a sua folha de título). Tira em *Energia e
  processamento → Folha de título: Sem*. Nome da sala, JOB, Cliente e Local **encolhem sozinhos** para não entrar
  na faixa azul da direita nem no anel do canto (até 40% do tamanho; mais comprido que isso, corta com "…").
- **Lista no fim do PDF** (para imprimir e mandar pro evento): a lista de material da sala vira folha do projeto, na
  mesma moldura e carimbo — letra de impressão (nunca menor que 9,5 pt, também no A4), duas colunas por folha,
  categorias como no romaneio, quadradinhos *Separado* / *Retorno*, e as assinaturas na última folha. Lista grande
  quebra em quantas folhas precisar. No PDF do evento, as salas vêm em sequência (título + folhas técnicas) e **todas
  as listas no fim**, com a numeração corrida (a não ser a que você pôs no meio da sala em ⇅ Ordem). Tira em *Energia e processamento → Lista de material no PDF: Sem*.
- **Folha de lotes** (pedido do Caio, 08/12/2026): logo depois do título, mostra **onde, quantos e quais são os lotes**
  da sala. Lote é cada modelo de placa (NT Flexível, NT Reto, NT Quina…), e o mesmo modelo em duas telas conta como um
  lote só. A folha traz:
  - o desenho do editor, com cada placa na cor do lote dela e o nome curto no trecho;
  - as cotas *45 m — 15.120 px* e *4 m — 1.344 px* e a corrente dos trechos embaixo (2 m · 3,5 m · …);
  - uma tabela com Placas, Cases, m² e *Onde* ("0–2 m (col. 1–4) e 43–45 m (col. 87–90)"; "a tela inteira").
  O carimbo mostra placas e cases por lote. A escala é **a mesma da folha de AC**: segue o zoom dela; sem a de AC,
  usa a de Sinal. Os painéis e a tabela podem ser arrastados.
  Quando entra:
  - sozinha, quando a sala tem 2 ou mais lotes;
  - nas salas com um lote só, por **+ Folha → Lotes**;
  - em *Energia e processamento → Folha de lotes* (Automático / Com / Sem).
- **Ordem das folhas** (botão **⇅ Ordem** nas *Folhas do PDF* e em cada sala do *Projeto inteiro*): segure a alça
  **⠿** e arraste (↑ ↓ na alça, pelo teclado). Vale para todas as folhas da sala: título, lotes, AC, Sinal, as
  acrescentadas e a lista, que anda inteira mesmo com várias páginas.
  A numeração do carimbo segue a ordem, e *Ordem padrão* volta ao normal. Uma folha nova entra logo depois da folha
  de onde foi criada, sem bagunçar a ordem escolhida.
- **Folhas do projeto: excluir e acrescentar** (nas *Folhas do PDF*):
  - **Excluir folha** (botão na barra da folha): Título, Lotes, AC, Sinal ou Lista saem do PDF; a numeração se refaz.
    **Qualquer folha pode sair, até todas** (ex.: num evento de 2 salas, uma fica só com a lista): excluir folha nunca
    mexe na lista da sala, só no PDF. Para voltar: **↺ Restaurar folhas** (no projeto da sala e em cada sala do
    projeto do evento; aparece quando há folha excluída) põe de volta Título, AC, Sinal e Lista de uma vez, sem perder o
    que foi mexido nas outras folhas — ou **+ Folha → Pôr de volta**, uma por uma.
  - **+ Folha** (ao lado das abas): a folha nova entra **depois da que está aberta**, com a moldura e o carimbo da sala:
    - **Com imagem**: implantação, render ou foto do palco (JPG ou PNG; a imagem é guardada com a sala, reduzida a
      2000 px). Ocupa a área do desenho sem deformar; *Trocar imagem* na barra;
    - **Em branco**: para observações e instruções de montagem (+ Texto, com seta);
    - **Cópia desta folha** (AC ou Sinal): outra vista da mesma sala — zoom, lugares, título e textos só dela;
    - **Lotes**: a folha de lotes, nas salas em que ela não entra sozinha.
  - Título e textos de cada folha acrescentada são editáveis como nas outras; excluir uma acrescentada: Ctrl+Z desfaz.
- **Prancha editável** (na prévia das *Folhas do PDF*; tudo vem no padrão e o que você muda fica gravado na sala
  e vale no PDF):
  - **arrastar** telas, racks, controladoras/CVT e a processadora — os cabos se refazem sozinhos;
  - **ímã**: ao arrastar (aparelho, tela, texto ou seta), gruda nas bordas e no meio dos outros e no meio da folha,
    com uma guia vermelha tracejada; meio com meio tem preferência. Segure **Alt** para arrastar solto, ou desligue
    no botão **🧲 Ímã** (fica lembrado no aparelho);
  - **ligar um cabo**: arraste a bolinha verde da porta até uma controladora/CVT. Tocando na porta: trocar a
    controladora e a saída, *Toda a tela aqui* (leva todos os cabos daquela tela) ou *Desligar* (a porta fica
    **solta**, em vermelho, até você ligar de novo);
  - **tocar (ou botão direito) num painel, rack, aparelho ou na processadora**: abre uma barra ao lado dele
    (no celular, embaixo da folha) — tocar fora fecha:
    - **painel**: *Editar* (nome, modelo e medida, sem sair da prancha), *Duplicar*, *Excluir*;
    - **controladora/CVT**: trocar o tipo, *Duplicar*, *Desligar os cabos*, *Excluir*;
    - **rack**: trocar o tipo (5/9/12 saídas), *+ Rack* (o novo leva metade das réguas deste), *Excluir* (as réguas
      vão para os outros racks; o único rack da sala não sai);
    - **processadora**: o modelo (Novastar H2/H5/H9/H15) ou *Excluir* (a sala fica sem processadora — também em
      *Energia e processamento → Processadora: Nenhuma*);
  - **Acrescentar** (barra em cima da folha): *+ Painel*, *+ Rack* (folha de AC) e, na folha de Sinal, a
    processadora **+ H2 / + H5 / + H9 / + H15** (uma por sala: pôr outra troca a que estava; a da sala fica
    acesa) e *+ MCTRL660 / + CVT10 / + CVT4K-S…*. A controladora que o sistema sugeriu e ficou sem cabo some
    sozinha. A processadora vem antes da controladora: com 2 telas ou mais, ou com **CVT** (que recebe a fibra
    da série H), ela já aparece no desenho — sem modelo, como *Processadora*, até você escolher (com 4 portas
    ou mais e nada escolhido, já aparece como H2 automática);
  - **textos**: toque no título, na descrição, no nome de uma tela ou aparelho, ou num campo do carimbo
    (projeto, local, sala, responsável, datas, cliente, agência, O.S.) e escreva por cima — vazio volta ao padrão;
  - **mover textos**: arraste o título, a descrição, o nome de uma tela ou de um aparelho (o carimbo fica no lugar);
  - **+ Texto**: um texto livre na folha (cor, tamanho, várias linhas) e, se quiser, **com seta** — arraste a ponta;
  - **Desenho − / +**: o tamanho do desenho na folha (a escala do carimbo acompanha);
  - **Desfazer / Refazer** (Ctrl+Z / Ctrl+Y ou Ctrl+Shift+Z): vale para tudo da tela do projeto (campos, editor
    e prancha), enquanto ela está aberta; e *Lugares automáticos*, *Ligações automáticas*, *Textos padrão*;
  - **atalhos** com algo selecionado na prancha (painel, rack, aparelho, processadora ou porta): **Ctrl+C / Ctrl+V**
    copia e cola (painel duplicado, ou outro rack/aparelho igual — dá para colar em outra sala), **Ctrl+X** recorta,
    **Delete** exclui (porta: desliga), **Esc** solta a seleção. Nos campos de texto, os atalhos são os normais.
  - **Tela cheia**: botão no editor da *Montagem da sala* e nas *Folhas do PDF* — o cartão ocupa a tela toda (na
    Montagem, desenho à esquerda e dados à direita). *Sair* ou **Esc** voltam.
  Um CVT4K-S para várias telas: ponha o CVT4K-S e arraste para ele as portas (ou *Toda a tela aqui*) de cada tela.

O Projetech Calculator não faz este projeto: ele manda a sala para cá pelo *Gerar lista no Painel de LED*.

**As contas**: cada porta pega **linhas inteiras** (colunas na vertical, fileiras na horizontal) até o limite de
pixels — e de gabinetes, se houver —, **repartidas por igual** (9 colunas com até 4 por porta → 3, 3, 3 — o pixel
map do Calculator reparte igual). Linha que não cabe numa porta: a tela vira faixas iguais (fileira
de 40 com limite 23 → 2 de 20). *Encher a porta* (o "Livre" do Calculator) = uma corrente só. O canto, o sentido e
a serpentina vêm do Calculator; aqui, o automático escolhe o sentido que usa menos portas (empate: o que reparte
por igual). Cada bloco de porta é um **circuito** — um cabo de energia (dividido se passar do **limite por cabo**, 3 kW, ou do máximo de gabinetes do
painel — o NT 50×100 usa 3, da L'Oréal: 1 tronco por coluna; esse máximo nunca corta uma coluna no meio, então o
NT 50×100 de 4 m fica com 1 circuito de 4 placas por coluna); a régua junta circuitos até **7,04 kW**. Os dois limites ficam em *Energia e processamento da sala* (*Limite por cabo* e *Limite por régua*); o padrão é 3 kW por cabo e 7,04 kW por régua (32 A × 220 V) — pedidos do Caio, 08/12/2026 (por cabo: 3,5 → 4,4 → 3 kW; por régua: antes 7,5 kW). A tela sem desenho (m² ou nº de gabinetes) também usa o limite por cabo da sala. Quantidade fixada à mão não muda com o limite, mas a **sugestão** dela acompanha (o aviso *Quantidades que você fixou* mostra a conta nova — na Piscina do John Deere: powercon 10 m fixado em 10, a regra passou a sugerir 5). Os **racks** enchem até as saídas: 9 réguas
num rack de 9 — a 10ª abre o 2º — e as réguas se repartem **por igual** (15 → 8 + 7; 24 → 8 + 8 + 8; pedido do Caio,
07/12/2026: a Plenária de 45 m saía com 4 racks de 4). *Réguas por rack*, na sala, ainda aceita um número (até as
saídas do rack); vazio é o padrão.

**O que o projeto põe na lista**: RJ45 20 m (1 por porta, 2 com backup, + 1), powercon 10 m (1 por circuito, + 1),
réguas Steck/Powercon, racks da sala, camlocks (5 por rack trifásico, 3 por rack de 5), controladoras (+ 1 de
reserva por lista) e o cabo USB AB. Mão francesa e pesos vêm da estrutura (palco).

## Manutenção (acompanhamento por dia, semana e mês)

A tela tem cinco abas: **Registrar** · **Acompanhamento** · **Por técnico** (para quem não é administrador: *Minha
produção*) · **Conserto** (a fila do que espera conserto, com a quantidade na aba) · **Fotos** (do que voltou com
avaria, do conserto, ligadas ao evento de onde o material voltou — veja *Fotos*). O técnico abre direto em *Registrar*; o administrador, em *Acompanhamento*.

**Registrar**: o técnico registra o que fez nos painéis: **painel, case (opcional), o que foi feito** (troca de módulo,
reparo, fonte, receiving card, cabo interno, calibração, limpeza, revisão de case), **defeito**, **quantidade** e,
se quiser, o tempo. Embaixo, *Hoje você registrou* (manutenção e bancada do dia) e o atalho para a própria produção.

**Acompanhamento**: o **Dia**, a **Semana** ou o **Mês** (com ‹ › para andar e *Hoje*):

- os números da equipe — módulos trocados, reparados, cases, peças de bancada, registros/horas e consertos da fila —
  comparados com o dia útil anterior, ou com **o mesmo trecho** da semana/mês anterior quando o período ainda está andando;
- **Por técnico**: uma linha por pessoa com **módulos trocados, reparados, cases, bancada (peças e tarefas), horas e
  dias com registro** (e quantos dias úteis ficaram sem registro). **Nada é somado entre coisas diferentes**: trocar 1
  módulo, revisar 1 case e crimpar 1 cabo não pesam igual, então cada um fica na sua coluna;
- **Dia a dia por técnico** (no mês, *semana a semana*): o quadro pessoas × dias — em cada célula o que a pessoa fez
  naquele dia ("8 mód · 2 cases · 3 banc."; o detalhe aparece ao passar o dedo/mouse). **Dia útil que já passou sem
  nenhum registro** (manutenção ou bancada) de quem registra fica em **vermelho**;
- **Módulos por dia** (trocados e reparados), **por painel** e **defeitos**;
- os registros do período (no mês, abre com *mostrar*).

**Quem registra (e quem é cobrado)**: todo mundo que registrar aparece. A falta ("sem registro") só é cobrada de quem
tem **editar em Manutenção ou Bancada** (tela *Equipe*) e não é administrador — e só a partir de quando a pessoa entrou
na lista (ou do primeiro registro dela, se for antes). Quem registrou sem estar na lista aparece como *avulso*, sem
falta. A lista fica num documento interno da tabela do catálogo (`_equipe_producao`), que o app do **administrador**
atualiza sozinho ao abrir e ao mudar um acesso na Equipe — o técnico não lê a tabela da equipe no banco, então é assim
que todos veem os mesmos cobrados, sem mudar nada no Supabase. Sem essa lista (modo local, ou antes de o administrador
abrir o app) conta quem registrou nos últimos 30 dias.

**Por técnico** (a ficha): os números da pessoa no período comparados com o período anterior dela, o **dia a dia**
(os dias com registro, com o que fez, e os dias úteis sem nada), módulos por dia, **o que fez no período** (cada tipo de
trabalho com a sua unidade) e os registros dela (manutenção e bancada). O administrador abre a ficha de todos (tocando
no nome na tabela ou no quadro, ou pelos botões com os nomes); os outros veem a **própria ficha** e o acompanhamento
da equipe. **Sem meta e sem pontos por enquanto** (ficou para depois).

**Aviso no Início**: quem é cobrado e está há **2 dias úteis ou mais** sem registrar nada (manutenção ou bancada)
aparece em *Atenção* ("Fulano está há 3 dias úteis sem registrar"); tocar abre a ficha. Continua também o aviso de
quinta-feira quando ninguém registrou manutenção de módulos na semana.

**Relatório** (botão *Relatório* do período, ou *Gerar relatório*): o do período na tela, ou hoje, ontem, semana,
mês, últimos 3 meses ou datas à escolha — **geral** (qualquer um gera) ou **de um técnico** (cada um gera o próprio; o
administrador, o de qualquer um). No Acompanhamento sai o geral; na ficha, o da pessoa. Abre na tela e imprime/salva em
PDF, com a **produção por técnico** (a mesma tabela) e o quadro **dia a dia** (até 2 semanas) ou **semana a semana**
(até ~2 meses) — no do técnico, só a linha dele.

Na aba **Conserto** fica a fila **Aguardando conserto**: o que voltou com avaria de um evento cai ali sozinho e fica
fora do estoque até ser concluído (o conserto de painel entra também no controle da semana).

## Bancada (acompanhamento por dia, semana e mês)

O técnico registra o que fez no galpão (montagem e reparo de cabo, organização de case, estrutura, limpeza do
galpão, contagem…), com quantidade e tempo opcionais. O acompanhamento é o mesmo da Manutenção: **Dia / Semana /
Mês**, peças e tarefas comparadas com o período anterior (o mesmo trecho, se ainda estiver andando), a produção da
bancada por dia e por técnico, por técnico e por tipo de trabalho, e os dias úteis sem registro em vermelho. A
bancada também entra na Manutenção (coluna *Bancada* do *Por técnico*, o quadro dia a dia e a ficha de cada um) e no
relatório geral.

## Tarefas (agendar o que tem que ser feito)

Pedido do Caio (13/12/2026). Menu **Tarefas** (no celular, na barra de baixo, no lugar do Estoque, que foi para *Mais*),
com o número das **minhas tarefas atrasadas ou de hoje**.

- **Qualquer um cria tarefa**, para si, para outra pessoa ou para **qualquer um da equipe**: o que tem que ser feito, a
  **área** (Bancada, Manutenção, Teste, Galpão, Outro), o **dia**, uma observação e, se quiser, o **evento** ligado
  (a mesma escolha de evento das fotos). Passando para outra pessoa, o app manda uma mensagem no chat avisando
  ("📋 Tarefa para Ana: …"), se a caixa *Avisar a pessoa no chat* ficar marcada.
- **Repetição (opcional)**: não repete · todo dia útil (seg a sex) · toda semana, nos dias marcados (ex.: seg e qui) ·
  todo mês, no mesmo dia (dia 31 vira o último dia nos meses curtos, sem escorregar). Ao concluir ou **pular** uma vez,
  aquela vai para o histórico e nasce a próxima. Tarefa repetida esquecida não acumula: a próxima é a primeira data a
  partir de hoje. No ⋯: *Editar*, *Pular esta vez*, *Parar de repetir*, *Excluir* (pode quem criou, a pessoa da tarefa
  ou o administrador). Concluir, qualquer um pode.
- **Concluir vira registro de produção**: o ✓ abre o registro já preenchido — **Manutenção** (área Manutenção: painel,
  o que foi feito, quantidade, defeito) ou **Bancada** (as outras áreas; Teste entra como o tipo novo *Teste de
  material*, Galpão como *Limpeza / organização*). Conta na produção de quem concluiu, no dia de hoje. Dá para tocar
  em *Só marcar como feita*. Quem não registra produção só marca como feita. A tarefa guarda o registro que gerou.
- A tela mostra **Minhas** (as minhas e as de qualquer um) ou **Todas**, filtro por área, e os grupos **Atrasadas**
  (vermelho), **Hoje**, **Próximos 7 dias**, **Mais para frente** e as **feitas nos últimos 14 dias** (com quem fez).
- A **Bancada** tem o cartão *Tarefas da bancada* (Bancada, Teste e Galpão) e a **Manutenção** o *Tarefas de
  manutenção* (em Registrar, Acompanhamento e Conserto): as dos próximos 7 dias, com **+ Tarefa** já na área certa.
- **Início → Atenção**: as minhas tarefas atrasadas (até 5, uma por linha) e "N tarefas para hoje".
- **Para funcionar online, rode o `supabase-led.sql` de novo** (libera a tabela `tarefas` para todos da equipe). Antes
  disso o banco recusa as tarefas e o app avisa.

## Chat da equipe

Um botão redondo no canto da tela (com o número de mensagens não lidas) abre o **chat da equipe**; o **×** recolhe
de novo (o app lembra, neste aparelho, se ficou aberto). É **uma conversa só, com todo mundo do app** — não tem
conversa particular. Enter envia; Shift+Enter quebra a linha. Ninguém edita nem apaga mensagem (nem a própria).

**Alerta**: o **sino** ao lado da caixa de texto manda a mensagem como alerta, **para todos** ou **para uma pessoa**
(a lista vem da Equipe). Na tela de quem recebe aparece um aviso vermelho **por cima de tudo**, com som e vibração,
até a pessoa tocar **Ciente** (ou *Ciente e responder no chat*). Na conversa, quem mandou (e o administrador) vê
**quem já deu ciente e a que horas, e quem falta**. O alerta só chega com o app **aberto** (mesmo em outra aba ou em
segundo plano, com notificação do aparelho se a pessoa deixou); quem estava com o app fechado vê o alerta quando
abrir — alerta com mais de 7 dias não aparece mais na tela, só na conversa. O navegador pode segurar o som e a
vibração até a pessoa tocar na tela uma vez.

**Para ligar o chat no modo online: rode o `supabase-led.sql` de novo** (Supabase → SQL Editor → cole → Run; pode
rodar quantas vezes quiser, não apaga nada). Ele libera a "tabela" `chat` para todo mundo da equipe e trava a edição
das mensagens. Antes disso, o banco recusa as mensagens e o chat avisa ("o banco ainda não aceita o chat").
A lista de pessoas para o alerta é um documento interno (`_equipe`) que o app do administrador atualiza sozinho.

**Foto no chat** (pedido do Caio, 11/12/2026): a **câmera** ao lado do sino tira ou escolhe fotos (até 10 de uma vez).
O que estava escrito vira a mensagem. Dá para **ligar a um evento** (opcional): os eventos de agora vêm em cima, e há
busca por nome, OS ou sala. Num evento com várias salas, escolhe-se o evento todo ou uma sala. A foto aparece na
mensagem, com o nome do evento (toque leva ao evento), e **também nas fotos do evento**. A mensagem com foto só sai do
aparelho depois que a foto subiu: ninguém recebe a mensagem sem a foto.

**Online e visto por último** (igual no WhatsApp, só no modo online): no topo do chat, quem está online agora ("Ana,
Bruno online"). Tocando no topo, a equipe toda: **online** (bolinha verde) ou **"visto por último hoje às 14:32"**,
"ontem às 18:05", "ter. às 10:00", "em 28/11 às 09:12". Online = app aberto e na frente: o app avisa a cada 2
minutos e, ao ir para segundo plano ou fechar, grava a saída; quem fechou sem avisar (bateria, sem sinal) sai do
online em até 5 minutos. No alerta, a escolha da pessoa mostra quem está online. Quem ainda não abriu a v89 aparece
como "ainda não apareceu". Cada um só grava a própria presença (o banco confere), e ela não conta como "alteração
para enviar" (não trava o *Sair*).

## Fotos (lista / evento, chat e manutenção)

Pedido do Caio, 11/12/2026: fotos ligadas ao evento, de qualquer lugar do app. **Vídeo fica para depois.**

- **Na lista (sala)**: cartão **Fotos do evento** (num evento com várias salas: *Fotos desta sala e do evento*), com
  **+ Foto** (*Tirar foto* abre a câmera do celular; *Da galeria* escolhe até 10). A foto vai para aquela sala. Aparecem
  as fotos da sala e as do evento todo, de onde vierem (lista, chat, manutenção — com a etiqueta "chat" / "manut.").
- **No evento (várias salas)**: cartão **Fotos do evento** com todas as fotos de todas as salas e filtro por sala
  (*Todas · Evento todo · Plenária · Foyer…*). O **+ Foto** pergunta *De qual sala?* (ou o evento todo).
- **No chat**: a câmera ao lado do sino (veja *Chat da equipe*), com a ligação ao evento opcional.
- **Na Manutenção**: aba **Fotos**, com **+ Foto** e *De qual evento voltou?* (opcional). A foto aparece na aba e
  também no evento de onde o material voltou. Os eventos que voltaram há até 10 dias ainda contam como "agora".
- **Ver**: toque na miniatura: tela cheia, setas (ou arrastar para o lado, ou ← →), legenda, quem tirou, quando, de
  onde veio e o link do evento. **Baixar** salva a foto no aparelho.
- **Apagar**: só **quem mandou** ou o **administrador** (o banco confere). Some para todo mundo, inclusive da mensagem
  do chat, e fica no registro de atividade quem apagou.
- **Tamanho**: a foto é reduzida no próprio celular antes de subir (lado maior até 1600 px, JPG, cerca de 200–400 KB),
  mais uma miniatura (360 px). No plano grátis do Supabase (1 GB) cabem umas 3 mil fotos. Para ver quanto já foi usado,
  rode no SQL Editor a consulta que está no fim do `supabase-led.sql`.
- **Sem sinal**: a foto fica no aparelho ("Enviando…" no topo) e sobe sozinha quando a internet volta. O arquivo
  sobe **antes** do registro, então quem recebe já encontra a foto. Foto aberta uma vez fica guardada no aparelho (abre
  sem sinal). No modo local, as fotos ficam só no aparelho.
- **Onde fica**: o registro na "tabela" `fotos` (`js/fotos.js`) e o arquivo no **Storage do Supabase**, numa pasta
  **privada** `led-fotos` (só quem é da equipe vê; o app baixa com o login).

**Para ligar as fotos e o "online" no modo online: rode o `supabase-led.sql` de novo** (Supabase → SQL Editor → cole
→ Run). Ele cria a pasta `led-fotos` no Storage (privada, até 5 MB por arquivo), libera as "tabelas" `fotos` e
`presenca` para a equipe, deixa só quem mandou (ou o administrador) apagar a foto e cada um gravar só a própria
presença. Antes disso, as fotos ficam esperando no aparelho (nada se perde) e o topo avisa "rode o supabase-led.sql
de novo"; a presença é recusada sem atrapalhar o resto (cada "tabela" nova sobe no seu próprio envio).

## De onde vieram os números

- **Catálogo** = a "LISTA ZERADA" de `Desktop\Lista - Painel de Led e Racks de energia - PROJETECH EVENTOS.xlsx`,
  (versão de 13/10/2026), na mesma ordem. Quantidades: **só a aba "INVENTÁRIO (NOVO)"**. O que está em
  branco nela fica "não contado" — o sistema não acusa falta do que não sabe; quem contar preenche no Catálogo.
- **Regras** = calibradas em ~30 telas das listas conferidas (`Desktop\Bagun\LISTAS (ATUALIZADO)`). Nas
  telas simples (e conferido contra as listas de outubro/2026: Amgen, Fico, L’Oréal, Sandoz, Vertex, Mulli) o sistema acerta os cases em 97% dos casos (±15%), réguas e pranchas em 100%/97%, jumpers em 87%.
  O Honda 6 × 3,5 m sai idêntico à lista conferida (é um dos testes automáticos).
- **Limites de energia** (definidos pelo Caio em 08/12/2026): **3 kW por cabo** e **7,04 kW por régua** (32 A) —
  mudam os powercon de 10 m, as réguas e os racks. Ficam no Projeto da sala.
- **A confirmar**: pixels por porta (**650.000**) — muda os cabos de 20 m. Fica em Catálogo → item do painel.

Tudo é editável: **Regras** (com simulador) e **Catálogo**.

**Categorias do catálogo** (Catálogo → *Categorias*): criar, renomear, excluir e mudar a ordem (↑ ↓). Ao excluir
uma categoria com itens, você escolhe para qual categoria eles vão. *Painel de LED* não sai (é dela que o sistema
tira os painéis), mas pode mudar de lugar e de nome. **A ordem das categorias é a ordem da lista**: na tela, na
impressão, na separação, no retorno e na folha do projeto; dentro de cada categoria vale a *Ordem no galpão* do
item. Isso vale a não ser que a lista tenha uma ordem arrastada ou uma categoria só dela (ver *Arrastar os
itens*). As categorias ficam num documento só, na tabela do catálogo (`_categorias`) — sincroniza com a equipe e vai
no backup, sem mudar nada no banco.

**Última atualização e histórico por item**: o Catálogo mostra no topo a última mudança (data, hora, quem e qual
item) e, em cada item, "atualizado dd/mm/aaaa hh:mm · quem". Dentro do item: *Última atualização* e o *Histórico de
alterações* campo a campo ("Inventário: 15 → 16; Patrimônio: + R9-001"), junto com as contagens do Estoque. Vem do
registro de atividade (que não se apaga). Salvar sem mudar nada não vira histórico.

**Patrimônio**: no item do Catálogo, os *Números de patrimônio* (só nos itens que têm): cada número é uma etiqueta
com × para tirar (com *Desfazer*); para acrescentar, um número, vários (0012, 0015) ou uma faixa — "R9-001 a R9-040"
vira 40 (também "até", "…" ou " - " com espaço; "R9-12" é um número só). Mostra quantos são × o inventário, procura
quando passa de 24 e marca (●) os que estão agora em alguma lista. Na lista, a linha desses itens mostra "Patrimônio: …" e o botão *escolher / trocar*: toca nos números das
peças que vão (ou digita um novo — quem pode mexer no catálogo já cadastra lá também). Avisa ⚠ se a peça já está em
outra lista no mesmo período (lista sem data conta como o mesmo período). Aparece na impressão, na separação (⋯ →
*Patrimônio*) e no retorno. A cópia de uma lista não leva os patrimônios.

## Ligar o modo online (equipe + logins + permissões)

Usa o **mesmo Supabase do Projetech Calculator** — o login é o mesmo.

1. Supabase → **SQL Editor** → New query → cole **`supabase-led.sql`** → **Run**.
   (Cria só tabelas novas `led_*`. O administrador do Calculator vira o **administrador** daqui: acesso total.)
2. **`js/config.js`** já está preenchido (05/11/2026) com o endereço e a chave pública do Supabase do Calculator.
   Com ele preenchido o app pede login; para voltar ao modo local, esvazie os dois campos.
3. Para cada pessoa: Supabase → **Authentication → Users → Add user** (marque *Auto Confirm User*); depois,
   no app, menu **Equipe → Adicionar pessoa** com o e-mail dela e o que ela pode acessar.

O modo local e o online usam bancos separados no aparelho. Ao ligar o online, o administrador vê em
*Ajustes* o cartão **"Dados do modo local deste aparelho" → Levar para a nuvem**: sobe as listas,
manutenção, bancada, catálogo e regras que estavam só no aparelho (só o que ainda não existe na nuvem; nada é
apagado). No primeiro acesso com a nuvem vazia, o administrador também pode tocar *Carregar catálogo e regras
iniciais* no Início.

**Aparelho atrasado não duplica a lista** (08/12/2026 — na Plenária do John Deere os cases de NT Reto saíram
9 + 9: um aparelho sem uso desde 05/12 abriu o app, recalculou a lista sem ter as 3 linhas que outro aparelho já
tinha gravado e criou as 3 de novo). Agora, na nuvem:
- ao abrir, o app mostra a cópia do aparelho mas **só recalcula sozinho e só atualiza o catálogo e as regras padrão
  depois de baixar o que mudou** (e nunca no meio de um download); quando o sinal volta ou a conexão em tempo real
  reconecta, ele baixa o que passou;
- o download vai **pelo último registro visto**, não pela posição: o que é gravado no meio (até pelo próprio
  aparelho) não é mais pulado. Na versão 78 cada aparelho **baixa tudo de novo uma vez**, para recuperar o que
  tiver ficado para trás;
- **item repetido na lista**: se nenhuma cópia tem decisão de alguém, fica uma só (a de menor id, a mesma em todos os
  aparelhos); se uma cópia tem quantidade mexida ou separação, sai só a cópia sem decisão; se uma cópia foi
  removida à mão, nada muda. Quando sobram duas ativas, a lista mostra o aviso amarelo *Item repetido na lista*.

## Equipe e permissões

Só o **administrador** tem acesso total, vê a tela **Equipe** e gerencia os logins. Para cada pessoa ele
escolhe, módulo por módulo, **sem acesso / ver / editar**: Início e alertas, Listas, Separação, Retorno,
Estoque, Manutenção, Bancada, Regras e Catálogo. Há modelos prontos — *Técnico do galpão*, *Só separação e
retorno*, *Só consulta* — e dá para ajustar um por um. Quem não tem acesso não vê a tela no menu; quem só
vê não encontra os botões de editar. O banco confere a mesma tabela (`js/permissoes.js` ↔ `supabase-led.sql`,
um teste garante que os dois batem) e recusa o que não foi liberado. Backup, regras padrão e apagar dados:
só o administrador.

No **modo local** não existe login: quem usa o aparelho entra com acesso total. Os acessos por pessoa valem
com o modo online ligado.

O registro de atividade não pode ser editado por ninguém (é a base da fiscalização). Nada é apagado do
banco de verdade — exclusão vira marcação, para todos os aparelhos ficarem sabendo.


**Trocar nome** (pedido do Caio, 11/12/2026): em cada pessoa da Equipe, *trocar nome* (ou *pôr o nome*, quando está
aparecendo o e-mail no lugar do nome — vem assim de quem entrou pelo login do Calculator sem nome, com o aviso amarelo).
O nome aparece no menu, no chat, na produção e como **Responsável Técnico(a)** no projeto. O app guarda quem fez cada
coisa pelo nome, então a troca leva o nome novo para os registros antigos: listas (criou, separou, conferiu…),
manutenção, bancada, fotos e a lista da produção (mantém o "desde"). O registro de atividade e as mensagens do chat
não se editam no banco: ficam com o nome de antes (o chat mostra o nome atual pelo id). No aparelho da pessoa, o nome
novo vale quando ela voltar ao app. Não muda o nome no Projetech Calculator.

## Arquivos

| arquivo | o que é |
|---|---|
| `js/motor.js` | **todas as contas** — regras, mesclagem com edição manual, separação, retorno, estoque por dia, alertas. Puro, sem tela |
| `js/seed.js` | catálogo (lista zerada), dados dos painéis e regras iniciais |
| `js/historico.js` | as listas conferidas, anônimas (só itens) — base do "costuma ir" |
| `js/dados.js` | IndexedDB no aparelho + fila de envio + sincronização em tempo real com o Supabase |
| `js/os.js` | lê o .xlsx da OS no navegador e tira cabeçalho, salas e painéis com medida |
| `js/cabeamento.js` | contas do cabeamento (as mesmas do pixel map do Calculator) e as folhas do projeto técnico (SVG e PDF) |
| `js/ui/projeto.js` | monta as folhas da sala com o que a lista sabe e exporta o PDF |
| `js/ui/receber.js` | recebe a sala do Calculator ("Gerar lista no Painel de LED") |
| `js/ui/projsala.js` | a tela Projeto da sala (começar pelo projeto) |
| `js/ui/montagem.js` | o editor da sala: Painéis, Sinal (portas à mão), Energia (réguas e racks) e Processamento |
| `js/chat.js` | as contas do chat (conversa, alertas pendentes, ciente, não lidas, mensagem com foto, online / visto por último) — puro, testado |
| `js/ui/chat.js` | o chat da equipe: botão, painel recolhível, o alerta por cima de tudo, foto na mensagem, online / visto por último |
| `js/fotos.js` | as contas das fotos (ligação com o evento e as salas, escolha do evento, quem apaga) — puro, testado |
| `js/ui/fotos.js` | tirar / escolher fotos (reduzidas no aparelho), galeria, visor em tela cheia, cartão de fotos |
| `js/ui/producao.js` | a produção por pessoa: a tabela por técnico e o quadro pessoas × dias (Manutenção e relatório) |
| `js/ui/*.js` | as telas |
| `js/permissoes.js` | quem pode o quê (módulos, níveis, modelos prontos) — o banco usa a mesma tabela |
| `supabase-led.sql` | banco, permissões por pessoa (RLS), tempo real, o administrador e a pasta privada das fotos (Storage) |
| `test/` | `node --test` dentro de `led/` — 138 testes (trocar nome, fotos, online / visto por último, chat, H2 automática, produção por pessoa, perdas, cabeamento, portas à mão, energia, processamento e projeto técnico, critérios de aceite, Honda 6 × 3,5 m, Syngenta, Borges e Costa, sincronização offline) |
