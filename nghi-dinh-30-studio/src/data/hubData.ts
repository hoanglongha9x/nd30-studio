export interface AgentToolConfig {
  id: string;
  name: string;
  badge?: string;
  skillPath: string;
  entryFile: string;
  tree: string;
  note: string;
}

export interface BuildBatch {
  id: string;
  number: number;
  title: string;
  stepRange: string;
  stack: string;
  summary: string;
  steps: { code: string; label: string }[];
  artifacts: { kind: 'agent' | 'skill' | 'rule' | 'command'; name: string }[];
  prompt: string;
}

export interface SdlcStage {
  id: string;
  step: string;
  title: string;
  file: string;
  automated?: boolean;
  description: string;
}

export interface HubCatalogItem {
  id: string;
  title: string;
  kind: 'Skill' | 'Rule' | 'Command' | 'Reference' | 'Template';
  topic: 'Thể thức' | 'Ngôn ngữ' | 'Kỹ thuật' | 'Quy trình';
  path: string;
  summary: string;
  purpose: string;
  usage: string;
}

export const AGENT_TOOLS: AgentToolConfig[] = [
  {
    id: 'antigravity',
    name: 'Antigravity',
    badge: 'Khuyên dùng',
    skillPath: '.agents/skills/',
    entryFile: 'AGENTS.md',
    note: 'Cấu trúc gốc của dự án ND30 Studio — sẵn sàng mở và chạy trực tiếp trong Google Antigravity.',
    tree: `nghi-dinh-30-studio/
├── AGENTS.md                         # Nguồn sự thật & quy tắc khóa cứng
├── .agents/
│   └── skills/
│       ├── nd30-compliance/SKILL.md  # Single Source of Truth (Phụ lục I NĐ30)
│       ├── nd30-composer/SKILL.md    # Soạn thảo chuẩn NĐ30
│       ├── nd30-auditor/SKILL.md     # Chấm điểm & kiểm lỗi
│       └── nd30-editor/SKILL.md      # Chuẩn hóa văn phong
├── docs/
│   ├── 01-yeu-cau/spec-nd30-studio.md
│   ├── 02-kien-truc/kien-truc-he-thong.md
│   └── 99-ghi-chu/tien-do-project.md # Checkpoint 5 đợt
└── src/
    ├── data/templates.ts             # Mẫu 05/THPTMH-VP & preset
    ├── utils/nd30Auditor.ts          # Engine chấm điểm & auto-fix
    └── components/                   # Preview A4, Audit, Hub`,
  },
  {
    id: 'claude-code',
    name: 'Claude Code',
    skillPath: '.claude/skills/',
    entryFile: 'CLAUDE.md',
    note: 'Bản tương thích chuẩn mở từ Code Web Không Khó.',
    tree: `nghi-dinh-30-studio/
├── CLAUDE.md
└── .claude/
    └── skills/
        ├── nd30-composer/SKILL.md
        ├── nd30-auditor/SKILL.md
        └── nd30-editor/SKILL.md`,
  },
  {
    id: 'codex',
    name: 'Codex',
    skillPath: '.agents/skills/',
    entryFile: 'AGENTS.md',
    note: 'Dùng chung trực tiếp thư mục .agents/skills/ và AGENTS.md với Antigravity.',
    tree: `nghi-dinh-30-studio/
├── AGENTS.md
└── .agents/skills/`,
  },
  {
    id: 'cursor',
    name: 'Cursor',
    skillPath: '.cursor/skills/',
    entryFile: 'AGENTS.md',
    note: 'Đọc trực tiếp AGENTS.md và có thể ánh xạ từ .agents/skills/.',
    tree: `nghi-dinh-30-studio/
├── AGENTS.md
└── .cursor/skills/`,
  },
  {
    id: 'copilot',
    name: 'GitHub Copilot',
    skillPath: '.github/skills/',
    entryFile: 'AGENTS.md',
    note: 'Đặt skill riêng trong .github/skills/ nếu dùng VS Code Copilot.',
    tree: `nghi-dinh-30-studio/
├── AGENTS.md
└── .github/skills/`,
  },
  {
    id: 'gemini-cli',
    name: 'Gemini CLI',
    skillPath: '.gemini/skills/',
    entryFile: 'GEMINI.md',
    note: 'Cũng đọc được .agents/skills/ theo chuẩn mở.',
    tree: `nghi-dinh-30-studio/
├── GEMINI.md
└── .agents/skills/`,
  },
];

export const MIRROR_COMMAND =
  'mkdir -p .agents/skills && cp -R .claude/skills/. .agents/skills/ && cp CLAUDE.md AGENTS.md';

