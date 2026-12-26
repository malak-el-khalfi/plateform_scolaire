// Affiche un message sous le formulaire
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

  if (
    firstName === "" ||
    lastName === "" ||
    apogee === "" ||
    school === "" ||
    program === "" ||
    level === "" ||
    email === "" ||
    password === ""
  ) {
    showMessage(
      "Tous les champs sont obligatoires."
    );
    return;
  }

  try {
    var response = await fetch("/api/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        firstName: firstName,
        lastName: lastName,
        apogee: apogee,
        school: school,
        program: program,
        level: level,
        email: email,
        password: password
      })
    });

    var result = await response.json();

    if (!response.ok) {
      showMessage(result.message || "Une erreur est survenue.");
      return;
    }

    localStorage.setItem(
      "profile:" + email,
      JSON.stringify({
        firstName: firstName,
        lastName: lastName,
        apogee: apogee,
        school: school,
        program: program,
        level: level,
        role: "student"
      })
    );

    window.location.href = "index.html";

  } catch (e) {
    showMessage("Lance le site avec Flask : py app.py");
  }
}


// TAS-5 : se connecter
async function login() {
  var email = document.getElementById("email").value.trim();
  var password = document.getElementById("password").value;

  showMessage("");

  if (email === "" || password === "") {
    showMessage("Veuillez saisir votre e-mail et votre mot de passe.");
    return;
  }

  try {
    var response = await fetch("/api/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email: email,
        password: password
      })
    });

    var result = await response.json();

    if (!response.ok) {
      showMessage(result.message || "Identifiants incorrects.");
      return;
    }

    // Récupérer le profil et le rôle
    var profile = result.profile || {};
    var role = profile.role || "student";

    // Enregistrer les informations de connexion
    localStorage.setItem("currentUser", email);

    localStorage.setItem(
      "profile:" + email,
      JSON.stringify(profile)
    );

    // Redirection selon le rôle
    if (role === "admin") {
      window.location.href = "admin.html";
    } else if (role === "teacher") {
      window.location.href = "professor.html";
    } else {
      window.location.href = "tasks.html";
    }

  } catch (e) {
    showMessage("Lance le site avec Flask : py app.py");
  }
}


// TAS-5 : se déconnecter
async function logout() {
  try {
    await fetch("/api/logout", { method: "POST" });
  } finally {
    localStorage.removeItem("currentUser");
    window.location.href = "index.html";
  }
}