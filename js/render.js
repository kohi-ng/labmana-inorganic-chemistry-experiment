(function () {
  "use strict";

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (char) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[char];
    });
  }

  function renderMd(md, safeHtml) {
    // Tách công thức trước khi đưa văn bản qua Markdown.
    if (!window.marked || !window.katex) return escapeHtml(md);

    var formulas = [];
    var source = String(md == null ? "" : md)
      .replace(/\$\$([\s\S]+?)\$\$/g, function (_, tex) {
        formulas.push({ tex: tex, display: true });
        return "MATHPH" + (formulas.length - 1) + "TOKEN";
      })
      .replace(/\$([^$\n]+?)\$/g, function (_, tex) {
        formulas.push({ tex: tex, display: false });
        return "MATHPH" + (formulas.length - 1) + "TOKEN";
      });

    if (safeHtml) {
      source = source.replace(/<!--[\s\S]*?-->|<\/?[a-z][^>]*>/gi, escapeHtml);
    }

    var html = window.marked.parse(source, { gfm: true, breaks: false });
    html = html.replace(/MATHPH(\d+)TOKEN/g, function (_, index) {
      var formula = formulas[Number(index)];
      if (!formula) return _;
      return window.katex.renderToString(formula.tex.trim(), {
        displayMode: formula.display,
        throwOnError: false,
        strict: "ignore"
      });
    });
    return safeHtml ? sanitizeAiHtml(html) : html;
  }

  function sanitizeAiHtml(html) {
    var template = document.createElement("template");
    template.innerHTML = html;
    var elements = template.content.querySelectorAll("*");
    Array.prototype.forEach.call(elements, function (element) {
      Array.prototype.slice.call(element.attributes).forEach(function (attribute) {
        var name = attribute.name.toLowerCase();
        if (name.slice(0, 2) === "on" || name === "srcdoc") {
          element.removeAttribute(attribute.name);
          return;
        }
        if (name === "href" || name === "src") {
          try {
            var url = new URL(attribute.value, window.location.href);
            var allowed = name === "href"
              ? ["http:", "https:", "mailto:"].includes(url.protocol)
              : url.protocol === "https:";
            if (!allowed) element.removeAttribute(attribute.name);
          } catch (_) {
            element.removeAttribute(attribute.name);
          }
        }
      });
      if (element.tagName.toLowerCase() === "a" &&
          element.getAttribute("href") &&
          new URL(element.getAttribute("href"), window.location.href).origin !== window.location.origin) {
        element.setAttribute("target", "_blank");
        element.setAttribute("rel", "noopener noreferrer");
      }
    });
    return template.innerHTML;
  }

  function renderInline(text) {
    return renderMd(text).replace(/^<p>|<\/p>\s*$/g, "");
  }

  window.renderMd = renderMd;
  window.renderAiMd = function (md) {
    return renderMd(md, true);
  };
  window.renderInline = renderInline;
  window.hasRendererLibraries = function () {
    return Boolean(window.marked && window.katex);
  };
}());
