package repository

import (
	"context"
	"sync"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

// sqlMaxCapColumns counts the two Max CAP columns of table sst in the current schema (information_schema, no write).
const sqlMaxCapColumns = `SELECT COUNT(*) AS found FROM information_schema.columns
WHERE table_schema = current_schema() AND table_name = 'sst' AND column_name IN ('max_cap', 'max_cap_cum')`

// maxCapColumnCount is how many columns migration 081 adds; the API selects them only when both exist.
const maxCapColumnCount = 2

// columnProbe answers "does table sst have the Max CAP columns" once and keeps the answer, so the API and migration
// 081 can ship in any order. An answer is kept for the life of the process (a restart picks up a later migration);
// a failed check is not kept, so a database that was down at the first request is asked again.
type columnProbe struct {
	check func(ctx context.Context) (bool, error)

	mu      sync.Mutex
	known   bool
	present bool
}

func newColumnProbe(check func(ctx context.Context) (bool, error)) *columnProbe {
	return &columnProbe{check: check}
}

// Has returns the cached answer, running the check on first use.
func (p *columnProbe) Has(ctx context.Context) (bool, error) {
	p.mu.Lock()
	defer p.mu.Unlock()

	if p.known {
		return p.present, nil
	}

	present, err := p.check(ctx)
	if err != nil {
		return false, err
	}

	p.known, p.present = true, present

	return present, nil
}

// maxCapColumnsExist asks information_schema whether both columns exist.
func (r *Repository) maxCapColumnsExist(ctx context.Context) (bool, error) {
	var row struct {
		Found int64 `gorm:"column:found"`
	}

	if err := r.database.WithContext(ctx).Raw(sqlMaxCapColumns).Scan(&row).Error; err != nil {
		return false, postgres.ReadError(err)
	}

	return row.Found == maxCapColumnCount, nil
}
