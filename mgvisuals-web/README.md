# MG Visuals · Web de reservas de fotos

Web con reservas, prereservas con acceso anticipado, panel del creador, galería con descargas
y **correos automáticos por Gmail**:

1. El cliente rellena el formulario → recibe un correo "Hemos recibido tu reserva" (con las instrucciones de pago) y a ti te llega un aviso.
2. Tú marcas la reserva como **pagada** en el panel → el cliente recibe "Reserva confirmada".

## Qué necesitas (todo gratis para empezar)
- Una cuenta de **GitHub** (para subir el proyecto) o el programa `vercel` en tu ordenador.
- Una cuenta de **Vercel** (vercel.com).
- Una cuenta de **Gmail** con la verificación en 2 pasos activada.

## Paso 1 · Contraseña de aplicación de Gmail
1. Entra en tu cuenta de Google → **Seguridad** → activa la **Verificación en 2 pasos**.
2. Busca **Contraseñas de aplicaciones** (en el buscador de la cuenta de Google) y crea una con el nombre "MG Visuals".
3. Google te da una clave de 16 letras. Guárdala: es `GMAIL_APP_PASSWORD`.

## Paso 2 · Subir el proyecto a Vercel
Opción A (la más fácil): sube esta carpeta a un repositorio nuevo de GitHub → en Vercel pulsa **Add New → Project** → importa ese repositorio → **Deploy**. La primera vez no funcionará del todo: faltan los pasos 3 y 4.

Opción B: en una terminal, dentro de esta carpeta: `npm i -g vercel` y luego `vercel`.

## Paso 3 · Conectar el almacenamiento
En el panel de Vercel, dentro de tu proyecto → pestaña **Storage**:
1. **Create → Blob** (guarda las fotos). Conéctalo al proyecto.
2. **Marketplace → Upstash Redis** (plan Free; guarda campeonatos y reservas). Conéctalo al proyecto.

Vercel añade solo las variables de conexión.

## Paso 4 · Variables de entorno
Proyecto → **Settings → Environment Variables** (mira `.env.example`):

| Variable | Valor |
|---|---|
| `ADMIN_USER` | el usuario con el que entrarás al panel |
| `ADMIN_PASSWORD` | una contraseña larga y segura |
| `SESSION_SECRET` | texto aleatorio de 32 caracteres o más |
| `GMAIL_USER` | tu dirección de Gmail |
| `GMAIL_APP_PASSWORD` | la clave de 16 letras del paso 1 |
| `ADMIN_NOTIFY` | (opcional) correo donde recibir los avisos de reservas; si no, el mismo Gmail |

Después: **Deployments → ⋯ → Redeploy**.

## Paso 5 · Primer uso
1. Abre tu web → pie de página → **Acceso creador** → entra con tu usuario y contraseña.
2. En **Ajustes** pon tu email, tu Instagram y las **instrucciones de pago** (Bizum, transferencia…). Salen en el correo al cliente.
3. Crea un campeonato: nombre, fecha, estado, pruebas (botones rápidos 100 m, 400 m…), fases y precios.
4. Haz una reserva de prueba con tu propio correo y comprueba que llegan los dos correos.

## Páginas de la web
| Dirección | Qué es |
|---|---|
| `/` | Inicio: portada, campeonatos, tarifas y formulario de reserva |
| `/cuenta` | Cuenta del atleta: entrar, crear cuenta, sus reservas, sus datos y su categoría (se calcula con su fecha de nacimiento) |
| `/admin` | Acceso y panel del creador |
| `/fotos` | Mis fotos: lista de campeonatos con fotos abiertas (para todo el mundo) |
| `/campeonato/<id>` | Galería de un campeonato: el cliente escribe la contraseña y busca sus fotos; el creador sube fotos, crea la contraseña y envía los avisos |

En el panel del creador, cada campeonato tiene un botón **Galería**: abre su página y su dirección se puede copiar y mandar a los atletas.
Las direcciones se configuran en `vercel.json`; no lo borres.

## Collage de la portada
El fondo de la portada es un collage con las fotos de `public/img/` (m01.jpg … m17.jpg). Para cambiar una foto, sustituye ese archivo por otra con el mismo nombre (mejor unos 480 px de alto y menos de 100 KB). La lista y el orden están en `public/mosaico.js`.

## Pago con tarjeta (Stripe)
Es opcional. Si no configuras Stripe, la web sigue funcionando con el pago manual (Bizum, transferencia…) y tú marcas "pagada" en el panel.

