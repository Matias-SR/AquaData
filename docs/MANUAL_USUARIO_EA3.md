---
title: "AquaData · Manual de usuario"
subtitle: "Plataforma de reclutamiento y evaluación psicolaboral · AquaChile"
lang: es
---

# 1. Qué es AquaData

AquaData reúne en una sola aplicación todo el proceso de selección de AquaChile: publicar ofertas, recibir postulaciones con CV, pedir la evaluación psicolaboral, agendar la entrevista, redactar el informe y seguir los indicadores.

| Quién | Dónde entra | Qué hace |
|---|---|---|
| **Postulante** (público) | `/empleos`, sin cuenta | Busca ofertas, revisa el detalle y postula adjuntando su CV |
| **Analista de Reclutamiento** | `/login` | Publica ofertas, revisa postulaciones y CV, usa la IA como apoyo, registra candidatos, crea solicitudes y confirma la recepción de informes |
| **Profesional Evaluador** | `/login` | Ve solo sus solicitudes, agenda y registra entrevistas, y redacta y envía el informe |
| **Jefatura** | `/login` | Supervisa indicadores, administra ofertas y usuarios, y exporta el listado a CSV |

> Todos los datos de este manual son **ficticios**. Las credenciales de prueba se entregan en el informe de pruebas.

# 2. Portal público de empleos

## 2.1 Buscar y filtrar ofertas

1. Entra a **`/empleos`** (o al enlace *Ver ofertas laborales de AquaChile* de la pantalla de ingreso).
2. Escribe un cargo, palabra clave o ubicación y presiona **Buscar**.
3. Filtra por **categoría** (familia de cargo) y por **modalidad** (Presencial, Híbrida o Remota). La lista se actualiza sola.
4. Cada tarjeta muestra el cargo, la ubicación, la fecha de publicación, la renta y los cupos.

![Portal público de ofertas](../Evidencia%20fotografica/Tercer%20Avance/01-portal.png)

![Filtro por categoría](../Evidencia%20fotografica/Tercer%20Avance/02-portal-filtro.png)

## 2.2 Ver el detalle

Presiona **Ver detalle** para leer la descripción, las funciones principales, los requisitos, los beneficios, la renta, los cupos, la modalidad y la ubicación. El botón **Postular** está siempre visible a la derecha.

![Detalle de una oferta](../Evidencia%20fotografica/Tercer%20Avance/03-oferta-detalle.png)

## 2.3 Postular con tu CV

1. Presiona **Postular**.
2. Completa nombre, RUT, celular y correo. El mensaje es opcional.
3. Adjunta tu CV en **PDF de máximo 5 MB**.
4. Marca la casilla de **consentimiento** de uso de datos.
5. Presiona **Enviar postulación**. Si falta algo, el campo se marca en rojo con la explicación.
6. Al terminar verás el **folio** de tu postulación.

| Mensaje | Qué hacer |
|---|---|
| "Ingresa un RUT válido…" | Revisa el dígito verificador (por ejemplo 12.345.678-9) |
| "El CV debe ser un archivo PDF" | Exporta tu CV como PDF |
| "El CV supera el tamaño máximo de 5 MB" | Comprime el PDF |
| "Ya existe una postulación con este RUT para esta oferta" | Ya postulaste; no es necesario repetir |

![Validaciones del formulario](../Evidencia%20fotografica/Tercer%20Avance/04-postular-errores.png)

![Postulación enviada](../Evidencia%20fotografica/Tercer%20Avance/05-postulacion-ok.png)

El portal se adapta al celular:

![Portal en celular](../Evidencia%20fotografica/Tercer%20Avance/17-movil-portal.png){ width=35% }

# 3. Acceso interno

1. Entra a **`/login`** con el correo y la contraseña que te entregó Jefatura.
2. El menú lateral muestra solo las opciones de tu rol. En celular, se abre con el botón **Menú**.
3. Para salir, presiona **Cerrar sesión**. La sesión también vence sola a las 8 horas.

> Si intentas abrir una sección que tu rol no permite, verás **"No tienes acceso a esta sección"**. La API también rechaza la acción, aunque se intente sin pasar por la pantalla.

# 4. Analista de Reclutamiento

## 4.1 Mis solicitudes

Al entrar ves las solicitudes que creaste, con su **estado de referencia** (Pendiente, En proceso o Finalizada) y su etapa detallada. Un aviso verde indica cuándo hay informes listos para revisar.

![Inicio del analista](../Evidencia%20fotografica/Tercer%20Avance/06-analista-inicio.png)

## 4.2 Publicar ofertas laborales

1. Menú **Ofertas laborales** → **Nueva oferta**.
2. Completa cargo, categoría, ubicación, modalidad, cupos, renta mínima y máxima, fecha de publicación, descripción, funciones, requisitos y beneficios.
3. Activa **Publicar en el portal al guardar**, o déjala como borrador.
4. En el listado puedes **Editar**, **Publicar / Despublicar** y **Eliminar**. Eliminar solo está disponible si la oferta no tiene postulaciones; si las tiene, despublícala.

![Listado de ofertas](../Evidencia%20fotografica/Tercer%20Avance/10-ofertas.png)

