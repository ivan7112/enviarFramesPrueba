# Instrucciones del repositorio

- Realizaremos una prueba tecnológica que consistirá en capturar frames desde la cámara del usuario, y que se enviarán vía WebSocket al Backend según el modo seleccionado de entre estos tres:

- Grabar un stream de video en local y mandarlo al final al servidor
- Ir mandando el stream poco a poco al servidor durante la conversacion
- Analizar en local y cuando se detecta algo, mandar el dato con el fotograma


## Estructura y límites

- Usaremos un frontend realizado con React y Typescript
- Usaremos un Backend con Fastify y Typescript, con una BD mongoDB para almacenar los frames
- Backend y Frontend se harán en dos directorios distintos
## Setup y comandos

- Por definir

## Tests y verificación

- Una vez creado el proyecto, el backend recibe los frames del modo que se esperaba y se almacenan correctamente

## Convenciones

- Explicaciones, conversación con el usuario y actualización en documentación se harán en Español, nombre de ariables y funciones en inglés

## Forma de trabajo

- Antes de editar, presenta el plan, los archivos y el diff/cambio concreto; espera a que el usuario revise y dé visto bueno explícito. Limita los cambios al alcance aprobado y explica al finalizar qué cambió y cómo se verificó.
- No edites archivos que el usuario no haya autorizado expresamente.
- Al cerrar una tarea, actualiza `MEMORY.md` de forma breve (máximo aproximado de 50 líneas), sin duplicar información sensible ni detalles ya obsoletos. Si la tarea lo requiere, añade una sección en `LOG.md` con pasos y decisiones.
- En `MEMORY.md` y `AGENTS.md` no se incluirán secretos como variables de .env o api-keys.
- No debe empezar a realizarse una tarea sin antes crear una ruta detallada con pasos de cómo realizarla.
- Al terminar una tarea actualizar `LOG.md` acorde a sus instrucciones con los últimos cambios realizados