# QMap

Un lenguaje para que el cliente elija los campos de una API, con dos motores y un cliente.

| Carpeta | Qué es |
|---|---|
| `packages/engine` | Motor en TypeScript, `@qmap/engine` en npm |
| `go` | Motor en Go, `github.com/gbenm/qmap/go` |
| `packages/client` | Cliente tipado, `@qmap/client` en npm |
| `spec` | Casos compartidos que definen el lenguaje |
| `docs` | Web (Docusaurus). `docs/versioned_docs` es la versión 1: solo se corrige, no se le agrega nada de la 2 |

## Regla principal: los dos motores hacen lo mismo
Todo lo que se agregue, cambie o quite en un motor se hace en los dos, en el mismo cambio.
Si algo no se puede soportar en ambos, no entra.

- Incluye la sintaxis, los resultados, `includes`, los schemas, los límites, el cache y el texto de los errores.
- La API puede ser idiomática (en Go se devuelve `error`, en TypeScript hay `errors`), la capacidad no puede faltar.
- Si cambia la sintaxis, revise también los tipos de `packages/client`, `docs` y `docs/static/llms.txt`.

## Primero el test, en rojo y en los dos
1. Escriba el caso en `spec/cases.json`, con el resultado esperado **a mano**. Los dos motores leen ese archivo,
   así que es el mismo test para ambos. No copie el resultado que da un motor.
2. Ejecute los tests de los dos motores y compruebe que el caso falla en ambos, por el motivo esperado.
3. Implemente en los dos hasta que pasen.

Lo que no cabe en un caso compartido (cache, structs de Go, tipos de TypeScript) lleva un test equivalente en cada
proyecto, también en rojo antes de implementar. Un error corregido empieza igual: con el caso que lo reproduce.

Un caso tiene `name`, `query`, `input` y `output` o `error`. Opcionales: `schemas`, `queries`, `schema`, `variables`,
`limits`, `includes` (`{ "provider.name": true }`) y `unknownFields` (los avisos, en orden). Las funciones disponibles están en `spec/run.cjs` y en
`go/spec_test.go`: si agrega una, agréguela en los dos.

## Comandos
```bash
yarn install
yarn workspace @qmap/engine test
yarn workspace @qmap/client test
cd go && go test ./...
yarn lint
yarn build
```

Después de cambiar un motor ejecute también, con el build hecho, `yarn fuzz [semilla]`. Con queries aleatorias comprueba que
Go y TypeScript dan lo mismo, que `includes` no omite nada y que `unknownFields` no miente. Si falla, agregue ese caso a `spec/cases.json`.

`yarn bench` compara la velocidad de los dos con el mismo trabajo (`spec/bench.cjs` y `go/bench_test.go`). Si cambia mucho,
actualice la tabla de `docs/docs/intro.mdx` y la del README.

## Dónde está cada cosa
Las piezas tienen el mismo nombre y la misma responsabilidad en los dos motores:

| Qué hace | TypeScript (`packages/engine/src`) | Go (`go`) |
|---|---|---|
| Texto a nodos | `compiler/parser.ts` (con la gramática) | `lexer.go`, `parser.go` |
| Límites | `compiler/limits.ts` | `checkLimits` en `parser.go` |
| Qué campos se necesitan (`includes`) | `compiler/indexGenerator`, `engine/instance/usage.ts` | `index.go` |
| Campos que no existen (`unknownFields`) | `engine/instance/unknownFields.ts` | `fields.go` |
| Aplicar la query | `engine/definition` | `eval.go` |
| Leer los datos | `utils/index.ts` | `values.go` |
| Objetos del resultado | objetos de JavaScript | `object.go` |
| API pública | `engine/creator`, `engine/instance` | `qmap.go` |

Los datos pasan por el schema, la query predefinida y la query del cliente. `includes` recorre esa cadena al revés: cada
etapa solo necesita lo que lee la siguiente. Si dice `false`, quitar ese campo no puede cambiar el resultado.

La documentación pública (README, `docs`, `llms.txt`) y los mensajes de error están en inglés.

En `docs`, el código que depende del servidor va dentro de `<Languages>`, con Go primero y después TypeScript. La sintaxis
va en bloques ` ```qmap `, sin lenguaje. Los tests compilan esas queries (`docs.test.ts`) y los ejemplos de Go
(`docs_test.go`).

Los nombres públicos no se abrevian (`engine`, no `q`) y significan lo mismo en los dos motores.

## Seguridad
Las queries vienen de fuera:
- Nada de `eval` ni `new Function`.
- Los mapas con claves de la query no tienen prototipo (`Object.create(null)`).
- Ante la duda se devuelve un error, nunca datos de más.
- Una sintaxis que multiplique el trabajo tiene que contar en los límites.