export const BUILD_BATCHES: BuildBatch[] = [
  {
    id: 'dot-1',
    number: 1,
    title: 'Chuẩn bị & Khởi tạo',
    stepRange: '01–03',
    stack: 'Antigravity, Markdown',
    summary:
      'Đọc mẫu công văn gốc 05/THPTMH-VP, tạo AGENTS.md, bộ 3 skill NĐ30 và file đặc tả yêu cầu.',
    steps: [
      { code: '01', label: 'Trích xuất thành phần thể thức từ công văn PDF gốc' },
      { code: '02', label: 'Tạo AGENTS.md và .agents/skills/ (composer, auditor, editor)' },
      { code: '03', label: 'Lưu đặc tả vào docs/01-yeu-cau/ và tạo checkpoint tiến độ' },
    ],
    artifacts: [
      { kind: 'agent', name: 'project-manager' },
      { kind: 'skill', name: 'nd30-composer' },
      { kind: 'rule', name: 'nd30-appendix-1' },
      { kind: 'command', name: '/spec-init' },
    ],
    prompt: `Hãy thực hiện ĐỢT 1 dự án ND30 Studio theo cấu trúc Antigravity:
1. Đọc AGENTS.md và kiểm tra bộ skill trong .agents/skills/ (nd30-composer, nd30-auditor, nd30-editor).
2. Xác nhận các thành phần thể thức từ công văn mẫu Số 05/THPTMH-VP (Quốc hiệu, Tiêu ngữ, Cơ quan, Số ký hiệu, Địa danh ngày tháng, Trích yếu V/v, Kính gửi, Nội dung ./., Nơi nhận, Chữ ký, Thông tin liên hệ).
3. Cập nhật BÁO CÁO ĐỢT 1 vào docs/99-ghi-chu/tien-do-project.md.`,
  },
  {
    id: 'dot-2',
    number: 2,
    title: 'Thiết kế & Mẫu A4',
    stepRange: '04–06',
    stack: 'React, Tailwind CSS v4',
    summary:
      'Thiết kế giao diện sáng/tối theo phong cách Code Web Không Khó và dựng khung xem trước chuẩn A4 Times New Roman.',
    steps: [
      { code: '04', label: 'Thiết lập bảng màu Light/Dark (#4f46e5 indigo accent)' },
      { code: '05', label: 'Dựng sticky header, modal cấu trúc thư mục Antigravity' },
      { code: '06', label: 'Hoàn thiện component xem trước giấy A4 (lề 20-15-20-30mm)' },
    ],
    artifacts: [
      { kind: 'agent', name: 'ui-ux-designer' },
      { kind: 'skill', name: 'a4-print-layout' },
      { kind: 'rule', name: 'times-new-roman-13pt' },
    ],
    prompt: `Hãy thực hiện ĐỢT 2 dự án ND30 Studio:
1. Tinh chỉnh hệ thống CSS sáng/tối và bố cục card giống Agent Hub (Code Web Không Khó).
2. Đảm bảo khung xem trước A4 dùng Times New Roman, lề trên/dưới 20mm, trái 30mm, phải 15mm.
3. Kiểm tra chế độ In/Xuất PDF chỉ in đúng trang giấy A4 và ghi BÁO CÁO ĐỢT 2 vào docs/99-ghi-chu/tien-do-project.md.`,
  },
  {
    id: 'dot-3',
    number: 3,
    title: 'Soạn thảo · Đánh giá · Chỉnh sửa',
    stepRange: '07–10',
    stack: 'TypeScript, Rule Engine',
    summary:
      'Xây dựng 3 phân hệ cốt lõi: biểu mẫu tạo văn bản, engine chấm điểm 100 điểm kèm auto-fix, và trình chuẩn hóa hành chính.',
    steps: [
      { code: '07', label: 'Hoàn thiện bộ mẫu: Công văn, Thông báo, Tờ trình, Giấy mời' },
      { code: '08', label: 'Xây dựng rule engine 7 nhóm tiêu chí NĐ30 (100 điểm)' },
      { code: '09', label: 'Thêm nút Tự động sửa 1 chạm cho từng lỗi thể thức' },
      { code: '10', label: 'Thêm trình gợi ý chuẩn hóa văn phong & xuất file .doc' },
    ],
    artifacts: [
      { kind: 'skill', name: 'nd30-auditor' },
      { kind: 'skill', name: 'nd30-editor' },
      { kind: 'command', name: '/audit-nd30' },
      { kind: 'rule', name: 'date-zero-padding' },
    ],
    prompt: `Hãy thực hiện ĐỢT 3 dự án ND30 Studio:
1. Dùng .agents/skills/nd30-auditor/SKILL.md để rà soát và mở rộng quy tắc chấm điểm (bao gồm quy tắc tháng 01, 02 có số 0 và tháng 3–9 không có số 0).
2. Kiểm tra chức năng Tự động sửa trên "Bản nháp có lỗi" để đảm bảo điểm tăng từ chưa đạt lên >= 90/100.
3. Cập nhật BÁO CÁO ĐỢT 3 vào docs/99-ghi-chu/tien-do-project.md.`,
  },
  {
    id: 'dot-4',
    number: 4,
    title: 'Kiểm thử & Tối ưu',
    stepRange: '11–13',
    stack: 'TypeScript, Vite Build',
    summary:
      'Chạy kiểm tra kiểu dữ liệu, build production và rà soát hiển thị trên màn hình desktop lẫn di động.',
    steps: [
      { code: '11', label: 'Chạy tsc --noEmit để đảm bảo 0 lỗi TypeScript' },
      { code: '12', label: 'Chạy npm run build và kiểm tra dung lượng bundle' },
      { code: '13', label: 'Kiểm thử thực tế trên trình duyệt: tạo mới, sửa, chấm điểm, xuất Word' },
    ],
    artifacts: [
      { kind: 'agent', name: 'qa-test-engineer' },
      { kind: 'skill', name: 'e2e-verification' },
      { kind: 'rule', name: 'no-regressions' },
    ],
    prompt: `Hãy thực hiện ĐỢT 4 dự án ND30 Studio:
1. Chạy npm run lint và npm run build.
2. Kiểm tra giao diện trên desktop (1440px) và mobile (390px) ở cả chế độ Sáng và Tối.
3. Ghi kết quả BÁO CÁO ĐỢT 4 vào docs/99-ghi-chu/tien-do-project.md.`,
  },
  {
    id: 'dot-5',
    number: 5,
    title: 'Triển khai & Mở rộng',
    stepRange: '14–16',
    stack: 'Netlify / Vercel',
    summary:
      'Đóng gói triển khai online và bổ sung thêm mẫu Quyết định, Biên bản, Báo cáo hoặc tích hợp AI API.',
    steps: [
      { code: '14', label: 'Triển khai thư mục dist/ lên Netlify hoặc Vercel' },
      { code: '15', label: 'Tích hợp thêm AI (Gemini API) cho phần gợi ý viết nội dung nâng cao' },
      { code: '16', label: 'Cập nhật mẫu nội bộ của trường/đơn vị vào templates.ts' },
    ],
    artifacts: [
      { kind: 'agent', name: 'devops-engineer' },
      { kind: 'command', name: '/deploy' },
      { kind: 'skill', name: 'nd30-composer' },
    ],
    prompt: `Hãy thực hiện ĐỢT 5 dự án ND30 Studio:
1. Tạo cấu hình deploy Netlify/Vercel (thư mục build: dist).
2. Bổ sung hướng dẫn sử dụng ngắn cho giáo viên/văn thư trường.
3. Hoàn tất BÁO CÁO ĐỢT 5 trong docs/99-ghi-chu/tien-do-project.md.`,
  },
];

