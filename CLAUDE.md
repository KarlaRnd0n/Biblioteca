# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Reglas del proyecto

- Proyecto escolar del curso de POO de Instituto Inadaptados: la API de una biblioteca con FastAPI, SQLAlchemy 2, Alembic, PostgreSQL y pytest. Python 3.14 en Windows.
- Todo el código, los nombres y los mensajes van en español y en snake_case. Excepción: los nombres que obliga un estándar (`access_token`, `token_type`, `username`, `password`).
- El esquema de la base solo cambia con migraciones de Alembic. Nunca `Base.metadata.create_all`.
- Ningún secreto en el código: la URL de la base, la clave del JWT y la contraseña de la bibliotecaria viven en `.env`, y `.env` nunca se sube a git.
- No hay Node ni npm en este proyecto. El front es HTML, CSS y JavaScript sin build, servido por FastAPI.
- Antes de dar algo por terminado, corre pytest y enséñame el resultado. Si una prueba falla, no la borres ni la debilites: arregla el código o pregúntame.
- Al terminar cada tarea, dime qué archivos tocaste y por qué, en máximo cinco viñetas.

## Project

A library catalog ("Biblioteca Inadaptados") built for a Python OOP course. Code, identifiers, comments and API messages are all in Spanish.

Layout: `iniciar.py` at the root; `backend/` holds all Python code (`app/` package, `alembic/`, `semilla.py`, `tests/`, `requirements.txt`, `.env`); `docs/` is for documentation. The virtualenv is `venv/` at the repo root (not tracked).

## Environment & commands

`python iniciar.py` (from the root) is the one-step start: creates `backend/.env` from `.env.example` if missing (random `CLAVE_SECRETA`, then stops so the user can edit it), creates the DB if missing, `alembic upgrade head`, seeds if empty, and serves on http://127.0.0.1:8000. `--desde-cero` drops and recreates the dev DB after asking for `si`. If run with a Python lacking the dependencies, it re-executes itself with `venv/` or `.venv/`.

Every other command runs **from `backend/`**: `pytest.ini` (`pythonpath = .`) and `alembic.ini` (`prepend_sys_path = .`) rely on that so `import app...` resolves.

```powershell
pip install -r requirements.txt              # exact pinned versions (regenerate with pip freeze)
alembic upgrade head                         # create/upgrade schema
python semilla.py                            # seed books + librarian; safe to run twice
uvicorn app.api:app --reload                 # API with autoreload
alembic revision --autogenerate -m "..."     # new migration after changing app/modelos.py
alembic check                                # verify models and migrations agree
pytest                                       # full suite
pytest tests/test_api.py::test_login_con_contrasena_incorrecta_responde_401   # single test
```

## Architecture

- `app/config.py`: `Configuracion(BaseSettings)` reads `backend/.env` into the `configuracion` singleton (snake_case fields; env names are case-insensitive). Every setting and secret comes from here; nothing reads `os.environ` directly.
- `app/basedatos.py`: the `motor` engine, the `Sesion` sessionmaker, the declarative `Base`, `crear_base_si_no_existe(url)` / `borrar_base(url)` (via an AUTOCOMMIT connection to the `postgres` DB) and `obtener_sesion()` (FastAPI dependency).
- `app/modelos.py`: ORM models. `Prestamo` is the association between `Usuario` and `Libro`; `Libro.usuarios`/`Usuario.libros` go through `secondary="prestamos"` and are `viewonly`. Importing `app.modelos` registers the tables on `Base.metadata`, which is why `alembic/env.py` imports it for side effects.
- `app/catalogo.py`: `Catalogo` service wrapping a session; raises `LibroNoEncontradoError` (`app/excepciones.py`), which `app/api.py` turns into 404.
- `app/esquemas.py`: Pydantic models. `LibroLeer` (`from_attributes`) is the response model for reads and writes; `LibrosActualizar` inherits `LibroCrear`'s validation (`nombre` max 200, matching `String(200)`).
- `app/api.py`: `/libros` CRUD, `POST /login` (OAuth2 password form → JWT), read-only `GET /autores` and `GET /editoriales` (ordered by id, for the front to show names), and `GET /salud`. `GET /` is intentionally unrouted: it's reserved for the front. `docs/contrato-api.md` is the API contract (verified against real responses); keep it in sync when routes or messages change. Reads are open; POST/PUT/DELETE require `Depends(bibliotecario_actual)`. `GET /libros` filters by `autor_id` before `skip`/`limit` (default 10, max 100). Writes check FK existence (400); deleting a book with loans gives 409.
- `app/seguridad.py`: bcrypt hashing, JWT create/verify, `bibliotecario_actual` auth dependency.
- `semilla.py`: `sembrar(sesion)` seeds books only if none exist and the librarian only if `CORREO_BIBLIOTECARIA` is missing. Reused by `iniciar.py` and the tests.
- `alembic/env.py`: uses `config.attributes["url_base_de_datos"]` if given, else `configuracion.url_base_de_datos`. Migrations are a linear chain in `alembic/versions/`.
- `tests/conftest.py`: once per session, creates the `URL_BASE_DE_PRUEBAS` DB if missing, migrates it with Alembic (URL via `config.attributes`) and seeds it; aborts if it points at the dev DB. Each test gets a connection inside a transaction, sessions use `join_transaction_mode="create_savepoint"`, and everything is rolled back afterwards, so the test DB always stays freshly seeded (3 books). Tests never touch the dev DB and can run while the API is up.
