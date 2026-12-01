// Package route turns one table of routes into both the Gin registrations and the OpenAPI operations.
package route

import (
	"github.com/gin-gonic/gin"
)

// APIPrefix is the versioned group every module mounts under; Describe documents each route beneath it.
const APIPrefix = "/api/v1"

// APIPrefixV2 is the group the v2 modules mount under; v2 routes answer RFC 9457 problems and the {data, meta} envelope.
const APIPrefixV2 = "/api/v2"

// Route is one endpoint; Status zero documents 200, and Request and Response are the documented types.
type Route struct {
	Method string
	Path   string
	Handle gin.HandlerFunc
	ID     string
	// Summary is the one-line OpenAPI summary.
	Summary string
	// Description is the longer OpenAPI text; it names the v1 behaviour the route keeps.
	Description string
	Request     any
	Response    any
	Status      int
	// ErrorStatuses adds error statuses to the common set.
	ErrorStatuses []int
}

// Mount registers each route at prefix plus its Path. The dashboard has no per-route permission: the API is reachable
// only from the web BFF on the compose network (D6), so there is no guard seam to pass.
func Mount(group *gin.RouterGroup, prefix string, routes []Route) {
	for _, entry := range routes {
		if entry.Handle == nil || entry.ID == "" {
			panic("route " + entry.Method + " " + prefix + entry.Path + " needs a handler and an operation id")
		}

		group.Handle(entry.Method, prefix+entry.Path, entry.Handle)
	}
}
