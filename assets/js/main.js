(function (root, factory) {
  var api = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.AcademicSite = api;

    if (root.document) {
      if (root.document.readyState === "loading") {
        root.document.addEventListener("DOMContentLoaded", function () {
          api.init(root.document, root);
        });
      } else {
        api.init(root.document, root);
      }
    }
  }
}(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  var LANGUAGE_KEY = "academicSiteLanguage";
  var LANGUAGES = {
    en: "en",
    zh: "zh"
  };

  function isValidLanguage(language) {
    return language === LANGUAGES.en || language === LANGUAGES.zh;
  }

  function readStoredLanguage(win) {
    try {
      return win && win.localStorage ? win.localStorage.getItem(LANGUAGE_KEY) : null;
    } catch (error) {
      return null;
    }
  }

  function writeStoredLanguage(win, language) {
    try {
      if (win && win.localStorage) {
        win.localStorage.setItem(LANGUAGE_KEY, language);
      }
    } catch (error) {
      // Private browsing and strict storage settings can reject writes.
    }
  }

  function getInitialLanguage(win) {
    var stored = readStoredLanguage(win);
    var browserLanguage = win && win.navigator ? win.navigator.language || "" : "";

    if (isValidLanguage(stored)) {
      return stored;
    }

    return browserLanguage.toLowerCase().indexOf("zh") === 0 ? LANGUAGES.zh : LANGUAGES.en;
  }

  function normalizeText(value) {
    return String(value || "").replace(/\s+/g, " ").trim().toLocaleLowerCase();
  }

  function matchesQuery(text, query) {
    var normalizedQuery = normalizeText(query);

    if (!normalizedQuery) {
      return true;
    }

    return normalizeText(text).indexOf(normalizedQuery) !== -1;
  }

  function formatCount(language, visible, total) {
    if (language === LANGUAGES.zh) {
      return "显示 " + total + " 项中的 " + visible + " 项";
    }

    return "Showing " + visible + " of " + total + " entries";
  }

  function splitBilingualText(text) {
    var value = String(text || "");
    var slashIndex = value.indexOf(" / ");
    var bracketIndex = value.indexOf("] [");

    if (slashIndex !== -1 && /[\u3400-\u9fff]/.test(value.slice(slashIndex + 3))) {
      return {
        en: value.slice(0, slashIndex),
        zh: value.slice(slashIndex + 3)
      };
    }

    if (bracketIndex !== -1 && /[\u3400-\u9fff]/.test(value.slice(bracketIndex + 2))) {
      return {
        en: value.slice(0, bracketIndex + 1),
        zh: value.slice(bracketIndex + 2)
      };
    }

    return null;
  }

  function hasAncestor(element, selector) {
    var current = element;

    while (current && current.nodeType === 1) {
      if (current.matches(selector)) {
        return true;
      }
      current = current.parentElement;
    }

    return false;
  }

  function createFragmentSpan(doc, language, text) {
    var span = doc.createElement("span");
    span.className = "i18n-fragment";
    span.setAttribute("data-lang", language);
    span.textContent = text;
    return span;
  }

  function prepareBilingualText(doc) {
    var walker = doc.createTreeWalker(
      doc.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: function (node) {
          var parent = node.parentElement;

          if (!parent || !node.nodeValue || node.nodeValue.indexOf("/") === -1 && node.nodeValue.indexOf("] [") === -1) {
            return NodeFilter.FILTER_REJECT;
          }

          if (hasAncestor(parent, "script, style, noscript, [data-i18n-en], .i18n-fragment")) {
            return NodeFilter.FILTER_REJECT;
          }

          return splitBilingualText(node.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        }
      }
    );
    var nodes = [];
    var node;

    while ((node = walker.nextNode())) {
      nodes.push(node);
    }

    nodes.forEach(function (textNode) {
      var parts = splitBilingualText(textNode.nodeValue);
      var parent = textNode.parentNode;

      if (!parts || !parent) {
        return;
      }

      parent.insertBefore(createFragmentSpan(doc, LANGUAGES.en, parts.en), textNode);
      parent.insertBefore(createFragmentSpan(doc, LANGUAGES.zh, parts.zh), textNode);
      parent.removeChild(textNode);
    });
  }

  function prepareStandaloneLanguageBlocks(doc) {
    var candidates = doc.querySelectorAll(".content-section p, .content-section li");

    Array.prototype.forEach.call(candidates, function (element) {
      var text = element.textContent.trim();

      if (!text || element.querySelector(".i18n-fragment") || element.hasAttribute("data-i18n-en")) {
        return;
      }

      if (/[\u3400-\u9fff]/.test(text)) {
        element.classList.add("i18n-standalone");
        element.setAttribute("data-lang", LANGUAGES.zh);
      } else if (/\[Replace|\[Editing note/i.test(text)) {
        element.classList.add("i18n-standalone");
        element.setAttribute("data-lang", LANGUAGES.en);
      }
    });
  }

  function applyLanguage(doc, language) {
    var html = doc.documentElement;
    var currentLanguage = isValidLanguage(language) ? language : LANGUAGES.en;
    var alternateLanguage = currentLanguage === LANGUAGES.en ? LANGUAGES.zh : LANGUAGES.en;
    var manualElements = doc.querySelectorAll("[data-i18n-en][data-i18n-zh]");
    var fragments = doc.querySelectorAll(".i18n-fragment, .i18n-standalone");
    var languageToggle = doc.querySelector(".language-toggle");
    var searchInput = doc.getElementById("site-search");

    html.lang = currentLanguage === LANGUAGES.zh ? "zh-CN" : "en";
    doc.body.setAttribute("data-language", currentLanguage);

    Array.prototype.forEach.call(manualElements, function (element) {
      element.textContent = element.getAttribute("data-i18n-" + currentLanguage);
    });

    Array.prototype.forEach.call(fragments, function (element) {
      element.hidden = element.getAttribute("data-lang") !== currentLanguage;
    });

    if (languageToggle) {
      languageToggle.textContent = currentLanguage === LANGUAGES.en ? "中文" : "English";
      languageToggle.setAttribute("aria-label", languageToggle.getAttribute("data-i18n-label-" + currentLanguage));
      languageToggle.setAttribute("lang", alternateLanguage === LANGUAGES.zh ? "zh-CN" : "en");
    }

    if (searchInput) {
      searchInput.placeholder = searchInput.getAttribute("data-placeholder-" + currentLanguage) || "";
    }
  }

  function collectLanguageText(rootElement, language) {
    var pieces = [];

    function walk(node) {
      var children;

      if (node.nodeType === 3) {
        pieces.push(node.nodeValue);
        return;
      }

      if (node.nodeType !== 1) {
        return;
      }

      if (node.matches("script, style, noscript")) {
        return;
      }

      if (node.hasAttribute("data-i18n-en") && node.hasAttribute("data-i18n-zh")) {
        pieces.push(node.getAttribute("data-i18n-" + language) || "");
        return;
      }

      if (node.classList.contains("i18n-fragment") || node.classList.contains("i18n-standalone")) {
        if (node.getAttribute("data-lang") === language) {
          pieces.push(node.textContent);
        }
        return;
      }

      children = node.childNodes;
      Array.prototype.forEach.call(children, walk);
    }

    walk(rootElement);
    return pieces.join(" ");
  }

  function initSearch(doc, getLanguage) {
    var input = doc.getElementById("site-search");
    var clearButton = doc.querySelector(".search-clear");
    var count = doc.querySelector(".search-count");
    var noResults = doc.querySelector(".no-results");
    var items = Array.prototype.slice.call(doc.querySelectorAll("[data-search-item]"));

    function updateSearch() {
      var language = getLanguage();
      var query = input ? input.value : "";
      var visible = 0;

      items.forEach(function (item) {
        var itemVisible = matchesQuery(collectLanguageText(item, language), query);
        item.hidden = !itemVisible;

        if (itemVisible) {
          visible += 1;
        }
      });

      if (count) {
        count.textContent = formatCount(language, visible, items.length);
      }

      if (noResults) {
        noResults.hidden = visible !== 0 || !query.trim();
      }

      if (clearButton) {
        clearButton.disabled = !query.trim();
      }
    }

    if (input) {
      input.addEventListener("input", updateSearch);
    }

    if (clearButton) {
      clearButton.addEventListener("click", function () {
        if (input) {
          input.value = "";
          input.focus();
        }
        updateSearch();
      });
    }

    updateSearch();
    return updateSearch;
  }

  function initMenu(doc) {
    var toggle = doc.querySelector(".menu-toggle");
    var menu = doc.getElementById("site-menu");
    var languageToggle = doc.querySelector(".language-toggle");

    if (!toggle || !menu) {
      return;
    }

    function focusableItems() {
      return [toggle]
        .concat(Array.prototype.slice.call(menu.querySelectorAll("a")))
        .concat(languageToggle ? [languageToggle] : []);
    }

    function isOpen() {
      return toggle.getAttribute("aria-expanded") === "true";
    }

    function setMenu(open, options) {
      var firstLink = menu.querySelector("a");

      toggle.setAttribute("aria-expanded", String(open));
      menu.classList.toggle("is-open", open);

      if (open && options && options.focusFirst && firstLink) {
        firstLink.focus();
      }
    }

    toggle.addEventListener("click", function () {
      setMenu(!isOpen(), { focusFirst: !isOpen() });
    });

    menu.addEventListener("click", function (event) {
      if (event.target && event.target.matches("a")) {
        setMenu(false);
      }
    });

    doc.addEventListener("click", function (event) {
      if (isOpen() && !menu.contains(event.target) && event.target !== toggle) {
        setMenu(false);
      }
    });

    doc.addEventListener("keydown", function (event) {
      var items;
      var currentIndex;

      if (!isOpen()) {
        return;
      }

      if (event.key === "Escape") {
        setMenu(false);
        toggle.focus();
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      items = focusableItems();
      currentIndex = items.indexOf(doc.activeElement);

      if (event.shiftKey && currentIndex === 0) {
        event.preventDefault();
        items[items.length - 1].focus();
      } else if (!event.shiftKey && currentIndex === items.length - 1) {
        event.preventDefault();
        items[0].focus();
      }
    });
  }

  function initActiveSections(doc, win) {
    var links = Array.prototype.slice.call(doc.querySelectorAll(".nav-links a[href^='#']"));
    var sections = links.map(function (link) {
      return doc.querySelector(link.getAttribute("href"));
    }).filter(Boolean);
    var observer;

    function setActive(id) {
      links.forEach(function (link) {
        var active = link.getAttribute("href") === "#" + id;
        link.classList.toggle("is-active", active);

        if (active) {
          link.setAttribute("aria-current", "true");
        } else {
          link.removeAttribute("aria-current");
        }
      });
    }

    links.forEach(function (link) {
      link.addEventListener("click", function () {
        setActive(link.getAttribute("href").slice(1));
      });
    });

    if (!sections.length || !win || !("IntersectionObserver" in win)) {
      return;
    }

    observer = new win.IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          setActive(entry.target.id);
        }
      });
    }, {
      rootMargin: "-20% 0px -65% 0px",
      threshold: 0.01
    });

    sections.forEach(function (section) {
      observer.observe(section);
    });
  }

  function init(doc, win) {
    var currentLanguage = getInitialLanguage(win);
    var languageToggle = doc.querySelector(".language-toggle");
    var updateSearch;

    prepareBilingualText(doc);
    prepareStandaloneLanguageBlocks(doc);
    applyLanguage(doc, currentLanguage);

    updateSearch = initSearch(doc, function () {
      return currentLanguage;
    });

    if (languageToggle) {
      languageToggle.addEventListener("click", function () {
        currentLanguage = currentLanguage === LANGUAGES.en ? LANGUAGES.zh : LANGUAGES.en;
        applyLanguage(doc, currentLanguage);
        writeStoredLanguage(win, currentLanguage);
        updateSearch();
      });
    }

    initMenu(doc);
    initActiveSections(doc, win);
  }

  return {
    LANGUAGE_KEY: LANGUAGE_KEY,
    collectLanguageText: collectLanguageText,
    formatCount: formatCount,
    getInitialLanguage: getInitialLanguage,
    init: init,
    matchesQuery: matchesQuery,
    normalizeText: normalizeText,
    splitBilingualText: splitBilingualText
  };
}));
