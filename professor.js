
var teacherEmail = getCurrentUser();
var editingId = null;

if (!teacherEmail) {
  window.location.href = "index.html";
}

var teacherProfile = {};
try {
  teacherProfile = JSON.parse(localStorage.getItem("profile:" + teacherEmail) || "{}");
} catch (e) {}

if (teacherProfile.role !== "teacher") {
  window.location.href = "tasks.html";
}

document.getElementById("greeting").textContent =
  "Bonjour " + (teacherProfile.firstName || "Professeur");
document.getElementById("user-email").textContent = teacherEmail;
document.getElementById("avatar").textContent =
  (teacherProfile.firstName || "P").charAt(0).toUpperCase();

async function loadStudents() {
  var response = await fetch("/api/students?teacher=" + encodeURIComponent(teacherEmail));
  var result = await response.json();
  var select = document.getElementById("student");

  if (!response.ok) {
    select.innerHTML = '<option value="">Impossible de charger les étudiants</option>';
    return;
  }

  select.innerHTML = '<option value="">Choisir un étudiant</option>' +
    result.students.map(function (s) {
      return '<option value="' + escapeHtml(s.apogee) + '">' +
        escapeHtml(s.firstName + " " + s.lastName + " — " + s.apogee) +
        '</option>';
    }).join("");
}

async function loadTasks() {
  var response = await fetch("/api/tasks?email=" + encodeURIComponent(teacherEmail));
  var result = await response.json();
  if (!response.ok) {
    document.getElementById("message").textContent = result.message;
    return;
  }

  var tasks = result.tasks;
  var done = tasks.filter(function (t) { return t.done; }).length;
  document.getElementById("stats").textContent =
    tasks.length + " tâche(s) au total · " + done + " terminée(s) · " +
    (tasks.length - done) + " en cours";

  var container = document.getElementById("teacher-tasks");
  if (!tasks.length) {
    container.innerHTML = '<p class="empty-state">Aucune tâche créée.</p>';
    return;
  }

  container.innerHTML = tasks.map(function (t) {
    return '<article class="task-row">' +
      '<div class="task-copy"><h3>' + escapeHtml(t.title) + '</h3>' +
      '<p>' + escapeHtml(t.description || "") + '</p>' +
      '<p>Étudiant : ' + escapeHtml(t.studentName) +
      ' (' + escapeHtml(t.studentApogee) + ')</p>' +
      '<p>Échéance : ' + escapeHtml(t.deadline || "Non définie") + '</p>' +
      '<strong>' + (t.done ? "Terminée" : "En cours") + '</strong></div>' +
      '<button onclick="editTask(' + t.id + ')">Modifier</button>' +
      '<button onclick="removeTask(' + t.id + ')">Supprimer</button>' +
      '</article>';
  }).join("");
}

async function saveTask() {
  var title = document.getElementById("title").value.trim();
  var description = document.getElementById("description").value.trim();
  var deadline = document.getElementById("deadline").value;
  var studentApogee = document.getElementById("student").value;
  var message = document.getElementById("message");

  if (!title || !studentApogee) {
    message.textContent = "Le titre et l'étudiant sont obligatoires.";
    return;
  }

  var data = {
    teacher: teacherEmail,
    title: title,
    description: description,
    deadline: deadline,
    studentApogee: studentApogee
  };

  var url = editingId ? "/api/tasks/" + editingId : "/api/tasks";
  var method = editingId ? "PUT" : "POST";

  var response = await fetch(url, {
    method: method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });
  var result = await response.json();

  if (!response.ok) {
    message.textContent = result.message || "Erreur lors de l'enregistrement.";
    return;
  }

  cancelEdit();
  message.textContent = "Tâche enregistrée avec succès.";
  loadTasks();
}

async function editTask(id) {
  var response = await fetch("/api/tasks?email=" + encodeURIComponent(teacherEmail));
  var result = await response.json();
  var task = result.tasks.find(function (t) { return t.id === id; });
  if (!task) return;

  editingId = id;
  document.getElementById("title").value = task.title;
  document.getElementById("description").value = task.description || "";
  document.getElementById("deadline").value = task.deadline || "";
  document.getElementById("student").value = task.studentApogee;
  document.getElementById("save-button").textContent = "Enregistrer les modifications";
  document.getElementById("cancel-button").style.display = "inline-block";
  document.getElementById("message").textContent = "Modification de la tâche.";
}

function cancelEdit() {
  editingId = null;
  document.getElementById("title").value = "";
  document.getElementById("description").value = "";
  document.getElementById("deadline").value = "";
  document.getElementById("student").value = "";
  document.getElementById("save-button").textContent = "Créer la tâche";
  document.getElementById("cancel-button").style.display = "none";
}

async function removeTask(id) {
  if (!confirm("Voulez-vous vraiment supprimer cette tâche ?")) return;

  var response = await fetch("/api/tasks/" + id, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ teacher: teacherEmail })
  });

  var result = await response.json();
  if (!response.ok) {
    document.getElementById("message").textContent = result.message;
    return;
  }
  loadTasks();
}

function escapeHtml(value) {
  var div = document.createElement("div");
  div.textContent = String(value == null ? "" : value);
  return div.innerHTML;
}

loadStudents();
loadTasks();
