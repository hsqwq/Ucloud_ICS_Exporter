let currentTasks = [];
let currentSettings = {};

const collectButton = document.querySelector("#collect");
const syncButton = document.querySelector("#sync");
const statusNode = document.querySelector("#status");
const taskList = document.querySelector("#taskList");

document.querySelector("#openOptions").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

collectButton.addEventListener("click", async () => {
  setStatus("正在抓取当前页面...");
  collectButton.disabled = true;
  syncButton.disabled = true;

  try {
    const response = await sendRuntimeMessage({ type: "GET_SETTINGS" });
    if (!response?.ok) throw new Error(response?.error || "加载设置失败。");
    currentSettings = response.settings;
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error("没有找到当前标签页。");

    const result = await chrome.tabs.sendMessage(tab.id, {
      type: "COLLECT_TASKS",
      settings: currentSettings
    });

    if (!result?.ok) throw new Error(result?.error || "页面抓取失败。");
    currentTasks = result.tasks || [];
    renderTasks(currentTasks);
    setStatus(currentTasks.length ? `已识别 ${currentTasks.length} 个待办。` : "没有识别到带截止时间的待办。");
    syncButton.disabled = currentTasks.length === 0;
  } catch (error) {
    setStatus(error.message || String(error), true);
  } finally {
    collectButton.disabled = false;
  }
});

syncButton.addEventListener("click", async () => {
  setStatus("正在生成 .ics 文件...");
  syncButton.disabled = true;

  try {
    const ics = globalThis.TeachingTaskIcs.generateIcs(currentTasks, currentSettings);
    downloadIcs(ics);
    setStatus(`已生成 ${currentTasks.length} 个日程的 .ics 文件。`);
  } catch (error) {
    setStatus(error.message || String(error), true);
  } finally {
    syncButton.disabled = currentTasks.length === 0;
  }
});

function renderTasks(tasks) {
  taskList.replaceChildren(...tasks.map((task) => {
    const item = document.createElement("li");
    const title = document.createElement("div");
    const meta = document.createElement("div");
    title.className = "title";
    meta.className = "meta";
    title.textContent = task.title;
    meta.textContent = formatDate(task.dueAt);
    item.append(title, meta);
    return item;
  }));
}

function setStatus(message, isError = false) {
  statusNode.textContent = message;
  statusNode.style.color = isError ? "#b91c1c" : "#475569";
}

function sendRuntimeMessage(message) {
  return chrome.runtime.sendMessage(message);
}

function downloadIcs(content) {
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `teaching-tasks-${formatFileDate(new Date())}.ics`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatFileDate(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate())
  ].join("");
}

function formatDate(value) {
  return new Intl.DateTimeFormat("zh-CN", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}
