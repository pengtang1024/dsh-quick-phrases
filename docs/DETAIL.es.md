# Frases rápidas

## Qué hace

Añade una fila de botones de frase (`继续`, `提交`, `推送`, `发版` …) junto al cuadro de entrada.

- **Etiqueta**: el botón muestra solo el nombre corto de la frase.
- **Texto**: al hacer clic se envía directamente el texto completo de la frase.
- Ambas cosas se editan por separado, de modo que el botón puede ser corto mientras el mensaje enviado es una frase completa.

**El comportamiento al hacer clic se puede cambiar** (por defecto: enviar directamente):

- **Enviar directamente (predeterminado)**: con el cuadro de entrada vacío y sin archivos adjuntos, un solo clic envía la frase.
- **Rellenar el cuadro de entrada**: solo escribe el texto en el borrador; enviarlo o no queda en tus manos.

En ambos modos, si el cuadro de entrada **ya contiene texto que estabas escribiendo o archivos adjuntos**, el clic no los sobrescribe: la frase se inserta en la posición del cursor.

## Dónde se coloca

La posición de la fila de frases se puede cambiar en cualquier momento desde la página de ajustes; el cambio se aplica de inmediato:

| Posición | Ranura | Notas |
| --- | --- | --- |
| Debajo del cuadro de entrada (predeterminado) | `conversation.composer.dock` | Una fila dispuesta junto al dock del anfitrión bajo la tarjeta de entrada; es la más holgada, ideal para muchas frases. |
| Encima del cuadro de entrada | `conversation.input.dock` | Una fila completa sobre la tarjeta de entrada. Su ancho y centrado siguen la geometría de la tarjeta dock del anfitrión (`--dsh-composer-card-max-width` / `--dsh-composer-side-clearance` / `--dsh-composer-dock-inset`), de modo que se alinea con los bordes interiores de la tarjeta; además se coloca por encima de la barra de cola y del panel de tareas, para no separarlos de la tarjeta. |
| A la derecha de la fila de herramientas | `conversation.input.right` | Dentro de la fila de herramientas del cuadro de entrada (`+`, permisos, selector de modelo), para tener los botones cerca del cursor; el espacio es limitado y la forma de tratar el desbordamiento la decide «Desbordamiento». |

Las tres filas se registran, pero solo se renderiza la seleccionada; cambiar de posición es un simple redibujado, no una recarga de la página.

## Plegar y ocultar

La fila de frases no debe estorbar al escribir, así que se puede plegar temporalmente y su forma habitual es un ajuste:

- **Plegar manualmente**: haz clic en `收起 ▾` al final de la fila y toda la fila se reduce a una pequeña píldora `▸ 快捷短语`; haz clic en la píldora para desplegarla temporalmente y de nuevo en «收起» para plegarla.
- **Plegar automáticamente** (predeterminado): con el interruptor «Plegar al escribir» activado, la fila se reduce a la píldora en cuanto hay texto o archivos adjuntos, y se despliega de nuevo al vaciar el borrador.
- **Mantener visible**: elige esta opción para que la fila completa permanezca.

Desplegar la píldora y hacer clic en una frase se comporta igual que con la fila abierta: si el cuadro de entrada ya tiene contenido, el texto se inserta en el cursor y no sobrescribe el borrador.

El ajuste **Mostrar fila de frases** de la pestaña «Visualización y comportamiento» es un grupo de opciones segmentadas con cuatro estados:

- **Mostrar la fila completa**: la fila permanece visible y el botón «收起» del final sigue plegándola temporalmente;
- **Grupo de botones**: las frases se unen en un control segmentado continuo, sin separación entre ellas; cada una sigue siendo clicable. El botón «收起» y el engranaje de gestión también están en el mismo segmento, y el ajuste de ancho decide si aparecen (primero se omite «收起», luego la entrada de gestión); la entrada de gestión además obedece al interruptor «Mostrar acceso de gestión»;
- **Plegar en una píldora**: solo queda una pequeña píldora junto al cuadro de entrada; haz clic en ella para desplegar;
- **Ocultar por completo**: la fila desaparece por completo de la interfaz, **sin dejar siquiera la píldora**; no se muestra nada.
  - Para recuperarla hay que volver a **Ajustes → Frases rápidas** y elegir otra opción en «Mostrar fila de frases» (al elegir «Ocultar por completo» se indica «整排已隐藏» junto a las opciones).
  - Al volver a «Mostrar la fila completa» se borra además el estado plegado y la fila completa reaparece directamente.

