package config

import (
	"strings"
	"testing"
)

func TestValidateSecrets(t *testing.T) {
	valid := strings.Repeat("k", 32)
	for _, name := range []string{"SECRET_KEY", "INTERNAL_SERVICE_KEY"} {
		for _, tc := range []struct {
			value string
			valid bool
		}{{"", false}, {valid[1:], false}, {valid, true}} {
			t.Setenv("SECRET_KEY", valid)
			t.Setenv("INTERNAL_SERVICE_KEY", valid)
			t.Setenv(name, tc.value)
			err := Load().Validate()
			if (err == nil) != tc.valid {
				t.Errorf("%s with %d characters: got error %v", name, len(tc.value), err)
			}
			if err != nil && !strings.Contains(err.Error(), name) {
				t.Errorf("error does not name %s: %v", name, err)
			}
		}
	}
}
