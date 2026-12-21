// Serveur simple : sert les pages + lit/écrit data/users.json
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = 3000;
const USERS_FILE = path.join(__dirname, "users.json");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript"
};

// Lit le fichier JSON à chaque appel
function readUsers() {
  try {
    return JSON.parse(fs.readFileSync(USERS_FILE, "utf8"));
  } catch (e) {
    return [];
  }
}

function saveUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

function send(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

function handleApi(req, res) {
  let body = "";
  req.on("data", function (chunk) { body += chunk; });
  req.on("end", function () {
    let data = {};
    try { data = JSON.parse(body); } catch (e) {}
    const email = (data.email || "").trim();
    const password = data.password || "";
    const users = readUsers(); // vérification dans le fichier

    if (req.url === "/api/register") {
      if (email === "" || password === "") {
        return send(res, 400, { ok: false, message: "L'e-mail et le mot de passe sont obligatoires." });
      }
      for (let i = 0; i < users.length; i++) {
        if (users[i].email === email) {
          return send(res, 400, { ok: false, message: "Cet e-mail est déjà utilisé." });
        }
      }
      users.push({ email: email, password: password });
      saveUsers(users);
      return send(res, 200, { ok: true });
    }

    if (req.url === "/api/login") {
      for (let i = 0; i < users.length; i++) {
        if (users[i].email === email) {
          if (users[i].password === password) {
            return send(res, 200, { ok: true });
          }
          return send(res, 401, { ok: false, message: "Mot de passe incorrect." });
        }
      }
      return send(res, 401, { ok: false, message: "Aucun compte avec cet e-mail." });
    }

    send(res, 404, { ok: false, message: "Introuvable." });
  });
}

function handleFile(req, res) {
  let url = decodeURIComponent(req.url.split("?")[0]);
  if (url === "/") url = "/index.html";

  // On ne montre pas le fichier des utilisateurs ni le serveur
  if (url.startsWith("/data") || url === "/server.js") {
    res.writeHead(403);
    return res.end("Accès interdit");
  }

  const file = path.resolve(__dirname, "." + url);
  if (!file.startsWith(__dirname)) {
    res.writeHead(403);
    return res.end("Accès interdit");
  }

  fs.readFile(file, function (err, content) {
    if (err) {
      res.writeHead(404);
      return res.end("Page introuvable");
    }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "text/plain" });
    res.end(content);
  });
}

http.createServer(function (req, res) {
  if (req.method === "POST" && req.url.startsWith("/api/")) {
    handleApi(req, res);
  } else {
    handleFile(req, res);
  }
}).listen(PORT, function () {
  console.log("Ouvre http://localhost:" + PORT);
});
