---
name: nd30-compliance
description: Nguồn sự thật duy nhất (Single Source of Truth) khóa cứng quy chuẩn Phụ lục I Nghị định 30/2020/NĐ-CP — khổ giấy A4, lề, font, regex/schema kiểm tra kỹ thuật và đối chiếu mẫu chuẩn 100/100.
---

# Skill: Khóa chuẩn Phụ lục I Nghị định 30/2020/NĐ-CP (`nd30-compliance`)

> **Vai trò:** Đây là **Single Source of Truth** cho toàn bộ ứng dụng `ND30 Studio`. Mọi rule trong `src/utils/nd30Auditor.ts`, bố cục in trong `src/components/PaperPreview.tsx` và dữ liệu mẫu trong `src/data/templates.ts` phải đồng bộ 100% với tài liệu này.

---

## 1. Quy chuẩn trình bày trang giấy (Khóa cứng)

| Thông số | Giá trị bắt buộc | Áp dụng trong code |
| --- | --- | --- |
| Khổ giấy | A4 dọc (`210mm × 297mm`) | `.nd30-paper` & `@page { size: A4 portrait; }` |
| Lề trên (Top) | `20mm` (khoảng cho phép NĐ30: 20–25mm) | `padding: 20mm 15mm 20mm 30mm;` |
| Lề dưới (Bottom) | `20mm` (khoảng cho phép NĐ30: 20–25mm) | `padding: 20mm 15mm 20mm 30mm;` |
| Lề trái (Left) | `30mm` (khoảng cho phép NĐ30: 30–35mm) | `padding: 20mm 15mm 20mm 30mm;` |
| Lề phải (Right) | `15mm` (khoảng cho phép NĐ30: 15–20mm) | `padding: 20mm 15mm 20mm 30mm;` |
| Phông chữ | **Times New Roman**, màu `#000000` | `font-family: "Times New Roman", Times, serif;` |
| Cỡ chữ nội dung | `13pt` (khoảng cho phép: 13–14pt) | `font-size: 13pt;` |
| Lùi đầu dòng đoạn | `1.27cm` (khoảng cho phép: 1–1.27cm) | `text-indent: 1.27cm;` |
| Căn lề nội dung | Căn đều hai bên (`justify`) | `text-align: justify;` |

---

## 2. Đặc tả quy tắc kiểm tra kỹ thuật (Regex / Schema)

### 2.1. Quốc hiệu & Tiêu ngữ (`15 điểm`)
- **Quốc hiệu (`8đ`)**: So khớp tuyệt đối (in hoa toàn bộ, đúng dấu tiếng Việt):
  - Value: `"CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM"`
  - Regex: `/^CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM$/`
- **Tiêu ngữ (`7đ`)**: In thường (viết hoa chữ cái đầu mỗi cụm), dấu gạch nối có khoảng trắng hai bên:
  - Value: `"Độc lập - Tự do - Hạnh phúc"`
  - Regex: `/^Độc lập - Tự do - Hạnh phúc$/`
  - Đường kẻ dưới: liền nét, dài bằng độ dài dòng tiêu ngữ.

### 2.2. Cơ quan ban hành (`10 điểm`)
- **Cơ quan chủ quản (`4đ`)**: In hoa toàn bộ, kiểu chữ đứng bình thường.
  - Regex: `/^[A-ZÀ-ỸĐ0-9\s,.\-()]+$/`
- **Cơ quan ban hành (`6đ`)**: In hoa toàn bộ, kiểu chữ đậm, có gạch chân liền nét dài khoảng `1/3` đến `1/2` độ dài dòng chữ.
  - Schema: `issuingAgency.trim().length > 0 && issuingAgency === issuingAgency.toUpperCase()`.

### 2.3. Số, ký hiệu công văn (`10 điểm`)
- Định dạng hiển thị: `Số: XX/CQBH-ĐVST` (trong đó `XX` là số thứ tự; `CQBH` là chữ viết tắt cơ quan ban hành; `ĐVST` là chữ viết tắt đơn vị/bộ phận soạn thảo).
- Regex chuẩn cho **Công văn** (`docNumber`):
  - `/^\d{2,}\/[A-ZĐ0-9]+-[A-ZĐ0-9]+$/`
  - Ví dụ đạt chuẩn: `05/THPTMH-VP`
  - Lưu ý: Đối với văn bản có tên loại (Thông báo, Tờ trình, Giấy mời...), chấp nhận dạng `XX/TÊNLOẠI-CQBH` (ví dụ `12/TB-THPTMH`, `08/TTr-THPTMH`, `03/GM-THPTMH`).

### 2.4. Địa danh & Ngày tháng (`15 điểm`)
- **Địa danh (`5đ`)**: Bắt buộc không để trống, viết đúng tên hành chính (VD: `Gia Lai`).
- **Quy tắc số `0` đứng trước (`10đ`)**:
  - **Ngày `01–09`**: Bắt buộc có số `0` đứng trước (`01`, `02`, ..., `09`). Ngày `10–31` giữ nguyên 2 chữ số.
    - Regex ngày: `/^(0[1-9]|[12]\d|3[01])$/`
  - **Tháng `01–02`**: Bắt buộc có số `0` đứng trước (`01`, `02`).
  - **Tháng `3–9`**: **KHÔNG** có số `0` đứng trước (`3`, `4`, `5`, `6`, `7`, `8`, `9`).
  - **Tháng `10–12`**: Giữ nguyên 2 chữ số (`10`, `11`, `12`).
    - Regex tháng: `/^(0[12]|[3-9]|1[0-2])$/`
  - **Năm**: 4 chữ số.
    - Regex năm: `/^\d{4}$/`
  - Ví dụ đúng: `Gia Lai, ngày 05 tháng 3 năm 2026`
  - Ví dụ sai: `Gia Lai, ngày 5 tháng 03 năm 2026`

