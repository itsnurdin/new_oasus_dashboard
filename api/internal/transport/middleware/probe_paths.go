package middleware

import "slices"

const (
	healthPath = "/health"
	readyPath  = "/ready"
)

// One slice backs three decisions — the access log skips these paths, rate limiting
// exempts them, and the composition root excludes them from compression — so they
// cannot drift apart the way separately maintained lists would.
var probePaths = []string{healthPath, readyPath}

// ProbePaths returns the liveness and readiness paths this package treats
// specially. Exported so the layer that registers those routes can assert the lists have
// not drifted apart. The
// result is a copy: a caller that sorts or appends to it must not reach the originals.
func ProbePaths() []string {
	return slices.Clone(probePaths)
}

func isProbePath(path string) bool {
	return slices.Contains(probePaths, path)
}
