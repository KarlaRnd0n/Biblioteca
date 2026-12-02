from basedatos import Base, motor, crear_base_si_no_existe
import modelos  # importarlo es lo que registra los modelos en Base.metadata

# Script de desarrollo: deja la base como recién nacida. Borra lo que haya.
crear_base_si_no_existe()
Base.metadata.drop_all(motor)
Base.metadata.create_all(motor)
print("Tablas registradas:", sorted(Base.metadata.tables))
