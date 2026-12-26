
import json
import os
import secrets
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from flask import Flask, jsonify, request, send_from_directory, session
from werkzeug.security import check_password_hash, generate_password_hash

BASE_DIR = Path(__file__).resolve().parent
USERS_FILE = BASE_DIR / "users.json"
TASKS_FILE = BASE_DIR / "tasks.json"

app = Flask(__name__, static_folder=None)
app.secret_key = os.environ.get("FLASK_SECRET_KEY") or secrets.token_hex(32)
app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.environ.get(
        "FLASK_COOKIE_SECURE", ""
    ).lower() == "true"
)

VALID_STATUSES = ["To Do", "In Progress", "Done"]


# =====================================================
# Gestion des fichiers JSON
# =====================================================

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
        (
            u for u in read_users()
            if isinstance(u, dict) and u.get("email") == email
        ),
        None
    )


def get_admin_session_user():
    email = session.get("email")
    user = get_user(email) if email else None
    if user and user.get("role") == "admin":
        return user
    return None


def authenticated_user(email, allowed_roles=None):
    session_email = session.get("email")
    user = get_user(session_email) if session_email else None
    if not user or user.get("email") != email:
        return None
    if allowed_roles and user.get("role", "student") not in allowed_roles:
        return None
    return user


def admin_required():
    if not session.get("email"):
        return jsonify(ok=False, message="Connexion requise."), 401
    if not get_admin_session_user():
        return jsonify(ok=False, message="Accès administrateur refusé."), 403
    return None


def public_user(user):
    result = {
        key: user.get(key, "")
        for key in (
            "firstName", "lastName", "email", "apogee",
            "school", "program", "level"
        )
    }
    result["role"] = user.get("role", "student")
    return result


def password_matches(stored_password, supplied_password):
    stored_password = str(stored_password or "")
    if stored_password.startswith(("scrypt:", "pbkdf2:")):
        return check_password_hash(stored_password, supplied_password)
    return stored_password == supplied_password


def get_task_status(task):
    """
    Compatibilité avec les anciennes tâches
    qui utilisent uniquement le champ done.
    """
    status = task.get("status")

    if status in VALID_STATUSES:
        return status

    return "Done" if task.get("done", False) else "To Do"


def is_valid_deadline(value):
    if not value:
        return True
    if (
        len(value) != 10
        or value[4] != "-"
        or value[7] != "-"
        or not all("0" <= char <= "9" for char in value[:4] + value[5:7] + value[8:])
    ):
        return False
    try:
        date.fromisoformat(value)
    except ValueError:
        return False
    return True


def normalize_tasks(tasks):
    """
    Ajouter le champ status aux anciennes tâches.
    """
    for task in tasks:
        task["status"] = get_task_status(task)
        task["done"] = task["status"] == "Done"

    return tasks


def bootstrap_admin_from_env():
    email = os.environ.get("ADMIN_EMAIL", "").strip()
    password = os.environ.get("ADMIN_PASSWORD", "")
    if not email and not password:
        return
    if not email or not password:
        raise RuntimeError(
            "ADMIN_EMAIL et ADMIN_PASSWORD doivent être définis ensemble."
        )

    users = read_users()
    existing = next(
        (user for user in users
         if isinstance(user, dict) and user.get("email") == email),
        None
    )
    if existing:
        if existing.get("role") != "admin":
            raise RuntimeError(
                "ADMIN_EMAIL existe déjà sans le rôle admin. "
                "Choisissez une nouvelle adresse ou attribuez le rôle "
                "admin manuellement."
            )
        return

    users.append({
        "firstName": "Administrateur",
        "lastName": "Plateforme",
        "apogee": "",
        "school": "",
        "program": "",
        "level": "",
        "email": email,
        "password": generate_password_hash(password),
        "role": "admin"
    })
    save_json(USERS_FILE, users)


# =====================================================
# Pages HTML
# =====================================================

@app.get("/")
def home():
    return send_from_directory(BASE_DIR, "index.html")


