# Sistema de UI · Alquia

Decisiones de diseño de producto, con el porqué de cada una. Sirve para iterar el
prototipo sin re-discutir lo ya resuelto ni romper reglas que se tomaron por un
motivo concreto.

**Esto no reemplaza al manual de marca** (`docs/brand/manual/Manual_de_Marca_Alquia_v1.1.pdf`),
que manda sobre color, tipografía y logo. Acá está lo que el manual no cubre:
cómo se comportan los componentes de la app.

---

## Prototipo de referencia

| Archivo | Qué es |
|---|---|
| `src/app/prototipo` + `src/components/dashboard/` | **El prototipo vigente.** Corre en `localhost:3000/prototipo`. Es código real de la app: `OwnerWorkspace.tsx` (pantallas), `OwnerWorkspace.css` (estilos), `CreationWizard.tsx` (asistentes). Todo cambio de UI va acá. |
| `docs/prototypes/alquia-mvp.html` | **Congelado el 19/08/2026.** Fue el prototipo original en HTML autónomo; el port a React lo dejó atrás. Sirve como referencia de la dirección de diseño, **no** como fuente de verdad: no tiene el buscador de direcciones, la validación de CUIT, el panel de filtros ni el asistente de inquilino. |
| `docs/prototypes/maquetas-app.html` | Maquetas viejas. Fuente de **Claude Design Canvas** (usa `<x-dc>`, `<sc-if>`): no se ve bien en un navegador común, es normal. |

**`/prototipo` sigue siendo una demo navegable sin sesión**, y es la hoja de ruta
a la que hay que llegar: se mira ahí el diseño completo, incluidas las pantallas
que todavía no existen. Por eso, cuando una vista se conecta al backend **no
puede dejar de andar en el prototipo**. `OwnerWorkspace` recibe una prop `demo`
que `PrototypeShell` pasa siempre: en modo demo no se llama al backend —esa ruta
no tiene sesión y daría 401— y la vista usa los arrays de ejemplo del propio
archivo. Al conectar la próxima vista, sumarle su rama `demo`.

Los datos de ejemplo del prototipo también muestran los estados nuevos, no sólo
el camino feliz: por eso hay un inquilino sin contrato en la lista.

El modelo de datos del prototipo sale de `propertly-backend` rama **`origin/mvp`**,
no de `main` ni de `src/lib/types.ts`. Ver «Modelo de datos: qué manda y qué
se pide» al final.

---

## Las decisiones, y por qué

### 1 · Un paso por pantalla, no un formulario largo

Los datos se cargan con un **asistente a pantalla completa**, una pregunta por vez,
sin menú lateral que distraiga. El contrato son 7 pasos; la propiedad, 3.

*Por qué:* el público son propietarios de 25 años para arriba, muchos sin
costumbre de formularios densos. Doce campos juntos abruman; una pregunta grande
no. Se evaluaron también «frase editable» y «campos con vista previa al costado»,
y se eligió este.

### 2 · Barra de progreso, no puntitos

*Por qué:* el rótulo «Paso 3 de 7» ya dice **cuántos** son. Los puntitos repetían
esa misma información; la barra agrega otra distinta — **cuánto falta**. Además
los puntitos no escalan más allá de 5 o 6, y sugieren que se puede saltar a un
paso, cosa que no se puede.

### 3 · Cero `<select>` nativos

Reemplazados por **tarjetas de opción** (`.owner-wizard-option`), **chips**
(`.owner-chip`, `.owner-wizard-chips`) y **contadores** `+/−`
(`.owner-wizard-counter`).

*Por qué:* el desplegable nativo es el control que más envejece una interfaz, y en
móvil es el peor de todos. Una tarjeta se ve, se toca y muestra el detalle
(dirección, CUIT, superficie) sin abrir nada.

### 4 · Filas para objetos, tablas solo para lo tabular

- **`.owner-list` + `.owner-row`** → propiedades, contratos, inquilinos.
- **`.owner-table`** (dentro de `.owner-table-wrap`) → cuotas y cobranzas.

*Por qué:* una propiedad no son seis columnas comparables, es un objeto; forzarla
a tabla es lo que daba el aire de panel administrativo. Una cuota **sí** es
tabular: hay que comparar montos y fechas alineados fila contra fila.

*Salvo cuando no hay ancho:* el argumento de arriba depende de que haya espacio
para comparar. Cuando la tabla se queda sin él cambia de forma (pierde la
columna «Vence» y, más angosta, pasa a lista compacta) — ver «El caso de la
tabla» en Comportamiento responsive.

### 5 · Las acciones de fila están siempre visibles

Deliberadamente **en contra** del patrón de moda de revelarlas al pasar el mouse.

*Por qué:* para alguien de 60 años una acción que aparece con el hover
directamente no existe; y en pantalla táctil no hay hover. Quedan visibles pero
calladas (`.owner-button--secondary`), y ganan énfasis al pasar por encima.

*Una acción a la vista, el resto en «⋯».* Cuando una fila acumulaba tres
botones del mismo peso («Recargo», «Ajustar importe», «Confirmar importe») ya no
se sabía cuál era el paso siguiente. En Cobranzas cada cuota muestra **una sola**
acción —la que le toca según su estado— y las demás van en un menú «⋯»
(`MenuDeAcciones`). El botón «⋯» está siempre visible (no se revela al pasar el
mouse), es de 40 px (44 en tablet y celular), lleva `aria-label="Más acciones de
<dirección>"` y, si no hay nada que ofrecer, no se dibuja pero **deja su lugar**
para que las columnas no salten de una fila a otra. El menú es `role="menu"`;
se cierra con Escape (devolviendo el foco al botón), con Tab o con un toque
afuera; las flechas, Inicio y Fin mueven el foco. Se monta en `document.body`
con `position: fixed`: el wrap de la tabla recorta lo que se pasa de su borde.

| Estado de la cuota | Acción a la vista | En el menú «⋯» |
|---|---|---|
| Sin confirmar | **Confirmar importe** (primario) | Ajustar importe · Cambiar recargo (si hay uno) |
| Pago esperando revisión | Revisar pago | Cambiar recargo (si hay uno) |
| Vencida o a vencer | Registrar pago | Cambiar recargo (si hay uno) |
| Pagada | Comprobante | Liquidación |
| Pagada al dar de alta | La etiqueta «Registrado al dar de alta · sin comprobante» | — |

### 6 · Un solo mecanismo de contorno

Todo contorno se dibuja con **`box-shadow: inset`** y uno de tres tokens. Nunca
con `border`.

*Por qué:* la primera versión mezclaba cinco formas distintas (`border`,
`border-bottom`, `box-shadow`, y en dos casos nada) y nueve radios sueltos. Era
exactamente la causa de que los componentes «no parecieran de la misma familia».
Bonus técnico: `box-shadow` no ocupa espacio en el layout, así que un elemento no
se mueve un píxel al seleccionarse.

### 7 · El peso del botón lo fija el lugar, no la urgencia

Esta regla vive también como guardarraíl en CSS (`.owner-table .owner-button--quiet`,
`.owner-notices .owner-button--quiet`), que le devuelve el cuerpo a cualquier
`quiet` que se cuele donde no va.

| Lugar | Tono |
|---|---|
| Encabezado de página | 1 primario (crear). Un segundo va `secondary`. |
| Fila de tabla y aviso | `secondary`. Única excepción: «Confirmar importe» en Cobranzas, `primary`, porque es lo que frena el cobro (el inquilino no puede pagar hasta que se confirma) y es la única acción de la fila que lo es |
| Destructivo | `danger` **con cuerpo** (fondo blanco + anillo rojo), nunca texto suelto al lado de un botón con cuerpo |
| `quiet` | sólo en pie de formulario junto a un primario (Cancelar, Atrás). **Nunca solo en una fila.** |

*Por qué:* la tentación es subirle el tono al botón de una cuota vencida. Pero la
urgencia ya la dicen la píldora de estado y la franja del aviso; repetirla en el
botón deja la pantalla sin jerarquía — si todo grita, nada resalta. «Confirmar
importe» es la excepción porque en la pantalla **hay un solo** botón primario por
cuota, y el resto se sacó de la fila (ver 5): con una sola voz, no compite.

### 8 · Un solo estado «elegido»

Siempre: **anillo índigo + fondo índigo suave**. Vale para tarjetas, chips y
campos con foco.

*Por qué:* antes los chips usaban índigo sólido con texto blanco y las tarjetas
anillo con fondo suave. Eran dos idiomas distintos para decir lo mismo.

### 9 · Un listado vacío ofrece el paso que sigue

Todo listado sin nada cargado usa `EmptyState`: ilustración, qué falta, para qué
sirve y **un** botón a la acción que lo llena. No confundir con `EmptyResults`,
que es el vacío de un filtro o una búsqueda sobre datos que sí existen.

- **Un solo primario.** Mientras la lista está vacía, el botón de crear del
  encabezado se esconde y baja al centro. Dos primarios iguales en la misma
  pantalla no dicen cuál tocar. Dentro de Inicio el botón va `secondary`,
  porque el primario de la página ya está en el encabezado (regla 7).
- **El botón es el paso que de verdad sigue.** En Inicio, sin ningún contrato,
  el vacío de «Contratos activos» ofrece «Cargar mi primer contrato» —y ése sí
  va `primary`, porque es el único camino que la pantalla explica—. Ya no manda
  a «Agregar propiedad» primero: el asistente deja cargar la propiedad y el
  inquilino dentro del mismo recorrido (ver «Un contrato, un solo guardado»).
  Con contratos que ya terminaron no es el primero: sigue siendo «Nuevo
  contrato», en `secondary`.
- **No afirmar lo que no se sabe.** Sin contratos, «Requieren su acción» no dice
  «sus cuotas están al día»: explica qué va a aparecer ahí.
- **`compact`** para un bloque dentro de otra pantalla (avisos de Inicio): una
  franja con la ilustración chica, sin botón si la acción ya está al lado.
- **Las ilustraciones hablan el idioma del logo**: trazo índigo redondeado sobre
  un círculo `--indigo-suave`, y el rosa en **un solo detalle** por dibujo (el
  techito, un día marcado), por el tope de 10 % del manual. Son decorativas
  (`aria-hidden`): el mensaje lo dice el texto. Viven en `EmptyArt`; una
  pantalla nueva suma ahí su dibujo en vez de traer uno de afuera.

### 10 · Feedback de sistema: espera, éxito y error

Cada situación tiene **un** canal. Mezclarlos es lo que dejaba a la app sin
lenguaje común (un «Cargando…» gris acá, un éxito pintado de rojo allá).

| Situación | Canal |
|---|---|
| Una pantalla o bloque espera datos | `Cargando` (`src/components/ui/Spinner.tsx`): anillo grande sobre una tarjeta blanca, **sin texto a la vista**; el rótulo va oculto para lector de pantalla. Aparece a los 300 ms (CSS), así una carga rápida no parpadea |
| Una acción espera al servidor | Botón ocupado: `Spinner` + gerundio («Guardando…»), deshabilitado, `aria-busy`. Si `onClick` devuelve una promesa, el `Button` se ocupa solo |
| Una acción modificó datos | Toast de éxito (`src/components/ui/Toast.tsx`, `useToast().exito`) |
| Falla una acción **sin** diálogo abierto (descargar, copiar enlace, ver comprobante, documento) | Toast de error |
| Falla una acción **dentro** de un diálogo o asistente | Error inline (`.owner-wizard-alert`), el contenedor sigue abierto con lo escrito. **Nunca** toast |
| Falla la carga de una pantalla | Aviso inline en el lugar del contenido. Nunca toast |

