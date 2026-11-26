// Package response writes OASUS response bodies: the v1-compatible bodies the FastAPI answered with, {data} on the
// system probes, and RFC 9457 problems on failure.
package response

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"
)

// ContentTypeJSON is the media type of every success body.
const ContentTypeJSON = "application/json"

// Body is the envelope of the unversioned system routes (/health, /ready): the payload under data.
type Body struct {
	Data any `json:"data"`
}

// OK writes 200 with data inside the {data} envelope.
func OK(c *gin.Context, data any) {
	V1(c, Body{Data: data})
}

// V1 writes 200 with body serialised the way the FastAPI did (Starlette JSONResponse): compact, no HTML escaping, no
// trailing newline. The FE parses it unchanged when FRONTEND_OASUS_API_URL moves from the FastAPI to this API.
func V1(c *gin.Context, body any) {
	encoded, err := Marshal(body)
	if err != nil {
		_ = c.Error(fmt.Errorf("encoding response: %w", err))

		return
	}

	c.Data(http.StatusOK, ContentTypeJSON, encoded)
}

// Marshal encodes value compactly without escaping <, > and &, as Python json.dumps(ensure_ascii=False) does.
func Marshal(value any) ([]byte, error) {
	var buffer bytes.Buffer

	encoder := json.NewEncoder(&buffer)
	encoder.SetEscapeHTML(false)

	if err := encoder.Encode(value); err != nil {
		return nil, err
	}

	return bytes.TrimSuffix(buffer.Bytes(), []byte("\n")), nil
}