**Cómo funciona:** al pulsar **Reservar y pagar**, el cliente va **directamente** a la página de pago segura de Stripe (en español), sin pasar por el justificante. Si cierra la ventana de pago, la reserva queda pendiente y puede pagar después con el enlace del correo o desde Mi cuenta. En las prereservas no hay pago. Cuando paga, Stripe avisa a tu web, la reserva pasa **sola** a "pagada" y el cliente recibe el correo "Reserva confirmada". El mismo enlace de pago va en el correo "Hemos recibido tu reserva" y en **Mi cuenta** mientras la reserva esté pendiente. El cliente nunca escribe su tarjeta en tu web: lo hace en Stripe.

**Configuración (primero en modo de pruebas):**
1. Crea tu cuenta en stripe.com y, en el panel, deja activado el **modo de pruebas**.
2. **Desarrolladores → Claves de API:** copia la **Clave secreta** (`sk_test_…`). Es `STRIPE_SECRET_KEY`.
3. Ya con la web desplegada, ve a **Desarrolladores → Webhooks → Añadir endpoint**:
   - URL: `https://TU-WEB/api/stripe-webhook`
   - Eventos: `checkout.session.completed` y `checkout.session.async_payment_succeeded`
4. Al crearlo, Stripe muestra el **Secreto de firma** (`whsec_…`). Es `STRIPE_WEBHOOK_SECRET`.
5. En Vercel → Settings → Environment Variables, añade las dos variables y haz **Redeploy**.
6. Prueba una reserva y paga con la tarjeta de pruebas `4242 4242 4242 4242` (cualquier fecha futura y CVC). La reserva debe pasar a pagada y llegar el correo.
7. Para cobrar de verdad: completa la **activación de la cuenta** en Stripe (datos del negocio y cuenta bancaria), cambia al **modo real** y repite los pasos 2 a 5 con las claves reales (`sk_live_…` y un webhook nuevo en modo real).

**Detalles:**
- Seguridad: la web comprueba la firma de cada aviso de Stripe, el importe y la moneda antes de marcar nada como pagado. Si el importe no coincide, la reserva NO se marca pagada y el panel muestra un aviso.
- Si una reserva se paga por otra vía (Bizum…), sigues marcándola a mano con **Marcar pagada**.
- Una reserva sin pagar sigue ocupando su plaza. Revisa de vez en cuando las pendientes del panel.
- Stripe cobra una comisión por cada pago; consulta sus tarifas actuales en stripe.com.
- Stripe te pedirá datos de tu negocio y que tu web tenga condiciones de venta y política de devoluciones. Estos textos los tienes que redactar tú.

## Fotos en Cloudflare R2 + búsqueda por selfie y dorsal
Es opcional. Sin estas claves, la web funciona igual, pero no habrá entrega de fotos desde la web.

**Cómo funciona**
- **Creador:** en la página del campeonato (`/campeonato/<id>`, botón **Galería** del panel) hay un apartado **Fotos del campeonato**. Seleccionas **todas las fotos del campeonato de una vez, sin clasificarlas**, y pulsas **Subir y procesar**. Las fotos van directamente de tu navegador a R2 (hasta 40 MB cada una). Después se procesan: se crea una miniatura, se leen los **dorsales** con Claude y, si lo activas, se indexan las **caras** con AWS Rekognition. Deja la pestaña abierta mientras procesa; si la cierras, vuelve y pulsa **Procesar pendientes**.
- **Contraseña de las fotos:** en esa misma página, tú creas (o generas) la contraseña de cada campeonato. Hasta que no la crees, las fotos no se pueden ver. Si la cambias, quien ya había entrado tendrá que escribir la nueva; si pulsas **Cerrar la galería**, nadie podrá entrar.
- **Avisar a los clientes:** el botón **Enviar correo a los clientes** envía un correo con el enlace de la galería y la contraseña a los clientes con **reserva pagada** de ese campeonato (un solo correo con copia oculta). **Solo se envía cuando tú lo pulsas**, y puedes pulsarlo todas las veces que quieras (por ejemplo, una vez por cada día de competición, con un mensaje opcional como «Ya están las fotos del sábado»). Verás el historial de envíos.
- **Cualquier persona, con o sin cuenta:** en el menú **Mis fotos** (o desde la tarjeta del campeonato) elige el campeonato, escribe la contraseña que le enviaste y busca sus fotos **por su cara (selfie) y por su dorsal a la vez**. El dorsal lo escribe ella; tú no tienes que poner ninguno. Cada foto indica **en qué coincide**: por cara, por dorsal o por las dos. Puede descargar cada foto o **todas en un ZIP**. Sus resultados se guardan 90 días en su navegador, sin repetir la selfie.
- **Reglas de privacidad que aplica la web:**
  - Quien entra con la contraseña recibe **todas las fotos del campeonato en las que aparece** (por cara o por dorsal). Como no hay cuenta ni reserva de por medio, **la contraseña es lo que controla quién puede ver las fotos**: envíala solo a quien haya pagado.
  - La **selfie nunca se guarda**: se envía a Rekognition solo para buscar y se descarta.
  - El bucket de R2 es **privado**. Las fotos se sirven con enlaces temporales que solo se generan para quien tiene permiso.
  - El **dorsal** lo escribe cada persona y se usa al momento, sin que nadie lo verifique. Cualquiera con la contraseña podría escribir el dorsal de otra persona y ver sus fotos; por eso la contraseña es solo para clientes. Hay un máximo de búsquedas por hora y sesión.
  - El creador puede **eliminar fotos** (se borran también sus datos faciales) y **eliminar todos los datos faciales** de un campeonato con un botón.

