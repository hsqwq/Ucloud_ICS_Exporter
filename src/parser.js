(function attachTeachingTaskParser(global) {
  const UCLOUD_SELECTORS = {
    todoSection: "div.in-progress-section.home-card",
    todoBody: "div.in-progress-body",
    todoItem: "div.in-progress-body > div.in-progress-item.home-inline-block",
    headerControl: "div.in-progress-header .header-control"
  };

  const DATE_PATTERNS = [
    /(?:截止|截止时间|到期|截至|duedate|due|deadline)[:：\s]*(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?:\s+|[ T])?(\d{1,2})?(?::|：)?(\d{1,2})?/i,
    /(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?:\s+|[ T])?(\d{1,2})?(?::|：)?(\d{1,2})?/,
    /(\d{1,2})[月/-](\d{1,2})(?:日)?(?:\s+)?(\d{1,2})?(?::|：)?(\d{1,2})?/,
    /(今天|明天|后天)(?:\s*)?(\d{1,2})?(?::|：)?(\d{1,2})?/
  ];

  async function collectTasksFromDocument(documentRef, settings) {
    const document = documentRef || global.document;
    if (!document) return [];

    if (settings?.selectorMode === "custom" && settings.itemSelector) {
      const selected = collectBySelectors(document, settings);
      if (selected.length) return selected;
    }

    if (isUcloudHomePage(document)) {
      const selected = await collectUcloudTodos(document);
      if (selected.length) return selected;
    }

    return collectAutomatically(document);
  }

  async function collectUcloudTodos(document) {
    const section = findUcloudTodoSection(document);
    if (!section) return [];

    const pageInfo = getUcloudPageInfo(section);
    const totalPages = pageInfo?.total || 1;
    const collected = [];

    for (let page = 0; page < totalPages; page += 1) {
      collected.push(...collectUcloudVisibleTodos(section, document.location?.href));

      if (page >= totalPages - 1) break;
      const moved = await clickUcloudNextPage(section);
      if (!moved) break;
      await waitForUcloudPageChange(section, pageInfo?.current + page);
    }

    return normalizeTasks(collected);
  }

  function findUcloudTodoSection(document) {
    const sections = Array.from(document.querySelectorAll(UCLOUD_SELECTORS.todoSection));
    return sections.find((section) => {
      const text = compactText(section.innerText || section.textContent || "");
      return text.includes("待办") && section.querySelector(UCLOUD_SELECTORS.todoBody);
    }) || sections.find((section) => section.querySelector(UCLOUD_SELECTORS.todoItem));
  }

  function collectUcloudVisibleTodos(section, url) {
    const items = Array.from(section.querySelectorAll(UCLOUD_SELECTORS.todoItem));
    return items.map((item) => {
      const text = compactText(item.innerText || item.textContent || "");
      return buildTaskFromText(inferTitle(text), text, url);
    });
  }

  async function clickUcloudNextPage(section) {
    const control = section.querySelector(UCLOUD_SELECTORS.headerControl);
    if (!control) return false;

    const next = findUcloudNextControl(control);
    if (!next) return false;

    next.click();
    return true;
  }

  function findUcloudNextControl(control) {
    const candidates = Array.from(control.querySelectorAll("button, [role='button'], i, svg, span, div"))
      .filter(isVisibleElement)
      .filter((element) => {
        const label = [
          element.getAttribute("aria-label"),
          element.getAttribute("title"),
          element.className,
          element.textContent
        ].join(" ");
        return /right|next|arrow-right|下一页|后页|向右/i.test(label);
      })
      .filter((element) => !isDisabledElement(element));

    if (candidates.length) return candidates[candidates.length - 1];

    const clickable = Array.from(control.querySelectorAll("button, [role='button'], i, svg, span, div"))
      .filter(isVisibleElement)
      .filter((element) => !isDisabledElement(element));
    return clickable[clickable.length - 1] || null;
  }

  async function waitForUcloudPageChange(section, previousPage) {
    const start = Date.now();
    while (Date.now() - start < 1200) {
      await new Promise((resolve) => global.setTimeout(resolve, 80));
      const pageInfo = getUcloudPageInfo(section);
      if (!pageInfo || pageInfo.current !== previousPage) return;
    }
  }

  function getUcloudPageInfo(section) {
    const control = section.querySelector(UCLOUD_SELECTORS.headerControl);
    const text = compactText(control?.innerText || control?.textContent || "");
    const match = text.match(/(\d+)\s*\/\s*(\d+)/);
    if (!match) return null;
    return {
      current: Number(match[1]),
      total: Number(match[2])
    };
  }

  function isUcloudHomePage(document) {
    const location = document.location;
    return location?.hostname === "ucloud.bupt.edu.cn" && location.href.includes("/uclass/");
  }

  function isVisibleElement(element) {
    const rect = element.getBoundingClientRect?.();
    return !rect || (rect.width > 0 && rect.height > 0);
  }

  function isDisabledElement(element) {
    return Boolean(
      element.disabled ||
      element.getAttribute("aria-disabled") === "true" ||
      /\bis-disabled\b|\bdisabled\b/.test(String(element.className || ""))
    );
  }

  function collectBySelectors(document, settings) {
    const nodes = Array.from(document.querySelectorAll(settings.itemSelector));
    return normalizeTasks(nodes.map((node) => {
      const title = getScopedText(node, settings.titleSelector) || getBestTitle(node);
      const dueText = getScopedText(node, settings.dueSelector) || node.innerText || node.textContent || "";
      return buildTaskFromText(title, dueText, document.location?.href);
    }));
  }

  function collectAutomatically(document) {
    const candidates = Array.from(document.querySelectorAll("li, tr, article, section, .task, .todo, .assignment, .homework, [class*='task'], [class*='todo'], [class*='assign'], [class*='homework'], [class*='work']"));
    const textCandidates = candidates
      .map((node) => compactText(node.innerText || node.textContent || ""))
      .filter((text) => looksTaskLike(text));

    if (textCandidates.length < 2) {
      textCandidates.push(...collectFallbackLines(document));
    }

    return parseTaskCandidatesFromTexts(textCandidates, document.location?.href);
  }

  function collectFallbackLines(document) {
    const bodyText = compactText(document.body?.innerText || "");
    return bodyText
      .split(/\n+/)
      .map((line) => line.trim())
      .filter((line) => looksTaskLike(line));
  }

  function parseTaskCandidatesFromTexts(texts, url, now = new Date()) {
    return normalizeTasks(texts.map((text) => buildTaskFromText(inferTitle(text), text, url, now)));
  }

  function buildTaskFromText(title, text, url, now = new Date()) {
    const due = parseDueDate(text, now);
    if (!due) return null;
    return {
      id: makeId(`${title}|${due.toISOString()}|${url || ""}`),
      title: cleanupTitle(title || inferTitle(text)),
      dueAt: due.toISOString(),
      description: compactText(text),
      course: inferCourse(text),
      url: url || ""
    };
  }

  function parseDueDate(text, now = new Date()) {
    const value = String(text || "");

    for (const pattern of DATE_PATTERNS) {
      const match = value.match(pattern);
      if (!match) continue;

      if (match[1] === "今天" || match[1] === "明天" || match[1] === "后天") {
        const offset = match[1] === "今天" ? 0 : match[1] === "明天" ? 1 : 2;
        const date = new Date(now);
        date.setDate(date.getDate() + offset);
        date.setHours(Number(match[2] || 23), Number(match[3] || 59), 0, 0);
        return date;
      }

      if (match[1]?.length === 4) {
        return makeDate(Number(match[1]), Number(match[2]), Number(match[3]), match[4], match[5]);
      }

      const year = now.getFullYear();
      return makeDate(year, Number(match[1]), Number(match[2]), match[3], match[4]);
    }

    return null;
  }

  function makeDate(year, month, day, hour, minute) {
    if (!year || !month || !day) return null;
    const date = new Date(year, month - 1, day, Number(hour || 23), Number(minute || 59), 0, 0);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function normalizeTasks(tasks) {
    const seen = new Set();
    return tasks
      .filter(Boolean)
      .filter((task) => {
        const key = `${task.title}|${task.dueAt}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));
  }

  function getScopedText(node, selector) {
    if (!selector) return "";
    const target = node.querySelector(selector);
    return compactText(target?.innerText || target?.textContent || "");
  }

  function getBestTitle(node) {
    const heading = node.querySelector("h1, h2, h3, h4, [class*='title'], [class*='name']");
    return compactText(heading?.innerText || heading?.textContent || node.innerText || node.textContent || "");
  }

  function inferTitle(text) {
    const compact = compactText(text);
    const withoutDeadline = compact
      .replace(/(?:截止|截止时间|到期|截至|duedate|due|deadline)[:：\s]*/ig, "")
      .replace(/\d{4}[./-]\d{1,2}[./-]\d{1,2}(?:\s+\d{1,2}[:：]\d{1,2})?/g, "")
      .replace(/\d{1,2}[月/-]\d{1,2}(?:日)?(?:\s+\d{1,2}[:：]\d{1,2})?/g, "");
    return cleanupTitle(withoutDeadline.split(/\n| {2,}/)[0] || compact);
  }

  function cleanupTitle(title) {
    return compactText(title)
      .replace(/^(作业|任务|待办|homework|assignment|task)[:：\s-]*/i, "")
      .replace(/(?:截止|截至|到期|due|deadline)[:：\s-]*$/i, "")
      .slice(0, 120)
      .trim();
  }

  function inferCourse(text) {
    const match = String(text || "").match(/(?:课程|科目|course)[:：\s]*([^\n，,;；]+)/i);
    return match ? compactText(match[1]).slice(0, 80) : "";
  }

  function looksTaskLike(text) {
    return text.length >= 6 && text.length <= 1000 && DATE_PATTERNS.some((pattern) => pattern.test(text));
  }

  function compactText(text) {
    return String(text || "").replace(/\r/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  }

  function makeId(value) {
    let hash = 0;
    for (let index = 0; index < value.length; index += 1) {
      hash = Math.imul(31, hash) + value.charCodeAt(index) | 0;
    }
    return `task-${Math.abs(hash)}`;
  }

  global.TeachingTaskParser = {
    collectTasksFromDocument,
    collectUcloudTodos,
    parseTaskCandidatesFromTexts,
    parseDueDate
  };
})(globalThis);
