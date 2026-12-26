var adminData = { users: [], tasks: [], stats: null };
var roleLabels = {
  student: "Étudiant",
  teacher: "Professeur",
  admin: "Administrateur"
};
var statusColors = {
  "To Do": "#a7a5b2",
  "In Progress": "#4b8ce5",
  "Done": "#35a56b"
};

function escapeHtml(value) {
  var node = document.createElement("span");
  node.textContent = String(value == null ? "" : value);
  return node.innerHTML;
}

function showAdminMessage(text, type, target) {
  var message = document.getElementById(target || "admin-message");
  message.textContent = text || "";
  message.className = "admin-message" + (type ? " " + type : "");
}

async function adminRequest(url, options) {
  var response = await fetch(url, options || {});
  var contentType = response.headers.get("content-type") || "";
  if (contentType.indexOf("application/json") === -1) {
    if (response.status === 404 || response.status === 405) {
      throw new Error(
        "Cette API n'est pas chargée. Arrêtez puis redémarrez Flask."
      );
    }
    throw new Error(
      "Réponse inattendue du serveur (HTTP " + response.status +
      "). Redémarrez Flask puis réessayez."
    );
  }
  var result = await response.json();
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      showAdminMessage("Session expirée ou accès administrateur refusé.", "error");
    }
    throw new Error(result.message || "La requête a échoué.");
  }
  return result;
}

async function loadAdminData() {
  var button = document.getElementById("refresh-button");
  button.disabled = true;
  showAdminMessage("");

  try {
    var results = await Promise.all([
      adminRequest("/api/admin/dashboard"),
      adminRequest("/api/admin/users"),
      adminRequest("/api/admin/tasks")
    ]);

    adminData.stats = results[0].stats;
    adminData.users = results[1].users || [];
    adminData.tasks = results[2].tasks || [];
    renderDashboard(results[0]);
    renderUsers();
    renderTasks();
    return true;
  } catch (error) {
    showAdminMessage(error.message, "error");
    return false;
  } finally {
    button.disabled = false;
  }
}

function renderDashboard(data) {
  var stats = data.stats;
  var profile = data.profile || {};
  var displayName = [profile.firstName, profile.lastName]
    .filter(Boolean).join(" ") || "Administrateur";

  document.getElementById("admin-name").textContent = displayName;
  document.getElementById("admin-email").textContent = profile.email || "";
  document.getElementById("admin-avatar").textContent =
    displayName.charAt(0).toUpperCase();
  document.getElementById("stat-students").textContent = stats.students;
  document.getElementById("stat-teachers").textContent = stats.teachers;
  document.getElementById("stat-users").textContent = stats.users;
  document.getElementById("stat-tasks").textContent = stats.tasks;
  document.getElementById("stat-todo").textContent = stats.statuses["To Do"];
  document.getElementById("stat-progress").textContent =
    stats.statuses["In Progress"];
  document.getElementById("stat-done").textContent = stats.statuses.Done;
  document.getElementById("people-students").textContent = stats.students;
  document.getElementById("people-teachers").textContent = stats.teachers;

  drawStatusChart(stats.statuses);
  drawPeopleChart(stats.students, stats.teachers);
  drawTrendChart(stats.taskTrend || []);
}

function prepareCanvas(canvas) {
  var bounds = canvas.getBoundingClientRect();
  var width = Math.max(bounds.width, 120);
  var height = Math.max(bounds.height, 100);
  var ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  var context = canvas.getContext("2d");
  context.scale(ratio, ratio);
  return { context: context, width: width, height: height };
}

function drawStatusChart(statuses) {
  var donut = document.getElementById("status-chart");
  var values = [
    { label: "To Do", value: statuses["To Do"], color: statusColors["To Do"] },
    { label: "In Progress", value: statuses["In Progress"], color: statusColors["In Progress"] },
    { label: "Done", value: statuses.Done, color: statusColors.Done }
  ];
  var total = values.reduce(function (sum, item) {
    return sum + item.value;
  }, 0);
  var angle = 0;
  var segments = [];

  values.forEach(function (item) {
    if (!item.value) return;
    var next = angle + (item.value / total) * 360;
    segments.push(item.color + " " + angle + "deg " + next + "deg");
    angle = next;
  });

  donut.style.background = total
    ? "conic-gradient(from -90deg, " + segments.join(", ") + ")"
    : "#eeedf3";
  document.getElementById("status-total").textContent = total;
  donut.setAttribute(
    "aria-label",
    values.map(function (item) {
      return item.label + ": " + item.value;
    }).join(", ")
  );

  document.getElementById("status-legend").innerHTML =
    values.map(function (item) {
      return '<span><i style="background:' + item.color + '"></i>' +
        escapeHtml(item.label) + '<b>' + item.value + '</b></span>';
    }).join("");
}