Reglas:

- **Un botón ocupado lleva texto visible** («Guardando…»): el anillo solo no dice
  qué se hace. La carga de pantalla va sin texto —se decidió así: la leyenda
  molestaba— pero con rótulo oculto. El anillo toma el color del
  texto (`currentColor`), así sirve blanco sobre el primario y rojo en `danger`.
  Con movimiento reducido gira más lento, no se detiene.
- **Un toast de éxito dura 6 s y se pausa con hover o foco; uno de error no se
  cierra solo.** Más de 4 s porque el público incluye gente de 60+ (WCAG 2.2.1).
- **El color vive en el ícono**, no en el texto (regla de contraste), y el tipo
  se dice también en palabra para lector de pantalla («Listo:» / «Error:»).
- Las dos regiones `aria-live` están siempre montadas y llevan sólo `aria-live`,
  sin `role="status"/"alert"`: un rol permanente chocaría con los avisos inline.
- Mensajes de usted, sin exclamaciones, que nombran lo hecho. Lo que el backend
  no hace, el toast no lo afirma.
- Las pantallas que ya muestran su propio éxito (registro, olvidé y restablecer
  contraseña) no llevan toast. En `/prototipo` los éxitos sí lo muestran.
- Se hizo a mano y no con una librería: habría que pisarle casi todo el estilo y
  su comportamiento por defecto (error que se va solo) va contra esta regla.

### 11 · Plan y suscripción (ALQ-237)

Spec: `openspec/changes/subscription-plans` (repo de orquestación). Todo lo que el front sabe de
la forma de la API de planes está en `src/lib/suscripcion.ts` (tipos, cliente y cálculos como
días restantes o total del checkout): un ajuste del contrato con el backend es un cambio de ese archivo.

- **«Plan» es una sección de Configuración**, no una pantalla: una tarjeta que ocupa las dos columnas
  (`.owner-card--plan`, ancla `#plan`) y va primera, porque es la que más cambia. Muestra el nombre
  («Plan Basic»), una píldora de estado con ícono y palabra (Activo / En prueba / Pago pendiente /
  Termina el …), el uso como barra + «X de N contratos activos», facturación y próximo cobro, y los
  cobros anteriores.
- **El uso va en barra y en palabras.** La barra (`role="progressbar"`) es el resumen a simple vista;
  el número es lo que lee un lector de pantalla y quien no distingue el color. Con más contratos que
  el límite (después de volver a Gratis) la barra queda llena y un texto aclara que siguen funcionando
  pero no se puede cargar otro: nada se bloquea ni se borra.
- **La facturación simulada se dice siempre** (`simulatedBilling`): un recuadro con el tono de
  advertencia en el fondo y el ícono y la palabra en `--adv-texto`. Nadie debe confundir un cobro de
  prueba con uno real.
- **Cancelar se confirma en la misma tarjeta**, no en un diálogo: el panel de confirmación toma el
  foco, dice hasta cuándo sigue activo el plan («Su plan sigue activo hasta el …») o, en una prueba,
  que termina ahora, y su error va inline. Cancelar es `danger` con cuerpo; la salida («No, mantener»)
  es `quiet`, que sí puede ir sola al lado de un botón con cuerpo (regla 7). Con la cancelación
  pendiente el botón pasa a ser «Reanudar» (primario).
- **Prueba y cambio de plan:** «Probar 30 días gratis» sólo si `trialAvailable`; «Cambiar de plan» es
  un enlace al checkout (`/dashboard/plan/pagar`), secundario si hay prueba para ofrecer.
- **Acciones de la tarjeta fallan en toast** (no hay diálogo abierto, regla 10); la de cancelar, que
  vive en su panel, falla inline.
- **El cartel del panel** (`BannerDePlan`, en `dashboard/layout.tsx`, por lo tanto en todas las
  pantallas) aparece con la prueba en 7 días o menos, o con el pago en mora, y lleva a `#plan`. Es un
  `.owner-notice--warn` con ícono: la franja y el ícono llevan el tono, el texto va en tinta. Si la
  suscripción no se puede leer, no se muestra nada: un cartel no vale un error en cada pantalla.
  Se alinea con el contenido respetando el menú lateral (238 / 80 px) y se pega al borde en 900.
- **Una sola lectura compartida:** quien cambia la suscripción avisa con `avisarCambioDeSuscripcion`
  y `useSuscripcion` actualiza a todos (sección Plan y cartel) sin volver a pedirla.
- **Cobros:** una lista de filas sin la grilla de `.owner-row` (que tiene columnas fijas), con el
  monto, las fechas del período y la píldora Aprobado/Rechazado (ícono + palabra); lo simulado lleva
  la etiqueta «Simulado».

**Revisado en ALQ-245 (Basic / Pro / Ultra):**

- **Nombres:** Basic, Pro, Ultra (códigos `BASIC`, `PRO`, `ULTRA`). Ya no hay Gratis, Propietario ni Inmobiliaria.
- **Una sola acción para cambiar de plan:** «Ver planes», enlace al selector (`/dashboard/plan/pagar`). En Basic es
  la única acción: «Probar 30 días gratis» salió de la sección y vive en las tarjetas del selector. En una prueba
  sin forma de pago, el primario es «Cargar forma de pago» (abre directo el checkout de ese plan).
- **Cambio programado:** con `scheduledPlan` la sección dice «Pasa a Pro el dd/mm», el próximo cobro muestra el
  monto del plan nuevo y aparece «Mantener Ultra» (secundario), que llama a `resume` y deshace el cambio.
- **Ultra no tiene tope, así que no hay barra de uso:** dice «X contratos activos (sin tope)» y cuántos se
  cobran de más sobre los incluidos. La barra sólo existe contra un límite (Basic y Pro).

### 12 · Límite de contratos y «Cambiar de plan» (ALQ-238, ALQ-245)

- **Dónde se mira el plan.** «Nuevo contrato» (todos sus botones, que pasan por `nuevoContrato` de
  `OwnerWorkspace`) lee la suscripción **antes** de ofrecer borradores o abrir el asistente. Con
  `activeContracts >= limit` (Ultra, con `limit` nulo, nunca) abre el cartel en lugar del asistente. La carga
  desde el PDF no tiene entrada propia: es una de las dos formas de cargar que ofrece el asistente, así que
  queda cubierta por la misma lectura. Retomar un borrador no la hace: si ahí se llega al límite, lo frena el backend.
- **Falla abierta.** Si la suscripción no se puede leer, se abre el asistente igual: el backend hace
  cumplir el límite al crear y una lectura caída no puede trabar el alta.
- **El cartel** (`LimiteDeContratos`) es un diálogo modal de la app: título «Llegó al límite de su plan», cuántos
  contratos incluye el plan, la barra de uso y las acciones apiladas a lo ancho. Con prueba disponible,
  «Probar Pro 30 días gratis» (empieza la prueba de **Pro**; en un plan gratis «Probar 30 días gratis» solo era ambiguo) es el primario y «Ver planes» (enlace al selector) el
  secundario; sin prueba, «Ver planes» es el primario. Toma el foco en la acción principal, lo mantiene adentro
  con Tab, se cierra con Escape y devuelve el foco a lo que lo abrió.
- **Rechazo al final del asistente.** `plan-active-contract-limit-reached` en el alta —manual o desde el
  PDF— llama a `onLimiteDeContratos` y el panel abre el mismo cartel **encima**, sin tocar el asistente ni su
  borrador. Manda lo que dijo el backend (`limit`, `current`, `plan`). Sin quien atienda el callback, el error sale inline.
- **«Cambiar de plan» es el selector compartido en dos pasos.** Paso 1: `PlanPicker` en modo app, con el plan
  actual marcado «Su plan actual» (deshabilitado), el recomendador arrancando en los contratos activos del
  propietario y el botón de cada tarjeta según dónde está:

  | Está en | Pro | Ultra | Basic |
  |---|---|---|---|
  | Basic con prueba | «Empezar 30 días gratis» (hoy no se cobra) | ídem | Su plan actual |
  | Basic sin prueba | «Elegir Pro» (se cobra hoy) | «Elegir Ultra» | Su plan actual |
  | Pro pago | Su plan actual + próximo cobro | «Pasar a Ultra» (se cobra desde hoy) | «Cambiar a Basic» (al terminar el período, llama a cancelar) |
  | En prueba | Su plan actual (o «Cargar forma de pago») | «Pasar a Ultra» (hoy no se cobra) | «Cambiar a Basic» (la prueba termina hoy) |
  | Ultra pago | «Cambiar a Pro» (desde el próximo cobro, dd/mm) | Su plan actual | «Cambiar a Basic» |

  **Bajar de plan se permite y empieza en el próximo cobro.** «Cambiar a Pro» desde Ultra no tiene paso de pago: abre
  en la misma página una confirmación («Sigue con el plan Ultra hasta el dd/mm. Desde ahí pasa a Pro por $X. Hoy no
  se cobra nada.», con «No, mantener Ultra»), sin campos de tarjeta, y llama al checkout sin token si ya hay forma
  de pago. Éxito: toast «Su plan pasa a Pro el dd/mm.» y vuelta a Configuración. Con un cambio ya programado, la
  tarjeta de destino dice «Programado para el dd/mm» (apagada) y la actual sigue diciendo «Su plan actual».
- **Paso 2: checkout simulado** del plan y período elegidos («Confirmar su plan»), sin contador de extras en
  ningún lado. Resumen con el plan base y, en Ultra, los contratos de más al momento ($5.000 cada uno); el
  total sale de `GET /plans`. «Pago de prueba: no se cobra nada.» siempre arriba mientras la facturación sea
  simulada. Los campos de la tarjeta son ilustrativos, no se leen y nunca se envían: del medio de pago sólo viaja
  un token, `mock_ok` o, con «Simular pago rechazado», `mock_decline`.
- **Durante o antes de la prueba no se cobra hoy:** en lugar de «Total hoy» dice «Hoy no se cobra nada» y
  «Primer cobro: $ X el <fecha>» (fin de la prueba, o hoy + 30 días). Botones «Confirmar» / «Empezar la
  prueba»; el toast dice que la prueba está activa y cuándo es el primer cobro. Sólo con la prueba ya usada el
  checkout cobra hoy («Total hoy», «Confirmar y activar»).
- **Aprobado** vuelve a Configuración (`#plan`) con un toast y avisa al resto del panel; **rechazado** muestra
  el error inline y deja plan, período e interruptor como estaban. «Volver a los planes» regresa al paso 1.
- **Pendiente:** el menú lateral no marca «Configuración» en esta ruta (vive fuera de `/dashboard/configuracion`).

### 13 · Precios en la landing y selector de planes (ALQ-100, ALQ-245)

- **Tres planes, Basic / Pro / Ultra, y un solo componente.** `PlanPicker` (`src/components/planes/`) es el
  selector que usan la landing y «Cambiar de plan» en la app: una tarjeta por plan, el interruptor
  mensual/anual, el recomendador por alquileres activos y «Todos los planes incluyen». Cambia sólo lo que
  le pasa quien lo usa (`actual`, `accionDe`, `activosIniciales`, `aviso`); sus estilos (`plan-picker.css`)
  no dependen de `.lp-*` ni de `.owner-*`, así que se ve igual en los dos lados.
