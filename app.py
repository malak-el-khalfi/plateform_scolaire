
import json
from pathlib import Path
from flask import Flask, jsonify, request, send_from_directory

BASE_DIR = Path(__file__).resolve().parent
USERS_FILE = BASE_DIR / "users.json"
TASKS_FILE = BASE_DIR / "tasks.json"

app = Flask(__name__, static_folder=None)


def read_json(path):
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (OSError, json.JSONDecodeError):
        return []


def save_json(path, data):
    path.write_text(
        json.dumps(data, indent=2, ensure_ascii=False),
        encoding="utf-8"
    )


def read_users():
    return read_json(USERS_FILE)


def read_tasks():
    return read_json(TASKS_FILE)


def get_user(email):
    return next(
        (u for u in read_users()
         if isinstance(u, dict) and u.get("email") == email),
        None
    )


def is_teacher(email):
    user = get_user(email)
    return user is not None and user.get("role", "student") == "teacher"


@app.get("/")
def home():
    return send_from_directory(BASE_DIR, "index.html")


@app.get("/<path:filename>")
def files(filename):
    if filename in {"users.json", "tasks.json", "app.py", "server.js"}:
        return "Accès interdit", 403
    return send_from_directory(BASE_DIR, filename)


@app.post("/api/register")
def register():
    data = request.get_json(silent=True) or {}
    fields = ["firstName", "lastName", "apogee", "school",
              "program", "level", "email", "password"]

    if not all(str(data.get(k, "")).strip() for k in fields):
        return jsonify(ok=False, message="Tous les champs sont obligatoires."), 400

    users = read_users()
    email = data["email"].strip()
    apogee = data["apogee"].strip()

    if any(u.get("email") == email for u in users):
        return jsonify(ok=False, message="Cet e-mail est déjà utilisé."), 400
    if any(u.get("apogee") == apogee for u in users):
        return jsonify(ok=False, message="Ce code Apogée est déjà utilisé."), 400

    data["email"] = email
    data["apogee"] = apogee
    data["role"] = "student"
    users.append({k: data[k] for k in fields} | {"role": "student"})
    save_json(USERS_FILE, users)
    return jsonify(ok=True)


@app.post("/api/login")
def login():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip()
    password = str(data.get("password", ""))

    user = get_user(email)
    if not user:
        return jsonify(ok=False, message="Aucun compte avec cet e-mail."), 401
    if user.get("password") != password:
        return jsonify(ok=False, message="Mot de passe incorrect."), 401

    profile = {
        key: user.get(key, "")
        for key in ("firstName", "lastName", "apogee", "school",
                    "program", "level")
    }
    profile["role"] = user.get("role", "student")
    return jsonify(ok=True, profile=profile)


# Liste des étudiants disponibles pour l'affectation
@app.get("/api/students")
def students():
    teacher_email = request.args.get("teacher", "")
    if not is_teacher(teacher_email):
        return jsonify(ok=False, message="Accès professeur refusé."), 403

    result = []
    for user in read_users():
        if isinstance(user, dict) and user.get("role", "student") == "student":
            result.append({
                "firstName": user.get("firstName", ""),
                "lastName": user.get("lastName", ""),
                "apogee": user.get("apogee", ""),
                "email": user.get("email", "")
            })
    return jsonify(ok=True, students=result)


# Liste des tâches : professeur voit tout, étudiant voit ses tâches
@app.get("/api/tasks")
def list_tasks():
    email = request.args.get("email", "")
    user = get_user(email)
    if not user:
        return jsonify(ok=False, message="Utilisateur introuvable."), 401

    tasks = read_tasks()
    if user.get("role", "student") == "teacher":
        return jsonify(ok=True, tasks=tasks)

    apogee = user.get("apogee", "")
    own_tasks = [t for t in tasks if t.get("studentApogee") == apogee]
    return jsonify(ok=True, tasks=own_tasks)


# Création d'une tâche par le professeur
@app.post("/api/tasks")
def create_task():
    data = request.get_json(silent=True) or {}
    teacher = data.get("teacher", "")
    if not is_teacher(teacher):
        return jsonify(ok=False, message="Accès professeur refusé."), 403

    title = str(data.get("title", "")).strip()
    apogee = str(data.get("studentApogee", "")).strip()
    if not title or not apogee:
        return jsonify(ok=False, message="Titre et étudiant obligatoires."), 400

    student = next(
        (u for u in read_users()
         if u.get("apogee") == apogee
         and u.get("role", "student") == "student"),
        None
    )
    if not student:
        return jsonify(ok=False, message="Étudiant introuvable."), 404

    tasks = read_tasks()
    task = {
        "id": max([t.get("id", 0) for t in tasks] + [0]) + 1,
        "title": title,
        "description": str(data.get("description", "")).strip(),
        "deadline": str(data.get("deadline", "")),
        "studentApogee": apogee,
        "studentName": student.get("firstName", "") + " " + student.get("lastName", ""),
        "teacher": teacher,
        "done": False
    }
    tasks.append(task)
    save_json(TASKS_FILE, tasks)
    return jsonify(ok=True, task=task), 201


# Modification d'une tâche
@app.put("/api/tasks/<int:task_id>")
def update_task(task_id):
    data = request.get_json(silent=True) or {}
    teacher = data.get("teacher", "")
    if not is_teacher(teacher):
        return jsonify(ok=False, message="Accès professeur refusé."), 403

    tasks = read_tasks()
    task = next((t for t in tasks if t.get("id") == task_id), None)
    if not task or task.get("teacher") != teacher:
        return jsonify(ok=False, message="Tâche introuvable."), 404

    task["title"] = str(data.get("title", task["title"])).strip()
    task["description"] = str(data.get("description", task["description"])).strip()
    task["deadline"] = str(data.get("deadline", task["deadline"]))
    save_json(TASKS_FILE, tasks)
    return jsonify(ok=True)


# Suppression d'une tâche
@app.delete("/api/tasks/<int:task_id>")
def delete_task(task_id):
    data = request.get_json(silent=True) or {}
    teacher = data.get("teacher", "")
    if not is_teacher(teacher):
        return jsonify(ok=False, message="Accès professeur refusé."), 403

    tasks = read_tasks()
    remaining = [
        t for t in tasks
        if not (t.get("id") == task_id and t.get("teacher") == teacher)
    ]
    if len(remaining) == len(tasks):
        return jsonify(ok=False, message="Tâche introuvable."), 404

    save_json(TASKS_FILE, remaining)
    return jsonify(ok=True)


# L'étudiant met à jour sa progression
@app.put("/api/tasks/<int:task_id>/progress")
def update_progress(task_id):
    data = request.get_json(silent=True) or {}
    email = data.get("email", "")
    user = get_user(email)
    if not user or user.get("role", "student") != "student":
        return jsonify(ok=False, message="Accès refusé."), 403

    tasks = read_tasks()
    task = next(
        (t for t in tasks
         if t.get("id") == task_id
         and t.get("studentApogee") == user.get("apogee")),
        None
    )
    if not task:
        return jsonify(ok=False, message="Tâche introuvable."), 404

    task["done"] = bool(data.get("done", False))
    save_json(TASKS_FILE, tasks)
    return jsonify(ok=True)


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=3000, debug=False)
