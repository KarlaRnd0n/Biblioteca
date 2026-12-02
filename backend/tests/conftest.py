import os
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker

from app.api import app
from app.basedatos import URL_BASE_DE_DATOS, obtener_sesion
from semilla import CORREO_XIMENA, sembrar

CARPETA_PROYECTO = Path(__file__).resolve().parent.parent
URL_PRUEBAS = make_url(URL_BASE_DE_DATOS).set(database="biblioteca_pruebas")


def recrear_base_de_pruebas():
    motor_admin = create_engine(URL_PRUEBAS.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with motor_admin.connect() as conexion:
        conexion.execute(text(f'DROP DATABASE IF EXISTS "{URL_PRUEBAS.database}" WITH (FORCE)'))
        conexion.execute(text(f'CREATE DATABASE "{URL_PRUEBAS.database}"'))
    motor_admin.dispose()


def migrar_base_de_pruebas():
    configuracion = Config(str(CARPETA_PROYECTO / "alembic.ini"))
    configuracion.attributes["url_base_de_datos"] = URL_PRUEBAS.render_as_string(hide_password=False)
    command.upgrade(configuracion, "head")


@pytest.fixture(scope="session")
def motor_de_pruebas():
    recrear_base_de_pruebas()
    migrar_base_de_pruebas()
    motor = create_engine(URL_PRUEBAS)
    with sessionmaker(bind=motor)() as sesion:
        sembrar(sesion)
    yield motor
    motor.dispose()


@pytest.fixture(scope="session")
def cliente(motor_de_pruebas):
    SesionDePruebas = sessionmaker(bind=motor_de_pruebas)

    def obtener_sesion_de_pruebas():
        with SesionDePruebas() as sesion:
            yield sesion

    app.dependency_overrides[obtener_sesion] = obtener_sesion_de_pruebas
    with TestClient(app) as cliente_de_pruebas:
        yield cliente_de_pruebas
    app.dependency_overrides.clear()


@pytest.fixture(scope="session")
def contrasena_de_ximena():
    return os.environ["CONTRASENA_BIBLIOTECARIA"]  # basedatos ya cargó el .env


@pytest.fixture
def encabezados_con_token(cliente, contrasena_de_ximena):
    respuesta = cliente.post(
        "/login", data={"username": CORREO_XIMENA, "password": contrasena_de_ximena}
    )
    return {"Authorization": f"Bearer {respuesta.json()['access_token']}"}
