# SolarLens AI — Intelligent Solar Panel Soiling Detection

**Live Web App:** [https://stutisinghal232396-dotcom.github.io/SolarSense/](https://stutisinghal232396-dotcom.github.io/SolarSense/) *(Runs the fine-tuned MobileNetV3-Small ONNX model directly in your browser via WebAssembly — no backend setup needed to try it online!)*

**SolarLens AI** is a full-stack computer vision and deep learning web application built to inspect solar photovoltaic (PV) panels for visible dust, dirt, mud streaks, pollen, and bird droppings, estimate visible soiling coverage, and provide actionable maintenance recommendations.

Developed as an Electronics and Communication Engineering (ECE) mini project (**ABES Engineering College, Ghaziabad — Academic Year 2026–27**), SolarLens AI runs 100% locally on Windows using free, open-source software with zero paid APIs or cloud dependencies.

---

## Architecture & Detection Pipeline

```
Image Input → Image Validation → Preprocessing → Panel Validation → AI Model Inference → Soiling Analysis → Recommendation → Result Display
```

1. **Image Input**: Live webcam capture (`navigator.mediaDevices`) or drag-and-drop image upload (`JPG`, `JPEG`, `PNG`, `WEBP` up to 10 MB).
2. **Image Validation**: Strict size, extension/MIME, minimum dimension (`>=64px`), EXIF orientation, and safe RGBA-to-RGB decoding.
3. **Preprocessing & Quality Check**: Preserves original image resolution while computing Laplacian blur sharpness and exposure luminance diagnostics without altering dust patterns.
4. **Panel Validation**: Multi-cue PV structure validator (orthogonal Hough grid lines, cell-grid autocorrelation periodicity, and PV silicon/dust chromatic profile). Prevents unrelated objects from being confidently classified as Clean or Soiled; supports interactive ROI selection and manual confirmation.
5. **AI Model Inference**: Fine-tuned PyTorch **MobileNetV3-Small** binary classifier (`Class 0: Clean`, `Class 1: Soiled`) supporting CPU and optional CUDA GPU acceleration, configurable confidence threshold (`Uncertain` flagging), and model version tracking.
6. **Soiling Analysis**: Fuses CNN spatial activation with Lab/HSV surface cues to estimate optical soiling coverage (%) and render a contamination heatmap overlay.
7. **Recommendation Engine**: Generates prioritized maintenance schedules (`Normal`, `Advisory`, `Action Required`, `Urgent`, `Retake`).
8. **Database Persistence**: Stores inspection records, telemetry, images, and settings in local **SQLite** via **SQLAlchemy**.

---

## Technology Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, Framer Motion, Recharts, bundled Inter & Space Grotesk fonts (`@fontsource`)
- **Backend**: Python 3.13, FastAPI, Uvicorn, OpenCV, NumPy, Pillow, PyTorch, Torchvision, Scikit-learn
- **Database**: SQLite + SQLAlchemy

---

## Quick Start (Windows)

### Option 1: One-Click Launcher
```powershell
.\start-solarlens.ps1
```

### Option 2: Manual Setup

#### 1. Backend & Model Training
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# Train MobileNetV3-Small (generates dataset if --data-dir is empty, or point to your own clean/ and soiled/ folders)
.\.venv\Scripts\python.exe ml\train.py --epochs 10

# Start FastAPI server
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

#### 2. Frontend
```powershell
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

---

## Training & Evaluating on Your Own Field Dataset

To fine-tune or evaluate on real labelled solar panel photos, organize them into `clean/` and `soiled/` folders:

```powershell
# Train on custom dataset
.\backend\.venv\Scripts\python.exe backend\ml\train.py --data-dir path\to\pv_dataset --epochs 15

# Evaluate checkpoint (Accuracy, Precision, Recall, F1, ROC-AUC, Confusion Matrix)
.\backend\.venv\Scripts\python.exe backend\ml\evaluate.py --data-dir path\to\pv_test_set
```

---

## Running Automated Tests

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```
