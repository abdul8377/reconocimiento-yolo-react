-- La base 'vigia' la crea Postgres por POSTGRES_DB.
-- Aquí solo creamos la base que necesita Evolution API.
SELECT 'CREATE DATABASE evolution'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'evolution')\gexec
