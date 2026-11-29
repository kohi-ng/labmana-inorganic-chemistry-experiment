import { isFirebaseConfigured } from "./config.js";
import { DEFAULT_MODEL_ID, MODELS, getModel } from "./models.js";
import {
  estimateMessageRequestBytes,
  getAiErrorMessage,
  streamMessage
} from "./client.js";
import {
  getAttachmentErrorMessage,
  MAX_REQUEST_BYTES,
  prepareAttachment
} from "./attachments.js";
import {
  composeSystemInstruction,
  estimateTokens,
  getContexts,
  setHighlightContext
} from "./context.js";

const HISTORY_KEY = "labmana-ai-chat-history";
const SETTINGS_KEY = "labmana-ai-settings";
const MAX_SAVED_MESSAGES = 50;
const DEFAULT_SETTINGS = Object.freeze({
  modelId: DEFAULT_MODEL_ID,
  customModelId: "",
  thinkingLevel: "",
  maxOutputTokens: 8192,
  memoryTurns: 5,
  includeContext: true
});

let unsubscribeAuth = null;
let chatCleanup = null;
let mountGeneration = 0;

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function showError(root, message) {
  const error = makeElement("p", "ai-status ai-error", message);
  error.setAttribute("role", "alert");
  const previous = root.querySelector(".ai-error");
  if (previous) previous.remove();
  root.appendChild(error);
}

function authErrorMessage(error) {
  if (error && error.code === "owner/not-authorized") {
    return "Tài khoản không được phép.";
  }
  if (error && error.code === "auth/operation-not-allowed") {
    return "Không thể đăng nhập. Kiểm tra nhà cung cấp Google và trạng thái tài khoản trong Firebase.";
  }
  if (error && error.code === "auth/admin-restricted-operation") {
    return "Firebase đã chặn tạo tài khoản mới. Đăng nhập bằng Gmail chủ đã được tạo sẵn.";
  }
  if (error && error.code === "auth/popup-blocked") {
    return "Trình duyệt đã chặn cửa sổ đăng nhập. Cho phép cửa sổ bật lên rồi thử lại.";
  }
  return "Không thể hoàn tất đăng nhập. Mã lỗi: " +
    (error && error.code ? error.code : "không xác định");
}

function readSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    const validThinking = ["", "LOW", "MEDIUM", "HIGH"];
    const validOutput = [4096, 8192, 16384, 32768];
    const validMemory = [1, 3, 5, 10];
    const customModelId = typeof saved.customModelId === "string" &&
      /^[A-Za-z0-9._/-]{1,120}$/.test(saved.customModelId)
      ? saved.customModelId
      : "";
    const modelId = typeof saved.modelId === "string" &&
      (/^[A-Za-z0-9._/-]{1,120}$/.test(saved.modelId))
      ? saved.modelId
      : DEFAULT_SETTINGS.modelId;
    return {
      modelId,
      customModelId,
      thinkingLevel: validThinking.includes(saved.thinkingLevel)
        ? saved.thinkingLevel
        : DEFAULT_SETTINGS.thinkingLevel,
      maxOutputTokens: validOutput.includes(Number(saved.maxOutputTokens))
        ? Number(saved.maxOutputTokens)
        : DEFAULT_SETTINGS.maxOutputTokens,
      memoryTurns: validMemory.includes(Number(saved.memoryTurns))
        ? Number(saved.memoryTurns)
        : DEFAULT_SETTINGS.memoryTurns,
      includeContext: typeof saved.includeContext === "boolean"
        ? saved.includeContext
        : DEFAULT_SETTINGS.includeContext
    };
  } catch (_) {
    return Object.assign({}, DEFAULT_SETTINGS);
  }
}

function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (_) {
    // Settings remain active for this page even if storage is unavailable.
  }
}

function readHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    if (!Array.isArray(saved)) return [];
    return saved
      .filter((message) =>
        message &&
        (message.role === "user" || message.role === "assistant") &&
        typeof message.text === "string"
      )
      .slice(-MAX_SAVED_MESSAGES)
      .map((message) => ({ role: message.role, text: message.text }));
  } catch (_) {
    return [];
  }
}

function saveHistory(messages) {
  const textOnlyHistory = messages.slice(-MAX_SAVED_MESSAGES).map((message) => ({
    role: message.role,
    text: message.text
  }));
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(textOnlyHistory));
  } catch (_) {
    // The conversation remains available in memory until the tab is closed.
  }
}

function buildModel(settings) {
  const known = getModel(settings.modelId);
  if (known) return known;
  return {
    id: settings.modelId,
    label: settings.modelId,
    group: "Tùy chỉnh",
    kind: "chat",
    needsBlaze: false,
    note: "Model ID tùy chỉnh; cần được Firebase AI Logic hỗ trợ."
  };
}

