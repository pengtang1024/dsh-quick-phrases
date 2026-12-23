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
- **Plegar automáticamente** (predeterminado): con «Cuando el cuadro de entrada tiene contenido» ajustado a «Plegar automáticamente», la fila se reduce a la píldora en cuanto hay texto o archivos adjuntos, y se despliega de nuevo al vaciar el borrador.
- **Mantener visible**: elige esta opción para que la fila completa permanezca.

Desplegar la píldora y hacer clic en una frase se comporta igual que con la fila abierta: si el cuadro de entrada ya tiene contenido, el texto se inserta en el cursor y no sobrescribe el borrador.

El desplegable **Mostrar fila de frases** de los ajustes unifica la forma habitual en cuatro opciones:

- **Mostrar la fila completa**: la fila permanece visible y el botón «收起» del final sigue plegándola temporalmente;
- **Grupo de botones**: las frases se unen en un control segmentado continuo, sin separación entre ellas; cada una sigue siendo clicable. El botón «收起» y el engranaje de gestión también están en el mismo segmento, y el ajuste de ancho decide si aparecen (primero se omite «收起», luego la entrada de gestión); la entrada de gestión además obedece al valor `hidden` de la opción «Entrada de gestión»;
- **Plegar en una píldora**: solo queda una pequeña píldora junto al cuadro de entrada; haz clic en ella para desplegar;
- **Ocultar por completo**: la fila desaparece por completo de la interfaz, **sin dejar siquiera la píldora**; no se muestra nada.
  - Para recuperarla hay que volver a **Ajustes → Frases rápidas** y cambiar el desplegable a una de las dos primeras opciones (al elegir «Ocultar por completo» se indica «整排已隐藏» junto al desplegable).
  - Al volver a «Mostrar la fila completa» se borra además el estado plegado y la fila completa reaparece directamente.

El botón `收起 ▾` del final equivale a elegir «Plegar en una píldora». El valor del desplegable se compone de cuatro formas: `rowModeOf(hidden, collapsed, style)` lo deriva con `hidden → 'hidden'`, `collapsed → 'pill'`, `style === 'group' → 'group'` y, en el resto, `'full'`. Al cambiarlo se escriben tres claves: «Grupo de botones» guarda `rowstyle='group'` y borra `hidden` / `collapsed`, «Mostrar la fila completa» borra `hidden` y `collapsed` y devuelve `rowstyle='row'`, «Plegar en una píldora» escribe `collapsed='1'`, `hidden='0'`, `rowstyle='row'`, y «Ocultar por completo» escribe solo `hidden='1'` y conserva `rowstyle` y `collapsed`; al volver a mostrar, manda la prioridad de `hidden` en `rowModeOf`. `hidden` y `collapsed` siguen siendo la verdad común para las versiones antiguas, el botón «收起» y el plegado automático.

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
- o puedes elegir «Plegar en una píldora» en el desplegable «Mostrar fila de frases».

Si el acceso de gestión desaparece, **Ajustes → Frases rápidas** sigue abriendo el administrador. Los cuatro estados, el plegado automático y la ocultación de frases no cambian.

Una frase concreta se puede ocultar con el interruptor del **ojo** en su tarjeta del administrador: al ocultarla, su botón deja de aparecer en la fila, pero la tarjeta sigue en el administrador marcada como «已隐藏»; vuelve a hacer clic para mostrarla de nuevo.

## Gestionar frases

Abre **Ajustes → Frases rápidas**. De arriba abajo, la página muestra una tarjeta de vista previa de la fila, los once ajustes de comportamiento y el panel de frases. Los ajustes se organizan en capas: la tarjeta base «Visualización y forma» (Posición, Fila de frases, Densidad de botones, Contenido del botón) y «Interacción y comportamiento» (Al pulsar una frase, Cuando el campo de entrada tiene contenido), más una tarjeta «Ajustes avanzados» que empieza plegada (Borde, Máximo visible, Desbordamiento, Botón de plegado, Botón de gestión). Cuando se personaliza alguno de los avanzados, su título muestra «N personalizadas» y la tarjeta se abre por defecto al cargar la página. Siguen siendo once ajustes, con las mismas claves de almacenamiento y valores predeterminados.

