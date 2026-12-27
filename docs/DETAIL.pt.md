# Frases rápidas

## O que faz

Adiciona uma linha de botões de frase (`继续`, `提交`, `推送`, `发版` …) ao lado do campo de entrada.

- **Rótulo** — o botão mostra apenas o nome curto da frase.
- **Texto** — um clique envia diretamente o texto completo da frase.
- Os dois são editados separadamente, de modo que o botão pode ser curto enquanto a mensagem enviada é uma frase completa.

**O comportamento ao clicar é configurável** (por padrão: enviar diretamente):

- **Enviar diretamente (padrão)**: com o campo de entrada vazio e sem anexos, um único clique envia a frase.
- **Preencher o campo de entrada**: apenas escreve o texto no rascunho; enviar ou não fica a seu critério.

Em ambos os modos, se o campo de entrada **já contiver texto que você estava escrevendo ou anexos**, o clique não os substitui — a frase é inserida na posição do cursor.

## Onde fica a linha

A posição da linha de frases pode ser alterada a qualquer momento na página de configurações; a mudança entra em vigor imediatamente:

| Posição | Slot | Observações |
| --- | --- | --- |
| Abaixo do campo de entrada (padrão) | `conversation.composer.dock` | Uma linha disposta junto ao dock do host abaixo do cartão de entrada; é a mais espaçosa, ideal para muitas frases. |
| Acima do campo de entrada | `conversation.input.dock` | Uma linha completa acima do cartão de entrada. Sua largura e centralização seguem a geometria do cartão dock do host (`--dsh-composer-card-max-width` / `--dsh-composer-side-clearance` / `--dsh-composer-dock-inset`), alinhando-se às bordas internas do cartão; ela também fica acima da fila e do painel de tarefas, para não separá-los do cartão. |
| À direita da linha de ferramentas | `conversation.input.right` | Dentro da linha de ferramentas do campo de entrada (`+`, permissões, seletor de modelo), para manter os botões perto do cursor; o espaço é limitado e a forma de tratar o excesso é definida por «Tratamento de excesso». |

As três linhas são registradas, mas apenas a selecionada é renderizada — trocar é um redesenho, não um recarregamento da página.

## Recolher e ocultar

A linha de frases não deve atrapalhar a digitação, então pode ser recolhida temporariamente e sua forma habitual é uma configuração:

- **Recolher manualmente**: clique em `收起 ▾` no fim da linha e ela se reduz a uma pequena pílula `▸ 快捷短语`; clique na pílula para expandi-la temporariamente e novamente em «收起» para recolhê-la.
- **Recolher automaticamente** (padrão): com o interruptor «Recolher ao digitar» ativado, a linha se reduz à pílula assim que há texto ou anexos no campo, e se expande quando o rascunho é esvaziado.
- **Manter visível** — escolha esta opção para manter a linha completa.

Depois de expandir a pílula, clicar em uma frase funciona exatamente como com a linha aberta: se o campo já tiver conteúdo, o texto é inserido no cursor e o rascunho não é substituído.

A configuração **Exibição da linha de frases** da aba «Exibição e comportamento» é um grupo de opções segmentadas com quatro estados:

- **Mostrar a linha completa**: a linha permanece visível e o «收起» no fim ainda pode recolhê-la temporariamente;
- **Grupo de botões**: as frases passam a formar um controle segmentado contínuo, sem espaço entre elas; cada uma continua clicável. O botão «收起» e a engrenagem de gerenciamento também ficam no mesmo segmento, e o ajuste de largura decide se aparecem (primeiro descarta-se «收起», depois a entrada de gerenciamento); a entrada de gerenciamento ainda obedece ao interruptor «Mostrar acesso à gestão»;
- **Recolher em pílula**: resta apenas uma pequena pílula ao lado do campo de entrada; clique nela para expandir;
- **Ocultar completamente**: a linha desaparece por inteiro da interface — **nem a pílula permanece**, nada é mostrado.
  - A única volta é em **Configurações → Frases rápidas**, escolhendo outra opção em «Exibição da linha de frases» (ao escolher «Ocultar completamente», a indicação «整排已隐藏» aparece ao lado das opções).
  - Voltar para «Mostrar a linha completa» também limpa o estado recolhido e restaura a linha completa diretamente.

