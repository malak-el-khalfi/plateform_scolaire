// Affiche un message sous le formulaire (ou une alerte si la zone est absente)
function showMessage(text) {
  var zone = document.getElementById("error");
  if (zone) {
    zone.textContent = text;
  } else {
    alert(text);
  }
}

// TAS-4 : créer un compte
async function register() {
  var firstName = document.getElementById("first-name").value.trim();
  var lastName = document.getElementById("last-name").value.trim();
  var apogee = document.getElementById("apogee").value.trim();
  var school = document.getElementById("school").value.trim();
  var program = document.getElementById("program").value.trim();
  var level = document.getElementById("level").value.trim();
  var email = document.getElementById("email").value.trim();
  var password = document.getElementById("password").value;
  showMessage("");

  if (firstName === "" || lastName === "" || email === "" || password === "") {
    showMessage("Le prénom, le nom, le code Apogée, l'école, la filière, le niveau, l'e-mail et le mot de passe sont obligatoires.");
    return;
  }

  try {
    var response = await fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ firstName: firstName, lastName: lastName, apogee: apogee, school: school, program: program, level: level, email: email, password: password })
    });
    var result = await response.json();
    if (!response.ok) return showMessage(result.message || "Une erreur est survenue.");
    localStorage.setItem("profile:" + email, JSON.stringify({ firstName: firstName, lastName: lastName, apogee: apogee, school: school, program: program, level: level }));
    window.location.href = "index.html";
  } catch (e) { showMessage("Lance le site avec Flask : py app.py"); }
}

// TAS-5 : se connecter
async function login() {
  var email = document.getElementById("email").value.trim();
  var password = document.getElementById("password").value;
  showMessage("");

  try {
    var response = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email, password: password })
    });
    var result = await response.json();
    if (!response.ok) return showMessage(result.message || "Identifiants incorrects.");
    localStorage.setItem("currentUser", email);
    localStorage.setItem("profile:" + email, JSON.stringify(result.profile || {}));
    window.location.href = "tasks.html";
  } catch (e) { showMessage("Lance le site avec Flask : py app.py"); }
}

// TAS-5 : se déconnecter
function logout() {
  localStorage.removeItem("currentUser");
  window.location.href = "index.html";
}
