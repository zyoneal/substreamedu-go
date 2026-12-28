package repository

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/golang-migrate/migrate/v4"
	"github.com/golang-migrate/migrate/v4/source/iofs"
	"github.com/jackc/pgx/v5"
)

// TestMigrationsOnEmptyDatabase installs every service schema the way a new
// server does: init-db prepares PostgreSQL, then migrations run as the
// application role. It lives here because this schema needs the most from
// init-db.
func TestMigrationsOnEmptyDatabase(t *testing.T) {
	if testing.Short() {
		t.Skip("starts a PostgreSQL container")
	}
	if err := exec.CommandContext(t.Context(), "docker", "info").Run(); err != nil {
		if os.Getenv("CI") != "" {
			t.Fatalf("Docker is required in CI: %v", err)
		}
		t.Skip("Docker is not available")
	}
	root, err := filepath.Abs("../../..")
	if err != nil {
		t.Fatal(err)
	}
	address := startPostgres(t, filepath.Join(root, "init-db", "01-init.sh"))

	for _, tc := range []struct{ service, database, options string }{
		{"iam", "sse_iam", ""},
		{"dictionary", "substreamedu_dictionary", ""},
		{"media", "substreamedu_media", ""},
		{"notification", "sse_iam", "&x-migrations-table=schema_migrations_notification"},
	} {
		t.Run(tc.service, func(t *testing.T) {
			dir := filepath.Join(root, "substreamedu-"+tc.service+"-service-go", "internal", "repository", "migrations")
			src, err := iofs.New(os.DirFS(dir), ".")
			if err != nil {
				t.Fatal(err)
			}
			m, err := migrate.NewWithSourceInstance("iofs", src, appDSN(address, tc.database)+tc.options)
			if err != nil {
				t.Fatal(err)
			}
			defer m.Close()
			if err := m.Up(); err != nil {
				t.Fatalf("migrations failed: %v", err)
			}
		})
	}
	t.Run("word levels", func(t *testing.T) { checkWordLevels(t, appDSN(address, "substreamedu_dictionary")) })
	t.Run("adopted words", func(t *testing.T) { checkAdoptedWords(t, appDSN(address, "substreamedu_dictionary")) })
	t.Run("word edit", func(t *testing.T) { CheckWordEdit(t, appDSN(address, "substreamedu_dictionary")) })
	t.Run("request errors", func(t *testing.T) { CheckRequestErrors(t, appDSN(address, "substreamedu_dictionary")) })
	t.Run("import and export", func(t *testing.T) { CheckImportExport(t, appDSN(address, "substreamedu_dictionary")) })
	t.Run("learning due", func(t *testing.T) { CheckLearningDue(t, appDSN(address, "substreamedu_dictionary")) })
}

// These checks come from the external test package: they need the service,
// which imports this package.
var CheckImportExport, CheckLearningDue, CheckRequestErrors, CheckWordEdit func(t *testing.T, dsn string)

// appPassword differs from the init script default, as it does on a server.
const appPassword = "app-password-from-env"

func appDSN(address, database string) string {
	return "postgres://substream_app:" + appPassword + "@" + address + "/" + database + "?sslmode=disable"
}

// startPostgres runs the production database image with the given init script
// and returns its address once the script has finished.
func startPostgres(t *testing.T, initScript string) string {
	t.Helper()
	docker := func(args ...string) string {
		t.Helper()
		out, err := exec.CommandContext(t.Context(), "docker", args...).CombinedOutput()
		if err != nil {
			t.Fatalf("docker %s: %v\n%s", args[0], err, out)
		}
		return strings.TrimSpace(string(out))
	}

	const image = "pgvector/pgvector:pg15"
	if exec.CommandContext(t.Context(), "docker", "image", "inspect", image).Run() != nil {
		docker("pull", "--quiet", image)
	}
	id := docker("create", "-e", "POSTGRES_PASSWORD=it's-quoted", "-e", "POSTGRES_PASSWORD_APP="+appPassword, "-p", "127.0.0.1::5432", image)
	t.Cleanup(func() {
		// The test context is already cancelled here.
		_ = exec.CommandContext(context.Background(), "docker", "rm", "--force", "--volumes", id).Run()
	})
	docker("cp", initScript, id+":/docker-entrypoint-initdb.d/")
	docker("start", id)
	address := docker("port", id, "5432/tcp")

	// During init PostgreSQL listens on a local socket only, so a successful
	// TCP connection means that the script is done.
	for deadline := time.Now().Add(time.Minute); time.Now().Before(deadline); time.Sleep(500 * time.Millisecond) {
		ctx, cancel := context.WithTimeout(t.Context(), 2*time.Second)
		conn, err := pgx.Connect(ctx, appDSN(address, "substreamedu_dictionary"))
		cancel()
		if err == nil {
			_ = conn.Close(t.Context())
			return address
		}
	}
	t.Fatalf("PostgreSQL did not become ready:\n%s", docker("logs", "--tail", "40", id))
	return ""
}
