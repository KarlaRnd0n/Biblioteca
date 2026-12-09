from app.config import configuracion
from app.seguridad import hashear, verificar_contrasena


def datos_de_libro_valido(cliente, nombre):
    primer_libro = cliente.get("/libros", params={"limit": 1}).json()[0]
    return {
        "nombre": nombre,
        "autor_id": primer_libro["autor_id"],
        "editorial_id": primer_libro["editorial_id"],
    }


def test_la_contrasena_correcta_verifica_y_la_incorrecta_no():
    hash_guardado = hashear("contrasena-de-prueba")
    assert verificar_contrasena("contrasena-de-prueba", hash_guardado)
    assert not verificar_contrasena("otra-contrasena", hash_guardado)


def test_login_con_credenciales_correctas_responde_200_con_access_token(cliente):
    respuesta = cliente.post(
        "/login", data={"username": configuracion.correo_bibliotecaria, "password": configuracion.contrasena_bibliotecaria}
    )
    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert cuerpo["access_token"]
    assert cuerpo["token_type"] == "bearer"


def test_login_con_contrasena_incorrecta_responde_401(cliente):
    respuesta = cliente.post(
        "/login", data={"username": configuracion.correo_bibliotecaria, "password": "contrasena-equivocada"}
    )
    assert respuesta.status_code == 401


def test_crear_libro_con_token_valido_responde_201(cliente, encabezados_con_token):
    datos = datos_de_libro_valido(cliente, "Balún Canán")
    respuesta = cliente.post("/libros", json=datos, headers=encabezados_con_token)
    assert respuesta.status_code == 201
    assert respuesta.json()["nombre"] == "Balún Canán"


def test_crear_libro_sin_token_responde_401(cliente):
    datos = datos_de_libro_valido(cliente, "Libro sin gafete")
    respuesta = cliente.post("/libros", json=datos)
    assert respuesta.status_code == 401


def test_pedir_el_libro_999999_que_no_existe_responde_404(cliente):
    respuesta = cliente.get("/libros/999999")
    assert respuesta.status_code == 404


def test_crear_libro_con_nombre_vacio_y_token_valido_responde_422(cliente, encabezados_con_token):
    datos = datos_de_libro_valido(cliente, "")
    respuesta = cliente.post("/libros", json=datos, headers=encabezados_con_token)
    assert respuesta.status_code == 422


def test_listar_libros_con_skip_0_y_limit_2_trae_exactamente_2_libros(cliente):
    respuesta = cliente.get("/libros", params={"skip": 0, "limit": 2})
    assert respuesta.status_code == 200
    assert len(respuesta.json()) == 2


def test_listar_libros_con_skip_50_trae_lista_vacia_con_200(cliente):
    respuesta = cliente.get("/libros", params={"skip": 50})
    assert respuesta.status_code == 200
    assert respuesta.json() == []


def test_salud_responde_200_con_mensaje(cliente):
    respuesta = cliente.get("/salud")
    assert respuesta.status_code == 200
    assert respuesta.json() == {"mensaje": "Biblioteca Inadaptados, en línea"}


def test_listar_autores_trae_los_sembrados_ordenados_por_id(cliente):
    respuesta = cliente.get("/autores")
    assert respuesta.status_code == 200
    autores = respuesta.json()
    nombres = [autor["nombre"] for autor in autores]
    assert "Juan Rulfo" in nombres and "Elena Garro" in nombres
    ids = [autor["id"] for autor in autores]
    assert ids == sorted(ids)


def test_listar_editoriales_trae_las_sembradas_ordenadas_por_id(cliente):
    respuesta = cliente.get("/editoriales")
    assert respuesta.status_code == 200
    editoriales = respuesta.json()
    nombres = [editorial["nombre"] for editorial in editoriales]
    assert "Fondo de Cultura Económica" in nombres and "Joaquín Mortiz" in nombres
    ids = [editorial["id"] for editorial in editoriales]
    assert ids == sorted(ids)
