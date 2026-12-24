package middleware

import "testing"

func TestTokenIdentifierIgnoresSignatureSpelling(t *testing.T) {
	// The IAM test asserts the same digest of "header.payload".
	const want = "e3febc57f3bd48b48df14b271f9905ab2574222b615ae766aa9b606f383a4a93"
	for _, token := range []string{"header.payload.sig8", "header.payload.sig9"} {
		if got := tokenIdentifier(token); got != want {
			t.Errorf("tokenIdentifier(%q) = %q, want %q", token, got, want)
		}
	}
}
