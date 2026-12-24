package service

import "testing"

func TestIsEmailVerified(t *testing.T) {
	for _, tc := range []struct {
		claims map[string]interface{}
		want   bool
	}{
		{map[string]interface{}{"email_verified": true}, true},
		{map[string]interface{}{"email_verified": "true"}, true},
		{map[string]interface{}{"email_verified": false}, false},
		{map[string]interface{}{"email_verified": "false"}, false},
		{map[string]interface{}{}, false},
	} {
		if got := isEmailVerified(tc.claims); got != tc.want {
			t.Errorf("isEmailVerified(%v) = %v, want %v", tc.claims, got, tc.want)
		}
	}
}