@app.get("/<path:filename>")
def files(filename):
    if filename.lower() in {
        "users.json",
        "tasks.json",
        "app.py",
        "server.js"
    }:
        return "Accès interdit", 403
    if filename.lower() == "admin.html" and not get_admin_session_user():
        return "Accès administrateur refusé.", 403

    return send_from_directory(BASE_DIR, filename)


# =====================================================
# Inscription
# =====================================================

@app.post("/api/register")
def register():
    data = request.get_json(silent=True) or {}

    fields = [
        "firstName",
        "lastName",
        "apogee",
        "school",
        "program",
        "level",
        "email",
        "password"
    ]

    if not all(str(data.get(k, "")).strip() for k in fields):
        return jsonify(
            ok=False,
            message="Tous les champs sont obligatoires."
        ), 400

    users = read_users()

    email = data["email"].strip()
    apogee = data["apogee"].strip()

    if any(u.get("email") == email for u in users):
        return jsonify(
            ok=False,
            message="Cet e-mail est déjà utilisé."
        ), 400

    if any(u.get("apogee") == apogee for u in users):
        return jsonify(
            ok=False,
            message="Ce code Apogée est déjà utilisé."
        ), 400

    new_user = {
        k: data[k]
        for k in fields
    }
    new_user["password"] = generate_password_hash(new_user["password"])

    new_user["email"] = email
    new_user["apogee"] = apogee
    new_user["role"] = "student"

    users.append(new_user)
    save_json(USERS_FILE, users)

    return jsonify(ok=True), 201


# =====================================================
# Connexion
# =====================================================

@app.post("/api/login")
def login():
    data = request.get_json(silent=True) or {}

    email = str(data.get("email", "")).strip()
    password = str(data.get("password", ""))

    user = get_user(email)

    if not user:
        return jsonify(
            ok=False,
            message="Aucun compte avec cet e-mail."
        ), 401

    if not password_matches(user.get("password"), password):
        return jsonify(
            ok=False,
            message="Mot de passe incorrect."
        ), 401

    if not str(user.get("password", "")).startswith(
        ("scrypt:", "pbkdf2:")
    ):
        users = read_users()
        for stored_user in users:
            if (
                isinstance(stored_user, dict)
                and stored_user.get("email") == email
            ):
                stored_user["password"] = generate_password_hash(password)
                break
        save_json(USERS_FILE, users)

    profile = {
        key: user.get(key, "")
        for key in (
            "firstName",
            "lastName",
            "apogee",
            "school",
            "program",
            "level"
        )
    }

    profile["role"] = user.get("role", "student")
    session.clear()
    session["email"] = email

    return jsonify(
        ok=True,
        profile=profile
    )


@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


# =====================================================
# Liste des étudiants pour le professeur
# =====================================================

@app.get("/api/students")
def students():
    teacher_email = request.args.get("teacher", "")

    if not authenticated_user(teacher_email, ("teacher",)):
        return jsonify(
            ok=False,
            message="Accès professeur refusé."
        ), 403

    result = []

    for user in read_users():
        if (
            isinstance(user, dict)
            and user.get("role", "student") == "student"
        ):
            result.append({
                "firstName": user.get("firstName", ""),
                "lastName": user.get("lastName", ""),
                "apogee": user.get("apogee", ""),
                "email": user.get("email", "")
            })

    return jsonify(
        ok=True,
        students=result
    )


# =====================================================
# Consulter les tâches
# =====================================================

@app.get("/api/tasks")
def list_tasks():
    email = request.args.get("email", "")
    user = authenticated_user(email, ("student", "teacher"))

    if not user:
        return jsonify(
            ok=False,
            message="Utilisateur introuvable."
        ), 401

    tasks = normalize_tasks(read_tasks())

    # Le professeur consulte ses tâches créées
    if user.get("role") == "teacher":
        teacher_tasks = [
            task for task in tasks
            if task.get("createdBy") == email
            or task.get("teacher") == email
        ]

        return jsonify(
            ok=True,
            tasks=teacher_tasks
        )

    # L'étudiant consulte ses propres tâches
    apogee = user.get("apogee", "")

    student_tasks = [
        task for task in tasks
        if task.get("studentApogee") == apogee
    ]

    return jsonify(
        ok=True,
        tasks=student_tasks
    )


