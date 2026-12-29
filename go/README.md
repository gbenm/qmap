# qmap for Go

Let the clients of your REST API choose the fields they get, without losing control of what they can see.

```bash
go get github.com/gbenm/qmap/go
```

```go
engine, err := qmap.New(qmap.Config{
	Schemas: "{ client { id, name, provider { name } } }",
})

query, err := engine.Compile("{ name, provider { name } }", qmap.WithSchema("client"))

query.Includes("provider") // true, the join is needed
result, err := query.Apply(product)
```

[Documentation](https://gbenm.github.io/qmap/docs/intro) · [Repository](https://github.com/gbenm/qmap) ·
[Buy me a coffee ☕️](https://buymeacoffee.com/gbenm)
