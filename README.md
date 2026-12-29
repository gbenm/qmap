# QMap

![NPM](https://img.shields.io/npm/l/@qmap/engine)
![npm](https://img.shields.io/npm/v/@qmap/engine)

**Deje que el cliente elija los campos de su API REST, sin perder el control de lo que puede ver.**

El cliente envía una query, el servidor pone los límites y su código sabe qué
se pidió *antes* de consultar la base de datos.

![El cliente pide name y price y la API responde solo esos campos](./docs/static/img/demos/select.svg)

```bash
npm install @qmap/engine
```

Sin dependencias. No depende de HTTP ni de ningún framework.

## Evite consultas innecesarias
`includes` responde si un campo se va a incluir en el resultado, tomando en cuenta
la query y el schema. Así solo se hace el join cuando alguien lo pidió.

![Solo se hace el join si la query pide el proveedor](./docs/static/img/demos/includes.svg)

## Limite lo que ve cada rol
Los `schemas` se declaran en el servidor. La misma query devuelve
únicamente lo que el rol permite.

![La misma query con los roles admin y client](./docs/static/img/demos/schemas.svg)

## Ejemplo completo
```javascript
import { qmapCreator } from "@qmap/engine"

const qmap = qmapCreator({
  functions: {
    currency: (value) => `$${value.toFixed(2)}`
  },
  schemas: `{
    admin { ... },
    client { id, name, price, provider { name } }
  }`
})

async function getProduct(req, res) {
  const { errors, includes, apply } = qmap(req.body ?? req.query.query, {
    schema: req.user.role
  })

  if (errors) {
    return res.status(400).json({ errors })
  }

  const product = await findProduct(req.params.id, {
    withProvider: includes(["provider"])
  })

  res.json(apply(product))
}

// Express 5
app.query("/products/:id", express.text(), getProduct)
app.get("/products/:id", getProduct)
```

```javascript
const response = await fetch("/products/1", {
  method: "QUERY",
  headers: { "Content-Type": "text/plain" },
  body: "{ name, currency(price), provider { name } }"
})
```

Si no se envía la query, se devuelve todo lo que permite el schema.

## `QUERY` en vez de `GET` o `POST`
El método HTTP [`QUERY`](https://www.rfc-editor.org/rfc/rfc10008) (RFC 10008) es ideal para qmap:
es seguro, idempotente y se puede guardar en cache como `GET`, pero la query viaja en el cuerpo como en `POST`.

Si su proxy, CDN o cliente todavía no lo admite, use `GET` y codifique siempre la query, porque `&`, `#`, `%` y `+`
tienen otro significado en una URL:

```javascript
fetch(`/products/1?query=${encodeURIComponent(query)}`)
```

## Queries que vienen de fuera
- Una query inválida se informa en `errors` y nunca se aplica a medias.
- Hay [límites](https://gbenm.github.io/qmap/docs/create-instance#limits) de tamaño,
  profundidad, nodos y operaciones, activos por defecto.
- Use siempre un `schema` si el objeto tiene datos que el cliente no debe ver.

## Cuándo usar otra cosa
- Si solo necesita transformar JSON en su propio código, use
  [JSONata](https://jsonata.org) o JavaScript.
- Si necesita un grafo tipado entre muchos servicios, use GraphQL.

## Más información
- [Documentación](https://gbenm.github.io/qmap/): renombrar, aplanar, funciones, reutilizar queries y cache
- [Documentación de la versión 1](https://gbenm.github.io/qmap/docs/1.x/intro)
- [Migrar a la versión 2](https://gbenm.github.io/qmap/docs/migration-v2)
- [Changelog](./CHANGELOG.md)