# =====================================================
# Créer une tâche
# =====================================================

@app.post("/api/tasks")
def create_task():
    data = request.get_json(silent=True) or {}

    title = str(data.get("title", "")).strip()
    description = str(data.get("description", "")).strip()
    deadline = str(data.get("deadline", "")).strip()

    if not title:
        return jsonify(
            ok=False,
            message="Le titre est obligatoire."
        ), 400
    if not is_valid_deadline(deadline):
        return jsonify(
            ok=False,
            message="Date limite invalide. Utilisez une date au format AAAA-MM-JJ."
        ), 400

    tasks = read_tasks()

    teacher = str(data.get("teacher", "")).strip()

    # Création par un professeur
    if authenticated_user(teacher, ("teacher",)):

        apogee = str(
            data.get("studentApogee", "")
        ).strip()

        if not apogee:
            return jsonify(
                ok=False,
                message="Choisissez un étudiant."
            ), 400

        student = next(
            (
                u for u in read_users()
                if u.get("apogee") == apogee
                and u.get("role", "student") == "student"
            ),
            None
        )

        if not student:
            return jsonify(
                ok=False,
                message="Étudiant introuvable."
            ), 404

        student_name = (
            student.get("firstName", "")
            + " "
            + student.get("lastName", "")
        )

        creator = teacher
        teacher_name = teacher

    # Création d'une tâche personnelle par un étudiant
    else:
        email = str(data.get("email", "")).strip()
        student = authenticated_user(email, ("student",))

        if (
            not student
            or student.get("role", "student") != "student"
        ):
            return jsonify(
                ok=False,
                message="Accès refusé."
            ), 403

        apogee = student.get("apogee", "")

        student_name = (
            student.get("firstName", "")
            + " "
            + student.get("lastName", "")
        )

        creator = email
        teacher_name = "Tâche personnelle"

    task = {
        "id": max(
            [t.get("id", 0) for t in tasks] + [0]
        ) + 1,
        "title": title,
        "description": description,
        "deadline": deadline,
        "studentApogee": apogee,
        "studentName": student_name,
        "teacher": teacher_name,
        "createdBy": creator,
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "status": "To Do",
        "done": False
    }

    tasks.append(task)
    save_json(TASKS_FILE, tasks)

    return jsonify(
        ok=True,
        message="Tâche créée avec succès.",
        task=task
    ), 201


# =====================================================
# Modifier une tâche (professeur)
# =====================================================

@app.put("/api/tasks/<int:task_id>")
def update_task(task_id):
    data = request.get_json(silent=True) or {}

    teacher = str(data.get("teacher", "")).strip()

    if not authenticated_user(teacher, ("teacher",)):
        return jsonify(
            ok=False,
            message="Accès professeur refusé."
        ), 403

    tasks = normalize_tasks(read_tasks())

    task = next(
        (
            t for t in tasks
            if int(t.get("id", 0)) == task_id
        ),
        None
    )

    if not task:
        return jsonify(
            ok=False,
            message="Tâche introuvable."
        ), 404

    if (
        task.get("createdBy") != teacher
        and task.get("teacher") != teacher
    ):
        return jsonify(
            ok=False,
            message="Vous ne pouvez pas modifier cette tâche."
        ), 403

    title = str(data.get("title", "")).strip()

    if not title:
        return jsonify(
            ok=False,
            message="Le titre est obligatoire."
        ), 400

    apogee = str(
        data.get("studentApogee", "")
    ).strip()

    student = next(
        (
            u for u in read_users()
            if u.get("apogee") == apogee
            and u.get("role", "student") == "student"
        ),
        None
    )

    if not student:
        return jsonify(
            ok=False,
            message="Étudiant introuvable."
        ), 404

    task["title"] = title
    task["description"] = str(
        data.get("description", "")
    ).strip()
    deadline = str(data.get("deadline", "")).strip()
    if not is_valid_deadline(deadline):
        return jsonify(
            ok=False,
            message="Date limite invalide. Utilisez une date au format AAAA-MM-JJ."
        ), 400
    task["deadline"] = deadline
    task["studentApogee"] = apogee

    task["studentName"] = (
        student.get("firstName", "")
        + " "
        + student.get("lastName", "")
    )

    # Conserver le statut actuel
    task["status"] = get_task_status(task)
    task["done"] = task["status"] == "Done"

    save_json(TASKS_FILE, tasks)

    return jsonify(
        ok=True,
        message="Tâche modifiée avec succès."
    )


