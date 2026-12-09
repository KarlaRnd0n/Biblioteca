"""Prepara y levanta la API de la Biblioteca Inadaptados (Windows, macOS y Linux).

    python iniciar.py                # prepara la base si hace falta y levanta la API
    python iniciar.py --desde-cero   # borra la base de desarrollo y la vuelve a crear

Pasos: crea backend/.env si no existe, crea la base si no existe, aplica las
migraciones de Alembic, siembra si está vacía y levanta la API con uvicorn.
"""

import argparse
import importlib.util
import re
import secrets
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
CARPETA_BACKEND = RAIZ / "backend"
ARCHIVO_ENV = CARPETA_BACKEND / ".env"
ARCHIVO_ENV_EJEMPLO = CARPETA_BACKEND / ".env.example"
ANFITRION = "127.0.0.1"
PUERTO = 8000
MODULOS_NECESARIOS = [
    "alembic", "bcrypt", "fastapi", "jose", "multipart",
    "psycopg2", "pydantic_settings", "sqlalchemy", "uvicorn",
]


def python_del_entorno_virtual():
    for carpeta in (".venv", "venv"):
        for ruta in (RAIZ / carpeta / "Scripts" / "python.exe", RAIZ / carpeta / "bin" / "python"):
            if ruta.exists():
                return ruta
    return None


def asegurar_dependencias():
    """Si faltan paquetes y hay un entorno virtual en la raíz, se vuelve a ejecutar con él."""
    faltan = [modulo for modulo in MODULOS_NECESARIOS if importlib.util.find_spec(modulo) is None]
    if not faltan:
        return

    python_venv = python_del_entorno_virtual()
    if python_venv is not None and Path(sys.prefix).resolve() != python_venv.parent.parent.resolve():
        print(f"Usando el entorno virtual: {python_venv.parent.parent}", flush=True)
        proceso = subprocess.Popen([str(python_venv), str(Path(__file__).resolve()), *sys.argv[1:]])
        while True:
            try:
                sys.exit(proceso.wait())
            except KeyboardInterrupt:
                continue  # Ctrl+C también le llega al proceso hijo; esperamos a que se apague

    print("Faltan paquetes de Python:", ", ".join(faltan))
    print("Instálalos con:  pip install -r backend/requirements.txt")
    sys.exit(1)


def asegurar_env():
    """Devuelve True si el .env ya existía. Si no, lo crea desde .env.example."""
    if ARCHIVO_ENV.exists():
        return True

    texto = ARCHIVO_ENV_EJEMPLO.read_text(encoding="utf-8")
    texto = re.sub(r"^CLAVE_SECRETA=.*$", f"CLAVE_SECRETA={secrets.token_urlsafe(64)}", texto, flags=re.M)
    ARCHIVO_ENV.write_text(texto, encoding="utf-8")
    print(f"Creé {ARCHIVO_ENV.relative_to(RAIZ)} a partir de .env.example, con una CLAVE_SECRETA aleatoria.")
    print("Revísalo antes de seguir: pon el usuario y la contraseña de tu PostgreSQL en")
    print("URL_BASE_DE_DATOS y URL_BASE_DE_PRUEBAS, y elige CONTRASENA_BIBLIOTECARIA.")
    print("Luego vuelve a correr:  python iniciar.py")
    return False


def confirmar_borrado(nombre_base):
    print(f"--desde-cero BORRA la base '{nombre_base}' con todos sus datos.")
    try:
        respuesta = input("Escribe 'si' para continuar: ")
    except EOFError:
        respuesta = ""
    # PowerShell antepone una marca BOM (﻿) cuando la respuesta llega por un pipe
    if respuesta.replace("﻿", "").strip().lower() not in ("si", "sí"):
        print("Cancelado. No se borró nada.")
        sys.exit(0)


def preparar_base(desde_cero):
    from pydantic import ValidationError
    from sqlalchemy.engine import make_url
    from sqlalchemy.exc import OperationalError

    try:
        from app.config import configuracion
    except ValidationError as error:
        print(f"Al {ARCHIVO_ENV.relative_to(RAIZ)} le faltan valores o tiene valores inválidos:\n{error}")
        sys.exit(1)

    from alembic import command
    from alembic.config import Config
    from app.basedatos import Sesion, borrar_base, crear_base_si_no_existe
    from semilla import sembrar

    nombre_base = make_url(configuracion.url_base_de_datos).database
    try:
        if desde_cero:
            confirmar_borrado(nombre_base)
            borrar_base()
        crear_base_si_no_existe()
    except (OperationalError, UnicodeDecodeError) as error:
        # En Windows con PostgreSQL en español, psycopg2 no logra leer el mensaje de error
        # (viene en Windows-1252) y lanza UnicodeDecodeError: casi siempre es la contraseña.
        print("No me pude conectar a PostgreSQL. ¿Está encendido y son correctos el usuario")
        print(f"y la contraseña de URL_BASE_DE_DATOS en {ARCHIVO_ENV.relative_to(RAIZ)}?")
        if isinstance(error, OperationalError):
            print(f"Detalle: {error.orig}")
        else:
            print("Detalle: PostgreSQL rechazó la conexión (su mensaje no se pudo leer; suele ser la contraseña).")
        sys.exit(1)

    print(f"Aplicando migraciones a '{nombre_base}'...")
    command.upgrade(Config(str(CARPETA_BACKEND / "alembic.ini")), "head")

    with Sesion() as sesion:
        sembrar(sesion)


def levantar_api():
    import uvicorn

    direccion = f"http://{ANFITRION}:{PUERTO}"
    print()
    print("Biblioteca Inadaptados en línea")
    print(f"  API:            {direccion}")
    print(f"  Documentación:  {direccion}/docs")
    print(f"  ReDoc:          {direccion}/redoc")
    print("Presiona Ctrl+C para apagarla.")
    print()
    uvicorn.run("app.api:app", host=ANFITRION, port=PUERTO)
    print("API apagada.")


def main():
    lector = argparse.ArgumentParser(description="Prepara y levanta la API de la Biblioteca Inadaptados.")
    lector.add_argument(
        "--desde-cero", action="store_true",
        help="borra la base de desarrollo y la vuelve a crear (pide confirmación)",
    )
    argumentos = lector.parse_args()

    if sys.version_info < (3, 14):
        print(f"Aviso: el proyecto usa Python 3.14 y estás usando {sys.version.split()[0]}.")

    asegurar_dependencias()
    if not asegurar_env():
        return

    sys.path.insert(0, str(CARPETA_BACKEND))  # para importar app.* y semilla
    preparar_base(argumentos.desde_cero)
    levantar_api()


if __name__ == "__main__":
    main()
