# 🍅 TomatoGuard AI

> Intelligent symptom-based tomato disease detection system

[Quick Start](#-quick-start) • [Model Metrics](#-model-metrics) • [Supported Diseases](#-supported-diseases) • [API Reference](#-api-reference) • [Project Layout](#-project-layout)

## 📌 Overview

TomatoGuard AI helps farmers, gardeners, and field workers identify tomato plant diseases using visible symptom patterns instead of image-heavy workflows. Users can select observed symptoms such as leaf yellowing, concentric rings, stem cankers, and webbing, then receive a ranked disease prediction with confidence estimates and care guidance.

The system combines:

- A calibrated Random Forest classifier
- Symptom-to-disease probability matching
- Confidence guardrails for low-certainty predictions
- Client-side fallback scoring when the backend is unavailable
- Simple prevention and treatment recommendations

## ✨ Features

- Top 3 disease matches with confidence scores
- Matched symptom count against the diagnostic knowledge table
- Guardrail warnings when confidence drops below 40%
- Integrated treatment and prevention guidance
- Offline-capable fallback scorer using Naive Bayes
- Easy-to-use web interface for symptom-based diagnosis

## ⚡ Quick Start

### 1. Prerequisites

Clone the repository and set up a Python environment:

```bash
git clone https://github.com/<your-username>/plant-disease-detection-system.git
cd plant-disease-detection-system

python -m venv .venv
# Windows PowerShell
.\.venv\Scripts\Activate.ps1

pip install -r requirements.txt
```

### 2. Launch the app

Start the Flask application:

```bash
python app.py
```

Then open:

- `http://127.0.0.1:5000/`
- or visit `pages/symptoms.html`

> Pre-trained model artifacts are included in `models/symptom_model/`. To retrain and regenerate the model, run:
>
> ```bash
> python ml/train_symptom_model.py
> ```

## 📊 Model Metrics

The model was evaluated using a 60% train / 20% validation / 20% test split across 3,000 synthetic symptom vectors.

| Metric | Validation Set (n=600) | Unseen Test Set (n=600) |
| --- | ---: | ---: |
| Top-1 Accuracy | 87.3% | 84.8% |
| Top-3 Accuracy | 98.3% | 98.2% |
| Macro Avg F1-Score | 0.87 | 0.85 |

**Algorithm:** Random Forest (min_samples_leaf = 3, 200 estimators)

### Per-class performance

| Condition | Precision | Recall | F1-Score | Support |
| --- | ---: | ---: | ---: | ---: |
| Bacterial Spot | 0.80 | 0.87 | 0.83 | 60 |
| Early Blight | 0.64 | 0.68 | 0.66 | 60 |
| Healthy | 0.83 | 0.90 | 0.86 | 60 |
| Late Blight | 0.92 | 0.92 | 0.92 | 60 |
| Leaf Mold | 0.97 | 0.97 | 0.97 | 60 |
| Mosaic Virus | 1.00 | 0.92 | 0.96 | 60 |
| Septoria Leaf Spot | 0.74 | 0.83 | 0.78 | 60 |
| Spider Mites | 0.98 | 0.93 | 0.96 | 60 |
| Target Spot | 0.68 | 0.47 | 0.55 | 60 |
| Yellow Leaf Curl Virus | 0.92 | 1.00 | 0.96 | 60 |

## 🩺 Supported Diseases & Conditions

TomatoGuard AI covers 10 primary health states across five plant zones: leaf, stem, fruit, whole plant, and environment.

```text
[ Plant Health Diagnostics ]
                    │
   ┌────────────────┴────────────────┐
   ▼                                 ▼
[ Pathogens & Pests ]           [ Baseline ]
   ├── Fungal                      └── Healthy (No Symptoms)
   │     ├── Early Blight
   │     ├── Septoria Leaf Spot
   │     ├── Leaf Mold
   │     └── Target Spot
   ├── Oomycete
   │     └── Late Blight
   ├── Bacterial
   │     └── Bacterial Spot
   ├── Viral
   │     ├── Mosaic Virus
   │     └── Yellow Leaf Curl Virus
   └── Arthropod Pests
         └── Spider Mites
```

## 🔌 API Reference

The Flask backend exposes REST-style endpoints in `app.py`.

### `POST /api/predict`

Calculates disease probabilities from selected symptoms.

#### Request payload

```json
{
  "symptoms": [
    "lower_leaves_affected",
    "concentric_rings",
    "yellow_halo",
    "humid_wet_weather"
  ]
}
```

#### Example response

```json
{
  "success": true,
  "predicted_disease": "Early Blight",
  "confidence": 0.7013,
  "low_confidence": false,
  "message": "Most likely disease based on the selected symptoms.",
  "matches": [
    { "name": "Early Blight", "percent": 70.1, "matchedCount": 3 },
    { "name": "Target Spot", "percent": 23.7, "matchedCount": 3 },
    { "name": "Healthy", "percent": 4.5, "matchedCount": 0 }
  ],
  "selectedSymptoms": [
    "lower_leaves_affected",
    "concentric_rings",
    "yellow_halo",
    "humid_wet_weather"
  ]
}
```

### Utility routes

- `GET /api/health` — Returns runtime status, model information, and test accuracy metrics.
- `GET /api/symptoms` — Returns the complete list of 31 valid symptom keys.

## 📁 Project Layout

```text
TomatoGuard-AI/
├── .gitignore
├── README.md
├── requirements.txt
├── app.py
├── index.html
├── css/
│   └── style.css
├── js/
│   ├── data.js
│   └── script.js
├── pages/
│   ├── about.html
│   ├── diseases.html
│   ├── history.html
│   ├── result.html
│   └── symptoms.html
├── dataset/
│   ├── symptom_knowledge_table.csv
│   └── symptoms/
│       ├── symptom_schema.csv
│       └── tomato_symptom_dataset_v2.csv
├── ml/
│   ├── symptom_prediction.py
│   └── train_symptom_model.py
└── models/
    └── symptom_model/
        ├── class_names.json
        ├── feature_columns.json
        ├── symptom_knowledge_table.csv
        ├── symptom_model.joblib
        └── symptom_schema.json
```

## 🛡️ Reliability & Guardrails

- Confidence thresholding: predictions with maximum posterior probability below 0.40 are marked as indeterminate.
- Offline resilience: if the Flask service is unavailable, the client can fall back to an embedded Naive Bayes scorer.
- Data verification: the app checks for unknown symptom IDs, duplicate selections, and invalidly small input sets (`>= 2 symptoms`).

## ⚖️ Academic Disclaimer

TomatoGuard AI is an educational project developed for computer science and engineering learning. The disease predictions and care suggestions are probabilistic recommendations and should be verified with certified agronomists or local agricultural extension experts before large-scale field interventions.