La **vista previa de la fila** dibuja la fila en vivo según los ajustes actuales y la etiqueta «posición · forma»: refleja los cuatro estados (mostrar la fila completa, grupo de botones, plegar en pastilla, ocultar por completo); las frases se combinan con las de proyecto primero y las globales después, y luego se recortan según «Máximo visible». Es de solo lectura y no hace el descarte por ancho (eso lo resuelve la fila real junto al campo de entrada): si falta espacio, el CSS ajusta, desplaza o recorta según «Desbordamiento».

Cuando «Fila de frases» es «Plegar en pastilla» u «Ocultar por completo», un aviso bajo la vista previa indica que algunos detalles de los botones no surten efecto y ofrece «Volver a la fila completa» en un clic.

> **Mejora de diseño en pantallas estrechas**: en pantallas estrechas (≤560px) el administrador solo ajusta el diseño: la etiqueta va junto al desplegable, las explicaciones se conservan completas, los objetivos táctiles crecen (textarea de 44px), los botones de sección comparten fila, los márgenes se reducen y el texto largo se ajusta en cualquier punto; **no se elimina ningún elemento ni cambia la función** (mecanismo distinto del descarte por anchura de la fila, descrito más arriba).

### Global y proyecto

Las frases tienen dos niveles, **Global** y el **proyecto actual**, que se cambian con las pestañas segmentadas de la parte superior del panel de frases:

- **Global**: se ve en todas las sesiones; las dos frases predeterminadas `继续` / `发版` son globales, y **Restaurar frases predeterminadas** solo restaura esas dos integradas aquí.
- **Proyecto**: solo aparece en el proyecto actual; junto a las pestañas se muestra el nombre del proyecto (el título del espacio de trabajo o, si no lo hay, el nombre de la carpeta), y las frases del proyecto se guardan por separado según la ruta del proyecto.
- Gestionar, añadir, eliminar, ocultar, icono y arrastrar / ↑ / ↓ para ordenar actúan solo sobre el nivel seleccionado; **Vaciar frases** vacía únicamente el nivel actual, y la pestaña de proyecto no ofrece **Restaurar frases predeterminadas**.
- La fila muestra el resultado combinado: **primero las frases del proyecto, después las globales**, cada nivel en su propio orden de lista; el resultado pasa después por las reglas existentes de ocultación, máximo visible, ajuste de ancho y plegado automático. Si no hay frases de proyecto, solo quedan las globales.
- Si no se detecta un proyecto actual (o la página se abre desde una entrada sin proyecto), la pestaña de proyecto queda desactivada con un aviso y solo está disponible Global.

**Ajustes de comportamiento** (se aplican al seleccionarlos, sin reiniciar). Valores, valor predeterminado y efecto de los once:

| Opción | Valores | Valor predeterminado | Efecto |
| --- | --- | --- | --- |
| Posición de visualización | Debajo del cuadro de entrada / Encima del cuadro de entrada / A la derecha de la fila de herramientas | Debajo del cuadro de entrada | Determina en qué ranura aparece la fila; al cambiarla se mueve de inmediato. Los detalles de cada posición están en «Dónde se coloca», más arriba. |
| Al hacer clic en una frase | Enviar directamente / Rellenar el cuadro de entrada | Enviar directamente | «Enviar directamente» envía la frase con un clic cuando el cuadro está vacío y no hay adjuntos; «Rellenar el cuadro de entrada» solo escribe el texto en el borrador. En ambos modos, si ya hay texto o adjuntos, se inserta en el cursor sin sobrescribir el borrador. |
| Mostrar fila de frases | Mostrar la fila completa / Grupo de botones / Plegar en una píldora / Ocultar por completo | Mostrar la fila completa | Controla la forma habitual de la fila: «Grupo de botones» une las frases en un control segmentado continuo sin separación, cada una sigue siendo clicable, y el botón «收起» junto con el engranaje de gestión están en el mismo segmento; el ajuste de ancho decide si aparecen (primero se omite «收起», luego la entrada de gestión) y la entrada de gestión además obedece al valor `hidden` de «Entrada de gestión»; «Plegar en una píldora» deja una pequeña píldora desplegable; «Ocultar por completo» no renderiza nada, ni siquiera la píldora, y solo se puede recuperar desde esta página. «Mostrar la fila completa» y «Grupo de botones» borran el estado plegado, y «Grupo de botones» levanta además la ocultación total. Ver «Plegar y ocultar», más arriba. |
| Borde | Con borde / Sin borde | Con borde | Controla si los botones de frase, el engranaje de gestión, el botón «收起», la píldora plegada y la vista previa de botones en esta página muestran contorno. «Sin borde» quita el contorno y usa el color de fondo como distinción; en el grupo de botones los segmentos se separan con una línea fina interior de 1px; el anillo de foco del teclado no se ve afectado. La opción es ortogonal a la forma de la fila: la fila completa, el grupo de botones y la píldora admiten con/sin borde de forma independiente, y «Ocultar por completo» no renderiza botones, así que allí no tiene efecto visible. |
| Entrada de gestión | Botón de texto / Icono de engranaje / Ocultar entrada | Botón de texto | Aspecto del botón «Gestionar» al final de la fila, con tres valores. Los dos primeros hoy se ven igual: ambos dibujan el mismo engranaje, el nombre accesible siempre es «Gestionar», el comportamiento al hacer clic es idéntico y `text` es solo el valor por defecto heredado de versiones anteriores y una clase marcadora; la diferencia real está únicamente entre «mostrar el engranaje» y «Ocultar entrada»: al ocultarla no hay botón de gestión, pero la fila sigue funcionando y se puede entrar en esta página desde aquí. |
| Cuando el cuadro de entrada tiene contenido | Plegar automáticamente / Mantener visible | Plegar automáticamente | Si la fila se reduce a la píldora cuando aparece un borrador o archivos adjuntos. «Plegar automáticamente» la despliega al vaciar el borrador; «Mantener visible» mantiene la fila completa. |
| Densidad de botones | Estándar / Compacta / Cómoda | Estándar | Ajusta a la vez la altura, el relleno y el ancho máximo de todos los botones de frase; la fila de herramientas del cuadro de entrada baja un nivel automáticamente. También participa en la estimación de ancho, mientras que el descarte en pantallas estrechas sigue usando el ancho real. |
| Contenido del botón | Solo texto / Icono primero / Icono + texto | Icono primero | «Icono primero» muestra solo el icono cuando la frase tiene uno y, si no lo tiene, muestra el nombre; «Icono + texto» muestra ambos en paralelo; «Solo texto» muestra siempre el nombre. |
| Máximo visible | Todo / 3 / 5 / 8 / 12 | Todo | Limita cuántas frases aparecen en una fila; las demás siguen en la lista pero no se renderizan. Se combina con el modo de desbordamiento. |
| Desbordamiento | Descartar / Ajustar / Desplazar | Descartar | Por defecto reduce botones desde el final según el ancho real; «Ajustar» conserva todas y las reparte en varias líneas; «Desplazar» conserva todas en una sola línea que se desplaza lateralmente. En la forma de grupo de botones la fila no se divide, así que «Ajustar» se comporta como «Desplazar» (el valor guardado no cambia). En la fila de herramientas, «Ajustar» permite crecer en alto y el desplazamiento mantiene una sola línea. |
| Botón de plegado | Mostrar / Ocultar | Mostrar | Controla si el botón de plegar al final de la fila participa en el renderizado y en el ajuste de ancho; al ocultarlo, el plegado automático con contenido en el cuadro sigue funcionando. |

**Panel de frases** (una fila por frase, todo el bloque comparte un solo panel con separadores finos):