El botón `收起 ▾` del final equivale a elegir «Plegar en una píldora». Las cuatro opciones segmentadas se derivan de cuatro formas: `rowModeOf(hidden, collapsed, style)` lo deriva con `hidden → 'hidden'`, `collapsed → 'pill'`, `style === 'group' → 'group'` y, en el resto, `'full'`. Al cambiarlo se escriben tres claves: «Grupo de botones» guarda `rowstyle='group'` y borra `hidden` / `collapsed`, «Mostrar la fila completa» borra `hidden` y `collapsed` y devuelve `rowstyle='row'`, «Plegar en una píldora» escribe `collapsed='1'`, `hidden='0'`, `rowstyle='row'`, y «Ocultar por completo» escribe solo `hidden='1'` y conserva `rowstyle` y `collapsed`; al volver a mostrar, manda la prioridad de `hidden` en `rowModeOf`. `hidden` y `collapsed` siguen siendo la verdad común para las versiones antiguas, el botón «收起» y el plegado automático.

> **Consejo**: la clave `dsh.quick-phrases.rowstyle.v1` es nueva y solo guarda la elección explícita «Grupo de botones»; así los datos antiguos, varias ventanas y la edición manual de `localStorage` no entran en conflicto.

### Descarte automático en pantallas estrechas

Al estrecharse la ventana, la fila descarta sus controles **uno por uno según el ancho real disponible**:

- el «Descartar» predeterminado no necesita ninguna configuración adicional, ni un punto fijo en píxeles; cambia «Desbordamiento» a «Ajustar» o «Desplazar» en los ajustes para retener las frases de otra forma (en la forma de grupo de botones, «Ajustar» se comporta como «Desplazar»);
- el cálculo usa el ancho medido, así que funciona igual con nombres cortos y largos.

1. primero el botón **收起** (el menos importante);
2. después el acceso **Gestionar**;
3. y luego las frases **de la última hacia atrás**, conservando las primeras.

En una extensión extrema **solo queda la primera frase útil**, la fila nunca se vacía y, si no hay frases, los accesos de plegar y gestionar siguen disponibles. Al ensanchar la ventana, los controles vuelven según las mismas reglas.

Aunque el botón de plegar desaparezca en pantallas estrechas, la fila aún se puede plegar:

- un borrador la reduce a la píldora con «Plegar automáticamente»;
- o puedes elegir «Plegar en una píldora» en las opciones segmentadas «Mostrar fila de frases».

Si el acceso de gestión desaparece, **Ajustes → Frases rápidas** sigue abriendo el administrador. Las cuatro opciones segmentadas, el plegado automático y la ocultación de frases no cambian.

Una frase concreta se puede ocultar con el interruptor del **ojo** en su tarjeta del administrador: al ocultarla, su botón deja de aparecer en la fila, pero la tarjeta sigue en el administrador marcada como «已隐藏»; vuelve a hacer clic para mostrarla de nuevo. Cada tarjeta tiene además un interruptor **Mostrar siempre** (chincheta): una frase marcada así no queda oculta por «Máximo visible» ni por el descarte en pantallas estrechas, y la tarjeta muestra «Siempre visible»; Mostrar siempre y Ocultar son excluyentes: activar uno desactiva el otro.

## Gestionar frases

Abre **Ajustes → Frases rápidas**. Arriba del todo hay dos pestañas fijas: **Frases** (predeterminada) y **Visualización y comportamiento**. En la pestaña Frases está el panel de frases (pestañas segmentadas Global / Proyecto, modo del proyecto actual, lista de frases y franja de mantenimiento), con las mismas funciones y operaciones; al cambiar a la pestaña de visualización, la zona fija contiene la barra de pestañas y la tarjeta de **vista previa de la fila**, y debajo la lista compacta de ajustes. El pie solo conserva la nota de guardado automático y la fila de la estrella.

Las once opciones de comportamiento se disponen en filas compactas de una línea, en tres grupos:

- **Visualización y forma** (5): Posición de visualización, Mostrar fila de frases, Densidad de botones, Contenido del botón y Mostrar bordes;
- **Interacción y comportamiento** (2): Al hacer clic en una frase y Plegar al escribir;
- **Más ajustes** (4): Mostrar acceso de gestión, Mostrar botón de plegado, Máximo visible y Desbordamiento. Este grupo empieza plegado y no se abre automáticamente aunque cambien los valores; plegado, su cabecera muestra siempre un resumen de los valores actuales (acceso / plegado / máximo / desborde); al pulsarla se abre y los campos siguen montados.

