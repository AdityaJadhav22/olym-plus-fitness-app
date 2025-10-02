import os
import json
from typing import Deque, Dict, List, Tuple

from flask import Flask, request, jsonify
import numpy as np
import pandas as pd
import joblib


# --------- Core feature extraction and rep counting (adapted from blaze-pose-classifier) ---------

ANGLE_JOINT_SETS = {
    'l_elbow': ('left_shoulder', 'left_elbow', 'left_wrist'),
    'r_elbow': ('right_shoulder', 'right_elbow', 'right_wrist'),
    'l_knee': ('left_hip', 'left_knee', 'left_ankle'),
    'r_knee': ('right_hip', 'right_knee', 'right_ankle'),
    'l_hip': ('left_shoulder', 'left_hip', 'left_knee'),
    'r_hip': ('right_shoulder', 'right_hip', 'right_knee'),
}

REP_EXERCISE_PRIMARY = {
    'biceps': 'l_elbow',
    'bicep_curls': 'l_elbow',
    'pushups': 'l_elbow',
    'tricep_extensions': 'l_elbow',
    'squats': 'l_knee',
    'lunges': 'l_knee',
    'situps': 'l_hip',
    'dumbbell_rows': 'l_elbow',
    'dumbbell_shoulder_press': 'l_elbow',
    'lateral_shoulder_raises': 'l_elbow',
    'jumping_jacks': 'l_hip',
}

LM_IDX = {
    'nose': 0,
    'left_shoulder': 11, 'right_shoulder': 12,
    'left_elbow': 13, 'right_elbow': 14,
    'left_wrist': 15, 'right_wrist': 16,
    'left_hip': 23, 'right_hip': 24,
    'left_knee': 25, 'right_knee': 26,
    'left_ankle': 27, 'right_ankle': 28,
}


def angle(a: np.ndarray, b: np.ndarray, c: np.ndarray) -> float:
    if any(np.isnan(x).any() for x in (a, b, c)):
        return np.nan
    v1 = a - b
    v2 = c - b
    n1 = np.linalg.norm(v1)
    n2 = np.linalg.norm(v2)
    if n1 < 1e-6 or n2 < 1e-6:
        return np.nan
    cosang = np.clip(np.dot(v1, v2) / (n1 * n2), -1.0, 1.0)
    return float(np.degrees(np.arccos(cosang)))


def compute_frame_features(landmarks_xy: np.ndarray) -> Dict[str, float]:
    feats: Dict[str, float] = {}
    for name, (a, b, c) in ANGLE_JOINT_SETS.items():
        if a in LM_IDX and b in LM_IDX and c in LM_IDX:
            A = landmarks_xy[LM_IDX[a]]
            B = landmarks_xy[LM_IDX[b]]
            C = landmarks_xy[LM_IDX[c]]
            feats[name] = angle(A, B, C)

    # Additional simple geometry/ratios for stability (all remain scale-invariant on normalized coords)
    def dist(i, j):
        p1, p2 = landmarks_xy[LM_IDX[i]], landmarks_xy[LM_IDX[j]]
        if np.isnan(p1).any() or np.isnan(p2).any():
            return np.nan
        return float(np.linalg.norm(p1 - p2))
    shoulder_width = dist('left_shoulder', 'right_shoulder')
    hip_width = dist('left_hip', 'right_hip')
    feats['ratio_sh_hip'] = shoulder_width / (hip_width + 1e-6) if not np.isnan(shoulder_width) and not np.isnan(hip_width) else np.nan
    feats['shoulder_width'] = shoulder_width
    feats['hip_width'] = hip_width
    return feats


REP_THRESHOLDS = {
    'l_elbow': (55, 160),
    'l_knee': (70, 165),
    'l_hip': (30, 150),
}


class RepCounter:
    def __init__(self, down_thresh: float, up_thresh: float):
        self.down_thresh = down_thresh
        self.up_thresh = up_thresh
        self.state = 'up'
        self.count = 0

    def update(self, val: float):
        if np.isnan(val):
            return self.count, self.state
        if self.state == 'up' and val < self.down_thresh:
            self.state = 'down'
        elif self.state == 'down' and val > self.up_thresh:
            self.state = 'up'
            self.count += 1
        return self.count, self.state


