package postgres

import (
	"context"
	"fmt"
	"strings"
	"time"

	"gorm.io/gorm"
)

// Cell is one column of a row read without a fixed struct. Value is nil, string, int64, float64, bool, Timestamp,
// Date or Numeric.
type Cell struct {
	Name  string
	Value any
}

// Row is one result row with its columns in SELECT order, the way a Python dict(row._mapping) keeps them.
type Row []Cell

// Timestamp is a timestamp column; Zoned tells timestamptz (written with an offset) from timestamp (written naive).
type Timestamp struct {
	Time  time.Time
	Zoned bool
}

// Date is a date column.
type Date struct {
	Time time.Time
}

// Numeric is a numeric column in its exact text form.
type Numeric string

// ReadRows runs a parameterised SELECT and returns every row with its column names as Postgres reports them
// (unquoted identifiers arrive lower-cased: MR is "mr"). Use it only where the column set is not fixed in code.
func ReadRows(ctx context.Context, database *gorm.DB, statement string, args ...any) ([]Row, error) {
	rows, err := database.WithContext(ctx).Raw(statement, args...).Rows()
	if err != nil {
		return nil, ReadError(err)
	}

	defer func() { _ = rows.Close() }()

	columns, err := rows.ColumnTypes()
	if err != nil {
		return nil, ReadError(err)
	}

	var result []Row

	for rows.Next() {
		values := make([]any, len(columns))
		targets := make([]any, len(columns))

		for index := range values {
			targets[index] = &values[index]
		}

		if err := rows.Scan(targets...); err != nil {
			return nil, ReadError(err)
		}

		row := make(Row, len(columns))
		for index, column := range columns {
			row[index] = Cell{Name: column.Name(), Value: normalise(column.DatabaseTypeName(), values[index])}
		}

		result = append(result, row)
	}

	if err := rows.Err(); err != nil {
		return nil, ReadError(err)
	}

	return result, nil
}

// normalise maps a driver value onto the Cell value kinds.
func normalise(databaseType string, value any) any {
	switch typed := value.(type) {
	case nil:
		return nil
	case []byte:
		return normaliseText(databaseType, string(typed))
	case string:
		return normaliseText(databaseType, typed)
	case int32:
		return int64(typed)
	case float32:
		return float64(typed)
	case time.Time:
		switch strings.ToUpper(databaseType) {
		case "DATE":
			return Date{Time: typed}
		case "TIMESTAMPTZ":
			return Timestamp{Time: typed, Zoned: true}
		default:
			return Timestamp{Time: typed}
		}
	case int64, float64, bool:
		return typed
	default:
		return fmt.Sprint(typed)
	}
}

func normaliseText(databaseType, text string) any {
	if strings.ToUpper(databaseType) == "NUMERIC" {
		return Numeric(text)
	}

	return text
}
