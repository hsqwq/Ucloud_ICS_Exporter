const form = document.querySelector("#settingsForm");
const statusNode = document.querySelector("#status");

loadSettings();

form.elements.allDayEvent.addEventListener("change", updateScheduleFields);

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await saveSettings();
    setStatus("设置已保存。");
  } catch (error) {
    setStatus(error.message || String(error), true);
  }
});

async function loadSettings() {
  const result = await chrome.runtime.sendMessage({ type: "GET_SETTINGS" });
  if (!result.ok) {
    setStatus(result.error || "加载设置失败。", true);
    return;
  }

  for (const [key, value] of Object.entries(result.settings)) {
    const field = form.elements[key];
    if (!field) continue;
    if (field.type === "checkbox") {
      field.checked = Boolean(value);
    } else {
      field.value = value ?? "";
    }
  }

  updateScheduleFields();
}

async function saveSettings() {
  const settings = Object.fromEntries(new FormData(form).entries());
  for (const checkbox of form.querySelectorAll("input[type='checkbox']")) {
    settings[checkbox.name] = checkbox.checked;
  }

  settings.eventDurationMinutes = Number(settings.eventDurationMinutes || 30);
  settings.reminderMinutesBeforeStart = Number(settings.reminderMinutesBeforeStart || 60);

  const result = await chrome.runtime.sendMessage({ type: "SAVE_SETTINGS", settings });
  if (!result.ok) throw new Error(result.error || "保存失败。");
}

function updateScheduleFields() {
  const durationField = form.elements.eventDurationMinutes;
  durationField.readOnly = form.elements.allDayEvent.checked;
}

function setStatus(message, isError = false) {
  statusNode.textContent = message;
  statusNode.style.color = isError ? "#b91c1c" : "#475569";
}
