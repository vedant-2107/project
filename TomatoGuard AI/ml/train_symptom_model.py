"""
ml/train_symptom_model.py

Trains the symptom-based tomato disease model (random forest) and saves:
  models/symptom_model/symptom_model.joblib   - the trained model
  models/symptom_model/class_names.json       - disease names in the model's order
  models/symptom_model/feature_columns.json   - the 31 symptom names in the model's order
  models/symptom_model/symptom_schema.json    - plant-part groups and labels for the frontend
  models/symptom_model/symptom_knowledge_table.csv - symptom frequencies per disease (used for 'matched symptoms')

Run from the project root:  python ml/train_symptom_model.py
"""
import json
import shutil
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier

# ---------- Step 1: locate and load the dataset ----------
PROJECT_ROOT = Path(__file__).resolve().parent.parent
CSV_PATH = PROJECT_ROOT / "dataset" / "symptoms" / "tomato_symptom_dataset_v2.csv"
SCHEMA_PATH = PROJECT_ROOT / "dataset" / "symptoms" / "symptom_schema.csv"
# The knowledge table may sit in dataset/symptoms/ or directly in dataset/
KNOWLEDGE_PATH = next(
    (p for p in [PROJECT_ROOT / "dataset" / "symptoms" / "symptom_knowledge_table.csv",
                 PROJECT_ROOT / "dataset" / "symptom_knowledge_table.csv"] if p.exists()),
    PROJECT_ROOT / "dataset" / "symptoms" / "symptom_knowledge_table.csv",
)
MODEL_DIR = PROJECT_ROOT / "models" / "symptom_model"

print("CSV path:", CSV_PATH)
print("CSV exists:", CSV_PATH.exists())

df = pd.read_csv(CSV_PATH)

print("\nShape (rows, columns):", df.shape)
print("\nFirst 5 rows:")
print(df.head())

# ---------- Step 2: list the columns ----------
print("\nAll columns:")
for number, column in enumerate(df.columns, start=1):
    print(f"  {number:2d}. {column}")

LABEL_COLUMN = "disease"
FEATURE_COLUMNS = [c for c in df.columns if c != LABEL_COLUMN]

print("\nNumber of symptom columns:", len(FEATURE_COLUMNS))

# ---------- Step 5: load labels and plant-part groups from the schema file ----------
schema = pd.read_csv(SCHEMA_PATH)

SYMPTOM_LABELS = dict(zip(schema["symptom"], schema["label"]))

SYMPTOM_GROUPS = {}
for part, group in schema.groupby("part", sort=False):
    SYMPTOM_GROUPS[part] = list(group["symptom"])

print("\nSchema matches CSV columns:", set(SYMPTOM_LABELS) == set(FEATURE_COLUMNS))

print("\nSymptoms by plant part:")
for part, names in SYMPTOM_GROUPS.items():
    print(f"  {part} ({len(names)})")

# ---------- Step 6: data health checks ----------
print("\nRows per disease:")
print(df[LABEL_COLUMN].value_counts())

print("\nMissing values:", df.isna().sum().sum())
print("Duplicate rows:", df.duplicated().sum())
print("All symptom values are 0 or 1:", df[FEATURE_COLUMNS].isin([0, 1]).all().all())

print("\nHow often each symptom is ticked (fraction of rows):")
print(df[FEATURE_COLUMNS].mean().round(2).sort_values())

# ---------- Step 7: train / validation / test split ----------
RANDOM_STATE = 42

train_val_df, test_df = train_test_split(
    df, test_size=0.20, stratify=df[LABEL_COLUMN], random_state=RANDOM_STATE
)
train_df, val_df = train_test_split(
    train_val_df, test_size=0.25, stratify=train_val_df[LABEL_COLUMN], random_state=RANDOM_STATE
)

print("\nTrain rows:", len(train_df))
print("Validation rows:", len(val_df))
print("Test rows:", len(test_df))

print("\nRows per disease in each set:")
print(pd.DataFrame({
    "train": train_df[LABEL_COLUMN].value_counts(),
    "val": val_df[LABEL_COLUMN].value_counts(),
    "test": test_df[LABEL_COLUMN].value_counts(),
}))

