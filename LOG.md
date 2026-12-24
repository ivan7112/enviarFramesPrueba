# LOG.md - Registro de cambios realizados

Debe crearse una sección con ## Que indique el nombre de la tarea realizada, y que en esta se indiquen los pasos realizados para haberla completado en ### Pasos, y el por que de las decisiones tomadas en ### Decisiones. Incluir una tercera sección ### Resumen Ejecutivo para incluir en las PR de github, de dos o tres líneas máximo . Ignorar bloques ## anteriores

## Backend Fastify: recepción y consulta de frames

**Estado:** completado y verificado.

### Pasos

1. Se creó el proyecto en `backend/` con Node LTS (probado con Node 26.15.1), npm 11, TypeScript estricto en ESM, scripts `dev`, `build`, `start`, `typecheck` y `test`, y las dependencias Fastify 5, `@fastify/websocket`, `@fastify/cors`, Mongoose, `ws`, `tsx` y Vitest.
2. Se configuraron las variables de entorno con valores por defecto y validación en `src/config.ts`: `HOST`, `PORT`, `MONGODB_URI`, `MONGODB_DB`, `MAX_PAYLOAD_BYTES`, `MAX_DETECTION_JSON_BYTES` y `MAX_HISTORY`. Se añadió `.env.example` sin secretos; `.env` es opcional y se carga con `process.loadEnvFile` si existe.
3. Se definieron los modelos Mongoose de `videos`, `stream_chunks` y `detections`, con índices `{ receivedAt: -1, _id: -1 }`, y el servicio `src/services/historyService.ts` para guardar, recortar a `MAX_HISTORY` y consultar el último documento.
4. Se implementó el protocolo WebSocket común en `src/ws/protocol.ts`: acuses, errores, lectura de JSON, validación de firmas WebM/JPEG, envío seguro y cola secuencial por conexión para procesar los mensajes en orden de llegada.
5. Se implementaron las rutas en `src/routes/`:
   - WebSocket: `/ws/video`, `/ws/stream` y `/ws/detections`.
   - HTTP GET: `/api/video/latest`, `/api/stream/latest` y `/api/detections/latest`.
6. Se montó la aplicación en `src/app.ts` con CORS abierto (`origin: "*"`), `@fastify/websocket` con `maxPayload` configurable y las tres rutas. `src/server.ts` carga la configuración, conecta con MongoDB, escucha en `127.0.0.1:3000` y realiza cierre ordenado con `SIGINT`/`SIGTERM`.
7. Se escribieron 4 archivos de tests de integración en `tests/` con 19 pruebas contra el MongoDB real:
   - `npm run typecheck`: correcto.
   - `npm test`: 4 archivos y 19 tests superados.
   - `npm run build`: correcto.
   - Prueba de arranque con `node dist/server.js`: escucha en `http://127.0.0.1:3000`, `GET /api/video/latest` responde `204` con la base vacía y el proceso cierra correctamente con `SIGTERM`.
8. Se documentó el setup, protocolo, endpoints, variables, tests y limitaciones en `backend/README.md`, y se actualizaron `MEMORY.md` y `LOG.md` con el estado final.

### Decisiones

