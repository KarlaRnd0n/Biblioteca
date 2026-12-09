from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

CARPETA_BACKEND = Path(__file__).resolve().parent.parent
ARCHIVO_ENV = CARPETA_BACKEND / ".env"


class Configuracion(BaseSettings):
    """Lee backend/.env. Los nombres de las variables no distinguen mayúsculas:
    URL_BASE_DE_DATOS en el .env llena url_base_de_datos aquí."""

    model_config = SettingsConfigDict(env_file=ARCHIVO_ENV, env_file_encoding="utf-8", extra="ignore")

    url_base_de_datos: str
    url_base_de_pruebas: str
    clave_secreta: str
    minutos_vigencia: int = 30
    correo_bibliotecaria: str
    contrasena_bibliotecaria: str


configuracion = Configuracion()