function renderUnconfigured(root) {
  root.className = "ai-empty";
  root.textContent = "";
  root.appendChild(makeElement("h2", "", "Hỏi AI"));
  root.appendChild(makeElement(
    "p",
    "ai-status",
    "Chưa cấu hình Firebase. Điền các giá trị mẫu trong js/ai/config.js để bật đăng nhập."
  ));
  const link = makeElement("a", "ai-setup-link", "Xem hướng dẫn SETUP_AI.md");
  link.href = "SETUP_AI.md";
  root.appendChild(link);
}

function renderLogin(root, authModule, error) {
  root.className = "ai-empty";
  root.textContent = "";
  root.appendChild(makeElement("h2", "", "Hỏi AI"));
  root.appendChild(makeElement(
    "p",
    "ai-description",
    "Trợ lý ôn thi vấn đáp, biết bạn đang đọc câu nào."
  ));
  const login = makeElement("button", "ai-login-btn", "Đăng nhập bằng Google");
  login.type = "button";
  login.addEventListener("click", async () => {
    login.disabled = true;
    login.textContent = "Đang đăng nhập…";
    try {
      await authModule.signInAsOwner();
    } catch (signInError) {
      showError(root, authErrorMessage(signInError));
      login.disabled = false;
      login.textContent = "Đăng nhập bằng Google";
    }
  });
  root.appendChild(login);
  root.appendChild(makeElement("p", "ai-owner-note", "Chỉ tài khoản chủ mới dùng được."));
  if (error) showError(root, authErrorMessage(error));
}

function addMessageRow(list, message) {
  const row = makeElement("article", "ai-message " + message.role);
  row.setAttribute("data-role", message.role);
  const body = makeElement("div", "ai-message-body");
  body.classList.add("ai-message-content");
  row.appendChild(body);
  if (message.role === "user" && Array.isArray(message.attachmentNames) &&
      message.attachmentNames.length) {
    const files = makeElement("div", "ai-message-files");
    message.attachmentNames.forEach((name) => {
      files.appendChild(makeElement("span", "ai-message-file", "Tệp · " + name));
    });
    row.appendChild(files);
  }
  list.appendChild(row);
  updateMessageBody(body, message);
  return row;
}

function updateMessageBody(body, message) {
  if (message.role === "assistant") {
    body.innerHTML = window.renderAiMd(message.text);
  } else {
    body.textContent = message.text;
  }
}

function addModelChoice(list, model, selectedId, onSelect) {
  const choice = makeElement("button", "ai-model-choice");
  choice.type = "button";
  choice.setAttribute("aria-pressed", String(model.id === selectedId));
  const title = makeElement("span", "ai-model-title", model.label);
  const noteText = model.note + (model.needsBlaze ? " · Cần gói Blaze" : "");
  const note = makeElement("span", "ai-model-note", noteText);
  choice.append(title, note);
  choice.addEventListener("click", () => onSelect(model.id));
  list.appendChild(choice);
}

