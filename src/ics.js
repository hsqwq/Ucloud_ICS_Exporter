(function attachTeachingTaskIcs(global) {
  function generateIcs(tasks, settings = {}) {
    const normalizedTasks = (tasks || []).filter((task) => task?.title && task?.dueAt);
    const now = new Date();
    const calendarName = settings.calendarName || "教学平台待办";

    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "PRODID:-//Teaching Task ICS Exporter//Auto Sync Cal//CN",
      `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
      "X-WR-TIMEZONE:Asia/Shanghai"
    ];

    for (const task of normalizedTasks) {
      lines.push(...buildEvent(task, settings, now));
    }

    lines.push("END:VCALENDAR");
    return lines.map(foldIcsLine).join("\r\n") + "\r\n";
  }

  function buildEvent(task, settings, now) {
    const due = new Date(task.dueAt);
    const prefix = settings.eventSubjectPrefix ? `${settings.eventSubjectPrefix}: ` : "";
    const descriptionParts = [task.course, task.description].filter(Boolean);
    const isAllDay = settings.allDayEvent !== false;

    if (settings.includeSourceUrl && task.url) {
      descriptionParts.push(`来源: ${task.url}`);
    }

    const lines = [
      "BEGIN:VEVENT",
      `UID:${escapeIcsText(task.id || stableTaskId(task))}@auto-sync-cal.local`,
      `DTSTAMP:${formatUtc(now)}`
    ];

    if (isAllDay) {
      lines.push(
        `DTSTART;VALUE=DATE:${formatDateValue(due)}`,
        `DTEND;VALUE=DATE:${formatDateValue(addDays(due, 1))}`
      );
    } else {
      const duration = Number(settings.eventDurationMinutes) || 30;
      const start = new Date(due.getTime() - duration * 60_000);
      lines.push(
        `DTSTART:${formatUtc(start)}`,
        `DTEND:${formatUtc(due)}`
      );
    }

    lines.push(
      `SUMMARY:${escapeIcsText(`${prefix}${task.title}`)}`,
      `DESCRIPTION:${escapeIcsText(descriptionParts.join("\n") || "由教学平台导出生成。")}`
    );

    const reminderMinutes = Number(settings.reminderMinutesBeforeStart);
    if (Number.isFinite(reminderMinutes) && reminderMinutes > 0) {
      lines.push(
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${escapeIcsText(task.title)}`,
        `TRIGGER:-PT${Math.round(reminderMinutes)}M`,
        "END:VALARM"
      );
    }

    lines.push("END:VEVENT");
    return lines;
  }

  function formatUtc(date) {
    const pad = (value) => String(value).padStart(2, "0");
    return [
      date.getUTCFullYear(),
      pad(date.getUTCMonth() + 1),
      pad(date.getUTCDate())
    ].join("") + `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
  }

  function formatDateValue(date) {
    const pad = (value) => String(value).padStart(2, "0");
    return [
      date.getFullYear(),
      pad(date.getMonth() + 1),
      pad(date.getDate())
    ].join("");
  }

  function addDays(date, days) {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    return next;
  }

  function escapeIcsText(value) {
    return String(value || "")
      .replace(/\\/g, "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,");
  }

  function foldIcsLine(line) {
    const chunks = [];
    let rest = String(line);
    while (rest.length > 75) {
      chunks.push(rest.slice(0, 75));
      rest = rest.slice(75);
    }
    chunks.push(rest);
    return chunks.join("\r\n ");
  }

  function stableTaskId(task) {
    const source = [task.title, task.dueAt, task.url].filter(Boolean).join("|");
    let hash = 0;
    for (let index = 0; index < source.length; index += 1) {
      hash = Math.imul(31, hash) + source.charCodeAt(index) | 0;
    }
    return `teaching-task-${Math.abs(hash)}`;
  }

  global.TeachingTaskIcs = {
    generateIcs,
    escapeIcsText,
    formatDateValue,
    formatUtc
  };
})(globalThis);
