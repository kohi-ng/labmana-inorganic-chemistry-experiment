export const MODELS_AS_OF = "2026-11-29";
export const MODEL_SOURCE = "https://firebase.google.com/docs/ai-logic/models";

export const MODELS = Object.freeze([
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen",
    group: "Chat đa phương thức",
    kind: "chat",
    needsBlaze: false,
    note: "Mặc định · nhanh và cân bằng"
  },
  {
    id: "gemini-4-neon",
    label: "Gemini 4 Neon",
    group: "Chat đa phương thức",
    kind: "chat",
    needsBlaze: true,
    note: "Gần Carbon, phản hồi nhanh"
  },
  {
    id: "gemini-4-carbon",
    label: "Gemini 4 Carbon",
    group: "Chat đa phương thức",
    kind: "chat",
    needsBlaze: true,
    note: "Suy luận mạnh cho bài toán phức tạp"
  },
  {
    id: "gemini-4-argon",
    label: "Gemini 4 Argon",
    group: "Chat đa phương thức",
    kind: "chat",
    needsBlaze: true,
    note: "Mô hình Gemini 4"
  },
  {
    id: "gemini-3.8-flash",
    label: "Gemini 3.8 Flash",
    group: "Chat đa phương thức",
    kind: "chat",
    needsBlaze: false,
    note: "Hiệu năng cao, chi phí thấp"
  },
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite",
    group: "Chat đa phương thức",
    kind: "chat",
    needsBlaze: false,
    note: "Nhanh, tiết kiệm"
  },
  {
    id: "gemini-3.7-flash",
    label: "Gemini 3.7 Flash",
    group: "Cũ",
    kind: "chat",
    needsBlaze: false,
    deprecated: true,
    note: "Sẽ dừng trên Agent Platform ngày 28/01/2027"
  },
  {
    id: "gemini-3.5-flash",
    label: "Gemini 3.5 Flash",
    group: "Cũ",
    kind: "chat",
    needsBlaze: false,
    deprecated: true,
    note: "Đã có bản thay thế Gemini 3.8 Flash"
  },
  {
    id: "gemini-3.1-flash-lite",
    label: "Gemini 3.1 Flash-Lite",
    group: "Cũ",
    kind: "chat",
    needsBlaze: false,
    deprecated: true,
    note: "Đã có bản thay thế Gemini 3.5 Flash-Lite"
  },
  {
    id: "gemini-3.1-pro-preview",
    label: "Gemini 3.1 Pro Preview",
    group: "Cũ",
    kind: "chat",
    needsBlaze: false,
    deprecated: true,
    note: "Bản xem trước; cân nhắc Gemini 4 Hydrogen"
  }
]);

export const DEFAULT_MODEL_ID = "gemini-4-hydrogen";
export const FALLBACK_MODEL_IDS = Object.freeze([
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite"
]);

export function getModel(id) {
  return MODELS.find((model) => model.id === id) || null;
}

export function getModelLabel(id) {
  const model = getModel(id);
  return model ? model.label : id;
}
