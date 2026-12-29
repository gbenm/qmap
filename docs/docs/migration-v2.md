---
sidebar_position: 6
---

# Migrar a la versión 2

El lenguaje de las queries no cambia. Cambia lo que pasa cuando algo está mal:
ahora se obtiene un error, en vez de datos de más.

:::caution
La versión 2 incluye correcciones de seguridad. Actualice si recibe queries de los clientes.
:::

## Cambios que pueden afectarle
- **Schema inexistente:** lanza un error. Antes no se filtraba nada.
- **`schemas` o `queries` inválidos:** `qmapCreator` lanza un error al crear la instancia.
- **Query inválida:** `apply` lanza un error e `includes` devuelve `false`. Antes se aplicaba
  la parte que se entendía. Revise `errors` antes de usar `apply`.
- **Texto después de la query:** `{ id } { name }` es un error. Antes se ignoraba lo que sobraba.
- **`errors`:** es un arreglo de strings, con la línea y la columna.
- **[Límites](./create-instance#limits):** las queries muy grandes se rechazan.
- **Opciones:** `mode`, `schema` y `variables` solo afectan a la llamada en la que se envían.
- **Exclude con comillas:** `!"mi campo"` ahora sí elimina el campo.
- **Spread en el retorno de una función:** `take(items, @{2}) { ...common }` ahora sí se aplica.
- **`constructor` y `__proto__`:** solo se leen si son campos propios del objeto.
- **Cache:** no se guardan las queries inválidas.

## Mejoras
- Sin dependencias y sin ANTLR: el paquete es cerca de 6 veces más pequeño.
- Se aceptan comillas escapadas, por ejemplo `@{"a\"b"}`.