- **Tarjetas, no tabla:** el visitante compara tres decisiones. Pro va destacado con anillo índigo de 2 px (el
  «estado elegido», regla 8); la tarjeta que recomienda el recomendador lleva anillo lila y el chip «Le
  conviene» (que gana sobre «El más elegido»). No hay tabla de funciones: todos los planes tienen todas las
  funciones y lo único que cambia (recibos con marca en Basic, sin tope en Ultra) está en la tarjeta.
- **Sin contratos extra para elegir.** Basic y Pro tienen tope fijo; Ultra incluye 20 y cada alquiler activo
  de más suma $5.000 al mes (o $50.000 al año), medido en cada cobro. No hay contador de extras en ningún lado.
- **Los precios salen de `GET /plans`**, leído en el servidor y revalidado cada hora (`planesPublicos`).
  Sin `NEXT_PUBLIC_API_URL`, o si el backend falla, tarda más de 3 s o contesta mal, se usan los de
  ALQ-245 (`PLANES_DE_RESPALDO` en `suscripcion.ts`, el único lugar). Plan por plan: uno mal formado no
  tira los otros. La landing siempre sale con un precio.
- **Sólo lo que la app hace hoy:** nada de WhatsApp ni de soporte con prioridad. Recibos «sin marca» en Pro y
  Ultra sí (el backend marca sólo los de Basic).
- **Recomendador:** 1 a 40 alquileres. Hasta 2 Basic, hasta 10 Pro, más Ultra con sus extras; sigue el período
  elegido. Es un `<input type="range">` nativo (no un `<select>`; la regla 3 no lo alcanza) de 48 px de alto.
- **En la landing** los botones son enlaces a `/registro`: «Crear cuenta gratis» en Basic y «Probar 30 días
  gratis» en Pro y Ultra, con la nota de que el primer cobro es cuando termina la prueba.
- **`/precios`** es la misma sección con el nav y el pie de la landing; en esa página las otras anclas
  apuntan a `/#…`. «Precios» está en el header, el menú del celular y el pie, y en el sitemap.
- **Preguntas:** «¿Cuánto cuesta?» toma el precio de los mismos planes y enlaza a la sección; se suman el
  tercer contrato, qué cuenta como contrato activo y cancelar.

### 14 · Mercado Pago: pagar afuera y volver (ALQ-235)

- **El paso 2 depende de `simulatedBilling`.** Con la pasarela de mentira sigue todo como en la decisión 12
  (aviso de pago de prueba, tarjeta ilustrativa, «Simular pago rechazado»). Con Mercado Pago real no hay campos
  de tarjeta ni interruptor: la tarjeta de forma de pago pasa a decir que el pago se termina en Mercado Pago, el
  resumen es el mismo (plan, período, monto, o «Hoy no se cobra nada» y el primer cobro) y el botón es
  «Continuar a Mercado Pago». No se manda token. Si la respuesta trae `redirectUrl`, se sale a esa página
  (`irAUrl`, aislado en `lib/navegacion.ts` para poder reemplazarlo en los tests); el botón queda ocupado hasta
  que cambia la página. Sin `redirectUrl` sigue el flujo de siempre.
- **`/dashboard/plan/retorno`** es a donde vuelve el propietario. **Nunca lee la URL**: cualquiera puede escribir
  `?status=approved`. Lee `GET /users/me/subscription`: activa en un plan pago (o en prueba) → «Listo, su plan
  Pro está activo» y enlace a Configuración › Plan; `PENDING_PAYMENT` → vuelve a leer cada 2 s hasta 6 veces
  y después «Mercado Pago todavía no confirmó el pago. Le avisamos por correo cuando se acredite.»; cualquier
  otra cosa → «No se autorizó el pago» con «Volver a los planes». Si la lectura falla, «Reintentar».
- **`PENDING_PAYMENT` en el panel:** la sección Plan lo dice con una píldora «Esperando el pago» y el texto
  «Esperando la confirmación de Mercado Pago»; no hay «Cancelar plan» (no hay nada que cancelar todavía) y el
  único enlace es «Volver a intentar», al selector. El plan y el límite que se muestran son los de hoy. El cartel
  del panel dice lo mismo. El aviso de facturación de prueba sale sólo con `simulatedBilling`.
- **`checkout-required`** al reanudar una suscripción real cancelada: un aviso («hace falta volver a elegirlo y
  pagarlo») y se lleva al selector de planes, en vez de un error sin salida.

---

## Comportamiento responsive

La app se diseña de escritorio hacia abajo, pero **el celular no es el escritorio
angosto**: hay puntos donde un componente cambia de forma, no de tamaño. Todo eso
vive en `OwnerWorkspace.css`; no hay CSS responsive en los `.tsx`.

### Los cortes, y qué cambia en cada uno

| Corte | Qué pasa |
|---|---|
| **1200 px** | `--col-monto` y `--col-estado` se achican (140/156 → 124/140). Solo números. |
| **1080 px** | El contenido pierde padding; `.owner-detail-grid` pasa a una columna. |
| **900 px** | **El corte grande.** `.owner-nav` desaparece y aparecen `.owner-mobile-header` + `.owner-drawer`. `.owner-row` se apila (ícono a la izquierda ocupando dos filas, y monto y estado bajan debajo del texto). Los filtros viven detrás del botón «Filtros» (panel; en celular, hoja desde abajo): ya no hay chips de estado sueltos. Cobranzas es la excepción: sus cuatro estados son botones a la vista, en una fila propia con scroll horizontal si no entran. El asistente pierde la barra de progreso. |
| **720 px** | `.owner-contract-summary` a una columna. |
| **620 px** | **El corte de celular.** Se achican los padding de tarjeta; los avisos, el `.owner-document` y los botones de encabezado se apilan; el diálogo pone sus acciones en columna; la lista de cobranzas pasa a su forma de celular (ver «El caso de la tabla»: esa tabla no se rige por este corte sino por el ancho de su contenedor). |

**No agregues cortes nuevos.** Cinco ya es mucho para una app de cinco pantallas;
un sexto valor garantiza que algo quede a mitad de camino entre dos. Si un
componente necesita otra cosa, entra en 900 (estructura) o en 620 (celular).

*Por qué 900 y no 768:* el menú lateral y las listas cambian en el **mismo**
punto. Separarlos dejaba un estado intermedio —menú ya oculto, filas todavía en
columnas— donde los textos se comprimían y las píldoras se dentaban.

### Las tres reglas de apilado

Cuando algo se apila en celular, se apila así. Son las tres que ya siguen
`.owner-row`, `.owner-notice`, `.owner-empty-callout`, `.owner-document` y la
tabla de cobranzas; un componente nuevo que no las siga se va a ver como de otra
app en el mismo teléfono.

1. **La acción va última y a lo ancho**, con `min-height:46px`. Es a lo que se
   entra a la pantalla; en escritorio puede vivir en una columna a la derecha,
   en un teléfono no hay tal columna y encogerla la esconde.
2. **El contenedor no se rompe en tarjetas sueltas.** `.owner-list` en celular
   sigue siendo un solo bloque blanco con divisores. Si un componente pasa a
   tarjetas separadas con `gap`, deja de pertenecer al conjunto.
3. **Un dato que perdió su encabezado necesita rótulo.** Sin `thead`,
   `10/08/2026` no dice qué fecha es: se le antepone «Vence » con `::before`.

### El caso de la tabla

La tabla de cobranzas es la única que **no se rige por los cortes de la
ventana** sino por el ancho de su propio contenedor (`container-type:inline-size`
en `.owner-table-wrap`, nombre `cobranzas`). El menú lateral mide 238 px
expandido y 80 colapsado: con la ventana sola, la misma pantalla de 1280 px
pedía una tabla u otra según el estado del menú. Es una excepción a «no agregues
cortes nuevos» porque no son cortes de ventana, y se justifica por esa razón.

| Ancho del contenedor | Forma |
|---|---|
| ≥ 1020 px | 5 columnas: Cuota · Vence · Estado · Monto · Acción. Botones con la frase completa («Registrar pago») |
| 900 – 1019 px | Las mismas 5, más compactas y con los botones diciendo sólo el verbo |
| 700 – 899 px | **4 columnas**: desaparece «Vence» y su dato pasa a una tercera línea bajo la dirección («Venció el 10/08, hace 15 días»). «Importe sin confirmar» se acorta a «Sin confirmar». Objetivos táctiles de 44 px. **No se apila** |
| < 700 px | **Lista compacta**: dirección y monto; inquilino · «venció 10/08» y píldora; nota («Importe sin confirmar», «incluye $ X de recargo»); y abajo el botón principal a todo el ancho con el «⋯» de 44 px al lado |

En las tres primeras sigue siendo una tabla (comparar montos y fechas fila contra
fila); sólo en la lista compacta deja de serlo, con el `thead` en `display:none`
y no visualmente oculto: ahí no describe nada y un lector de pantalla que lo
anunciara por celda sería ruido.

Qué dice cada fila:

- **Cuota:** dirección en negrita e «inquilino · período» debajo.
- **Vence:** la fecha y una línea relativa («hace 15 días» en rojo si está
  vencida, «en 3 días», «hoy», «pagada el 04/08»). Sale de `plazoDeCuota`.
- **Estado:** una sola píldora. Si el importe no está confirmado, una nota corta
  debajo, en tono de advertencia (en error si la cuota ya venció).
- **Monto:** lo que se adeuda hoy (`amountDue`, con el recargo adentro) en negrita
  y, si hay recargo, **una** línea: «incluye $ 12.600 de recargo». Dice
  «incluye» y no «+» porque el monto de arriba ya lo suma; con un «+» el total
  se leería contado dos veces. El detalle (días, tasa, «desde mañana», «modificado»)
  vive en el diálogo de recargo.
- **Acción:** una sola, más el «⋯» (ver decisión 5).

Lo que frena el cobro va **arriba de la tabla**, no repetido en cada fila: una
barra de atención (`.owner-atencion`) nombra la cuota («Colón 2255 tiene el
importe sin confirmar…») y ofrece «Confirmar importe»; con varias sólo las cuenta,
porque cada fila ya tiene su botón. Es de advertencia, y pasa a error si alguna
ya venció.

El encabezado suma «Cobrado del mes $ X de $ Y» (cuotas que vencen en el mes
corriente; un comprobante sin revisar todavía no cuenta como cobrado). Se oculta
en celular.

La ubicación de cada celda en la lista compacta sale de `data-cell`
(`propiedad`, `vencimiento`, `estado`, `monto`, `accion`), **no de `nth-child`**:
si mañana se agrega o se mueve una columna, con `nth-child` el layout de celular
se desarma en silencio. Al agregar una columna hay que darle su `data-cell`, su
ancho en cada forma y su lugar en el bloque `max-width:699px` del contenedor.

### Antes de dar por buena una pantalla en celular

Los tres errores que ya aparecieron, en orden de frecuencia:

- **Un contenedor con ancho mínimo dentro de uno con `overflow-x:auto`.** No
  rompe nada visible en escritorio y produce scroll horizontal en el teléfono.
- **`flex:1` compitiendo con un botón de ancho fijo.** Con ~130 px para cada uno,
  un texto sin espacios (el nombre de un PDF) se parte por los guiones en tres
  líneas. Es lo que le pasaba a `.owner-document`.
- **`align-items:center` heredado en un bloque que se volvió alto.** Deja el
  ícono o el botón flotando en el medio de su propia columna vacía. Al apilar, va
  `flex-start`.

Medida de referencia: **390 px** de ancho (iPhone 14/15). Si entra ahí, entra en
todo lo demás.

---

## Tokens

Los **colores** de abajo son reales: están en `src/app/globals.css` y se usan por
nombre en todo `OwnerWorkspace.css`.