export const SDLC_STAGES: SdlcStage[] = [
  {
    id: 'plan',
    step: '01',
    title: 'Plan',
    file: 'intent.md',
    description: 'Thu thập mẫu công văn thực tế (PDF/Word) và xác định loại văn bản cần số hóa.',
  },
  {
    id: 'design',
    step: '02',
    title: 'Design',
    file: 'spec.md',
    description: 'Quy chuẩn thể thức Phụ lục I Nghị định 30 thành schema dữ liệu và UI A4.',
  },
  {
    id: 'build',
    step: '03',
    title: 'Build',
    file: 'plan.md · code',
    description: 'Xây dựng từng đợt: Soạn thảo → Đánh giá → Chỉnh sửa → Xuất bản.',
  },
  {
    id: 'test',
    step: '04',
    title: 'Test',
    file: 'evals · CI',
    automated: true,
    description: 'Kiểm thử tự động với bộ văn bản chuẩn và bản nháp cố tình chứa lỗi thể thức.',
  },
  {
    id: 'deploy',
    step: '05',
    title: 'Deploy',
    file: 'PR review',
    description: 'Đẩy bản build ổn định lên Netlify/Vercel cho cán bộ văn thư sử dụng ngay.',
  },
  {
    id: 'maintain',
    step: '06',
    title: 'Maintain',
    file: '→ intent.md',
    automated: true,
    description: 'Ghi nhận lỗi mới từ thực tế, bổ sung rule mới vào nd30-auditor quay vòng về Plan.',
  },
];