**Configuración**
1. **R2:** en Cloudflare → R2 → *Create bucket* (déjalo **privado**, sin acceso público). Luego *Manage R2 API Tokens* → crear token con permiso de lectura y escritura sobre ese bucket. Anota el *Account ID*, el *Access Key ID* y el *Secret Access Key*.
2. **CORS del bucket** (necesario para subir y descargar desde tu web): bucket → *Settings* → *CORS Policy*:
   ```json
   [{"AllowedOrigins":["https://TU-WEB"],"AllowedMethods":["GET","PUT","HEAD"],"AllowedHeaders":["*"],"ExposeHeaders":["ETag"],"MaxAgeSeconds":3600}]
   ```
3. **AWS Rekognition:** en AWS → IAM → crear un usuario con una clave de acceso y permisos `rekognition:CreateCollection`, `rekognition:IndexFaces`, `rekognition:SearchFacesByImage`, `rekognition:DeleteFaces` y `rekognition:DeleteCollection`. Usa una región de la UE (por ejemplo `eu-west-1`, Irlanda).
4. **Anthropic:** en console.anthropic.com → *API keys* → crear una clave.
5. **Variables de entorno** en Vercel (y *Redeploy*):

| Variable | Valor |
|---|---|
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | los datos de R2 |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION` | los de AWS (activan la búsqueda por selfie) |
| `ANTHROPIC_API_KEY` | la clave de Anthropic (activa la lectura de dorsales) |
| `FACE_THRESHOLD` | (opcional) similitud mínima de cara, por defecto 92 |
| `BIB_MODEL` | (opcional) modelo de Claude para leer dorsales, por defecto `claude-haiku-5-5` |

6. En el panel, en la galería de un campeonato, activa el **reconocimiento facial** (casilla de confirmación) **antes** de subir las fotos, para que se indexen al procesarlas.

**Costes:** R2 cobra el almacenamiento (sin cargos por descarga); Rekognition cobra por cada foto indexada y por cada búsqueda; Claude cobra por cada foto leída. Consulta las tarifas actuales de cada servicio y haz una prueba pequeña antes de subir miles de fotos.

**Importante (protección de datos):**
- El reconocimiento facial es un tratamiento de **datos biométricos**, una categoría especial del RGPD. Necesitas una base legal válida (normalmente consentimiento explícito), informar en tu política de privacidad, y valorar una evaluación de impacto. Si hay **menores** (SUB 16), hace falta la autorización de sus tutores. Revisa también las condiciones con los organizadores de cada campeonato.
- Las fotos se envían a AWS (caras) y a Anthropic (lectura de dorsales), que actúan como proveedores de tratamiento: inclúyelos en tu política de privacidad.
- Pide asesoramiento a un abogado o delegado de protección de datos antes de activar el reconocimiento facial con público real. Esto no es asesoramiento legal.
- La web activa el reconocimiento facial **solo si el creador lo confirma** en cada campeonato, y permite borrar todos los datos faciales cuando termine el plazo que decidas.

**Limitaciones:** el reconocimiento facial no es perfecto (puede fallar o confundir a personas parecidas), por eso conviene que el cliente también escriba su dorsal. La lectura de dorsales con IA tampoco es infalible: un dorsal tapado o de lado puede no leerse. El ZIP se crea en el navegador del cliente: con cientos de fotos grandes puede tardar y conviene usar Wi-Fi.

## Cómo está organizado el panel de creador
Al entrar en **Acceso creador** hay cuatro pestañas arriba (el botón «Cerrar sesión» queda siempre visible):

| Pestaña | Qué hay dentro |
|---|---|
| **Estadísticas** (se abre por defecto) | Cifras de reservas, ingresos y descuentos, gráficos y resumen por código y por cuentas, con filtros por campeonato y periodo |
| **Campeonatos** | Lista de campeonatos (editar, eliminar, galería de fotos y botón de recordatorio a prereservas), formulario para crear o editar un campeonato, lista de **reservas** (filtros, marcar como pagada, eliminar) y exportación a CSV |
| **Códigos** | Códigos de descuento para clubes: lista y formulario |
| **Ajustes** | Email de contacto, Instagram, instrucciones de pago, gastos de gestión y categorías por año de nacimiento |

La dirección recuerda en qué pestaña estás (`/admin#codigos`, `/admin#ajustes`, `/admin#campeonatos`, `/admin#estadisticas`), así que al recargar la página vuelves al mismo sitio y puedes guardar un enlace directo a cada una.