> ⚠️ **Los tokens de radio, altura y anillo todavía no existen en el código.**
> `--r-sm`, `--r-md`, `--r-lg`, `--alto*` y `--ani-*` son el contrato al que se
> quiere llegar (ver Pendientes), no algo que se pueda usar hoy: buscarlos en el
> CSS y no encontrarlos es lo que lleva a inventar un valor nuevo al paso. Hasta
> que se creen, **copiar el valor literal del componente hermano más parecido**,
> no elegir uno propio. Lo que hay hoy:
>
> | | Contrato | En el código |
> |---|---|---|
> | Radios | 4 tokens | 7 literales: `10 · 11 · 14 · 16 · 18 · 20 · 999px` |
> | Alturas de control | 3 tokens | 9 literales, de `34px` a `64px` |
> | Anillos | 3 tokens | `box-shadow:inset` escrito a mano en cada regla |
> | Espaciado | **12 tokens, ya en el código** | 112 literales sin migrar (ver Espaciado) |
>
> Los `14px` (radio) y `999px` (píldora) concentran la mayoría de los usos: ante
> la duda, ésos.

```css
:root{
  /* marca — salen de docs/brand/color/alquia-tokens.css */
  --tinta:#1E1B2E;
  --indigo:#5B4BC4; --indigo-osc:#463AA0; --indigo-act:#3A3084; --indigo-suave:#E7E3F8;
  --lila:#A79AF0; --rosa:#DB4C8E;
  --superficie:#F6F5FC; --gris:#514D63; --blanco:#FFFFFF;
  --borde:#DEDAF0; --borde-campo:#C4BEE4; --divisor:#EDEBF7; --hover:#F1EFFA;
  --exito:#1E874B; --exito-bg:#E6F4EC;
  --adv:#B26A00;   --adv-bg:#F8EFDB;
  --error:#CE3F53; --error-bg:#FBE9EC;

  /* tipografía */
  --display:'Quicksand','Trebuchet MS','Segoe UI',sans-serif;   /* títulos y cifras */
  --ui:'Nunito Sans','Segoe UI',Arial,sans-serif;               /* interfaz y texto */

  /* radios — 5 pasos, ningún valor suelto */
  --r-sm:10px; --r-md:14px; --r-lg:20px; --r-full:999px;
  --r-mark:4px;   /* solo puntas de barra de gráfico */

  /* anillos — el único mecanismo de contorno */
  --ani-1:inset 0 0 0 1.5px var(--borde);        /* reposo   */
  --ani-2:inset 0 0 0 1.5px var(--borde-campo);  /* hover    */
  --ani-sel:inset 0 0 0 2px var(--indigo);       /* elegido  */

  /* alturas de control — tres, sin excepciones */
  --alto:52px; --alto-sm:40px; --alto-lg:58px;

  /* espaciado — los únicos que hoy existen de verdad en el código */
  --esp-2:2px;   --esp-6:6px;   --esp-8:8px;   --esp-10:10px;
  --esp-12:12px; --esp-14:14px; --esp-16:16px; --esp-18:18px;
  --esp-20:20px; --esp-26:26px; --esp-32:32px; --esp-44:44px;

  /* sombras */
  --sombra:0 1px 3px rgba(30,27,46,.03), 0 14px 34px -12px rgba(30,27,46,.13);
  --sombra-sm:0 1px 2px rgba(30,27,46,.04), 0 4px 12px -4px rgba(30,27,46,.07);
}
```

Reglas de uso:

- **Ningún radio ni altura nuevos.** No se escribe `12px` al paso: se reusa uno de
  los valores que ya están en uso (tabla de arriba). Sumar un octavo radio es
  exactamente cómo se llegó a los siete.
- **Ningún `border` que dibuje un contorno.** `border: 0` como reset está bien;
  `border-left` para la franja de severidad de `.owner-notice` es la única
  excepción, porque ahí el borde *es* el dato.
- Texto base **17px** y objetivos táctiles de **48px o más** (mandato del manual
  de marca, no negociable por estética).

---

## Espaciado

La única familia de tokens que **sí existe en el código** (`src/app/globals.css`).
Sirve de modelo para las otras tres.

La escala salió de contar los valores que el diseño ya usaba, no de imponer una
grilla de 4 u 8. Doce pasos:

```
2 · 6 · 8 · 10 · 12 · 14 · 16 · 18 · 20 · 26 · 32 · 44
```

Los nombres son el valor en px (`--esp-12` = `12px`) a propósito. Con nombres
abstractos («esp-3») la regla vigente de *copiar el literal del hermano más
parecido* sería imposible de seguir mientras radios y alturas sigan siendo
literales.

### Cómo se migró

`OwnerWorkspace.css` tenía **39 valores distintos en 289 declaraciones** de
`margin`/`padding`/`gap`. Se reemplazaron **177 por tokens sin mover un solo
píxel**: sólo se tocaron los literales que ya coincidían exacto con un paso. La
migración se verificó resolviendo cada `var()` de vuelta a px y comparando la
lista completa de (selector, propiedad, valor) contra el original.

*Por qué no se colapsó todo de una:* el diseño estaba aprobado visualmente.
Redondear los 112 restantes habría cambiado ~112 declaraciones de una pantalla
que ya se había dado por buena, sin forma de distinguir «esto siempre estuvo
mal» de «esto lo rompí en el refactor».

### Los 112 literales que quedan

Son **deuda deliberadamente visible**: si una declaración no usa token, todavía
no se revisó. No se resuelven en masa — se miran con la pantalla abierta.

| Grupo | Valores | Aprox. | Qué hacer |
|---|---|---|---|
| A 1px de un paso | `3 · 5 · 7 · 9 · 11 · 13 · 15 · 17 · 27` | ~68 | Ruido. Snap al paso vecino al revisar la pantalla. |
| A 2px de un paso | `21 · 22 · 23 · 24 · 28 · 30 · 34` | ~28 | Mirar antes: puede ser intencional. |
| No son espaciado | `36 · 38 · 48 · 54 · 56 · 68 · 80 · 96 · 238` | ~16 | **No forzar a la escala.** |

La última fila importa: `238px` es el ancho del menú lateral
(`.owner-workspace · padding-left`) y la mayoría del resto son gutters de página de
`.owner-content` por breakpoint. Son constantes de layout, no ritmo vertical.
Merecen tokens propios (`--ancho-menu`, `--gutter-*`), no un `--esp-*`.

---

## Reglas de accesibilidad que no se negocian

Salieron de medir, no de opinar. Están verificadas con números.

### El color semántico no toca el texto chico

El color vive en **íconos, franjas y cifras grandes**. Las palabras van en
`--tinta` o `--gris`.

*Por qué:* los colores semánticos del manual sobre su propio fondo suave **no
llegan a AA**:

| Combinación | Contraste | AA (4.5:1) |
|---|---|---|
| `--exito` sobre `--exito-bg` | 4.01:1 | ✗ |
| `--adv` sobre `--adv-bg` | 3.71:1 | ✗ |
| `--error` sobre `--error-bg` | 4.03:1 | ✗ |

La tabla WCAG del manual v1.1 validó esos colores **sobre blanco**, no sobre sus
propios tintes. **Pendiente:** llevar este hallazgo al manual.

*Excepción medida: `--adv-texto` y `--error-texto`.* Cuando una nota corta
necesita decir su tono con la palabra misma (en Cobranzas: «Importe sin
confirmar», «incluye $ X de recargo»), usa estos dos tonos de texto, más oscuros
que `--adv` y `--error` en el tema claro:

| Combinación | Contraste | AA (4.5:1) |
|---|---|---|
| `--adv-texto` `#8A5300` sobre blanco | 6.33:1 | ✓ |
| `--adv-texto` sobre `--superficie` (fila en hover) | 5.84:1 | ✓ |
| `--error-texto` `#B4283E` sobre blanco | 6.34:1 | ✓ |
| `--error-texto` sobre `--error-bg` | 5.42:1 | ✓ |

En el tema oscuro valen lo mismo que `--adv` y `--error` (ya son claros). No son
colores de marca: salen de aplicar la misma regla a un tono más oscuro. Se usan
**sólo** para texto chico que además lleva ícono; la píldora de estado sigue con
ícono y palabra en tinta.

### El estado nunca se comunica solo con color

Toda píldora lleva **ícono + palabra**.

*Por qué:* los semánticos no se distinguen entre sí bajo daltonismo —
advertencia contra éxito da ΔE 5.4 en protanopía, y error contra advertencia da
13.4 **incluso con visión normal** (piso recomendado: 15).

### Lo proyectado va en contorno, no en color tenue

En la cronología y en las píldoras, lo que todavía no ocurrió se dibuja con
**contorno y fondo transparente**, no con un relleno claro.

*Por qué:* el gris claro que se usaba antes daba 1.73:1 contra el blanco —
invisible para mucha gente. El contorno además dice «esto todavía no es real»
por la forma, que sobrevive al daltonismo y a la impresión en blanco y negro.

### Otras

- Foco visible en todo: anillo lila de 3px con separación de 2px (spec del manual).
- Se respeta `prefers-reduced-motion`.
- Landing, login y auth son claras por diseño. Todos los colores se pintan
  explícitamente para que la página no herede el fondo del host.
- Modo oscuro: **opcional y sólo en el panel** (ALQ-38). El propietario lo activa
  en Configuración → Apariencia, y la preferencia se recuerda en el dispositivo
  (localStorage, sin backend). Lo aplica el `ThemeProvider`
  (`src/context/theme-context.tsx`) seteando `data-theme="dark"` en `<html>`
  mientras está en el dashboard/prototipo; al salir vuelve a claro, así landing y
  login nunca se oscurecen. Esto **reemplaza** la decisión previa de «un solo
  mundo visual claro, sin modo oscuro». El tema vive en tokens: el bloque
  `html[data-theme="dark"]` de `globals.css` redefine la paleta y las superficies
  blancas del panel se migraron a `var(--elev)` para que acompañen el tema. Al
  agregar UI nueva, usar tokens (no literales claros) para que el modo oscuro
  siga funcionando.

---

## Reglas del dominio que la UI tiene que respetar

Fáciles de errarle si uno diseña sin leer el backend. Fuente:
`propertly-backend@origin/mvp`, ver el `AGENTS.md` de cada paquete.

1. **Un pago exige comprobante.** Los campos `receipt*` de `Payment` son
   `non-nullable`. En la UI nunca dice «(opcional)».
2. **Una cuota tiene que estar confirmada antes de poder recibir un pago.**
   `Invoice.confirmed` es una acción explícita del propietario, y es un paso
   propio en Cobranzas. Lo que se confirma no es que la cuota exista: es el
   **importe**. Mientras está sin confirmar, el propietario puede agregar,
   editar y borrar ajustes —descuentos y recargos—, y
   `InvoiceAdjustmentService` los bloquea apenas se confirma. Confirmar es
   cerrar el número del mes, no avisar que hay cuota.
3. **El pago que carga el inquilino necesita aprobación.** Arranca en
   `AWAITING_CONFIRMATION`; el que carga el propietario arranca `CONFIRMED`.
4. **En contratos por índice (ICL/IPC) el futuro es desconocido.** Las
   `PreInvoice` se generan reactivamente, recién cuando se publica cada valor. La
   UI **no proyecta montos** ahí: muestra «a definir según ICL». El total de la
   cartera lo dice explícito en vez de inventar un número redondo.
