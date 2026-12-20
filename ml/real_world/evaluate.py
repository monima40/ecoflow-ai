"""Frozen, descriptive inference. Run from the repository root."""
import argparse
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
ML = ROOT / 'ml'
sys.path.insert(0, str(ROOT))
COLUMNS = ['ph', 'temperature', 'turbidity']
SOURCES = {
    'pond': ('pond19210095.csv', 'd99eb002f7cf6d2c842415a83ed044bc8bbe2cd25ff02a866c3a7c95f6eba0bc',
             ['pH', 'temp_C', 'turbidity_NTU']),
    'lake': ('lac2018.csv', '46e31f6b354bb63017d230982a15b3c29cc12a93dc9c1c50112611b4893336d5',
             ['field.ph', 'field.temp_c', 'field.turbidity_ntu']),
}


def verify(path, expected):
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise ValueError('Unexpected file: ' + path.name)


def prepare(path, fields, seen):
    raw = pd.read_csv(path)
    x = raw[fields].apply(pd.to_numeric, errors='coerce')
    x.columns = COLUMNS
    report = dict(rows=len(x), missing_or_unparseable=x.isna().sum().to_dict(),
                  full_duplicates=int(raw.duplicated().sum()))
    x = x.dropna()
    valid = (np.isfinite(x).all(axis=1) & x.ph.between(0, 14)
             & x.temperature.between(-10, 100) & (x.turbidity >= 0))
    report['invalid'] = int((~valid).sum())
    x = x[valid]
    report['repeated_triples'] = int(x.duplicated().sum())
    x = x.drop_duplicates()
    overlap = x.apply(tuple, axis=1).isin(seen)
    report['overlap'] = int(overlap.sum())
    return x[~overlap].copy(), report


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('inputs', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    verify(ML / 'model_improved.pkl', '3bd2e31d2a80323cc4da314e5aa442cb6d6cf3114a20a1b49f95aec27460025f')
    from ml.predict import scaler, model, features
    from ml.risk_engine import check_thresholds, DEMO_THRESHOLDS
    if list(features) != COLUMNS:
        raise ValueError('Feature order mismatch')
    dest = args.output
    dest.mkdir(parents=True, exist_ok=False)
    base = ML / 'datasets/processed/isolation_forest'
    train = pd.read_csv(base / 'train_features.csv')[COLUMNS]
    seen = set(pd.concat([train, pd.read_csv(base / 'test_features.csv'),
                          pd.read_csv(ML / 'datasets/independent_test/features.csv')])[COLUMNS]
               .itertuples(index=False, name=None))
    report = {'training_ranges': train.agg(['min', 'max']).to_dict()}
    charts = ['<svg xmlns="http://www.w3.org/2000/svg" width="820" height="640" font-family="sans-serif">',
              '<rect width="100%" height="100%" fill="white"/>']
    for i, (name, (filename, digest, fields)) in enumerate(SOURCES.items()):
        path = args.inputs / filename
        verify(path, digest)
        x, stats = prepare(path, fields, seen)
        stats['retained'] = len(x)
        stats['distribution'] = x.describe().round(4).to_dict()
        stats['outside_training_range'] = ((x < train.min()) | (x > train.max())).sum().to_dict()
        z = scaler.transform(x)
        scores = model.decision_function(z)
        predictions = model.predict(z) == -1
        levels = []
        for row in x.itertuples(index=False, name=None):
            checks = check_thresholds(*row, configuration={'limits': DEMO_THRESHOLDS})
            levels.append(max((v['level'] for v in checks.values()), key=['NORMAL','WARNING','CRITICAL'].index))
        out = pd.DataFrame({'source_row': x.index + 2, 'decision': scores,
                            'anomaly': predictions, 'threshold_only': levels})
        out.to_csv(dest / (name + '.csv'), index=False, float_format='%.10f', lineterminator='\n')
        stats['near_zero_abs_001'] = int((abs(scores) <= .01).sum())
        stats['flags'] = int(predictions.sum())
        stats['threshold_by_flag'] = pd.crosstab(out.threshold_only, out.anomaly).to_dict()
        report[name] = stats
        y = 30 + i * 308
        charts.append(f'<text x="20" y="{y}" font-weight="bold">{name.title()} | {len(x)} distinct triples | {predictions.sum()} ML flags</text>')
        for j, (label, values) in enumerate(zip(['pH', 'Temperature C', 'Turbidity NTU', 'ML decision'], [*map(x.get, COLUMNS), scores])):
            counts, bins = np.histogram(values, bins=30)
            top = y + 15 + j * 65
            charts.append(f'<text x="20" y="{top+20}">{label}</text><text x="20" y="{top+40}">{bins[0]:.3g} to {bins[-1]:.3g}</text>')
            for k, count in enumerate(counts):
                h = 48 * count / max(counts)
                charts.append(f'<rect x="{185+k*20}" y="{top+48-h}" width="18" height="{h}" fill="#087e83"><title>{count} observations</title></rect>')
    (dest / 'distribution.svg').write_bytes(('\n'.join(charts) + '</svg>\n').encode())
    (dest / 'quality.json').write_bytes((json.dumps(report, indent=2, default=int) + '\n').encode())


if __name__ == '__main__':
    main()
