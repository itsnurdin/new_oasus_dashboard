package apperror

import "strings"

const (
	memberPointer   = "pointer"
	memberParameter = "parameter"
	memberHeader    = "header"
)

// Violation is one rejected input: exactly one locator and a lower-case detail fragment.
type Violation struct {
	member string
	name   string
	detail string
}

// Body locates a violation in the request body by an RFC 6901 pointer in fragment form such as "#/lines/0/qty".
func Body(pointer, detail string) Violation {
	return Violation{member: memberPointer, name: pointer, detail: detail}
}

// Param locates a violation in a query or path parameter by its wire name.
func Param(name, detail string) Violation {
	return Violation{member: memberParameter, name: name, detail: detail}
}

// Header locates a violation in a request header by its name.
func Header(name, detail string) Violation {
	return Violation{member: memberHeader, name: name, detail: detail}
}

// Locator returns the wire member naming the input ("pointer", "parameter" or "header") and its value.
func (v Violation) Locator() (member, name string) { return v.member, v.name }

// Detail returns the lower-case fragment describing what is wrong with the input.
func (v Violation) Detail() string { return v.detail }

var pointerEscaper = strings.NewReplacer("~", "~0", "/", "~1")

// Pointer builds an RFC 6901 pointer in URI-fragment form from body member names and array indexes.
func Pointer(segments ...string) string {
	var builder strings.Builder

	builder.WriteString("#")

	for _, segment := range segments {
		builder.WriteString("/")
		builder.WriteString(pointerEscaper.Replace(segment))
	}

	return builder.String()
}
