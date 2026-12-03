## Mô tả

<!-- Thay đổi gì, vì sao. -->

## User story / issue liên quan

<!-- VD: SV-03, NV-01, #27 -->

## Giao diện (bắt buộc nếu sửa `apps/web`)

Theo [docs/design/ui-ux-constraints.md](../docs/design/ui-ux-constraints.md), mục 11:

- [ ] Chức năng, bước, trường và câu chữ nghiệp vụ khớp SRS và plan; không thêm, không bớt.
- [ ] Màn chưa có Stitch: đã dựng theo mẫu màn gần nhất ở mục 10, không có kiểu mới.
- [ ] Thiếu sót trong luồng (nếu thấy) đã được ghi lại, không tự sửa.
- [ ] Đúng token màu, không màu lạ; tối đa một nút cam.
- [ ] Be Vietnam Pro, số thẳng cột.
- [ ] Nhãn trạng thái có icon + chữ, đúng bảng mục 2.
- [ ] Có trạng thái rỗng / đang tải / lỗi.
- [ ] Focus thấy được, vùng bấm ≥ 44, `aria-label` cho nút icon.
- [ ] Chuyển động ≤ 300ms, tắt khi giảm chuyển động.
- [ ] Không cuộn ngang ở 375px (SV).
- [ ] Ảnh chụp trước/sau ở 375px và 1440px (dán bên dưới)

## Kiểm tra

- [ ] `pnpm --filter @dt06/web test`
- [ ] `pnpm --filter @dt06/web lint`
- [ ] `pnpm --filter @dt06/web build`