Cada fila lleva a la izquierda la etiqueta y un botón ⓘ, y a la derecha el control; las explicaciones están plegadas por defecto y el botón ⓘ las despliega en el sitio (solo queda una abierta a la vez, se cierra al cambiar de pestaña y es accesible con teclado). Las opciones de varios estados siguen siendo botones segmentados (`role=group`, cada opción es un `button` con `aria-pressed`); **Mostrar bordes**, **Plegar al escribir**, **Mostrar acceso de gestión** y **Mostrar botón de plegado** son interruptores (`role=switch` + `aria-checked`). La terminología antigua «Ajustes avanzados» y el recuento «N personalizadas» ya no aparecen. Solo cuando hay al menos una opción cambiada aparece, en la parte superior de la lista de ajustes, «N cambiados» junto a **Restablecer todos los ajustes** (confirmación en dos pasos; solo restablece las once opciones, sin tocar frases ni el modo de cada proyecto); si una sola opción difiere de su valor predeterminado efectivo (Host Config si existe; si no, el valor integrado), su fila muestra un punto y un botón «Restablecer» que solo restablece esa opción (en «Mostrar fila de frases» restablece también las tres claves relacionadas). Siguen siendo once ajustes, y las claves de almacenamiento, valores y valores predeterminados no cambian.

La **vista previa de la fila** queda fija en la parte superior de la pestaña «Visualización y comportamiento», sobre un cuadro de entrada simulado, y muestra «posición · forma» (con un proyecto actual también indica el modo «Combinar / Proyecto primero»): refleja los cuatro estados (mostrar la fila completa, grupo de botones, plegar en pastilla, ocultar por completo); las frases se toman según el modo del proyecto actual (por defecto Combinar: proyecto primero, globales después; Proyecto primero: solo las frases del proyecto, con vuelta a las globales si el proyecto está vacío; las frases idénticas entre niveles se fusionan igual) y luego se recortan según «Máximo visible» (las frases marcadas como siempre visibles se conservan siempre). La cabecera de la vista previa incluye el interruptor **Simular escritura**, que simula un borrador en el campo: si está activado, «Plegar al escribir» está activado y la fila no está oculta, la fila de la vista previa se pliega en pastilla igual que la fila real; la tarjeta y el interruptor llevan la ayuda «Vista orientativa; el diseño real se ajusta al ancho del campo». Es de solo lectura y no hace el descarte por ancho (eso lo resuelve la fila real junto al campo de entrada): si falta espacio, el CSS ajusta, desplaza o recorta según «Desbordamiento».

Cuando «Mostrar fila de frases» es «Plegar en una píldora» u «Ocultar por completo», el aviso aparece en la parte superior de la lista de ajustes de la pestaña «Visualización y comportamiento» (antes de la barra y la tarjeta de ajustes) e indica que algunos detalles de los botones no surten efecto y ofrece «Volver a la fila completa» en un clic; la tarjeta fija de vista previa solo sigue mostrando la forma correspondiente.

> **Mejora de diseño en pantallas estrechas**: en pantallas estrechas (≤560px) el administrador solo ajusta el diseño: la etiqueta del campo queda arriba, las opciones segmentadas ocupan toda la fila y se reparten por igual (36px de alto táctil cada una), los interruptores se amplían, las explicaciones ⓘ se siguen desplegando a demanda con su texto completo, los objetivos táctiles crecen (textarea de 44px), los botones de sección comparten fila, los márgenes se reducen y el texto largo se ajusta en cualquier punto; las etiquetas «Nombre visible» / «Texto enviado» y el botón de icono de las tarjetas de frase se conservan; **no se elimina ningún elemento ni cambia la función** (mecanismo distinto del descarte por anchura de la fila, descrito más arriba).

### Global y proyecto

Las frases tienen dos niveles, **Global** y el **proyecto actual**, que se cambian con las pestañas segmentadas de la parte superior del panel de frases:

