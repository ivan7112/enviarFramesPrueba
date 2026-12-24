# MEMORY.md - Diario de Estudio

Memoria del proyecto entre sesiones. Máximo ~50 líneas. Si algo no aporta o es información inútil debe ser borrado. Debe ser actualizada al completar una tarea.

## Estado actual

- Backend operativo en `backend/`: Fastify 5, TypeScript ESM estricto, Mongoose 9 y MongoDB en `127.0.0.1:27020` (base `frames_test`).
- WebSocket: `/ws/video`, `/ws/stream`, `/ws/detections`. HTTP GET: `/api/video/latest`, `/api/stream/latest`, `/api/detections/latest`.
- Frontend operativo en `frontend/`: Vite 8 + React 19 + TypeScript 7 + MUI 9 (tema grafito "mesa de señal", fuentes locales Archivo Variable e IBM Plex Mono) + React Router 7 + `@mediapipe/tasks-vision` 1.5; interfaz en inglés salvo Start/End.
- Rutas `/` y `/detection`. Modos: Full video (un WebM al pulsar End), Stream (clips WebM independientes; Frames per chunk 1–3600, 120 por defecto), Detection (MediaPipe, 1 mano, umbral 0.50, inferencia cada 200 ms, JSON `{gesture, confidence, handedness}` + JPEG 0.70 con overlay).
- Variables `VITE_API_URL` y `VITE_WS_URL` (por defecto `http://127.0.0.1:3000` y `ws://127.0.0.1:3000`). Recursos locales en `frontend/public/mediapipe/wasm/vision_wasm_internal.{js,wasm}` y `frontend/public/models/gesture_recognizer.task` (md5 `4dbf485c473207651100a1895343f35a`).
- Verificado con `npm run typecheck`, `npm run build` (dist ~23 MB; aviso de chunk > 500 kB), `npm run preview`, revisión visual con Playwright/Chromium headless a 1440 y 390 px (incluye estado de error de backend) y E2E temporal previo con cámara simulada (tres modos, gestos, Get Last Record, 204, errores, caída del backend y fallback WebM). Falta prueba con cámara real en Chrome, Edge y Firefox.

## Decisiones y por qué

- Stream usa un `MediaRecorder` nuevo por clip para que cada trozo sea reproducible por sí solo; los envíos se encolan sin bloquear la grabación; End vuelca el clip, espera acuses, envía `end` y espera `ended`. El backend no se modificó.
- Modo 1 y 2 graban `canvas.captureStream` (VP9 → VP8 → `video/webm`); fps de `track.getSettings().frameRate` o 30.
- Detection carga el modelo al seleccionar el modo (caché, indicador, Retry, GPU → CPU). El modelo recibe el vídeo sin espejo; canvas y JPEG van en espejo con esqueleto y etiqueta; `handedness` es la del modelo. End no envía mensaje de fin.
- Cualquier error detiene la sesión, limpia cámara/canvas/socket y vuelve a reposo sin reconexión; esperas de 10 s; binarios > 15 MiB rechazados en cliente.
- Get Last Record conserva el resultado al cambiar de modo o iniciar sesión; un error muestra Alert y conserva el anterior; 204 limpia y avisa sin canvas; WebM no decodificable muestra aviso, tamaño, fecha y descarga; Detection pinta JPEG y panel de datos.
- No se tocaron backend, `AGENTS.md` ni `.gitignore` (ya ignora `node_modules/` y `dist/`). `frontend/README.md` incluye setup, regeneración de recursos y checklist manual.
- Estética "mesa de señal": paleta grafito `#141413`, tinta `#f1ede4` como primario y color solo para estados (rojo grabar, verde guardado, ámbar aviso); Archivo Variable + IBM Plex Mono self-hosted con `@fontsource`. Home con tira de señal SVG por modo (`SignalDiagram`), nav con subrayado, Detection en dos columnas con monitor y estado "Camera off", `ModeSelector` con filas y descripción visible (sin tooltips) y `LastRecordPanel` con vista y datos en rejilla.

## Aprendizaje y errores a evitar

- MUI 9: `Stack` ya no acepta `alignItems` como prop directo; usar `sx={{ alignItems: ... }}`. En `theme.ts`, los overrides por variante de botón van en `variants` (no como claves `containedPrimary`).
- MediaPipe 1.5: `FilesetResolver.forVisionTasks("/mediapipe/wasm")` carga `vision_wasm_internal.{js,wasm}`; `recognizeForVideo` es síncrono y exige timestamps crecientes.
- `innerText` aplica `text-transform: uppercase`; en comprobaciones usar minúsculas.
- Chromium headless del entorno necesita `libnspr4`, `libnss3` y `libasound2t64` (extraídas en `/tmp/opencode/chrome-libs`); la cámara simulada con `--use-file-for-fake-video-capture` usa Y4M.
- Playwright `framesent` no muestra los binarios del WebSocket de Chromium; verificar las parejas JSON+JPEG en el backend/MongoDB.
- `pkill -f` puede matarse a sí mismo si el patrón aparece en la línea de comandos del shell; anclar con `^node dist/server\.js`.
- Los tests del backend vacían `frames_test`; no guardar allí datos duraderos.

## Próximos pasos

- Probar con cámara real en Chrome, Edge y Firefox de escritorio siguiendo el checklist de `frontend/README.md`.
- Valorar code-splitting si molesta el aviso de tamaño del bundle y S3 si Full video debe superar los 15 MiB.
- Actualizar la frase obsoleta del README del backend sobre el último trozo del modo 2 (requiere autorización).