## Códigos de descuento para clubes
En **Acceso creador → pestaña Códigos** creas un código para cada club y se lo das a sus socios. Al reservar, el cliente lo escribe en el campo «Código de descuento (opcional)», pulsa **Aplicar** y ve al momento el desglose: *Precio 15,00 € − descuento CLUBAB 1,50 € + gastos de gestión 0,46 € = Total 13,96 €*.

Cada código tiene: el **código** (letras, números, guion; lo escriben sin importar mayúsculas), el **club** o descripción, el **descuento** (porcentaje o importe fijo), los **campeonatos** donde vale (ninguno marcado = todos), una **fecha de caducidad** opcional, un **máximo de usos** opcional y un interruptor de **activo**. Con **Generar** se propone uno a partir del nombre del club.

- **Un código por reserva**, no se acumulan. En las prereservas no se pueden usar (todavía no hay pago).
- El descuento se aplica **antes de los gastos de gestión**: si los tienes activados, siguen calculándose sobre el precio ya rebajado, así que sigues cobrando exactamente lo que queda tras el descuento.
- El descuento **nunca supera el precio**. Si un código deja la reserva en **0 €**, queda **confirmada sin pago** (el cliente recibe directamente el correo de confirmación y no pasa por Stripe).
- Stripe no permite cobrar menos de **0,50 €**: si un código dejara el importe entre 0,01 € y 0,49 €, la web lo rechaza con un mensaje claro y no se gasta plaza.
- **Los usos se cuentan con las reservas**: si borras una reserva hecha con un código, ese uso se libera. Si borras el código, las reservas que ya lo usaron se conservan.
- **Seguridad:** los códigos nunca aparecen en la web pública. Tras 10 códigos incorrectos seguidos, esa conexión queda bloqueada unos 15 minutos para que nadie pueda adivinarlos. Usa códigos largos o poco obvios si quieres evitar que circulen fuera del club.
- En los correos, el PDF, «Mi cuenta» y el CSV de reservas aparece el código y el descuento (el CSV trae las columnas `precio_lista`, `descuento` y `codigo_descuento`).
- Consulta con tu gestor cómo anotar los descuentos en tu facturación.

## Estadísticas en el panel
En la pestaña **Estadísticas** (la que se abre al entrar) hay un resumen que se actualiza solo. Puedes filtrarlo por **campeonato** y por **periodo** (todo, 30 o 7 días):

- **Reservas** (pagadas y pendientes), **ingresos cobrados** (tu parte, sin gastos de gestión), **cobrado a clientes** (con gastos de gestión), **gastos de gestión**, **descuentos concedidos**, **pendiente de cobro** y **ticket medio**.
- **Prereservas** y cuántas se han convertido en reserva.
- Gráfico de **reservas por día**, **pruebas más reservadas**, **packs elegidos** y reparto por **sexo**.
- Resumen **por código de descuento**: reservas, euros descontados y euros cobrados con cada club.
- **Cuentas de atletas**: total, verificadas, con avisos activados y reparto por categoría (solo cifras: el panel no muestra datos personales de las cuentas).

Las cifras de dinero salen de las reservas guardadas: «cobrado» cuenta las que están en estado **pagada**. Si marcas una reserva como pagada a mano (Bizum o transferencia), entra en las estadísticas.

