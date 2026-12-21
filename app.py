import json
from pathlib import Path

from flask import Flask, jsonify, request, send_from_directory

BASE_DIR = Path(__file__).resolve().parent
USERS_FILE = BASE_DIR / "users.json"
app = Flask(__name__, static_folder=None)


def read_users():
    try:
        data = json.loads(USERS_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (OSError, json.JSONDecodeError):
        return []


def save_users(users):
    USERS_FILE.write_text(json.dumps(users, indent=2, ensure_ascii=False), encoding="utf-8")


@app.get("/")
def home():
    return send_from_directory(BASE_DIR, "index.html")


@app.get("/<path:filename>")
def files(filename):
    if filename in {"users.json", "app.py", "server.js"}:
        return "Accès interdit", 403
    return send_from_directory(BASE_DIR, filename)


@app.post("/api/register")
def register():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip()
    password = str(data.get("password", ""))
    first_name = str(data.get("firstName", "")).strip()
    last_name = str(data.get("lastName", "")).strip()
    apogee = str(data.get("apogee", "")).strip()
    school = str(data.get("school", "")).strip()
    program = str(data.get("program", "")).strip()
    level = str(data.get("level", "")).strip()
    if not all([first_name, last_name, apogee, school, program, level, email, password]):
        return jsonify(ok=False, message="Tous les champs sont obligatoires."), 400
    users = read_users()
    if any(user.get("email") == email for user in users if isinstance(user, dict)):
        return jsonify(ok=False, message="Cet e-mail est déjà utilisé."), 400
    if any(user.get("apogee") == apogee for user in users if isinstance(user, dict)):
        return jsonify(ok=False, message="Ce code Apogée est déjà utilisé."), 400
    users.append({"firstName": first_name, "lastName": last_name, "apogee": apogee, "school": school, "program": program, "level": level, "email": email, "password": password})
    save_users(users)
    return jsonify(ok=True)


@app.post("/api/login")
def login():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip()
    password = str(data.get("password", ""))
    for user in read_users():
        if isinstance(user, dict) and user.get("email") == email:
            if user.get("password") == password:
                profile = {key: user.get(key, "") for key in ("firstName", "lastName", "apogee", "school", "program", "level")}
                return jsonify(ok=True, profile=profile)
            return jsonify(ok=False, message="Mot de passe incorrect."), 401
    return jsonify(ok=False, message="Aucun compte avec cet e-mail."), 401


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=3000, debug=False)