# =====================================================
# Supprimer une tâche (professeur)
# =====================================================

@app.delete("/api/tasks/<int:task_id>")
def delete_task(task_id):
    data = request.get_json(silent=True) or {}
    teacher = str(data.get("teacher", "")).strip()

    if not authenticated_user(teacher, ("teacher",)):
        return jsonify(
            ok=False,
            message="Accès professeur refusé."
        ), 403

    tasks = read_tasks()

    task = next(
        (
            t for t in tasks
            if int(t.get("id", 0)) == task_id
        ),
        None
    )

    if not task:
        return jsonify(
            ok=False,
            message="Tâche introuvable."
        ), 404

    if (
        task.get("createdBy") != teacher
        and task.get("teacher") != teacher
    ):
        return jsonify(
            ok=False,
            message="Vous ne pouvez pas supprimer cette tâche."
        ), 403

    remaining = [
        t for t in tasks
        if int(t.get("id", 0)) != task_id
    ]

    save_json(TASKS_FILE, remaining)

    return jsonify(
        ok=True,
        message="Tâche supprimée avec succès."
    )


# =====================================================
# Modifier le statut d'une tâche (étudiant)
# =====================================================

@app.put("/api/tasks/<int:task_id>/progress")
def update_progress(task_id):
    data = request.get_json(silent=True) or {}

    email = str(data.get("email", "")).strip()
    user = authenticated_user(email, ("student", "teacher"))

    if not user:
        return jsonify(
            ok=False,
            message="Accès refusé."
        ), 403

    role = user.get("role", "student")

    if role not in ("student", "teacher"):
        return jsonify(
            ok=False,
            message="Accès refusé."
        ), 403

    status = str(data.get("status", "")).strip()

    # Compatibilité avec l'ancien code qui envoyait done
    if not status and "done" in data:
        status = "Done" if data["done"] else "To Do"

    if status not in VALID_STATUSES:
        return jsonify(
            ok=False,
            message="Statut invalide."
        ), 400

    tasks = normalize_tasks(read_tasks())

    if role == "student":
        task = next(
            (
                t for t in tasks
                if int(t.get("id", 0)) == task_id
                and t.get("studentApogee") == user.get("apogee")
            ),
            None
        )
    else:
        task = next(
            (
                t for t in tasks
                if int(t.get("id", 0)) == task_id
                and (
                    t.get("createdBy") == email
                    or t.get("teacher") == email
                )
            ),
            None
        )

    if not task:
        return jsonify(
            ok=False,
            message="Tâche introuvable."
        ), 404

    task["status"] = status
    task["done"] = status == "Done"

    save_json(TASKS_FILE, tasks)

    return jsonify(
        ok=True,
        message="Statut modifié avec succès.",
        status=status
    )


# =====================================================
# Administration
# =====================================================

