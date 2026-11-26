package response

import (
	"encoding/json"
	"strconv"
	"strings"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

// ResultObject writes a dynamically read row the way FastAPI's jsonable_encoder wrote dict(row._mapping): floats as
// Python floats, numerics as int when they have no fraction and float otherwise, timestamps with isoformat().
func ResultObject(row postgres.Row) Object {
	object := make(Object, 0, len(row))
	for _, cell := range row {
		object = append(object, Member{Key: cell.Name, Value: resultValue(cell.Value)})
	}

	return object
}

func resultValue(value any) any {
	switch typed := value.(type) {
	case float64:
		return Float(typed)
	case postgres.Numeric:
		return numericValue(string(typed))
	case postgres.Timestamp:
		if typed.Zoned {
			return ISOTime(typed.Time)
		}

		return ISONaive(typed.Time)
	case postgres.Date:
		return ISODate(typed.Time)
	default:
		return typed
	}
}

// numericValue is FastAPI's decimal_encoder: exponent >= 0 (no fraction digits) is an int, else a float.
func numericValue(text string) any {
	if !strings.ContainsAny(text, ".eE") {
		return json.Number(text)
	}

	parsed, err := strconv.ParseFloat(text, 64)
	if err != nil {
		return text
	}

	return Float(parsed)
}
