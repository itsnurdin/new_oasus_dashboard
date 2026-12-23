// Package architecture_test enforces the layer table of ARCHITECTURE.md section 5 on the import graph, like the mars
// layers/imports tests, scaled down to the OASUS layers.
package architecture_test

import (
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const (
	modulePath = "github.com/itsnurdin/new_oasus_dashboard/api"
	rootDir    = "../../.."
)

type goFile struct {
	path    string // slash path relative to the module root
	imports []string
	ast     *ast.File
}

// productionFiles parses every non-test .go file of cmd/ and internal/.
func productionFiles(t *testing.T) []goFile {
	t.Helper()

	var files []goFile

	fileSet := token.NewFileSet()

	for _, top := range []string{"cmd", "internal"} {
		err := filepath.WalkDir(filepath.Join(rootDir, top), func(path string, entry fs.DirEntry, err error) error {
			if err != nil || entry.IsDir() || !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") {
				return err
			}

			parsed, err := parser.ParseFile(fileSet, path, nil, parser.ImportsOnly|parser.SkipObjectResolution)
			if err != nil {
				return err
			}

			full, err := parser.ParseFile(fileSet, path, nil, parser.SkipObjectResolution)
			if err != nil {
				return err
			}

			relative, _ := filepath.Rel(rootDir, path)
			file := goFile{path: filepath.ToSlash(relative), ast: full}

			for _, spec := range parsed.Imports {
				value, _ := strconv.Unquote(spec.Path.Value)
				file.imports = append(file.imports, value)
			}

			files = append(files, file)

			return nil
		})
		require.NoError(t, err)
	}

	require.NotEmpty(t, files)

	return files
}

// layerOf returns the module layer of a file under internal/modules/<context>/<resource>/<layer>/, or "".
func layerOf(path string) (module, layer string) {
	parts := strings.Split(path, "/")
	if len(parts) < 5 || parts[0] != "internal" || parts[1] != "modules" {
		return "", ""
	}

	module = parts[2] + "/" + parts[3]
	if len(parts) == 5 {
		return module, "root"
	}

	return module, parts[4]
}

func internalPackage(importPath string) (string, bool) {
	return strings.CutPrefix(importPath, modulePath+"/")
}

func TestModuleLayersImportOnlyDownward(t *testing.T) {
	t.Parallel()

	forbidden := map[string][]string{
		"handler":    {"repository"},
		"service":    {"handler", "repository", "dto"},
		"repository": {"handler", "dto"},
		"dto":        {"handler", "repository"},
		"model":      {"handler", "service", "repository", "dto"},
	}

	for _, file := range productionFiles(t) {
		module, layer := layerOf(file.path)
		if module == "" {
			continue
		}

		for _, imported := range file.imports {
			if layer != "root" && (imported == "github.com/gin-gonic/gin") && layer != "handler" {
				t.Errorf("%s: only the handler layer imports gin", file.path)
			}

			target, ok := internalPackage(imported)
			if !ok {
				continue
			}

			targetModule, targetLayer := layerOf(target)
			if targetModule != "" && targetModule != module {
				t.Errorf("%s imports another module %s: modules reach each other only through wiring", file.path, target)
			}

			if targetModule == module {
				for _, denied := range forbidden[layer] {
					assert.NotEqual(t, denied, targetLayer, "%s (%s) must not import %s", file.path, layer, target)
				}
			}

			for _, upper := range []string{"internal/config", "internal/api", "internal/wiring"} {
				assert.False(t, strings.HasPrefix(target, upper), "%s: a module never imports %s", file.path, upper)
			}
		}
	}
}

func TestLowerLayersNeverImportUpperOnes(t *testing.T) {
	t.Parallel()

	rules := map[string][]string{
		"internal/apperror/":  {"internal/"},
		"internal/clock/":     {"internal/"},
		"internal/zone/":      {"internal/"},
		"internal/requestid/": {"internal/"},
		"internal/config/":    {"internal/"},
		"internal/storage/":   {"internal/transport", "internal/modules", "internal/api", "internal/wiring", "internal/config"},
		"internal/transport/": {"internal/modules", "internal/api", "internal/wiring", "internal/config"},
		"internal/api/":       {"internal/modules", "internal/wiring", "internal/config"},
	}

	allowedFoundation := map[string][]string{
		"internal/storage/": {"internal/apperror", "internal/clock", "internal/storage"},
	}

	for _, file := range productionFiles(t) {
		for prefix, denied := range rules {
			if !strings.HasPrefix(file.path, prefix) {
				continue
			}

			for _, imported := range file.imports {
				target, ok := internalPackage(imported)
				if !ok || strings.HasPrefix(target+"/", prefix) {
					continue
				}

				if isAllowed(target, allowedFoundation[prefix]) {
					continue
				}

				for _, deny := range denied {
					assert.False(t, strings.HasPrefix(target, deny), "%s must not import %s", file.path, target)
				}
			}
		}
	}
}

func isAllowed(target string, allowed []string) bool {
	for _, prefix := range allowed {
		if strings.HasPrefix(target, prefix) {
			return true
		}
	}

	return false
}

func TestOnlyCmdReadsConfigAndNothingShipsTestsupport(t *testing.T) {
	t.Parallel()

	for _, file := range productionFiles(t) {
		for _, imported := range file.imports {
			target, ok := internalPackage(imported)
			if !ok {
				continue
			}

			if target == "internal/config" {
				assert.True(t, strings.HasPrefix(file.path, "cmd/"), "%s reads config; only cmd/server does", file.path)
			}

			if strings.HasPrefix(target, "internal/testsupport") {
				assert.True(t, strings.HasPrefix(file.path, "internal/testsupport/"), "%s ships testsupport", file.path)
			}
		}
	}
}

func TestOnlyTheClockPackageReadsTheWallClock(t *testing.T) {
	t.Parallel()

	for _, file := range productionFiles(t) {
		if strings.HasPrefix(file.path, "internal/clock/") || strings.HasPrefix(file.path, "cmd/") {
			continue
		}

		ast.Inspect(file.ast, func(node ast.Node) bool {
			selector, ok := node.(*ast.SelectorExpr)
			if !ok {
				return true
			}

			if ident, isIdent := selector.X.(*ast.Ident); isIdent && ident.Name == "time" && selector.Sel.Name == "Now" {
				t.Errorf("%s reads time.Now; take a clock.Clock instead", file.path)
			}

			return true
		})
	}
}

func TestRepositoriesNeverWrite(t *testing.T) {
	t.Parallel()

	writes := []string{"INSERT ", "UPDATE ", "DELETE ", "DROP ", "TRUNCATE ", "ALTER ", "CREATE "}

	for _, file := range productionFiles(t) {
		if _, layer := layerOf(file.path); layer != "repository" {
			continue
		}

		ast.Inspect(file.ast, func(node ast.Node) bool {
			literal, ok := node.(*ast.BasicLit)
			if !ok || literal.Kind != token.STRING {
				return true
			}

			upper := strings.ToUpper(literal.Value)
			for _, write := range writes {
				assert.NotContains(t, upper, write, "%s holds a write statement; the API owns no table", file.path)
			}

			return true
		})
	}
}