@app.get("/api/admin/dashboard")
def admin_dashboard():
    denied = admin_required()
    if denied:
        return denied

    users = [user for user in read_users() if isinstance(user, dict)]
    tasks = normalize_tasks(
        [task for task in read_tasks() if isinstance(task, dict)]
    )
    student_count = sum(
        user.get("role", "student") == "student" for user in users
    )
    teacher_count = sum(user.get("role") == "teacher" for user in users)
    admin_count = sum(user.get("role") == "admin" for user in users)
    status_counts = {
        status: sum(get_task_status(task) == status for task in tasks)
        for status in VALID_STATUSES
    }

    today = datetime.now(timezone.utc).date()
    trend = []
    for offset in range(6, -1, -1):
        day = today - timedelta(days=offset)
        count = sum(
            str(task.get("createdAt", ""))[:10] == day.isoformat()
            for task in tasks
        )
        trend.append({"date": day.isoformat(), "count": count})

    return jsonify(
        ok=True,
        profile=public_user(get_admin_session_user()),
        stats={
            "students": student_count,
            "teachers": teacher_count,
            "admins": admin_count,
            "users": student_count + teacher_count,
            "tasks": len(tasks),
            "statuses": status_counts,
            "taskTrend": trend
        }
    )


@app.get("/api/admin/users")
def admin_users():
    denied = admin_required()
    if denied:
        return denied

    users = [
        public_user(user)
        for user in read_users()
        if isinstance(user, dict)
    ]
    return jsonify(ok=True, users=users)


def validate_admin_user(data, existing_email=None):
    fields = ("firstName", "lastName", "email", "role")
    values = {
        key: str(data.get(key, "")).strip()
        for key in (
            "firstName", "lastName", "apogee", "school",
            "program", "level", "email", "role"
        )
    }
    password = str(data.get("password", ""))
    if not all(values[key] for key in fields):
        return None, "Le prénom, le nom, l’e-mail et le rôle sont obligatoires."
    if "@" not in values["email"] or any(
        char.isspace() for char in values["email"]
    ):
        return None, "Adresse e-mail invalide."
    if values["role"] not in ("student", "teacher", "admin"):
        return None, "Rôle invalide."
    if values["role"] == "student" and not values["apogee"]:
        return None, "Le code Apogée est obligatoire pour un étudiant."
    if existing_email is None and not password:
        return None, "Le mot de passe est obligatoire."

    users = read_users()
    for user in users:
        if not isinstance(user, dict) or user.get("email") == existing_email:
            continue
        if user.get("email") == values["email"]:
            return None, "Cet e-mail est déjà utilisé."
        if (
            values["role"] == "student"
            and values["apogee"]
            and user.get("role", "student") == "student"
            and user.get("apogee") == values["apogee"]
        ):
            return None, "Ce code Apogée est déjà utilisé."

    return (values, password), None


@app.post("/api/admin/users")
def create_admin_user():
    denied = admin_required()
    if denied:
        return denied

    data = request.get_json(silent=True) or {}
    (values, password), error = validate_admin_user(data)
    if error:
        return jsonify(ok=False, message=error), 400

    user = dict(values)
    user["password"] = generate_password_hash(password)
    users = read_users()
    users.append(user)
    save_json(USERS_FILE, users)
    return jsonify(ok=True, message="Utilisateur ajouté.", user=public_user(user)), 201


@app.put("/api/admin/users/<path:email>")
def update_admin_user(email):
    denied = admin_required()
    if denied:
        return denied

    users = read_users()
    user = next(
        (item for item in users
         if isinstance(item, dict) and item.get("email") == email),
        None
    )
    if not user:
        return jsonify(ok=False, message="Utilisateur introuvable."), 404

    data = request.get_json(silent=True) or {}
    validated, error = validate_admin_user(data, existing_email=email)
    if error:
        return jsonify(ok=False, message=error), 400
    values, password = validated

    if user.get("role") == "admin" and values["role"] != "admin":
        if email == session.get("email"):
            return jsonify(
                ok=False,
                message="Vous ne pouvez pas retirer votre propre rôle administrateur."
            ), 409
        admin_count = sum(
            isinstance(item, dict) and item.get("role") == "admin"
            for item in users
        )
        if admin_count <= 1:
            return jsonify(
                ok=False,
                message="Impossible de retirer le rôle au dernier administrateur."
            ), 409

    old_apogee = user.get("apogee", "")
    old_role = user.get("role", "student")
    old_email = user.get("email", "")
    user.update(values)
    if session.get("email") == old_email:
        session["email"] = values["email"]
    if password:
        user["password"] = generate_password_hash(password)

    tasks = read_tasks()
    tasks_changed = False
    for task in tasks:
        if not isinstance(task, dict):
            continue
        if old_email and task.get("createdBy") == old_email:
            task["createdBy"] = values["email"]
            tasks_changed = True
        if old_email and task.get("teacher") == old_email:
            task["teacher"] = values["email"]
            tasks_changed = True
        if (
            old_role == "student"
            and values["role"] == "student"
            and old_apogee
            and task.get("studentApogee") == old_apogee
        ):
            task["studentApogee"] = values["apogee"]
            task["studentName"] = (
                values["firstName"] + " " + values["lastName"]
            ).strip()
            tasks_changed = True

    save_json(USERS_FILE, users)
    if tasks_changed:
        save_json(TASKS_FILE, tasks)
    return jsonify(
        ok=True,
        message="Utilisateur modifié.",
        user=public_user(user)
    )