## Recordatorio de acceso anticipado a quien hizo prereserva
Cuando llega la hora en la que quien hizo una **prereserva** ya puede reservar (**1 día antes** de la apertura general), la web le manda **un correo** diciéndolo, con un **enlace directo** al formulario de reserva de ese campeonato (`https://tuweb.com/?reservar=<campeonato>#reservas`). Detalles:

- Cada persona lo recibe **una sola vez** por apertura. Si cambias la hora de apertura del campeonato, se vuelve a avisar con la hora nueva.
- **No** se avisa a quien ya había hecho su reserva de ese campeonato.
- El enlace funciona desde cualquier dispositivo, pero **no da acceso por sí solo**: al reservar, el servidor comprueba que el correo escrito es el de una prereserva. Por eso el correo recuerda usar el mismo correo.
- Si el aviso llega cuando ya han abierto las reservas para todos, el correo lo dice así. Pasadas 24 horas desde la apertura, ya no se envía.
- Se envían en grupos de 40 con copia oculta (Gmail permite unos 500 destinatarios al día).

**Cómo se lanza el aviso: a mano (no hay que configurar nada)**

Entra en **Acceso creador → pestaña Campeonatos**. Cada campeonato en «Abren pronto» con hora de apertura tiene un botón de recordatorio:

- **Antes de la hora:** sale desactivado y dice desde cuándo podrás usarlo (1 día antes de la apertura): «Recordatorio: desde el 25 dic, 17:00». Se activa solo cuando llega, sin recargar la página.
- **Cuando llega la hora:** pone «Avisar a N prereservas» (descuenta a quien ya hizo su reserva). Púlsalo **dos veces** (la primera pide confirmación) y se envía el correo a esas personas.
- **Después:** queda desactivado («nadie pendiente») para que no se avise dos veces. Si alguien hace una prereserva más tarde, el botón vuelve a activarse con esa persona.
- Funciona igual en el plan gratuito de Vercel: no necesita nada más.

Lo único que tienes que hacer es acordarte de pulsarlo **a la hora en que empieza el acceso anticipado** (el botón te dice cuál es). Si lo pulsas más tarde, el aviso llega tarde, pero sigue sirviendo hasta 24 horas después de la apertura general.

**Opcional: que se envíe solo.** Si algún día no quieres acordarte, hay que llamar cada 5 minutos a `/api/recordatorios`. Pasos: (1) en Vercel crea la variable **`CRON_SECRET`** con una clave larga (mínimo 16 caracteres) y vuelve a desplegar; (2) elige una forma de llamarlo:
- **Vercel Pro:** añade a `vercel.json` `"crons": [{ "path": "/api/recordatorios", "schedule": "*/5 * * * *" }]`. **No lo pongas en el plan gratuito (Hobby):** según la documentación de Vercel solo admite tareas una vez al día y el despliegue falla si pides más frecuencia.
- **Servicio gratuito (vale con cualquier plan):** por ejemplo **cron-job.org**, con la dirección `https://tuweb.com/api/recordatorios`, repetición cada 5 minutos y la cabecera `Authorization` con el valor `Bearer TU_CLAVE`.

Para ver a cuántas personas se avisaría sin enviar nada, entra como creador y abre `https://tuweb.com/api/recordatorios?dry=1`.

## Textos legales (Términos y Condiciones y Política de Privacidad)
Hay dos páginas listas: **`/terminos`** y **`/privacidad`** (archivos `public/terminos.html` y `public/privacidad.html`). Se enlazan desde las casillas de aceptación del formulario de reserva y del alta de cuenta, y desde el pie de la web. Están redactadas según cómo funciona esta web (reservas, pago con Stripe, cuentas con fecha de nacimiento, galería con contraseña…).

**Para completarlas** abre **`public/legal.js`** y cambia los datos de la parte de arriba: tu nombre, NIF, domicilio y correo (obligatorios), y opcionalmente teléfono e Instagram. Se rellenan solos en las dos páginas. Mientras quede algo sin completar (empieza por «COMPLETAR»), las páginas muestran un aviso rojo y los huecos resaltados en amarillo, para que no se publique a medias.

**Decisiones que tomas tú en ese mismo archivo** (los valores que vienen son solo un punto de partida): hasta cuántos días antes se puede cancelar con devolución (`cancelacionDias`, 7), plazo de entrega de las fotos (`entregaDias`, 30), meses que estará disponible la galería (`galeriaMeses`, 12) y la frase sobre el IVA (`iva`). Son compromisos que adquieres con tus clientes: cámbialos por lo que de verdad vas a cumplir.

