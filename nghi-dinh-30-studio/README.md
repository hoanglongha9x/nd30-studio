# ND30 Studio (v1.0)

Ứng dụng web soạn thảo, đánh giá thể thức, chỉnh sửa và xuất/nhập file Word (`.docx` OOXML) chuẩn **Phụ lục I Nghị định 30/2020/NĐ-CP**, tổ chức theo cấu trúc mở **Code Web Không Khó × Google Antigravity**.

## Tính năng chính
- **Hỗ trợ 6 loại văn bản**: Công văn (`CV`), Thông báo (`TB`), Tờ trình (`TTr`), Kế hoạch (`KH`), Quyết định (`QĐ`), Giấy mời (`GM`).
- **Xem trước & Xuất `.docx` chuẩn OOXML**: Khổ A4 (`210×297mm`), lề `20-20-30-15mm`, font `Times New Roman`, header/footer 2 cột không viền, số trang căn giữa ở header và ẩn trang 1 (`<w:titlePg/>`).
- **Nhập `.docx` & Đánh giá 2 nhóm**: Bóc tách trực tiếp `word/document.xml`, `word/styles.xml`, `word/_rels/document.xml.rels`; chấm điểm chuẩn hóa **`0–100`** (tách **Thể thức văn bản** & **Định dạng OOXML gốc**) kèm diff trước/sau.
- **Tích hợp Gemini AI tùy chọn (client-side)**: Người dùng tự nhập API key (lưu ở `localStorage`), bật sẵn ẩn danh PII (`[HO_TEN]`, `[CCCD]`, `[EMAIL]`, `[SDT]`, từ khóa tùy chọn) và kiểm tra toàn vẹn placeholder trước khi áp dụng.
- **Hồ sơ đơn vị & Sao lưu JSON**: Lưu thông tin đơn vị mặc định, tự động lưu bản nháp, xuất/nhập sao lưu JSON.

## Chạy local

```bash
cd nghi-dinh-30-studio
npm install
npm run dev
```

## Kiểm thử & Build

```bash
npm run lint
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
- Không cần cấu hình biến môi trường server (`.env`). File [vercel.json](./vercel.json) đã cấu hình sẵn SPA rewrite fallback và cache cho `/assets/*`.