function buildPopover(popover, settings, onSettingsChange) {
  popover.textContent = "";
  const heading = makeElement("h2", "ai-popover-heading", "Model và ngữ cảnh");
  popover.appendChild(heading);

  const current = MODELS.filter((model) => model.group === "Chat đa phương thức");
  popover.appendChild(makeElement("h3", "ai-model-group-heading", "Chat đa phương thức"));
  const currentList = makeElement("div", "ai-model-list");
  current.forEach((model) => addModelChoice(
    currentList,
    model,
    settings.modelId,
    (modelId) => onSettingsChange({ modelId })
  ));
  popover.appendChild(currentList);

  if (settings.customModelId) {
    const customList = makeElement("div", "ai-model-list ai-custom-model-list");
    addModelChoice(customList, {
      id: settings.customModelId,
      label: settings.customModelId,
      note: "Model ID tùy chỉnh",
      needsBlaze: false
    }, settings.modelId, (modelId) => onSettingsChange({ modelId }));
    popover.appendChild(customList);
  }

  const legacy = makeElement("details", "ai-legacy-models");
  const legacySummary = makeElement("summary", "", "Model cũ và bản xem trước");
  const legacyList = makeElement("div", "ai-model-list");
  MODELS.filter((model) => model.group === "Cũ").forEach((model) => {
    addModelChoice(legacyList, model, settings.modelId, (modelId) => {
      onSettingsChange({ modelId });
      legacy.open = true;
    });
  });
  legacy.append(legacySummary, legacyList);
  popover.appendChild(legacy);

  const customForm = makeElement("form", "ai-custom-model");
  const customLabel = makeElement("label", "", "Thêm Model ID");
  const customInput = makeElement("input", "ai-custom-model-input");
  customInput.type = "text";
  customInput.placeholder = "Ví dụ: gemini-…";
  customInput.autocomplete = "off";
  customInput.maxLength = 120;
  customInput.value = settings.customModelId;
  customLabel.appendChild(customInput);
  const customButton = makeElement("button", "ai-secondary-btn", "Lưu");
  customButton.type = "submit";
  customForm.append(customLabel, customButton);
  customForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const modelId = customInput.value.trim();
    if (!/^[A-Za-z0-9._/-]{1,120}$/.test(modelId)) {
      customInput.setCustomValidity("Nhập Model ID hợp lệ, không có dấu cách.");
      customInput.reportValidity();
      return;
    }
    onSettingsChange({ customModelId: modelId, modelId });
  });
  const contextLabel = makeElement("label", "ai-context-setting");
  const contextToggle = makeElement("input");
  contextToggle.type = "checkbox";
  contextToggle.checked = settings.includeContext;
  contextToggle.addEventListener("change", () =>
    onSettingsChange({ includeContext: contextToggle.checked })
  );
  contextLabel.append(contextToggle, makeElement("span", "", "Chèn ngữ cảnh"));
  popover.appendChild(contextLabel);
  const contextNote = makeElement(
    "p",
    "ai-model-note ai-context-note",
    settings.includeContext
      ? "Ngữ cảnh sách sẽ được thêm vào câu hỏi khi có mục được chọn."
      : "AI chỉ trả lời như trợ lý hóa học chung."
  );
  popover.appendChild(contextNote);

  const tuning = makeElement("details", "ai-tuning");
  tuning.appendChild(makeElement("summary", "", "Tùy chỉnh sâu"));
  const tuningGrid = makeElement("div", "ai-tuning-grid");
  const thinkingLabel = makeElement("label", "", "Mức suy nghĩ");
  const thinkingSelect = makeElement("select", "ai-setting-select");
  [
    ["", "Tự động"],
    ["LOW", "Thấp"],
    ["MEDIUM", "Trung bình"],
    ["HIGH", "Cao"]
  ].forEach(([value, label]) => {
    const option = makeElement("option", "", label);
    option.value = value;
    thinkingSelect.appendChild(option);
  });
  thinkingSelect.value = settings.thinkingLevel;
  thinkingSelect.addEventListener("change", () =>
    onSettingsChange({ thinkingLevel: thinkingSelect.value })
  );
  thinkingLabel.appendChild(thinkingSelect);

  const outputLabel = makeElement("label", "", "Độ dài tối đa");
  const outputSelect = makeElement("select", "ai-setting-select");
  [4096, 8192, 16384, 32768].forEach((value) => {
    const option = makeElement("option", "", value.toLocaleString("vi-VN") + " tokens");
    option.value = String(value);
    outputSelect.appendChild(option);
  });
  outputSelect.value = String(settings.maxOutputTokens);
  outputSelect.addEventListener("change", () =>
    onSettingsChange({ maxOutputTokens: Number(outputSelect.value) })
  );
  outputLabel.appendChild(outputSelect);

  const memoryLabel = makeElement("label", "", "Ghi nhớ lượt trước");
  const memorySelect = makeElement("select", "ai-setting-select");
  [1, 3, 5, 10].forEach((value) => {
    const option = makeElement("option", "", value + " lượt");
    option.value = String(value);
    memorySelect.appendChild(option);
  });
  memorySelect.value = String(settings.memoryTurns);
  memorySelect.addEventListener("change", () =>
    onSettingsChange({ memoryTurns: Number(memorySelect.value) })
  );
  memoryLabel.appendChild(memorySelect);

  tuningGrid.append(thinkingLabel, outputLabel, memoryLabel);
  tuning.appendChild(tuningGrid);
  popover.appendChild(tuning);
  popover.appendChild(customForm);
}

