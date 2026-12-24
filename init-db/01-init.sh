#!/bin/bash
set -e

# FAANG Senior Pattern: Idempotent Database Initialization
# This script ensures that users, databases, and extensions exist regardless of the volume state.

echo "Starting FAANG-standard database initialization..."

# Use local socket connection (trusted internally) to ensure the root password matches our env
# This handles the case where the volume was created with a different password.
psql -v ON_ERROR_STOP=1 -v root_password="$POSTGRES_PASSWORD" -v app_password="${POSTGRES_PASSWORD_APP:-substream_pass}" --username "$POSTGRES_USER" --dbname "postgres" <<-EOSQL
    -- Ensure the postgres user has the correct password from environment
    ALTER USER postgres WITH PASSWORD :'root_password';
    
    -- Create dedicated application user
    SELECT 'CREATE USER substream_app' WHERE NOT EXISTS (SELECT FROM pg_user WHERE usename = 'substream_app')\gexec
    ALTER USER substream_app WITH PASSWORD :'app_password';

    -- Create databases
    SELECT 'CREATE DATABASE sse_iam' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'sse_iam')\gexec
    SELECT 'CREATE DATABASE substreamedu_dictionary' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'substreamedu_dictionary')\gexec
    SELECT 'CREATE DATABASE substreamedu_media' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'substreamedu_media')\gexec
    
    -- Grant privileges
    GRANT ALL PRIVILEGES ON DATABASE sse_iam TO substream_app;
    GRANT ALL PRIVILEGES ON DATABASE substreamedu_dictionary TO substream_app;
    GRANT ALL PRIVILEGES ON DATABASE substreamedu_media TO substream_app;
EOSQL

# Function to initialize a specific database
init_db_permissions() {
    local db_name=$1
    echo "Granting schema permissions on $db_name to substream_app..."
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$db_name" <<-EOSQL
        GRANT ALL ON SCHEMA public TO substream_app;
EOSQL
}

init_db_permissions "sse_iam"
init_db_permissions "substreamedu_dictionary"
init_db_permissions "substreamedu_media"

# Tables belong to each service's migrations; creating them here makes the
# migrations fail. Extensions are the exception: the application role may not
# create them.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "substreamedu_dictionary" <<-EOSQL
    CREATE EXTENSION IF NOT EXISTS pg_trgm;
    CREATE EXTENSION IF NOT EXISTS vector;
EOSQL

echo "Database initialization completed successfully!"
