package middleware

import (
	"fmt"
	"mime"
	"net/http"

	"github.com/klauspost/compress/gzhttp"
)

// uncompressedMediaTypes keeps a future SSE stream flushing event by event.
var uncompressedMediaTypes = map[string]bool{
	"text/event-stream": true,
}

// Compress wraps the whole server handler so responses are gzip or zstd encoded for clients that ask. The month-wide
// pipeline/all body is several megabytes of repetitive CSV text, so this is the biggest single latency win.
func Compress(next http.Handler) (http.Handler, error) {
	wrap, err := gzhttp.NewWrapper(gzhttp.ContentTypeFilter(compressible))
	if err != nil {
		return nil, fmt.Errorf("building the compression wrapper: %w", err)
	}

	return wrap(next), nil
}

// compressible keeps gzhttp's default filter for already compressed media and adds uncompressedMediaTypes.
func compressible(contentType string) bool {
	mediaType, _, err := mime.ParseMediaType(contentType)
	if err == nil && uncompressedMediaTypes[mediaType] {
		return false
	}

	return gzhttp.DefaultContentTypeFilter(contentType)
}