- **Arrastrar para reordenar**: sujeta el tirador de la izquierda y arrastra hacia arriba o abajo; al soltar, la tarjeta queda en su nueva posición. También puedes moverla de a un paso con **↑ / ↓** a la derecha de la tarjeta. El orden de la lista es el orden de izquierda a derecha de los botones en la fila.
- **Etiqueta**: la primera línea de la tarjeta es el texto del botón; haz clic para editarla directamente (p. ej. `提交`).
- **Icono (se define por frase, no forma parte de los once ajustes globales)**: junto a la etiqueta puedes elegir un icono — uno de los 28 integrados (los 12 originales más 16 de código/desarrollo: `braces`, `brackets`, `commit`, `branch`, `database`, `server`, `cloud`, `chip`, `package`, `file-code`, `folder`, `key`, `lock`, `shield`, `flask`, `link`) o cualquier emoji (se toma el primer grafema, así que emojis de varios puntos de código como ❤️, 🇨🇳, 👍🏽 y 👨‍👩‍👧‍👦 se conservan enteros); vacío significa sin icono. Que el icono sustituya al texto lo decide el ajuste global «Contenido del botón»; el texto se conserva siempre en la sugerencia y en el nombre accesible.
- **Texto a enviar**: el cuadro grande de abajo, compatible con varias líneas.
- **Vista previa del botón**: al pie de cada tarjeta se muestra en tiempo real cómo queda el botón y cuántos caracteres envía, para comprobar si la etiqueta es demasiado ancha.
- **Ojo**: oculta o restaura esa frase. Al ocultarla, el botón desaparece de la fila y la tarjeta permanece en el administrador con una insignia «已隐藏».
- **✕**: el primer clic solo cambia el botón a «Confirmar»; hay que hacer clic de nuevo en menos de cuatro segundos para borrar de verdad y evitar borrados accidentales.
- **Añadir frase**: es el único botón principal de la cabecera del panel; agrega una tarjeta vacía en el nivel actual y coloca el cursor en la etiqueta. Si la lista está vacía, el estado vacío ofrece la misma acción. La franja **Mantenimiento**, al pie de la lista, reúne **Restaurar frases predeterminadas** (solo en la pestaña Global; restaura las dos integradas) y **Vaciar frases** (elimina solo el nivel actual; el botón se atenúa cuando esa lista está vacía); ambas entran en estado de confirmación con un clic y se ejecutan con el segundo. **Restaurar todos los ajustes** sigue al pie de la zona de ajustes y devuelve los once ajustes a Host Config / valores integrados sin tocar las frases de ningún nivel, también en dos pasos.

Los cambios se guardan y aplican al instante, sin reiniciar. Las frases se guardan en el almacenamiento local del navegador (`localStorage`), con el aislamiento de almacenamiento web de DSH: al cambiar de equipo o borrar los datos del sitio se pierden. Cada estado corresponde a una clave:

```text
dsh.quick-phrases.v1             lista de frases (id / label / text / hidden / icon)
dsh.quick-phrases.projects.v1    frases del proyecto ({ "<ruta del proyecto>": Phrase[] }, solo matrices no vacías)
dsh.quick-phrases.placement.v1   posición
dsh.quick-phrases.click.v1       comportamiento al hacer clic
dsh.quick-phrases.collapsed.v1   estado plegado
dsh.quick-phrases.autohide.v1    opción de plegado automático
dsh.quick-phrases.hidden.v1      estado de ocultación total
dsh.quick-phrases.rowstyle.v1    forma de la fila (row / group, por defecto row)
dsh.quick-phrases.manage.v1      estilo de la entrada de gestión (text / icon / hidden)
dsh.quick-phrases.border.v1      borde (line / none)
dsh.quick-phrases.density.v1     densidad de botones (standard / compact / comfortable)
dsh.quick-phrases.content.v1     contenido del botón (text / icon / both)
dsh.quick-phrases.maxcount.v1    máximo visible (all / 3 / 5 / 8 / 12)
dsh.quick-phrases.overflow.v1    desbordamiento (shed / wrap / scroll)
dsh.quick-phrases.collapseentry.v1 botón de plegado (show / hide)
```

El desplegable «Mostrar fila de frases» no tiene una clave de valor propia: se compone de `hidden.v1`, `collapsed.v1` y `rowstyle.v1`, y las escribe en combinación.

**Host Config como valor inicial**: el Host expone la configuración del gestor de plugins como JSON mediante `GET /plugins/dsh-quick-phrases/config`. El cliente la lee una vez en cada activación y solo se aplica a los ajustes que **nunca se han escrito en local** (surte efecto en memoria, sin escribir en `localStorage`). Así, los cambios posteriores en el gestor de plugins vuelven a aplicarse tras reiniciar; en cuanto eliges un valor en los ajustes, gana el valor local. La prioridad es ajustes locales > Host Config > valores integrados. «Restaurar todos los ajustes» borra estas claves locales y devuelve el control a Host Config / valores integrados.

## Abrirlo desde el cuadro de entrada

El botón **Gestionar** al final de la fila lleva a la misma página de ajustes (si la fila está plegada en una píldora, despliégrala primero).

- En los ajustes se puede ocultar la entrada de gestión; «Botón de texto» e «Icono de engranaje» hoy se ven igual, ambos dibujan un engranaje.
- Una vez oculta, la fila ya no muestra el botón y **Ajustes → Frases rápidas** es la forma de entrar.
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