**Funciones que se explican según los interruptores** (`galeria`, `ia`, `facial`): deja en `true` solo las que usas. **`facial` viene en `false`** a propósito: el reconocimiento facial trata datos biométricos y necesita revisión legal antes de activarlo con público real; no lo actives sin ella.

**Revísalos con un profesional**, sobre todo: (1) la exclusión del derecho de desistimiento para servicios con fecha concreta, (2) los plazos de conservación y (3) la lista de proveedores, que debe reflejar los que de verdad uses. Si cambias de proveedor (por ejemplo, si añades analítica o publicidad), actualiza los textos y, si usas cookies no técnicas, añade un aviso de cookies.

Dos cambios de comportamiento para cumplir el RGPD: la casilla de **avisos por correo ya no viene marcada de serie** (el consentimiento debe ser una acción del usuario) y la casilla de aceptar los términos de la reserva **ya no incluye el envío de comunicaciones comerciales**.

## Categorías por año de nacimiento
Las categorías las defines tú en **Acceso creador → Ajustes → Categorías por año de nacimiento**: para cada una pones el **nombre** y los años de nacimiento que abarca (**desde** y **hasta**, ambos incluidos; vacío = sin límite). Puedes añadir, quitar y renombrar las que quieras. Si un año encaja en dos categorías, gana la primera de la lista. Al instalar la web vienen cuatro de ejemplo (SUB 16 desde 2011, SUB 20 de 2007 a 2010, SUB 23 de 2004 a 2006 y Absoluta hasta 2003): **revísalas y ajústalas a tu temporada**.

- **Al crear la cuenta**, el atleta escribe su **fecha de nacimiento** y la web le muestra su categoría al momento. No la elige él.
- **La categoría no se guarda: se calcula** siempre con su fecha de nacimiento y las categorías actuales. Por eso, **si cambias los años (o añades o quitas categorías), la categoría de todos los atletas se actualiza sola**, sin que nadie tenga que hacer nada. Si borras una categoría, quien solo encajaba ahí se queda sin categoría hasta que añadas otra que lo cubra.
- **Avisos de campeonatos:** al crear un campeonato marcas sus categorías (las casillas salen de tu lista) y el aviso llega a los atletas que tienen esa categoría **en ese momento**.
- **Cuentas antiguas** (creadas antes de este cambio, sin fecha de nacimiento): conservan la categoría que eligieron hasta que añadan su fecha en «Mis datos».
- **Menores de 14 años:** si la fecha indica menos de 14 años, la cuenta debe crearla su padre, madre o tutor, y se pide marcar una casilla. Aun así, estás guardando la fecha de nacimiento de menores: actualiza tu política de privacidad y consúltalo con tu gestor o abogado.

## Gastos de gestión de la reserva (opcional)
En **Acceso creador → Ajustes** puedes activar unos **gastos de gestión de la reserva** para que, tras la comisión de Stripe, te llegue el precio que has puesto. Pones un **porcentaje** y un **importe fijo** (por ejemplo 1,5 % + 0,25 €: consulta tu comisión real en tu cuenta de Stripe) y el panel te enseña un ejemplo en vivo.

- **Cómo se ve:** en **Tarifas** sigue saliendo el precio (15 €) con un aviso de que se añaden gastos de gestión. En el **formulario**, al elegir el pack o las pruebas, el cliente ve el desglose: «Precio 15,00 € + gastos de gestión de la reserva 0,49 € = Total 15,49 €». Después aparece igual en Stripe (como un concepto aparte), en los correos y en el PDF.
- **Se aplica a todas las reservas, sea cual sea el método de pago** (tarjeta, Bizum o transferencia). Es a propósito: en España no se puede cobrar más por pagar con tarjeta (artículo 35.3 del Real Decreto-ley 19/2018), y un cargo que solo aparece al pagar con tarjeta se considera recargo aunque se llame «gastos de gestión». No lo limites a Stripe.
- **Las prereservas no pagan nada.** El importe lo calcula siempre el servidor; no se puede manipular desde el navegador.
- La comisión real de Stripe cambia según el tipo y el origen de la tarjeta, así que el cálculo es una aproximación con la tarifa que tú indiques.
- Consulta con tu gestor cómo repercute el IVA en este importe y si te conviene este modelo. Esto no es asesoramiento legal.