# ---------- Step 8: inputs (X) and answers (y) ----------
X_train = train_df[FEATURE_COLUMNS]
y_train = train_df[LABEL_COLUMN]

X_val = val_df[FEATURE_COLUMNS]
y_val = val_df[LABEL_COLUMN]

X_test = test_df[FEATURE_COLUMNS]
y_test = test_df[LABEL_COLUMN]

print("\nX_train shape:", X_train.shape)
print("y_train shape:", y_train.shape)
print("X_val shape:", X_val.shape)
print("X_test shape:", X_test.shape)

print("\nFirst 3 answers in y_train:")
print(y_train.head(3))

print("\nSame symptom order in all three sets:",
      list(X_train.columns) == list(X_val.columns) == list(X_test.columns))

# ---------- Step 9: first model, a decision tree ----------
tree_model = DecisionTreeClassifier(max_depth=6, random_state=RANDOM_STATE)
tree_model.fit(X_train, y_train)

print("\nModel trained.")
print("Classes the model knows:", list(tree_model.classes_))
print("Tree depth:", tree_model.get_depth())
print("Number of leaves:", tree_model.get_n_leaves())

sample = X_val.iloc[[0]]
print("\nOne validation case predicted as:", tree_model.predict(sample)[0])
print("Its real answer is:", y_val.iloc[0])


# ---------- Step 10: accuracy on train vs validation ----------
def show_accuracy(name, model):
    train_acc = accuracy_score(y_train, model.predict(X_train))
    val_acc = accuracy_score(y_val, model.predict(X_val))
    print(f"{name}: train = {train_acc:.3f}, validation = {val_acc:.3f}")


print("\nAccuracy check:")
show_accuracy("Tree, max_depth=6", tree_model)

deep_tree = DecisionTreeClassifier(random_state=RANDOM_STATE)
deep_tree.fit(X_train, y_train)
print("Deep tree depth:", deep_tree.get_depth(), "| leaves:", deep_tree.get_n_leaves())
show_accuracy("Tree, no depth limit", deep_tree)

# ---------- Step 11: per-disease report ----------
deep_val_predictions = deep_tree.predict(X_val)

print("\nClassification report (deep tree, validation data):")
print(classification_report(y_val, deep_val_predictions))

# ---------- Step 12: confusion matrix ----------
class_names = list(deep_tree.classes_)
cm = confusion_matrix(y_val, deep_val_predictions, labels=class_names)

cm_df = pd.DataFrame(
    cm,
    index=[f"{i}: {name}" for i, name in enumerate(class_names)],
    columns=range(len(class_names)),
)

print("\nConfusion matrix (rows = real disease, columns = predicted disease number):")
print(cm_df)

mistakes = []
for i, real_name in enumerate(class_names):
    for j, predicted_name in enumerate(class_names):
        if i != j and cm[i][j] > 0:
            mistakes.append((cm[i][j], real_name, predicted_name))

mistakes.sort(reverse=True)

print("\nMost common mistakes (count, real -> predicted):")
for count, real_name, predicted_name in mistakes[:5]:
    print(f"  {count:2d}  {real_name} -> {predicted_name}")

# ---------- Step 13: random forests ----------
forest_model = RandomForestClassifier(
    n_estimators=200, random_state=RANDOM_STATE, n_jobs=-1
)
forest_model.fit(X_train, y_train)

forest_pruned = RandomForestClassifier(
    n_estimators=200, min_samples_leaf=3, random_state=RANDOM_STATE, n_jobs=-1
)
forest_pruned.fit(X_train, y_train)

print("\nForest comparison:")
show_accuracy("Forest, default", forest_model)
show_accuracy("Forest, min_samples_leaf=3", forest_pruned)

forest_val_predictions = forest_pruned.predict(X_val)
print("\nClassification report (forest, min_samples_leaf=3, validation data):")
print(classification_report(y_val, forest_val_predictions))

# ---------- Step 14: probabilities, confidence and top-3 ----------
# We keep the forest with min_samples_leaf=3 as our final model.
final_model = forest_pruned
class_names = list(final_model.classes_)


