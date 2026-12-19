import type { ND30Document } from '../types/nd30';

export const GEMINI_KEY_STORAGE = 'nd30_studio_gemini_key_v1';

export interface AiStyleSuggestion {
  id: string;
  paragraphIndex: number;
  original: string;
  suggested: string;
  reason: string;
  /** True when PII was anonymized before sending to Gemini */
  anonymized?: boolean;
  /** Non-empty when Gemini dropped or corrupted a placeholder token */
  placeholderError?: string;
}

export interface AnonymizeMapEntry {
  placeholder: string;
  original: string;
  kind: 'name' | 'email' | 'phone' | 'cccd' | 'keyword';
}

export interface AnonymizeResult {
  paragraphs: string[];
  entries: AnonymizeMapEntry[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Replaces personal data (signer name, custom keywords/names, email addresses,
 * Vietnamese phone numbers, and CCCD/CMND 9 or 12 digits) with placeholders
 * ([HO_TEN_1], [TU_KHOA_1], [EMAIL_1], [SDT_1], [CCCD_1]) before calling external AI APIs.
 */
export function anonymizeDocumentPii(
  paragraphs: string[],
  signerName = '',
  extraKeywords: string[] = []
): AnonymizeResult {
  const entries: AnonymizeMapEntry[] = [];
  const valueToPlaceholder = new Map<string, string>();
  const counters = { name: 0, email: 0, phone: 0, cccd: 0, keyword: 0 };

  const register = (
    original: string,
    kind: AnonymizeMapEntry['kind']
  ): string => {
    const existing = valueToPlaceholder.get(original);
    if (existing) return existing;
    counters[kind]++;
    const prefix =
      kind === 'name'
        ? 'HO_TEN'
        : kind === 'email'
          ? 'EMAIL'
          : kind === 'phone'
            ? 'SDT'
            : kind === 'cccd'
              ? 'CCCD'
              : 'TU_KHOA';
    const placeholder = `[${prefix}_${counters[kind]}]`;
    valueToPlaceholder.set(original, placeholder);
    entries.push({ placeholder, original, kind });
    return placeholder;
  };

  const trimmedName = signerName.trim();
  const cleanKeywords = extraKeywords
    .map((k) => k.trim())
    .filter((k) => k.length >= 2)
    // Match longer keywords first to prevent partial collisions
    .sort((a, b) => b.length - a.length);

  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const cccdRegex = /\b(?:\d{12}|\d{9})\b/g;
  const phoneRegex = /(?:\(\d{2,4}\)\s*|\+84[\s.\-]?|0)(?:\d[\s.\-]?){6,10}\d/g;

  const anonymizedParagraphs = paragraphs.map((p) => {
    let text = p;

    // 1. Signer full name
    if (trimmedName.length >= 4) {
      const nameRe = new RegExp(escapeRegExp(trimmedName), 'gi');
      text = text.replace(nameRe, (match) => register(match, 'name'));
    }

    // 2. Extra user-specified keywords / names
    for (const kw of cleanKeywords) {
      const kwRe = new RegExp(escapeRegExp(kw), 'gi');
      text = text.replace(kwRe, (match) => register(match, 'keyword'));
    }

    // 3. Email addresses
    text = text.replace(emailRegex, (match) => register(match, 'email'));

    // 4. CCCD / CMND (9 or 12 consecutive digits)
    text = text.replace(cccdRegex, (match) => register(match, 'cccd'));

    // 5. Phone numbers
    text = text.replace(phoneRegex, (match) => {
      const digitsOnly = match.replace(/\D/g, '');
      if (digitsOnly.length < 9) return match;
      return register(match, 'phone');
    });

    return text;
  });

  return { paragraphs: anonymizedParagraphs, entries };
}

/**
 * Restores placeholders back to the original PII values.
 */
export function restoreDocumentPii(
  text: string,
  entries: AnonymizeMapEntry[]
): string {
  let out = text;
  for (const entry of entries) {
    out = out.split(entry.placeholder).join(entry.original);
  }
  return out;
}

/**
 * Verifies that every placeholder token present in `sourceText` appears verbatim in `suggestedText`.
 * Returns the list of missing/corrupted placeholders.
 */
export function verifyPlaceholderIntegrity(
  sourceText: string,
  suggestedText: string
): string[] {
  const tokenRegex = /\[(?:HO_TEN|EMAIL|SDT|CCCD|TU_KHOA)_\d+\]/g;
  const expected = [...new Set(sourceText.match(tokenRegex) || [])];
  const missing: string[] = [];
  for (const token of expected) {
    if (!suggestedText.includes(token)) {
      missing.push(token);
    }
  }
  return missing;
}

function mapGeminiHttpError(status: number, bodyText: string): string {
  if (status === 400) {
    return 'API key không hợp lệ hoặc dữ liệu gửi lên sai định dạng (HTTP 400). Vui lòng kiểm tra lại Gemini API key.';
  }
  if (status === 401 || status === 403) {
    return `API key không có quyền truy cập mô hình Gemini (HTTP ${status}). Hãy kiểm tra quyền API key trong Google AI Studio.`;
  }
  if (status === 429) {
    return 'Đã vượt giới hạn quota hoặc tốc độ gọi API (HTTP 429). Vui lòng đợi ít phút rồi thử lại.';
  }
  if (status >= 500) {
    return `Máy chủ Gemini đang gặp sự cố tạm thời (HTTP ${status}). Vui lòng thử lại sau.`;
  }
  return `Gemini API lỗi (HTTP ${status}): ${bodyText.slice(0, 160) || 'Không rõ nguyên nhân'}`;
}

export async function analyzeWithGemini(options: {
  doc: ND30Document;
  apiKey: string;
  anonymize: boolean;
  extraKeywords?: string[];
  model?: string;
}): Promise<{
  suggestions: AiStyleSuggestion[];
  anonymizedCount: number;
  entries: AnonymizeMapEntry[];
}> {
  const {
    doc,
    apiKey,
    anonymize,
    extraKeywords = [],
    model = 'gemini-2.5-flash',
  } = options;
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('Vui lòng nhập Gemini API key trước khi chạy phân tích AI.');
  }

  let targetParagraphs = doc.paragraphs;
  let entries: AnonymizeMapEntry[] = [];

  if (anonymize) {
    const res = anonymizeDocumentPii(doc.paragraphs, doc.signerName, extraKeywords);
    targetParagraphs = res.paragraphs;
    entries = res.entries;
  }

  const numbered = targetParagraphs
    .map((p, idx) => `[Đoạn ${idx}] ${p}`)
    .join('\n\n');

  const prompt = `Bạn là chuyên gia văn thư Việt Nam theo Nghị định 30/2020/NĐ-CP.
Hãy rà soát văn phong hành chính, sự rõ ràng, trang trọng và chính tả của các đoạn nội dung văn bản dưới đây (loại: ${doc.docType}).
Giữ NGUYÊN CHÍNH XÁC mọi placeholder như [HO_TEN_1], [TU_KHOA_1], [EMAIL_1], [SDT_1], [CCCD_1] nếu có (tuyệt đối không xóa, dịch hoặc đổi tên placeholder).
Chỉ trả về JSON hợp lệ là một mảng các đối tượng có đúng 4 trường:
- paragraphIndex (số nguyên bắt đầu từ 0)
- original (đoạn gốc cần sửa)
- suggested (đoạn đã chỉnh sửa chuẩn văn phong hành chính)
- reason (lý do sửa ngắn gọn bằng tiếng Việt)

Nếu tất cả đoạn đã chuẩn, trả về mảng rỗng [].

Nội dung văn bản:
${numbered}`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(trimmedKey)}`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    });
  } catch {
    throw new Error(
      'Không thể kết nối tới Gemini API (lỗi mạng hoặc bị chặn kết nối). Vui lòng kiểm tra Internet và thử lại.'
    );
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(mapGeminiHttpError(response.status, errText));
  }

  const data = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const rawText =
    data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '[]';

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Phản hồi từ Gemini không đúng định dạng JSON dự kiến.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Phản hồi JSON từ Gemini phải là một mảng gợi ý.');
  }

  const suggestions: AiStyleSuggestion[] = parsed
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item, idx) => {
      const pIdx = Number(item.paragraphIndex ?? 0);
      const safeIdx =
        !isNaN(pIdx) && pIdx >= 0 && pIdx < doc.paragraphs.length ? pIdx : 0;
      const sourceParagraph = targetParagraphs[safeIdx] ?? '';
      const rawOriginal = String(item.original ?? sourceParagraph);
      const rawSuggested = String(item.suggested ?? '');
      const reason = String(item.reason ?? 'Đề xuất cải thiện văn phong hành chính.');

      const missingTokens = anonymize
        ? verifyPlaceholderIntegrity(rawOriginal || sourceParagraph, rawSuggested)
        : [];
      const placeholderError =
        missingTokens.length > 0
          ? `Cảnh báo an toàn: Gemini làm mất/sai placeholder ${missingTokens.join(', ')}. Đã khóa nút "Áp dụng sửa" để tránh mất dữ liệu cá nhân.`
          : undefined;

      return {
        id: `ai-${Date.now()}-${idx}`,
        paragraphIndex: safeIdx,
        original: anonymize ? restoreDocumentPii(rawOriginal, entries) : rawOriginal,
        suggested: anonymize ? restoreDocumentPii(rawSuggested, entries) : rawSuggested,
        reason,
        anonymized: anonymize && entries.length > 0,
        placeholderError,
      };
    })
    .filter((s) => s.suggested.trim().length > 0 && s.suggested.trim() !== s.original.trim());

  return {
    suggestions,
    anonymizedCount: entries.length,
    entries,
  };
}