- **Modo 1 (vídeo completo):** el cliente envía un único mensaje binario WebM al cerrar la cámara. Se admite un único vídeo guardado por conexión; si el intento falla antes de guardar, se devuelve error y se permite reintentar. El cliente cierra el socket tras recibir el acuse.
- **Modo 2 (stream progresivo):** cada mensaje binario es un trozo WebM de una grabación continua; el intervalo lo decide el frontend. Cada trozo se guarda como documento independiente y el GET devuelve el último trozo recibido, no el vídeo reconstruido. El primer trozo debe tener firma WebM; los posteriores solo deben ser no vacíos. La emisión termina con `{"type":"end"}`, el servidor responde `{"type":"ended"}` y el cliente cierra.
- **Modo 3 (detección):** un objeto JSON libre de hasta 1 MiB seguido de un mensaje binario JPEG. Se permiten varias parejas consecutivas por conexión, esperando el acuse entre ellas. El JSON no necesita campos fijos ni incluye el MIME.
- **Formatos y tamaños:** WebM (`1A 45 DF A3`) para vídeo y trozos; JPEG (`FF D8 FF`) para fotogramas. Límite de 15 MiB por mensaje binario y 1 MiB para el JSON de detección, configurables por entorno. No se usa GridFS ni troceo automático: si el vídeo del modo 1 supera el límite, se rechaza. Los mensajes binarios que superan el máximo se cierran con código WebSocket `1009`.
- **Protocolo WebSocket:** mensajes binarios para el contenido y JSON para control. Acuse de guardado: `{"type":"saved","id":"...","receivedAt":"..."}`. Error: `{"type":"error","code":"...","message":"..."}`. El servidor valida firmas, pero no decodifica el contenido.
- **Endpoints de lectura:** HTTP GET, sin autenticación. Devuelven el último elemento global en JSON con el contenido en base64; si la colección está vacía, `204` sin cuerpo. El orden es por fecha de recepción del servidor y `_id` descendente, nunca por fecha del cliente.
- **Persistencia y retención:** MongoDB en `mongodb://127.0.0.1:27020`, base `frames_test`, colecciones `videos`, `stream_chunks` y `detections`. Se guarda todo el historial hasta un máximo de 20 elementos por colección, eliminando los más antiguos tras cada guardado.
- **Stack:** Node LTS, npm, TypeScript estricto, Fastify 5, `@fastify/websocket`, `@fastify/cors`, Mongoose como ODM, `tsx` para desarrollo y Vitest para tests.
- **Seguridad y red:** escucha en `127.0.0.1:3000`; sin autenticación y con CORS abierto para esta prueba técnica.
- **Tests:** se usa MongoDB real en `localhost:27020` y la misma base `frames_test`, que puede vaciarse. Los tests arrancan el servidor en un puerto efímero y actúan como cliente WebSocket/HTTP. Se ejecutan en serie, comprueban que la base conectada sea `frames_test` antes de limpiarla y cubren los tres modos, errores de protocolo, `204`, cierre `1009` y retención de 20 elementos.
- **Implementación:** el contenido binario se almacena como `Buffer` de Mongoose (BSON `Binary`); las detecciones usan `Mixed` con `minimize: false` para conservar objetos vacíos. Cada conexión procesa sus mensajes en una cola secuencial para mantener el orden de llegada y de los acuses; en el modo 3, todo intento de fotograma consume y descarta el JSON pendiente.
- **Límite conocido de MongoDB:** un documento no puede superar 16 MiB. Un JSON de detección y un fotograma muy cercanos a sus máximos (1 MiB + 15 MiB) pueden no caber juntos y el guardado devuelve `STORAGE_ERROR`; queda documentado en el README.
- **Alcance:** no se modifican `AGENTS.md` ni `.gitignore`; sólo se crea `backend/` y se actualizan `MEMORY.md` y `LOG.md`.

### Resumen Ejecutivo

Backend Fastify en TypeScript con WebSocket y MongoDB para recibir los tres modos de envío de frames (vídeo completo, stream por trozos y detección con fotograma) y consultar el último elemento de cada uno por HTTP. Incluye validación de formatos y tamaños, acuses por WebSocket, respuestas JSON con base64 y retención de los 20 elementos más recientes por colección.

## Frontend React: captura de cámara y envío en tres modos

**Estado:** completado y verificado (typecheck, build, preview y prueba E2E temporal con Chromium headless y cámara simulada; falta la comprobación con cámara real en Chrome, Edge y Firefox de escritorio, cubierta por el checklist manual de `frontend/README.md`).

### Pasos