### 2.5. Trích yếu & Kính gửi (`15 điểm`)
- **Trích yếu công văn (`8đ`)**: Bắt đầu bằng `V/v ` (chữ `V` hoa, `v` thường):
  - Regex: `/^V\/v\s+.{4,}$/`
- **Phần `Kính gửi:` (`7đ`)**:
  - Nếu có **1 nơi nhận**: kết thúc bằng dấu chấm `.`.
  - Nếu có **≥ 2 nơi nhận**:
    - Các dòng trước: kết thúc bằng dấu chấm phẩy `;` (`/^.*;$/`).
    - Dòng cuối cùng: kết thúc bằng dấu chấm `.` (`/^.*\.$/`).

### 2.6. Nội dung & Dấu kết thúc `./.` (`20 điểm`)
- **Dấu kết thúc văn bản (`10đ`)**: Đoạn cuối cùng của mảng `paragraphs` bắt buộc kết thúc bằng `./.`:
  - Regex: `/\.\/\.$/`
- **Văn phong hành chính & khoảng trắng (`10đ`)**:
  - Có tối thiểu 2 đoạn văn rõ ràng.
  - Không có khoảng trắng kép (`/  +/`).
  - Không chứa từ ngữ khẩu ngữ (`nhờ`, `mọi người`, `làm nhanh giúp`, `check`, `email`...).

### 2.7. Nơi nhận & Thẩm quyền ký (`15 điểm`)
- **Nơi nhận (`8đ`)**:
  - Phải có mục lưu trữ văn thư: `/^Lưu:\s*VT/i`.
  - Nếu có **≥ 2 dòng**: các dòng trên kết thúc bằng `;`, dòng cuối kết thúc bằng `.`.
- **Quyền hạn ký (`KT.`, `TL.`, `TUQ.`) & Chức vụ, họ tên (`7đ`)**:
  - Trường `signerAuthority` (nếu có nhập) bắt buộc khớp regex quyền hạn ký chuẩn NĐ30:
    - `/^(KT\.|TL\.|TUQ\.|TM\.|Q\.)\s+[A-ZÀ-ỸĐ\s]+$/`
    - Ví dụ hợp lệ: `KT. HIỆU TRƯỞNG`, `TL. HIỆU TRƯỞNG`, `TUQ. HIỆU TRƯỞNG`.
    - Ví dụ sai: `KT HIỆU TRƯỞNG` (thiếu dấu `.`), `kt. hiệu trưởng` (viết thường).
  - `signerTitle` bắt buộc in hoa, không để trống (VD: `PHÓ HIỆU TRƯỞNG`).
  - `signerName` bắt buộc có họ tên đầy đủ (VD: `Nguyễn Văn An`).

---

## 3. Đối chiếu chuẩn mẫu mặc định (`100/100`)

Đối chiếu với công văn mẫu gốc **Số `05/THPTMH-VP`** (bản PDF đính kèm / tương ứng `Cong_van_chuan_ND30.docx`):

| Trường dữ liệu | Giá trị chuẩn | Kiểm tra |
| --- | --- | --- |
| `nationalMottoTop` | `CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM` | Đạt (8/8) |
| `nationalMottoBottom` | `Độc lập - Tự do - Hạnh phúc` | Đạt (7/7) |
| `parentAgency` | `SỞ GIÁO DỤC VÀ ĐÀO TẠO` | Đạt (4/4) |
| `issuingAgency` | `TRƯỜNG THPT MẪU MINH HỌA` | Đạt (6/6) |
| `docNumber` | `05/THPTMH-VP` | Đạt (10/10) |
| `location` | `Gia Lai` | Đạt (5/5) |
| `day` / `month` / `year` | `05` / `3` / `2026` | Đạt (10/10) |
| `subject` | `V/v tổ chức tập huấn nghiệp vụ công tác văn thư năm 2026` | Đạt (8/8) |
| `recipients` | `["Các tổ chuyên môn;", "Văn phòng nhà trường."]` | Đạt (7/7) |
| `paragraphs` (kết thúc) | `...đúng thời gian quy định./.` | Đạt (20/20) |
| `ccList` | `["Như trên;", "Ban Giám hiệu (để b/c);", "Lưu: VT, VP."]` | Đạt (8/8) |
| `signerAuthority` | `KT. HIỆU TRƯỞNG` | Đạt |
| `signerTitle` | `PHÓ HIỆU TRƯỞNG` | Đạt |
| `signerName` | `Nguyễn Văn An` | Đạt (7/7) |
| **Tổng điểm mặc định** | **100 / 100 (Xuất sắc)** | **ĐẠT** |

> Lưu ý: Tệp `Cong_van_chuan_ND30.docx` chưa nằm sẵn trong thư mục workspace; dữ liệu trên được đối chiếu trực tiếp từng dòng từ bản PDF công văn `05/THPTMH-VP` đã đính kèm trong hội thoại. Khi người dùng chép tệp `.docx` vào `docs/`, chạy lại kiểm tra đối chiếu để đảm bảo khớp tuyệt đối.
