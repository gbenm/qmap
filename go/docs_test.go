package qmap_test

import (
	"fmt"
	"go/ast"
	"go/importer"
	"go/parser"
	"go/token"
	"go/types"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// what the examples of the docs use without declaring it
const docsHeader = `package docs

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"log"
	"strings"
	"sync"

	qmap "github.com/gbenm/qmap/go"
)

type Product struct{ Name string }

var (
	engine              *qmap.Engine
	body, id            string
	user                struct{ Role string }
	variables           map[string]any
	product             any
	currency, upperCase qmap.Function
)

func findProduct(id string, withProvider bool) (any, error) { return nil, nil }
func findTransactions(month string) (any, error) { return nil, nil }
`

var goBlock = regexp.MustCompile("(?s)```go\n(.*?)\n```")

// TestDocs checks the types of the examples in Go
func TestDocs(t *testing.T) {
	files := []string{"README.md", "../README.md", "../docs/static/llms.txt"}
	err := filepath.WalkDir("../docs/docs", func(path string, _ fs.DirEntry, err error) error {
		if strings.HasSuffix(path, ".md") || strings.HasSuffix(path, ".mdx") {
			files = append(files, path)
		}
		return err
	})
	if err != nil {
		t.Fatal(err)
	}

	set := token.NewFileSet()
	imports := importer.ForCompiler(set, "source", nil)
	examples := 0

	for _, file := range files {
		text, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}

		for i, match := range goBlock.FindAllStringSubmatch(string(text), -1) {
			examples++
			t.Run(fmt.Sprintf("%s#%d", filepath.Base(file), i+1), func(t *testing.T) {
				var source string
				switch code := match[1]; {
				case strings.HasPrefix(code, "package "):
					source = code
				case regexp.MustCompile(`(?m)^(func|type) `).MatchString(code):
					source = docsHeader + code
				default:
					source = docsHeader + "func example() error {\n" + code + "\nreturn nil\n}"
				}

				parsed, err := parser.ParseFile(set, "", source, 0)
				if err != nil {
					t.Fatalf("%v\n%s", err, match[1])
				}

				config := types.Config{Importer: imports, Error: func(err error) {
					// an example can show a value without using it
					if message := err.Error(); !strings.Contains(message, "declared and not used") && !strings.Contains(message, "imported and not used") {
						t.Errorf("%s\n%s", message, match[1])
					}
				}}
				config.Check("docs", set, []*ast.File{parsed}, nil)
			})
		}
	}

	if examples < 20 {
		t.Errorf("there are only %d examples", examples)
	}
}
