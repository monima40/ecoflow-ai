import logging
import math
import os

from .predict import predict_water_quality


LOGGER = logging.getLogger(__name__)

# DEMO ONLY: These are temporary demonstration values, not Bangladesh
# environmental discharge standards. Replace them with verified limits using
# the environment variables listed below.
DEMO_THRESHOLDS = {
    "ph": {
        "warning_min": 6.5,
        "warning_max": 8.5,
        "critical_min": 5.5,
        "critical_max": 9.5,
    },
    "temperature": {
        "warning_min": 20.0,
        "warning_max": 35.0,
        "critical_min": 15.0,
        "critical_max": 40.0,
    },
    "turbidity": {
        "warning_min": 0.0,
        "warning_max": 30.0,
        "critical_min": 0.0,
        "critical_max": 50.0,
    },
}

THRESHOLD_ENVIRONMENT_VARIABLES = {
    "ph": {
        "warning_min": "RISK_PH_WARNING_MIN",
        "warning_max": "RISK_PH_WARNING_MAX",
        "critical_min": "RISK_PH_CRITICAL_MIN",
        "critical_max": "RISK_PH_CRITICAL_MAX",
    },
    "temperature": {
        "warning_min": "RISK_TEMPERATURE_WARNING_MIN",
        "warning_max": "RISK_TEMPERATURE_WARNING_MAX",
        "critical_min": "RISK_TEMPERATURE_CRITICAL_MIN",
        "critical_max": "RISK_TEMPERATURE_CRITICAL_MAX",
    },
    "turbidity": {
        "warning_min": "RISK_TURBIDITY_WARNING_MIN",
        "warning_max": "RISK_TURBIDITY_WARNING_MAX",
        "critical_min": "RISK_TURBIDITY_CRITICAL_MIN",
        "critical_max": "RISK_TURBIDITY_CRITICAL_MAX",
    },
}


def get_threshold_configuration():
    """Load threshold limits from environment variables or demo defaults."""
    limits = {}

    for parameter, limit_names in THRESHOLD_ENVIRONMENT_VARIABLES.items():
        limits[parameter] = {}
        for limit_name, environment_variable in limit_names.items():
            default_value = DEMO_THRESHOLDS[parameter][limit_name]
            raw_value = os.getenv(environment_variable, str(default_value))
            limits[parameter][limit_name] = float(raw_value)

    _validate_threshold_configuration(limits)

    return {
        "source": os.getenv(
            "RISK_THRESHOLD_SOURCE",
            "DEMO ONLY, NOT REGULATORY LIMITS",
        ),
        "limits": limits,
    }


def _validate_threshold_configuration(limits):
    """Check that configured limits are finite and ordered."""
    for parameter, values in limits.items():
        for limit_name, value in values.items():
            if not math.isfinite(value):
                raise ValueError(
                    f"{parameter} {limit_name} must be a finite number"
                )

        if values["critical_min"] > values["warning_min"]:
            raise ValueError(
                f"{parameter} critical_min cannot exceed warning_min"
            )
        if values["warning_min"] > values["warning_max"]:
            raise ValueError(
                f"{parameter} warning_min cannot exceed warning_max"
            )
        if values["warning_max"] > values["critical_max"]:
            raise ValueError(
                f"{parameter} warning_max cannot exceed critical_max"
            )


def _validate_reading(value, parameter_name):
    """Convert a sensor reading to a finite float."""
    if value is None:
        raise ValueError(f"{parameter_name} is missing")

    if isinstance(value, bool):
        raise ValueError(f"{parameter_name} must be a number")

    try:
        number = float(value)
    except (TypeError, ValueError) as error:
        raise ValueError(f"{parameter_name} must be a number") from error

    if not math.isfinite(number):
        raise ValueError(f"{parameter_name} must be a finite number")

    return number


def _check_parameter_threshold(parameter_name, value, limits):
    """Check one reading against warning and critical limits."""
    if value < limits["critical_min"] or value > limits["critical_max"]:
        level = "CRITICAL"
        message = (
            f"{parameter_name} is outside the configured critical range "
            f"({limits['critical_min']} to {limits['critical_max']})."
        )
    elif value < limits["warning_min"] or value > limits["warning_max"]:
        level = "WARNING"
        message = (
            f"{parameter_name} is outside the configured warning range "
            f"({limits['warning_min']} to {limits['warning_max']})."
        )
    else:
        level = "NORMAL"
        message = f"{parameter_name} is within the configured normal range."

    return {
        "level": level,
        "message": message,
        "limits": limits,
    }


