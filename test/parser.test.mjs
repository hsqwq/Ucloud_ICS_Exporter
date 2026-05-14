import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const parserSource = readFileSync(new URL("../src/parser.js", import.meta.url), "utf8");
const sandbox = { globalThis: {} };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(parserSource, sandbox);

const parser = sandbox.TeachingTaskParser;

test("parses ISO-like Chinese deadline", () => {
  const tasks = parser.parseTaskCandidatesFromTexts([
    "课程：高等数学 作业：习题册第 3 章 截止时间：2026-05-20 23:59"
  ], "https://example.edu", new Date("2026-05-14T09:00:00+08:00"));

  assert.equal(tasks.length, 1);
  assert.match(tasks[0].title, /高等数学|习题册/);
  assert.equal(new Date(tasks[0].dueAt).getFullYear(), 2026);
});

test("parses month-day deadline with current year", () => {
  const tasks = parser.parseTaskCandidatesFromTexts([
    "英语平台阅读任务 截止 5月21日 22:00"
  ], "", new Date("2026-05-14T09:00:00+08:00"));

  assert.equal(tasks.length, 1);
  const due = new Date(tasks[0].dueAt);
  assert.equal(due.getFullYear(), 2026);
  assert.equal(due.getMonth(), 4);
  assert.equal(due.getDate(), 21);
});

test("deduplicates same task and deadline", () => {
  const tasks = parser.parseTaskCandidatesFromTexts([
    "作业 A 截止 2026-05-20 12:00",
    "作业 A 截止 2026-05-20 12:00"
  ]);

  assert.equal(tasks.length, 1);
});

test("parses BUPT uCloud todo text without trailing deadline word", () => {
  const tasks = parser.parseTaskCandidatesFromTexts([
    "《大学生心理健康2》期末作业 2026-06-14 23:59截止"
  ], "https://ucloud.bupt.edu.cn/uclass/#/student/homePage");

  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].title, "《大学生心理健康2》期末作业");
  assert.equal(new Date(tasks[0].dueAt).getFullYear(), 2026);
});
