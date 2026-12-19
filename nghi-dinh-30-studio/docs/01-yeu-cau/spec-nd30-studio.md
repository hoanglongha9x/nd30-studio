# Đặc tả yêu cầu: ND30 Studio

## 1. Bối cảnh & Mục tiêu
Xây dựng ứng dụng web hỗ trợ **Tạo mới**, **Đánh giá tuân thủ**, và **Chỉnh sửa chuẩn hóa** văn bản hành chính Việt Nam theo **Nghị định 30/2020/NĐ-CP**, lấy mẫu công văn gốc:
- Số hiệu: `05/THPTMH-VP`
- Cơ quan: `SỞ GIÁO DỤC VÀ ĐÀO TẠO` / `TRƯỜNG THPT MẪU MINH HỌA`
- Địa danh ngày tháng: `Gia Lai, ngày 05 tháng 3 năm 2026`
- Trích yếu: `V/v tổ chức tập huấn nghiệp vụ công tác văn thư năm 2026`
- Ký bởi: `KT. HIỆU TRƯỞNG` / `PHÓ HIỆU TRƯỞNG` — `Nguyễn Văn An`

## 2. Nguồn tham chiếu cấu trúc
- Cấu trúc dự án & giao diện theo phong cách **Code Web Không Khó — Agent Hub** kết hợp **Antigravity**:
  - `AGENTS.md` + `.agents/skills/` + `docs/`
  - Giao diện sáng/tối tinh gọn, điểm nhấn Indigo `#4f46e5`, modal giải thích cấu trúc thư mục.
  - Quy trình 5 đợt (`Đợt 1` -> `Đợt 5`) với prompt mẫu có thể sao chép trực tiếp vào Antigravity.

## 3. Tính năng cốt lõi
1. **Soạn thảo (Create)**: Biểu mẫu cấu trúc + Xem trước A4 trực tiếp (Times New Roman) + In/PDF + Xuất file `.doc` (Word) + Sao chép văn bản.
2. **Đánh giá (Audit)**: Chấm điểm tự động 100 điểm theo 7 nhóm tiêu chí NĐ30 + Danh sách lỗi/cảnh báo/đạt + Tự động sửa 1 chạm.
3. **Chỉnh sửa (Edit & Polish)**: Gợi ý chuẩn hóa hành chính + Sửa lỗi chính tả/dấu câu/khoảng trắng + Tạo prompt Antigravity.
4. **Quy trình & Antigravity (Hub)**: 4 bước theo đúng mẫu Code Web Không Khó (Chuẩn bị công cụ, Quy trình 5 Đợt, Vòng đời SDLC, Tra cứu Skill & Quy chuẩn NĐ30).
