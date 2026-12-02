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

A library catalog ("Biblioteca Inadaptados") built for a Python OOP course. Code, identifiers, comments and API messages are all in Spanish. Keep new code in Spanish to match.

## Environment & commands

Dependencies live in `venv/` (Python 3.14). There is no requirements.txt. The installed packages are sqlalchemy, psycopg2-binary, alembic, fastapi, uvicorn, pydantic and bcrypt.

```powershell
.\venv\Scripts\Activate.ps1              # PowerShell
python crear_tablas.py                   # DEV ONLY: creates DB if missing, DROPS and recreates all tables
python main.py                           # seed/demo script (inserts authors, publishers, books)
uvicorn api:app --reload                 # run the API; docs at http://127.0.0.1:8000/docs
alembic upgrade head                     # apply migrations
alembic revision --autogenerate -m "..." # new migration from modelos.py changes
```

There are no tests and no linter configured.

Known gaps:
- `seguridad.py` imports `jose` (python-jose), which is not installed in venv, so `api.py` won't import until you run `pip install python-jose`.
- `CLAVE_SECRETA` in `seguridad.py` is a hardcoded placeholder ("cambia-esta-clave-…"), fine for class use but not a real secret.
- Requires a local PostgreSQL. The URL is hardcoded in `basedatos.py` (`URL_BASE_DE_DATOS`).

## Architecture

Flat module layout. Everything is imported by plain module name, so run commands from the repo root.

- `basedatos.py`: the single source of DB config. It holds `URL_BASE_DE_DATOS`, the `motor` engine, the `Sesion` sessionmaker, the declarative `Base`, `crear_base_si_no_existe()` (connects to the `postgres` DB in AUTOCOMMIT to CREATE DATABASE) and `obtener_sesion()` (a FastAPI dependency generator).
- `modelos.py`: the ORM models (`Autor`, `Editorial`, `Libro`, `Usuario`, `Prestamo`, `Bibliotecario`). `Prestamo` is the association table between `Usuario` and `Libro`; the `Libro.usuarios` and `Usuario.libros` relationships go through `secondary="prestamos"` and are `viewonly`. Importing `modelos` is what registers tables on `Base.metadata`, which is why `crear_tablas.py` and `alembic/env.py` import it for side effects.
- `catalogo.py`: the `Catalogo` service class wrapping a session (add/list/search/count books). It raises `LibroNoEncontradoError` (from `excepciones.py`), and `api.py` translates that to HTTP 404.
- `esquemas.py`: Pydantic models for the API (`LibroLeer` uses `from_attributes`; `LibrosActualizar` inherits `LibroCrear`'s validation).
- `api.py`: FastAPI app with CRUD for `/libros` and `POST /login` (OAuth2 password form → JWT). Before writing a book it checks that the author and publisher FKs exist (400 if not), and it refuses to delete books that have loans (409). `bibliotecario_actual` is imported but not yet applied to any route.
- `seguridad.py`: bcrypt hashing plus JWT creation and verification. `bibliotecario_actual` is the auth dependency.
- `alembic/env.py`: overrides `sqlalchemy.url` with `URL_BASE_DE_DATOS` and uses `Base.metadata` for autogenerate. Migrations form a linear chain in `alembic/versions/`.
- `huella.py`: a standalone bcrypt demo script.

When adding a model or column, change `modelos.py` and then generate an Alembic migration. `crear_tablas.py` wipes data, so use it only for a fresh dev database.
