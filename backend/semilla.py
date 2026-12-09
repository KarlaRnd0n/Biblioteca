from app.basedatos import Sesion
from app.catalogo import Catalogo
from app.config import configuracion
from app.modelos import Autor, Bibliotecario, Editorial, Libro
from app.seguridad import hashear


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
    correo = configuracion.correo_bibliotecaria
    if sesion.query(Bibliotecario).filter_by(correo=correo).first() is not None:
        print("La bibliotecaria ya existe: no se vuelve a sembrar.")
        return

    ximena = Bibliotecario(
        nombre="Ximena Ruvalcaba",
        turno="matutino",
        correo=correo,
        contrasena_hash=hashear(configuracion.contrasena_bibliotecaria),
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