1. Se creó `frontend/` con Vite 8, React 19, TypeScript 7 estricto ESM, npm, React Router 7, MUI 9 con tema oscuro, Emotion y `@mediapipe/tasks-vision` 1.5.0, con scripts `dev`, `typecheck`, `build` y `preview`. `npm install` terminó sin vulnerabilidades.
2. Se configuraron `VITE_API_URL` y `VITE_WS_URL` en `src/config.ts` con valores por defecto `http://127.0.0.1:3000` y `ws://127.0.0.1:3000`, y se documentaron en `.env.example`.
3. Se montaron las rutas `/` y `/detection` (`src/App.tsx`, `src/components/AppLayout.tsx`) con barra superior Home/Detection resaltando la activa, página de inicio en inglés con título, introducción, descripción de los tres modos y botón **Open Detection**, y redirección de rutas desconocidas a `/`.
4. Se implementó la cámara y el canvas (`src/lib/cameraCanvas.ts`): `getUserMedia` 1280×720 ideales sin audio, `<video>` oculto, canvas 1280×720 (16:9) en espejo con recorte central tipo *cover*, preview con `requestAnimationFrame`, `captureStream` y captura JPEG.
5. Se implementó la grabación WebM (`src/lib/clipRecorder.ts`): `FullVideoRecorder` para un único WebM y `ClipRecorder` con un `MediaRecorder` nuevo por clip independiente cada `(frames / fps) * 1000` ms, con MIME preferente VP9 → VP8 → `video/webm` y `fps` de `track.getSettings().frameRate` o 30.
6. Se implementó el cliente WebSocket (`src/lib/backendSocket.ts`): acuses `saved`/`ended`, errores del backend con códigos traducidos a inglés, espera de conexión y de respuesta de 10 s, detección de cierres inesperados (incluidos códigos 1005/1006/1009) y rechazo previo de binarios vacíos o mayores de 15 MiB.
7. Se implementó el controlador de sesión (`src/lib/monitoringSession.ts`, `src/hooks/useMonitoringSession.ts`) con fases `idle`/`starting`/`active`/`finishing`, cola de envíos en orden, finalización por modo y limpieza completa de cámara, canvas, grabadores, inferencia y socket ante éxito, error, cancelación en arranque o desmontaje de la página.
8. Se implementó la página Detection (`src/pages/DetectionPage.tsx`, `ModeSelector`, `SessionStatus`): botones de modo con icono, texto y tooltip; input **Frames per chunk** solo en Stream (120 por defecto, entero 1–3600); Start/End según estado; fase, contador, último acuse (fecha e ID) y Alert de errores.
9. Se implementó Detection con MediaPipe (`src/lib/gestureModel.ts`): recursos locales en `public/mediapipe/wasm/vision_wasm_internal.{js,wasm}` (13,8 MB) y `public/models/gesture_recognizer.task` (8,4 MB, md5 `4dbf485c473207651100a1895343f35a`), carga al seleccionar Detection con caché, indicador y **Retry**, inferencia máxima cada 200 ms sin solapar, umbral 0.50 y disparo al aparecer o cambiar de gesto con rearme. El modelo recibe el vídeo sin espejo; el canvas y el JPEG 0.70 enviados van en espejo con esqueleto y etiqueta `Gesto XX%`.
10. Se implementó **Get Last Record** (`src/lib/lastRecord.ts`, `src/hooks/useLastRecord.ts`, `src/components/LastRecordPanel.tsx`): consulta el GET del modo seleccionado, conserva el resultado al cambiar de modo o iniciar sesión, muestra Alert y conserva el resultado anterior ante errores, limpia con 204, reproduce en bucle en canvas los WebM (con aviso, tamaño, fecha y descarga si no decodifican) y muestra el JPEG con panel de gesto, confianza, lateralidad y fecha en Detection.
11. Se documentó todo en `frontend/README.md` (setup, variables, regeneración de recursos, modos, limitaciones y checklist manual) y se actualizaron `MEMORY.md` y `LOG.md`.
12. Verificación realizada:
    - `npm run typecheck`: correcto.
    - `npm run build`: correcto; bundle principal de ~721 KB (aviso de Vite por chunk > 500 kB) y `dist/` de 23 MB con los recursos WASM y el modelo copiados.
    - `npm run preview`: `/` y `/detection` responden 200, y los recursos del modelo y WASM se sirven desde el propio frontend.
    - Prueba E2E temporal fuera del repositorio (`/tmp/opencode/e2e`, no versionada) con Playwright Chromium headless, cámara simulada y el backend y MongoDB reales: navegación y tooltips; validación de frames; Full video (WebM de 79 830 B guardado y reproducido en bucle); Stream con clips independientes de 30–88 KB guardados y reproducidos; Detection con un vídeo Y4M sintético (fondo → victoria → fondo → victoria → pulgar arriba) que generó exactamente `Victory` ×2 (rearme) y `Thumb_Up` ×1 con confianzas 0.779/0.776 y `handedness: Right`, almacenados como parejas JSON + JPEG de ~55–59 KB; JPEG final inspeccionado visualmente (espejo, 21 puntos y etiqueta); Get Last Record en los tres modos; persistencia del resultado al cambiar de modo e iniciar sesión; canvas de sesión vacío tras terminar; error de red en Get Last Record conservando el resultado anterior; backend parado (fallo de conexión, Alert, limpieza y vuelta a reposo sin reconexión); caída del backend a mitad de Stream (sin más clips tras el error); respaldo de Stream con WebM corrupto (aviso, tamaño, fecha, descarga `.webm` correcta y sin canvas); 204 verificado en la primera ejecución con la colección de detecciones vacía.
    - Limitación del entorno: no había cámara física ni Firefox/Edge instalados; la prueba en esos navegadores queda para el checklist manual.

### Decisiones

