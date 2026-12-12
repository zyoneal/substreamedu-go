package repository

import (
	"strings"
	"testing"
)

func TestGenerateInviteCode_FormatAndUnambiguousAlphabet(t *testing.T) {
	seen := make(map[string]bool, 100)
	ambiguous := "0O1IL"

	for i := 0; i < 100; i++ {
		code, err := GenerateInviteCode()
		if err != nil {
			t.Fatalf("GenerateInviteCode error: %v", err)
		}
		if len(code) != 9 || code[4] != '-' {
			t.Fatalf("expected XXXX-XXXX format, got %q", code)
		}
		if strings.ContainsAny(code, ambiguous) {
			t.Fatalf("code %q contains ambiguous character from %q", code, ambiguous)
		}
		if seen[code] {
			t.Fatalf("duplicate code generated in 100 iterations: %q", code)
		}
		seen[code] = true
	}
}

func TestNormalizeInviteCode_EdgeCases(t *testing.T) {
	cases := []struct {
		in   string
		want string
	}{
		{"ab23-cd45", "AB23-CD45"},
		{"  ab23 cd45  ", "AB23-CD45"},
		{"AB23CD45", "AB23-CD45"},
		{"ab23--cd45", "AB23-CD45"},
		{"   ", ""},
		{"short", "SHORT"},
	}
	for _, tc := range cases {
		if got := NormalizeInviteCode(tc.in); got != tc.want {
			t.Errorf("NormalizeInviteCode(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
}
