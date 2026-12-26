var teacherEmail = getCurrentUser();
var editingId = null;

// Vérifier la connexion
if (!teacherEmail) {
  window.location.href = "index.html";
}

// Récupérer le profil du professeur
var teacherProfile = {};

try {
  teacherProfile = JSON.parse(
    localStorage.getItem("profile:" + teacherEmail) || "{}"
  );
} catch (e) {
  teacherProfile = {};
}

if (teacherProfile.role !== "teacher") {
  window.location.href = "tasks.html";
}

// Afficher les informations du professeur
document.getElementById("greeting").textContent =
  "Bonjour " + (teacherProfile.firstName || "Professeur");

document.getElementById("user-email").textContent = teacherEmail;

document.getElementById("avatar").textContent =
  (teacherProfile.firstName || "P").charAt(0).toUpperCase();


// Afficher un message
function showMessage(text, type) {
  var message = document.getElementById("message");

  message.textContent = text;
  message.className = type || "";
}


// Charger les étudiants
async function loadStudents() {
  var select = document.getElementById("student");

  try {
    var response = await fetch(
      "/api/students?teacher=" + encodeURIComponent(teacherEmail)
    );

    var result = await response.json();

    if (!response.ok) {
      select.innerHTML =
        '<option value="">Impossible de charger les étudiants</option>';

      showMessage(result.message || "Erreur de chargement.", "error");
      return;
    }

    select.innerHTML =
      '<option value="">Choisir un étudiant</option>' +

      (result.students || []).map(function (s) {
        return '<option value="' + escapeHtml(s.apogee) + '">' +
          escapeHtml(
            s.firstName + " " + s.lastName + " — " + s.apogee
          ) +
          '</option>';
      }).join("");

  } catch (e) {
    select.innerHTML =
      '<option value="">Erreur de connexion</option>';

    showMessage("Impossible de contacter le serveur.", "error");
  }
}


// Charger les tâches du professeur
async function loadTasks() {
  try {
    var response = await fetch(
      "/api/tasks?email=" + encodeURIComponent(teacherEmail)
    );

    var result = await response.json();

    if (!response.ok) {
      showMessage(result.message || "Erreur de chargement.", "error");
      return;
    }

    var tasks = result.tasks || [];

    var done = tasks.filter(function (t) {
      return getTaskStatus(t) === "Done";
    }).length;

    var inProgress = tasks.filter(function (t) {
      return getTaskStatus(t) === "In Progress";
    }).length;

    document.getElementById("stats").textContent =
      tasks.length + " tâche(s) au total · " +
      done + " terminée(s) · " +
      inProgress + " en cours · " +
      (tasks.length - done - inProgress) + " à faire";

    var container = document.getElementById("teacher-tasks");

    if (!tasks.length) {
      container.innerHTML =
        '<p class="empty-state">Aucune tâche créée.</p>';
      return;
    }

    container.innerHTML = tasks.map(function (t) {
      var status = getTaskStatus(t);

      return '<article class="task-row ' +
        (status === "Done" ? "completed" : "") + '">' +

        '<div class="task-copy">' +

          '<h3>' + escapeHtml(t.title) + '</h3>' +

          '<p>' + escapeHtml(t.description || "") + '</p>' +

          '<p>Étudiant : ' +
            escapeHtml(t.studentName || "") +
            ' (' + escapeHtml(t.studentApogee || "") + ')' +
          '</p>' +

          '<p>Échéance : ' +
            escapeHtml(t.deadline || "Non définie") +
          '</p>' +

          '<strong>' +
            getStatusLabel(status) +
          '</strong>' +

        '</div>' +

        '<div class="task-actions">' +
          '<select class="status-select status-' +
            status.toLowerCase().replace(" ", "-") +
            '" onchange="updateTaskStatus(' + t.id +
            ', this.value)" aria-label="Modifier le statut">' +

            '<option value="To Do" ' +
              (status === "To Do" ? "selected" : "") +
            '>To Do</option>' +

            '<option value="In Progress" ' +
              (status === "In Progress" ? "selected" : "") +
            '>In Progress</option>' +

            '<option value="Done" ' +
              (status === "Done" ? "selected" : "") +
            '>Done</option>' +

          '</select>' +

          '<div class="task-action-buttons">' +
            '<button onclick="editTask(' + t.id + ')">' +
              'Modifier' +
            '</button>' +

            '<button onclick="removeTask(' + t.id + ')">' +
              'Supprimer' +
            '</button>' +
          '</div>' +
        '</div>' +

      '</article>';

    }).join("");

  } catch (e) {
    showMessage("Impossible de charger les tâches.", "error");
  }
}