function drawPeopleChart(students, teachers) {
  var canvas = document.getElementById("people-chart");
  var chart = prepareCanvas(canvas);
  var context = chart.context;
  var values = [
    { label: "Étudiants", value: students, color: "#7b3fe4" },
    { label: "Professeurs", value: teachers, color: "#4a8ee8" }
  ];
  var maximum = Math.max(students, teachers, 1);
  var baseline = chart.height - 24;
  var plotHeight = chart.height - 48;
  var slot = chart.width / 4;

  context.strokeStyle = "#f0eff5";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(20, baseline);
  context.lineTo(chart.width - 12, baseline);
  context.stroke();

  values.forEach(function (item, index) {
    var barHeight = (item.value / maximum) * plotHeight;
    var x = slot * (index * 2 + 1) - 14;
    var y = baseline - barHeight;
    context.fillStyle = item.color;
    context.fillRect(x, y, 28, Math.max(barHeight, 2));
    context.fillStyle = "#777589";
    context.font = "10px Arial";
    context.textAlign = "center";
    context.fillText(item.label, x + 14, baseline + 15);
  });
}

function drawTrendChart(points) {
  var canvas = document.getElementById("trend-chart");
  var chart = prepareCanvas(canvas);
  var context = chart.context;
  var left = 25;
  var right = chart.width - 12;
  var top = 13;
  var bottom = chart.height - 27;
  var maximum = Math.max.apply(null, points.map(function (point) {
    return point.count;
  }).concat([1]));
  var stepX = points.length > 1
    ? (right - left) / (points.length - 1)
    : 0;

  for (var line = 0; line < 3; line += 1) {
    var y = top + (bottom - top) * line / 2;
    context.strokeStyle = "#f0eff5";
    context.beginPath();
    context.moveTo(left, y);
    context.lineTo(right, y);
    context.stroke();
    context.fillStyle = "#a09eae";
    context.font = "9px Arial";
    context.textAlign = "right";
    context.fillText(
      String(Math.round(maximum * (2 - line) / 2)),
      left - 6,
      y + 3
    );
  }

  if (!points.length) return;
  context.beginPath();
  points.forEach(function (point, index) {
    var x = left + index * stepX;
    var y = bottom - (point.count / maximum) * (bottom - top);
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.strokeStyle = "#7838ed";
  context.lineWidth = 2;
  context.stroke();

  points.forEach(function (point, index) {
    var x = left + index * stepX;
    var y = bottom - (point.count / maximum) * (bottom - top);
    context.beginPath();
    context.arc(x, y, 3, 0, Math.PI * 2);
    context.fillStyle = "#7838ed";
    context.fill();
    var day = new Date(point.date + "T12:00:00").toLocaleDateString(
      "fr-FR",
      { day: "2-digit", month: "2-digit" }
    );
    context.fillStyle = "#8c899c";
    context.font = "9px Arial";
    context.textAlign = "center";
    context.fillText(day, x, chart.height - 7);
  });
}

function renderUsers() {
  var query = document.getElementById("user-search").value
    .trim().toLowerCase();
  var role = document.getElementById("user-role-filter").value;
  var users = adminData.users.filter(function (user) {
    var text = [
      user.firstName, user.lastName, user.email, user.apogee
    ].join(" ").toLowerCase();
    return (!query || text.indexOf(query) !== -1) &&
      (!role || user.role === role);
  });

  document.getElementById("user-count").textContent =
    users.length + " utilisateur(s) affiché(s) sur " +
    adminData.users.length;
  document.getElementById("users-empty").hidden = users.length > 0;
  document.getElementById("users-table").innerHTML = users.map(function (user) {
    var fullName = [user.firstName, user.lastName].filter(Boolean).join(" ");
    var initials = fullName.charAt(0).toUpperCase() || "?";
    var roleClass = user.role === "teacher" ? "teacher" :
      (user.role === "admin" ? "admin" : "");
    return '<tr>' +
      '<td><div class="table-person"><span class="avatar">' +
        escapeHtml(initials) + '</span><span>' +
        escapeHtml(fullName || "—") + '</span></div></td>' +
      '<td>' + escapeHtml(user.email) + '</td>' +
      '<td>' + escapeHtml(user.apogee || "—") + '</td>' +
      '<td><span class="role-badge ' + roleClass + '">' +
        escapeHtml(roleLabels[user.role] || user.role) + '</span></td>' +
      '<td><div class="row-actions">' +
        '<button type="button" data-action="edit-user" data-email="' +
          escapeHtml(user.email) + '">Modifier</button>' +
        '<button type="button" class="delete" data-action="delete-user" data-email="' +
          escapeHtml(user.email) + '">Supprimer</button>' +
      '</div></td>' +
    '</tr>';
  }).join("");
}

function renderTasks() {
  var query = document.getElementById("task-search").value
    .trim().toLowerCase();
  var statusFilter = document.getElementById("task-status-filter").value;
  var tasks = adminData.tasks.filter(function (task) {
    var text = [
      task.title, task.description, task.studentName,
      task.studentApogee, task.teacher
    ].join(" ").toLowerCase();
    return (!query || text.indexOf(query) !== -1) &&
      (!statusFilter || task.status === statusFilter);
  });

  document.getElementById("task-count").textContent =
    tasks.length + " tâche(s) affichée(s) sur " + adminData.tasks.length;
  document.getElementById("tasks-empty").hidden = tasks.length > 0;
  document.getElementById("tasks-table").innerHTML = tasks.map(function (task) {
    var statusClass = task.status === "Done" ? "done" :
      (task.status === "In Progress" ? "in-progress" : "todo");
    return '<tr>' +
      '<td class="task-title">' + escapeHtml(task.title) +
        (task.description
          ? '<small>' + escapeHtml(task.description) + '</small>'
          : '') + '</td>' +
      '<td><span>' + escapeHtml(task.studentName || "—") + '</span>' +
        (task.studentApogee
          ? '<small class="student-apogee">' +
              escapeHtml(task.studentApogee) +
            '</small>'
          : '') + '</td>' +
      '<td>' + escapeHtml(task.teacher || "—") + '</td>' +
      '<td>' + escapeHtml(task.deadline || "—") + '</td>' +
      '<td><select class="admin-status-select ' + statusClass +
        '" data-action="task-status" data-id="' + Number(task.id) +
        '" aria-label="Modifier le statut">' +
        statusOption("To Do", task.status) +
        statusOption("In Progress", task.status) +
        statusOption("Done", task.status) +
      '</select></td>' +
      '<td><div class="row-actions">' +
        '<button type="button" data-action="edit-task" data-id="' +
          Number(task.id) + '">Modifier</button>' +
        '<button type="button" class="delete" data-action="delete-task" data-id="' +
          Number(task.id) + '">Supprimer</button>' +
      '</div></td>' +
    '</tr>';
  }).join("");
}

function statusOption(value, current) {
  return '<option value="' + value + '"' +
    (value === current ? " selected" : "") + '>' + value + '</option>';
}

function switchSection(section) {
  document.querySelectorAll(".admin-nav button").forEach(function (button) {
    button.classList.toggle("active", button.dataset.section === section);
  });
  document.querySelectorAll(".admin-section").forEach(function (element) {
    element.classList.toggle(
      "active",
      element.id === "section-" + section
    );
  });
  document.getElementById("page-title").textContent =
    section === "users" ? "Gestion des utilisateurs" :
      (section === "tasks" ? "Gestion des tâches" : "Tableau de bord");
}

function openUserDialog(user) {
  var form = document.getElementById("user-form");
  form.reset();
  document.getElementById("dialog-message").textContent = "";
  document.getElementById("user-dialog-title").textContent =
    user ? "Modifier un utilisateur" : "Ajouter un utilisateur";
  document.getElementById("original-email").value =
    user ? user.email : "";
  document.getElementById("form-first-name").value =
    user ? user.firstName || "" : "";
  document.getElementById("form-last-name").value =
    user ? user.lastName || "" : "";
  document.getElementById("form-email").value =
    user ? user.email : "";
  document.getElementById("form-apogee").value =
    user ? user.apogee || "" : "";
  document.getElementById("form-role").value =
    user ? user.role || "student" : "student";
  document.getElementById("form-school").value =
    user ? user.school || "" : "";
  document.getElementById("form-program").value =
    user ? user.program || "" : "";
  document.getElementById("form-level").value =
    user ? user.level || "" : "";
  document.getElementById("form-password").required = !user;
  document.getElementById("form-password").value = "";
  document.getElementById("password-hint").textContent = user
    ? "Laissez vide pour conserver le mot de passe actuel."
    : "Obligatoire pour un nouveau compte.";
  document.getElementById("user-dialog").showModal();
}

function closeUserDialog() {
  document.getElementById("user-dialog").close();
}

function openTaskDialog(task) {
  var students = adminData.users.filter(function (user) {
    return user.role === "student";
  });
  var teachers = adminData.users.filter(function (user) {
    return user.role === "teacher";
  });
  var studentSelect = document.getElementById("task-form-student");
  var teacherSelect = document.getElementById("task-form-teacher");
  studentSelect.innerHTML =
    '<option value="">Choisir un étudiant</option>' +
    students.map(function (student) {
      var name = [student.firstName, student.lastName]
        .filter(Boolean).join(" ");
      return '<option value="' + escapeHtml(student.apogee) + '">' +
        escapeHtml(name + " — " + student.apogee) + '</option>';
    }).join("");
  teacherSelect.innerHTML =
    '<option value="">Administration (sans professeur)</option>' +
    teachers.map(function (teacher) {
      return '<option value="' + escapeHtml(teacher.email) + '">' +
        escapeHtml([teacher.firstName, teacher.lastName]
          .filter(Boolean).join(" ") + " — " + teacher.email) +
      '</option>';
    }).join("");

  document.getElementById("task-form").reset();
  document.getElementById("task-dialog-message").textContent = "";
  document.getElementById("task-form-id").value =
    task ? task.id : "";
  document.getElementById("task-dialog-title").textContent =
    task ? "Modifier une tâche" : "Ajouter une tâche";
  document.getElementById("task-form-title").value =
    task ? task.title || "" : "";
  document.getElementById("task-form-description").value =
    task ? task.description || "" : "";
  document.getElementById("task-form-student").value =
    task ? task.studentApogee || "" : "";
  document.getElementById("task-form-teacher").value =
    task && teachers.some(function (teacher) {
      return teacher.email === task.teacher;
    }) ? task.teacher : "";
  document.getElementById("task-form-deadline").value =
    task ? task.deadline || "" : "";
  document.getElementById("task-form-status").value =
    task ? task.status || "To Do" : "To Do";
  document.getElementById("task-dialog").showModal();
}

function closeTaskDialog() {
  document.getElementById("task-dialog").close();
}

async function saveTask(event) {
  event.preventDefault();
  var taskId = document.getElementById("task-form-id").value;
  var data = {
    title: document.getElementById("task-form-title").value.trim(),
    description: document.getElementById("task-form-description").value.trim(),
    studentApogee: document.getElementById("task-form-student").value,
    teacher: document.getElementById("task-form-teacher").value,
    deadline: document.getElementById("task-form-deadline").value,
    status: document.getElementById("task-form-status").value
  };
  var button = document.getElementById("save-task-button");
  button.disabled = true;

  try {
    var result = await adminRequest(
      taskId ? "/api/admin/tasks/" + Number(taskId) : "/api/admin/tasks",
      {
        method: taskId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      }
    );
    closeTaskDialog();
    var refreshed = await loadAdminData();
    showAdminMessage(
      refreshed ? result.message : result.message + " Actualisation impossible.",
      refreshed ? "success" : "error"
    );
  } catch (error) {
    showAdminMessage(error.message, "error", "task-dialog-message");
  } finally {
    button.disabled = false;
  }
}

async function saveUser(event) {
  event.preventDefault();
  var originalEmail = document.getElementById("original-email").value;
  var data = {
    firstName: document.getElementById("form-first-name").value.trim(),
    lastName: document.getElementById("form-last-name").value.trim(),
    email: document.getElementById("form-email").value.trim(),
    apogee: document.getElementById("form-apogee").value.trim(),
    role: document.getElementById("form-role").value,
    school: document.getElementById("form-school").value.trim(),
    program: document.getElementById("form-program").value.trim(),
    level: document.getElementById("form-level").value.trim(),
    password: document.getElementById("form-password").value
  };
  var button = document.getElementById("save-user-button");
  button.disabled = true;

  try {
    var url = originalEmail
      ? "/api/admin/users/" + encodeURIComponent(originalEmail)
      : "/api/admin/users";
    var result = await adminRequest(url, {
      method: originalEmail ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    closeUserDialog();
    var refreshed = await loadAdminData();
    showAdminMessage(
      refreshed ? result.message : result.message + " Actualisation impossible.",
      refreshed ? "success" : "error"
    );
  } catch (error) {
    showAdminMessage(error.message, "error", "dialog-message");
  } finally {
    button.disabled = false;
  }
}

async function handleTableClick(event) {
  var button = event.target.closest("button[data-action]");
  if (!button) return;
  if (button.dataset.action === "edit-user") {
    var user = adminData.users.find(function (item) {
      return item.email === button.dataset.email;
    });
    if (user) openUserDialog(user);
    return;
  }
  if (button.dataset.action === "edit-task") {
    var task = adminData.tasks.find(function (item) {
      return Number(item.id) === Number(button.dataset.id);
    });
    if (task) openTaskDialog(task);
    return;
  }
  if (button.dataset.action === "delete-user") {
    var email = button.dataset.email;
    if (!confirm("Supprimer le compte " + email + " ?")) return;
    try {
      var result = await adminRequest(
        "/api/admin/users/" + encodeURIComponent(email),
        { method: "DELETE" }
      );
      var refreshed = await loadAdminData();
      showAdminMessage(
        refreshed ? result.message : result.message + " Actualisation impossible.",
        refreshed ? "success" : "error"
      );
    } catch (error) {
      showAdminMessage(error.message, "error");
    }
  }
  if (button.dataset.action === "delete-task") {
    var id = Number(button.dataset.id);
    if (!confirm("Supprimer définitivement cette tâche ?")) return;
    try {
      var deleted = await adminRequest("/api/admin/tasks/" + id, {
        method: "DELETE"
      });
      var refreshed = await loadAdminData();
      showAdminMessage(
        refreshed ? deleted.message : deleted.message + " Actualisation impossible.",
        refreshed ? "success" : "error"
      );
    } catch (error) {
      showAdminMessage(error.message, "error");
    }
  }
}

async function handleStatusChange(event) {
  var select = event.target;
  if (!select.matches('select[data-action="task-status"]')) return;
  var taskId = Number(select.dataset.id);
  var previous = adminData.tasks.find(function (task) {
    return Number(task.id) === taskId;
  });
  var oldStatus = previous ? previous.status : "To Do";
  select.disabled = true;
  try {
    var result = await adminRequest("/api/admin/tasks/" + taskId, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: select.value })
    });
    var refreshed = await loadAdminData();
    showAdminMessage(
      refreshed ? result.message : result.message + " Actualisation impossible.",
      refreshed ? "success" : "error"
    );
  } catch (error) {
    select.value = oldStatus;
    showAdminMessage(error.message, "error");
  } finally {
    select.disabled = false;
  }
}

document.querySelectorAll(".admin-nav button").forEach(function (button) {
  button.addEventListener("click", function () {
    switchSection(button.dataset.section);
  });
});
document.getElementById("refresh-button").addEventListener("click", loadAdminData);
document.getElementById("user-search").addEventListener("input", renderUsers);
document.getElementById("user-role-filter").addEventListener("change", renderUsers);
document.getElementById("task-search").addEventListener("input", renderTasks);
document.getElementById("task-status-filter").addEventListener("change", renderTasks);
document.getElementById("add-user-button").addEventListener("click", function () {
  openUserDialog(null);
});
document.getElementById("add-task-button").addEventListener("click", function () {
  openTaskDialog(null);
});
document.getElementById("close-dialog").addEventListener("click", closeUserDialog);
document.getElementById("cancel-dialog").addEventListener("click", closeUserDialog);
document.getElementById("close-task-dialog").addEventListener("click", closeTaskDialog);
document.getElementById("cancel-task-dialog").addEventListener("click", closeTaskDialog);
document.getElementById("user-form").addEventListener("submit", saveUser);
document.getElementById("task-form").addEventListener("submit", saveTask);
document.getElementById("users-table").addEventListener("click", handleTableClick);
document.getElementById("tasks-table").addEventListener("click", handleTableClick);
document.getElementById("tasks-table").addEventListener("change", handleStatusChange);
window.addEventListener("resize", function () {
  if (adminData.stats) {
    drawStatusChart(adminData.stats.statuses);
    drawPeopleChart(adminData.stats.students, adminData.stats.teachers);
    drawTrendChart(adminData.stats.taskTrend || []);
  }
});

loadAdminData();
