-- Production database roles (PRD NFK07, §13). Run once as a superuser, after the
-- first `bun run db:migrate` has been run as sipilah_owner.
--
--   sipilah_owner  owns the schema; used only to run migrations.
--   sipilah_app    what the running app connects as. It can append to audit_log
--                  but cannot change, delete, truncate it or switch its trigger
--                  off (only the owner could). Verified by
--                  src/server/audit.integration.test.ts.
--
-- Replace the passwords before running. Never commit real ones.

CREATE ROLE sipilah_owner LOGIN PASSWORD 'change-me-owner';
CREATE ROLE sipilah_app LOGIN PASSWORD 'change-me-app';

-- If the database already exists and was created by another role:
--   ALTER DATABASE sipilah OWNER TO sipilah_owner;
--   ALTER SCHEMA public OWNER TO sipilah_owner;
--   (and reassign tables: REASSIGN OWNED BY <old_role> TO sipilah_owner;)

GRANT CONNECT ON DATABASE sipilah TO sipilah_app;
GRANT USAGE ON SCHEMA public TO sipilah_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO sipilah_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO sipilah_app;

-- The audit trail is append-only for the app.
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM sipilah_app;

-- Tables created by future migrations get the same grants automatically.
ALTER DEFAULT PRIVILEGES FOR ROLE sipilah_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO sipilah_app;
ALTER DEFAULT PRIVILEGES FOR ROLE sipilah_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO sipilah_app;

-- Check (as sipilah_app): both must fail.
--   UPDATE audit_log SET reason = 'x';
--   ALTER TABLE audit_log DISABLE TRIGGER USER;
