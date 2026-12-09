import bcrypt

from datetime import datetime, timezone, timedelta
from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app.basedatos import obtener_sesion
from app.config import configuracion
from app.modelos import Bibliotecario

ALGORITMO = "HS256"

esquema_oauth2 = OAuth2PasswordBearer(tokenUrl="login")

def hashear(contrasena: str) -> str:
    return bcrypt.hashpw(contrasena.encode(), bcrypt.gensalt()).decode()

def verificar_contrasena(contrasena: str, hash_guardado: str) -> bool:
    return bcrypt.checkpw(contrasena.encode(), hash_guardado.encode())

def crear_token(correo: str) -> str:
    vence = datetime.now(timezone.utc) + timedelta(minutes=configuracion.minutos_vigencia)
    return jwt.encode({"sub": correo, "exp": vence}, configuracion.clave_secreta, ALGORITMO)

def bibliotecario_actual(
    token: str = Depends(esquema_oauth2),
    sesion: Session = Depends(obtener_sesion)
) -> Bibliotecario:
    try:
        contenido = jwt.decode(token, configuracion.clave_secreta, algorithms=[ALGORITMO])
    except JWTError:
        raise HTTPException(status_code=401, detail="Token inválido o vencido.")
    bibliotecario = sesion.query(Bibliotecario).filter_by(correo=contenido["sub"]).first()
    if bibliotecario is None:
        raise HTTPException(status_code=401, detail="Token inválido o vencido.")
    return bibliotecario