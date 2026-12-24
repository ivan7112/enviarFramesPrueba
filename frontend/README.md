# Frame Streaming Lab — Frontend

SPA en React + TypeScript que captura la cámara, dibuja la vista previa en un canvas en espejo y envía los frames por WebSocket al backend en tres modos: vídeo completo, clips WebM independientes en stream y detección de gestos con MediaPipe. La interfaz está en inglés salvo los botones **Start** y **End**; la documentación y el código (variables y funciones) están en inglés/Español según las convenciones del repositorio.

## Stack

- Vite 8 + React 19 + TypeScript 7 estricto (ESM) con npm.
- React Router 7, MUI 9 (tema oscuro, Emotion) y `@mui/icons-material`.
- `@mediapipe/tasks-vision` 1.5.0 para el reconocimiento de gestos.
- Fuentes self-hosted con `@fontsource-variable/archivo` (interfaz) y `@fontsource/ibm-plex-mono` (lecturas y datos).
- Sin tests automatizados de frontend: la verificación es `npm run typecheck`, `npm run build`, arranque/preview y el checklist manual de abajo.

## Requisitos y puesta en marcha

1. Node LTS (probado con Node 26.15.1) y npm 11.
2. Backend en marcha en `http://127.0.0.1:3000` con MongoDB disponible (ver `backend/README.md`).
3. Instalar dependencias y arrancar:

```bash
cd frontend
npm install
cp .env.example .env   # opcional, los valores por defecto ya apuntan al backend local
npm run dev            # http://localhost:5173
```

Otros scripts:

```bash
npm run typecheck      # tsc --noEmit
npm run build          # tsc --noEmit && vite build -> dist/
npm run preview        # sirve dist/ en http://localhost:4173
```

### Variables de entorno

| Variable       | Valor por defecto          | Uso                             |
| -------------- | -------------------------- | ------------------------------- |
| `VITE_API_URL` | `http://127.0.0.1:3000`    | Base de los GET del backend.    |
| `VITE_WS_URL`  | `ws://127.0.0.1:3000`      | Base de los WebSocket.          |

Vite las inyecta en tiempo de compilación/arranque del servidor de desarrollo: si se crea o cambia `.env`, hay que reiniciar `npm run dev` o volver a construir. Las barras finales se eliminan automáticamente.

## Rutas y navegación

- `/`: título *Camera-to-backend streaming, three ways.*, introducción, panel con la tira de señal de los tres modos, descripciones y botón **Open Detection**.
- `/detection`: puesto de trabajo en dos columnas (selector de modo y controles a la izquierda; monitor de vista previa y lecturas de estado a la derecha; apilado en móvil) y botón **Get Last Record** en la sección del último registro.
- Barra superior con **Home** y **Detection**; el enlace activo se marca con subrayado. Cualquier ruta desconocida redirige a `/`.

## Recursos locales de MediaPipe

El modelo y el runtime WASM se sirven desde `public/` (nunca desde CDN en tiempo de ejecución). `public/` se copia tal cual a `dist/` en `npm run build`.

- `public/mediapipe/wasm/vision_wasm_internal.js` (345 233 B)
- `public/mediapipe/wasm/vision_wasm_internal.wasm` (13 793 926 B)
- `public/models/gesture_recognizer.task` (8 373 440 B, md5 `4dbf485c473207651100a1895343f35a`)

Rutas usadas por el código: `/mediapipe/wasm` (para `FilesetResolver.forVisionTasks`) y `/models/gesture_recognizer.task`. Para regenerarlos:

```bash
cd frontend
mkdir -p public/mediapipe/wasm public/models
cp node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js public/mediapipe/wasm/
cp node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm public/mediapipe/wasm/
curl -fL -o public/models/gesture_recognizer.task \
  https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/latest/gesture_recognizer.task
md5sum public/models/gesture_recognizer.task
```

## Funcionamiento

