# Frozen model study on external water measurements

**Scope.** This is an exploratory transfer study. No industrial anomaly labels were available. Neither dataset supports claims about factory discharge safety or predictive accuracy. No thresholds, model parameters, feature ordering or preprocessing were fitted to these observations.

## Sources and eligibility

| Source | Setting, date and measurements | Eligibility |
|---|---|---|
| [Mutiara, freshwater fishpond, Zenodo 19210095](https://doi.org/10.5281/zenodo.19210095) | Published 24 March 2026. CSV timestamps 1–8 January 2026. Earthen aquaculture pond, location unconfirmed. 2,153 rows with pH, temperature (°C), turbidity (NTU), ORP, EC, TDS and dissolved oxygen. | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Derived scores and summaries here use three columns. The four degradation classes come from aquaculture scoring rules. They do not establish industrial events. Field provenance and calibration were not independently audited. |
| [Sandeep Manjanna, Lac Hertel](https://github.com/SandeepManjanna/water_quality_dataset/tree/cdaa0b36de7fb994a372c7ce6c0cef80ecb552bb) | Mont Saint-Hilaire, Quebec, Canada, 12 July 2018. 4,514 mobile EXO1 sonde observations with pH, temperature (°C), turbidity (NTU and FNU), depth, oxygen, conductivity, salinity, coordinates and ORP. | [MIT, copyright 2022 Sandeep Manjanna](https://github.com/SandeepManjanna/water_quality_dataset/blob/cdaa0b36de7fb994a372c7ce6c0cef80ecb552bb/LICENSE). No event labels. Only derived predictions are included. Retain the source license with any redistribution of source measurements. |
| [Iqbal and Rahman, three textile treatment plants](https://doi.org/10.17632/t48gky2cn7.1) | Dhaka and Gazipur, Bangladesh, January 2022–December 2025. Published 16 November 2026. 144 monthly records covering activated sludge, biological and MBR-RO treatment. Process temperature, pH, DO, MLSS, SVI, TDS, inflow, COD, BOD, TSS, colour, electricity and closure flags. | CC BY 4.0 per DataCite. Metadata review only. No turbidity listed. No verified same-point effluent triplet or anomaly labels. Units and missingness not audited. Never mix tank and outlet data or substitute solids for NTU. |
| [Historical Bangladesh river research](../README.md#research-provenance-and-cod-caveat) | 1,495 records described locally, including dates, locations, water temperature, pH, DO and a field labelled COD (mg/L). Original dates, attribution, units, missingness and license remain unverified. | Excluded. Prior comparison found that adding COD reduced matches from 1,495 to 195, with evidence of possible chloride mislabelling. No verified turbidity mapping. River quality categories are not ground truth for textile discharges. No raw copy distributed. |

## Reproduce from the repository root

Use the existing ML Python environment. Download the original CSV bytes into a fresh input directory. The script checks SHA-256 for both sources and the improved model. Use a new output path each time. It refuses to replace a prior run.

```powershell
New-Item -ItemType Directory -Path ../field-input
Invoke-WebRequest -Uri 'https://zenodo.org/api/records/19210095/files/fishpond_dataset_multiclass_2153.csv/content' -OutFile ../field-input/pond19210095.csv
Invoke-WebRequest -Uri 'https://raw.githubusercontent.com/SandeepManjanna/water_quality_dataset/cdaa0b36de7fb994a372c7ce6c0cef80ecb552bb/water_quality_measurments.csv' -OutFile ../field-input/lac2018.csv
python -B ml/real_world/evaluate.py ../field-input ../field-output
```

[Preprocessing and evaluation](evaluate.py) selects dimensionless pH, °C and NTU in training order. It excludes missing, nonnumeric and nonfinite values, pH outside 0–14, temperature outside −10 to 100 °C and negative NTU. No imputation or clipping. It retains the first occurrence of each exact numeric triple per source to reduce repetition. This changes observation weighting and removes some legitimate repeated readings. It excludes exact matches to the 48 training, 168 validation and 600 independent feature vectors. Exact matching cannot rule out near duplicates or undocumented shared provenance.

The frozen saved StandardScaler transforms the inputs for the improved Isolation Forest. The decision output is unrounded during classification. Negative scores flag statistical anomalies. The separate threshold calculation calls `check_thresholds` on unscaled readings with the repository demo limits and takes the highest parameter level. No ML override enters this column. This is distinct from the application's combined risk result.

## Results

| Data | Missing or invalid triples | Full duplicates | Repeated triples excluded | Known overlap | Retained | ML flags | Threshold only, normal / warning / critical |
|---|---:|---:|---:|---:|---:|---:|---:|
| Pond | 0 | 0 | 0 | 0 | 2,153 | 1,544 (71.71%) | 639 / 669 / 845 |
| Lake | 0 | 0 | 1,092 | 0 | 3,422 | 3,422 (100%) | 0 / 0 / 3,422 |

[Quality report and cross-tabs](results/quality.json) · [Pond predictions](results/pond.csv) · [Lake predictions](results/lake.csv). Source row numbers include the header as row 1. The chart uses 30 equal-width bins per panel, each scaled to its own peak. Heights cannot be compared across panels.

![Observed feature and decision distributions](results/distribution.svg)

Training ranges were pH 6.72–7.72, 21.72–31.01 °C and 2.76–18.61 NTU. Pond readings outside those intervals numbered 1,810, 904 and 1,728 respectively. The detector flagged 109 threshold-normal pond triples and left 79 warnings unflagged. These are disagreements, not established errors. An exploratory absolute decision margin of 0.01 identified 193 pond and zero lake observations near the boundary. This diagnostic does not change the decision rule.

Every retained lake observation had higher pH (10.12–10.27) and lower turbidity (0.70–0.93 NTU) than training. Uniform alarms cannot distinguish individual incidents in this sample. Check units, sensor calibration and local baseline before interpreting them. Repeated measurements from a single survey and a single pond are dependent. A flag fraction is descriptive only. Accuracy, confusion matrices, false positives, false negatives and independent-sample confidence intervals would be misleading. The synthetic metrics remain separate in the [ML overview](../README.md).

## Regulatory scope and next study

Bangladesh's [Environment Conservation Rules 2023](https://faolex.fao.org/docs/pdf/BGD219240.pdf) took effect [5 March 2023](https://pani.bwdb.gov.bd/archive/pdf/14188.pdf#page=24). For textile wastewater discharged to a receiving water body, [UNCTAD Annex A3](https://unctad.org/system/files/non-official-document/-smep-ghg_25-08-2025.pdf#page=20) summarizes pH 6–9, temperature at most 5 °C above receiving water, suspended solids 100 mg/L, BOD5 at 20 °C 30 mg/L and COD 200 mg/L. Site permits, amendments and the actual discharge route must be confirmed with the Department of Environment and qualified professionals. Do not apply this summary to sewer or shared treatment transfers without review. Absolute temperature cannot measure a temperature difference. NTU cannot establish a solids concentration. Statistical flags and project thresholds cannot certify compliance or industrial safety.

For independent validation, obtain permission and data rights from multiple Bangladesh textile ETPs. Record sampling point, receiving water, units, treatment stage, timestamps, calibration logs and paired laboratory results. Have qualified personnel adjudicate incidents independently of model outputs. Pre-register criteria and freeze the detector before a prospective holdout by plant and time. Report sensitivity, precision, specificity, FPR, F1 and counts by site and event type with site/time-block uncertainty. Evaluate threshold-only and combined alerts separately, including missed events, false alarms per shift and detection delay.
