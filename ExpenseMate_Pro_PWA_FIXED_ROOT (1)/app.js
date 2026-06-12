const categories = ["Food", "Travel", "Drink", "Shopping", "Bills", "Other"];
const icons = {
  Food: "🍽️",
  Travel: "🚕",
  Drink: "☕",
  Shopping: "🛍️",
  Bills: "🧾",
  Other: "✨"
};

const quickEntries = [
  { title: "Lunch", amount: 120, category: "Food" },
  { title: "Coffee", amount: 80, category: "Drink" },
  { title: "Metro", amount: 60, category: "Travel" },
  { title: "Snack", amount: 50, category: "Food" },
  { title: "Auto", amount: 100, category: "Travel" },
  { title: "Other", amount: 100, category: "Other" }
];

const $ = (id) => document.getElementById(id);

const titleInput = $("titleInput");
const amountInput = $("amountInput");
const categoryInput = $("categoryInput");
const budgetInput = $("budgetInput");

let expenses = JSON.parse(localStorage.getItem("expensemate_expenses_v2") || localStorage.getItem("expensemate_expenses") || "[]");
let budget = Number(localStorage.getItem("expensemate_budget") || 0);
let darkMode = localStorage.getItem("expensemate_dark") === "true";

function init() {
  if (darkMode) document.body.classList.add("dark");
  $("themeBtn").textContent = darkMode ? "☀️" : "🌙";

  categoryInput.innerHTML = categories.map(c => `<option value="${c}">${c}</option>`).join("");
  budgetInput.value = budget ? budget : "";

  $("quickButtons").innerHTML = quickEntries.map((q, i) => `
    <button class="quick-btn" data-quick="${i}">
      <strong>${icons[q.category]} ${q.title}</strong>
      <span>${formatMoney(q.amount)} • ${q.category}</span>
    </button>
  `).join("");

  document.querySelectorAll(".quick-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const q = quickEntries[Number(btn.dataset.quick)];
      addExpense(q.title, q.amount, q.category);
    });
  });

  document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", () => setTab(tab.dataset.tab));
  });

  $("addBtn").addEventListener("click", () => addExpense(titleInput.value.trim(), amountInput.value, categoryInput.value));
  $("clearBtn").addEventListener("click", clearAll);
  $("voiceBtn").addEventListener("click", startVoice);
  $("themeBtn").addEventListener("click", toggleTheme);
  $("saveBudgetBtn").addEventListener("click", saveBudget);
  $("exportCSVBtn").addEventListener("click", exportCSV);
  $("exportPDFBtn").addEventListener("click", exportPDF);
  $("backupBtn").addEventListener("click", backupJSON);
  $("importInput").addEventListener("change", importJSON);
  $("enableReminderBtn").addEventListener("click", enableReminder);

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");

  render();
}

function setTab(id) {
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.tab === id));
  document.querySelectorAll(".tab-panel").forEach(p => p.classList.toggle("active", p.id === id));
  renderChart();
}

function save() {
  localStorage.setItem("expensemate_expenses_v2", JSON.stringify(expenses));
}

