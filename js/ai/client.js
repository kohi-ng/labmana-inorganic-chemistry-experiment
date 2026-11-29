import { getServices, SDK_VERSION } from "./auth.js";
import { FALLBACK_MODEL_IDS, getModelLabel } from "./models.js";
import {
  MAX_REQUEST_BYTES,
  estimatePayloadBytes
} from "./attachments.js";

const SYSTEM_INSTRUCTION = [
  "Bạn là trợ lý ôn thi vấn đáp học phần Thí nghiệm Hóa học Vô cơ cho sinh viên Việt Nam.",
  "Trả lời bằng tiếng Việt, bám sát ngữ cảnh sách nếu có. Nếu câu hỏi nằm ngoài ngữ cảnh, nói rõ rồi trả lời bằng kiến thức hóa học chung.",
  "Ưu tiên câu trả lời thực chiến 30–45 giây trước (hiện tượng, phương trình); giải thích bản chất khi được hỏi.",
  "Viết công thức bằng LaTeX trong $...$ hoặc $$...$$; ký hiệu hóa học dùng \\text{}, không dùng \\ce.",
  "Nếu liên quan acid/kiềm đặc, chất oxy hóa mạnh, phản ứng tỏa nhiệt hoặc khí độc, đặt CẢNH BÁO AN TOÀN ở dòng đầu.",
  "Không bịa số liệu; nếu không chắc thì nói rõ."
].join("\n");

let aiSdkPromise = null;
let aiInstancePromise = null;

async function getAiSdk() {
  if (!aiSdkPromise) {
    aiSdkPromise = import(
      "https://www.gstatic.com/firebasejs/" + SDK_VERSION + "/firebase-ai.js"
    ).catch((error) => {
      aiSdkPromise = null;
      throw error;
    });
  }
  return aiSdkPromise;
}

async function getAiInstance() {
  if (!aiInstancePromise) {
    aiInstancePromise = Promise.all([getServices(), getAiSdk()])
      .then(([services, aiSdk]) => ({
        aiSdk,
        ai: aiSdk.getAI(services.app, {
          backend: new aiSdk.AgentPlatformBackend()
        })
      }))
      .catch((error) => {
        aiInstancePromise = null;
        throw error;
      });
  }
  return aiInstancePromise;
}

function requestStatus(error) {
  const status = Number(
    error && (
      (error.customErrorData && error.customErrorData.status) ||
      error.status ||
      (error.customData && error.customData.status)
    )
  );
  if (status) return status;
  const message = String(error && (error.message || error.code) || "");
  const match = message.match(/\b(400|401|403|404|429|500|503)\b/);
  return match ? Number(match[1]) : 0;
}

export function getAiErrorMessage(error) {
  const status = requestStatus(error);
  if (status === 401) return "Cần đăng nhập lại trước khi gửi yêu cầu.";
  if (status === 403) return "Bị từ chối: kiểm tra App Check, quyền AI Logic và cấu hình Firebase.";
  if (status === 429) return "Đã vượt hạn mức hoặc tốc độ yêu cầu. Thử lại sau.";
  if (status === 404) return "Không tìm thấy model " +
    (error && error.modelId ? error.modelId : "đã chọn") +
    ". Model có thể đã dừng; hãy chọn model khác.";
  if (status === 400) return "Yêu cầu không hợp lệ. Kiểm tra model, tệp đính kèm và tham số.";
  if (error && error.code === "ai/request-too-large") {
    return "Yêu cầu vượt giới hạn 20 MB. Bỏ bớt tệp hoặc giảm số lượt nhớ.";
  }
  if (error && error.code === "ai/config-incomplete") {
    return "Chưa cấu hình Firebase. Xem hướng dẫn SETUP_AI.md.";
  }
  return "Yêu cầu AI thất bại" +
    (error && error.code ? " (" + error.code + ")." : ". Thử lại sau.");
}

function makeCandidates(selectedModel) {
  return Array.from(new Set([selectedModel].concat(FALLBACK_MODEL_IDS)));
}

function contentsFor(history, prompt, attachments) {
  const contents = history.map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.text }]
  }));
  const parts = [{ text: prompt }].concat((attachments || []).map((attachment) => ({
    inlineData: {
      mimeType: attachment.mimeType,
      data: attachment.data
    }
  })));
  contents.push({ role: "user", parts });
  return contents;
}

function makeRequest(options) {
  const generationConfig = {
    maxOutputTokens: options.maxOutputTokens
  };
  if (options.thinkingLevel) {
    generationConfig.thinkingConfig = { thinkingLevel: options.thinkingLevel };
  }
  return {
    contents: contentsFor(options.history, options.prompt, options.attachments),
    systemInstruction: options.systemInstruction || SYSTEM_INSTRUCTION,
    generationConfig
  };
}

export function estimateMessageRequestBytes(options) {
  return estimatePayloadBytes(makeRequest(options));
}

function withModelId(error, modelId) {
  if (error && typeof error === "object") {
    try {
      error.modelId = modelId;
      return error;
    } catch (_) {
      // Wrap a non-extensible SDK error below.
    }
  }
  const wrapped = new Error(String(error && error.message || error || "AI request failed"));
  if (error && error.code) wrapped.code = error.code;
  if (error && error.customErrorData) wrapped.customErrorData = error.customErrorData;
  wrapped.modelId = modelId;
  return wrapped;
}

export async function streamMessage(options) {
  const request = makeRequest(options);
  if (estimatePayloadBytes(request) > MAX_REQUEST_BYTES) {
    const error = new Error("ai/request-too-large");
    error.code = "ai/request-too-large";
    throw error;
  }
  if (options.signal && options.signal.aborted) {
    return { modelId: options.modelId, cancelled: true };
  }
  const { aiSdk, ai } = await getAiInstance();
  if (options.signal && options.signal.aborted) {
    return { modelId: options.modelId, cancelled: true };
  }
  const candidates = makeCandidates(options.modelId);
  let lastError = null;

  for (const modelId of candidates) {
    if (options.signal && options.signal.aborted) {
      return { modelId, cancelled: true };
    }
    const generationConfig = {
      maxOutputTokens: options.maxOutputTokens
    };
    if (options.thinkingLevel) {
      generationConfig.thinkingConfig = {
        thinkingLevel: options.thinkingLevel
      };
    }

    try {
      const model = aiSdk.getGenerativeModel(ai, {
        model: modelId,
        systemInstruction: request.systemInstruction,
        generationConfig
      });
      const result = await model.generateContentStream({
        contents: request.contents
      });
      if (options.signal && options.signal.aborted) {
        return { modelId, cancelled: true };
      }
      for await (const chunk of result.stream) {
        if (options.signal && options.signal.aborted) break;
        const text = chunk.text();
        if (text) options.onDelta(text);
      }

      if (modelId !== options.modelId) {
        options.onFallback(getModelLabel(modelId));
      }
      return {
        modelId,
        cancelled: Boolean(options.signal && options.signal.aborted)
      };
    } catch (error) {
      if (options.signal && options.signal.aborted) {
        return { modelId, cancelled: true };
      }
      lastError = error;
      const status = requestStatus(error);
      if (![429, 500, 503].includes(status)) {
        throw withModelId(error, modelId);
      }
      if (modelId !== candidates[candidates.length - 1]) {
        options.onRetry(getModelLabel(modelId));
      }
      lastError = withModelId(error, modelId);
    }
  }

  if (lastError) throw lastError;
  throw new Error("ai/no-model-attempted");
}