def load_models(models_dir: str):
    meta_path = os.path.join(models_dir, 'feature_metadata.json')
    le_path = os.path.join(models_dir, 'label_encoder.pkl')
    models = []
    
    # Load metadata
    if os.path.exists(meta_path):
        try:
            with open(meta_path, 'r', encoding='utf-8') as f:
                meta = json.load(f)
        except Exception as e:
            print(f"[WARN] Failed to load metadata: {e}")
            meta = {'enhanced_feature_columns': [], 'baseline_feature_columns': []}
    else:
        meta = {'enhanced_feature_columns': [], 'baseline_feature_columns': []}
    
    # Load label encoder
    le = None
    if os.path.exists(le_path):
        try:
            le = joblib.load(le_path)
        except Exception as e:
            print(f"[WARN] Failed to load label encoder: {e}")
            le = None
    
    # Load models
    paths = [
        ('rf_enhanced', os.path.join(models_dir, 'rf_enhanced.pkl'), meta.get('enhanced_feature_columns', [])),
        ('xgb_enhanced', os.path.join(models_dir, 'xgb_enhanced.pkl'), meta.get('enhanced_feature_columns', [])),
        ('rf_baseline', os.path.join(models_dir, 'rf_baseline.pkl'), meta.get('baseline_feature_columns', [])),
    ]
    
    for name, path, cols in paths:
        if os.path.exists(path):
            try:
                model = joblib.load(path)
                models.append((name, model, cols))
                print(f"[INFO] Loaded model: {name}")
            except Exception as e:
                print(f"[WARN] Failed to load model {name}: {e}")
    
    print(f"[INFO] Loaded {len(models)} models successfully")
    return le, models


# --------- Flask service ----------

app = Flask(__name__)

MODELS_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))),
                          'blaze-pose-classifier-main', 'blaze-pose-classifier-main', 'models')

LE, MODEL_LIST = load_models(MODELS_DIR)
DEFAULT_MODEL_INDEX = 0 if MODEL_LIST else None

# Keep simple rep counters per exercise label
REP_COUNTERS: Dict[str, RepCounter] = {}


def get_primary_joint_for(exercise: str) -> str:
    return REP_EXERCISE_PRIMARY.get(exercise, REP_EXERCISE_PRIMARY.get('squats'))


def landmarks_to_xy_array(landmarks: List[Dict]) -> np.ndarray:
    # landmarks from frontend are normalized [0,1]; use as-is, treat missing visibility < 0.5 as NaN
    arr = np.full((33, 2), np.nan, dtype=float)
    for idx, lm in enumerate(landmarks):
        try:
            x = float(lm.get('x', np.nan))
            y = float(lm.get('y', np.nan))
            vis = float(lm.get('visibility', 1.0))
            if vis >= 0.5 and 0.0 <= x <= 1.0 and 0.0 <= y <= 1.0:
                arr[idx, 0] = x
                arr[idx, 1] = y
        except Exception:
            continue
    return arr


@app.route('/api/exercise/process', methods=['POST'])
def process():
    try:
        data = request.get_json(force=True)
        landmarks = data.get('landmarks')
        exercise = data.get('exerciseType')  # e.g., 'squats' or 'biceps'
        force_ex = data.get('forceExercise')  # optional override
        if not isinstance(landmarks, list) or len(landmarks) < 33:
            return jsonify({'error': 'Invalid landmarks'}), 400

        exercise_label = (force_ex or exercise or 'squats')
        joint = get_primary_joint_for(exercise_label)

        # Prepare features
        lm_xy = landmarks_to_xy_array(landmarks)
        feats = compute_frame_features(lm_xy)

        # Rep counting using simple thresholds
        base_key = joint.replace('r_', 'l_')
        down, up = REP_THRESHOLDS.get(base_key, (60, 160))
        ang_primary = feats.get(joint, np.nan)
        if exercise_label not in REP_COUNTERS:
            REP_COUNTERS[exercise_label] = RepCounter(down, up)
        count, state = REP_COUNTERS[exercise_label].update(ang_primary)
        stage = 'UP' if state == 'up' else 'DOWN'

        # Debug logging
        print(f"[DEBUG] Exercise: {exercise_label}, Joint: {joint}, Angle: {ang_primary:.1f}, Count: {count}, State: {state}")

        # Optional model classification over a small window can be added here; for now, we focus on reps
        resp = {
            'counter': int(count),
            'stage': stage,
            'angles': {
                'primary': float(ang_primary) if not np.isnan(ang_primary) else None
            },
            'exercise': exercise_label
        }
        return jsonify(resp)
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/exercise/reset', methods=['POST'])
def reset():
    try:
        data = request.get_json(silent=True) or {}
        exercise = data.get('exerciseType')
        if exercise and exercise in REP_COUNTERS:
            del REP_COUNTERS[exercise]
        elif not exercise:
            REP_COUNTERS.clear()
        return jsonify({'status': 'ok'})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


if __name__ == '__main__':
    port = int(os.getenv('BLAZEPOSE_PORT', '5001'))
    app.run(host='0.0.0.0', port=port, debug=False)