function formatMoney(amount) {
  return `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

function startOfWeek(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0,0,0,0);
  return d;
}

function isToday(dateString) {
  const d = new Date(dateString);
  return d.toDateString() === new Date().toDateString();
}

function isThisWeek(dateString) {
  const d = new Date(dateString);
  const start = startOfWeek(new Date());
  const end = new Date(start);
  end.setDate(start.getDate() + 7);
  return d >= start && d < end;
}

function isThisMonth(dateString) {
  const d = new Date(dateString);
  const now = new Date();
  return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
}

function addExpense(title, amount, category) {
  const value = Number(amount);
  if (!value || value <= 0) {
    showToast("Enter valid amount");
    return;
  }

  expenses.unshift({
    id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
    title: title || category,
    amount: value,
    category,
    date: new Date().toISOString()
  });

  save();
  render();
  titleInput.value = "";
  amountInput.value = "";
  categoryInput.value = "Food";
  showToast("Expense saved");
  checkBudgetAlert();
}

function deleteExpense(id) {
  expenses = expenses.filter(e => e.id !== id);
  save();
  render();
  showToast("Deleted");
}

function clearAll() {
  if (confirm("Clear all expenses?")) {
    expenses = [];
    save();
    render();
    showToast("All cleared");
  }
}

function totals() {
  return {
    today: expenses.filter(e => isToday(e.date)).reduce((s, e) => s + Number(e.amount), 0),
    week: expenses.filter(e => isThisWeek(e.date)).reduce((s, e) => s + Number(e.amount), 0),
    month: expenses.filter(e => isThisMonth(e.date)).reduce((s, e) => s + Number(e.amount), 0)
  };
}

function categoryTotals() {
  const result = {};
  categories.forEach(cat => result[cat] = expenses.filter(e => e.category === cat).reduce((s, e) => s + Number(e.amount), 0));
  return result;
}

function render() {
  const t = totals();
  $("todayTotal").textContent = formatMoney(t.today);
  $("weekTotal").textContent = formatMoney(t.week);
  $("monthTotal").textContent = formatMoney(t.month);
  $("dailyReport").textContent = formatMoney(t.today);
  $("weeklyReport").textContent = formatMoney(t.week);
  $("monthlyReport").textContent = formatMoney(t.month);

  const left = budget ? Math.max(budget - t.month, 0) : 0;
  $("budgetLeft").textContent = budget ? formatMoney(left) : "Set";
  $("budgetUsed").textContent = formatMoney(t.month);

  renderBudget(t.month);
  renderCategories();
  renderExpenses();
  renderChart();
}

function renderCategories() {
  const totalsByCat = categoryTotals();
  $("categoryList").innerHTML = categories.map(cat => `
    <div class="category-pill">
      <span>${icons[cat]} ${cat}</span>
      <strong>${formatMoney(totalsByCat[cat])}</strong>
    </div>
  `).join("");
}

function renderExpenses() {
  const expenseList = $("expenseList");
  if (!expenses.length) {
    expenseList.innerHTML = `<div class="empty">No expense added yet</div>`;
    return;
  }

  expenseList.innerHTML = expenses.map(e => {
    const date = new Date(e.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    return `
      <div class="expense-row">
        <div class="icon">${icons[e.category] || "✨"}</div>
        <div>
          <h3>${escapeHtml(e.title)}</h3>
          <p>${e.category} • ${date}</p>
        </div>
        <div>
          <div class="amount">${formatMoney(e.amount)}</div>
          <button class="delete-small" onclick="deleteExpense('${e.id}')">×</button>
        </div>
      </div>
    `;
  }).join("");
}

function renderBudget(monthUsed) {
  if (!budget) {
    $("budgetStatus").textContent = "No budget";
    $("budgetProgress").style.width = "0%";
    $("budgetAlert").textContent = "Set your monthly budget to get alerts.";
    $("budgetProgress").style.background = "var(--green)";
    return;
  }

  const percent = Math.min((monthUsed / budget) * 100, 100);
  $("budgetProgress").style.width = `${percent}%`;

  if (percent >= 100) {
    $("budgetStatus").textContent = "Over limit";
    $("budgetAlert").textContent = "Alert: You crossed your monthly budget.";
    $("budgetProgress").style.background = "var(--danger)";
  } else if (percent >= 80) {
    $("budgetStatus").textContent = "Near limit";
    $("budgetAlert").textContent = "Alert: You used more than 80% of your budget.";
    $("budgetProgress").style.background = "var(--orange)";
  } else {
    $("budgetStatus").textContent = "Good";
    $("budgetAlert").textContent = "You are within your budget.";
    $("budgetProgress").style.background = "var(--green)";
  }
}

function saveBudget() {
  budget = Number(budgetInput.value || 0);
  localStorage.setItem("expensemate_budget", budget);
  render();
  showToast("Budget saved");
}

function checkBudgetAlert() {
  const monthUsed = totals().month;
  if (budget && monthUsed >= budget) showToast("Budget limit crossed");
  else if (budget && monthUsed >= budget * 0.8) showToast("Budget 80% used");
}

function renderChart() {
  const canvas = $("categoryChart");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const data = categoryTotals();
  const values = categories.map(c => data[c]);
  const max = Math.max(...values, 1);
  const width = canvas.width;
  const height = canvas.height;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = document.body.classList.contains("dark") ? "#0b1220" : "#f9fafb";
  ctx.fillRect(0, 0, width, height);

  const barWidth = 42;
  const gap = 24;
  const startX = 25;
  const baseY = height - 38;

  categories.forEach((cat, i) => {
    const value = data[cat];
    const barHeight = Math.max((value / max) * 150, value > 0 ? 8 : 0);
    const x = startX + i * (barWidth + gap);
    const y = baseY - barHeight;

    ctx.fillStyle = "#111827";
    if (document.body.classList.contains("dark")) ctx.fillStyle = "#f9fafb";
    roundRect(ctx, x, y, barWidth, barHeight, 10);
    ctx.fill();

    ctx.fillStyle = document.body.classList.contains("dark") ? "#d1d5db" : "#374151";
    ctx.font = "12px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(cat.slice(0, 5), x + barWidth / 2, height - 15);
    if (value > 0) ctx.fillText(`₹${Math.round(value)}`, x + barWidth / 2, y - 8);
  });
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function startVoice() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    showToast("Voice not supported");
    $("voiceText").textContent = "Voice may not work on some iPhone browsers. Typing works everywhere.";
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = "en-IN";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  $("voiceText").textContent = "Listening...";
  recognition.start();

  recognition.onresult = (event) => {
    const text = event.results[0][0].transcript;
    $("voiceText").textContent = `Heard: “${text}”`;
    const parsed = parseVoice(text);
    addExpense(parsed.title, parsed.amount, parsed.category);
  };

  recognition.onerror = () => {
    $("voiceText").textContent = "Voice failed. Try typing your expense.";
  };
}

function parseVoice(text) {
  const lower = text.toLowerCase();
  const amountMatch = lower.match(/(?:₹|rs\.?|rupees)?\s*(\d+(\.\d+)?)/i);
  const amount = amountMatch ? Number(amountMatch[1]) : 0;

  let category = "Other";
  if (/food|lunch|dinner|breakfast|burger|pizza|momos|snack|meal/.test(lower)) category = "Food";
  else if (/travel|auto|cab|uber|ola|metro|bus|train|petrol|fuel/.test(lower)) category = "Travel";
  else if (/drink|coffee|tea|juice|shake|water|cold/.test(lower)) category = "Drink";
  else if (/shop|shopping|clothes|shirt|jeans|amazon|flipkart/.test(lower)) category = "Shopping";
  else if (/bill|rent|electricity|wifi|subscription|recharge|mobile/.test(lower)) category = "Bills";

  const cleanTitle = text
    .replace(/(?:₹|rs\.?|rupees)?\s*\d+(\.\d+)?/gi, "")
    .replace(/spent|paid|on|for|expense/gi, "")
    .trim();

  return { title: cleanTitle || category, amount, category };
}

function toggleTheme() {
  darkMode = !darkMode;
  document.body.classList.toggle("dark", darkMode);
  localStorage.setItem("expensemate_dark", darkMode);
  $("themeBtn").textContent = darkMode ? "☀️" : "🌙";
  renderChart();
}

function exportCSV() {
  const header = "Title,Amount,Category,Date\n";
  const rows = expenses.map(e => [
    csvSafe(e.title),
    e.amount,
    e.category,
    new Date(e.date).toLocaleString("en-IN")
  ].join(",")).join("\n");

  downloadFile("expensemate-export.csv", header + rows, "text/csv");
}

function exportPDF() {
  const win = window.open("", "_blank");
  const t = totals();
  const rows = expenses.map(e => `
    <tr>
      <td>${escapeHtml(e.title)}</td>
      <td>₹${e.amount}</td>
      <td>${e.category}</td>
      <td>${new Date(e.date).toLocaleDateString("en-IN")}</td>
    </tr>
  `).join("");

  win.document.write(`
    <html>
      <head>
        <title>ExpenseMate Report</title>
        <style>
          body{font-family:-apple-system,BlinkMacSystemFont,sans-serif;padding:24px;color:#111827}
          h1{margin-bottom:4px}
          .cards{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:20px 0}
          .card{border:1px solid #ddd;border-radius:16px;padding:16px}
          table{width:100%;border-collapse:collapse;margin-top:20px}
          th,td{border-bottom:1px solid #eee;text-align:left;padding:10px}
        </style>
      </head>
      <body>
        <h1>ExpenseMate Report</h1>
        <p>Generated on ${new Date().toLocaleString("en-IN")}</p>
        <div class="cards">
          <div class="card"><strong>Today</strong><br>${formatMoney(t.today)}</div>
          <div class="card"><strong>This Week</strong><br>${formatMoney(t.week)}</div>
          <div class="card"><strong>This Month</strong><br>${formatMoney(t.month)}</div>
        </div>
        <table>
          <thead><tr><th>Title</th><th>Amount</th><th>Category</th><th>Date</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <script>window.print()</script>
      </body>
    </html>
  `);
  win.document.close();
}

function backupJSON() {
  const backup = {
    app: "ExpenseMate",
    version: 2,
    exportedAt: new Date().toISOString(),
    budget,
    expenses
  };
  downloadFile("expensemate-backup.json", JSON.stringify(backup, null, 2), "application/json");
}

function importJSON(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const backup = JSON.parse(reader.result);
      if (!Array.isArray(backup.expenses)) throw new Error("Invalid backup");
      expenses = backup.expenses;
      budget = Number(backup.budget || 0);
      localStorage.setItem("expensemate_budget", budget);
      save();
      render();
      showToast("Backup imported");
    } catch {
      showToast("Invalid backup file");
    }
  };
  reader.readAsText(file);
}

function enableReminder() {
  if (!("Notification" in window)) {
    showToast("Notifications not supported");
    return;
  }

  Notification.requestPermission().then(permission => {
    if (permission === "granted") {
      showToast("Reminder enabled");
      new Notification("ExpenseMate", { body: "Reminder enabled. Add today's expenses." });
      localStorage.setItem("expensemate_reminder", "true");
    } else {
      showToast("Permission denied");
    }
  });
}

function csvSafe(value) {
  return `"${String(value).replace(/"/g, '""')}"`;
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, s => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[s]));
}

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 1600);
}

window.deleteExpense = deleteExpense;
init();
