# MEMORY.md - Diario de Estudio

Memoria del proyecto entre sesiones. Máximo ~50 líneas. Si algo no aporta o es información inútil debe ser borrado. Debe ser actualizada al completar una tarea.

## Estado actual

- Backend operativo en `backend/`: Fastify 5, TypeScript ESM estricto, Mongoose 9 y MongoDB en `127.0.0.1:27020` (base `frames_test`).
- WebSocket: `/ws/video`, `/ws/stream`, `/ws/detections`. HTTP GET: `/api/video/latest`, `/api/stream/latest`, `/api/detections/latest`.
- Verificado con `npm run typecheck`, `npm test` (4 archivos, 19 tests), `npm run build` y arranque real en `127.0.0.1:3000`.
- Frontend React/TS pendiente.

## Decisiones y por qué

- Modo 1: un WebM binario completo por conexión; solo un vídeo guardado por conexión y reintento permitido si falla antes de guardar.
- Modo 2: trozos WebM independientes con el intervalo que marca el frontend; el GET devuelve el último trozo, no el vídeo reconstruido. Fin con `{"type":"end"}` y respuesta `{"type":"ended"}`.
- Modo 3: objeto JSON libre (máximo 1 MiB) seguido de JPEG binario, en parejas consecutivas; un error descarta la pareja pendiente.
- Respuestas WebSocket: `saved` con `id` y `receivedAt`, o `error` con código; el cliente cierra el socket. Un binario de más de 15 MiB cierra con código `1009`.
- GET globales en JSON con base64, `204` si la colección está vacía; orden por `receivedAt` del servidor y `_id`; retención de los 20 más recientes por colección.
- Sin autenticación y con CORS abierto. Solo se valida la firma WebM/JPEG, no que el contenido sea reproducible.
- Los tests usan MongoDB real y vacían `frames_test`; no guardar allí datos que se quieran conservar.

## Aprendizaje y errores a evitar

- Límite BSON de 16 MiB: 1 MiB de JSON más 15 MiB de fotograma pueden no caber juntos y devolver `STORAGE_ERROR`.
- El primer trozo WebM necesita firma EBML; los posteriores no, porque `MediaRecorder` no repite la cabecera.
- En Mongoose, `Mixed` con `minimize: false` conserva los objetos vacíos del JSON de detección.
- `npm test` vacía las colecciones de `frames_test` antes y después de las pruebas.

## Próximos pasos

- Crear el frontend React/TS y probar los tres modos con la cámara real.
- Valorar S3 si los vídeos del modo 1 deben superar los 15 MiB.