- **Global**: se ve en todas las sesiones; las dos frases predeterminadas `继续` / `发版` son globales, y **Restaurar frases predeterminadas** solo restaura esas dos integradas aquí.
- **Proyecto**: solo aparece en el proyecto actual; junto a las pestañas se muestra el nombre del proyecto (el título del espacio de trabajo o, si no lo hay, el nombre de la carpeta), y las frases del proyecto se guardan por separado según la ruta del proyecto.
- **Modo del proyecto**: el control «Modo del proyecto actual» del panel de frases permite elegir «Combinar» (predeterminado: frases del proyecto primero, frases globales después) o «Proyecto primero» (solo frases del proyecto; si la lista del proyecto está vacía, se usan las frases globales). El ajuste se guarda por ruta de proyecto y solo se aplica al proyecto actual; sin definir, el valor predeterminado es Combinar. Si la lista del proyecto está vacía y se elige «Proyecto primero», el panel avisa de que se muestran las frases globales como alternativa.
- Gestionar, añadir, eliminar, ocultar, mostrar siempre, icono y arrastrar / ↑ / ↓ para ordenar actúan solo sobre el nivel seleccionado; **Vaciar frases** vacía únicamente el nivel actual, y la pestaña de proyecto no ofrece **Restaurar frases predeterminadas**.
- **Copiar / Mover**: cada tarjeta de frase ofrece botones para copiar y mover. Copiar añade un duplicado con id nuevo en el otro nivel (la frase de origen se conserva); mover quita la frase del nivel actual y la añade al otro. El nivel de destino es el proyecto actual o Global; si no se detecta un proyecto actual, los botones de copiar / mover al proyecto quedan desactivados. Copiar / mover conserva el nombre visible, el texto enviado, el icono, el estado de ocultación y el de siempre visible; si el nivel de destino ya tiene el mismo id, se le asigna uno nuevo.
- **Mostrar siempre**: cada frase se puede marcar como siempre visible. Las frases marcadas así no se recortan con «Máximo visible» ni se descartan al final en pantallas estrechas; es excluyente con «Ocultar». Plegar toda la fila u ocultarla por completo sigue dependiendo de «Mostrar fila de frases».
- La fila muestra el resultado según el modo del proyecto actual: por defecto **Combinar** (frases del proyecto actual primero, globales después; una frase global con el mismo nombre visible, texto enviado e icono que una frase del proyecto se fusiona en ella y solo se muestra una vez, conservando la entrada del proyecto, y las copias ocultas o de texto vacío no participan en la fusión); con «Proyecto primero» solo se muestran las frases del proyecto, y si su lista está vacía se vuelve a las globales. Dentro de cada nivel manda el orden de la lista; después se aplican las reglas existentes de ocultación, máximo visible, ajuste de ancho y plegado automático.
- Si no se detecta un proyecto actual (o la página se abre desde una entrada sin proyecto), la pestaña de proyecto queda desactivada con un aviso y solo está disponible Global.

**Ajustes de comportamiento** (se aplican al seleccionarlos, sin reiniciar). Valores, valor predeterminado y efecto de los once:

