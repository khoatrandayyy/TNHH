-- Kỳ hiện tại của SV trong khung ngành (0 = kỳ dự bị); NULL = chưa khai.
ALTER TABLE "users" ADD COLUMN "current_semester" INTEGER;
ALTER TABLE "users" ADD CONSTRAINT "users_current_semester_range" CHECK ("current_semester" BETWEEN 0 AND 9);

-- Tóm tắt đầu sách: thư viện viết, hoặc AI viết lần đầu có SV hỏi rồi lưu lại.
ALTER TABLE "titles" ADD COLUMN "summary" TEXT;
ALTER TABLE "titles" ADD COLUMN "summary_ai_drafted" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "titles" ADD COLUMN "summary_updated_at" TIMESTAMPTZ(6);