// Modifier le statut d'une tâche
function getTaskStatus(task) {
  if (task.status) return task.status;
  return task.done ? "Done" : "To Do";
}


function getStatusLabel(status) {
  if (status === "In Progress") return "En cours";
  if (status === "Done") return "Terminée";
  return "À faire";
}


async function updateTaskStatus(id, status) {
  try {
    var response = await fetch(
      "/api/tasks/" + id + "/progress",
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          email: teacherEmail,
          status: status
        })
      }
    );

    var result = await response.json();

    if (!response.ok) {
      showMessage(
        result.message || "Impossible de modifier le statut.",
        "error"
      );

      await loadTasks();
      return;
    }

    showMessage("Statut modifié avec succès !", "success");

    await loadTasks();

  } catch (e) {
    showMessage("Impossible de contacter le serveur.", "error");
  }
}


// Créer ou modifier une tâche
async function saveTask() {
  var title = document.getElementById("title").value.trim();

  var description =
    document.getElementById("description").value.trim();

  var deadline =
    document.getElementById("deadline").value;

  var studentApogee =
    document.getElementById("student").value;

  if (!title || !studentApogee) {
    showMessage(
      "Le titre et l'étudiant sont obligatoires.",
      "error"
    );
    return;
  }

  var wasEditing = editingId !== null;

  var data = {
    teacher: teacherEmail,
    title: title,
    description: description,
    deadline: deadline,
    studentApogee: studentApogee
  };

  var url = wasEditing
    ? "/api/tasks/" + editingId
    : "/api/tasks";

  var method = wasEditing ? "PUT" : "POST";

  try {
    var response = await fetch(url, {
      method: method,
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(data)
    });

    var result = await response.json();

    if (!response.ok) {
      showMessage(
        result.message || "Erreur lors de l'enregistrement.",
        "error"
      );
      return;
    }

    cancelEdit();

    showMessage(
      wasEditing
        ? "Tâche modifiée avec succès !"
        : "Tâche ajoutée avec succès !",
      "success"
    );

    await loadTasks();

  } catch (e) {
    showMessage(
      "Impossible de contacter le serveur.",
      "error"
    );
  }
}


// Modifier une tâche
async function editTask(id) {
  try {
    var response = await fetch(
      "/api/tasks?email=" + encodeURIComponent(teacherEmail)
    );

    var result = await response.json();

    if (!response.ok) {
      showMessage(result.message || "Erreur de chargement.", "error");
      return;
    }

    var task = (result.tasks || []).find(function (t) {
      return Number(t.id) === Number(id);
    });

    if (!task) {
      showMessage("Tâche introuvable.", "error");
      return;
    }

    editingId = id;

    document.getElementById("title").value = task.title;

    document.getElementById("description").value =
      task.description || "";

    document.getElementById("deadline").value =
      task.deadline || "";

    document.getElementById("student").value =
      task.studentApogee;

    document.getElementById("save-button").textContent =
      "Enregistrer les modifications";

    document.getElementById("cancel-button").style.display =
      "inline-block";

    showMessage("Modification de la tâche.", "");

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });

  } catch (e) {
    showMessage("Erreur lors du chargement de la tâche.", "error");
  }
}


// Annuler la modification
function cancelEdit() {
  editingId = null;

  document.getElementById("title").value = "";
  document.getElementById("description").value = "";
  document.getElementById("deadline").value = "";
  document.getElementById("student").value = "";

  document.getElementById("save-button").textContent =
    "Créer la tâche";

  document.getElementById("cancel-button").style.display =
    "none";
}


// Supprimer une tâche
async function removeTask(id) {
  if (!confirm("Voulez-vous vraiment supprimer cette tâche ?")) {
    return;
  }

  try {
    var response = await fetch("/api/tasks/" + id, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        teacher: teacherEmail
      })
    });

    var result = await response.json();

    if (!response.ok) {
      showMessage(
        result.message || "Erreur lors de la suppression.",
        "error"
      );
      return;
    }

    showMessage("Tâche supprimée avec succès !", "success");

    await loadTasks();

  } catch (e) {
    showMessage("Impossible de contacter le serveur.", "error");
  }
}


// Échapper le contenu HTML
function escapeHtml(value) {
  var div = document.createElement("div");

  div.textContent = String(value == null ? "" : value);

  return div.innerHTML;
}


// Initialisation
loadStudents();
loadTasks();