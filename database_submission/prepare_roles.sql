-- Run as the restore administrator on a new PostgreSQL database or Supabase project.
DO $roles$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'tripmind_user_api') THEN
        CREATE ROLE tripmind_user_api NOLOGIN;
    ELSIF EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'tripmind_user_api'
                  AND (rolcanlogin OR rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls OR rolreplication)) THEN
        RAISE EXCEPTION 'Existing tripmind_user_api role is not a restricted group';
    END IF;
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'tripmind_admin_api') THEN
        CREATE ROLE tripmind_admin_api NOLOGIN;
    ELSIF EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'tripmind_admin_api'
                  AND (rolcanlogin OR rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls OR rolreplication)) THEN
        RAISE EXCEPTION 'Existing tripmind_admin_api role is not a restricted group';
    END IF;
END
$roles$;