- **Stack y pruebas:** Vite + React + TypeScript + npm, MUI con tema oscuro y React Router; sin tests automatizados de frontend en el repositorio; verificación con typecheck, build y prueba manual en Chrome, Edge y Firefox de escritorio. La prueba E2E headless fue temporal y externa al repo.
- **Rutas e idioma:** `/` y `/detection`; interfaz en inglés salvo los botones Start y End.
- **Cámara y canvas:** 1280×720 ideales, canvas 16:9 adaptado al ancho, imagen en espejo en los tres modos (también lo enviado); los modos 1 y 2 graban `canvas.captureStream`. El canvas permanece montado y se oculta por CSS fuera de sesión para conservar las referencias.
- **Controles:** sin modo no se puede pulsar Start; durante la sesión Start se oculta, End es visible (también en `starting` para cancelar el arranque), los botones de modo e input se bloquean; durante la finalización End queda desactivado. Al terminar el modo sigue seleccionado y el canvas se oculta y limpia. El tooltip de modo es no interactivo (`disableInteractive`) para que no tape el botón Start.
- **Errores:** cualquier fallo de cámara, modelo, WebSocket, backend o envío detiene la sesión, limpia los recursos, vacía el canvas y muestra el aviso en inglés, sin reconexión automática.
- **Modo 1:** un `MediaRecorder` sobre el canvas con MIME WebM preferente VP9, VP8 o `video/webm`; se envía un WebM completo al pulsar End y se espera el acuse antes de cerrar.
- **Modo 2:** cada trozo es un clip WebM independiente grabado con un `MediaRecorder` nuevo durante `frames / fps` segundos; los clips se encolan para envío sin bloquear la grabación; al pulsar End se vuelca el clip en curso, se esperan los acuses, se envía `end`, se espera `ended` y se cierra. Así el último trozo es directamente reproducible sin cambios en el backend.
- **Modo 3:** MediaPipe Gesture Recognizer con una mano, carga al seleccionar Detection, inferencia máxima cada 200 ms sin solaparse (el bucle siempre cede el event loop para atender End), cualquier gesto distinto de `None` con confianza ≥ 0.50; se envía al aparecer o cambiar de gesto, con JSON compacto `{gesture, confidence, handedness}` (confianza redondeada a 3 decimales) y JPEG 0.70 del canvas en espejo con la superposición incluida. El modelo recibe el vídeo original sin espejo, por lo que `handedness` es la del modelo y no se invierte. End detiene la inferencia, espera el envío en curso y cierra sin mensaje de fin.
- **Recursos del modelo:** WASM y modelo se sirven en local desde `public/` para evitar CDN en tiempo de ejecución; se intenta delegado GPU y se cae a CPU si falla.
- **Get Last Record:** botón siempre visible al final de Detection, desactivado sin modo, con sesión activa o mientras carga; resultado conservado al cambiar de modo o iniciar sesión hasta la siguiente consulta; en error de red o backend se muestra Alert y se conserva el resultado anterior; un 204 limpia el resultado y muestra aviso sin canvas; en WebM no decodificable se muestra aviso, tamaño, fecha y descarga `.webm` sin canvas.
- **Alcance:** no se modifica el backend, `AGENTS.md` ni `.gitignore` (el `.gitignore` existente ya ignora `node_modules/` y `dist/`); solo se crea `frontend/` y se actualizan `MEMORY.md` y `LOG.md`.

### Revisión posterior: sugerencias

- **Datos de pruebas en `frames_test` al pulsar Get Last Record:** si se pulsa **Get Last Record** sin haber enviado nada desde el navegador puede aparecer un vídeo (por ejemplo, el patrón verde con contador de la cámara simulada de Chromium) en lugar del aviso de colección vacía. No es un componente de MUI ni un error del frontend: el backend devuelve el último registro global de la colección y `frames_test` conservaba los documentos creados por las pruebas E2E. Para empezar limpio, vaciar las colecciones `videos`, `stream_chunks` y `detections` de `frames_test`; con ellas vacías el GET responde `204` y el frontend muestra el aviso sin canvas. Como mejora de uso, podría documentarse en el README del backend que las pruebas comparten `frames_test` y dejan datos, o añadir un script de limpieza.
- **Aviso `GET blob:… net::ERR_FILE_NOT_FOUND` en Detection (desarrollo):** al cargar el último JPEG con `npm run dev`, la consola muestra un error de red aunque la imagen y el panel de datos se ven correctos. Es un object URL revocado en el primer cleanup del efecto duplicado por `StrictMode` mientras la petición de `Image` seguía en curso; no se reproduce en la build de producción. Mejora propuesta (pendiente de aplicar): en `DetectionRecordPreview` (`src/components/LastRecordPanel.tsx`) sustituir `Image` + `URL.createObjectURL` por `createImageBitmap(record.frameBlob)`, dibujar el bitmap en el canvas, cerrarlo con `bitmap.close()` y gestionar la cancelación en el cleanup; así se elimina el aviso de raíz sin cambiar el comportamiento visible. Verificar con `npm run typecheck`, `npm run build` y una prueba en desarrollo sin errores de consola. Se revisó también `VideoRecordPreview`: su cleanup cancela la carga antes de revocar el URL y no genera el aviso, por lo que no requiere cambios.

