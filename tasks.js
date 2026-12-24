
if (!getCurrentUser()) window.location.href = "index.html";

var currentFilter = "all";
var studentEmail = getCurrentUser();

function setFilter(filter, button) {
  currentFilter = filter;
  document.querySelectorAll(".filter").forEach(function (item) {
    item.classList.toggle("active", item === button);
  });
  showTasks();
}

async function showTasks() {
  var response = await fetch("/api/tasks?email=" + encodeURIComponent(studentEmail));
  var result = await response.json();

  var owned = result.tasks || [];
  var remaining = owned.filter(function (task) { return !task.done; }).length;

  document.getElementById("remaining-count").textContent =
    remaining + (remaining === 1 ? " tâche restante" : " tâches restantes");

  var shown = owned.filter(function (task) {
    return currentFilter === "all" ||
      (currentFilter === "done" ? task.done : !task.done);
  });

  var list = document.getElementById("task-list");

  if (!shown.length) {
    list.innerHTML = '<p class="empty-state">Aucune tâche pour le moment.</p>';
    return;
  }

  list.innerHTML = shown.map(function (task) {
    return '<article class="task-row ' + (task.done ? "completed" : "") + '">' +
      '<input type="checkbox" ' + (task.done ? "checked" : "") +
      ' onchange="toggleTask(' + task.id + ', this.checked)">' +
      '<div class="task-copy"><h3>' + escapeHtml(task.title) + '</h3>' +
      (task.description ? '<p>' + escapeHtml(task.description) + '</p>' : '') +
      '<p>Professeur : ' + escapeHtml(task.teacher || "") + '</p>' +
      '</div>' +
      (task.deadline ? '<span class="task-badge">' +
        escapeHtml(task.deadline) + '</span>' : '') +
      '</article>';
  }).join("");
}

async function toggleTask(id, done) {
  var response = await fetch("/api/tasks/" + id + "/progress", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: studentEmail, done: done })
  });

  if (!response.ok) {
    alert("Impossible d'enregistrer la progression.");
  }
  showTasks();
}

function escapeHtml(value) {
  var div = document.createElement("div");
  div.textContent = String(value == null ? "" : value);
  return div.innerHTML;
}

var profile = {};
try {
  profile = JSON.parse(localStorage.getItem("profile:" + studentEmail) || "{}");
} catch (e) {}

var prenom = profile.firstName || "";
var nom = profile.lastName || "";
var heure = new Date().getHours();
var salutation = heure >= 18 || heure < 5 ? "Bonsoir" : "Bonjour";
var name = [nom, prenom].filter(Boolean).join(" ") ||
  studentEmail.split("@")[0] || "utilisateur";

document.getElementById("user-email").textContent = studentEmail;
document.getElementById("greeting").textContent = salutation + " " + name;
document.getElementById("avatar").textContent =
  (prenom.charAt(0) || nom.charAt(0) || name.charAt(0)).toUpperCase();

showTasks();
