# ND30 Studio

Ứng dụng web soạn thảo, kiểm tra thể thức, chỉnh sửa và xuất/nhập file Word (`.docx` OOXML) chuẩn **Phụ lục I Nghị định 30/2020/NĐ-CP**.

## Tính năng chính
- **6 loại văn bản chuẩn**: Công văn (`CV`), Thông báo (`TB`), Tờ trình (`TTr`), Kế hoạch (`KH`), Quyết định (`QĐ`), Giấy mời (`GM`).
- **Hỗ trợ Bảng biểu xuyên suốt 4 lớp** (`Import → Editor → Preview → Export .docx`): sửa trực tiếp ô dữ liệu, thêm/xóa hàng & cột, đổi căn lề cột, lặp dòng tiêu đề khi ngắt trang (`tableHeader: true`, `cantSplit: true`).
- **Soạn thảo gọn gàng**: khối văn bản đa dòng tự giãn chiều cao (mỗi dòng Enter là 1 đoạn mới), tự động in đậm tiêu đề mục lớn (`I.`, `II.`, `PHẦN`, `MỤC`) và quy chuẩn Quyết định (`Căn cứ` nghiêng, `QUYẾT ĐỊNH:` căn giữa đậm, `Điều <n>.` đậm).
- **Đánh giá chuẩn hóa 0–100**: tách **Thể thức văn bản** & **Định dạng OOXML gốc**, bắt lỗi ghi giờ tắt (`7h30`, `8h00`, `23h00`), chuỗi bảng thô `[Bảng nội dung]`, bảng thiếu tiêu đề/ô trống bất thường kèm diff trước/sau & tự động sửa.
- **Tích hợp Gemini AI tùy chọn (client-side)**: ẩn danh PII (`[HO_TEN]`, `[CCCD]`, `[EMAIL]`, `[SDT]`, từ khóa bổ sung) và kiểm tra toàn vẹn placeholder trước khi áp dụng.
- **Hồ sơ đơn vị & Sao lưu JSON**: lưu thông tin đơn vị mặc định, tự động lưu bản nháp và xuất/nhập JSON.

## Chạy local

```bash
cd nghi-dinh-30-studio
npm install
npm run dev
```

## Kiểm thử & Build

```bash
npm run lint
node scripts/test-tables-roundtrip.ts
node scripts/test-real-world-docx.ts
node scripts/test-docx-audit.ts
node scripts/test-types-and-pii.ts
node scripts/test-polish.ts
npm run build
```

## Triển khai Vercel
- **Root Directory**: `nghi-dinh-30-studio`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Framework Preset**: `Vite`
