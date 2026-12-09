import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from app.api import app
from app.basedatos import crear_base_si_no_existe, obtener_sesion
from app.config import CARPETA_BACKEND, configuracion
from semilla import sembrar

URL_PRUEBAS = configuracion.url_base_de_pruebas


def pytest_configure(config):
    if make_url(URL_PRUEBAS).database == make_url(configuracion.url_base_de_datos).database:
        pytest.exit("URL_BASE_DE_PRUEBAS apunta a la base de desarrollo. Usa otra base en el .env.", returncode=1)


def migrar_base_de_pruebas():
    configuracion_alembic = Config(str(CARPETA_BACKEND / "alembic.ini"))
    configuracion_alembic.attributes["url_base_de_datos"] = URL_PRUEBAS
    command.upgrade(configuracion_alembic, "head")


@pytest.fixture(scope="session")
def motor_de_pruebas():
    crear_base_si_no_existe(URL_PRUEBAS)
    migrar_base_de_pruebas()
    motor = create_engine(URL_PRUEBAS)
    with Session(motor) as sesion:
        sembrar(sesion)
    yield motor
    motor.dispose()


@pytest.fixture
def cliente(motor_de_pruebas):
    """Cada prueba corre dentro de una transacción que se deshace al final: los commits
    de la API se vuelven savepoints y la base de pruebas queda como recién sembrada."""
    conexion = motor_de_pruebas.connect()
    transaccion = conexion.begin()

    def obtener_sesion_de_pruebas():
        with Session(bind=conexion, join_transaction_mode="create_savepoint") as sesion:
            yield sesion

    app.dependency_overrides[obtener_sesion] = obtener_sesion_de_pruebas
    with TestClient(app) as cliente_de_pruebas:
        yield cliente_de_pruebas
    app.dependency_overrides.clear()
    transaccion.rollback()
    conexion.close()


@pytest.fixture
def encabezados_con_token(cliente):
    respuesta = cliente.post(
        "/login",
        data={
            "username": configuracion.correo_bibliotecaria,
            "password": configuracion.contrasena_bibliotecaria,
        },
    )
    return {"Authorization": f"Bearer {respuesta.json()['access_token']}"}
