package repository

import (
	"io"
	"testing"

	"github.com/golang-migrate/migrate/v4"
	"github.com/golang-migrate/migrate/v4/database"
	"github.com/golang-migrate/migrate/v4/source/iofs"
	"go.uber.org/zap"
)

func TestSchemaAhead(t *testing.T) {
	src, err := iofs.New(migrationsFS, "migrations")
	if err != nil {
		t.Fatal(err)
	}
	latest, err := src.First()
	if err != nil {
		t.Fatal(err)
	}
	for next, err := src.Next(latest); err == nil; next, err = src.Next(latest) {
		latest = next
	}
	for version, want := range map[uint]bool{latest: false, latest + 1: true} {
		got, err := schemaAhead(src, version)
		if err != nil || got != want {
			t.Errorf("schemaAhead(%d) = %v, %v; want %v", version, got, err, want)
		}
	}
}

// fakeDB records what the migration runner does to a database.
type fakeDB struct {
	version, runs int
	dirty         bool
}

func (f *fakeDB) Open(string) (database.Driver, error) { return f, nil }
func (f *fakeDB) Close() error                         { return nil }
func (f *fakeDB) Lock() error                          { return nil }
func (f *fakeDB) Unlock() error                        { return nil }
func (f *fakeDB) Drop() error                          { return nil }
func (f *fakeDB) Version() (int, bool, error)          { return f.version, f.dirty, nil }

// Run reads the whole migration, as a real driver does: migrate still writes to
// it from another goroutine.
func (f *fakeDB) Run(migration io.Reader) error {
	f.runs++
	_, err := io.Copy(io.Discard, migration)
	return err
}

func (f *fakeDB) SetVersion(version int, dirty bool) error {
	f.version, f.dirty = version, dirty
	return nil
}

func TestApplyMigrations(t *testing.T) {
	const ahead = 1 << 30
	for _, tc := range []struct {
		name             string
		db               fakeDB
		wantRun, wantErr bool
	}{
		{"empty database is migrated", fakeDB{version: database.NilVersion}, true, false},
		{"newer schema is left alone", fakeDB{version: ahead}, false, false},
		{"dirty schema stops the start", fakeDB{version: 1, dirty: true}, false, true},
		{"dirty newer schema stops the start", fakeDB{version: ahead, dirty: true}, false, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			src, err := iofs.New(migrationsFS, "migrations")
			if err != nil {
				t.Fatal(err)
			}
			db := tc.db
			m, err := migrate.NewWithInstance("iofs", src, "fake", &db)
			if err != nil {
				t.Fatal(err)
			}
			err = applyMigrations(m, src, zap.NewNop())
			if (err != nil) != tc.wantErr || (db.runs > 0) != tc.wantRun {
				t.Errorf("got error %v after %d migrations", err, db.runs)
			}
			if !tc.wantRun && db.version != tc.db.version {
				t.Errorf("version changed from %d to %d", tc.db.version, db.version)
			}
		})
	}
}
