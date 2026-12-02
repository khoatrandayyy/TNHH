-- Tiện ích tìm kiếm tiếng Việt (SV-01, NFR-04): unaccent (bỏ dấu) + pg_trgm (gõ gần đúng).
-- Trên Supabase, extension đặt trong schema "extensions" (đã nằm trong search_path);
-- ở Postgres thường thì đặt trong schema mặc định.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'extensions') THEN
    CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;
    CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
  ELSE
    CREATE EXTENSION IF NOT EXISTS unaccent;
    CREATE EXTENSION IF NOT EXISTS pg_trgm;
  END IF;
END
$$;

-- unaccent() chỉ là STABLE nên không dùng được trong index/trigger ổn định.
-- Bọc lại thành hàm IMMUTABLE, gọi kèm từ điển cụ thể, theo đúng schema đang chứa extension.
DO $$
DECLARE
  ext_schema text;
BEGIN
  SELECT n.nspname INTO ext_schema
  FROM pg_extension e
  JOIN pg_namespace n ON n.oid = e.extnamespace
  WHERE e.extname = 'unaccent';

  EXECUTE format(
    'CREATE OR REPLACE FUNCTION public.immutable_unaccent(input text) RETURNS text '
    'LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT AS '
    '$body$ SELECT %I.unaccent(%L::regdictionary, input) $body$',
    ext_schema,
    ext_schema || '.unaccent'
  );
END
$$;
