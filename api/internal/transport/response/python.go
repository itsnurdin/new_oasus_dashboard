package response

import (
	"bytes"
	"math"
	"strconv"
	"strings"
	"time"
)

// Float is a number written the way Python repr writes a float, so 12 is "12.0" and 0.5 is "0.5". The v1 bodies
// carried pips, aq_num and AQnum as Python floats; keeping the text keeps the bodies byte-compatible.
type Float float64

// MarshalJSON writes the Python repr of f; NaN and infinities are refused like json.dumps(allow_nan=False).
func (f Float) MarshalJSON() ([]byte, error) {
	value := float64(f)
	if math.IsNaN(value) || math.IsInf(value, 0) {
		return nil, &unsupportedFloatError{value: value}
	}

	return []byte(PythonFloat(value)), nil
}

type unsupportedFloatError struct{ value float64 }

func (e *unsupportedFloatError) Error() string {
	return "response: float " + strconv.FormatFloat(e.value, 'g', -1, 64) + " is not JSON compliant"
}

// PythonFloat formats value as Python repr does: positional between 1e-4 and 1e16, scientific outside, always with a
// fraction or an exponent.
func PythonFloat(value float64) string {
	if value == 0 {
		if math.Signbit(value) {
			return "-0.0"
		}

		return "0.0"
	}

	exponent := math.Floor(math.Log10(math.Abs(value)))
	if exponent >= 16 || exponent < -4 {
		return strconv.FormatFloat(value, 'e', -1, 64)
	}

	text := strconv.FormatFloat(value, 'f', -1, 64)
	if !strings.ContainsAny(text, ".e") {
		text += ".0"
	}

	return text
}

// FloatPtr converts a nullable column into a nullable Float.
func FloatPtr(value *float64) *Float {
	if value == nil {
		return nil
	}

	converted := Float(*value)

	return &converted
}

// ISOTime writes t as Python datetime.isoformat() does for an aware UTC value: "2026-09-08T02:55:00+00:00", with
// ".ffffff" only when the microseconds are not zero.
func ISOTime(t time.Time) string {
	return isoNaive(t.UTC()) + "+00:00"
}

// ISONaive writes t as Python isoformat() does for a naive value (no offset); a timestamp-without-zone column.
func ISONaive(t time.Time) string {
	return isoNaive(t)
}

// ISODate writes the calendar date as Python date.isoformat() does.
func ISODate(t time.Time) string {
	return t.Format(time.DateOnly)
}

// ClockTime writes the UTC wall time as strftime("%H:%M:%S") in a UTC session.
func ClockTime(t time.Time) string {
	return t.UTC().Format(time.TimeOnly)
}

func isoNaive(t time.Time) string {
	text := t.Format("2006-01-02T15:04:05")
	if micro := t.Nanosecond() / int(time.Microsecond); micro != 0 {
		text += "." + leftPad(strconv.Itoa(micro), 6)
	}

	return text
}

func leftPad(text string, width int) string {
	if len(text) >= width {
		return text
	}

	return strings.Repeat("0", width-len(text)) + text
}

// ISOTimePtr converts a nullable timestamptz column.
func ISOTimePtr(t *time.Time) *string {
	if t == nil {
		return nil
	}

	text := ISOTime(*t)

	return &text
}

// ISODatePtr converts a nullable date column.
func ISODatePtr(t *time.Time) *string {
	if t == nil {
		return nil
	}

	text := ISODate(*t)

	return &text
}

// Member is one key of an Object.
type Member struct {
	Key   string
	Value any
}

// Object is a JSON object that keeps its key order, the way a Python dict does. Result rows and pipeline rows use it
// because their keys are only known at run time.
type Object []Member

// MarshalJSON writes the members in order without HTML escaping.
func (o Object) MarshalJSON() ([]byte, error) {
	var buffer bytes.Buffer

	buffer.WriteByte('{')

	for index, member := range o {
		if index > 0 {
			buffer.WriteByte(',')
		}

		key, err := Marshal(member.Key)
		if err != nil {
			return nil, err
		}

		value, err := Marshal(member.Value)
		if err != nil {
			return nil, err
		}

		buffer.Write(key)
		buffer.WriteByte(':')
		buffer.Write(value)
	}

	buffer.WriteByte('}')

	return buffer.Bytes(), nil
}
