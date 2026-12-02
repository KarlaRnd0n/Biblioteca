# Biblioteca Inadaptados

API de una biblioteca para el curso de Programación Orientada a Objetos de Instituto Inadaptados. Hecha con FastAPI, SQLAlchemy 2, Alembic, PostgreSQL y pytest, en Python 3.14.

## Estructura

```
├── CLAUDE.md
├── README.md
├── docs/
└── backend/
    ├── app/              # api, basedatos, modelos, esquemas, seguridad, catalogo, excepciones
    ├── alembic/          # migraciones
    ├── alembic.ini
    ├── semilla.py        # datos de ejemplo y la bibliotecaria
    ├── tests/
    ├── requirements.txt
    └── .env.example
```

## Cómo correrlo

Necesitas PostgreSQL corriendo en tu máquina. Todos los comandos se corren desde `backend/`.

```powershell
cd backend
python -m venv ..\venv
..\venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env          # y llena los valores
alembic upgrade head
python semilla.py
uvicorn app.api:app --reload
```

La documentación interactiva queda en http://127.0.0.1:8000/docs.

## Variables de entorno (`backend/.env`)

| Variable | Para qué |
|---|---|
| `URL_BASE_DE_DATOS` | Conexión a PostgreSQL |
| `CLAVE_SECRETA` | Firma de los tokens JWT |
| `CONTRASENA_BIBLIOTECARIA` | Contraseña con la que `semilla.py` crea a la bibliotecaria |

`.env` nunca se sube a git.

## Rutas

| Método | Ruta | Token |
|---|---|---|
| `POST` | `/login` | — |
| `GET` | `/libros?autor_id=&skip=0&limit=10` | No |
| `GET` | `/libros/{libro_id}` | No |
| `POST` | `/libros` | Sí |
| `PUT` | `/libros/{libro_id}` | Sí |
| `DELETE` | `/libros/{libro_id}` | Sí |

## Pruebas

```powershell
cd backend
pytest
```

Las pruebas crean y migran su propia base, `biblioteca_pruebas`, así que no tocan la base de desarrollo.
