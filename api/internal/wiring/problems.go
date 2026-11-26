package wiring

import "github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"

// Problems builds the validated catalog of every problem the server can answer with. OASUS uses the generic problems
// only; a module that needs its own type adds a group here and the catalog test keeps the slugs valid.
func Problems() (*apperror.Catalog, error) {
	return apperror.NewCatalog()
}
