(function () {
  "use strict";

  var book = window.BOOK;
  var app = document.getElementById("app");
  var positionLabel = document.getElementById("reading-position");
  var contentsToggle = document.getElementById("contents-toggle");
  var progressMenu = document.getElementById("progress-menu");
  var progressBackdrop = document.getElementById("progress-backdrop");
  var contentsSearch = document.getElementById("contents-search");
  var contentsList = document.getElementById("contents-list");
  var previousButton = document.getElementById("previous-question");
  var nextButton = document.getElementById("next-question");
  var bottomNav = document.getElementById("bottom-nav");
  var aiToggle = document.getElementById("ai-toggle");
  var aiToggleLabel = document.getElementById("ai-toggle-label");
  var aiBackChevron = document.getElementById("ai-back-chevron");
  var currentRoute = { type: "home" };
  var currentHash = "#";
  var aiReturnHash = null;
  var isAiView = false;
  var aiSelectionMode = false;
  var aiContextStats = null;
  var visited = new Set();
  var tocObserver = null;
  var totalQuestions = 0;
  var storageKeys = {
    route: "labmana-reading-route",
    tab: "labmana-answer-tab"
  };
  var activeAnswerTab = readStorage(storageKeys.tab) === "deep" ? "deep" : "quick";

  if (!Array.isArray(window.LABMANA_AI_CONTEXT_IDS)) {
    window.LABMANA_AI_CONTEXT_IDS = [];
  }

  var selectionAskButton = document.createElement("button");
  selectionAskButton.type = "button";
  selectionAskButton.className = "ai-selection-ask";
  selectionAskButton.textContent = "Hỏi AI";
  selectionAskButton.hidden = true;
  selectionAskButton.setAttribute("aria-label", "Hỏi AI về đoạn văn bản đã chọn");
  document.body.appendChild(selectionAskButton);

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (error) {
      // Storage có thể bị trình duyệt chặn; nội dung vẫn hoạt động bình thường.
    }
  }

  function readSessionStorage(key) {
    try {
      return window.sessionStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function writeSessionStorage(key, value) {
    try {
      window.sessionStorage.setItem(key, value);
    } catch (error) {
      // Session storage is optional; the return button still works in memory.
    }
  }

  function lessonById(id) {
    return book.lessons.find(function (lesson) {
      return Number(lesson.id) === Number(id);
    });
  }

  function questionByNo(lesson, no) {
    return lesson.questions.find(function (question) {
      return Number(question.no) === Number(no);
    });
  }

  function routeHash(route) {
    if (route.type === "home") return "#";
    if (route.type === "overview") return "#b" + route.lesson.id;
    return "#b" + route.lesson.id + "-c" + route.question.no;
  }

  function contextIdForRoute(route) {
    if (!route || route.type === "home") return null;
    if (route.type === "overview") return "overview:" + route.lesson.id;
    return "question:" + route.lesson.id + ":" + route.question.no;
  }

  function setAiContextIds(ids) {
    window.LABMANA_AI_CONTEXT_IDS = Array.from(new Set(ids));
    syncAiContextCheckboxes();
    window.dispatchEvent(new CustomEvent("labmana:ai-context-change", {
      detail: { ids: window.LABMANA_AI_CONTEXT_IDS.slice() }
    }));
  }

  function hasAiContext(id) {
    return window.LABMANA_AI_CONTEXT_IDS.includes(id);
  }

  function toggleAiContext(id, checked) {
    var ids = window.LABMANA_AI_CONTEXT_IDS.slice();
    if (checked && !ids.includes(id)) ids.push(id);
    if (!checked) ids = ids.filter(function (item) { return item !== id; });
    setAiContextIds(ids);
  }

  function syncAiContextCheckboxes() {
    if (!aiSelectionMode) return;
    Array.prototype.forEach.call(
      contentsList.querySelectorAll("[data-context-id]"),
      function (checkbox) {
        checkbox.checked = hasAiContext(checkbox.dataset.contextId);
      }
    );
    if (aiContextStats) {
      var api = window.LABMANA_AI_CONTEXT_API;
      if (api) {
        var contexts = api.getContexts(window.LABMANA_AI_CONTEXT_IDS);
        var estimate = api.estimateTokens(contexts);
        aiContextStats.textContent = contexts.length + " mục · khoảng " +
          estimate.tokens.toLocaleString("vi-VN") + " token";
      } else {
        aiContextStats.textContent = "Đang tính ngữ cảnh…";
      }
    }
  }

  function onAiContextStats(event) {
    if (!aiContextStats || !event.detail) return;
    aiContextStats.textContent = event.detail.count + " mục · khoảng " +
      event.detail.tokens.toLocaleString("vi-VN") + " token";
    aiContextStats.classList.toggle("is-warning", event.detail.tokens > 600000);
    aiContextStats.classList.toggle("is-error", event.detail.blocked);
  }

  function onAiContextIdsChange(event) {
    if (!event.detail || !Array.isArray(event.detail.ids)) return;
    window.LABMANA_AI_CONTEXT_IDS = event.detail.ids.slice();
    syncAiContextCheckboxes();
  }

  function parseRoute(hash) {
    var value = String(hash || "").replace(/^#/, "");
    if (!value) return { type: "home" };

    var match = value.match(/^b(\d+)(?:-c(\d+))?$/);
    if (!match) return null;

    var lesson = lessonById(Number(match[1]));
    if (!lesson) return null;
    if (match[2] === undefined) return { type: "overview", lesson: lesson };

    var question = questionByNo(lesson, Number(match[2]));
    return question ? { type: "question", lesson: lesson, question: question } : null;
  }

  function updateReadingPosition(route) {
    if (!route || route.type === "home") {
      positionLabel.textContent = "Giới thiệu";
    } else if (route.type === "overview") {
      positionLabel.textContent = "Bài " + route.lesson.id + " · Tổng quan";
    } else {
      positionLabel.textContent = "Bài " + route.lesson.id + " · Câu " +
        route.question.no + "/" + route.lesson.questions.length;
    }
  }

  function updateAiToggle(isOpen) {
    aiToggleLabel.textContent = isOpen ? "Quay về" : "AI";
    aiBackChevron.hidden = !isOpen;
    aiToggle.setAttribute("aria-label", isOpen ? "Quay về vị trí đọc" : "Mở trợ lý AI");
  }

  function showAiPlaceholder() {
    if (!aiReturnHash) {
      var savedHash = readSessionStorage("labmana-ai-return-route") ||
        readStorage(storageKeys.route) || "#";
      aiReturnHash = parseRoute(savedHash) ? savedHash : "#";
    }
    var returnRoute = parseRoute(aiReturnHash);
    if (!window.LABMANA_AI_CONTEXT_IDS.length) {
      var defaultContextId = contextIdForRoute(returnRoute);
      if (defaultContextId) setAiContextIds([defaultContextId]);
    }
    if (returnRoute) updateReadingPosition(returnRoute);

    isAiView = true;
    document.body.classList.add("ai-open");
    closeContents();
    updateAiToggle(true);
    bottomNav.hidden = true;
    app.textContent = "";

    var placeholder = document.createElement("section");
    placeholder.className = "ai-empty";
    var heading = document.createElement("h2");
    heading.textContent = "Hỏi AI";
    var description = document.createElement("p");
    description.textContent = "Trợ lý AI đang được chuẩn bị.";
    placeholder.append(heading, description);
    app.appendChild(placeholder);
    document.title = "Hỏi AI – LABMANA";

    import("./ai/ui.js")
      .then(function (aiUi) {
        if (isAiView) return aiUi.mountAiTab(app);
      })
      .catch(function () {
        if (!isAiView) return;
        var error = document.createElement("p");
        error.className = "ai-status ai-error";
        error.setAttribute("role", "alert");
        error.textContent = "Không tải được tab AI. Hãy mở trang bằng Live Server hoặc GitHub Pages.";
        placeholder.replaceChildren(heading, error);
      });
  }

  function returnFromAi() {
    var hash = aiReturnHash || readSessionStorage("labmana-ai-return-route") || "#";
    var url = window.location.pathname + window.location.search + hash;
    window.history.replaceState(null, "", url);
    var route = parseRoute(hash);
    applyRoute(route || { type: "home" }, route ? hash : "#");
  }

  function lessonIndex(lesson) {
    return book.lessons.indexOf(lesson);
  }

  function questionIndex(lesson, question) {
    return lesson.questions.indexOf(question);
  }

  function goTo(hash) {
    closeContents();
    if (window.location.hash === hash ||
        (hash === "#" && window.location.hash === "" && window.location.href.endsWith("#"))) {
      applyRoute(parseRoute(hash), hash);
      return;
    }
    window.location.hash = hash;
  }

  function applyRoute(route, hash) {
    if (!route) route = { type: "home" };
    var wasAiView = isAiView;
    if (isAiView && typeof window.unmountAiTab === "function") {
      window.unmountAiTab();
    }
    isAiView = false;
    aiSelectionMode = false;
    selectionAskButton.hidden = true;
    window.LABMANA_AI_PENDING_HIGHLIGHT = null;
    document.body.classList.remove("ai-open");
    updateAiToggle(false);
    bottomNav.hidden = false;
    currentRoute = route;
    currentHash = hash || routeHash(route);
    writeStorage(storageKeys.route, currentHash);
    closeContents();
    if (wasAiView) buildContents();
    renderPage();
    refreshContents();
    window.scrollTo(0, 0);
  }

  function onHashChange() {
    var hash = window.location.hash;
    if (hash === "#ai") {
      showAiPlaceholder();
      return;
    }
    if (!hash && window.location.href.endsWith("#")) hash = "#";
    var route = parseRoute(hash);
    applyRoute(route || { type: "home" }, route ? hash || "#" : "#");
  }

  function appendMarkdown(container, markdown) {
    container.innerHTML = window.renderMd(markdown || "");
  }

  function appendLibraryWarning() {
    if (window.hasRendererLibraries()) return;
    var warning = document.createElement("p");
    warning.className = "render-warning";
    warning.textContent = "Không tải được thư viện hiển thị công thức";
    app.appendChild(warning);
  }

  function makeButton(className, label, action) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.addEventListener("click", action);
    return button;
  }

  function renderHome() {
    var title = document.createElement("h2");
    title.className = "book-title";
    title.textContent = book.title;
    app.appendChild(title);

    var intro = document.createElement("div");
    intro.className = "book-intro";
    appendMarkdown(intro, book.intro_md);
    app.appendChild(intro);

    var lessonList = document.createElement("div");
    lessonList.className = "lesson-list";
    lessonList.setAttribute("aria-label", "Danh sách bài học");
    book.lessons.forEach(function (lesson) {
      var link = makeButton("lesson-link", "", function () {
        goTo("#b" + lesson.id);
      });
      var name = document.createElement("span");
      name.textContent = "Bài " + lesson.id + " · " + lesson.title;
      var count = document.createElement("span");
      count.className = "lesson-count";
      count.textContent = lesson.questions.length + " câu";
      link.append(name, count);
      lessonList.appendChild(link);
    });
    app.appendChild(lessonList);
  }

  function makeLessonTabs(lesson) {
    var tabs = document.createElement("div");
    tabs.className = "tabs lesson-tabs";
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "Chọn bài");
    book.lessons.forEach(function (item) {
      var selected = item === lesson;
      var tab = makeButton("tab-btn" + (selected ? " active" : ""), "Bài " + item.id, function () {
        goTo("#b" + item.id);
      });
      tab.id = "lesson-tab-" + item.id;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(selected));
      tab.setAttribute("aria-controls", "lesson-panel");
      tab.tabIndex = selected ? 0 : -1;
      tabs.appendChild(tab);
    });
    return tabs;
  }

  function makeQuestionStrip(lesson) {
    var strip = document.createElement("nav");
    strip.className = "toc-strip";
    strip.setAttribute("aria-label", "Câu hỏi trong bài " + lesson.id);
    var isOverview = currentRoute.type === "overview";
    var overview = makeButton("toc-pip" + (isOverview ? " active" : ""), "Tổng quan", function () {
      goTo("#b" + lesson.id);
    });
    overview.setAttribute("aria-current", isOverview ? "page" : "false");
    strip.appendChild(overview);

    lesson.questions.forEach(function (question) {
      var selected = currentRoute.type === "question" && currentRoute.question === question;
      var hash = "#b" + lesson.id + "-c" + question.no;
      var pip = makeButton(
        "toc-pip" + (visited.has(hash) ? " done" : "") + (selected ? " active" : ""),
        String(question.no),
        function () { goTo(hash); }
      );
      pip.setAttribute("aria-label", "Câu " + question.no);
      if (selected) pip.setAttribute("aria-current", "page");
      strip.appendChild(pip);
    });
    return strip;
  }

  function renderLesson() {
    var lesson = currentRoute.lesson;
    var panel = document.createElement("section");
    panel.id = "lesson-panel";
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", "lesson-tab-" + lesson.id);
    panel.tabIndex = 0;

    app.appendChild(makeLessonTabs(lesson));

    var heading = document.createElement("h2");
    heading.className = "lesson-title";
    heading.textContent = "Bài " + lesson.id + " · " + lesson.title;
    panel.appendChild(heading);

    var bar = document.createElement("div");
    bar.className = "bar";
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-label", "Tiến độ bài " + lesson.id);
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", String(lesson.questions.length));
    var fill = document.createElement("span");
    var index = currentRoute.type === "question" ? questionIndex(lesson, currentRoute.question) : -1;
    var progress = index < 0 ? 0 : Math.round(((index + 1) / lesson.questions.length) * 100);
    fill.style.width = progress + "%";
    bar.setAttribute("aria-valuenow", String(index + 1));
    bar.appendChild(fill);
    panel.appendChild(bar);
    panel.appendChild(makeQuestionStrip(lesson));

    if (currentRoute.type === "overview") {
      var intro = document.createElement("div");
      intro.className = "lesson-intro sopstep";
      appendMarkdown(intro, lesson.intro_md);
      panel.appendChild(intro);
    } else {
      renderQuestion(panel, lesson, currentRoute.question);
    }
    app.appendChild(panel);
  }

  function renderQuestion(panel, lesson, question) {
    var article = document.createElement("article");
    article.className = "sopstep";
    var meta = document.createElement("div");
    var label = document.createElement("span");
    label.className = "step-label";
    label.textContent = "Câu " + question.no;
    meta.appendChild(label);
    if (question.tag) {
      var tag = document.createElement("span");
      tag.className = "step-role";
      tag.textContent = " · " + question.tag;
      meta.appendChild(tag);
    }
    article.appendChild(meta);

    var heading = document.createElement("h3");
    heading.className = "step-h";
    heading.innerHTML = window.renderInline(question.question || "");
    article.appendChild(heading);

    var tabs = document.createElement("div");
    tabs.className = "answer-tabs";
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "Chọn mức độ giải thích");
    var quickTab = makeButton("tab-btn", "Trả lời nhanh", function () {
      selectAnswerTab("quick", question);
    });
    var deepTab = makeButton("tab-btn", "Giải thích", function () {
      selectAnswerTab("deep", question);
    });
    quickTab.id = "answer-tab-quick";
    deepTab.id = "answer-tab-deep";
    quickTab.setAttribute("role", "tab");
    deepTab.setAttribute("role", "tab");
    quickTab.setAttribute("aria-controls", "answer-panel-quick");
    deepTab.setAttribute("aria-controls", "answer-panel-deep");
    tabs.append(quickTab, deepTab);
    article.appendChild(tabs);

    var quickPanel = document.createElement("div");
    quickPanel.id = "answer-panel-quick";
    quickPanel.className = "answer-panel";
    quickPanel.setAttribute("role", "tabpanel");
    quickPanel.setAttribute("aria-labelledby", quickTab.id);
    var deepPanel = document.createElement("div");
    deepPanel.id = "answer-panel-deep";
    deepPanel.className = "answer-panel deep";
    deepPanel.setAttribute("role", "tabpanel");
    deepPanel.setAttribute("aria-labelledby", deepTab.id);
    article.append(quickPanel, deepPanel);
    panel.appendChild(article);
    updateAnswerTab(question, quickTab, deepTab, quickPanel, deepPanel);
  }

  function selectAnswerTab(tab, question) {
    activeAnswerTab = tab;
    writeStorage(storageKeys.tab, tab);
    var quickTab = document.getElementById("answer-tab-quick");
    var deepTab = document.getElementById("answer-tab-deep");
    var quickPanel = document.getElementById("answer-panel-quick");
    var deepPanel = document.getElementById("answer-panel-deep");
    if (quickTab && deepTab && quickPanel && deepPanel) {
      updateAnswerTab(question, quickTab, deepTab, quickPanel, deepPanel);
    }
  }

  function updateAnswerTab(question, quickTab, deepTab, quickPanel, deepPanel) {
    var quickSelected = activeAnswerTab === "quick";
    quickTab.classList.toggle("active", quickSelected);
    deepTab.classList.toggle("active", !quickSelected);
    quickTab.setAttribute("aria-selected", String(quickSelected));
    deepTab.setAttribute("aria-selected", String(!quickSelected));
    quickTab.tabIndex = quickSelected ? 0 : -1;
    deepTab.tabIndex = quickSelected ? -1 : 0;
    quickPanel.hidden = !quickSelected;
    deepPanel.hidden = quickSelected;
    quickPanel.innerHTML = "";
    deepPanel.innerHTML = "";
    appendMarkdown(
      quickSelected ? quickPanel : deepPanel,
      quickSelected ? question.quick_md : question.deep_md
    );
  }

  function renderPage() {
    app.textContent = "";
    appendLibraryWarning();
    if (!book || !Array.isArray(book.lessons)) {
      var error = document.createElement("p");
      error.className = "library-warning";
      error.textContent = "Không tải được dữ liệu sách.";
      app.appendChild(error);
      positionLabel.textContent = "";
      document.title = "LABMANA";
      previousButton.disabled = true;
      nextButton.disabled = true;
      return;
    }

    if (currentRoute.type === "home") {
      positionLabel.textContent = "Giới thiệu";
      document.title = "LABMANA";
      renderHome();
    } else {
      var lesson = currentRoute.lesson;
      if (currentRoute.type === "question") {
        var index = questionIndex(lesson, currentRoute.question);
        positionLabel.textContent = "Bài " + lesson.id + " · Câu " +
          currentRoute.question.no + "/" + lesson.questions.length;
        document.title = "Bài " + lesson.id + " · Câu " +
          currentRoute.question.no + " – LABMANA";
        visited.add(currentHash);
      } else {
        positionLabel.textContent = "Bài " + lesson.id + " · Tổng quan";
        document.title = "Bài " + lesson.id + " · " + lesson.title + " – LABMANA";
      }
      renderLesson();
    }

    var neighbors = getNeighbors();
    previousButton.disabled = !neighbors.previous;
    nextButton.disabled = !neighbors.next;
  }

  function getNeighbors() {
    if (currentRoute.type === "home") return { previous: null, next: null };
    var lesson = currentRoute.lesson;
    var index = lessonIndex(lesson);

    if (currentRoute.type === "overview") {
      var firstQuestion = lesson.questions[0];
      var previousLesson = index > 0 ? book.lessons[index - 1] : null;
      return {
        previous: previousLesson && previousLesson.questions.length
          ? "#b" + previousLesson.id + "-c" +
            previousLesson.questions[previousLesson.questions.length - 1].no
          : null,
        next: firstQuestion ? "#b" + lesson.id + "-c" + firstQuestion.no : null
      };
    }

    var questionIndexInLesson = questionIndex(lesson, currentRoute.question);
    var previous = questionIndexInLesson > 0
      ? "#b" + lesson.id + "-c" + lesson.questions[questionIndexInLesson - 1].no
      : "#b" + lesson.id;
    var next;
    if (questionIndexInLesson < lesson.questions.length - 1) {
      next = "#b" + lesson.id + "-c" + lesson.questions[questionIndexInLesson + 1].no;
    } else {
      var nextLesson = book.lessons[index + 1];
      next = nextLesson ? "#b" + nextLesson.id : null;
    }
    return { previous: previous, next: next };
  }

  function normalizeSearch(value) {
    return String(value || "")
      .replace(/\\text\b/g, "")
      .replace(/[\\{}_^$]/g, "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase();
  }

  function renderMenuTitle(element) {
    if (element.dataset.rendered === "true") return;
    element.innerHTML = window.renderInline(element.dataset.title || "");
    element.dataset.rendered = "true";
  }

  function buildContents() {
    contentsList.textContent = "";
    aiContextStats = null;
    if (aiSelectionMode) {
      var bookLabel = document.createElement("label");
      bookLabel.className = "ai-context-select-all";
      var bookCheckbox = document.createElement("input");
      bookCheckbox.type = "checkbox";
      bookCheckbox.dataset.contextId = "book";
      bookCheckbox.checked = hasAiContext("book");
      bookCheckbox.addEventListener("change", function () {
        toggleAiContext("book", bookCheckbox.checked);
      });
      var bookText = document.createElement("span");
      bookText.textContent = "Cả cuốn sách";
      bookLabel.append(bookCheckbox, bookText);
      contentsList.appendChild(bookLabel);
    } else {
      var homeItem = makeButton("pm-step", "Giới thiệu", function () {
        goTo("#");
      });
      homeItem.dataset.route = "#";
      contentsList.appendChild(homeItem);
    }
    var summary = document.createElement("p");
    summary.className = "contents-summary";
    summary.textContent = book.lessons.length + " bài · " + totalQuestions + " câu";
    contentsList.appendChild(summary);

    book.lessons.forEach(function (lesson) {
      var section = document.createElement("section");
      section.className = "pm-section";
      section.dataset.lessonId = String(lesson.id);

      var title = document.createElement("button");
      title.type = "button";
      title.className = "pm-section-title";
      title.setAttribute("aria-expanded", "false");
      var lessonName = document.createElement("span");
      lessonName.textContent = "Bài " + lesson.id + " · " + lesson.title;
      var count = document.createElement("span");
      count.className = "lesson-count";
      count.textContent = lesson.questions.length + " câu";
      title.append(lessonName, count);
      if (aiSelectionMode) {
        var heading = document.createElement("div");
        heading.className = "ai-context-lesson-heading";
        var lessonLabel = document.createElement("label");
        lessonLabel.className = "ai-context-lesson-check";
        var lessonCheckbox = document.createElement("input");
        lessonCheckbox.type = "checkbox";
        lessonCheckbox.dataset.contextId = "lesson:" + lesson.id;
        lessonCheckbox.checked = hasAiContext(lessonCheckbox.dataset.contextId);
        lessonCheckbox.addEventListener("change", function () {
          toggleAiContext(lessonCheckbox.dataset.contextId, lessonCheckbox.checked);
        });
        lessonLabel.append(lessonCheckbox, document.createTextNode("Cả bài"));
        heading.append(lessonLabel, title);
        section.appendChild(heading);
      } else {
        section.appendChild(title);
      }

      var questionList = document.createElement("div");
      questionList.className = "pm-question-list";
      questionList.id = "lesson-questions-" + lesson.id;
      questionList.hidden = true;
      title.setAttribute("aria-controls", questionList.id);
      lesson.questions.forEach(function (question) {
        var route = "#b" + lesson.id + "-c" + question.no;
        var row;
        if (aiSelectionMode) {
          row = document.createElement("label");
          row.className = "pm-step ai-context-question";
          var questionCheckbox = document.createElement("input");
          questionCheckbox.type = "checkbox";
          questionCheckbox.dataset.contextId =
            "question:" + lesson.id + ":" + question.no;
          questionCheckbox.checked = hasAiContext(questionCheckbox.dataset.contextId);
          questionCheckbox.addEventListener("change", function () {
            toggleAiContext(questionCheckbox.dataset.contextId, questionCheckbox.checked);
          });
          row.appendChild(questionCheckbox);
        } else {
          row = makeButton("pm-step", "", function () {
            goTo(route);
          });
        }
        row.dataset.route = route;
        row.dataset.search = normalizeSearch(question.question);
        var label = document.createElement("span");
        label.className = "pm-step-label";
        label.textContent = lesson.id + "." + question.no;
        var questionTitle = document.createElement("span");
        questionTitle.className = "pm-step-title";
        questionTitle.dataset.title = question.question || "";
        row.append(label, questionTitle);
        questionList.appendChild(row);
        observeMenuTitle(questionTitle);
      });
      title.addEventListener("click", function () {
        questionList.hidden = !questionList.hidden;
        title.setAttribute("aria-expanded", String(!questionList.hidden));
      });
      section.appendChild(questionList);
      contentsList.appendChild(section);
    });
    if (aiSelectionMode) {
      var footer = document.createElement("div");
      footer.className = "ai-context-select-footer";
      aiContextStats = document.createElement("p");
      aiContextStats.className = "ai-context-select-stats";
      aiContextStats.textContent = "Đang tính ngữ cảnh…";
      var done = makeButton("ai-context-done", "Xong", closeAiSelection);
      footer.append(aiContextStats, done);
      contentsList.appendChild(footer);
      syncAiContextCheckboxes();
      window.dispatchEvent(new CustomEvent("labmana:ai-context-selection-request", {
        detail: { ids: window.LABMANA_AI_CONTEXT_IDS.slice() }
      }));
    }
    refreshContents();
  }

  function observeMenuTitle(element) {
    if (tocObserver) {
      tocObserver.observe(element);
    } else {
      renderMenuTitle(element);
    }
  }

  function refreshContents() {
    var query = normalizeSearch(contentsSearch.value.trim());
    Array.prototype.forEach.call(contentsList.querySelectorAll(".pm-section"), function (section) {
      var lesson = lessonById(section.dataset.lessonId);
      var lessonMatches = query && normalizeSearch(lesson.title).indexOf(query) !== -1;
      var rows = section.querySelectorAll(".pm-step");
      var matchingCount = 0;
      Array.prototype.forEach.call(rows, function (row) {
        var matches = !query || lessonMatches || row.dataset.search.indexOf(query) !== -1;
        row.hidden = !matches;
        if (matches) matchingCount += 1;
      });

      var matchesSection = !query || lessonMatches || matchingCount > 0;
      section.hidden = !matchesSection;
      var title = section.querySelector(".pm-section-title");
      var list = section.querySelector(".pm-question-list");
      var expanded = query ? matchesSection : currentRoute.lesson === lesson;
      title.setAttribute("aria-expanded", String(Boolean(expanded)));
      list.hidden = !expanded;
    });
    updateContentsState();
  }

  function updateContentsState() {
    Array.prototype.forEach.call(contentsList.querySelectorAll("[data-route]"), function (item) {
      var active = item.dataset.route === currentHash;
      item.classList.toggle("active", active);
      if (active) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
  }

  function openContents() {
    progressBackdrop.hidden = false;
    progressMenu.hidden = false;
    contentsToggle.setAttribute("aria-expanded", "true");
    window.requestAnimationFrame(function () {
      progressBackdrop.classList.add("open");
    });
    var active = contentsList.querySelector('[data-route="' + currentHash + '"]');
    if (active && typeof active.scrollIntoView === "function") {
      active.scrollIntoView({ block: "nearest" });
    }
  }

  function closeContents() {
    if (progressMenu.hidden && progressBackdrop.hidden) return;
    progressBackdrop.classList.remove("open");
    progressMenu.hidden = true;
    progressBackdrop.hidden = true;
    contentsToggle.setAttribute("aria-expanded", "false");
  }

  function closeAiSelection() {
    aiSelectionMode = false;
    closeContents();
    buildContents();
  }

  function toggleContents() {
    if (isAiView) {
      if (progressMenu.hidden) {
        aiSelectionMode = true;
        buildContents();
        openContents();
      }
      return;
    }
    if (progressMenu.hidden) openContents();
    else closeContents();
  }

  function onKeyDown(event) {
    var target = event.target;
    var typing = target && (
      target.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)
    );
    if (event.key === "Escape") {
      if (!progressMenu.hidden) {
        if (aiSelectionMode) closeAiSelection();
        else closeContents();
        contentsToggle.focus();
      } else if (isAiView &&
          !document.querySelector(".ai-popover:not([hidden])")) {
        returnFromAi();
      }
      return;
    }
    if (typing) return;
    if (event.key === "ArrowLeft" && !previousButton.disabled) {
      event.preventDefault();
      goTo(getNeighbors().previous);
    } else if (event.key === "ArrowRight" && !nextButton.disabled) {
      event.preventDefault();
      goTo(getNeighbors().next);
    } else if (event.key.toLowerCase() === "t" && currentRoute.type === "question") {
      event.preventDefault();
      selectAnswerTab(activeAnswerTab === "quick" ? "deep" : "quick", currentRoute.question);
    }
  }

  function onSelectionChange() {
    if (isAiView) {
      selectionAskButton.hidden = true;
      return;
    }
    var selection = window.getSelection();
    var text = selection ? selection.toString().trim() : "";
    if (!text || !selection.rangeCount ||
        !app.contains(selection.getRangeAt(0).commonAncestorContainer)) {
      selectionAskButton.hidden = true;
      return;
    }
    selectionAskButton.hidden = false;
  }

  function selectionPositionLabel() {
    if (currentRoute.type === "overview") {
      return "Bài " + currentRoute.lesson.id;
    }
    if (currentRoute.type === "question") {
      return "Bài " + currentRoute.lesson.id + " · Câu " +
        currentRoute.question.no;
    }
    return "Giới thiệu";
  }

  function initialize() {
    if (!book || !Array.isArray(book.lessons)) {
      renderPage();
      return;
    }
    totalQuestions = book.lessons.reduce(function (sum, lesson) {
      return sum + (Array.isArray(lesson.questions) ? lesson.questions.length : 0);
    }, 0);
    tocObserver = typeof window.IntersectionObserver === "function"
      ? new window.IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            renderMenuTitle(entry.target);
            tocObserver.unobserve(entry.target);
          }
        });
      }, { root: progressMenu, rootMargin: "100px 0px" })
      : null;

    buildContents();
    contentsToggle.addEventListener("click", toggleContents);
    progressBackdrop.addEventListener("click", function () {
      if (!isAiView) closeContents();
    });
    contentsSearch.addEventListener("input", refreshContents);
    window.addEventListener("labmana:ai-context-stats", onAiContextStats);
    window.addEventListener("labmana:ai-context-change", onAiContextIdsChange);
    window.addEventListener("labmana:ai-context-api-ready", syncAiContextCheckboxes);
    document.addEventListener("selectionchange", onSelectionChange);
    selectionAskButton.addEventListener("click", function () {
      var selection = window.getSelection();
      var text = selection ? selection.toString() : "";
      if (!text.trim()) return;
      var defaultContextId = contextIdForRoute(currentRoute);
      var ids = window.LABMANA_AI_CONTEXT_IDS.slice();
      if (defaultContextId && !ids.includes(defaultContextId)) ids.push(defaultContextId);
      if (!ids.includes("highlight:current")) ids.push("highlight:current");
      window.LABMANA_AI_PENDING_HIGHLIGHT = {
        text: text,
        label: "Đoạn bôi đen · " + selectionPositionLabel()
      };
      setAiContextIds(ids);
      selectionAskButton.hidden = true;
      window.location.hash = "#ai";
    });
    previousButton.addEventListener("click", function () {
      var previous = getNeighbors().previous;
      if (previous) goTo(previous);
    });
    nextButton.addEventListener("click", function () {
      var next = getNeighbors().next;
      if (next) goTo(next);
    });
    aiToggle.addEventListener("click", function () {
      if (isAiView) {
        returnFromAi();
        return;
      }
      aiReturnHash = currentHash;
      writeSessionStorage("labmana-ai-return-route", aiReturnHash);
      window.LABMANA_AI_PENDING_HIGHLIGHT = null;
      var defaultContextId = contextIdForRoute(currentRoute);
      setAiContextIds(defaultContextId ? [defaultContextId] : []);
      window.location.hash = "#ai";
    });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("hashchange", onHashChange);

    var hasExplicitEmptyHash = window.location.href.endsWith("#");
    if (window.location.hash) {
      onHashChange();
    } else if (hasExplicitEmptyHash) {
      applyRoute({ type: "home" }, "#");
    } else {
      var savedHash = readStorage(storageKeys.route);
      var savedRoute = savedHash && parseRoute(savedHash);
      if (savedRoute && savedHash !== "#") {
        window.location.hash = savedHash;
      } else {
        applyRoute({ type: "home" }, "#");
      }
    }
  }

  initialize();
}());