5. **La cuota sin confirmar se le muestra al inquilino con el importe, con la
   aclaración de que no está cerrado y sin habilitarle el pago.** Sale de la
   regla 2. Su portal lista el período, el vencimiento y el monto —el inquilino
   necesita el número para ir juntando la plata—, y junto al monto dice que el
   propietario todavía no lo confirmó y que puede cambiar. La carga del
   comprobante queda deshabilitada hasta que lo confirme, que es además lo que
   hace el backend: `PaymentService` rechaza el comprobante de una cuota sin
   confirmar.

   La aclaración tiene que decir que el importe **puede cambiar**, no sólo que
   está «pendiente»: el inquilino puede transferir por fuera de la app mirando
   ese número, y si después se le suma un ajuste, pagó de menos sin saberlo.
   Decidido el 17/09/2026, antes de construir el portal.
6. **El inquilino de una propiedad sale del contrato, no de `Property.tenant`.**
   Ese campo existe, pero el backend confirmó el 17/09/2026 que es decoración
   heredada: lo escribe sólo `PropertyService` y su único uso lector es llenar
   `PropertyResponse.tenant`. No participa de ninguna lógica y nada garantiza
   que coincida con el del contrato. Verificado que hoy no lo leemos en ningún
   lado; la regla es para cuando se construya Propiedades.

7. **Lo que se adeuda es `amountDue`, y el recargo por atraso lo calcula el
   backend.** En cualquier lugar donde el propietario o el inquilino vean el
   importe de una cuota, el número a pagar es `amountDue` (el total más el
   recargo). El front **nunca calcula el recargo**: redondear distinto que el
   servidor mostraría un importe que después no coincide con el que se cobra.
   Sólo suma lo que ya vino calculado («Desde mañana» es lo que se adeuda hoy,
   menos el recargo de hoy, más el de mañana).

   El recargo va como línea propia debajo del importe, con ícono y palabra
   («Recargo por atraso»), y su texto depende de `lateFee.state`: antes de
   empezar dice desde qué día y cuánto suma; corriendo muestra hoy y desde
   mañana; congelado dice a qué fecha se calculó; saldado muestra lo que se
   pagó. «Recargo modificado» y «Recargo perdonado» son del propietario: el
   inquilino no los ve. Componente: `RecargoPorAtraso`, texto en `lib/recargo.ts`.

   **El día cambia a la medianoche argentina**, no a la del navegador ni a la
   UTC. Para decidir qué día es hoy se usa `hoyEnArgentina()`, y una pantalla
   abierta con un recargo corriendo vuelve a leer las cuotas al cambiar el día
   (`useCambioDeDia`). Las fechas del backend son `LocalDate` sin zona: ese
   reloj de negocio es una configuración del servidor, no algo que se guarde.
8. **El recargo se puede perdonar, cambiar o volver a calcular mientras la
   cuota no esté paga.** El tope de un cambio es el recargo de hoy según el
   contrato; con el recargo ya modificado el front no lo conoce y lo valida el
   backend. El diálogo de registrar un pago muestra el recargo que ese pago
   salda, con un enlace para cambiarlo antes. Una cuota **sin confirmar** y con
   punitorios avisa que el recargo corre igual aunque el inquilino todavía no
   pueda pagarla, y es urgente si ya venció.

Los cuatro estados del dinero, y cómo se llaman de cara al usuario:

| Backend | En pantalla |
|---|---|
| `PreInvoice` (sin `Invoice` todavía) | Proyectada |
| `Invoice` · `PENDING` | A vencer |
| `Invoice` · `DUE` | Vencida |
| `Invoice` · `PAID` | Pagada |

Vocabulario (manual de marca, §8): *pago* no «transacción», *aviso* no
«notificación», *propiedad* no «unidad», *inquilino* no «locatario»,
*vencimiento* no «fecha límite». Tratamiento de **usted**, sin exclamaciones ni
emojis.

### Liquidación de un pago (ALQ-140)

Cada cuota cobrada puede tener su **liquidación**: un PDF de una página, con la
marca de Alquia, que el propietario le entrega al inquilino o guarda para sí.
Spec: `openspec/changes/payment-settlement-pdf` en el repo de orquestación.

- **Dónde está.** En Cobranzas, como opción «Liquidación» del menú «⋯» de la fila
  de una cuota pagada, junto a «Comprobante» (que es la acción a la vista). Mientras
  se genera el PDF, el botón «⋯» queda ocupado (`aria-busy`, con anillo de espera).
- **Cuándo aparece.** Sólo si la cuota está `PAID` y tiene un pago `CONFIRMED`
  cargado por el inquilino o por el propietario. Un pago del alta
  (`ONBOARDING`) no tiene fecha de pago real, así que esa fila conserva su
  etiqueta «Registrado al dar de alta · sin comprobante» y no ofrece el botón.
- **Qué dice.** Quién emite (nombre y CUIT del propietario), número de
  documento (`N°` más el id del pago, a ocho dígitos), fecha de emisión, inquilino
  (el CUIT se omite si no lo tiene), inmueble, vigencia del contrato, período y
  número de cuota («Cuota 18 de 36»), el monto pagado en cifras y en letras, la
  fecha de pago y el archivo del comprobante. El pie aclara que no vale como factura.
- **Qué suma.** El monto pagado es `amountDue` tal cual lo manda el backend
  (regla 7: el front no recalcula el recargo). La tabla de conceptos sólo
  aparece si hay algo más que la cuota base —ajustes o un recargo saldado—, y
  entonces lista la cuota, cada ajuste con signo y el recargo, cada extra con
  la etiqueta «EXTRA»; los importes suman el monto pagado.
- **Cómo se genera.** En el navegador, con `@react-pdf/renderer`, al hacer
  click: se piden la cuota y el contrato frescos y se baja el renderer con
  `import()` dinámico, así el panel no lo carga. El botón queda ocupado mientras
  genera; si falla, el aviso dice «No se pudo generar la liquidación. Vuelva a
  intentarlo.» y se puede reintentar. Las tipografías (Quicksand y Nunito Sans)
  salen de Fontsource y las copia `scripts/copy-pdf-fonts.mjs` a
  `public/vendor/fonts/` en `predev`/`prebuild`. El logo se dibuja con las
  primitivas SVG del PDF, con la geometría de `public/logos/lockup.svg`.
  Archivo: `liquidacion-<aaaa-mm>-<id del pago>.pdf`. No se guarda copia en el
  servidor: regenerarla da lo mismo salvo la fecha de emisión.
- **En demo** el botón no hace nada, igual que «Comprobante».
- Código: `lib/liquidacion.ts` (elegibilidad y modelo), `lib/numero-en-letras.ts`,
  `components/dashboard/liquidacion/LiquidacionPdf.tsx`.

---

## Rechazado — no volver a proponer

Se probó y se descartó, con motivo:

- `<select>` nativos, asteriscos de campo obligatorio, `<fieldset>` con leyendas
  en mayúscula subrayadas.
- Formularios largos con todos los campos a la vista.
- Fecha como campo de texto con la ayuda «Formato: día/mes/año» al pie.
- Barra lateral oscura pesada.
- Todo dentro de tarjetas con borde de 1px.
- Todas las pantallas resueltas como tabla.
- Gráfico histórico de cobranza a 6 meses: los montos varían tan poco que salían
  seis barras casi iguales. Era decoración, no información.

---

## Modelo de datos: qué manda y qué se pide

**Decidido el 30/08/2026.** Antes esta sección decía «está sin decidir cuál gana».
Ya está decidido:

1. **Lo que el backend ya modela, manda el backend.** El front se adapta a su
   forma, aunque la nuestra parezca más cómoda.
2. **Lo que el backend no modela y el negocio necesita, se le pide al backend.**
   No se inventa una versión paralela en `types.ts`.

Fuente: `propertly-backend@origin/mvp`, `AGENTS.md` de cada paquete. La rama
`main` del backend está muy atrás; para integrar, apuntar siempre a `mvp`.

### Glosario, porque los nombres confunden

| Backend | Qué es |
|---|---|
| `User` | **El propietario.** Email y contraseña propios; es dueño de sus `Tenant`, `Property` y `Contract`. |
| `User.realEstateAgency` | Booleano que marca las cuentas de **inmobiliaria** (el administrador). No hay entidad aparte: una inmobiliaria es un `User` con el flag en `true`. |
| `Tenant` | **El inquilino.** No es la cuenta cliente —nada que ver con el «tenant» de multi-tenancy— ni el administrador. No tiene contraseña: entra con un token ligado a un contrato (`POST /tenant-auth/session`) para ver sus cuotas y subir comprobantes. Es el «Enlace para comprobantes» del prototipo. |

### El front se adapta a esto

Lo que ya está modelado en el backend y hay que dejar de modelar distinto:

| Hoy en el front | Backend | Qué hacer |
|---|---|---|
| `startDate` + `endDate` sueltos | `startDate` + `termMonths`, `endDate` derivada | Pedir plazo en meses; no pedir fecha de fin |
| `AdjustmentFrequency` MENSUAL/TRIMESTRAL/… | `incrementFrequencyMonths` (entero) | Guardar meses. El enum no puede decir «cada 4 meses» y el prototipo lo ofrece |
| `IndexType` IPC/ICL/CUSTOM + `customIndexPercent` | `incrementMethod` FIXED_PERCENTAGE/FIXED_AMOUNT/INDEX + `incrementIndexName` | Separar **cómo** aumenta de **qué índice** usa. Son dos campos, no uno |
| `ContractStatus = "vigente"` | ACTIVE / TERMINATED / EXPIRED / **SUPERSEDED** | Cuatro estados. `SUPERSEDED` es el contrato reemplazado por un cambio de condiciones |
| Cambiar condiciones = editar el contrato | Parte el contrato en dos y los encadena (`predecessorContract` → `successorContractId`) | El diálogo «Cambiar condiciones» crea un contrato nuevo, no edita el viejo |
| Pago colgado del contrato | `Payment` cuelga de la **cuota** (`Invoice`), no del contrato | Para llegar a un pago hay que pasar por su cuota |
| — | `ContractRentAdjustment` es la fuente del alquiler actual | Nunca calcular el alquiler vigente en el front: leer `ContractResponse.currentRent` |

### Se le pide al backend

El pedido vive en un documento propio: **`docs/backend/pedido-de-cambios-api.md`**
(06/09/2026, con el estado de cada ítem actualizado in situ como cita, no como
una segunda lista acá — dos listas del mismo estado se desincronizan). Su
respuesta está en `docs/backend/respuesta-pedido-de-cambios.md`.

**Estado al 29/09/2026, confirmado por el backend y por nosotros contra la
instancia real:** todo lo pedido está disponible en `codex/frontend-integration-lots`
—P0-2 a P0-7, los cuatro puntos de «Contra su propio spec», P1-1 a P1-10— y ya
está consumido en el panel del propietario y el portal del inquilino, los dos
terminados. Lo único fuera del MVP, decidido de los dos lados: copropietarios
con porcentaje de tenencia (P2-1), varios inquilinos por contrato con garantes
(P2-2), y revocar o regenerar el enlace del inquilino. `OwnersField.tsx` y el
badge «Garante» de `TenantsField` quedan como código muerto de las pantallas
viejas hasta que se retiren (ver Pendientes).

El caso más reciente, porque vale la pena como ejemplo de qué significa
«consumido y validado» y no sólo «el campo llegó»: P1-10 no era un campo, era
un bug (`PhoneNumberNormalizer` guardaba mal un teléfono con el 0 de la
característica). El backend lo resolvió reescribiendo el normalizador; nosotros
lo encontramos, portamos el mismo algoritmo a `telefono.ts` para no tener dos
validaciones que puedan divergir, y lo verificamos en vivo antes de sacar el
parche que lo tapaba —no alcanzaba con que el campo «exista», había que probar
que el valor que vuelve es el correcto.

