-- Khung chương trình theo ngành (SE, SS). Chỉ thêm bảng/cột, không đổi dữ liệu cũ.

-- AlterTable
ALTER TABLE "users" ADD COLUMN "major_id" UUID;

-- AlterTable
ALTER TABLE "course_prerequisites" ADD COLUMN "min_score" DOUBLE PRECISION,
ADD COLUMN "alternative_group" INTEGER;

-- CreateTable
CREATE TABLE "majors" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "majors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_courses" (
    "major_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "semester" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "is_elective_group" BOOLEAN NOT NULL DEFAULT false,
    "equivalent_codes" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "curriculum_courses_pkey" PRIMARY KEY ("major_id","course_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "majors_code_key" ON "majors"("code");

-- CreateIndex
CREATE INDEX "curriculum_courses_course_id_idx" ON "curriculum_courses"("course_id");

-- CreateIndex
CREATE INDEX "users_major_id_idx" ON "users"("major_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_major_id_fkey" FOREIGN KEY ("major_id") REFERENCES "majors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_courses" ADD CONSTRAINT "curriculum_courses_major_id_fkey" FOREIGN KEY ("major_id") REFERENCES "majors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_courses" ADD CONSTRAINT "curriculum_courses_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RLS: không policy → anon/authenticated của Supabase không đọc/ghi qua REST.
ALTER TABLE public.majors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.curriculum_courses ENABLE ROW LEVEL SECURITY;
