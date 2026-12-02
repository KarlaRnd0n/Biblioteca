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

Layout: `backend/` holds all Python code (`app/` package, `alembic/`, `semilla.py`, `tests/`, `requirements.txt`); `docs/` is for documentation. The virtualenv is `venv/` at the repo root (not tracked).

## Environment & commands

**Run every command from `backend/`.** `pytest.ini` (`pythonpath = .`) and `alembic.ini` (`prepend_sys_path = .`) rely on that so `import app...` resolves.

```powershell
..\venv\Scripts\Activate.ps1                 # from backend/
pip install -r requirements.txt              # exact pinned versions
copy .env.example .env                       # then fill URL_BASE_DE_DATOS, CLAVE_SECRETA, CONTRASENA_BIBLIOTECARIA
alembic upgrade head                         # create/upgrade schema
python semilla.py                            # seed books + Ximena; safe to run twice
uvicorn app.api:app --reload                 # API; docs at http://127.0.0.1:8000/docs
alembic revision --autogenerate -m "..."     # new migration after changing app/modelos.py
alembic check                                # verify models and migrations agree
pytest                                       # full suite
pytest tests/test_api.py::test_login_con_contrasena_incorrecta_responde_401   # single test
```

Requires a local PostgreSQL. To reset the dev DB: `alembic downgrade base` then `alembic upgrade head`.

## Architecture

- `app/basedatos.py`: loads `backend/.env` and is the single source of DB config: `URL_BASE_DE_DATOS`, the `motor` engine, the `Sesion` sessionmaker, the declarative `Base`, `crear_base_si_no_existe()` and `obtener_sesion()` (FastAPI dependency). Other modules read `os.environ` (e.g. `CLAVE_SECRETA` in `seguridad.py`) and rely on `basedatos` having been imported first, which it always is through their imports.
- `app/modelos.py`: ORM models. `Prestamo` is the association between `Usuario` and `Libro`; `Libro.usuarios`/`Usuario.libros` go through `secondary="prestamos"` and are `viewonly`. Importing `app.modelos` registers the tables on `Base.metadata`, which is why `alembic/env.py` imports it for side effects.
- `app/catalogo.py`: `Catalogo` service wrapping a session; raises `LibroNoEncontradoError` (`app/excepciones.py`), which `app/api.py` turns into 404.
- `app/esquemas.py`: Pydantic models. `LibroLeer` (`from_attributes`) is the response model for reads and writes; `LibrosActualizar` inherits `LibroCrear`'s validation (`nombre` max 200, matching `String(200)`).
- `app/api.py`: `/libros` CRUD and `POST /login` (OAuth2 password form → JWT). Reads are open; POST/PUT/DELETE require `Depends(bibliotecario_actual)`. `GET /libros` filters by `autor_id` before `skip`/`limit` (default 10, max 100). Writes check FK existence (400); deleting a book with loans gives 409.
- `app/seguridad.py`: bcrypt hashing, JWT create/verify, `bibliotecario_actual` auth dependency.
- `semilla.py`: `sembrar(sesion)` seeds books only if none exist and Ximena only if her email is missing (password from `CONTRASENA_BIBLIOTECARIA`). Reused by the tests.
- `alembic/env.py`: uses `config.attributes["url_base_de_datos"]` if given, else `URL_BASE_DE_DATOS`. Migrations are a linear chain in `alembic/versions/`.
- `tests/conftest.py`: per test session, drops and recreates a separate `biblioteca_pruebas` DB, migrates it with Alembic (passing its URL via `config.attributes`), seeds it with `sembrar`, and overrides `obtener_sesion` on the app. Tests never touch the dev DB.
