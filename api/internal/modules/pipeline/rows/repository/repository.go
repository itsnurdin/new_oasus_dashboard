// Package repository reads the six B CSV files from the read-only rows folder and caches each parsed file until its
// modification time or size changes. It never writes and never builds a path from request text.
package repository

import (
	"context"
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/model"
)

// files is the compile-time allow-list chart -> file name ({chart}_V5_maincrypto.csv).
var files = map[model.Chart]string{
	model.AETH:  "aeth_V5_maincrypto.csv",
	model.ABTC:  "abtc_V5_maincrypto.csv",
	model.PETH:  "peth_V5_maincrypto.csv",
	model.PBTC:  "pbtc_V5_maincrypto.csv",
	model.FXETH: "fxeth_V5_maincrypto.csv",
	model.FXBTC: "fxbtc_V5_maincrypto.csv",
}

// Repository reads the CSV files of one folder.
type Repository struct {
	dir   string
	mu    sync.Mutex
	cache map[model.Chart]cached
}

type cached struct {
	modTime time.Time
	size    int64
	table   model.Table
}

// New returns a Repository over dir; an empty dir answers every chart as absent.
func New(dir string) *Repository {
	return &Repository{dir: dir, cache: map[model.Chart]cached{}}
}

// FileName returns the allow-listed file name of chart.
func FileName(chart model.Chart) (string, bool) {
	name, ok := files[chart]

	return name, ok
}

// Read returns the parsed file of chart, from the cache while the file is unchanged.
func (r *Repository) Read(ctx context.Context, chart model.Chart) (model.Table, error) {
	name, ok := FileName(chart)
	if !ok || r.dir == "" {
		return model.Table{}, nil
	}

	if err := ctx.Err(); err != nil {
		return model.Table{}, err
	}

	path := filepath.Join(r.dir, name)

	info, err := os.Stat(path)
	if errors.Is(err, fs.ErrNotExist) {
		return model.Table{}, nil
	}

	if err != nil {
		return model.Table{}, fmt.Errorf("reading pipeline file %s: %w", name, err)
	}

	r.mu.Lock()
	defer r.mu.Unlock()

	if hit, found := r.cache[chart]; found && hit.modTime.Equal(info.ModTime()) && hit.size == info.Size() {
		return hit.table, nil
	}

	table, err := parse(path)
	if err != nil {
		return model.Table{}, fmt.Errorf("reading pipeline file %s: %w", name, err)
	}

	r.cache[chart] = cached{modTime: info.ModTime(), size: info.Size(), table: table}

	return table, nil
}

// parse reads the whole file like Python csv: ragged rows and stray quotes are accepted, blank lines skipped.
func parse(path string) (model.Table, error) {
	file, err := os.Open(path) //nolint:gosec // G304: path = configured folder + allow-listed file name
	if err != nil {
		return model.Table{}, err
	}

	defer func() { _ = file.Close() }()

	reader := csv.NewReader(file)
	reader.FieldsPerRecord = -1
	reader.LazyQuotes = true
	reader.ReuseRecord = false

	header, err := reader.Read()
	if errors.Is(err, io.EOF) {
		return model.Table{Exists: true}, nil
	}

	if err != nil {
		return model.Table{}, err
	}

	records, err := reader.ReadAll()
	if err != nil {
		return model.Table{}, err
	}

	return model.Table{Exists: true, Header: header, Records: records}, nil
}
