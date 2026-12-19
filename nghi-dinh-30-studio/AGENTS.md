# AGENTS.md — ND30 Studio (Single Source of Truth)

> **NGUỒN SỰ THẬT DUY NHẤT (SINGLE SOURCE OF TRUTH):** Mọi thay đổi mã nguồn, biểu mẫu, xem trước A4, chấm điểm tự động và xuất file trong `nghi-dinh-30-studio/` **BẮT BUỘC** tuân thủ tuyệt đối **Phụ lục I Nghị định 30/2020/NĐ-CP** được khóa cứng tại `.agents/skills/nd30-compliance/SKILL.md`.

## Quy chuẩn cứng không được thay đổi

1. **Khổ giấy & Căn lề chuẩn A4**:
   - Kích thước: `210mm × 297mm` (portrait)
   - Lề trên: `20mm` | Lề dưới: `20mm` | Lề trái: `30mm` | Lề phải: `15mm`
   - Font chữ bắt buộc: **Times New Roman**, màu đen (`#000000`)
2. **Kiểm tra kỹ thuật (Regex / Schema)**: Đọc chi tiết tại `.agents/skills/nd30-compliance/SKILL.md` trước khi sửa `src/utils/nd30Auditor.ts`, `src/components/PaperPreview.tsx` hoặc `src/data/templates.ts`.
   - Quốc hiệu & Tiêu ngữ
   - Số ký hiệu công văn (`Số: XX/CQBH-ĐVST`)
   - Ngày tháng: ngày `01–09` có số `0`; tháng `01–02` có số `0`; tháng `3–9` **không** có số `0`
   - Dấu câu `;` và `.` ở `Kính gửi` / `Nơi nhận`
   - Dấu kết thúc nội dung `./.`
   - Quyền hạn ký: `KT.`, `TL.`, `TUQ.` (và các biến thể hợp lệ `TM.`, `Q.` nếu có)
3. **Chuẩn đối chiếu mặc định (Baseline 100/100)**:
   - Mẫu gốc trong `src/data/templates.ts` (`SAMPLE_CONG_VAN_DOC`, số `05/THPTMH-VP` — đối chiếu từ bản PDF/Word `Cong_van_chuan_ND30.docx`) **phải luôn đạt đúng `100/100`** khi chạy `auditDocument()`.

## Cấu trúc dự án (Code Web Không Khó × Antigravity)

- `AGENTS.md`: Điểm vào ngữ cảnh & quy tắc khóa cứng.
- `.agents/skills/`:
  - `nd30-compliance/SKILL.md`: **Nguồn sự thật duy nhất** về quy chuẩn kỹ thuật Phụ lục I NĐ30.
  - `nd30-composer/SKILL.md`: Soạn thảo văn bản hành chính chuẩn NĐ30.
  - `nd30-auditor/SKILL.md`: Chấm điểm 7 nhóm tiêu chí (100 điểm).
  - `nd30-editor/SKILL.md`: Chuẩn hóa câu chữ & tự động sửa lỗi.
- `docs/01-yeu-cau/spec-nd30-studio.md`: Đặc tả yêu cầu.
- `docs/02-kien-truc/kien-truc-he-thong.md`: Kiến trúc ứng dụng & quy trình 5 đợt.
- `docs/99-ghi-chu/tien-do-project.md`: Nhật ký checkpoint `BÁO CÁO ĐỢT`.
- `src/`: Mã nguồn React 19 + TypeScript + Vite + Tailwind CSS v4.

## Quy trình bắt buộc sau mỗi lần chỉnh sửa

1. Kiểm tra lại `nd30-compliance/SKILL.md` nếu chạm vào logic thể thức.
2. Đảm bảo `SAMPLE_CONG_VAN_DOC` đạt **100/100** điểm.
3. Chạy `npm run lint` (`tsc --noEmit`) và `npm run build`.
4. Ghi lại kết quả vào `docs/99-ghi-chu/tien-do-project.md`.
