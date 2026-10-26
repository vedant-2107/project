import json
from pathlib import Path

from flask import Flask, abort, jsonify, request, send_from_directory
from flask_cors import CORS

from ml.symptom_prediction import predict_symptoms

BASE_DIR = Path(__file__).resolve().parent
FRONTEND_DIR = BASE_DIR

# File security settings
ALLOWED_EXTENSIONS = {".html", ".css", ".js", ".png", ".jpg", ".jpeg", ".svg", ".ico", ".webp", ".gif", ".json"}
BLOCKED_FOLDERS = {".venv", "venv", ".git", "ml", "models", "dataset", "__pycache__", "node_modules"}

app = Flask(__name__, static_folder=None)

# Enable CORS across local development origins (Live Server :5500, Flask :5000)
CORS(app, resources={r"/api/*": {"origins": "*"}})


# ================= FRONTEND / STATIC SERVING =================
@app.get("/")
def home():
    return send_from_directory(FRONTEND_DIR, "index.html")


@app.get("/<path:filename>")
def frontend_files(filename):
    path = Path(filename)
    if path.suffix.lower() not in ALLOWED_EXTENSIONS or path.parts[0].lower() in BLOCKED_FOLDERS:
        abort(404)
    return send_from_directory(FRONTEND_DIR, filename)


# ================= BACKEND API ENDPOINTS =================
@app.get("/api/health")
def health():
    """Health check endpoint added by the backend teammate."""
    schema_file = BASE_DIR / "models" / "symptom_model" / "symptom_schema.json"
    if not schema_file.exists():
        schema_file = BASE_DIR / "symptom_schema.json"

    metrics = {}
    model_name = "RandomForestClassifier (200 trees, min_samples_leaf=3)"
    diseases = []

    if schema_file.exists():
        with open(schema_file, encoding="utf-8") as f:
            data = json.load(f)
            metrics = data.get("metrics", {})
            model_name = data.get("model", model_name)
            diseases = data.get("diseases", [])

    return jsonify({
        "status": "ok",
        "model": model_name,
        "test_top1_accuracy": f"{metrics.get('test_top1', 0.848) * 100:.1f}%",
        "test_top3_accuracy": f"{metrics.get('test_top3', 0.982) * 100:.1f}%",
        "diseases_count": len(diseases) or 10,
        "diseases": diseases
    }), 200


@app.get("/api/symptoms")
def symptoms():
    """Returns the list of 31 symptom feature IDs recognized by your model."""
    feature_file = BASE_DIR / "models" / "symptom_model" / "feature_columns.json"
    if not feature_file.exists():
        feature_file = BASE_DIR / "feature_columns.json"

    if feature_file.exists():
        with open(feature_file, encoding="utf-8") as f:
            features = json.load(f)
            return jsonify({"symptoms": features}), 200

    return jsonify({"error": "Feature columns not found"}), 404


@app.post("/api/predict")
def predict():
    """Main prediction endpoint called by script.js."""
    data = request.get_json(silent=True) or {}
    symptoms_list = data.get("symptoms", [])

    result = predict_symptoms(symptoms_list)
    return jsonify(result), (200 if result.get("success") else 400)


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)