| Opción | Valores | Valor predeterminado | Efecto |
| --- | --- | --- | --- |
| Posición de visualización | Debajo del cuadro de entrada / Encima del cuadro de entrada / A la derecha de la fila de herramientas | Debajo del cuadro de entrada | Determina en qué ranura aparece la fila; al cambiarla se mueve de inmediato. Los detalles de cada posición están en «Dónde se coloca», más arriba. |
| Al hacer clic en una frase | Enviar directamente / Rellenar el cuadro de entrada | Enviar directamente | «Enviar directamente» envía la frase con un clic cuando el cuadro está vacío y no hay adjuntos; «Rellenar el cuadro de entrada» solo escribe el texto en el borrador. En ambos modos, si ya hay texto o adjuntos, se inserta en el cursor sin sobrescribir el borrador. |
| Mostrar fila de frases | Mostrar la fila completa / Grupo de botones / Plegar en una píldora / Ocultar por completo | Mostrar la fila completa | Controla la forma habitual de la fila: «Grupo de botones» une las frases en un control segmentado continuo sin separación, cada una sigue siendo clicable, y el botón «收起» junto con el engranaje de gestión están en el mismo segmento; el ajuste de ancho decide si aparecen (primero se omite «收起», luego la entrada de gestión) y la entrada de gestión además obedece al interruptor «Mostrar acceso de gestión»; «Plegar en una píldora» deja una pequeña píldora expandible; «Ocultar por completo» no renderiza nada, ni siquiera la píldora, y solo se puede recuperar desde esta página. «Mostrar la fila completa» y «Grupo de botones» borran el estado plegado, y «Grupo de botones» levanta además la ocultación total. Ver «Plegar y ocultar», más arriba. |
| Mostrar bordes | Con borde / Sin borde | Con borde | Interruptor (activado = con borde, desactivado = sin borde). Controla si los botones de frase, el engranaje de gestión, el botón «收起», la píldora plegada y la vista previa de botones en esta página muestran contorno. «Sin borde» quita el contorno y usa el color de fondo como distinción; en el grupo de botones los segmentos se separan con una línea fina interior de 1px; el anillo de foco del teclado no se ve afectado. La opción es ortogonal a la forma de la fila: la fila completa, el grupo de botones y la píldora admiten con/sin borde de forma independiente, y «Ocultar por completo» no renderiza botones, así que allí no tiene efecto visible. |
| Mostrar acceso de gestión | Icono de engranaje / Ocultar entrada | Icono de engranaje | Interruptor (activado = icono de engranaje, desactivado = ocultar entrada). Aspecto del acceso «Gestionar» al final de la fila. Por defecto no se escribe la clave `manage.v1` (valor predeterminado del Host: `text`); los valores históricos `text` e `icon` dibujan el mismo engranaje y aparecen activados, las nuevas elecciones escriben `icon` al activar y `hidden` al desactivar, y al restablecer se vuelve al valor predeterminado. Desactivado no se renderiza botón de gestión, pero la fila sigue funcionando y esta página sigue siendo accesible. |
| Plegar al escribir | Plegar automáticamente / Mantener visible | Plegar automáticamente | Interruptor (activado = plegar automáticamente, desactivado = mantener visible). Si la fila se reduce a la píldora cuando aparece un borrador o archivos adjuntos. «Plegar automáticamente» la despliega al vaciar el borrador; «Mantener visible» mantiene la fila completa. |
| Densidad de botones | Estándar / Compacta / Cómoda | Estándar | Ajusta a la vez la altura, el relleno y el ancho máximo de todos los botones de frase; la fila de herramientas del cuadro de entrada baja un nivel automáticamente. También participa en la estimación de ancho, mientras que el descarte en pantallas estrechas sigue usando el ancho real. |
| Contenido del botón | Solo texto / Icono primero / Icono + texto | Icono primero | «Icono primero» muestra solo el icono cuando la frase tiene uno y, si no lo tiene, muestra el nombre; «Icono + texto» muestra ambos en paralelo; «Solo texto» muestra siempre el nombre. |
| Máximo visible | Todo / 3 / 5 / 8 / 12 | Todo | Limita cuántas frases aparecen en una fila; las demás siguen en la lista pero no se renderizan. Las frases marcadas como siempre visibles se conservan siempre y ocupan plaza; el resto de frases completa el límite en orden. Se combina con el modo de desbordamiento. |
| Desbordamiento | Descartar / Ajustar / Desplazar | Descartar | Por defecto reduce botones desde el final según el ancho real; «Ajustar» conserva todas y las reparte en varias líneas; «Desplazar» conserva todas en una sola línea que se desplaza lateralmente. En la forma de grupo de botones la fila no se divide, así que «Ajustar» se comporta como «Desplazar» (el valor guardado no cambia). En la fila de herramientas, «Ajustar» permite crecer en alto y el desplazamiento mantiene una sola línea. |
| Mostrar botón de plegado | Mostrar / Ocultar | Mostrar | Interruptor (activado = mostrar, desactivado = ocultar). Controla si el botón de plegar al final de la fila participa en el renderizado y en el ajuste de ancho; al ocultarlo, el plegado automático con contenido en el cuadro sigue funcionando. |

**Panel de frases** (una fila por frase, todo el bloque comparte un solo panel con separadores finos):

