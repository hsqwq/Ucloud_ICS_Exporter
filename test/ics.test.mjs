import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const icsSource = readFileSync(new URL("../src/ics.js", import.meta.url), "utf8");
const sandbox = { globalThis: {} };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(icsSource, sandbox);

const ics = sandbox.TeachingTaskIcs;

test("generates a valid calendar with one event", () => {
  const content = ics.generateIcs([
    {
      id: "task-1",
      title: "《大学生心理健康2》期末作业",
      dueAt: "2026-06-14T15:59:00.000Z",
      description: "2026-06-14 23:59截止",
      url: "https://ucloud.bupt.edu.cn/uclass/#/student/homePage"
    }
  ], {
    calendarName: "教学平台待办",
    eventSubjectPrefix: "作业",
    reminderMinutesBeforeStart: 60,
    includeSourceUrl: true
  });

  assert.match(content, /BEGIN:VCALENDAR/);
  assert.match(content, /BEGIN:VEVENT/);
  assert.match(content, /SUMMARY:作业: 《大学生心理健康2》期末作业/);
  assert.match(content, /DTSTART;VALUE=DATE:20260614/);
  assert.match(content, /DTEND;VALUE=DATE:20260615/);
  assert.doesNotMatch(content, /DTSTART:\d{8}T/);
  assert.doesNotMatch(content, /DTEND:\d{8}T/);
  assert.match(content, /BEGIN:VALARM/);
  assert.match(content, /TRIGGER:-PT60M/);
  assert.match(content, /来源: https:\/\/ucloud\.bupt\.edu\.cn/);
});

test("generates timed events when all-day mode is off", () => {
  const content = ics.generateIcs([
    {
      id: "task-2",
      title: "OS8-Virtual Memory",
      dueAt: "2026-06-07T15:59:00.000Z",
      description: "2026-06-07 23:59截止"
    }
  ], {
    allDayEvent: false,
    eventDurationMinutes: 45,
    reminderMinutesBeforeStart: 15
  });

  assert.match(content, /DTSTART:20260607T151400Z/);
  assert.match(content, /DTEND:20260607T155900Z/);
  assert.doesNotMatch(content, /DTSTART;VALUE=DATE/);
  assert.doesNotMatch(content, /DTEND;VALUE=DATE/);
  assert.match(content, /TRIGGER:-PT15M/);
});

test("escapes reserved ICS text characters", () => {
  assert.equal(ics.escapeIcsText("a,b;c\\d\nx"), "a\\,b\\;c\\\\d\\nx");
});
