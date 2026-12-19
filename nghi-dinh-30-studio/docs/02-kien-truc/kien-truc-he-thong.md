# Kiến trúc hệ thống: ND30 Studio

## Công nghệ sử dụng
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons.
- **Lưu trữ cục bộ**: `localStorage` lưu danh sách bản nháp, lịch sử điểm số, giao diện sáng/tối.
- **Engine kiểm lỗi NĐ30**: Thuần TypeScript chạy phía client (`src/utils/nd30Auditor.ts`) — không cần API key vẫn hoạt động đầy đủ.

## Mô hình 5 Đợt (Code Web Không Khó × Antigravity)
- **Đợt 1 — Chuẩn bị & Khởi tạo**: `AGENTS.md`, `.agents/skills/`, `docs/01-yeu-cau/`.
- **Đợt 2 — Thiết kế giao diện & Mẫu A4**: Thiết kế hệ thống Light/Dark và khung xem trước chuẩn A4.
- **Đợt 3 — Xây dựng Core (Soạn thảo · Đánh giá · Chỉnh sửa)**: State, Rule Engine, Auto-fix, Export.
- **Đợt 4 — Kiểm thử & Tối ưu**: Kiểm tra TypeScript, build production, xác minh giao diện trình duyệt.
- **Đợt 5 — Triển khai & Vận hành**: Hướng dẫn deploy Netlify / Vercel và mở rộng mẫu văn bản mới.
