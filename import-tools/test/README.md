# Import idempotency integration check

The integration test requires a disposable, initially empty database with the project's public schema and a local PostgREST API at `http://127.0.0.1:55433`. It inserts synthetic records and applies generated workbooks. Never point it at a real database or a proxy to one.

The repository currently lacks a complete schema migration history. To recreate the environment used for this check, export the linked database's **schema only** (no table data) to a temporary file:

```sh
supabase db dump --linked --schema public --file /private/tmp/hmu-import-schema.sql
docker run -d --name hmu-import-idempotency-db -e POSTGRES_PASSWORD=hmu-local-test-only -p 127.0.0.1:55432:5432 -p 127.0.0.1:55433:3000 public.ecr.aws/supabase/postgres:17.6.1.140
docker exec hmu-import-idempotency-db pg_isready -U postgres
docker cp /private/tmp/hmu-import-schema.sql hmu-import-idempotency-db:/tmp/hmu-import-schema.sql
docker exec hmu-import-idempotency-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f /tmp/hmu-import-schema.sql
docker run -d --name hmu-import-idempotency-api --network container:hmu-import-idempotency-db -e PGRST_DB_URI=postgres://postgres:hmu-local-test-only@127.0.0.1:5432/postgres -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=postgres -e PGRST_JWT_SECRET=local-idempotency-secret-at-least-32-chars public.ecr.aws/supabase/postgrest:v14.14
npm --prefix import-tools run build
cd import-tools
IMPORT_IDEMPOTENCY_TEST_URL=http://127.0.0.1:55433 node --test test/idempotency.integration.test.js
```

If the database is not ready, wait for `pg_isready` to succeed before loading the schema. Each run requires a fresh empty database. Remove the disposable containers and temporary schema export after the check. The regular `npm test` skips this integration check unless the local test URL is set.