## SEO (posicionamiento en Google)
- **`public/robots.txt`:** permite rastrear la web y bloquea `/api/`, `/admin` y `/cuenta`. Indica dónde está el sitemap.
- **`public/sitemap.xml`:** estático, solo con la portada (`https://mgvisualsmedia.com/`). No incluye `/fotos`, `/cuenta`, `/admin`, `/campeonato/…` ni nada con datos de usuarios. Si algún día añades páginas públicas nuevas con contenido propio, añádelas aquí y actualiza la fecha `lastmod`.
- **`public/index.html` (solo el `<head>`):** título, meta description, canonical, `robots: index, follow`, Open Graph y Twitter Card. La imagen para compartir es `public/og-image.jpg` (1200×630).
- **Icono de la web (favicon):** `public/favicon.ico` (16, 32 y 48 px), `public/favicon-48x48.png` (el tamaño que pide Google para mostrarlo en los resultados) y `public/apple-touch-icon.png` (180 px, para el iPhone/iPad al guardar la web en la pantalla de inicio). Es tu logo **MG VISUALS** en blanco sobre fondo negro, con «MG» arriba y «VISUALS» debajo para que el nombre se lea incluso en tamaño pequeño. Para cambiarlo, sustituye esos tres archivos por otros con el mismo nombre.
- **`vercel.json` (`headers`):** `/admin`, `/cuenta`, `/campeonato/…` y `/api/…` llevan la cabecera `X-Robots-Tag: noindex, nofollow`, así que Google no los indexa. `/campeonato/` no se bloquea en `robots.txt` a propósito, para que Google pueda leer su `noindex`.
- **Después de desplegar:** abre `/robots.txt` y `/sitemap.xml`; en Google Search Console añade el sitemap en *Sitemaps* y usa *Inspección de URLs* con la portada; para comprobar cómo se ve al compartir, usa el Depurador de Facebook (Sharing Debugger) o el Post Inspector de LinkedIn. Para ver las cabeceras: `curl -I https://mgvisualsmedia.com/admin`.
- Mantén la variable `SITE_URL=https://mgvisualsmedia.com` en Vercel, para que los enlaces de los correos usen el mismo dominio.

## Cómo funciona cada cosa
- **Plazas:** cada reserva descuenta una plaza de la fase actual. Cuando se agotan las plazas de todos los tipos de esa fase, pasa sola a la siguiente (el precio sube). Si solo se agota un tipo (individuales o combinadas), esa opción da "plazas agotadas" hasta que subas la fase a mano.
- **Abren pronto:** pones la fecha y hora de apertura. Hay cuenta atrás y prereserva (sin pago). Quien prereserva puede reservar **1 día antes**; el servidor lo comprueba por su email.
- **Reservas:** en el panel, filtra por campeonato, prueba o estado. **Marcar pagada** envía el correo de confirmación. Se puede exportar a CSV.
- **Entrega de fotos:** con R2 configurado, mediante la contraseña de cada campeonato y el botón de aviso por correo (ver la sección de fotos más abajo). El enlace de Google Fotos por reserva ya no existe.
- **Cuentas de atletas:** se crean en `/cuenta` con nombre, email, **fecha de nacimiento** y datos de contacto; la categoría se asigna sola (ver «Categorías por año de nacimiento»). Para que nadie pueda usar el correo de otra persona, el atleta recibe un correo y, al abrir el enlace, **elige su contraseña** (mínimo 8 caracteres; se guarda cifrada). Después puede:
  - Ver **todas sus reservas y prereservas**, incluidas las que hizo antes de registrarse con ese mismo correo, y descargar el justificante en PDF.
  - **Modificar sus datos** (si corrige la fecha de nacimiento, su categoría se recalcula), cambiar la contraseña o eliminar la cuenta.
  - Recuperar la contraseña con un enlace por correo ("He olvidado mi contraseña").
  - Reservar **sin cuenta**: no es obligatoria. Con la sesión iniciada, el formulario sale rellenado.
- **Avisos por categoría:** al crear un campeonato en el panel, marca sus categorías y deja activada la casilla "Avisar por correo". Se envía un correo (con copia oculta) a los atletas verificados de esas categorías que tengan los avisos activados: si el campeonato está en "Abren pronto", les dice cuándo abren las reservas y que ya pueden prereservar y entrar 1 día antes; si ya está abierto, que ya pueden reservar. En cada correo hay un enlace a su cuenta para desactivar los avisos. Al editar un campeonato, la casilla viene desmarcada para no avisar dos veces.