function renderSignedIn(root, authModule, user) {
  if (chatCleanup) {
    chatCleanup();
    chatCleanup = null;
  }

  root.className = "ai-chat";
  root.textContent = "";
  const account = makeElement(
    "p",
    "ai-account",
    user.email || "Đã đăng nhập tài khoản chủ"
  );
  const settingsControl = makeElement("div", "ai-chat-settings");
  const settingsButton = makeElement("button", "ai-header-icon-btn", "⚙");
  settingsButton.type = "button";
  settingsButton.setAttribute("aria-label", "Cài đặt cuộc trò chuyện");
  settingsButton.setAttribute("aria-haspopup", "dialog");
  settingsButton.setAttribute("aria-expanded", "false");
  settingsButton.title = "Cài đặt";
  const settingsMenu = makeElement("div", "ai-chat-settings-menu");
  settingsMenu.id = "ai-chat-settings-menu";
  settingsMenu.hidden = true;
  settingsMenu.setAttribute("role", "dialog");
  settingsMenu.setAttribute("aria-label", "Cài đặt cuộc trò chuyện");
  settingsButton.setAttribute("aria-controls", settingsMenu.id);
  const newChat = makeElement("button", "ai-secondary-btn", "Cuộc trò chuyện mới");
  newChat.type = "button";
  const signOut = makeElement("button", "ai-secondary-btn", "Đăng xuất");
  signOut.type = "button";
  settingsMenu.append(account, newChat, signOut);
  settingsControl.append(settingsButton, settingsMenu);
  const topbarActions = document.querySelector(".topbar-actions");
  const aiToggle = document.getElementById("ai-toggle");
  topbarActions.insertBefore(settingsControl, aiToggle);

  const list = makeElement("div", "ai-messages");
  list.setAttribute("role", "log");
  list.setAttribute("aria-live", "polite");
  list.setAttribute("aria-label", "Cuộc trò chuyện với trợ lý AI");
  const status = makeElement("p", "ai-chat-status");
  status.setAttribute("aria-live", "polite");
  const dock = makeElement("div", "ai-dock");
  const contextArea = makeElement("div", "ai-context-area");
  const contextChips = makeElement("div", "ai-context-chips");
  const attachmentList = makeElement("div", "ai-attachment-list");
  attachmentList.hidden = true;
  const contextStats = makeElement("p", "ai-context-stats");
  contextArea.append(attachmentList, contextChips, contextStats);
  const form = makeElement("form", "ai-composer");
  const textarea = makeElement("textarea", "ai-input");
  textarea.rows = 1;
  textarea.placeholder = "Hỏi về thí nghiệm hoặc câu hỏi đang đọc…";
  textarea.setAttribute("aria-label", "Nhập câu hỏi cho AI");
  const toolRow = makeElement("div", "ai-composer-tools");
  const attachmentButton = makeElement("button", "ai-tool-btn", "+");
  attachmentButton.type = "button";
  attachmentButton.setAttribute("aria-label", "Đính kèm tệp");
  attachmentButton.title = "Đính kèm ảnh, PDF, âm thanh hoặc video";
  const attachmentMenu = makeElement("div", "ai-attachment-menu");
  attachmentMenu.hidden = true;
  const chooseFiles = makeElement("button", "ai-attachment-action", "Chọn tệp");
  chooseFiles.type = "button";
  const takePhoto = makeElement("button", "ai-attachment-action", "Chụp ảnh");
  takePhoto.type = "button";
  attachmentMenu.append(chooseFiles, takePhoto);
  const fileInput = makeElement("input", "sr-only");
  fileInput.type = "file";
  fileInput.multiple = true;
  fileInput.accept = "image/*,application/pdf,audio/*,video/*";
  fileInput.tabIndex = -1;
  const cameraInput = makeElement("input", "sr-only");
  cameraInput.type = "file";
  cameraInput.accept = "image/*";
  cameraInput.setAttribute("capture", "environment");
  cameraInput.tabIndex = -1;
  const modelButton = makeElement("button", "ai-model-trigger");
  modelButton.type = "button";
  modelButton.setAttribute("aria-haspopup", "dialog");
  modelButton.setAttribute("aria-expanded", "false");
  const modelDot = makeElement("span", "ai-context-dot");
  const modelLabel = makeElement("span", "ai-model-trigger-label");
  modelButton.append(modelDot, modelLabel);
  const sendButton = makeElement("button", "ai-send-btn", "Gửi");
  sendButton.type = "submit";
  toolRow.append(attachmentButton, attachmentMenu, modelButton, sendButton);
  form.append(textarea, fileInput, cameraInput, toolRow);
  dock.append(status, contextArea, form);

  const popover = makeElement("section", "ai-popover");
  popover.hidden = true;
  popover.setAttribute("role", "dialog");
  popover.setAttribute("aria-label", "Cài đặt model và ngữ cảnh");
  root.append(list, dock, popover);
  document.body.appendChild(popover);

  let settings = readSettings();
  let messages = readHistory();
  let contextIds = Array.isArray(window.LABMANA_AI_CONTEXT_IDS)
    ? window.LABMANA_AI_CONTEXT_IDS.slice()
    : [];
  let partSelections = {};
  const pendingHighlight = window.LABMANA_AI_PENDING_HIGHLIGHT;
  if (pendingHighlight && typeof pendingHighlight.text === "string") {
    setHighlightContext(pendingHighlight.text, pendingHighlight.label);
    if (!contextIds.includes("highlight:current")) contextIds.push("highlight:current");
    window.LABMANA_AI_PENDING_HIGHLIGHT = null;
  }
  window.LABMANA_AI_CONTEXT_IDS = contextIds.slice();
  let activeController = null;
  let activeAssistantBody = null;
  let attachments = [];
  let isPreparingFiles = false;
  let attachmentGeneration = 0;
  let framePending = false;
  let frameId = null;
  let unmounted = false;

  function refreshModelButton() {
    modelLabel.textContent = buildModel(settings).label;
    modelDot.hidden = !settings.includeContext ||
      getContexts(contextIds, partSelections).length === 0;
    modelButton.setAttribute("aria-label", "Model: " + buildModel(settings).label);
  }

  function notifyContextChange() {
    window.LABMANA_AI_CONTEXT_IDS = contextIds.slice();
    window.dispatchEvent(new CustomEvent("labmana:ai-context-change", {
      detail: { ids: contextIds.slice() }
    }));
  }

  function renderContextArea() {
    const visibleContexts = getContexts(contextIds);
    const selectedContexts = getContexts(contextIds, partSelections);
    const sentContexts = settings.includeContext ? selectedContexts : [];
    const estimate = estimateTokens(selectedContexts);
    const blocked = settings.includeContext && estimate.tokens > 900000;
    contextArea.hidden = visibleContexts.length === 0 && attachments.length === 0;
    contextChips.textContent = "";
    visibleContexts.forEach((context) => {
      const chip = makeElement("div", "ai-context-chip");
      const label = makeElement("span", "ai-context-chip-label", context.label);
      chip.appendChild(label);

      if (context.parts) {
        const parts = makeElement("details", "ai-context-parts");
        const summary = makeElement("summary", "", "Phần");
        const partList = makeElement("div", "ai-context-parts-menu");
        [
          ["question", "Câu hỏi"],
          ["quick", "Trả lời nhanh"],
          ["deep", "Giải thích"]
        ].forEach(([key, title]) => {
          const option = makeElement("label", "ai-context-part-option");
          const checkbox = makeElement("input");
          checkbox.type = "checkbox";
          const chosen = partSelections[context.id];
          checkbox.checked = !Array.isArray(chosen) || chosen.includes(key);
          checkbox.addEventListener("change", () => {
            const selected = Array.isArray(partSelections[context.id])
              ? partSelections[context.id].slice()
              : ["question", "quick", "deep"];
            partSelections[context.id] = checkbox.checked
              ? Array.from(new Set(selected.concat(key)))
              : selected.filter((item) => item !== key);
            renderContextArea();
          });
          option.append(checkbox, makeElement("span", "", title));
          partList.appendChild(option);
        });
        parts.append(summary, partList);
        chip.appendChild(parts);
      }

      const remove = makeElement("button", "ai-context-remove", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", "Bỏ " + context.label + " khỏi ngữ cảnh");
      remove.addEventListener("click", () => {
        contextIds = contextIds.filter((id) => id !== context.id);
        delete partSelections[context.id];
        notifyContextChange();
        renderContextArea();
      });
      chip.appendChild(remove);
      contextChips.appendChild(chip);
    });

    contextStats.classList.toggle("is-warning", estimate.tokens > 600000);
    contextStats.classList.toggle("is-error", blocked);
    if (!visibleContexts.length || !settings.includeContext) {
      contextStats.textContent = "";
    } else if (blocked) {
      contextStats.textContent = visibleContexts.length + " mục · khoảng " +
        estimate.tokens.toLocaleString("vi-VN") +
        " token — quá giới hạn, hãy bỏ bớt ngữ cảnh.";
    } else {
      contextStats.textContent = sentContexts.length + " mục · khoảng " +
        estimate.tokens.toLocaleString("vi-VN") + " token" +
        (estimate.tokens > 600000 ? " — gần giới hạn" : "");
    }
    window.dispatchEvent(new CustomEvent("labmana:ai-context-stats", {
      detail: {
        count: selectedContexts.length,
        tokens: estimate.tokens,
        blocked
      }
    }));
    refreshModelButton();
    return { contexts: sentContexts, blocked };
  }

  function renderAttachmentList() {
    attachmentList.textContent = "";
    attachments.forEach((attachment) => {
      const item = makeElement("div", "ai-attachment-item");
      if (attachment.previewUrl) {
        const preview = makeElement("img", "ai-attachment-preview");
        preview.src = attachment.previewUrl;
        preview.alt = "";
        item.appendChild(preview);
      }
      const name = makeElement("span", "ai-attachment-name", attachment.name);
      const size = makeElement(
        "span",
        "ai-attachment-size",
        Math.ceil(attachment.size / 1024) + " KB"
      );
      const remove = makeElement("button", "ai-attachment-remove", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", "Bỏ tệp " + attachment.name);
      remove.addEventListener("click", () => {
        attachments = attachments.filter((item) => item !== attachment);
        if (attachment.previewUrl) URL.revokeObjectURL(attachment.previewUrl);
        renderAttachmentList();
      });
      item.append(name, size, remove);
      attachmentList.appendChild(item);
    });
    attachmentList.hidden = attachments.length === 0;
    contextArea.hidden = attachments.length === 0 &&
      contextChips.childElementCount === 0;
  }

  function clearAttachments() {
    attachmentGeneration += 1;
    isPreparingFiles = false;
    attachments.forEach((attachment) => {
      if (attachment.previewUrl) URL.revokeObjectURL(attachment.previewUrl);
    });
    attachments = [];
    renderAttachmentList();
  }

  async function prepareFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const generation = ++attachmentGeneration;
    isPreparingFiles = true;
    updateComposer();
    status.classList.remove("ai-error");
    try {
      for (const file of files) {
        const prepared = await prepareAttachment(file);
        if (generation !== attachmentGeneration || unmounted) return;
        const totalEncodedSize = attachments.reduce(
          (sum, item) => sum + item.size,
          prepared.size
        );
        if (totalEncodedSize > MAX_REQUEST_BYTES) {
          throw new Error("ai/request-too-large");
        }
        prepared.previewUrl = prepared.mimeType.startsWith("image/")
          ? URL.createObjectURL(file)
          : "";
        attachments.push(prepared);
      }
      renderAttachmentList();
      status.textContent = "";
    } catch (error) {
      if (generation !== attachmentGeneration || unmounted) return;
      renderAttachmentList();
      status.textContent = getAttachmentErrorMessage(error);
      status.classList.add("ai-error");
    } finally {
      if (generation === attachmentGeneration && !unmounted) {
        isPreparingFiles = false;
        updateComposer();
      }
    }
  }

  function updatePopover() {
    buildPopover(popover, settings, (patch) => {
      settings = Object.assign({}, settings, patch);
      saveSettings(settings);
      refreshModelButton();
      renderContextArea();
      const needsRebuild = Object.prototype.hasOwnProperty.call(patch, "modelId") ||
        Object.prototype.hasOwnProperty.call(patch, "customModelId");
      if (needsRebuild) {
        const tuning = popover.querySelector(".ai-tuning");
        const legacy = popover.querySelector(".ai-legacy-models");
        const tuningOpen = Boolean(tuning && tuning.open);
        const legacyOpen = Boolean(legacy && legacy.open);
        updatePopover();
        const nextTuning = popover.querySelector(".ai-tuning");
        const nextLegacy = popover.querySelector(".ai-legacy-models");
        if (nextTuning) nextTuning.open = tuningOpen;
        if (nextLegacy) nextLegacy.open = legacyOpen;
        modelButton.setAttribute("aria-expanded", "true");
      } else {
        const note = popover.querySelector(".ai-context-note");
        if (note) {
          note.textContent = settings.includeContext
            ? "Ngữ cảnh sách sẽ được thêm vào câu hỏi khi có mục được chọn."
            : "AI chỉ trả lời như trợ lý hóa học chung.";
        }
      }
    });
  }

  function drawMessages() {
    list.textContent = "";
    if (!messages.length) {
      const empty = makeElement("div", "ai-welcome");
      empty.appendChild(makeElement("h2", "", "Hỏi AI"));
      empty.appendChild(makeElement(
        "p",
        "",
        "Trợ lý ôn thi vấn đáp, biết bạn đang đọc câu nào."
      ));
      const prompts = makeElement("div", "ai-suggestions");
      [
        "Giải thích câu này dễ hiểu hơn",
        "Ra 3 câu hỏi phụ giảng viên có thể hỏi thêm",
        "Tóm tắt thành 5 ý để nhớ"
      ].forEach((prompt) => {
        const suggestion = makeElement("button", "ai-suggestion", prompt);
        suggestion.type = "button";
        suggestion.addEventListener("click", () => {
          textarea.value = prompt;
          sendMessage();
        });
        prompts.appendChild(suggestion);
      });
      empty.appendChild(prompts);
      list.appendChild(empty);
      return;
    }
    messages.forEach((message) => addMessageRow(list, message));
    list.scrollTop = list.scrollHeight;
  }

  function updateComposer() {
    const streaming = Boolean(activeController);
    textarea.disabled = streaming;
    attachmentButton.disabled = streaming || isPreparingFiles;
    sendButton.disabled = isPreparingFiles;
    sendButton.textContent = streaming ? "Dừng" : "Gửi";
    sendButton.classList.toggle("is-stop", streaming);
    sendButton.setAttribute("aria-label", streaming ? "Dừng câu trả lời" : "Gửi câu hỏi");
  }

  function finishStream() {
    activeController = null;
    activeAssistantBody = null;
    updateComposer();
  }

  async function sendMessage() {
    if (activeController) {
      activeController.abort();
      status.textContent = "Đang dừng câu trả lời…";
      sendButton.disabled = true;
      return;
    }
    if (isPreparingFiles) return;
    let prompt = textarea.value.trim();
    if (!prompt && !attachments.length) return;
    if (!prompt) prompt = "Hãy phân tích các tệp đính kèm.";

    const contextState = renderContextArea();
    if (contextState.blocked) {
      status.textContent = "Ngữ cảnh vượt giới hạn. Hãy bỏ bớt mục trước khi gửi.";
      status.classList.add("ai-error");
      return;
    }
    const priorHistory = messages.slice(-settings.memoryTurns * 2);
    const requestAttachments = attachments.slice();
    const requestOptions = {
      modelId: settings.modelId,
      history: priorHistory,
      prompt,
      maxOutputTokens: settings.maxOutputTokens,
      thinkingLevel: settings.thinkingLevel,
      attachments: requestAttachments,
      systemInstruction: composeSystemInstruction(
        contextState.contexts,
        settings.includeContext
      )
    };
    if (estimateMessageRequestBytes(requestOptions) > MAX_REQUEST_BYTES) {
      status.textContent = "Yêu cầu vượt giới hạn 20 MB. Bỏ bớt tệp hoặc giảm số lượt nhớ.";
      status.classList.add("ai-error");
      return;
    }

    status.textContent = "";
    status.classList.remove("ai-error");
    const userMessage = { role: "user", text: prompt };
    if (requestAttachments.length) {
      userMessage.attachmentNames = requestAttachments.map((item) => item.name);
    }
    messages.push(userMessage);
    saveHistory(messages);
    if (list.querySelector(".ai-welcome")) list.textContent = "";
    addMessageRow(list, userMessage);
    if (requestAttachments.length) clearAttachments();

    const assistantMessage = { role: "assistant", text: "" };
    messages.push(assistantMessage);
    const assistantRow = addMessageRow(list, assistantMessage);
    activeAssistantBody = assistantRow.querySelector(".ai-message-content");
    activeController = new AbortController();
    const signal = activeController.signal;
    textarea.value = "";
    textarea.style.height = "auto";
    updateComposer();
    list.scrollTop = list.scrollHeight;

    try {
      const result = await streamMessage({
        ...requestOptions,
        signal,
        onDelta(delta) {
          assistantMessage.text += delta;
          if (!framePending) {
            framePending = true;
            frameId = window.requestAnimationFrame(() => {
              framePending = false;
              frameId = null;
              if (!unmounted && activeAssistantBody) {
                updateMessageBody(activeAssistantBody, assistantMessage);
                list.scrollTop = list.scrollHeight;
              }
            });
          }
        },
        onFallback(label) {
          status.textContent = "Đã chuyển sang " + label + ".";
        },
        onRetry(label) {
          assistantMessage.text = "";
          updateMessageBody(activeAssistantBody, assistantMessage);
          status.textContent = label + " gặp lỗi. Đang thử model dự phòng…";
        }
      });
      if (result.cancelled) status.textContent = "Đã dừng tạo câu trả lời.";
      else if (!status.textContent) status.textContent = "Dùng " + buildModel({
        modelId: result.modelId
      }).label + ".";
    } catch (error) {
      if (assistantMessage.text) {
        status.textContent = getAiErrorMessage(error);
      } else {
        messages.pop();
        assistantRow.remove();
        status.textContent = getAiErrorMessage(error);
        status.classList.add("ai-error");
      }
    } finally {
      if (framePending) {
        if (frameId !== null && window.cancelAnimationFrame) {
          window.cancelAnimationFrame(frameId);
        }
        framePending = false;
        frameId = null;
      }
      if (activeAssistantBody) updateMessageBody(activeAssistantBody, assistantMessage);
      saveHistory(messages);
      finishStream();
      sendButton.disabled = false;
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    sendMessage();
  });
  textarea.addEventListener("input", () => {
    textarea.style.height = "auto";
    textarea.style.height = Math.min(textarea.scrollHeight, 140) + "px";
  });
  textarea.addEventListener("paste", (event) => {
    const items = Array.from(event.clipboardData && event.clipboardData.items || []);
    const imageFiles = items
      .filter((item) => item.type.indexOf("image/") === 0)
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (imageFiles.length) {
      event.preventDefault();
      prepareFiles(imageFiles);
    }
  });
  popover.addEventListener("input", (event) => {
    if (event.target.classList.contains("ai-custom-model-input")) {
      event.target.setCustomValidity("");
    }
  });
  textarea.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      if (!activeController) sendMessage();
    }
  });
  settingsButton.addEventListener("click", () => {
    const open = settingsMenu.hidden;
    settingsMenu.hidden = !open;
    settingsButton.setAttribute("aria-expanded", String(open));
    if (open) newChat.focus();
  });
  newChat.addEventListener("click", () => {
    settingsMenu.hidden = true;
    settingsButton.setAttribute("aria-expanded", "false");
    if (activeController) activeController.abort();
    clearAttachments();
    updateComposer();
    messages = [];
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch (_) {
      // The visible conversation is still cleared.
    }
    status.textContent = "";
    status.classList.remove("ai-error");
    drawMessages();
    textarea.focus();
  });
  signOut.addEventListener("click", async () => {
    settingsMenu.hidden = true;
    settingsButton.setAttribute("aria-expanded", "false");
    signOut.disabled = true;
    try {
      await authModule.signOutOwner();
    } catch (error) {
      status.textContent = authErrorMessage(error);
      status.classList.add("ai-error");
      signOut.disabled = false;
    }
  });
  modelButton.addEventListener("click", () => {
    const open = popover.hidden;
    popover.hidden = !open;
    modelButton.setAttribute("aria-expanded", String(open));
    if (open) updatePopover();
  });
  attachmentButton.addEventListener("click", () => {
    attachmentMenu.hidden = !attachmentMenu.hidden;
  });
  chooseFiles.addEventListener("click", () => fileInput.click());
  takePhoto.addEventListener("click", () => cameraInput.click());
  fileInput.addEventListener("change", () => {
    prepareFiles(fileInput.files);
    fileInput.value = "";
    attachmentMenu.hidden = true;
  });
  cameraInput.addEventListener("change", () => {
    prepareFiles(cameraInput.files);
    cameraInput.value = "";
    attachmentMenu.hidden = true;
  });

  const closePopoverOnOutsideClick = (event) => {
    if (!popover.contains(event.target) && !modelButton.contains(event.target)) {
      popover.hidden = true;
      modelButton.setAttribute("aria-expanded", "false");
    }
  };
  const closeAttachmentMenuOnOutsideClick = (event) => {
    if (!attachmentMenu.contains(event.target) &&
        !attachmentButton.contains(event.target)) {
      attachmentMenu.hidden = true;
    }
  };
  const closeSettingsMenuOnOutsideClick = (event) => {
    if (!settingsMenu.contains(event.target) &&
        !settingsButton.contains(event.target)) {
      settingsMenu.hidden = true;
      settingsButton.setAttribute("aria-expanded", "false");
    }
  };
  const onContextChange = (event) => {
    if (!event.detail || !Array.isArray(event.detail.ids)) return;
    contextIds = event.detail.ids.slice();
    renderContextArea();
  };
  const onContextSelectionRequest = (event) => {
    if (event.detail && Array.isArray(event.detail.ids)) {
      contextIds = event.detail.ids.slice();
    }
    renderContextArea();
  };
  const closePopoverOnEscape = (event) => {
    if (event.key !== "Escape") return;
    if (!settingsMenu.hidden) {
      settingsMenu.hidden = true;
      settingsButton.setAttribute("aria-expanded", "false");
      settingsButton.focus();
    } else if (!popover.hidden) {
      popover.hidden = true;
      modelButton.setAttribute("aria-expanded", "false");
      modelButton.focus();
    }
  };
  document.addEventListener("pointerdown", closePopoverOnOutsideClick);
  document.addEventListener("pointerdown", closeAttachmentMenuOnOutsideClick);
  document.addEventListener("pointerdown", closeSettingsMenuOnOutsideClick);
  window.addEventListener("keydown", closePopoverOnEscape);
  window.addEventListener("labmana:ai-context-change", onContextChange);
  window.addEventListener(
    "labmana:ai-context-selection-request",
    onContextSelectionRequest
  );

  const syncDockSpace = () => {
    const mobile = window.matchMedia("(max-width: 600px)").matches;
    const space = mobile ? dock.getBoundingClientRect().height + 12 : 30;
    list.style.setProperty("--ai-dock-space", Math.ceil(space) + "px");
  };
  const dockResizeObserver = typeof ResizeObserver === "function"
    ? new ResizeObserver(syncDockSpace)
    : null;
  if (dockResizeObserver) dockResizeObserver.observe(dock);
  window.addEventListener("resize", syncDockSpace);
  syncDockSpace();

  chatCleanup = () => {
    unmounted = true;
    if (activeController) activeController.abort();
    settingsControl.remove();
    document.removeEventListener("pointerdown", closePopoverOnOutsideClick);
    document.removeEventListener("pointerdown", closeAttachmentMenuOnOutsideClick);
    document.removeEventListener("pointerdown", closeSettingsMenuOnOutsideClick);
    window.removeEventListener("keydown", closePopoverOnEscape);
    window.removeEventListener("labmana:ai-context-change", onContextChange);
    window.removeEventListener(
      "labmana:ai-context-selection-request",
      onContextSelectionRequest
    );
    window.removeEventListener("resize", syncDockSpace);
    if (dockResizeObserver) dockResizeObserver.disconnect();
    clearAttachments();
    popover.remove();
  };
  refreshModelButton();
  renderContextArea();
  drawMessages();
}

