# Biblioteca Inadaptados

API de una biblioteca para el curso de Programación Orientada a Objetos de Instituto Inadaptados. Permite consultar el catálogo de libros y, con sesión de bibliotecaria, agregar, editar y borrar libros. Está hecha con FastAPI, SQLAlchemy 2, Alembic, PostgreSQL y pytest.

## Requisitos

- **Python 3.14**
- **PostgreSQL** instalado y encendido, con un usuario que pueda crear bases (por ejemplo, `postgres`).

## Instalación

Los comandos van en una terminal abierta en la carpeta del proyecto.

**1. Descarga el proyecto**

```bash
git clone <url-del-repositorio> biblioteca
cd biblioteca
```

**2. Crea el entorno virtual**

```bash
python -m venv venv
```

**3. Actívalo**

| Sistema | Comando |
|---|---|
| Windows (PowerShell) | `venv\Scripts\Activate.ps1` |
| Windows (cmd) | `venv\Scripts\activate.bat` |
| macOS y Linux | `source venv/bin/activate` |

**4. Instala las dependencias**

```bash
pip install -r backend/requirements.txt
```

## Cómo correrlo

```bash
python iniciar.py
```

La primera vez, `iniciar.py` crea `backend/.env` a partir de `backend/.env.example`, con una `CLAVE_SECRETA` aleatoria, y se detiene para que lo revises. Pon ahí el usuario y la contraseña de tu PostgreSQL y vuelve a correrlo.

Después, cada vez que lo corras:

1. Crea la base de datos si no existe.
2. Aplica las migraciones (`alembic upgrade head`).
3. Siembra los libros de ejemplo y a la bibliotecaria, solo si la base está vacía.
4. Levanta la API:
   - API: http://127.0.0.1:8000
   - Documentación interactiva: http://127.0.0.1:8000/docs

Se apaga con **Ctrl+C**.

Para empezar con una base limpia (borra todos los datos y pide confirmación):

```bash
python iniciar.py --desde-cero
```

Si no activaste el entorno virtual, `iniciar.py` lo encuentra solo cuando se llama `venv` o `.venv` y está en la raíz.

## Cómo probarlo

```bash
cd backend
pytest
```

Las pruebas usan su propia base (`URL_BASE_DE_PRUEBAS`). La crean si no existe, le aplican las migraciones y la siembran, así que no necesitas sembrar nada antes. Cada prueba deshace sus cambios al terminar, y la base de desarrollo nunca se toca. Puedes correrlas con la API encendida.

## Variables del `.env`

El archivo vive en `backend/.env` y nunca se sube a git.

| Variable | Para qué sirve | Ejemplo |
|---|---|---|
| `URL_BASE_DE_DATOS` | Conexión a la base de desarrollo | `postgresql+psycopg2://postgres:tu-contrasena@localhost:5432/biblioteca` |
| `URL_BASE_DE_PRUEBAS` | Conexión a la base de las pruebas; debe ser distinta de la de desarrollo | `postgresql+psycopg2://postgres:tu-contrasena@localhost:5432/biblioteca_pruebas` |
| `CLAVE_SECRETA` | Firma de los tokens JWT; debe ser larga y aleatoria | `python -c "import secrets; print(secrets.token_urlsafe(64))"` |
| `MINUTOS_VIGENCIA` | Minutos que dura un token (por omisión 30) | `30` |
| `CORREO_BIBLIOTECARIA` | Correo con el que la semilla crea a la bibliotecaria y con el que inicia sesión | `ximena@inadaptados.mx` |
| `CONTRASENA_BIBLIOTECARIA` | Su contraseña; se guarda hasheada con bcrypt | `elige-una-contrasena` |
