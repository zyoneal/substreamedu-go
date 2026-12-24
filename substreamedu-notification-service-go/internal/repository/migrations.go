// Package repository provides data access layer and database migrations.
package repository

import (
	"embed"
	"errors"
	"fmt"
	"io/fs"
	"strings"

	"github.com/golang-migrate/migrate/v4"
	_ "github.com/golang-migrate/migrate/v4/database/postgres"
	"github.com/golang-migrate/migrate/v4/source"
	"github.com/golang-migrate/migrate/v4/source/iofs"
	"go.uber.org/zap"
)

//go:embed migrations/*.sql
var migrationsFS embed.FS

// RunMigrations runs all database migrations using golang-migrate.
func RunMigrations(dsn string, logger *zap.Logger) error {
	d, err := iofs.New(migrationsFS, "migrations")
	if err != nil {
		return fmt.Errorf("could not create iofs source: %w", err)
	}

	migrationDSN := dsn
	if !strings.Contains(migrationDSN, "x-migrations-table=") {
		sep := "?"
		if strings.Contains(migrationDSN, "?") {
			sep = "&"
		}
		migrationDSN = migrationDSN + sep + "x-migrations-table=schema_migrations_notification"
	}

	m, err := migrate.NewWithSourceInstance("iofs", d, migrationDSN)
	if err != nil {
		return fmt.Errorf("could not create migrate instance: %w", err)
	}
	defer m.Close()

	return applyMigrations(m, d, logger)
}

// applyMigrations upgrades the schema, or leaves it alone when it is already
// newer than this build. A dirty schema is an error.
func applyMigrations(m *migrate.Migrate, src source.Driver, logger *zap.Logger) error {
	version, dirty, err := m.Version()
	if err != nil && !errors.Is(err, migrate.ErrNilVersion) {
		return fmt.Errorf("could not read schema version: %w", err)
	}
	if err == nil && !dirty {
		ahead, err := schemaAhead(src, version)
		if err != nil {
			return fmt.Errorf("could not compare schema versions: %w", err)
		}
		if ahead {
			logger.Warn("Database schema is newer than this build, skipping migrations", zap.Uint("version", version))
			return nil
		}
	}

	if err := m.Up(); err != nil && err != migrate.ErrNoChange {
		return fmt.Errorf("could not run up migrations: %w", err)
	}

	logger.Info("Database migrations applied successfully")
	return nil
}

// schemaAhead reports whether the database is newer than the embedded
// migrations. This is expected after a release that migrated is rolled back.
func schemaAhead(src source.Driver, current uint) (bool, error) {
	latest, err := src.First()
	if err != nil {
		return false, err
	}
	for {
		next, err := src.Next(latest)
		if errors.Is(err, fs.ErrNotExist) {
			return current > latest, nil
		}
		if err != nil {
			return false, err
		}
		latest = next
	}
}
