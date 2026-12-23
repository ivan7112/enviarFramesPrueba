# Backend de recepción de frames

Backend desarrollado con Fastify y TypeScript que recibe contenido por WebSocket, lo guarda en MongoDB y permite consultar el último elemento recibido de cada modo por HTTP.

## Requisitos

- Node.js `>= 20.19.0` (probado con Node 26 y npm 11).
- MongoDB accesible en `mongodb://127.0.0.1:27020`, sin credenciales, con la base de datos `frames_test`.

## Puesta en marcha

```bash
cd backend
npm install
npm run dev
```

El servidor escucha en `http://127.0.0.1:3000` (y `ws://127.0.0.1:3000` para WebSocket). Los valores por defecto ya apuntan al MongoDB y a la base de datos indicados, por lo que no es obligatorio crear un `.env`. Si necesitas cambiar la configuración, copia `.env.example` a `.env` y ajusta los valores.

### Scripts

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Arranca el servidor en modo desarrollo con recarga automática. |
| `npm run typecheck` | Comprueba los tipos sin generar archivos. |
| `npm test` | Ejecuta los tests de integración contra MongoDB real. |
| `npm run build` | Compila TypeScript en `dist/`. |
| `npm start` | Ejecuta la versión compilada de `dist/server.js`. |

### Variables de entorno

| Variable | Valor por defecto | Descripción |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Dirección de escucha. |
| `PORT` | `3000` | Puerto HTTP y WebSocket. |
| `MONGODB_URI` | `mongodb://127.0.0.1:27020` | URI de conexión a MongoDB. |
| `MONGODB_DB` | `frames_test` | Base de datos. |
| `MAX_PAYLOAD_BYTES` | `15728640` (15 MiB) | Tamaño máximo de cada mensaje WebSocket. |
| `MAX_DETECTION_JSON_BYTES` | `1048576` (1 MiB) | Tamaño máximo del JSON de detección. |
| `MAX_HISTORY` | `20` | Número máximo de documentos que se conservan por colección. |

## Modelo de datos

Se usa una colección por modo. Todos los documentos guardan la fecha de recepción asignada por el servidor (`receivedAt`), que es la que se usa para ordenar y aplicar la retención.

| Colección | Modo | Campos principales |
| --- | --- | --- |
| `videos` | Vídeo completo | `mimeType` (`video/webm`), `data` (Buffer), `sizeBytes`, `receivedAt` |
| `stream_chunks` | Stream por trozos | `mimeType` (`video/webm`), `data` (Buffer), `sizeBytes`, `receivedAt` |
| `detections` | Detección | `data` (objeto JSON libre), `frameMimeType` (`image/jpeg`), `frameData` (Buffer), `frameSizeBytes`, `receivedAt` |

Tras cada guardado se eliminan los documentos más antiguos que excedan `MAX_HISTORY`, ordenando por `{ receivedAt: -1, _id: -1 }`.

## Protocolo WebSocket

Los mensajes de contenido son binarios. Los mensajes de control y las respuestas son texto JSON.

- **Acuse de guardado:**

  ```json
  { "type": "saved", "id": "665f...", "receivedAt": "2026-12-23T10:15:30.000Z" }
  ```

- **Error:**

  ```json
  { "type": "error", "code": "INVALID_VIDEO", "message": "El vídeo debe ser WebM y no estar vacío." }
  ```

- **Códigos de error:** `INVALID_VIDEO`, `INVALID_FRAME`, `INVALID_DETECTION_JSON`, `UNEXPECTED_MESSAGE`, `VIDEO_ALREADY_RECEIVED`, `STREAM_ENDED` y `STORAGE_ERROR`.
- Un mensaje binario que supera `MAX_PAYLOAD_BYTES` provoca el cierre del WebSocket con código `1009` antes de llegar al manejador.
- El servidor comprueba las firmas de WebM (`1A 45 DF A3`) y JPEG (`FF D8 FF`), pero no decodifica el contenido ni verifica que sea reproducible.
- En caso de error, el servidor no guarda el elemento y el cliente decide cuándo cerrar la conexión.

### Modo 1: vídeo completo — `/ws/video`