O botão `收起 ▾` no fim da linha equivale a escolher «Recolher em pílula». As quatro opções segmentadas derivam de quatro formas por `rowModeOf(hidden, collapsed, style)`, que o calcula assim: `hidden → 'hidden'`, `collapsed → 'pill'`, `style === 'group' → 'group'` e, no restante, `'full'`. A troca grava três chaves: «Grupo de botões» define `rowstyle='group'` e apaga `hidden` / `collapsed`, «Mostrar a linha completa» apaga `hidden` e `collapsed` e volta `rowstyle='row'`, «Recolher em pílula» grava `collapsed='1'`, `hidden='0'`, `rowstyle='row'`, e «Ocultar completamente» grava apenas `hidden='1'` e mantém `rowstyle` e `collapsed`; ao mostrar novamente, vale a prioridade de `hidden` em `rowModeOf`. `hidden` e `collapsed` continuam sendo a verdade comum para as versões antigas, o botão «收起» e o recolhimento automático.

> **Dica**: a chave `dsh.quick-phrases.rowstyle.v1` é nova e guarda apenas a escolha explícita «Grupo de botões»; assim dados antigos, várias janelas e edições manuais no `localStorage` não entram em conflito.

### Descarte automático em telas estreitas

Ao estreitar a janela, a linha descarta seus controles **um por um conforme a largura realmente disponível**:

- o «Cortar» padrão não exige nenhuma configuração extra e não usa um limite fixo em pixels; mude «Tratamento de excesso» para «Quebrar linha» ou «Rolar» nas configurações para manter as frases de outra forma (no formato grupo de botões, «Quebrar linha» se comporta como «Rolar»);
- o cálculo usa a largura medida, então rótulos curtos e longos degradam corretamente.

1. primeiro o botão **收起** (o menos importante);
2. depois o acesso **Gerenciar**;
3. depois as frases **da última para trás**, mantendo as primeiras.

Em largura extrema **apenas a primeira frase utilizável permanece** — a linha nunca fica vazia e, se não houver frases, os acessos recolher e gerenciar continuam disponíveis. Ao alargar a janela, os controles voltam pelas mesmas regras.

Mesmo que o botão recolher desapareça em telas estreitas, a linha ainda pode ser recolhida:

- um rascunho a reduz à pílula com «Recolher automaticamente»;
- ou você escolhe «Recolher em pílula» nas opções segmentadas «Exibição da linha de frases».

Se o acesso de gerenciamento desaparecer, **Configurações → Frases rápidas** continua abrindo o gerenciador. As quatro opções segmentadas, o recolhimento automático e a ocultação de frases não mudam.

Uma frase específica pode ser ocultada pelo interruptor de **olho** em seu cartão no gerenciador: o botão desaparece da linha, mas o cartão permanece no gerenciador marcado como «已隐藏»; clique novamente para restaurá-la. Cada cartão também tem um interruptor **Mostrar sempre** (alfinete): uma frase marcada assim não fica oculta por «Número máximo visível» nem pelo descarte em telas estreitas, e o cartão exibe «Sempre visível»; Mostrar sempre e Ocultar são mutuamente exclusivos — ativar um desativa o outro.

## Gerenciar frases

Abra **Configurações → Frases rápidas**. No topo há duas abas fixas: **Frases** (padrão) e **Exibição e comportamento**. Na aba Frases fica o painel de frases (abas segmentadas Global / Projeto, modo do projeto atual, lista de frases e faixa de manutenção), com as mesmas funções e operações; na aba de exibição, a área fixa contém a barra de abas e o cartão de **prévia da linha**, seguida da lista compacta de configurações. O rodapé mantém apenas a nota de salvamento automático e a linha da estrela.

As onze opções de comportamento ficam em linhas compactas de uma linha, divididas em três grupos:

- **Exibição e forma** (5): Posição de exibição, Exibição da linha de frases, Densidade dos botões, Conteúdo do botão e Mostrar borda;
- **Interação e comportamento** (2): Ao clicar em uma frase e Recolher ao digitar;
- **Mais ajustes** (4): Mostrar acesso à gestão, Mostrar botão de recolher, Número máximo visível e Tratamento de excesso. Este grupo começa recolhido e não se abre automaticamente quando os valores mudam; recolhido, seu cabeçalho sempre mostra um resumo dos valores atuais (acesso / recolher / máx. / excesso); clicar nele abre o grupo e os campos continuam montados.

