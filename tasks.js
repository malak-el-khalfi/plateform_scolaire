if (!getCurrentUser()) window.location.href = "index.html";
var currentFilter = "all";

function addTask() {
  var title = document.getElementById("title").value.trim();
  var description = document.getElementById("description").value.trim();
  var deadline = document.getElementById("deadline").value;
  var error = document.getElementById("error");
  if (!title) { error.textContent = "Le titre est obligatoire."; return; }
  var tasks = getTasks();
  tasks.push({ id: Date.now(), owner: getCurrentUser(), title: title, description: description, deadline: deadline, done: false });
  saveTasks(tasks);
  document.getElementById("title").value = "";
  document.getElementById("description").value = "";
  document.getElementById("deadline").value = "";
  error.textContent = "";
  showTasks();
}

function toggleTask(id) {
  var tasks = getTasks();
  for (var i = 0; i < tasks.length; i++) if (tasks[i].id === id) tasks[i].done = !tasks[i].done;
  saveTasks(tasks); showTasks();
}

function setFilter(filter, button) {
  currentFilter = filter;
  document.querySelectorAll(".filter").forEach(function (item) { item.classList.toggle("active", item === button); });
  showTasks();
}

function deadlineLabel(value, done) {
  if (done) return '<span class="task-badge">Terminée</span>';
  if (!value) return "";
  var date = new Date(value + "T00:00:00");
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var label = date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }).replace(".", "");
  if (date < today) return '<span class="task-badge overdue">En retard · ' + label + '</span>';
  if (date.getTime() === today.getTime()) return '<span class="task-badge today">Aujourd’hui</span>';
  return '<span class="task-badge">' + label + '</span>';
}

function showTasks() {
  var owned = getTasks().filter(function (task) { return task.owner === getCurrentUser(); });
  var remaining = owned.filter(function (task) { return !task.done; }).length;
  document.getElementById("remaining-count").textContent = remaining + (remaining === 1 ? " tâche restante" : " tâches restantes");
  var shown = owned.filter(function (task) { return currentFilter === "all" || (currentFilter === "done" ? task.done : !task.done); });
  var list = document.getElementById("task-list");
  if (!shown.length) { list.innerHTML = '<p class="empty-state">Aucune tâche pour le moment.</p>'; return; }
  list.innerHTML = shown.map(function (task) {
    return '<article class="task-row ' + (task.done ? "completed" : "") + '"><input type="checkbox" aria-label="Marquer ' + escapeHtml(task.title) + ' comme terminée" ' + (task.done ? "checked" : "") + ' onchange="toggleTask(' + Number(task.id) + ')"><div class="task-copy"><h3>' + escapeHtml(task.title) + '</h3>' + (task.description ? '<p>' + escapeHtml(task.description) + '</p>' : "") + '</div>' + deadlineLabel(task.deadline, task.done) + '</article>';
  }).join("");
}

function escapeHtml(text) { var div = document.createElement("div"); div.textContent = text; return div.innerHTML; }
var email = getCurrentUser() || "";
var profile = {};
try { profile = JSON.parse(localStorage.getItem("profile:" + email) || "{}"); } catch (e) {}
var nom = profile.lastName || "";
var prenom = profile.firstName || "";
var heure = new Date().getHours();
var salutation = heure >= 18 || heure < 5 ? "Bonsoir" : "Bonjour";
var name = [nom, prenom].filter(Boolean).join(" ") || email.split("@")[0] || "utilisateur";
document.getElementById("user-email").textContent = email;
document.getElementById("greeting").textContent = salutation + " " + name;
document.getElementById("avatar").textContent = (prenom.charAt(0) || nom.charAt(0) || name.charAt(0)).toUpperCase();
showTasks();