- **Cámara y canvas:** se piden `1280×720` ideales sin audio. El `<video>` está oculto y el canvas mide `1280×720` (16:9, CSS adaptado al ancho). El fotograma se dibuja en espejo con recorte central tipo *cover* (sin deformar). En los tres modos lo que se envía también está en espejo.
- **Modo Full video:** un `MediaRecorder` graba `canvas.captureStream(fps)` con MIME WebM preferente (VP9 → VP8 → `video/webm`) sin audio. Al pulsar **End** se detiene, se obtiene el WebM completo, se envía como único binario, se espera el acuse `saved` y se cierra el socket.
- **Modo Stream:** cada trozo es un clip WebM independiente y reproducible por sí solo, grabado con un `MediaRecorder` nuevo durante `(frames / fps) * 1000` ms, donde `fps` es `track.getSettings().frameRate` o 30 si no está disponible. Los clips se encolan y envían en orden sin bloquear la grabación. Al pulsar **End** se vuelca el clip en curso, se esperan todos los acuses, se envía `{"type":"end"}`, se espera `{"type":"ended"}` y se cierra.
- **Modo Detection:** al seleccionar el modo se carga `GestureRecognizer` (una mano, modo `VIDEO`, GPU con reserva a CPU) con indicador y botón **Retry** si falla; la promesa se cachea. El modelo recibe el vídeo original **sin espejo**, mientras que el canvas visible y el JPEG enviado van en espejo con la superposición dibujada (esqueleto de 21 puntos con `HAND_CONNECTIONS` y etiqueta `Gesto XX%`, texto legible tras el espejo). La inferencia se ejecuta como máximo cada 200 ms y nunca se solapa. Se considera gesto válido cualquier categoría distinta de `None` con confianza ≥ 0.50; se envía una pareja JSON + JPEG (`image/jpeg`, calidad 0.70) al aparecer o cambiar de gesto, se espera un acuse por pareja y se rearma cuando el gesto desaparece o baja de 0.50. El JSON enviado es `{"gesture":"...","confidence":0.779,"handedness":"Right"}` (confianza redondeada a 3 decimales). Al pulsar **End** se detiene la inferencia, se espera el envío en curso y se cierra sin mensaje de fin.

### Controles y estado

- **Start** solo está activo con un modo seleccionado, sin sesión en curso, sin modelo cargando y, en Stream, con un entero entre 1 y 3600 en **Frames per chunk** (por defecto 120). **End** se muestra durante la sesión (también durante el arranque, para poder cancelarlo) y se desactiva mientras se finaliza. Durante la sesión los botones de modo y el input quedan bloqueados.
- Al terminar o fallar, el modo seleccionado se mantiene, el canvas de sesión se oculta y se limpia.
- El panel de estado muestra la fase actual, el número de elementos guardados y el último acuse (fecha e ID). Los errores se muestran con `Alert` de MUI.
- Cualquier error (cámara, modelo, WebSocket, error del backend, envío) detiene la sesión, detiene las pistas de cámara/canvas, cierra el socket, limpia el canvas y vuelve a reposo sin reconexión automática.
- Esperas máximas de 10 s para conexión WebSocket, acuses, `ended` y metadatos de cámara. Los binarios de más de 15 MiB se rechazan en cliente antes de enviarlos, igual que el límite del backend.

### Get Last Record

- Botón siempre visible al final de `/detection`; desactivado sin modo, con sesión activa (incluido arranque/finalización) o mientras carga.
- Consulta el GET del modo seleccionado: `/api/video/latest`, `/api/stream/latest` o `/api/detections/latest`.
- El resultado se conserva al cambiar de modo o iniciar una sesión hasta la siguiente consulta. Un error de red o del backend muestra un `Alert` y conserva el resultado anterior.
- `204`: se limpia el resultado y se muestra un aviso sin canvas.
- **Full video / Stream:** el WebM en base64 se convierte en `Blob` y se reproduce en bucle en un canvas mediante un `<video>` oculto. Si no se puede decodificar en 5 s o falla la reproducción (por ejemplo, un clip no reproducible), se muestra un aviso, el tamaño, la fecha y un enlace de descarga `.webm` sin canvas.
- **Detection:** el JPEG se dibuja en un canvas y a su lado (debajo en móvil) se muestra un panel con gesto, confianza (porcentaje y valor), lateralidad y fecha de recepción.