@app.delete("/api/admin/users/<path:email>")
def delete_admin_user(email):
    denied = admin_required()
    if denied:
        return denied

    users = read_users()
    user = next(
        (item for item in users
         if isinstance(item, dict) and item.get("email") == email),
        None
    )
    if not user:
        return jsonify(ok=False, message="Utilisateur introuvable."), 404

    if email == session.get("email"):
        return jsonify(
            ok=False,
            message="Vous ne pouvez pas supprimer votre propre compte."
        ), 409

    if user.get("role") == "admin" and sum(
        isinstance(item, dict) and item.get("role") == "admin"
        for item in users
    ) <= 1:
        return jsonify(
            ok=False,
            message="Impossible de supprimer le dernier administrateur."
        ), 409

    save_json(
        USERS_FILE,
        [item for item in users if item is not user]
    )
    return jsonify(ok=True, message="Utilisateur supprimé.")


@app.get("/api/admin/tasks")
def admin_tasks():
    denied = admin_required()
    if denied:
        return denied

    tasks = normalize_tasks(
        [task for task in read_tasks() if isinstance(task, dict)]
    )
    result = []
    for task in tasks:
        safe_task = {
            key: task.get(key, "")
            for key in (
                "id", "title", "description", "deadline",
                "studentApogee", "studentName", "teacher",
                "createdBy", "createdAt"
            )
        }
        safe_task["status"] = get_task_status(task)
        safe_task["done"] = get_task_status(task) == "Done"
        result.append(safe_task)
    return jsonify(ok=True, tasks=result)


@app.post("/api/admin/tasks")
def create_admin_task():
    denied = admin_required()
    if denied:
        return denied

    data = request.get_json(silent=True) or {}
    title = str(data.get("title", "")).strip()
    student_apogee = str(data.get("studentApogee", "")).strip()
    deadline = str(data.get("deadline", "")).strip()
    status = str(data.get("status", "To Do")).strip()
    if not title or not student_apogee:
        return jsonify(
            ok=False,
            message="Le titre et l’étudiant sont obligatoires."
        ), 400
    if status not in VALID_STATUSES:
        return jsonify(ok=False, message="Statut invalide."), 400
    if not is_valid_deadline(deadline):
        return jsonify(
            ok=False,
            message="Date limite invalide. Utilisez une date au format AAAA-MM-JJ."
        ), 400

    users = [user for user in read_users() if isinstance(user, dict)]
    student = next(
        (
            user for user in users
            if user.get("role", "student") == "student"
            and user.get("apogee") == student_apogee
        ),
        None
    )
    if not student:
        return jsonify(ok=False, message="Étudiant introuvable."), 404

    teacher_email = str(data.get("teacher", "")).strip()
    teacher_name = "Administration"
    if teacher_email:
        teacher = next(
            (
                user for user in users
                if user.get("email") == teacher_email
                and user.get("role") == "teacher"
            ),
            None
        )
        if not teacher:
            return jsonify(ok=False, message="Professeur introuvable."), 404
        teacher_name = teacher_email

    tasks = read_tasks()
    task = {
        "id": max(
            [
                task.get("id", 0) for task in tasks
                if isinstance(task, dict)
            ] + [0]
        ) + 1,
        "title": title,
        "description": str(data.get("description", "")).strip(),
        "deadline": deadline,
        "studentApogee": student_apogee,
        "studentName": (
            student.get("firstName", "") + " " + student.get("lastName", "")
        ).strip(),
        "teacher": teacher_name,
        "createdBy": session["email"],
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "status": status,
        "done": status == "Done"
    }
    tasks.append(task)
    save_json(TASKS_FILE, tasks)
    return jsonify(
        ok=True,
        message="Tâche créée.",
        task=task
    ), 201


