"""
ml/symptom_prediction.py

Loads the model saved by train_symptom_model.py and predicts a tomato disease
from the symptoms a user ticked.

The result is shaped for the TomatoGuard AI frontend (script.js), which reads:
    { date, selectedSymptoms: [ids], matches: [{ name, percent, matchedCount }] }
so a backend can return this dictionary as JSON and the frontend works unchanged.

Usage from the backend:
    from ml.symptom_prediction import predict_symptoms
    result = predict_symptoms(["concentric_rings", "yellow_halo", "lower_leaves_affected"])

Quick test from the project root:
    python ml/symptom_prediction.py
"""
import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parent.parent
MODEL_DIR = PROJECT_ROOT / "models" / "symptom_model"
DATASET_DIR = PROJECT_ROOT / "dataset" / "symptoms"

TOP_N = 3                 # same as TOP_RESULTS in script.js
MIN_SYMPTOMS = 2          # same as MIN_SYMPTOMS in script.js
GOOD_MATCH_LEVEL = 0.3    # same as GOOD_MATCH_LEVEL in script.js

_model = None
_class_names = None
_feature_columns = None
_knowledge = None
_low_confidence_threshold = 0.40


def _load_artifacts():
    """Load the model and its files once, then reuse them on later calls."""
    global _model, _class_names, _feature_columns, _knowledge, _low_confidence_threshold
    if _model is not None:
        return

    model_path = MODEL_DIR / "symptom_model.joblib"
    if not model_path.exists():
        raise FileNotFoundError(
            f"Model file not found: {model_path}. Run ml/train_symptom_model.py first."
        )

    # The knowledge table is stored next to the model; fall back to the dataset folder.
    knowledge_path = MODEL_DIR / "symptom_knowledge_table.csv"
    if not knowledge_path.exists():
        knowledge_path = DATASET_DIR / "symptom_knowledge_table.csv"
    if not knowledge_path.exists():
        knowledge_path = DATASET_DIR.parent / "symptom_knowledge_table.csv"
    if not knowledge_path.exists():
        raise FileNotFoundError(
            "symptom_knowledge_table.csv not found. Run ml/train_symptom_model.py first."
        )

    model = joblib.load(model_path)

    with open(MODEL_DIR / "class_names.json", encoding="utf-8") as f:
        class_names = json.load(f)
    with open(MODEL_DIR / "feature_columns.json", encoding="utf-8") as f:
        feature_columns = json.load(f)
    with open(MODEL_DIR / "symptom_schema.json", encoding="utf-8") as f:
        threshold = json.load(f)["low_confidence_threshold"]

    _knowledge = pd.read_csv(knowledge_path, index_col=0)
    _class_names = class_names
    _feature_columns = feature_columns
    _low_confidence_threshold = threshold
    _model = model          # set last, so a half-loaded state is never used


def _error(message, **extra):
    result = {"success": False, "error": message}
    result.update(extra)
    return result


def predict_symptoms(selected_symptoms):
    """
    selected_symptoms: list of symptom ids the user ticked, e.g. ["yellow_halo", "yellowing"].

    On success returns:
        {
          "success": True,
          "date": "2026-10-22T10:30:00+00:00",
          "selectedSymptoms": [...],
          "matches": [{"name": "Early Blight", "percent": 63.5, "matchedCount": 3}, ...],  # best first, 3 items
          "predicted_disease": "Early Blight",
          "confidence": 0.635,          # 0 to 1
          "low_confidence": False,
          "message": "..."
        }
    On bad input or a missing model:
        {"success": False, "error": "..."}
    """
    try:
        _load_artifacts()
    except (FileNotFoundError, OSError, ValueError, KeyError) as problem:
        return _error(str(problem))

    if isinstance(selected_symptoms, (str, bytes)) or not isinstance(
        selected_symptoms, (list, tuple, set)
    ):
        return _error("selected_symptoms must be a list of symptom ids.")

    selected = []
    for name in selected_symptoms:
        name = str(name).strip()
        if name and name not in selected:      # remove blanks and repeats, keep order
            selected.append(name)

    unknown = sorted(set(selected) - set(_feature_columns))
    if unknown:
        return _error("Unknown symptom ids.", unknown_symptoms=unknown)

    if len(selected) < MIN_SYMPTOMS:
        return _error(f"Please select at least {MIN_SYMPTOMS} symptoms to get a result.")

    # One row, columns in exactly the same order as training: 1 if ticked, else 0.
    row = [[1 if name in selected else 0 for name in _feature_columns]]
    X = pd.DataFrame(row, columns=_feature_columns)

    probabilities = _model.predict_proba(X)[0]
    order = np.argsort(probabilities)[::-1][:TOP_N]

    matches = []
    for i in order:
        disease = _class_names[i]
        profile = _knowledge.loc[disease]
        matched = sum(1 for s in selected if profile[s] >= GOOD_MATCH_LEVEL)
        matches.append({
            "name": disease,
            "percent": round(float(probabilities[i]) * 100, 1),
            "matchedCount": int(matched),
        })

    best = matches[0]
    confidence = round(float(probabilities[order[0]]), 4)
    low_confidence = confidence < _low_confidence_threshold

    if low_confidence:
        message = (
            "The symptoms do not clearly point to one disease. "
            "Please check the other possibilities and consult an expert."
        )
    else:
        message = "Most likely disease based on the selected symptoms."

    return {
        "success": True,
        "date": datetime.now(timezone.utc).isoformat(),
        "selectedSymptoms": selected,
        "matches": matches,
        "predicted_disease": best["name"],
        "confidence": confidence,
        "low_confidence": low_confidence,
        "message": message,
    }


if __name__ == "__main__":
    tests = {
        "Ring-like spots on lower leaves": [
            "lower_leaves_affected", "concentric_rings", "yellow_halo", "humid_wet_weather",
        ],
        "Curled yellow leaves with whiteflies": [
            "upper_new_leaves_affected", "leaf_curling", "yellowing",
            "stunted_growth", "whiteflies_present",
        ],
        "Only one symptom": ["yellowing"],
        "Misspelled symptom": ["yellow_halo", "not_a_real_symptom"],
    }
    for title, symptoms in tests.items():
        print(f"\n--- {title} ---")
        print(json.dumps(predict_symptoms(symptoms), indent=2))