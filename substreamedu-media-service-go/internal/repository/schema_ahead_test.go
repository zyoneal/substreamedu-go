package repository

import (
	"testing"

	"github.com/golang-migrate/migrate/v4/source/iofs"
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
