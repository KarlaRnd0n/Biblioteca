import os

from app.basedatos import Sesion
from app.catalogo import Catalogo
from app.modelos import Autor, Bibliotecario, Editorial, Libro
from app.seguridad import hashear

CORREO_XIMENA = "ximena@inadaptados.mx"


def sembrar_libros(sesion):
    if sesion.query(Libro).count() > 0:
        print("Ya hay libros: no se vuelven a sembrar.")
        return

    rulfo = Autor(nombre="Juan Rulfo")
    garro = Autor(nombre="Elena Garro")
    fce = Editorial(nombre="Fondo de Cultura Económica")
    mortiz = Editorial(nombre="Joaquín Mortiz")
    sesion.add_all([rulfo, garro, fce, mortiz])
    sesion.commit()

    catalogo = Catalogo(sesion)
    catalogo.agregar_libro("Pedro Páramo", rulfo.id, fce.id)
    catalogo.agregar_libro("El llano en llamas", rulfo.id, fce.id)
    catalogo.agregar_libro("Los recuerdos del porvenir", garro.id, mortiz.id)
    print("Libros sembrados:", catalogo.total_libros())


def sembrar_bibliotecaria(sesion):
    if sesion.query(Bibliotecario).filter_by(correo=CORREO_XIMENA).first() is not None:
        print("Ximena ya existe: no se vuelve a sembrar.")
        return

    contrasena = os.environ["CONTRASENA_BIBLIOTECARIA"]
    ximena = Bibliotecario(
        nombre="Ximena Ruvalcaba",
        turno="matutino",
        correo=CORREO_XIMENA,
        contrasena_hash=hashear(contrasena),
    )
    sesion.add(ximena)
    sesion.commit()
    print("Bibliotecaria sembrada:", ximena.correo)


def sembrar(sesion):
    sembrar_libros(sesion)
    sembrar_bibliotecaria(sesion)


if __name__ == "__main__":
    with Sesion() as sesion:
        sembrar(sesion)
        for libro in Catalogo(sesion).listar_libros():
            print("  -", libro["nombre"], "|", libro["autor"]["nombre"], "|", libro["editorial"]["nombre"])
