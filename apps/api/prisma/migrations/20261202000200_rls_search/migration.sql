-- 1) Tìm kiếm có / không dấu: name_search = lower(unaccent(name)), điền bằng trigger.
--    (Không dùng cột sinh để Prisma không tạo drift.)
CREATE OR REPLACE FUNCTION public.titles_set_name_search() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.name_search := lower(public.immutable_unaccent(NEW.name));
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS titles_name_search ON public.titles;
CREATE TRIGGER titles_name_search
  BEFORE INSERT OR UPDATE OF name ON public.titles
  FOR EACH ROW EXECUTE FUNCTION public.titles_set_name_search();

-- 2) RLS trên MỌI bảng nghiệp vụ. Không có policy = vai trò anon/authenticated của Supabase
--    không đọc/ghi được qua REST. NestJS kết nối bằng chủ sở hữu bảng (postgres) nên không bị chặn.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.titles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.copies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.borrow_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminder_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public._prisma_migrations ENABLE ROW LEVEL SECURITY;

-- 3) notifications: SV chỉ đọc thông báo của chính mình (Realtime tuân theo RLS),
--    và bảng được phát qua Supabase Realtime.
--    Bọc trong IF EXISTS để shadow database của `prisma migrate dev` (không có schema auth) vẫn chạy.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN
    DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
    EXECUTE 'CREATE POLICY notifications_select_own ON public.notifications '
            'FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id)';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
     ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications';
  END IF;
END
$$;