- **Arrastrar para reordenar**: sujeta el tirador de la izquierda y arrastra hacia arriba o abajo; al soltar, la tarjeta queda en su nueva posición. También puedes moverla de a un paso con **↑ / ↓** a la derecha de la tarjeta. El orden de la lista es el orden de izquierda a derecha de los botones en la fila.
- **Nombre visible**: el campo de nombre lleva delante la etiqueta fija «Nombre visible»; su valor es el texto del botón y se edita directamente ahí (p. ej. `提交`).
- **Icono (se define por frase, no forma parte de los once ajustes globales)**: a la izquierda del campo de nombre está el botón de icono: muestra «+ Icono» si no hay icono y el icono más «Icono» si ya hay uno; al pulsarlo se abre el selector con 30 iconos seleccionados y agrupados por etapa del flujo (Flujo: Continuar, Detener, Hecho, Traspaso, Revertir; Entrega: Versión, Desplegar, Publicar, Parche; Versiones: Rama, Commit, Push, Pull, Fusionar; Desarrollo: Corregir, Probar, Refactorizar, Compilar, Docs, Terminal, Código, Ajustes, Buscar; Colaboración: Pendientes, Revisar, Comentar; Operación: Servidor, Base de datos, Seguridad, Alerta), cada uno con su nombre localizado; o cualquier emoji (se toma el primer grafema, así que emojis de varios puntos de código como ❤️, 🇨🇳, 👍🏽 y 👨‍👩‍👧‍👦 se conservan enteros); vacío significa sin icono. Los 14 iconos retirados (`bolt`, `rocket`, `sparkle`, `flag`, `braces`, `brackets`, `cloud`, `chip`, `file-code`, `folder`, `key`, `lock`, `link`, `git`) ya no aparecen en el selector, pero las frases que ya tenían uno guardado lo siguen mostrando. Que el icono sustituya al texto lo decide el ajuste global «Contenido del botón»; el texto se conserva siempre en la sugerencia y en el nombre accesible.
- **Texto enviado**: el cuadro grande de abajo lleva a su izquierda la etiqueta fija «Texto enviado» y admite varias líneas.
- **Vista previa del botón**: al pie de cada tarjeta se muestra en tiempo real cómo queda el botón y cuántos caracteres envía, para comprobar si la etiqueta es demasiado ancha.
- **Ojo**: oculta o restaura esa frase. Al ocultarla, el botón desaparece de la fila y la tarjeta permanece en el administrador con una insignia «已隐藏». Ocultar y Mostrar siempre son excluyentes.
- **Mostrar siempre (chincheta)**: marca esta frase como siempre visible y la tarjeta muestra la insignia «Siempre visible»; pulsa otra vez para deshacerlo. Las frases siempre visibles no se ocultan por «Máximo visible» ni por el descarte en pantallas estrechas; es excluyente con Ocultar.
- **Copiar / Mover**: copia o mueve esta frase al otro nivel (Global ↔ proyecto actual). Copiar conserva la frase de origen y añade una copia; mover la quita del nivel actual y la añade al otro. Si el nivel de destino ya tiene ese id, se cambia por uno nuevo automáticamente; sin proyecto actual, los botones de copiar / mover al proyecto quedan desactivados. Al terminar, debajo de la lista aparece un aviso breve del resultado.
- **✕**: el primer clic solo cambia el botón a «Confirmar»; hay que hacer clic de nuevo en menos de cuatro segundos para borrar de verdad y evitar borrados accidentales.
- **Añadir frase**: es el único botón principal de la cabecera del panel; agrega una tarjeta vacía en el nivel actual y coloca el cursor en la etiqueta. Si la lista está vacía, el estado vacío ofrece la misma acción. La franja **Mantenimiento**, al pie de la lista, reúne **Restaurar frases predeterminadas** (solo en la pestaña Global; restaura las dos integradas) y **Vaciar frases** (elimina solo el nivel actual; el botón se atenúa cuando esa lista está vacía); ambas entran en estado de confirmación con un clic y se ejecutan con el segundo. **Restaurar todos los ajustes** está en la parte superior de la lista de ajustes de la pestaña «Visualización y comportamiento» y solo aparece cuando al menos un ajuste difiere del predeterminado (a la izquierda muestra «N cambiados»); devuelve los once ajustes a Host Config / valores integrados sin tocar las frases de ningún nivel ni restablecer el modo de cada proyecto, también en dos pasos; si una sola opción difiere, su fila muestra un punto y «Restablecer».

Los cambios se guardan y aplican al instante, sin reiniciar. Las frases se guardan en el almacenamiento local del navegador (`localStorage`), con el aislamiento de almacenamiento web de DSH: al cambiar de equipo o borrar los datos del sitio se pierden. Cada estado corresponde a una clave:

```text
dsh.quick-phrases.v1             lista de frases (id / label / text / hidden / pinned / icon)
dsh.quick-phrases.projects.v1    frases del proyecto ({ "<ruta del proyecto>": Phrase[] }, solo matrices no vacías)
dsh.quick-phrases.project-modes.v1 modo del proyecto ({ "<ruta del proyecto>": "project" }; solo valores no predeterminados, sin definir = Combinar)
dsh.quick-phrases.placement.v1   posición
dsh.quick-phrases.click.v1       comportamiento al hacer clic
dsh.quick-phrases.collapsed.v1   estado plegado
dsh.quick-phrases.autohide.v1    opción de plegado automático
dsh.quick-phrases.hidden.v1      estado de ocultación total
dsh.quick-phrases.rowstyle.v1    forma de la fila (row / group, por defecto row)
dsh.quick-phrases.manage.v1      estilo de la entrada de gestión (icon / hidden; el valor histórico text se muestra como icon)
dsh.quick-phrases.border.v1      borde (line / none)
dsh.quick-phrases.density.v1     densidad de botones (standard / compact / comfortable)
dsh.quick-phrases.content.v1     contenido del botón (text / icon / both)
dsh.quick-phrases.maxcount.v1    máximo visible (all / 3 / 5 / 8 / 12)
dsh.quick-phrases.overflow.v1    desbordamiento (shed / wrap / scroll)
dsh.quick-phrases.collapseentry.v1 botón de plegado (show / hide)
```

Las cuatro opciones segmentadas «Mostrar fila de frases» no tienen una clave de valor propia: se componen de `hidden.v1`, `collapsed.v1` y `rowstyle.v1`, y las escriben en combinación.

**Host Config como valor inicial**: el Host expone la configuración del gestor de plugins como JSON mediante `GET /plugins/dsh-quick-phrases/config`. El cliente la lee una vez en cada activación y solo se aplica a los ajustes que **nunca se han escrito en local** (surte efecto en memoria, sin escribir en `localStorage`). Así, los cambios posteriores en el gestor de plugins vuelven a aplicarse tras reiniciar; en cuanto eliges un valor en los ajustes, gana el valor local. El punto de cambio, el «Restablecer» de cada fila y «Restaurar todos los ajustes» se basan en el valor predeterminado efectivo: Host Config cuando existe (con sus valores válidos) y, si no, los valores integrados (se recalculan si Host Config llega o cambia más tarde). «Restablecer» borra la clave local de esa opción y vuelve al valor predeterminado efectivo; «Restaurar todos los ajustes» borra las claves locales de las once opciones y devuelve el control a Host Config / valores integrados. El modo del proyecto (`dsh.quick-phrases.project-modes.v1`), igual que la lista de frases, solo se guarda en el `localStorage` local y Host Config no le aporta un valor inicial.

## Abrirlo desde el cuadro de entrada

El acceso **Gestionar** al final de la fila lleva a la misma página de ajustes (si la fila está plegada en una píldora, despliégala primero; en la forma de grupo de botones está en el mismo segmento).

- En los ajustes, el interruptor «Mostrar acceso de gestión» activado muestra el icono de engranaje y desactivado oculta la entrada. Por defecto no se escribe ninguna clave local; los valores históricos `text` e `icon` dibujan el mismo engranaje y aparecen activados, mientras que las nuevas elecciones escriben `icon` al activar y `hidden` al desactivar.
- Una vez desactivado, la fila ya no muestra el botón y **Ajustes → Frases rápidas** es la forma de entrar.
- Si la interfaz actual aún no ha montado la entrada de ajustes, se muestra «请在『设置 — 快捷短语』中管理».

## Estilo

Botones, campos y tarjetas usan los tokens semánticos del anfitrión (`--dsw-alias-*`, `--dsw-radius-*`, `--dsw-focus-*`) y siguen los temas claro y oscuro de DSH.

El color de primer plano del botón principal toma `--dsw-alias-label-primary-foreground`, igual que la variante primary del botón del anfitrión, para garantizar el contraste en ambos temas.

## Límites

- Las frases son texto plano: no se interpretan variables ni se ejecutan comandos.
- Solo aparecen junto al cuadro de entrada de la sesión; no afectan a las tareas en segundo plano ni a las tareas programadas.
- El idioma sigue el idioma de la interfaz de DSH (chino / inglés); las dos frases predeterminadas también se generan localizadas según el idioma.

## Más información

- Detalles de implementación (ranuras, capa de datos, estilos y pruebas): [docs/ARCHITECTURE.md](ARCHITECTURE.md)
- Contribuir: [CONTRIBUTING.md](../CONTRIBUTING.md)
- Informes de seguridad: [SECURITY.md](../SECURITY.md)