## Importante
- **Plan de Vercel:** el plan gratuito (Hobby) es solo para uso personal y no comercial. Si vas a cobrar por las fotos, revisa las condiciones de Vercel; probablemente necesites el plan Pro.
- **Gmail:** permite unos 500 destinatarios al día desde una cuenta normal; cada destinatario de un aviso cuenta. Si tienes muchos atletas, ten en cuenta este límite.
- **Variable opcional `SITE_URL`:** la dirección de tu web (por ejemplo `https://tuweb.vercel.app`). Se usa en los enlaces de los correos; si no la pones, se detecta sola.
- **Cobro:** con Stripe configurado se cobra con tarjeta de forma automática; sin Stripe, el pago es manual (Bizum, transferencia…).
- **Textos legales:** ya hay unos borradores en `/terminos` y `/privacidad` (ver «Textos legales»). Son una plantilla adaptada a esta web, no asesoramiento legal: hazlos revisar por tu gestor o un abogado antes de usarlos con clientes reales.
- **Seguridad:** cambia la contraseña si sospechas que alguien la conoce. Tras 8 intentos fallidos el acceso se bloquea 15 minutos.

## Estructura
```
vercel.json         Direcciones de las subpáginas
public/index.html   La web (diseño y lógica de todas las páginas)
public/robots.txt   Reglas para buscadores
public/sitemap.xml  Mapa del sitio (solo páginas públicas)
public/og-image.jpg Imagen al compartir en redes (Open Graph)
public/shim.js      Conecta la web con la API
public/mosaico.js   Collage de fotos de fondo de la portada
public/img/         Las 17 fotos del collage (m01.jpg … m17.jpg)
api/reservar.js     Crea reservas y prereservas, descuenta plazas, envía correos
api/admin.js        Acciones del creador (campeonatos, reservas, pagos, fotos, ajustes)
api/login.js        Entrada y salida del creador
api/cuenta.js       Cuentas de atletas: registro, login, datos, contraseña y reservas
api/pagar.js        Abre el pago de una reserva en Stripe
api/stripe-webhook.js  Recibe el aviso de Stripe y marca la reserva como pagada
api/public.js       Datos públicos (campeonatos, galería, ajustes)
api/galeria.js      Fotos: subida a R2, procesado con IA, búsqueda por selfie/dorsal y descarga
lib/                Base de datos, sesiones, usuarios, correos, R2, Rekognition, lectura de dorsales
public/fotos.js     Subida del creador y buscador "mis fotos" del cliente (con ZIP)
```

## Marcar una prueba como completa

En el panel de creador → **Campeonatos**, debajo de cada campeonato aparecen sus pruebas como botones. Pulsa una para marcarla **COMPLETA** (nadie podrá reservarla más; el resto de pruebas siguen abiertas). Vuelve a pulsar para reabrirla. No hay límites que configurar.

- En la web la prueba aparece desactivada con "· Completa".
- **Combinadas** sigue disponible aunque haya pruebas completas. También tiene su propio botón para marcarlo completo.
- Se comprueba también en el servidor (`api/reservar.js`), así que no se puede saltar. Editar el campeonato no borra los bloqueos.

## Orden de los campeonatos

Se ordenan por fecha: primero el más próximo, luego los que no tienen fecha y al final los ya pasados. La fecha se pone en el campo **Fecha del campeonato** del formulario; si está vacío, se intenta leer del texto "Fecha y lugar" (por ejemplo "24 de octubre").

## Eliminar un campeonato

Al eliminar un campeonato se borra también todo lo suyo: las fotos y miniaturas de Cloudflare R2, las caras de AWS Rekognition y los registros de la galería. Las fotos de otros campeonatos no se tocan. Si hay tantas fotos que no da tiempo en una pasada, o R2 falla, **el campeonato no se elimina** y aparece un aviso: vuelve a pulsar **Eliminar** para continuar donde se quedó.

## Fecha y lugar de un campeonato

En el formulario del campeonato hay dos campos: **Lugar** (texto libre, por ejemplo «Pabellón Central, Albacete») y **Fecha del campeonato** (calendario). En la web, en las tarjetas, en la cabecera de reservas, en la galería y en los correos se muestran juntos: «14 de mayo de 2027 · Pabellón Central, Albacete». La fecha también ordena los campeonatos (el más próximo primero).
