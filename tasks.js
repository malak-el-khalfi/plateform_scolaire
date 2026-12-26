
if (!getCurrentUser()) {
  window.location.href = "index.html";
}

var currentFilter = "all";
var studentEmail = getCurrentUser();

function getTaskStatus(task) {
  if (task.status) return task.status;
  return task.done ? "Done" : "To Do";
}

function setFilter(filter, button) {
  currentFilter = filter;

  document.querySelectorAll(".filter").forEach(function (item) {
    item.classList.toggle("active", item === button);
  });

  showTasks();
}

async function showTasks() {
  try {
    var response = await fetch(
      "/api/tasks?email=" + encodeURIComponent(studentEmail)
    );

    var result = await response.json();

    if (!response.ok) {
      document.getElementById("task-list").textContent =
        result.message || "Erreur de chargement.";
      return;
    }

    var owned = result.tasks || [];

    var remaining = owned.filter(function (task) {
      return getTaskStatus(task) !== "Done";
    }).length;

    document.getElementById("remaining-count").textContent =
      remaining + (remaining === 1
        ? " tâche restante"
        : " tâches restantes");

    var shown = owned.filter(function (task) {
      var status = getTaskStatus(task);

      if (currentFilter === "all") return true;
      if (currentFilter === "todo") return status === "To Do";
      if (currentFilter === "inprogress") return status === "In Progress";
      if (currentFilter === "done") return status === "Done";

      return true;
    });

    var list = document.getElementById("task-list");

    if (!shown.length) {
      list.innerHTML =
        '<p class="empty-state">Aucune tâche pour le moment.</p>';
      return;
    }

    list.innerHTML = shown.map(function (task) {
      var status = getTaskStatus(task);

      return '<article class="task-row ' +
        (status === "Done" ? "completed" : "") + '">' +

        '<div class="task-copy">' +
          '<h3>' + escapeHtml(task.title) + '</h3>' +

          (task.description
            ? '<p>' + escapeHtml(task.description) + '</p>'
            : '') +

          '<p>Professeur : ' +
            escapeHtml(task.teacher || "") +
          '</p>' +
        '</div>' +

        '<div class="task-actions">' +
          '<select class="status-select status-' +
            status.toLowerCase().replace(" ", "-") +
            '" onchange="updateTaskStatus(' +
              Number(task.id) + ', this.value)">' +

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

          (task.deadline
            ? '<span class="task-badge">' +
                escapeHtml(task.deadline) +
              '</span>'
            : '') +
        '</div>' +

      '</article>';
    }).join("");

  } catch (e) {
    document.getElementById("task-list").textContent =
      "Impossible de contacter le serveur.";
  }
}

async function updateTaskStatus(id, status) {
  try {
    var response = await fetch("/api/tasks/" + id + "/progress", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email: studentEmail,
        status: status
      })
    });

    var result = await response.json();

    if (!response.ok) {
      alert(result.message || "Impossible de modifier le statut.");
      await showTasks();
      return;
    }

    await showTasks();

  } catch (e) {
    alert("Impossible de contacter le serveur.");
    await showTasks();
  }
}

function escapeHtml(value) {
  var div = document.createElement("div");
  div.textContent = String(value == null ? "" : value);
  return div.innerHTML;
}

// Informations du profil
var profile = {};

try {
  profile = JSON.parse(
    localStorage.getItem("profile:" + studentEmail) || "{}"
  );
} catch (e) {}

var prenom = profile.firstName || "";
var nom = profile.lastName || "";
var heure = new Date().getHours();

var salutation =
  heure >= 18 || heure < 5 ? "Bonsoir" : "Bonjour";

var name = [nom, prenom].filter(Boolean).join(" ") ||
  studentEmail.split("@")[0] ||
  "utilisateur";

document.getElementById("user-email").textContent = studentEmail;
document.getElementById("greeting").textContent =
  salutation + " " + name;

document.getElementById("avatar").textContent =
  (prenom.charAt(0) || nom.charAt(0) || name.charAt(0))
    .toUpperCase();

// Ajouter une tâche personnelle
async function addTask() {
  var title = document.getElementById("title").value.trim();
  var description =
    document.getElementById("description").value.trim();
  var deadline = document.getElementById("deadline").value;
  var error = document.getElementById("error");

  error.textContent = "";

  if (!title) {
    error.textContent = "Veuillez saisir le titre de la tâche.";
    return;
  }

  try {
    var response = await fetch("/api/tasks", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email: studentEmail,
        title: title,
        description: description,
        deadline: deadline
      })
    });

    var result = await response.json();

    if (!response.ok) {
      error.style.color = "red";
      error.textContent =
        result.message || "Erreur lors de l'ajout.";
      return;
    }

    document.getElementById("title").value = "";
    document.getElementById("description").value = "";
    document.getElementById("deadline").value = "";

    error.style.color = "green";
    error.textContent = "Tâche ajoutée avec succès !";

    await showTasks();

  } catch (e) {
    error.style.color = "red";
    error.textContent = "Impossible de contacter le serveur.";
  }
}

showTasks();