### Alta de contrato: gana el asistente

**Conectado el 07/09/2026.** El asistente de contrato ya crea contra
`POST /contracts`. Dos cosas que cambiaron al conectarlo:

- **La fecha de inicio pasó a `<input type="date">`.** Antes era un campo de
  texto con la ayuda «día / mes / año» al pie, que es exactamente el patrón que
  esta misma guía tiene en «Rechazado». El control nativo además entrega la
  fecha en ISO, que es lo que el backend espera, y evita parsear a mano.
- **`CreationWizard` recibe `demo`.** Antes no lo recibía, así que el asistente
  de inquilino en `/prototipo` pegaba al backend sin sesión y moría con un 401 —
  la regla del prototipo existía pero el asistente se había quedado afuera.
  Ahora los dos guardados cortan antes en modo demo.

La UI de alta de contrato es la del **prototipo** (`CreationWizard`), no
`ContractForm` de `/dashboard/contratos/nuevo`.

*Por qué:* el asistente pide propiedad → inquilino → alquiler → fecha de inicio →
plazo en meses → método de actualización → frecuencia, que es **campo por campo
`ContractRequest`**. Quedó alineado con el backend sin que nadie lo planeara. El
paso de inquilino pide nombre / apellido / CUIT / correo, que es exactamente
`TenantRequest`. `ContractForm` pide veinte campos, la mayoría de los cuales
todavía no tienen dónde guardarse.

### Un contrato, un solo guardado

**Cambio `contract-onboarding-flow`.** «Nuevo contrato» es el único recorrido
para cargar propiedad, inquilino y contrato. Lo que cambia respecto de cuando
los desvíos guardaban solos:

- **Los desvíos son borradores.** «Una propiedad nueva» / «Un inquilino nuevo»
  abren el formulario de siempre, pero «Usar esta propiedad» / «Usar este
  inquilino» sólo anota el borrador en el estado del asistente y vuelve con
  «Propiedad nueva: Lavalle 950» elegida. Nada se guarda hasta «Crear contrato»,
  que manda todo en **un** `POST /contracts/onboarding`: o se crea todo o nada.
  Abandonar no deja huérfanos.
- **Siete pasos:** propiedad → inquilino → alquiler → plazo → actualización →
  «Otras condiciones» → revisión. «Otras condiciones» es opcional (depósito,
  comisión, punitorios, garantías), de a un grupo por vez para que el
  formulario nunca sea largo, y lo que queda vacío no se manda. «Saltear este
  paso» sólo aparece mientras no hay nada cargado: saltear con datos escritos
  sería descartarlos en silencio.
- **La revisión lista lo nuevo como tal** y cada sección tiene «Cambiar», que
  lleva a su paso. Sigue ahí «¿Hasta qué mes le pagaron?», y «Crear contrato»
  queda deshabilitado si hay cuotas con vencimiento anterior a hoy sin decidir y mientras el pedido viaja. Se ofrece también el mes actual, aunque aún no haya vencido; si no hay cuotas anteriores vencidas, la respuesta es opcional. El resumen separa cuotas cobradas, vencidas e impagas aún no vencidas, y el backend determina los períodos disponibles.
- **Los errores vuelven al paso que los tiene.** El backend ubica cada error con
  un prefijo (`property.`, `tenant.`, `contract.`): el asistente abre el primer
  paso con errores, con «Revise este dato.» junto al campo (el texto del backend
  está en inglés y nunca se muestra), y al volver retoma en el siguiente que
  siga con errores.
- **Dos 409 se resuelven eligiendo,** en la revisión y sin perder lo cargado:
  el inquilino que ya existe con ese CUIT o teléfono («Usar a Diego Ferrari»
  reenvía con su id; «Corregir los datos» reabre el formulario) y la propiedad
  que ya tiene contrato vigente (con el enlace a ese contrato).
- **Salir no pregunta mientras lo cargado quede guardado.** Lo que el propietario
  carga ya se guarda solo como borrador (ver «Contratos a medio cargar»), así que
  no hay un «¿Salir sin crear el contrato?»: con algo propio cargado se sale y un
  toast avisa que quedó como borrador; sin nada propio cargado se sale directo.
  El único diálogo que queda es el de lo que *no* se pudo guardar, y dice por qué
  (ver «Contratos a medio cargar»). Es el mismo `Dialog` del resto de la app
  (`src/components/ui/Dialog.tsx`). El asistente suelto de inquilino sale directo;
  el de propiedad conserva lo cargado como borrador (ver «Propiedades a medio cargar»).

### Contratos a medio cargar

**Cambio `contract-drafts`.** El propietario muchas veces tiene el contrato
impreso o en un mail y no conoce todos los datos (la actualización, los
punitorios). «Nuevo contrato» se guarda solo en el servidor, así que se puede
retomar después y desde otro dispositivo.

- **Nace con lo primero que carga el propietario,** no al abrir el asistente:
  completar la ubicación de una propiedad nueva (calle, número, ciudad y provincia,
  vengan del buscador o completadas a mano), escribir cualquier dato de un
  inquilino nuevo, o pasar del primer paso. Abrirlo por error, elegir una
  propiedad o un inquilino que ya tiene, escribir en el buscador sin elegir un
  resultado, o dejar la ubicación a medias no deja nada: los borradores son pocos
  (3) y no conviene gastarlos en un asistente que nadie empezó. Antes nacía recién
  al salir del primer paso, y todo lo escrito al cargar una propiedad nueva se
  perdía si el propietario se iba antes; de ahí que existiera el diálogo de «no se
  guardó nada», que ya no tiene razón de ser.
- **Guarda dónde estaba.** Si cargaba una propiedad o un inquilino nuevos, el
  borrador guarda cuál y en qué paso, con lo escrito aunque no lo haya confirmado,
  y «Continuar» reabre la carga ahí. Cada cambio de paso, también dentro de la
  carga, guarda enseguida.
- **Se guarda solo:** en cada cambio de paso, a los 2 s de que se deja de
  escribir y una última vez al cerrar la pestaña. Un guardado a la vez, siempre
  con lo más nuevo.
- **El estado va junto al título,** con ícono y palabra («Guardando…»,
  «Guardado», «No se pudo guardar. Reintentando…»). Sólo los fallos se anuncian a
  los lectores de pantalla; un guardado exitoso no. El contenido queda en
  pantalla pase lo que pase, y al fallar reintenta con espera creciente.
- **Salir de un borrador no pregunta:** ya está guardado, y preguntar «¿guardar?»
  obligaría a elegir algo que el propietario no tiene motivo para dudar. Se sale,
  y un toast dice que quedó como borrador y dónde encontrarlo. Sólo se pregunta
  cuando algo propio **no** quedó guardado, porque ahí sí se pierde algo, y el
  texto dice por qué: el último guardado falló («No pudimos guardar los últimos
  cambios»), el borrador no se pudo crear («No pudimos guardar el borrador»), o
  ya tiene el máximo («No se guardó como borrador… ya tiene 3»). Es un solo
  diálogo con tres textos y los mismos botones: «Seguir cargando» y la salida en
  `danger` («Salir igual», o «Salir» con el máximo).
- **«Descartar borrador»** vive en el encabezado del asistente con ícono de
  papelera (no la «x», que ya es salir) y siempre pide confirmación con el
  `DescartarBorrador` compartido, en `danger` con cuerpo: se pierden los datos y
  el PDF y no hay vuelta atrás.
- **Un paso incompleto no se saltea.** «Seguir» no se habilita hasta que el paso
  tiene lo que necesita, y es el único botón que avanza. Quien no tiene un dato
  a mano sale: el borrador queda en ese paso y se retoma después, sin preguntar.
  Para eso ya no hace falta un segundo botón (ver *Rechazado*).
- **La revisión sigue listando lo que quedó incompleto,** porque un borrador
  retomado puede apuntar a algo que ya no está (un inquilino archivado, una
  propiedad que ahora tiene contrato vigente). Esos pasos se **derivan** de lo
  cargado, así que completarlos los saca de la lista solos. La revisión los nombra
  («Falta completar» en la fila, y un aviso neutro con un acceso a cada paso) y
  «Crear contrato» no se habilita hasta que no queda ninguno.
- **El PDF firmado es opcional** y se adjunta en la revisión. Se guarda tal cual,
  no se lee solo ni gasta lecturas, y con un borrador guardado viaja enseguida.
- **En Inicio y Contratos** cada borrador es un aviso (en Inicio, dentro de
  «Requieren su acción», después de las cuotas) con **dos** acciones, «Descartar»
  y «Continuar», las dos `secondary` por la regla 7: el peso lo fija el lugar. La
  confirmación es la que lleva el `danger`. Un borrador cuenta como pendiente: la
  sección sólo dice «Nada pendiente» cuando tampoco hay ninguno, y mientras no sabe
  si hay borradores no lo afirma.
- **«Nuevo contrato» ofrece seguir uno** antes de empezar otro. Con el máximo de
  borradores no se puede empezar otro hasta terminar o descartar uno, y el
  diálogo lo explica en vez de dejar que falle el guardado.
- **Caduca a los 90 días** sin tocarlo (cada guardado reinicia el plazo). Desde 15
  días antes el aviso dice el día en que se descarta, con tono de advertencia.
- **Si otro dispositivo guardó antes,** el guardado se frena y un `Dialog` sin
  botón de cerrar obliga a elegir: «Guardar esta versión» pisa la otra, «Cargar la
  otra versión» descarta lo de acá. No se pisa nada en silencio.

*Rechazado:* un botón «Guardar borrador» (depende de que se acuerde de tocarlo y
se pierde con la pestaña, que es justo el caso a evitar); guardar lo que se escribe
en el buscador de direcciones sin elegir un resultado (casi siempre es una búsqueda
que se abandona y gastaría uno de los 3 lugares); un botón «Completar después»
junto a «Seguir» (había dos botones que avanzan, uno sólo con los datos y otro sin
ellos, y marea; renombrarlo o mostrar uno por estado no lo arregla, y con el
borrador guardado desde lo primero que se carga, salir y retomar ya cumple esa
función); mandar al propietario al
borrador al iniciar sesión (le quita el control de a dónde ir); un aviso «ocultar»
sin descartar (un tercer estado que habría que explicar).

### Propiedades a medio cargar

**Cambio `save-property-as-draft`.** La carga independiente de una propiedad se guarda en el
servidor cuando queda completa la ubicación (calle, número, ciudad y provincia). Antes de eso no
ocupa un borrador. Desde allí se guarda al cambiar de paso, dos segundos después de escribir y al
ocultar la página; salir avisa que quedó en **Propiedades**. La lista de Propiedades muestra esos
borradores antes que las propiedades guardadas, con «Continuar» y «Descartar», y «Agregar
propiedad» ofrece retomar uno antes de empezar otro. En Inicio, como los de contrato, cada uno es
un aviso de «Requieren su acción» («Propiedad en borrador: …») con «Descartar» y «Continuar».
Cada propietario puede tener hasta tres;
desde quince días antes del vencimiento se muestra el día en que se descarta. Como en contratos,
un conflicto entre dispositivos obliga a elegir qué versión conservar y descartar siempre pide
confirmación.

### Cargar un contrato desde el PDF

