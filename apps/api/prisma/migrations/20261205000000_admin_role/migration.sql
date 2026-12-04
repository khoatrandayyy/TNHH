-- Vai trò Quản trị viên và khoá tài khoản. Chỉ thêm.

-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'AD';

-- AlterTable
ALTER TABLE "users" ADD COLUMN "disabled_at" TIMESTAMPTZ(6);