export async function mountAiTab(container) {
  unmountAiTab();
  const generation = mountGeneration;
  const root = makeElement("section", "ai-empty");
  container.textContent = "";
  container.appendChild(root);

  if (!isFirebaseConfigured()) {
    renderUnconfigured(root);
    return;
  }

  root.appendChild(makeElement("p", "ai-status", "Đang kiểm tra đăng nhập…"));
  try {
    const authModule = await import("./auth.js");
    if (!root.isConnected || generation !== mountGeneration) return;
    const unsubscribe = await authModule.watchOwner((user, error) => {
      if (!root.isConnected) return;
      if (user) renderSignedIn(root, authModule, user);
      else {
        if (chatCleanup) {
          chatCleanup();
          chatCleanup = null;
        }
        renderLogin(root, authModule, error);
      }
    });
    if (!root.isConnected || generation !== mountGeneration) {
      unsubscribe();
      return;
    }
    unsubscribeAuth = unsubscribe;
  } catch (error) {
    if (root.isConnected) showError(root, authErrorMessage(error));
  }
}

export function unmountAiTab() {
  mountGeneration += 1;
  if (unsubscribeAuth) {
    unsubscribeAuth();
    unsubscribeAuth = null;
  }
  if (chatCleanup) {
    chatCleanup();
    chatCleanup = null;
  }
}

window.unmountAiTab = unmountAiTab;
