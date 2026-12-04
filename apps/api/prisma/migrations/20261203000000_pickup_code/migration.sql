-- Mã nhận sách (NV-02): 4 số, chỉ có khi lượt Được giữ còn hiệu lực.
ALTER TABLE "borrow_requests" ADD COLUMN "pickup_code" TEXT;
CREATE UNIQUE INDEX "borrow_requests_pickup_code_key" ON "borrow_requests"("pickup_code");

-- Hạn giữ khi demo: 2 → 5 phút (bỏ qua nếu nhóm đã tự chỉnh giá trị khác 2).
UPDATE "system_configs" SET "value" = '5'::jsonb WHERE "key" = 'demoHoldDurationMinutes' AND "value" = '2'::jsonb;