def check_thresholds(ph, temperature, turbidity, configuration=None):
    """Run the threshold layer independently from ML anomaly detection."""
    if configuration is None:
        configuration = get_threshold_configuration()

    limits = configuration["limits"]
    return {
        "ph": _check_parameter_threshold("pH", ph, limits["ph"]),
        "temperature": _check_parameter_threshold(
            "Temperature",
            temperature,
            limits["temperature"],
        ),
        "turbidity": _check_parameter_threshold(
            "Turbidity",
            turbidity,
            limits["turbidity"],
        ),
    }


def _get_highest_risk(threshold_results, ml_is_anomaly):
    """Combine the separate threshold and ML assessment layers."""
    if any(
        result["level"] == "CRITICAL"
        for result in threshold_results.values()
    ):
        return "CRITICAL"

    if ml_is_anomaly or any(
        result["level"] == "WARNING"
        for result in threshold_results.values()
    ):
        return "WARNING"

    return "NORMAL"


def _build_alerts_and_actions(
    overall_risk,
    threshold_results,
    ml_anomaly_status,
):
    """Create operator-facing alerts and recommended actions."""
    alerts = []
    actions = []

    for parameter_name, result in threshold_results.items():
        if result["level"] != "NORMAL":
            alerts.append(result["message"])

    if ml_anomaly_status == "POTENTIAL ANOMALY":
        alerts.append(
            "The ML model detected a potential anomaly. "
            "This does not prove that the water is unsafe."
        )

    if overall_risk == "CRITICAL":
        actions.append(
            "Stop or hold discharge and investigate the critical reading."
        )
        actions.append(
            "Verify sensor readings and follow the site's approved response procedure."
        )
    elif overall_risk == "WARNING":
        actions.append(
            "Review the reading, verify sensors, and inspect the ETP process."
        )
        actions.append(
            "Continue monitoring and escalate if readings remain abnormal."
        )
    else:
        actions.append(
            "Continue routine monitoring and record the reading."
        )

    if ml_anomaly_status == "POTENTIAL ANOMALY":
        actions.append(
            "Investigate the ML anomaly separately from regulatory compliance."
        )

    return alerts, actions


def _error_response(error_message):
    """Return a safe warning response when assessment cannot complete."""
    return {
        "ph": None,
        "temperature": None,
        "turbidity": None,
        "ml_anomaly_status": "UNKNOWN",
        "anomaly_score": None,
        "threshold_results": {},
        "overall_risk_level": "WARNING",
        "alert_messages": [error_message],
        "recommended_operator_actions": [
            "Check the sensor readings and risk configuration.",
            "Do not use this result as a compliance decision.",
        ],
        "threshold_configuration": {
            "source": "DEMO ONLY, NOT REGULATORY LIMITS",
            "limits": {},
        },
    }


def assess_water_quality(ph, temperature, turbidity):
    """Assess ML anomaly status, thresholds, and combined operator risk."""
    try:
        validated_ph = _validate_reading(ph, "pH")
        validated_temperature = _validate_reading(
            temperature,
            "Temperature",
        )
        validated_turbidity = _validate_reading(
            turbidity,
            "Turbidity",
        )

        configuration = get_threshold_configuration()
        threshold_results = check_thresholds(
            validated_ph,
            validated_temperature,
            validated_turbidity,
            configuration,
        )

        ml_result = predict_water_quality(
            ph=validated_ph,
            temperature=validated_temperature,
            turbidity=validated_turbidity,
        )
        ml_anomaly_status = ml_result["status"]
        anomaly_score = ml_result["anomaly_score"]
        ml_is_anomaly = ml_result["prediction"] == -1

        overall_risk = _get_highest_risk(
            threshold_results,
            ml_is_anomaly,
        )
        alerts, actions = _build_alerts_and_actions(
            overall_risk,
            threshold_results,
            ml_anomaly_status,
        )

        return {
            "ph": validated_ph,
            "temperature": validated_temperature,
            "turbidity": validated_turbidity,
            "ml_anomaly_status": ml_anomaly_status,
            "anomaly_score": anomaly_score,
            "threshold_results": threshold_results,
            "overall_risk_level": overall_risk,
            "alert_messages": alerts,
            "recommended_operator_actions": actions,
            "threshold_configuration": configuration,
        }

    except (TypeError, ValueError) as error:
        LOGGER.warning("Water quality assessment input error: %s", error)
        return _error_response(str(error))
    except Exception:
        LOGGER.exception("Unexpected water quality assessment error")
        return _error_response(
            "Unexpected assessment error. The reading was not classified."
        )
