package cache

import "testing"

func TestRevokedTokenKeyMatchesGateway(t *testing.T) {
	// The gateway test asserts the same digest of "header.payload".
	const want = "jwt:revoked:e3febc57f3bd48b48df14b271f9905ab2574222b615ae766aa9b606f383a4a93"
	for _, token := range []string{"header.payload.sig8", "header.payload.sig9"} {
		if got := revokedTokenKey(token); got != want {
			t.Errorf("revokedTokenKey(%q) = %q, want %q", token, got, want)
		}
	}
}