@app.put("/api/admin/tasks/<int:task_id>")
def update_admin_task(task_id):
    denied = admin_required()
    if denied:
        return denied

    tasks = read_tasks()
    normalize_tasks([task for task in tasks if isinstance(task, dict)])
    task = next(
        (
            item for item in tasks
            if isinstance(item, dict)
            and int(item.get("id", 0)) == task_id
        ),
        None
    )
    if not task:
        return jsonify(ok=False, message="Tâche introuvable."), 404

    data = request.get_json(silent=True) or {}
    title = str(data.get("title", task.get("title", ""))).strip()
    student_apogee = str(
        data.get("studentApogee", task.get("studentApogee", ""))
    ).strip()
    status = str(data.get("status", get_task_status(task))).strip()
    deadline = str(data.get("deadline", task.get("deadline", ""))).strip()
    if not title or not student_apogee:
        return jsonify(
            ok=False,
            message="Le titre et l’étudiant sont obligatoires."
        ), 400
    if status not in VALID_STATUSES:
        return jsonify(ok=False, message="Statut invalide."), 400
    if not is_valid_deadline(deadline):
        return jsonify(
            ok=False,
            message="Date limite invalide. Utilisez une date au format AAAA-MM-JJ."
        ), 400

    student = next(
        (
            user for user in read_users()
            if isinstance(user, dict)
            and user.get("role", "student") == "student"
            and user.get("apogee") == student_apogee
        ),
        None
    )
    if not student:
        return jsonify(ok=False, message="Étudiant introuvable."), 404

    if "teacher" in data:
        teacher_email = str(data.get("teacher", "")).strip()
        if teacher_email:
            teacher = next(
                (
                    user for user in read_users()
                    if isinstance(user, dict)
                    and user.get("role") == "teacher"
                    and user.get("email") == teacher_email
                ),
                None
            )
            if not teacher:
                return jsonify(
                    ok=False,
                    message="Professeur introuvable."
                ), 404
            task["teacher"] = teacher_email
        else:
            task["teacher"] = "Administration"

    task["title"] = title
    task["description"] = str(
        data.get("description", task.get("description", ""))
    ).strip()
    task["deadline"] = deadline
    task["studentApogee"] = student_apogee
    task["studentName"] = (
        student.get("firstName", "") + " " + student.get("lastName", "")
    ).strip()
    task["status"] = status
    task["done"] = status == "Done"
    save_json(TASKS_FILE, tasks)
    return jsonify(ok=True, message="Tâche modifiée.")


@app.delete("/api/admin/tasks/<int:task_id>")
def delete_admin_task(task_id):
    denied = admin_required()
    if denied:
        return denied

    tasks = read_tasks()
    task = next(
        (item for item in tasks
         if isinstance(item, dict) and int(item.get("id", 0)) == task_id),
        None
    )
    if not task:
        return jsonify(ok=False, message="Tâche introuvable."), 404

    save_json(
        TASKS_FILE,
        [
            item for item in tasks
            if not (
                isinstance(item, dict)
                and int(item.get("id", 0)) == task_id
            )
        ]
    )
    return jsonify(ok=True, message="Tâche supprimée.")


# =====================================================
# Lancement du serveur
# =====================================================

if __name__ == "__main__":
    bootstrap_admin_from_env()
    app.run(
        host="127.0.0.1",
        port=3000,
        debug=False
    )