### Resumen Ejecutivo

Frontend React y TypeScript para capturar la cámara, mostrar la vista previa en un canvas en espejo y enviar frames por WebSocket al backend en tres modos: vídeo completo, clips WebM independientes por intervalos y detección de gestos con MediaPipe. Incluye pantalla de inicio, controles de sesión, estado con acuses y errores, y consulta del último registro guardado con reproducción en bucle o panel de detección.

## Frontend: renovación estética "mesa de señal"

**Estado:** completado y verificado (typecheck, build, preview y revisión visual headless).

### Pasos

1. Se instalaron `@fontsource-variable/archivo` e `@fontsource/ibm-plex-mono` por npm y se importaron en `main.tsx` (Archivo para interfaz, Plex Mono para lecturas).
2. Se reescribió `theme.ts` con la paleta "mesa de señal" (chasis `#141413`, panel `#1c1c1a`, línea `#2e2c28`, tinta `#f1ede4`, apagado `#a39f93`; rojo, verde y ámbar solo para estados), primario tinta sobre chasis, radios de 4px, foco visible, `prefers-reduced-motion` y overrides de `Paper`, `Button` (variantes), `OutlinedInput`, `Tooltip` y `Alert`.
3. Se rediseñó `AppLayout` con marca de visor, barra de 60px y navegación con subrayado en lugar de botones contenidos.
4. Se creó `SignalDiagram` (SVG de la traza de envío por modo) y se rehízo `HomePage`: hero asimétrico, panel "Sending pattern" con las tres trazas y sección de modos en columnas separadas por filetes, sin tarjetas idénticas.
5. Se rehízo `ModeSelector` como filas seleccionables con icono, nombre, descripción visible e indicador tipo radio, manteniendo `aria-pressed` y el bloqueo durante la sesión; se eliminaron los tooltips.
6. Se reorganizó `DetectionPage` en dos columnas (controles a la izquierda; monitor con esquinas de visor, estado "Camera off" en reposo y `SessionStatus` debajo) y se movió **Get Last Record** a la cabecera de la sección "Last saved record".
7. Se actualizaron `SessionStatus` (franja de lecturas con LED de estado animado, contadores y fecha/ID en mono) y `LastRecordPanel` (vista y panel de detección lado a lado en escritorio, campos en mono, respaldo WebM con rejilla de datos y descarga).
8. Se actualizó `frontend/README.md` (fuentes, rutas, estructura y checklist) y se anotaron `MEMORY.md` y `LOG.md`.

### Decisiones

- **Identidad:** estética de banco de pruebas de vídeo; el cromo es monocromo y el color solo codifica estado (grabando, guardado, aviso), evitando el patrón "oscuro + acento de marca".
- **Tipografía:** Archivo Variable para titulares/UI e IBM Plex Mono solo en IDs, fechas, contadores y valores; se retiraron las etiquetas `overline` en mayúsculas.
- **Selección de modo:** descripción siempre visible en cada fila; se pierde el tooltip pero se gana descubribilidad y accesibilidad táctil.
- **Alcance:** sin cambios en lógica (`hooks/`, `lib/`, `types/`) ni en el texto funcional en inglés; solo tema, componentes de presentación, dependencias de fuentes y documentación.

### Verificación

- `npm run typecheck`: correcto.
- `npm run build`: correcto; bundle ~696 KB (mismo aviso de chunk > 500 kB) y fuentes emitidas en `dist/assets`.
- `npm run preview` + Playwright/Chromium headless (perfil temporal en `/tmp/opencode`): capturas de `/` y `/detection` a 1440 y 390 px sin errores de consola; fuente aplicada `"Archivo Variable"`; **Start** desactivado sin modo y activado tras elegir Stream; con cámara simulada y backend parado, el error aparece dentro de la franja de estado y se vuelve a reposo conservando el modo seleccionado.

### Resumen Ejecutivo

Renovación visual del frontend con identidad de mesa de señal: tema grafito monocromo con color solo para estados, fuentes Archivo e IBM Plex Mono self-hosted, home asimétrica con tira de señal SVG por modo, selector de modos con descripciones visibles y Detection en dos columnas con monitor, franja de lecturas y último registro en rejilla. Sin cambios de comportamiento.