1. El cliente conecta y envía un único mensaje binario con el vídeo WebM completo.
2. Si es válido, el servidor lo guarda y responde con un acuse `saved`.
3. La conexión queda consumida: cualquier mensaje posterior recibe `VIDEO_ALREADY_RECEIVED`.
4. Si el intento falla antes de guardar (`INVALID_VIDEO` o `UNEXPECTED_MESSAGE`), la conexión sigue abierta y admite un nuevo intento.
5. El cliente cierra el WebSocket cuando recibe el acuse.

### Modo 2: stream por trozos — `/ws/stream`

1. El cliente envía trozos WebM en mensajes binarios independientes, con la frecuencia que decida.
2. El primer trozo debe ser un WebM válido (firma WebM). Los trozos posteriores de una grabación continua solo deben ser binarios no vacíos, ya que pueden no incluir cabecera EBML.
3. El servidor procesa los mensajes en orden de llegada y responde un acuse `saved` por cada trozo. Cada trozo se guarda como documento independiente; el GET devuelve el último trozo, no el vídeo completo.
4. Para finalizar, el cliente envía `{"type":"end"}`. El servidor responde `{"type":"ended"}` y bloquea nuevos mensajes en esa conexión con `STREAM_ENDED`.
5. El cliente cierra el WebSocket después de recibir `ended`. Un `end` sin trozos previos también se confirma.

### Modo 3: detección con fotograma — `/ws/detections`

1. El cliente envía un mensaje de texto con un objeto JSON libre de hasta `MAX_DETECTION_JSON_BYTES`.
2. Inmediatamente después envía un mensaje binario con un JPEG.
3. El servidor guarda ambos en un documento y responde con un acuse `saved`.
4. Tras el acuse puede enviarse otra pareja por la misma conexión.
5. Un binario sin JSON previo devuelve `UNEXPECTED_MESSAGE`. Un JSON inválido, que no sea un objeto o demasiado grande devuelve `INVALID_DETECTION_JSON`. Un JPEG inválido devuelve `INVALID_FRAME`.
6. Si se envía otro JSON mientras se esperaba el fotograma, o si el fotograma no es válido, se descarta la pareja pendiente y el cliente debe reenviarla completa.

## Endpoints HTTP

Todos son `GET`, no requieren autenticación y tienen CORS abierto (`Access-Control-Allow-Origin: *`). Si la colección está vacía devuelven `204` sin cuerpo. En caso contrario devuelven `200` con JSON e incluyen el contenido en base64.

### `GET /api/video/latest`

```json
{
  "id": "665f...",
  "mimeType": "video/webm",
  "sizeBytes": 1024,
  "receivedAt": "2026-12-23T10:15:30.000Z",
  "dataBase64": "GkXf..."
}
```

### `GET /api/stream/latest`

Devuelve el último trozo recibido con la misma estructura que `/api/video/latest`.

### `GET /api/detections/latest`

```json
{
  "id": "665f...",
  "receivedAt": "2026-12-23T10:15:30.000Z",
  "detection": { "label": "persona", "confidence": 0.93 },
  "frame": {
    "mimeType": "image/jpeg",
    "sizeBytes": 5421,
    "dataBase64": "/9j/..."
  }
}
```

## Tests y verificación

```bash
cd backend
npm run typecheck
npm test
npm run build
```

Los tests de integración requieren MongoDB disponible en `localhost:27020` y usan la base de datos real `frames_test`. **Vacían las colecciones `videos`, `stream_chunks` y `detections` antes y después de cada prueba**, así que no deben guardarse allí datos que se quieran conservar.

Cubren:

- Recepción, acuse, almacenamiento y consulta de los tres modos.
- Validación de formatos, tamaños, mensajes fuera de orden y estados de cada conexión.
- Cierre por tamaño excesivo con código `1009`.
- Respuesta `204` con colecciones vacías.
- Retención de los 20 elementos más recientes en las tres colecciones.

## Limitaciones conocidas

- No hay autenticación ni restricción de origen.
- No se valida que el WebM o el JPEG sean completamente decodificables; solo su firma, tamaño y estado del protocolo.
- El último trozo del modo 2 no es un vídeo reproducible por sí solo.
- Los mensajes binarios se guardan como BSON `Binary` mediante `Buffer` de Mongoose. Un documento no puede superar los 16 MiB de MongoDB; el límite de 15 MiB por binario deja margen, pero una detección con un JSON y un fotograma muy cercanos a sus máximos (1 MiB + 15 MiB) puede no caber y devolver `STORAGE_ERROR`.
