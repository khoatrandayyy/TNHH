-- GĐ2 – Thư viện thông minh (#24): chỉ thêm bảng / cột, không đổi bảng GĐ1.
-- CreateEnum
CREATE TYPE "CourseProgressStatus" AS ENUM ('DaHoc', 'DangHoc', 'KyToi', 'SauNay');

-- CreateEnum
CREATE TYPE "MaterialKind" AS ENUM ('GiaoTrinhChinh', 'ThamKhao');

-- AlterTable
ALTER TABLE "titles" ADD COLUMN     "soft_copy_url" TEXT;

-- CreateTable
CREATE TABLE "courses" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_prerequisites" (
    "course_id" UUID NOT NULL,
    "prerequisite_id" UUID NOT NULL,

    CONSTRAINT "course_prerequisites_pkey" PRIMARY KEY ("course_id","prerequisite_id")
);

-- CreateTable
CREATE TABLE "student_course_progress" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "term" TEXT NOT NULL,
    "status" "CourseProgressStatus" NOT NULL,
    "score" DOUBLE PRECISION,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "student_course_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_materials" (
    "course_id" UUID NOT NULL,
    "title_id" UUID NOT NULL,
    "kind" "MaterialKind" NOT NULL,

    CONSTRAINT "course_materials_pkey" PRIMARY KEY ("course_id","title_id")
);

-- CreateTable
CREATE TABLE "chat_daily_usage" (
    "user_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "chat_daily_usage_pkey" PRIMARY KEY ("user_id","day")
);

-- CreateIndex
CREATE UNIQUE INDEX "courses_code_key" ON "courses"("code");

-- CreateIndex
CREATE INDEX "course_prerequisites_prerequisite_id_idx" ON "course_prerequisites"("prerequisite_id");

-- CreateIndex
CREATE INDEX "student_course_progress_user_id_status_idx" ON "student_course_progress"("user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "student_course_progress_user_id_course_id_key" ON "student_course_progress"("user_id", "course_id");

-- CreateIndex
CREATE INDEX "course_materials_title_id_idx" ON "course_materials"("title_id");

-- AddForeignKey
ALTER TABLE "course_prerequisites" ADD CONSTRAINT "course_prerequisites_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_prerequisites" ADD CONSTRAINT "course_prerequisites_prerequisite_id_fkey" FOREIGN KEY ("prerequisite_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_course_progress" ADD CONSTRAINT "student_course_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_course_progress" ADD CONSTRAINT "student_course_progress_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_materials" ADD CONSTRAINT "course_materials_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_materials" ADD CONSTRAINT "course_materials_title_id_fkey" FOREIGN KEY ("title_id") REFERENCES "titles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_daily_usage" ADD CONSTRAINT "chat_daily_usage_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- RLS cho mọi bảng GĐ2: không policy → anon/authenticated của Supabase không đọc/ghi qua REST.
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_prerequisites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_course_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_daily_usage ENABLE ROW LEVEL SECURITY;
