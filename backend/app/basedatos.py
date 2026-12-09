from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import configuracion

motor = create_engine(configuracion.url_base_de_datos)
Sesion = sessionmaker(bind=motor)


class Base(DeclarativeBase):
    pass


def _motor_administrador(url):
    """Motor conectado a la base 'postgres' del mismo servidor, para crear o borrar bases."""
    return create_engine(make_url(url).set(database="postgres"), isolation_level="AUTOCOMMIT")


def crear_base_si_no_existe(url=configuracion.url_base_de_datos):
    nombre = make_url(url).database
    motor_admin = _motor_administrador(url)
    with motor_admin.connect() as conexion:
        existe = conexion.execute(
            text("SELECT 1 FROM pg_database WHERE datname = :nombre"), {"nombre": nombre}
        ).scalar()
        if not existe:
            conexion.execute(text(f'CREATE DATABASE "{nombre}"'))
            print(f"Base de datos creada: {nombre}")
    motor_admin.dispose()


def borrar_base(url=configuracion.url_base_de_datos):
    nombre = make_url(url).database
    motor_admin = _motor_administrador(url)
    with motor_admin.connect() as conexion:
        conexion.execute(text(f'DROP DATABASE IF EXISTS "{nombre}" WITH (FORCE)'))
        print(f"Base de datos borrada: {nombre}")
    motor_admin.dispose()


def obtener_sesion():
    sesion = Sesion()
    try:
        yield sesion
    finally:
        sesion.close()
