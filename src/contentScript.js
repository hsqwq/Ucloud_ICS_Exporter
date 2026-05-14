chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "COLLECT_TASKS") return false;

  collectTasks(message.settings || {})
    .then((tasks) => sendResponse({ ok: true, tasks, url: location.href, title: document.title }))
    .catch((error) => sendResponse({ ok: false, error: error.message || String(error) }));

  return true;
});

async function collectTasks(settings) {
  return globalThis.TeachingTaskParser.collectTasksFromDocument(document, settings);
}