**Cambio `contract-pdf-import`.** «Nuevo contrato» pregunta primero cómo cargarlo
(salvo cuando se abre desde una propiedad, que ya está elegida). El PDF es un
atajo del mismo asistente, no otro: toda salida sin salida —un archivo
rechazado, una lectura que falla, una cláusula que no se puede cargar— ofrece
«Cargarlo a mano».

- **La elección dice cuántas lecturas quedan** (`GET /contract-imports/quota`).
  Sin lecturas, o con la lectura apagada, la opción de subir queda
  deshabilitada, explica por qué y deja elegida la carga a mano. Si no se pudo
  preguntar la cuota, se ofrece igual: el backend decide al subir.
- **Subir:** un solo PDF, arrastrado o elegido, con su nombre y peso y «Cambiar».
  Antes de enviar sólo se avisa de lo obvio (no es PDF, pasa de 20 MB); el
  backend decide el resto. Cada rechazo se dice en palabras simples, nunca con
  el texto técnico en inglés, con las dos salidas «Probar con otro archivo» y
  «Cargarlo a mano».
- **La espera es una lista de tres pasos que se tilda sola, pero nunca por
  reloj.** Cada tilde sigue una etapa que informa el backend. Como el OCR y el
  modelo corren en paralelo, son un solo paso («Leyendo las páginas y buscando
  los datos»): la lista avanza en orden y nunca hay dos pasos en curso. Arriba,
  el aro grande es un trazo que crece y se achica mientras gira (`ArcoDeEspera`),
  no el cuarto de círculo fijo del anillo chico. Se anuncia con `aria-live`. «Cancelar»
  descarta la lectura. A los 90 s avisa que tarda, con «Seguir esperando» y
  «Cargarlo a mano». Una falla ofrece reintentar (que no gasta otra lectura),
  otro archivo o a mano.
- **La revisión no es un formulario:** es el documento al lado y los datos, de
  sólo lectura hasta «Corregir». **Cada dato dice su estado con un ícono y una
  palabra**, nunca sólo con color: la página de la que salió (lo que el contrato
  dice tal cual), «Revisar» (la lectura interpretó: dice qué dedujo, y se
  resuelve con «Está bien así» o corrigiendo), «Falta completar» (el contrato no
  lo trae y la app lo necesita) y «No se puede cargar así».
- **Una cláusula que la app no representa nunca se carga en silencio.** Se
  muestra con su cita y se ofrece lo que corresponde: indicar cuál es el
  inquilino cuando hay varios; el día 28 diciendo qué dice el contrato (o a
  mano) cuando el vencimiento pasa del 28; crear sin punitorios o sin depósito
  cuando el recargo depende de una tasa o el depósito está en otra moneda. Un
  alquiler escalonado o un índice que no es ICL ni IPC sólo se resuelven a mano
  y mantienen apagado «Crear contrato».
- **«Ver en el contrato»** muestra la página citada con la cita resaltada al
  costado (pdf.js sobre un canvas, cargado sólo en esta pantalla). Con menos de
  901 px no hay lugar al lado: la cita aparece bajo el dato y «Ver página N»
  abre la página en un diálogo. No hay coordenadas sobre la imagen (los contratos
  son escaneos), así que no se resalta el renglón exacto.
- **Lo que viene del archivo es texto de poca confianza:** se pinta siempre como
  texto, nunca como HTML.
- **La propiedad y el inquilino que ya tiene** se usan por defecto («Ya la tiene
  cargada: …»), con «Crear uno nuevo» como alternativa. El tipo de propiedad
  siempre se confirma: el contrato dice «vivienda» o «comercial», no «PH» ni
  «departamento».
- **«Crear contrato» sigue apagado** mientras quede algo por resolver, y el pie
  dice cuántas cosas. Ofrece «¿Hasta qué mes le pagaron?» hasta el mes actual y exige respuesta cuando hay vencimientos anteriores a hoy. Crea con el mismo `POST /contracts/onboarding` del asistente y
  después cierra la lectura (`complete`) con los valores finales y lo que hizo
  el propietario con cada dato. Si cerrarla falla, se reintenta una vez; si
  vuelve a fallar, el contrato se muestra como creado, con un camino para
  adjuntar el PDF desde su detalle, y no se crea otra vez.
- **Salir de la revisión se confirma** con el `Dialog` de la app: se descarta la
  lectura y el archivo no se guarda.

### El cliente HTTP, al día

**Saldado el 07/09/2026, al construir Cobranzas.** Antes esta sección listaba
métodos que apuntaban a endpoints muertos. Ya no queda ninguno: `auth`, `users`,
`tenants`, `properties`, `contracts`, `invoices`, `payments` y `tenantPortal`
coinciden con el spec.

Lo que cambió en el grupo `payments`, por si aparece código viejo:

| Antes | Ahora |
|---|---|
| `list({ contractId, tenantId })` | `list(invoiceId)` — el `invoiceId` es obligatorio |
| `attachReceipt(id, file)` | `create(invoiceId, file)` — el comprobante se manda al crear el pago, no hay paso aparte |
| `updateAmount`, `updateStatus`, `removeReceipt` | no existen |
| `confirmReceipt` / `rejectReceipt` | `confirm` / `reject` |
| `tenantPortal.payments.list()` | `tenantPortal.invoices()` — el inquilino ve cuotas, y los pagos vienen embebidos |

Sus tests verifican a qué URL pega cada método, no que el backend conteste. Eso
significa que **seguirían verdes contra endpoints muertos**: cuando el backend
cambie de forma otra vez, el test no lo va a avisar. La red de seguridad real es
volver a mirar el spec, que es lo que pide el `AGENTS.md` de `src/lib`.

---

## Estado de las pantallas

Actualizado el 28/09/2026 (tarde). El detalle de qué falta de cada una está en el anexo
de `docs/backend/pedido-de-cambios-api.md`.

| Andando contra el backend | Todavía con datos de ejemplo |
|---|---|
| **Todo el panel del propietario** (sus tres detalles, tres altas, el ajuste de cuotas y el cambio de condiciones a futuro, con su edición y su cancelación) **y el portal del inquilino** | — |
| **Herramientas** (ALQ-145): la calculadora de aumentos por ICL/IPC (`GET /tools/rent-increase`), la consulta de deudores del BCRA (`GET /tools/credit-check`) y el predictor de alquiler (`/properties/{id}/rent-estimate` o `POST /tools/rent-estimate`) | — |

La calculadora (`CalculadoraDeAumentos`) no usa la sesión ni el workspace, para
poder montarla después en la landing pública. El mes del último aumento se elige
con flechas (no hay `<select>`) y sólo llega hasta el último aumento que ya rige
este mes: antes el índice de esos meses no está publicado y el backend responde
`rent-increase-not-due`.

La consulta del BCRA acepta cualquier CUIT/CUIL u ofrece los inquilinos que tienen uno, y su
resultado (`ResultadoBcra`) es el mismo del detalle del inquilino. El predictor estima una
propiedad cargada o una carga rápida (dirección de la lista, dormitorios, baños y metros) con la
misma `RentEstimateCard` del detalle; sin coordenadas no se puede estimar, así que una dirección
«usada igual» deja el botón deshabilitado con el motivo a la vista. El buscador de direcciones
(`AddressField`) salió del asistente para que lo usen los dos.

Dos reglas que salieron de conectarlas, y que valen para las que faltan:

- **Una fila con datos reales no lleva a una pantalla con datos de ejemplo.**
  Contratos e Inquilinos rinden sus filas sin link por eso: el detalle todavía
  sale de los arrays del prototipo, y llevar hasta ahí mostraría el contrato o
  el inquilino de otro. En modo demo sí navegan, porque ahí todo es de ejemplo.
- **Lo que el backend no da, no se dibuja.** Sin fecha de carga del comprobante
  (P0-4) la línea del archivo dice tipo y tamaño, y nada más. Sin endpoint para
  el resumen de cobranzas, el botón «Descargar resumen» no está. Antes que
  inventar un dato o dejar un botón muerto, se omite.
- **El alta de propiedad guarda, pero la dirección sale de una lista fija.** El
  asistente tiene desde el 17/09/2026 un paso de tipo —las cuatro categorías que
  el backend acepta, ni una más— y hace el `POST /properties`. Lo que no cargó el
  propietario no se manda: sin dormitorios es `undefined`, no cero, y los chips
  apagados no afirman «no acepta mascotas». La dirección sigue saliendo de las
  diez de ejemplo porque el autocompletado real está roto del lado del backend
  (S-4 del pedido: las referencias que devuelve no las resuelve su propio
  endpoint). Cuando lo arreglen, es cambiar el `AddressField` y nada más.
- **Cuando lo que se guarda no es lo que se escribe, se anuncia antes.** En el
  ajuste de una cuota el propietario escribe el importe final que quiere cobrar,
  pero el backend guarda la diferencia contra el total vigente. El diálogo dice,
  mientras se escribe, cuánto es esa diferencia y si queda como descuento o como
  recargo. También muestra el importe base y los ajustes ya cargados: sin eso, un
  importe final calculado sobre un total que ya venía ajustado sorprende.
- **Un plazo se dice en fechas, no en meses.** El detalle de contrato muestra
  «del 01/03/2025 al 29/02/2028», no «36 meses». El backend reportó que
  `termMonths` queda un mes corto en todo contrato renegociado —el corte del
  `schema-change` cae el día de vencimiento, así que el sucesor arranca a mitad
  de mes—. La facturación es correcta; el número del plazo, no. Y las fechas son
  además lo que el propietario reconoce de su contrato en papel.
- **Una vigencia que no se puede sostener no se afirma.** El detalle de contrato
  dejó de decir «Activo hasta que finalice este contrato» sobre el enlace del
  inquilino: hoy el token vence a fin de mes (S-1) y el endpoint devuelve sólo la
  URL, sin fecha. Cuando S-1 se resuelva y el enlace sea durable, se puede volver
  a afirmar con verdad.
- **Un total desconocido no se muestra como cero.** Inicio lo aplica a la
  proyección del mes siguiente: si ningún contrato tiene pre-cuota todavía
  —cartera enteramente por índice, o el job que las genera sin correr—, la
  tarjeta explica que los importes dependen de un índice sin publicar en vez de
  mostrar «$ 0», que se leería como «no va a cobrar nada». Y un bloque que
  depende de un dato que falla se cae solo: si `/pre-invoices` no responde, la
  tarjeta no se muestra y el resto del panel sí.
- **Un dato que el backend no manda no se reemplaza por su valor por defecto.**
  Propiedades lo aplica a `activeContract`: si la clave llega en `null`, la
  propiedad no tiene contrato y el chip dice «Sin alquilar»; si no llega —un
  build anterior a la rama de integración— se omiten los chips **y el filtro por
  contrato**, porque contar todo como libre sería afirmar algo falso, no callar
  algo que falta. La diferencia entre `null` y ausente es la que sostiene la
  distinción, y por eso el tipo la conserva.
- **La cuenta ya sale de la sesión.** Desde el 16/09/2026 el saludo de Inicio, la
  tarjeta Cuenta de Configuración y la barra lateral nombran a quien está
  logueado: `auth-context` verifica la sesión con `GET /users/me` —no con
  `/auth/me`, que devolvía sólo el correo y está anotado para borrarse del lado
  del backend— y guarda el `UserResponse` entero. En `/prototipo`, que corre sin
  sesión, sigue el titular de ejemplo: es la ruta que existe para mostrar las
  pantallas y a medio nombrar no las muestra.

---

## Pendientes

