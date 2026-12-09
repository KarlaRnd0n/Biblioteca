# Contrato de la API · Biblioteca Inadaptados v0.1.1

Base `http://127.0.0.1:8000` · JSON UTF-8 · Ejemplos tomados de respuestas reales con los datos de `semilla.py`. Esquema completo en `/openapi.json`, pruebas en `/docs`.
**Token:** `POST /login` da `access_token` (vence en `MINUTOS_VIGENCIA` minutos, 30 por omisión). Las rutas 🔒 lo piden como `Authorization: Bearer <access_token>`.
**Errores:** siempre `{"detail": ...}`. En 400/401/404/409 `detail` es texto en español. En 422 es una lista de Pydantic en inglés; el front debe leer `loc` y `msg`:
`{"detail":[{"type":"missing","loc":["body","editorial_id"],"msg":"Field required","input":{"nombre":"X","autor_id":1}}]}`

| Método y ruta | Token | Recibe | Éxito |
|---|---|---|---|
| `GET /salud` | no | nada | 200 `{"mensaje":"Biblioteca Inadaptados, en línea"}` |
| `POST /login` | no | **formulario** `application/x-www-form-urlencoded`: `username` (correo) y `password`. Con JSON da 422 | 200 `{"access_token":"eyJhbGciOiJIUzI1NiIs...","token_type":"bearer"}` |
| `GET /autores` | no | nada | 200 `[{"id":1,"nombre":"Juan Rulfo"},{"id":2,"nombre":"Elena Garro"}]`, ordenados por `id` |
| `GET /editoriales` | no | nada | 200 `[{"id":1,"nombre":"Fondo de Cultura Económica"},{"id":2,"nombre":"Joaquín Mortiz"}]`, ordenadas por `id` |
| `GET /libros` | no | query opcional: `autor_id` (entero), `skip` (≥ 0, 0 por omisión), `limit` (1–100, 10 por omisión) | 200 `[{"id":1,"nombre":"Pedro Páramo","autor_id":1,"editorial_id":1},{"id":2,"nombre":"El llano en llamas","autor_id":1,"editorial_id":1}]`. Ordenados por `id`; filtra por autor **antes** de recortar (`?autor_id=1&skip=1` → solo el id 2); `[]` si no hay más (`?skip=50`) |
| `GET /libros/{libro_id}` | no | `libro_id` entero | 200 `{"id":1,"nombre":"Pedro Páramo","autor_id":1,"editorial_id":1}` |
| `POST /libros` | 🔒 | JSON `{"nombre":"Balún Canán","autor_id":1,"editorial_id":1}` | 201 `{"id":10,"nombre":"Balún Canán","autor_id":1,"editorial_id":1}` (el `id` lo asigna la base) |
| `PUT /libros/{libro_id}` | 🔒 | JSON completo, con los mismos tres campos y reglas que POST | 200 `{"id":1,"nombre":"Pedro Páramo (2a ed.)","autor_id":1,"editorial_id":1}` |
| `DELETE /libros/{libro_id}` | 🔒 | `libro_id` entero | 204, cuerpo vacío |

**JSON de libro (POST y PUT):** los tres campos son obligatorios. `nombre` es texto de 1 a 200 caracteres que no sea solo espacios; `autor_id` es entero ≥ 1; `editorial_id` es entero sin mínimo (0 o un id inexistente da 400, no 422). Las respuestas de libro traen ids; los nombres se cruzan con `/autores` y `/editoriales`.

## Errores (mensaje exacto de `detail`)

| Ruta | Código | Cuándo | `detail` |
|---|---|---|---|
| `POST /login` | 401 | correo inexistente o contraseña incorrecta | `"Correo o contraseña incorrectos"` |
| `POST /login` | 422 | falta `username` o `password`, o se envió JSON | lista; `msg` `"Field required"` |
| 🔒 todas | 401 | sin encabezado `Authorization` (responde además `WWW-Authenticate: Bearer`) | `"Not authenticated"` |
| 🔒 todas | 401 | token mal formado, firmado con otra clave, vencido o de un correo que ya no existe | `"Token inválido o vencido."` |
| `GET /libros` | 422 | `limit` < 1 · `limit` > 100 · `skip` < 0 | `msg` `"Input should be greater than or equal to 1"` · `"...less than or equal to 100"` · `"...greater than or equal to 0"` |
| `GET /libros` y rutas con `{libro_id}` | 422 | `autor_id` o `libro_id` no es entero | `msg` `"Input should be a valid integer, unable to parse string as an integer"` |
| `GET`, `PUT`, `DELETE /libros/{libro_id}` | 404 | el libro no existe | `"No existe un libro con id 999999"` |
| `POST`, `PUT /libros` | 422 | `nombre` vacío · mayor de 200 · solo espacios | `msg` `"String should have at least 1 character"` · `"String should have at most 200 characters"` · `"Value error, El nombre no puede ser solo espacios"` |
| `POST`, `PUT /libros` | 422 | `autor_id` < 1 · falta un campo | `msg` `"Input should be greater than or equal to 1"` · `"Field required"` |
| `POST`, `PUT /libros` | 400 | `autor_id` no existe | `"No existe un autor con ese id: 999"` |
| `POST`, `PUT /libros` | 400 | `editorial_id` no existe | `"No existe una editorial con ese id 999"` (sin dos puntos, tal cual) |
| `DELETE /libros/{libro_id}` | 409 | el libro tiene préstamos | `"El libro 2 tiene un 2 prestamos"` (redacción tal cual; ningún endpoint crea préstamos todavía) |

**Orden en rutas 🔒:** token (401) → validación de ruta y cuerpo (422) → que exista el libro (404) → referencias (400). `GET /` sirve el front (`backend/app/web/`); cualquier ruta que no sea de la API ni un archivo del front responde 404 `{"detail":"Not Found"}`. `/openapi.json` solo declara 200/201/204/422; los 400, 401, 404 y 409 vienen del código.