export const HUB_CATALOG: HubCatalogItem[] = [
  {
    id: 'cat-composer',
    title: 'nd30-composer',
    kind: 'Skill',
    topic: 'Quy trình',
    path: '.agents/skills/nd30-composer/SKILL.md',
    summary: 'Soạn thảo đầy đủ thể thức Công văn, Thông báo, Tờ trình, Giấy mời chuẩn NĐ30.',
    purpose: 'Định hướng AI sinh đúng 9 thành phần thể thức hành chính và văn phong chuẩn mực.',
    usage: 'Trong Antigravity: "Dùng skill nd30-composer để soạn công văn triệu tập họp chuyên môn."',
  },
  {
    id: 'cat-auditor',
    title: 'nd30-auditor',
    kind: 'Skill',
    topic: 'Thể thức',
    path: '.agents/skills/nd30-auditor/SKILL.md',
    summary: 'Bộ quy tắc chấm điểm 100 điểm theo 7 nhóm tiêu chí Nghị định 30/2020/NĐ-CP.',
    purpose: 'Phát hiện lỗi Quốc hiệu, ngày tháng, số ký hiệu, trích yếu, dấu kết thúc ./., nơi nhận và chữ ký.',
    usage: 'Trong Antigravity: "Dùng skill nd30-auditor để kiểm tra file văn bản này và liệt kê lỗi."',
  },
  {
    id: 'cat-editor',
    title: 'nd30-editor',
    kind: 'Skill',
    topic: 'Ngôn ngữ',
    path: '.agents/skills/nd30-editor/SKILL.md',
    summary: 'Chuẩn hóa câu chữ hành chính, sửa khẩu ngữ và định dạng dấu câu chuẩn.',
    purpose: 'Chuyển từ ngữ giao tiếp thông thường (nhờ, mọi người, check) sang văn phong hành chính.',
    usage: 'Trong Antigravity: "Dùng skill nd30-editor để chỉnh lại phần nội dung giữ nguyên ý nghĩa."',
  },
  {
    id: 'cat-date-rule',
    title: 'Quy tắc ngày tháng NĐ30',
    kind: 'Rule',
    topic: 'Thể thức',
    path: 'Phụ lục I — Mục 4',
    summary: 'Ngày < 10 thêm số 0 (05); tháng 1, 2 thêm số 0 (01, 02); tháng 3–9 không thêm số 0.',
    purpose: 'Ví dụ đúng: "Gia Lai, ngày 05 tháng 3 năm 2026". Ví dụ sai: "ngày 5 tháng 03 năm 2026".',
    usage: 'Được kiểm tra tự động trong tab Đánh giá và có nút Tự động sửa 1 chạm.',
  },
  {
    id: 'cat-margins-rule',
    title: 'Khổ giấy & Căn lề A4',
    kind: 'Rule',
    topic: 'Kỹ thuật',
    path: 'Phụ lục I — Mục I',
    summary: 'Khổ A4 (210×297mm), lề trên 20–25mm, dưới 20–25mm, trái 30–35mm, phải 15–20mm.',
    purpose: 'Đảm bảo khi in và đóng gáy lưu trữ văn thư không bị mất nội dung bên trái.',
    usage: 'Xem trước A4 áp dụng mặc định: Trên 20mm · Dưới 20mm · Trái 30mm · Phải 15mm.',
  },
  {
    id: 'cat-ending-rule',
    title: 'Dấu kết thúc ./.',
    kind: 'Rule',
    topic: 'Thể thức',
    path: 'Phụ lục I — Mục 6',
    summary: 'Đoạn kết cuối cùng của phần nội dung văn bản hành chính phải kết thúc bằng dấu "./.".',
    purpose: 'Chống việc chỉnh sửa/chèn thêm nội dung trái phép vào cuối văn bản sau khi ký.',
    usage: 'Được kiểm tra tự động trong tab Đánh giá & Chỉnh sửa.',
  },
  {
    id: 'cat-sample-cv',
    title: 'Mẫu Công văn 05/THPTMH-VP',
    kind: 'Template',
    topic: 'Quy trình',
    path: 'src/data/templates.ts',
    summary: 'Nguyên mẫu công văn gốc từ file PDF bạn cung cấp (Sở GD&ĐT Gia Lai).',
    purpose: 'Dùng làm chuẩn đối chiếu (baseline) đạt điểm cao khi kiểm thử ứng dụng.',
    usage: 'Có sẵn ngay khi mở ứng dụng ở tab Soạn thảo.',
  },
  {
    id: 'cat-agents-md',
    title: 'AGENTS.md',
    kind: 'Reference',
    topic: 'Quy trình',
    path: 'AGENTS.md',
    summary: 'Điểm vào ngữ cảnh giúp Antigravity hiểu toàn bộ cấu trúc và luật của dự án.',
    purpose: 'Giảm lặp lại hướng dẫn mỗi khi mở cuộc hội thoại mới với AI coding agent.',
    usage: 'Đặt tại thư mục gốc dự án nghi-dinh-30-studio/.',
  },
];