def top3_accuracy(model, X, y):
    probs = model.predict_proba(X)
    top3 = np.argsort(probs, axis=1)[:, -3:]
    hits = [y.iloc[i] in [model.classes_[j] for j in top3[i]] for i in range(len(y))]
    return float(np.mean(hits))


val_probs = final_model.predict_proba(X_val)
print("\nProbability table shape (cases, diseases):", val_probs.shape)
print("Each row adds up to 1:", bool(np.allclose(val_probs.sum(axis=1), 1.0)))

example_probs = val_probs[0]
order = np.argsort(example_probs)[::-1][:3]
print("\nTop 3 for the first validation case (real answer: " + y_val.iloc[0] + "):")
for index in order:
    print(f"  {class_names[index]}: {example_probs[index] * 100:.1f}%")

val_top1 = accuracy_score(y_val, final_model.predict(X_val))
val_top3 = top3_accuracy(final_model, X_val, y_val)
print(f"\nValidation top-1 accuracy: {val_top1:.3f}")
print(f"Validation top-3 accuracy: {val_top3:.3f}")

# How trustworthy is the model when it is confident?
top_prob = val_probs.max(axis=1)
predicted = np.array(class_names)[val_probs.argmax(axis=1)]
correct = predicted == y_val.values

print("\nConfidence threshold check (validation data):")
for threshold in [0.30, 0.40, 0.50, 0.60, 0.70]:
    mask = top_prob >= threshold
    share = mask.mean()
    acc = correct[mask].mean() if mask.any() else float("nan")
    print(f"  confidence >= {threshold:.2f}: {share * 100:5.1f}% of cases, accuracy {acc:.3f}")

# ---------- Step 15: final test-set evaluation (use once) ----------
test_predictions = final_model.predict(X_test)
test_top1 = accuracy_score(y_test, test_predictions)
test_top3 = top3_accuracy(final_model, X_test, y_test)

print("\n===== FINAL TEST RESULTS (never used for any decision) =====")
print(f"Test top-1 accuracy: {test_top1:.3f}")
print(f"Test top-3 accuracy: {test_top3:.3f}")
print(classification_report(y_test, test_predictions))

# ---------- Step 16: save the model and its two lists ----------
MODEL_DIR.mkdir(parents=True, exist_ok=True)

joblib.dump(final_model, MODEL_DIR / "symptom_model.joblib")

with open(MODEL_DIR / "class_names.json", "w", encoding="utf-8") as f:
    json.dump(class_names, f, indent=2)

with open(MODEL_DIR / "feature_columns.json", "w", encoding="utf-8") as f:
    json.dump(FEATURE_COLUMNS, f, indent=2)

print("\nSaved model, class names and feature columns to:", MODEL_DIR)

# ---------- Step 17: save the schema for the frontend ----------
LOW_CONFIDENCE_THRESHOLD = 0.40

schema_json = {
    "model": "RandomForestClassifier (200 trees, min_samples_leaf=3)",
    "low_confidence_threshold": LOW_CONFIDENCE_THRESHOLD,
    "min_symptoms": 2,
    "diseases": class_names,
    "parts": [
        {
            "part": part,
            "symptoms": [{"name": name, "label": SYMPTOM_LABELS[name]} for name in names],
        }
        for part, names in SYMPTOM_GROUPS.items()
    ],
    "metrics": {
        "validation_top1": round(val_top1, 3),
        "validation_top3": round(val_top3, 3),
        "test_top1": round(test_top1, 3),
        "test_top3": round(test_top3, 3),
    },
    "data_note": (
        "Trained on a synthetic dataset generated from an estimated symptom-frequency "
        "table. Accuracy reflects the generated data, not performance on real farms."
    ),
}

with open(MODEL_DIR / "symptom_schema.json", "w", encoding="utf-8") as f:
    json.dump(schema_json, f, indent=2)

print("Saved symptom_schema.json for the frontend.")

# ---------- Step 18: keep a copy of the knowledge table with the model ----------
# The prediction file uses it to count how many selected symptoms are common in a disease.
shutil.copy(KNOWLEDGE_PATH, MODEL_DIR / "symptom_knowledge_table.csv")
print("Copied symptom_knowledge_table.csv next to the model.")