![Validaciones de la oferta](../Evidencia%20fotografica/Tercer%20Avance/11-oferta-form-errores.png)

## 4.3 Revisar postulaciones y el CV

1. Menú **Postulaciones**: filtra por oferta, estado o nombre / RUT.
2. Abre una postulación para ver los datos del postulante y la **carpeta privada del CV** (nombre del postulante y un identificador único).
3. Presiona **Ver CV** para abrir el PDF. Solo funciona con sesión iniciada.
4. Cambia el estado: Recibida → En revisión → Derivada a evaluación / No continúa.

![Postulaciones recibidas](../Evidencia%20fotografica/Tercer%20Avance/07-postulaciones.png)

## 4.4 Apoyo de IA (con revisión humana)

1. En el detalle de la postulación, presiona **Analizar CV con IA**.
2. Verás un **puntaje orientativo** (0–100), los **criterios con su peso y la evidencia**, un resumen, fortalezas, brechas y **preguntas sugeridas para la entrevista**.
3. Lee la advertencia: la IA puede equivocarse y **no decide** contratar ni descartar.
4. Escribe tu revisión y presiona **Registrar revisión**. Hasta entonces el análisis aparece como *Pendiente de revisión humana*.

![Detalle de la postulación y apoyo de IA](../Evidencia%20fotografica/Tercer%20Avance/08-postulacion-detalle-ia.png)

## 4.5 Crear la solicitud de evaluación

* **Desde la postulación:** elige el profesional evaluador y presiona **Crear solicitud de evaluación**. El cargo y la familia salen de la oferta.
* **Desde el menú Nueva solicitud:** para candidatos internos o registrados a mano en **Candidatos**.

La solicitud parte en **Evaluación recibida** (Pendiente), con la plantilla del informe y la pauta según la familia de cargo.

![Solicitud creada](../Evidencia%20fotografica/Tercer%20Avance/09-solicitud-creada.png)

## 4.6 Confirmar el informe recibido

Cuando el evaluador envía el informe, la solicitud queda **Finalizada**. Ábrela, revisa el informe y presiona **Marcar informe como recibido**.

# 5. Profesional Evaluador

## 5.1 Mi bandeja

Las solicitudes asignadas aparecen en columnas por etapa, como en el Planner, y cada tarjeta indica la acción siguiente.

![Bandeja del evaluador](../Evidencia%20fotografica/Tercer%20Avance/12-evaluador-bandeja.png)

## 5.2 Agendar, registrar la entrevista e informar

1. Abre la solicitud. Desde la carpeta del candidato puedes abrir el **CV del portal**.
2. Elige la fecha y la hora y presiona **Agendar entrevista**. Opcionalmente, agrégala a Google Calendar.
3. Después de la entrevista, presiona **Marcar entrevista como realizada**.
4. Completa el informe por competencias (criterio, fortalezas y oportunidades), la categoría y la conclusión. Puedes **Guardar borrador**.
5. Presiona **Enviar informe al analista**. Si detectas un error, usa **Reabrir informe para corregir** mientras el analista no lo haya recibido.

![Entrevista realizada e informe](../Evidencia%20fotografica/Tercer%20Avance/13-evaluador-realizada.png)

# 6. Jefatura

## 6.1 Indicadores

El tablero muestra las solicitudes **Pendientes, En proceso y Finalizadas**, los días promedio hasta el informe, las ofertas publicadas con sus cupos, las postulaciones recibidas, la carga por evaluador, las solicitudes por familia de cargo y los resultados de los informes.

![Indicadores de Jefatura](../Evidencia%20fotografica/Tercer%20Avance/14-jefatura-dashboard.png)

## 6.2 Solicitudes y exportación

En **Solicitudes** filtra por estado, etapa, familia o evaluador y presiona **Exportar a CSV** para abrir el listado en Excel. Por protección de datos, Jefatura no ve RUT ni contacto de los postulantes.

![Solicitudes vistas por Jefatura](../Evidencia%20fotografica/Tercer%20Avance/16-jefatura-solicitudes.png)

![Acceso restringido a candidatos](../Evidencia%20fotografica/Tercer%20Avance/15-jefatura-sin-acceso.png)

## 6.3 Usuarios y ofertas

* **Administrar usuarios:** crear cuentas (contraseña inicial de al menos 8 caracteres), editar nombre, correo y rol, y activar o desactivar. Una cuenta desactivada pierde el acceso de inmediato.
* **Ofertas laborales:** las mismas acciones que el Analista.

# 7. Preguntas frecuentes

| Pregunta | Respuesta |
|---|---|
| ¿Dónde quedan guardados los CV? | En una carpeta privada por postulación. No tienen enlace público; solo se abren con sesión y permiso. |
| ¿La IA rechaza postulantes? | No. Entrega un apoyo orientativo; la decisión siempre es del equipo. |
| ¿Por qué no veo una solicitud? | El Evaluador solo ve las que tiene asignadas. |
| Se cerró mi sesión | Las sesiones duran 8 horas. Vuelve a ingresar. |
| Abrí dos pestañas con roles distintos y se mezclaron | La sesión es por navegador: usa otro navegador o una ventana de incógnito para otro rol. |
