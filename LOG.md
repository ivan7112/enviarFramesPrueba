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
