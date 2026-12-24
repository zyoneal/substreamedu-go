package repository

import (
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

// TestCheckEnv covers the script that deploy.sh runs before it touches
// containers. Like the empty database test, it guards the first install.
func TestCheckEnv(t *testing.T) {
	script, err := filepath.Abs("../../../check-env.sh")
	if err != nil {
		t.Fatal(err)
	}
	secret := strings.Repeat("s3cr3t", 8)
	good := map[string]string{
		"SECRET_KEY":            secret + "a",
		"INTERNAL_SERVICE_KEY":  secret + "b",
		"REDIS_PASSWORD":        secret + "c",
		"POSTGRES_PASSWORD":     secret + "d",
		"POSTGRES_USER_APP":     "substream_app",
		"POSTGRES_PASSWORD_APP": secret + "e",
	}
	for _, tc := range []struct {
		name, key, value string
		ok               bool
	}{
		{name: "complete file", ok: true},
		{"quoted value", "SECRET_KEY", `"` + secret + `"`, true},
		{"windows line ending", "POSTGRES_USER_APP", "substream_app\r", true},
		{"missing token secret", "SECRET_KEY", "", false},
		{"short token secret", "SECRET_KEY", "short", false},
		{"short secret behind a comment", "SECRET_KEY", "short # " + secret, false},
		{"template value", "SECRET_KEY", "your_jwt_secret_key_min_32_chars", false},
		{"published internal key", "INTERNAL_SERVICE_KEY", "substreamedu_secret_internal_key_32_chars", false},
		{"published redis password", "REDIS_PASSWORD", "changeme_redis_pass_32_chars_min", false},
		{"published database password", "POSTGRES_PASSWORD_APP", "substream_pass", false},
		{"password that breaks the connection URL", "POSTGRES_PASSWORD_APP", secret + "@/", false},
		{"value that compose would interpolate", "SECRET_KEY", secret + "$abc", false},
		{"superuser as application role", "POSTGRES_USER_APP", "postgres", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var env strings.Builder
			for key, value := range good {
				if key == tc.key {
					value = tc.value
				}
				env.WriteString(key + "=" + value + "\n")
			}
			file := filepath.Join(t.TempDir(), "env")
			if err := os.WriteFile(file, []byte(env.String()), 0o600); err != nil {
				t.Fatal(err)
			}
			cmd := exec.CommandContext(t.Context(), "bash", script, file)
			cmd.Env = append(os.Environ(), "EXISTING_DATABASE=false")
			out, err := cmd.CombinedOutput()
			if (err == nil) != tc.ok {
				t.Fatalf("got error %v, output:\n%s", err, out)
			}
			if !tc.ok && !strings.Contains(string(out), tc.key) {
				t.Errorf("output does not name %s:\n%s", tc.key, out)
			}
			if strings.Contains(string(out), secret) {
				t.Errorf("output reveals a value:\n%s", out)
			}
		})
	}
	t.Run("existing database keeps its role", func(t *testing.T) {
		env := "POSTGRES_USER=postgres\n"
		for _, key := range []string{"SECRET_KEY", "INTERNAL_SERVICE_KEY", "REDIS_PASSWORD", "POSTGRES_PASSWORD"} {
			env += key + "=" + secret + "\n"
		}
		file := filepath.Join(t.TempDir(), "env")
		if err := os.WriteFile(file, []byte(env), 0o600); err != nil {
			t.Fatal(err)
		}
		check := func(existing, ok bool) {
			t.Helper()
			cmd := exec.CommandContext(t.Context(), "bash", script, file)
			cmd.Env = append(os.Environ(), "EXISTING_DATABASE="+strconv.FormatBool(existing))
			if out, err := cmd.CombinedOutput(); (err == nil) != ok {
				t.Errorf("existing=%v: got error %v, output:\n%s", existing, err, out)
			}
		}
		check(true, true)
		check(false, false)

		// The services would really use this published password.
		if err := os.WriteFile(file, []byte(env+"POSTGRES_PASSWORD_APP=postgres\n"), 0o600); err != nil {
			t.Fatal(err)
		}
		check(true, false)
	})
	t.Run("missing file", func(t *testing.T) {
		if exec.CommandContext(t.Context(), "bash", script, filepath.Join(t.TempDir(), "none")).Run() == nil {
			t.Fatal("a missing file was accepted")
		}
	})
}
