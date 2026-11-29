function bookData() {
  return window.BOOK && Array.isArray(window.BOOK.lessons) ? window.BOOK : null;
}

function findLesson(id) {
  const book = bookData();
  return book && book.lessons.find((lesson) => Number(lesson.id) === Number(id));
}

function findQuestion(lesson, no) {
  return lesson && lesson.questions.find((question) => Number(question.no) === Number(no));
}

function bookContext() {
  const book = bookData();
  if (!book) return null;
  const sections = [book.title, book.intro_md];
  book.lessons.forEach((lesson) => {
    sections.push("Bài " + lesson.id + " · " + lesson.title);
    sections.push(lesson.intro_md || "");
    lesson.questions.forEach((question) => {
      sections.push(
        "Câu " + question.no + (question.tag ? " · " + question.tag : "") +
        "\nCâu hỏi: " + (question.question || "") +
        "\nTrả lời nhanh: " + (question.quick_md || "") +
        "\nGiải thích: " + (question.deep_md || "")
      );
    });
  });
  const text = sections.filter(Boolean).join("\n\n");
  return {
    id: "book",
    label: "Cả cuốn sách",
    text,
    chars: text.length,
    parts: null
  };
}

function lessonContext(lesson) {
  return {
    id: "lesson:" + lesson.id,
    label: "Cả Bài " + lesson.id,
    text: [
      "Bài " + lesson.id + " · " + lesson.title,
      lesson.intro_md || "",
      ...lesson.questions.map((question) =>
        "Câu " + question.no + (question.tag ? " · " + question.tag : "") +
        "\nCâu hỏi: " + (question.question || "") +
        "\nTrả lời nhanh: " + (question.quick_md || "") +
        "\nGiải thích: " + (question.deep_md || "")
      )
    ].filter(Boolean).join("\n\n"),
    chars: 0,
    parts: null
  };
}

function overviewContext(lesson) {
  return {
    id: "overview:" + lesson.id,
    label: "Tổng quan Bài " + lesson.id,
    text: "Bài " + lesson.id + " · " + lesson.title + "\n" + (lesson.intro_md || ""),
    chars: 0,
    parts: null
  };
}

function questionContext(lesson, question) {
  const label = "Bài " + lesson.id + " · Câu " + question.no;
  const tag = question.tag ? " · " + question.tag : "";
  return {
    id: "question:" + lesson.id + ":" + question.no,
    label,
    parts: {
      question: "Câu hỏi: " + (question.question || ""),
      quick: "Trả lời nhanh: " + (question.quick_md || ""),
      deep: "Giải thích: " + (question.deep_md || "")
    }
  };
}

let highlight = null;

export function setHighlightContext(text, label) {
  if (typeof text !== "string" || !text.trim()) {
    highlight = null;
    return;
  }
  highlight = {
    id: "highlight:current",
    label: label || "Đoạn bôi đen",
    text: text,
    chars: text.length,
    parts: null
  };
}

export function getDefaultContextId(hash) {
  const value = String(hash || "").replace(/^#/, "");
  const match = value.match(/^b(\d+)(?:-c(\d+))?$/);
  if (!match) return null;
  const lesson = findLesson(match[1]);
  if (!lesson) return null;
  if (match[2] === undefined) return "overview:" + lesson.id;
  const question = findQuestion(lesson, match[2]);
  return question ? "question:" + lesson.id + ":" + question.no : null;
}

function getContext(id) {
  if (id === "book") return bookContext();
  if (id === "highlight:current") return highlight;
  let match = String(id).match(/^(lesson|overview):(\d+)$/);
  if (match) {
    const lesson = findLesson(match[2]);
    if (!lesson) return null;
    return match[1] === "lesson" ? lessonContext(lesson) : overviewContext(lesson);
  }
  match = String(id).match(/^question:(\d+):(\d+)$/);
  if (match) {
    const lesson = findLesson(match[1]);
    const question = findQuestion(lesson, match[2]);
    return question ? questionContext(lesson, question) : null;
  }
  return null;
}

export function getContexts(ids, partSelections) {
  const selectedIds = Array.from(new Set(Array.isArray(ids) ? ids : []));
  if (selectedIds.includes("book")) {
    return [bookContext()].filter(Boolean);
  }

  const selectedLessons = new Set(
    selectedIds
      .map((id) => String(id).match(/^lesson:(\d+)$/))
      .filter(Boolean)
      .map((match) => match[1])
  );
  return selectedIds
    .map((id) => getContext(id))
    .filter((context) => {
      if (!context) return false;
      const lessonMatch = context.id.match(/^(?:overview|question):(\d+)/);
      return !lessonMatch || !selectedLessons.has(lessonMatch[1]);
    })
    .map((context) => {
      if (!context.parts) {
        return Object.assign({}, context, { chars: context.text.length });
      }
      const chosen = partSelections && partSelections[context.id];
      const keys = Array.isArray(chosen) ? chosen : ["question", "quick", "deep"];
      const text = keys
        .filter((key) => Object.prototype.hasOwnProperty.call(context.parts, key))
        .map((key) => context.parts[key])
        .filter(Boolean)
        .join("\n");
      return Object.assign({}, context, {
        text: text ? "[" + context.label + "]\n" + text : "",
        chars: text ? ("[" + context.label + "]\n" + text).length : 0
      });
    })
    .filter((context) => Boolean(context.text));
}

export function estimateTokens(contexts) {
  const chars = (contexts || []).reduce((total, context) =>
    total + String(context.text || "").length, 0
  );
  return { chars, tokens: Math.ceil(chars / 3) };
}

export function formatContexts(contexts) {
  return (contexts || []).map((context) => {
    const text = context.parts
      ? context.text
      : "[" + context.label + "]\n" + context.text;
    return text;
  }).join("\n\n");
}

export function composeSystemInstruction(contexts, enabled) {
  const base = [
    "Bạn là trợ lý ôn thi vấn đáp học phần Thí nghiệm Hóa học Vô cơ cho sinh viên Việt Nam.",
    enabled && contexts.length
      ? "Trả lời bằng tiếng Việt, bám sát NGỮ CẢNH SÁCH bên dưới. Nếu câu hỏi nằm ngoài ngữ cảnh, nói rõ rồi trả lời bằng kiến thức hóa học chung."
      : "Trả lời bằng tiếng Việt như một trợ lý hóa học chung; nếu thiếu dữ kiện, nói rõ.",
    "Ưu tiên câu trả lời thực chiến 30–45 giây trước (hiện tượng, phương trình); giải thích bản chất khi được hỏi.",
    "Viết công thức bằng LaTeX trong $...$ hoặc $$...$$; ký hiệu hóa học dùng \\text{}, không dùng \\ce.",
    "Nếu liên quan acid/kiềm đặc, chất oxy hóa mạnh, phản ứng tỏa nhiệt hoặc khí độc, đặt CẢNH BÁO AN TOÀN ở dòng đầu.",
    "Không bịa số liệu; nếu không chắc thì nói rõ."
  ].join("\n");
  if (!enabled || !contexts.length) return base;
  return base + "\n\n=== NGỮ CẢNH SÁCH ===\n" + formatContexts(contexts);
}

window.LABMANA_AI_CONTEXT_API = {
  getContexts,
  estimateTokens
};
window.dispatchEvent(new CustomEvent("labmana:ai-context-api-ready"));