Cada linha traz à esquerda o rótulo e um botão ⓘ, e à direita o controle; as explicações ficam recolhidas por padrão e o botão ⓘ as abre no próprio lugar (apenas uma aberta por vez, fecha ao trocar de aba e é acessível pelo teclado). As opções de vários estados continuam sendo botões segmentados (`role=group`, cada opção é um `button` com `aria-pressed`); **Mostrar borda**, **Recolher ao digitar**, **Mostrar acesso à gestão** e **Mostrar botão de recolher** são interruptores (`role=switch` + `aria-checked`). A terminologia antiga «Configurações avançadas» e a contagem «N personalizadas» não aparecem mais. A barra «N alterados» com **Restaurar todas as configurações** (confirmação em duas etapas; só restaura as onze opções, sem tocar em frases nem no modo de cada projeto) só aparece no topo da lista de configurações quando há ao menos uma opção alterada; se uma opção individual difere do valor padrão efetivo (Host Config, se houver; caso contrário, o padrão integrado), sua linha mostra um ponto e «Redefinir», que redefine só aquela opção (em «Exibição da linha de frases» também redefine as três chaves relacionadas). Continuam sendo onze configurações, e as chaves de armazenamento, valores e padrões não mudam.

A **prévia da linha** fica fixa no topo da aba «Exibição e comportamento», sobre um campo de entrada simulado, e mostra «posição · forma» (havendo projeto atual, também indica o modo «Combinar / Projeto primeiro»): os quatro estados (linha completa, grupo de botões, pílula, ocultação total) são refletidos; as frases são obtidas conforme o modo do projeto atual (padrão Combinar: projeto primeiro, globais depois; Projeto primeiro: apenas frases do projeto, com retorno às globais quando a lista do projeto está vazia; frases idênticas entre níveis são fundidas do mesmo modo) e então truncadas por «Número máximo visível» (frases marcadas como sempre visíveis são sempre mantidas). O cabeçalho da prévia inclui o interruptor **Simular digitação**, que simula um rascunho no campo: se estiver ativado, «Recolher ao digitar» estiver ativado e a linha não estiver oculta, a linha da prévia se recolhe em pílula como a linha real; o cartão e o interruptor trazem a dica «Prévia ilustrativa; o layout real se ajusta à largura do campo.». Ela é somente leitura e não faz o descarte por largura (isso fica com a linha real ao lado do campo de entrada): sem espaço, o CSS quebra, rola ou corta conforme «Tratamento de excesso».

Quando «Exibição da linha de frases» é «Recolher em pílula» ou «Ocultar completamente», o aviso aparece no topo da lista de configurações da aba «Exibição e comportamento» (antes da barra e do cartão de configurações) e explica que alguns detalhes dos botões não têm efeito, oferecendo «Voltar à linha completa» em um clique; o cartão fixo de prévia continua apenas mostrando a forma correspondente.

> **Ajuste de design para telas pequenas**: em telas estreitas (≤560px) o gerenciador apenas refina o layout — o rótulo do campo fica acima, as opções segmentadas ocupam toda a linha e se dividem por igual (36px de altura de toque cada), os interruptores aumentam, as explicações ⓘ continuam abrindo sob demanda com o texto completo, os alvos de toque crescem (textarea de 44px), os botões da seção dividem uma linha, as margens são reduzidas e o texto longo quebra em qualquer ponto; os rótulos «Nome de exibição» / «Texto enviado» e o botão de ícone dos cartões de frase são mantidos; **nenhum elemento é removido e nenhuma funcionalidade muda** (mecanismo diferente do descarte por largura da fila, descrito acima).

### Global e projeto

As frases têm dois níveis, **Global** e o **projeto atual**, alternados pelas abas segmentadas no topo do painel de frases:

- **Global**: aparece em todas as sessões; as duas frases padrão `继续` / `发版` são globais, e **Restaurar frases padrão** restaura apenas essas duas integradas aqui.
- **Projeto**: aparece apenas no projeto atual; ao lado das abas aparece o nome do projeto (o título da área de trabalho ou, na falta dele, o nome da pasta), e as frases do projeto são salvas separadamente por caminho do projeto.
- **Modo do projeto**: no painel de frases, o controle «Modo do projeto atual» oferece «Combinar» (padrão: frases do projeto primeiro, globais depois) ou «Projeto primeiro» (apenas frases do projeto; quando a lista do projeto está vazia, retorna às frases globais). A configuração é salva por caminho do projeto e vale só para o projeto atual; sem definição, o padrão é Combinar. Quando a lista do projeto está vazia e «Projeto primeiro» está selecionado, o painel avisa que a linha exibe as frases globais como retorno.
- Gerenciar, adicionar, excluir, ocultar, mostrar sempre, ícone e arrastar / ↑ / ↓ para reordenar atuam apenas no nível selecionado; **Limpar frases** limpa somente o nível atual, e a aba de projeto não oferece **Restaurar frases padrão**.
- **Copiar / Mover**: cada cartão de frase oferece botões de copiar e mover. Copiar acrescenta uma cópia com novo id no outro nível (a frase de origem permanece); Mover remove a frase do nível atual e a acrescenta ao outro. O nível de destino é o projeto atual ou Global; sem projeto atual detectado, os botões de copiar / mover para o projeto ficam desativados. Copiar / mover preserva o nome de exibição, o texto enviado, o ícone, o estado de ocultação e o de sempre visível; se o nível de destino já tiver o mesmo id, ele recebe um novo id.
- **Mostrar sempre**: cada frase pode ser definida como sempre visível. Essas frases não são cortadas por «Número máximo visível» nem descartadas no descarte do final em telas estreitas; é mutuamente exclusivo com «Ocultar». Recolher a linha inteira ou ocultá-la completamente continua seguindo a configuração «Exibição da linha de frases».
- A linha mostra o resultado conforme o modo do projeto atual: por padrão **Combinar** (frases do projeto atual primeiro, globais depois; uma frase global com o mesmo nome exibido, texto enviado e ícone de uma frase do projeto é fundida nela e exibida uma só vez, mantendo a entrada do projeto, e cópias ocultas ou com texto vazio não participam da fusão); em «Projeto primeiro», apenas frases do projeto, com retorno às globais quando a lista do projeto está vazia. Dentro de cada nível vale a ordem da lista; em seguida aplicam-se as regras existentes de ocultação, número máximo visível, ajuste de largura e recolhimento automático.
- Quando nenhum projeto atual é detectado (ou a página é aberta por uma entrada sem projeto), a aba de projeto fica desativada com um aviso e só Global fica disponível.

**Configurações de comportamento** (aplicadas ao selecionar, sem reiniciar). Valores, valor padrão e efeito das onze:

| Opção | Valores | Padrão | Efeito |
| --- | --- | --- | --- |
| Posição de exibição | Abaixo do campo / Acima do campo / À direita da linha de ferramentas | Abaixo do campo | Determina em qual slot a linha aparece; ao trocar, ela se move imediatamente. Os detalhes de cada posição estão em «Onde fica a linha», acima. |
| Ao clicar em uma frase | Enviar diretamente / Preencher o campo de entrada | Enviar diretamente | «Enviar diretamente» envia a frase com um clique quando o campo está vazio e não há anexos; «Preencher o campo de entrada» apenas escreve o texto no rascunho. Em ambos os modos, texto ou anexos existentes são preservados e a frase é inserida no cursor. |
| Exibição da linha de frases | Mostrar a linha completa / Grupo de botões / Recolher em pílula / Ocultar completamente | Mostrar a linha completa | Controla a forma habitual: «Grupo de botões» une as frases em um controle segmentado contínuo sem espaço, cada uma continua clicável, e o «收起» junto com a engrenagem de gerenciamento ficam no mesmo segmento; o ajuste de largura decide se aparecem (primeiro descarta-se «收起», depois a entrada de gerenciamento) e a entrada de gerenciamento ainda obedece ao interruptor «Mostrar acesso à gestão»; «Recolher em pílula» deixa apenas uma pílula expansível; «Ocultar completamente» não renderiza nada, nem a pílula, e só pode ser revertido nesta página. «Mostrar a linha completa» e «Grupo de botões» limpam o estado recolhido, e «Grupo de botões» ainda desfaz a ocultação total. Veja «Recolher e ocultar», acima. |
| Mostrar borda | Com borda / Sem borda | Com borda | Interruptor (ativado = com borda, desativado = sem borda). Controla se os botões de frase, a engrenagem de gerenciamento, o botão «收起», a pílula recolhida e a prévia de botões nesta página exibem contorno. «Sem borda» remove o contorno e usa a cor de fundo como distinção; no grupo de botões, os segmentos são separados por uma linha fina interna de 1px; o anel de foco do teclado não é afetado. A opção é ortogonal à forma da linha: linha completa, grupo de botões e pílula suportam com/sem borda de forma independente, e «Ocultar completamente» não renderiza botões, então ali não há efeito visível. |
| Mostrar acesso à gestão | Ícone de engrenagem / Ocultar entrada | Ícone de engrenagem | Interruptor (ativado = ícone de engrenagem, desativado = ocultar entrada). Aparência da entrada «Gerenciar» no fim da linha. Por padrão, nenhuma chave `manage.v1` é gravada (padrão do Host: `text`); os valores históricos `text` e `icon` desenham a mesma engrenagem e aparecem ativados, as novas escolhas gravam `icon` ao ativar e `hidden` ao desativar, e restaurar volta ao padrão. Desativado, nenhum botão de gerenciamento é renderizado, mas a linha continua funcionando e esta página continua acessível. |
| Recolher ao digitar | Recolher automaticamente / Manter visível | Recolher automaticamente | Interruptor (ativado = recolher automaticamente, desativado = manter visível). Se a linha se reduz à pílula quando há rascunho ou anexos. «Recolher automaticamente» a expande quando o rascunho é esvaziado; «Manter visível» mantém a linha completa. |
| Densidade dos botões | Padrão / Compacta / Confortável | Padrão | Ajusta juntos a altura, o preenchimento e a largura máxima de todos os botões de frase; a linha de ferramentas do campo de entrada desce um nível automaticamente. Também entra na estimativa de largura, enquanto o descarte em telas estreitas continua usando a largura real. |
| Conteúdo do botão | Somente texto / Ícone primeiro / Ícone + texto | Ícone primeiro | «Ícone primeiro» mostra só o ícone quando a frase tem um e, sem ícone, mostra o nome; «Ícone + texto» mostra os dois lado a lado; «Somente texto» mostra sempre o nome. |
| Número máximo visível | Todos / 3 / 5 / 8 / 12 | Todos | Limita quantas frases aparecem em uma linha; as demais continuam na lista, mas não são renderizadas. As frases marcadas como sempre visíveis são sempre mantidas e ocupam vagas; as demais frases completam o limite na ordem. Combina-se com o modo de excesso. |
| Tratamento de excesso | Cortar / Quebrar linha / Rolar | Cortar | Por padrão, remove botões do fim conforme a largura real; «Quebrar linha» mantém todas e as distribui em várias linhas; «Rolar» mantém todas em uma linha que rola lateralmente. No formato grupo de botões a linha não se divide: «Quebrar linha» se comporta como «Rolar» (o valor salvo não muda). Na linha de ferramentas, «Quebrar linha» pode aumentar a altura, enquanto rolar mantém uma linha. |
| Mostrar botão de recolher | Mostrar / Ocultar | Mostrar | Interruptor (ativado = mostrar, desativado = ocultar). Controla se o botão de recolher no fim da linha participa da renderização e do ajuste de largura; uma vez oculto, o recolhimento automático com conteúdo no campo continua funcionando. |

**Painel de frases** (uma linha por frase, o bloco inteiro compartilha um único painel com divisórias finas):