- [x] **Bug: el registro no podía funcionar.** `RegisterRequest` exige `taxId`
      (`@NotBlank @ValidTaxId`, y `User.taxId` es `nullable = false, unique`)
      y `/registro` no lo mandaba: devolvía 400 siempre. Resuelto el 30/08/2026
      agregando el campo al formulario. Ojo con el cruce: son **dos** CUIT
      distintos —el de `User`, que es el propietario dueño de la cuenta, y el
      de `Tenant`, que es el inquilino y ya lo pedía el asistente—. La
      validación con dígito verificador vive ahora en `src/lib/cuit.ts` y la
      usan los dos.
- [x] Corregir los métodos de `payments` y `tenantPortal` en
      `backend-client.ts`. Hecho el 07/09/2026 junto con Cobranzas.
- [x] Pasar al backend la lista de campos y cambios estructurales pedidos.
      Mandada y contestada: `docs/backend/respuesta-pedido-de-cambios.md`
      (17/09/2026).
- [x] Bajar el prototipo a componentes React (`OwnerWorkspace` +
      `CreationWizard`). Ojo: el port **aplanó espaciados por instancia** en
      una sola clase y perdió al menos un margen (los chips del paso «Plazo»
      quedaron pegados al contador). El HTML congelado tiene 11 márgenes
      inline que ninguna clase replica: revisarlos al portar lo que falta.
- [ ] **Qué límites tiene cambiar el importe de una cuota de un contrato
      vigente.** Hoy el propietario puede sumarle un recargo o un descuento a
      cualquier cuota mientras esté sin confirmar, sin tope y sin dejar rastro
      del motivo del lado del inquilino. El mecanismo está bien para lo que se
      pensó —punitorios, expensas, una quita pactada—, pero es plata que el
      inquilino tiene que pagar sobre un contrato ya firmado. Hay que trabajar
      qué se puede ajustar, con qué límite y qué ve el inquilino. Anotado el
      16/09/2026 para resolverlo aparte, no sobre la marcha.
- [x] **El inquilino ya recibe avisos de cuota.** Resuelto en
      `codex/frontend-integration-lots`: `InvoiceNotificationService` manda cuatro
      —cuota confirmada, por vencer, el día del vencimiento y vencida—, respeta
      las preferencias del propietario y registra los envíos para no repetirlos.
      El de cuota confirmada sale además al confirmar, sin esperar al job. Con eso
      se cumple la condición que habíamos puesto para soltar S-1.
- [ ] **El día que el backend pushee S-3, cambiar `fechaDeFin`**
      (`CreationWizard.tsx:220`). Hoy replica a propósito la convención vieja
      —`startDate + termMonths` sin restar el día— para no prometer una fecha
      distinta de la que quedaba guardada. Con S-3 esa decisión se da vuelta y
      el asistente pasaría a mostrar un día más que lo que el backend guarda.
      Es el único cambio de ellos que nos rompe algo en silencio; quedaron en
      avisar antes del deploy.
- [ ] **Cuando deployen, verificar la pantalla contra el backend real.** Los
      tipos y el cliente ya están al día con `codex/frontend-integration-lots`
      (`263576d`) y verificados contra esa rama corriendo local, pero `:8080`
      compartido sigue con el build viejo. Dos cosas que sólo se ven probando y
      que ya están contempladas: `period` va como fecha completa
      (`2026-08-01`, no `2026-08`, que da 400) y `activeContract` llega como
      `null` explícito, no ausente — la diferencia entre los dos es lo que deja
      distinguir «sin contrato» de «backend viejo».
- [ ] **Sacar las diez direcciones fijas** de `CreationWizard.tsx` y conectar
      `/address-lookup/autocomplete` y `/resolve`. S-4 ya está pusheado y
      verificado; el alta de propiedad ya guarda — sólo falta de dónde sale la
      dirección.
- [x] **Sacar «se puede revocar y regenerar»** de la tarjeta Acceso de pago del
      detalle de inquilino. Hecho en `completar-detalle-inquilino`: queda sólo
      «Copiar enlace», que pide el `GET` sin prometer nada que no tenga endpoint
      detrás. El backend había estimado la revocación en ~2 días contra ~0,5 del
      `GET`, contradice el diseño stateless del token, y su propio spec del
      portal ya la había dejado fuera de alcance.
- [x] **«Registrar pago» pide una foto del recibo.** Decidido el 17/09/2026
      (pregunta 3): el comprobante es obligatorio también para el propietario, y
      para un cobro en efectivo la salida es la foto del recibo que él mismo
      firma. El texto del diálogo tiene que pedir eso, no un comprobante
      bancario.
- [x] **En el detalle de contrato, mostrar fechas y no «X meses».** El backend
      encontró que `termMonths` queda un mes corto en todo contrato renegociado
      —el corte del `schema-change` es el día de vencimiento, así que el sucesor
      arranca a mitad de mes—. La facturación es correcta; el número del plazo,
      no.
- [ ] **Retirar `OwnersField` y el badge «Garante» de `TenantsField`.**
      Copropiedad (P2-1) y varios inquilinos por contrato (P2-2) quedaron fuera
      del MVP. Salen junto con los formularios viejos.
- [x] **Portal del inquilino construido.** `/tenant-portal`, fuera de
      `dashboard/` porque su sesión (`tenant_access_token`) no tiene nada que
      ver con la del propietario. Verificado de punta a punta contra el backend
      real: canje del token, listado, subida de comprobante, rechazo con motivo
      y nueva subida después. S-1 y S-2 confirmados en el mismo repaso — el
      token del enlace ya no tiene `exp` y `getForTenantAccess` sigue
      resolviendo después de terminar el contrato.
- [x] **«Cambiar condiciones a futuro» programado desde el detalle del contrato.**
      Usa `POST /contracts/{contractId}/schema-change` (backend `c791aeb`): manda
      `effectiveFrom` (primer día de un mes futuro) más las condiciones nuevas, y
      el contrato actual sigue vigente hasta ese mes. El sucesor nace `SCHEDULED`;
      el vigente lo apunta con `successorContractId`, así que **ese campo ya no
      significa «fue reemplazado»** salvo en un contrato `SUPERSEDED`. El detalle
      muestra el cambio programado y deja de ofrecer otro (el backend admite uno
      solo). Las acciones sobre ese cambio viven **dentro de su aviso** («Cambio
      programado desde…»), no en el encabezado, porque son del cambio y no del
      contrato: **«Editar»** (ALQ-221, movido ahí en ALQ-37) abre el mismo diálogo,
      precargado con el mes y las condiciones programadas —el alquiler exacto,
      centavos incluidos—, y guarda con
      `PUT /contracts/{contractId}/schema-change?scheduledId=…`, que reemplaza ese
      sucesor en el lugar (mismo id, sigue `SCHEDULED`); **«Cancelar cambio»** pide
      confirmación («Volver» `quiet` / «Cancelar cambio» `danger`) y llama a
      `DELETE /contracts/{contractId}/schema-change?scheduledId=…`. Las dos son
      `secondary` y chicas (regla 7: acciones de aviso) y se ofrecen sólo mientras
      el mes del cambio sea posterior al corriente (`programadoEditable`): desde el
      día 1 de ese mes el backend ya no deja tocarlo y el aviso se muestra sin
      acciones. El encabezado vuelve a ofrecer «Cambiar condiciones» sólo cuando no
      hay cambio programado. Si el backend responde
      `scheduled-schema-change-not-found` (otra pestaña lo canceló, o ya entró en
      vigencia), el diálogo se cierra, el detalle se recarga y un aviso lo explica.
      «Finalizar este contrato» avisa que el cambio programado también se descarta
      (lo hace el backend, en la misma transacción). El
      `/invoices/{id}/schema-change` viejo no se usa. **Verificado en vivo el
      28/09/2026**: programar un cambio deja el contrato vigente `ACTIVE` con
      `successorContractId` apuntando al `SCHEDULED`, y un segundo intento sobre
      el mismo contrato da 400 (`Contract already has a scheduled successor`),
      tal como esperaba el diseño.
- [ ] Sumar al manual de marca la regla de contraste de los semánticos sobre su
      propio tinte.
- [ ] Crear los tokens de radio, altura y anillo, y reemplazar los literales.
      Hoy el documento promete un contrato que el CSS no tiene (ver Tokens).
      El espaciado ya se hizo así y sirve de molde: escala sacada de los valores
      reales, migración sólo de coincidencias exactas, verificada contra el
      original. Cero cambio visual y la deuda queda a la vista.
- [ ] Bajar los 112 literales de espaciado, pantalla por pantalla, a medida que
      se haga la revisión visual (ver Espaciado). Los grandes de `.owner-content`
      no van a `--esp-*`: piden `--ancho-menu` y `--gutter-*` propios.
- [ ] Revisión visual del prototipo en navegador — nunca se hizo; toda la
      verificación hasta ahora fue estática y de lógica. La tabla de cobranzas ya
      se revisó en navegador (390 a 1728 px, menú expandido y colapsado); el
      apilado de `.owner-document` en 620 px entra acá: se escribió sin poder abrirlo.
- [ ] **Partir `OwnerWorkspace.tsx` en un componente por pantalla.** SonarCloud
      marca Complejidad Cognitiva 110 sobre 15 permitido en el componente
      completo (2206 líneas), más un sub-componente inline con 16 sobre 15.
      Anotado el 29/09/2026 al triar el Quality Gate de PR #10: se decidió
      arreglar ahí los ~47 code smells menores (accesibilidad de labels,
      `Readonly<Props>`, ternarios anidados fuera de este archivo, regexes con
      riesgo de backtracking) y dejar este split para encararlo aparte, con
      tiempo y sin apuro de PR. Plan: `Overview`, `PropertiesView`,
      `ContractsView`, `CollectionsView`, `TenantsView`, `SettingsView`, más los
      3 diálogos de detalle (`ContractDetail`, `TenantDetail`, el de
      propiedad) y los diálogos de acción, cada uno en su propio archivo. Hasta
      que se haga esto, tampoco tiene sentido tocar los ~10 ternarios anidados
      ni los nueve `role="group"`/`role="status"` que Sonar señala dentro de
      este mismo archivo (patrón consistente en filtros y avisos; usar
      `<fieldset>`/`<output>` ahí implica tocar layout y CSS) — mejor resolverlos
      como parte del split, no antes.

### El proceso de las pantallas que faltan

Desde el 28/09/2026 las pantallas que quedan se planifican con **OpenSpec**
(`openspec/changes/`). La primera es `conectar-pantalla-propiedades`.

La división, para que no se dupliquen: **este documento manda sobre las reglas**
—tokens, accesibilidad, comportamiento de los componentes, lo ya rechazado— y
OpenSpec lleva **las propuestas de cambio**: qué se construye ahora, con qué
criterios de aceptación y qué queda explícitamente afuera. Una regla que sale de
una propuesta se escribe acá cuando se archiva el cambio; una propuesta no
redefine una regla de acá.

---

### Desviaciones conocidas del sistema

Detectadas y **no** corregidas todavía, porque tocan también el escritorio:

- `.owner-document > span` no recibe el recuadro blanco de 38 px que la regla sí
  le da a `.owner-contract-callout > span` y `.owner-empty-callout > svg`. El
  ícono del PDF sale sin marco mientras sus hermanos lo tienen; parece omisión al
  escribir el selector, no decisión.
- El botón «Descargar» de `.owner-document` es `tone="quiet"` y está **solo en
  una fila**, contra la regla 7. El guardarraíl de CSS cubre `.owner-table` y
  `.owner-notices`, pero no `.owner-document`, así que ahí el quiet pasa y queda
  como texto flotando.