## Estructura de `src/`

- `main.tsx`, `App.tsx`, `theme.ts`, `config.ts`: arranque, rutas, tokens del tema MUI (paleta, tipografía, overrides) y URLs.
- `types/backend.ts`: mensajes del backend, errores traducidos a inglés y rutas.
- `lib/cameraCanvas.ts`: apertura de cámara, recorte/espejo, preview con `requestAnimationFrame`, captura del canvas y JPEG.
- `lib/clipRecorder.ts`: `FullVideoRecorder` y `ClipRecorder`.
- `lib/backendSocket.ts`: WebSocket con `waitOpen`, petición/respuesta, timeout de 10 s y cierre.
- `lib/gestureModel.ts`: carga de MediaPipe, interpretación del resultado y superposición.
- `lib/monitoringSession.ts`: máquina de estados y flujos de los tres modos, cola de envíos y limpieza.
- `lib/lastRecord.ts` y `hooks/useLastRecord.ts`: GET, decodificación base64 y estado del último registro.
- `hooks/useMonitoringSession.ts`: integración de la sesión con React.
- `components/`: `AppLayout`, `ModeSelector`, `SessionStatus`, `LastRecordPanel`, `SignalDiagram`.
- `pages/`: `HomePage`, `DetectionPage`.

## Limitaciones y notas

- Navegadores objetivo: Chrome, Edge y Firefox de escritorio. Se requiere `getUserMedia`, `MediaRecorder` con WebM y `canvas.captureStream`; si faltan, se muestra un error al iniciar.
- El backend limita cada mensaje binario a 15 MiB: un vídeo muy largo en Full video puede superar el límite y se rechazará (el error se muestra en la interfaz). En Stream el tamaño depende de `Frames per chunk` y de los fps de la cámara; en Detection cada JPEG ronda decenas de KB.
- Los GET del backend devuelven el último elemento global de la colección, no el de la última sesión.
- La lateralidad (`handedness`) es la que estima el modelo sobre el vídeo sin espejo, mientras que el canvas/JPEG visibles están en espejo.
- `public/` ocupa unos 22 MB y el bundle principal unos 720 KB (Vite avisa de chunk > 500 kB porque MUI y MediaPipe van juntos); no afecta a la funcionalidad.
- `npm run build` no falla por el aviso de tamaño de chunk.
- `frontend/node_modules/` y `frontend/dist/` quedan ignorados por el `.gitignore` existente del repositorio; no se modificó.
- El README del backend mantiene la frase antigua sobre el último trozo del modo 2; con este frontend cada trozo se graba con un `MediaRecorder` nuevo, por lo que es un WebM completo y reproducible. El backend no se modificó.

## Checklist manual de verificación

Con MongoDB y el backend arrancados (`cd backend && npm start`) y el frontend en `npm run dev` o `npm run preview`:

1. **Home:** `/` muestra el título, la introducción, las descripciones de los tres modos y el botón **Open Detection**; en la barra superior **Home** está resaltado. Navegar a `/detection` y comprobar que se resalta **Detection** y que el botón de volver a Home funciona.
2. **Controles iniciales:** sin modo, **Start** está desactivado y **End** no aparece; el input **Frames per chunk** no se muestra. Cada opción de modo muestra su descripción bajo el nombre.
3. **Modos e input:** al seleccionar un modo, su fila queda resaltada con el indicador relleno y los demás atenuados. **Frames per chunk** solo aparece en Stream, con valor 120. Probar `0`, `3601`, decimales, vacío y texto: **Start** se desactiva y se muestra el mensaje de error; con `1` o `3600` se activa. El valor se conserva al cambiar de modo.
4. **Carga del modelo:** al elegir Detection aparece el indicador de carga y **Start** sigue desactivado hasta que termina (~1 s con los recursos locales). Con la pestaña Network abierta, comprobar que `gesture_recognizer.task` y `vision_wasm_internal.wasm` se sirven desde el propio frontend. Para probar **Retry**, renombrar temporalmente `public/models/gesture_recognizer.task` (o cortar la red), seleccionar Detection, ver el Alert con **Retry**, restaurar el archivo y pulsar **Retry**.
5. **Full video:** seleccionar Full video, pulsar **Start**, permitir la cámara. Se ve el canvas en espejo; **Start** desaparece, **End** aparece y los modos quedan bloqueados. Moverse delante de la cámara, esperar unos segundos y pulsar **End**. **End** queda desactivado mientras finaliza; después vuelve **Start**, el canvas se oculta, el contador suma 1, se ve fecha e ID del último acuse y no hay errores. En MongoDB (`frames_test.videos`) hay un documento WebM; con **Get Last Record** se reproduce en bucle en el canvas.
6. **Stream:** seleccionar Stream, poner `Frames per chunk` en 60 (o 30) y pulsar **Start**. El contador sube periódicamente y cada clip llega como documento independiente a `frames_test.stream_chunks`. Pulsar **End** y comprobar que el último clip se envía y se reproduce en bucle con **Get Last Record** (sin aviso de fallo).
7. **Detection:** seleccionar Detection, esperar el modelo y pulsar **Start**. Hacer el gesto de victoria y mantenerlo: se envía una única pareja JSON + JPEG (el contador sube 1). Bajarla mano, esperar a que desaparezca y repetir victoria: el contador sube otra vez (se rearmó). Cambiar a pulgar arriba sin bajar la mano: se envía un nuevo evento con el gesto nuevo. Mantener el gesto no debe duplicar envíos. En MongoDB (`frames_test.detections`) revisar `data` (`gesture`, `confidence` ≥ 0.5, `handedness`) y que `frameData` es un JPEG. Pulsar **End**: no se envía `{"type":"end"}`, se espera el envío en curso y se vuelve a reposo. Con **Get Last Record** se ve el JPEG en canvas (en espejo, con puntos y etiqueta) y debajo gesto, confianza, lateralidad y fecha.
8. **Resultado 204:** con una colección vacía para el modo elegido (por ejemplo, borrando sus documentos en `frames_test`), pulsar **Get Last Record**: se limpia el resultado anterior y se muestra el aviso «No saved records found for this mode yet.» sin canvas.
9. **Persistencia del último registro:** tras obtener un resultado, cambiar de modo y comprobar que el canvas/panel sigue visible; iniciar una sesión y comprobar que sigue visible y que **Get Last Record** está desactivado durante la sesión.
10. **Errores de red/backend:** con el backend parado, pulsar **Get Last Record**: aparece un Alert de error de red y se conserva el resultado anterior. Pulsar **Start**: aparece un Alert de error de WebSocket, **End** desaparece, el canvas se oculta y se vuelve a reposo sin bucles de reconexión; **Start** vuelve a estar activo. Volver a arrancar el backend y repetir una sesión con normalidad. Repetir parando el backend a mitad de una sesión Stream: el error detiene la sesión, se libera la cámara y dejan de llegar clips.
11. **Respaldo de Stream no decodificable:** insertar en `frames_test.stream_chunks` un documento con `mimeType: "video/webm"`, `data` con bytes no decodificables (por ejemplo `1a 45 df a3` + texto), `sizeBytes` acorde y `receivedAt` posterior a los demás; pulsar **Get Last Record** en Stream. Debe mostrarse un aviso, el tamaño, la fecha, un enlace **Download WebM** que descarga el archivo y ningún canvas. Borrar el documento y volver a pulsar **Get Last Record** para ver de nuevo el último clip válido.
12. **Navegación durante una sesión:** iniciar una sesión y pulsar **Home** en la barra superior; la sesión se cancela, se libera la cámara y no quedan envíos ni errores en consola. Recargar directamente `/detection` en dev y en preview.
13. **Consola:** sin errores de la aplicación (MediaPipe puede registrar el aviso informativo `INFO: Created TensorFlow Lite XNNPACK delegate for CPU.`).