- **Arrastar para reordenar**: segure a alça à esquerda e arraste o cartão para cima ou para baixo; ao soltar, ele ocupa a nova posição. Também é possível movê-lo um passo por vez com **↑ / ↓** à direita do cartão. A ordem da lista é a ordem dos botões na linha, da esquerda para a direita.
- **Nome de exibição**: o campo de nome tem à esquerda o rótulo fixo «Nome de exibição»; seu valor é o texto do botão e é editado diretamente ali (p. ex. `提交`).
- **Ícone (definido por frase, fora das onze configurações globais)**: à esquerda do campo de nome fica o botão de ícone: sem ícone mostra «+ Ícone»; com ícone, mostra o ícone e «Ícone»; clicar abre o seletor com 30 ícones selecionados e agrupados por etapa do fluxo (Fluxo: Continuar, Parar, Concluído, Passagem, Reverter; Entrega: Versão, Implantar, Publicar, Hotfix; Versões: Branch, Commit, Push, Pull, Mesclar; Desenvolvimento: Corrigir, Testar, Refatorar, Compilar, Docs, Terminal, Código, Ajustes, Pesquisar; Colaboração: Pendências, Revisar, Discutir; Operação: Servidor, Banco de dados, Segurança, Alerta), cada um com nome localizado; ou qualquer emoji (vale o primeiro grafema, então emojis de vários pontos de código como ❤️, 🇨🇳, 👍🏽 e 👨‍👩‍👧‍👦 são preservados inteiros); vazio significa sem ícone. Os 14 ícones retirados (`bolt`, `rocket`, `sparkle`, `flag`, `braces`, `brackets`, `cloud`, `chip`, `file-code`, `folder`, `key`, `lock`, `link`, `git`) não aparecem mais no seletor, mas frases que já tinham um salvo continuam exibindo-o. Se o ícone substitui o texto é decidido pela configuração global «Conteúdo do botão»; o texto permanece sempre na dica e no nome acessível.
- **Texto enviado**: o campo grande abaixo, com o rótulo fixo «Texto enviado» à esquerda, aceita várias linhas.
- **Prévia do botão**: no rodapé de cada cartão, uma prévia em tempo real mostra como o botão fica e quantos caracteres ele envia, para perceber se o rótulo está largo demais.
- **Olho**: oculta ou restaura a frase. Oculto, o botão desaparece da linha e o cartão permanece no gerenciador com o selo «已隐藏». «Ocultar» e «Mostrar sempre» são mutuamente exclusivos.
- **Mostrar sempre (alfinete)**: marca esta frase como sempre visível e o cartão exibe o selo «Sempre visível»; clique novamente para cancelar. Frases sempre visíveis não são ocultadas por «Número máximo visível» nem pelo descarte em telas estreitas; é mutuamente exclusivo com Ocultar.
- **Copiar / Mover**: copia ou move esta frase para o outro nível (Global ↔ projeto atual). Copiar mantém a frase de origem e acrescenta uma cópia; Mover a remove do nível atual e a acrescenta ao outro. Se o nível de destino já tiver o mesmo id, um novo id é atribuído automaticamente; sem projeto atual, os botões de copiar / mover para o projeto ficam desativados. Depois da ação, um breve aviso de resultado aparece abaixo da lista.
- **✕**: o primeiro clique apenas transforma o botão em «Confirmar»; um segundo clique em até quatro segundos realmente exclui a frase, evitando exclusões acidentais.
- **Adicionar frase** é o único botão principal no cabeçalho do painel: acrescenta um cartão vazio no nível atual e coloca o cursor no rótulo. Quando a lista está vazia, o estado vazio oferece a mesma ação. A faixa **Manutenção**, no fim da lista, reúne **Restaurar frases padrão** (somente na aba Global; restaura as duas integradas) e **Limpar frases** (remove somente o nível atual; o botão fica esmaecido quando a lista desse nível está vazia); ambas entram no estado de confirmação no primeiro clique e executam no segundo. **Restaurar todas as configurações** fica no topo da lista de configurações da aba «Exibição e comportamento» e só aparece quando ao menos uma configuração difere do padrão (à esquerda mostra «N alterados»); devolve as onze configurações a Host Config / padrões integrados sem tocar nas frases de nenhum nível nem redefinir o modo de cada projeto, também em duas etapas; se uma única opção difere, sua linha mostra um ponto e «Redefinir».

As alterações são salvas e aplicadas imediatamente, sem reiniciar. As frases ficam no armazenamento local do navegador (`localStorage`), com o isolamento de armazenamento web do DSH — trocar de máquina ou limpar os dados do site faz com que se percam. Cada estado corresponde a uma chave:

```text
dsh.quick-phrases.v1             lista de frases (id / label / text / hidden / pinned / icon)
dsh.quick-phrases.projects.v1    frases do projeto ({ "<caminho do projeto>": Phrase[] }, somente matrizes não vazias)
dsh.quick-phrases.project-modes.v1 modo do projeto ({ "<caminho do projeto>": "project" }; somente valores não padrão, sem definição = Combinar)
dsh.quick-phrases.placement.v1   posição
dsh.quick-phrases.click.v1       comportamento de clique
dsh.quick-phrases.collapsed.v1   estado recolhido
dsh.quick-phrases.autohide.v1    opção de recolhimento automático
dsh.quick-phrases.hidden.v1      estado de ocultação total
dsh.quick-phrases.rowstyle.v1    forma da linha (row / group, padrão row)
dsh.quick-phrases.manage.v1      estilo da entrada de gerenciamento (icon / hidden; o valor histórico text aparece como icon)
dsh.quick-phrases.border.v1      borda (line / none)
dsh.quick-phrases.density.v1     densidade dos botões (standard / compact / comfortable)
dsh.quick-phrases.content.v1     conteúdo do botão (text / icon / both)
dsh.quick-phrases.maxcount.v1    número máximo visível (all / 3 / 5 / 8 / 12)
dsh.quick-phrases.overflow.v1    tratamento de excesso (shed / wrap / scroll)
dsh.quick-phrases.collapseentry.v1 botão de recolher (show / hide)
```

As quatro opções segmentadas «Exibição da linha de frases» não têm chave de valor própria: são compostas por `hidden.v1`, `collapsed.v1` e `rowstyle.v1`, e as gravam em combinação.

**Host Config como valor inicial**: o Host expõe a configuração do gerenciador de plugins como JSON via `GET /plugins/dsh-quick-phrases/config`. O cliente a lê uma vez a cada ativação, e ela só se aplica às configurações que **nunca foram gravadas localmente** (vale em memória, sem gravar no `localStorage`). Assim, alterações posteriores no gerenciador de plugins voltam a valer após reiniciar; assim que você escolhe um valor nas configurações, o valor local prevalece. O ponto de alteração, o «Redefinir» de cada linha e «Restaurar todas as configurações» se baseiam no padrão efetivo: Host Config quando existe (com seus valores válidos) e, caso contrário, os padrões integrados (recalculados se o Host Config chegar ou mudar depois). «Redefinir» apaga a chave local dessa opção e volta ao padrão efetivo; «Restaurar todas as configurações» apaga as chaves locais das onze opções e devolve o controle ao Host Config / padrões integrados. O modo do projeto (`dsh.quick-phrases.project-modes.v1`), assim como a lista de frases, só existe no `localStorage` local e não recebe valor inicial do Host Config.

## Abrir diretamente pelo campo de entrada

O botão **Gerenciar** no fim da linha leva à mesma página de configurações (se a linha estiver recolhida na pílula, expanda-a primeiro; na forma grupo de botões, ele fica no mesmo segmento).

- Nas configurações, o interruptor «Mostrar acesso à gestão» ativado mostra o ícone de engrenagem e desativado oculta a entrada. Por padrão, nenhuma chave local é gravada; os valores históricos `text` e `icon` desenham a mesma engrenagem e aparecem ativados, enquanto as novas escolhas gravam `icon` ao ativar e `hidden` ao desativar.
- Uma vez desativado, a linha não mostra mais o botão e **Configurações → Frases rápidas** é a forma de entrar.
- Se a entrada de configurações ainda não estiver montada na interface atual, a mensagem exibida é «请在『设置 — 快捷短语』中管理».

## Estilo

Botões, campos e cartões usam os tokens semânticos do host (`--dsw-alias-*`, `--dsw-radius-*`, `--dsw-focus-*`) e seguem os temas escuro e claro do DSH.

A cor de primeiro plano do botão principal vem de `--dsw-alias-label-primary-foreground`, igual à variante primary do botão do host, garantindo contraste nos dois temas.

## Limites

- As frases são texto simples: variáveis não são interpretadas e comandos não são executados.
- Elas aparecem apenas junto ao campo de entrada da sessão; tarefas em segundo plano e tarefas agendadas não são afetadas.
- O idioma segue o da interface do DSH (chinês / inglês); as duas frases padrão também são geradas localizadas conforme o idioma.

## Mais informações

- Detalhes de implementação (slots, camada de dados, estilos e testes): [docs/ARCHITECTURE.md](ARCHITECTURE.md)
- Contribuir: [CONTRIBUTING.md](../CONTRIBUTING.md)
- Relatórios de segurança: [SECURITY.md](../SECURITY.md)
