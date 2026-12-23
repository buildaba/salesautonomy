#!/usr/bin/env python3
"""
Sales Autonomy — Fixed-Rule A/B Split-Test Decision Engine (Stdlib Only)

Implements disciplined agency CRO math (zero peeking illusions):
  1. Sample Ratio Mismatch (SRM) chi-square check (flags broken 50/50 routing if p < 0.001).
  2. Two-proportion two-sided z-test at 95% confidence (|z| >= 1.96 after fixed runtime).
  3. Early-stop override ONLY for overwhelming signal (|z| >= 2.4 AND >= 200 visitors/arm).
  4. Approximate Bayesian P(variant > control) and 95% worst plausible relative downside.

Usage:
  python3 agency-os/scripts/ab_decision.py \
    --control-n 420 --control-conv 77 \
    --variant-n 415 --variant-conv 100 \
    --days-elapsed 14 --planned-days 14
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from typing import Any


def _norm_cdf(x: float) -> float:
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def _chi2_1df_sf(chi2: float) -> float:
    """Survival function (p-value) for chi-square with 1 degree of freedom."""
    if chi2 <= 0.0:
        return 1.0
    return math.erfc(math.sqrt(chi2 / 2.0))


def evaluate_ab_test(
    control_n: int,
    control_conv: int,
    variant_n: int,
    variant_conv: int,
    days_elapsed: int = 14,
    planned_days: int = 14,
    expected_split: float = 0.5,
) -> dict[str, Any]:
    if control_n <= 0 or variant_n <= 0:
        raise ValueError("Both control_n and variant_n must be > 0.")
    if not (0 <= control_conv <= control_n) or not (0 <= variant_conv <= variant_n):
        raise ValueError("Conversions must be between 0 and visitor count.")
    if not (0.05 <= expected_split <= 0.95):
        raise ValueError("expected_split must be between 0.05 and 0.95.")

    total_n = control_n + variant_n
    exp_control = total_n * (1.0 - expected_split)
    exp_variant = total_n * expected_split
    srm_chi2 = ((control_n - exp_control) ** 2) / exp_control + (
        (variant_n - exp_variant) ** 2
    ) / exp_variant
    srm_p = _chi2_1df_sf(srm_chi2)
    srm_failed = srm_p < 0.001 and total_n >= 100

    p_c = control_conv / control_n
    p_v = variant_conv / variant_n
    abs_diff = p_v - p_c
    rel_lift = (abs_diff / p_c) if p_c > 0 else (1.0 if p_v > 0 else 0.0)

    p_pool = (control_conv + variant_conv) / total_n
    se_pool = math.sqrt(max(1e-12, p_pool * (1.0 - p_pool) * (1.0 / control_n + 1.0 / variant_n)))
    z_score = abs_diff / se_pool if se_pool > 0 else 0.0
    two_sided_p = 2.0 * (1.0 - _norm_cdf(abs(z_score)))

    # Unpooled SE for Bayesian chance-better & worst plausible downside (5th percentile)
    var_c = (p_c * (1.0 - p_c) / control_n) if control_n > 0 else 0.0
    var_v = (p_v * (1.0 - p_v) / variant_n) if variant_n > 0 else 0.0
    se_unpooled = math.sqrt(max(1e-12, var_c + var_v))
    chance_variant_better = _norm_cdf(abs_diff / se_unpooled)

    # 95% lower bound on diff (one-sided 5% tail = -1.6449 * SE)
    lower_diff_95 = abs_diff - 1.6448536269514722 * se_unpooled
    worst_plausible_rel_downside = (lower_diff_95 / p_c) if p_c > 0 else lower_diff_95

    min_sample_met = control_n >= 100 and variant_n >= 100 and (control_conv + variant_conv) >= 15
    early_stop_ready = (
        days_elapsed < planned_days
        and abs(z_score) >= 2.4
        and control_n >= 200
        and variant_n >= 200
        and (control_conv + variant_conv) >= 30
    )

    if srm_failed:
        verdict = "srm_invalid"
        action = (
            "STOP AND FIX ROUTING: Traffic split failed Sample Ratio Mismatch check "
            f"(p={srm_p:.6f}). Do not trust conversion numbers until split is fixed."
        )
    elif early_stop_ready:
        verdict = "ship_variant" if z_score > 0 else "keep_control"
        action = (
            f"EARLY STOP ({verdict.upper()}): |z|={abs(z_score):.2f} >= 2.40 with sufficient volume. "
            + ("Ship variant and log to vertical learning_log.md." if z_score > 0 else "Keep control and log loser.")
        )
    elif days_elapsed < planned_days:
        verdict = "keep_running"
        remaining = planned_days - days_elapsed
        action = (
            f"KEEP RUNNING: {remaining} day(s) left in fixed {planned_days}-day window "
            f"(chance variant better: {chance_variant_better * 100:.1f}%)."
        )
    elif not min_sample_met:
        verdict = "inconclusive"
        action = (
            "EXTEND OR CLOSE AS INCONCLUSIVE: Traffic is too thin to prove a real lift "
            f"({control_n} vs {variant_n} visitors, {control_conv + variant_conv} total conversions)."
        )
    elif abs(z_score) >= 1.959964:
        verdict = "ship_variant" if z_score > 0 else "keep_control"
        action = (
            f"PROVEN VERDICT ({verdict.upper()}): 95% two-sided confidence reached (z={z_score:.2f}, p={two_sided_p:.4f}). "
            + ("Ship variant and roll out across vertical." if z_score > 0 else "Keep control and archive hypothesis.")
        )
    else:
        verdict = "inconclusive"
        action = (
            f"NOT PROVEN AT 95% (z={z_score:.2f}). Chance variant is better: {chance_variant_better * 100:.1f}%, "
            f"worst plausible relative downside: {worst_plausible_rel_downside * 100:.1f}%. Human operator call."
        )

    return {
        "verdict": verdict,
        "action": action,
        "metrics": {
            "control_n": control_n,
            "control_conv": control_conv,
            "control_rate_pct": round(p_c * 100, 2),
            "variant_n": variant_n,
            "variant_conv": variant_conv,
            "variant_rate_pct": round(p_v * 100, 2),
            "relative_lift_pct": round(rel_lift * 100, 2),
            "z_score": round(z_score, 4),
            "p_value": round(two_sided_p, 6),
            "chance_variant_better_pct": round(chance_variant_better * 100, 1),
            "worst_plausible_rel_downside_pct": round(worst_plausible_rel_downside * 100, 1),
            "srm_p_value": round(srm_p, 6),
            "srm_passed": not srm_failed,
            "days_elapsed": days_elapsed,
            "planned_days": planned_days,
        },
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Sales Autonomy A/B Split-Test Decision Script")
    parser.add_argument("--control-n", type=int, required=True)
    parser.add_argument("--control-conv", type=int, required=True)
    parser.add_argument("--variant-n", type=int, required=True)
    parser.add_argument("--variant-conv", type=int, required=True)
    parser.add_argument("--days-elapsed", type=int, default=14)
    parser.add_argument("--planned-days", type=int, default=14)
    parser.add_argument("--expected-split", type=float, default=0.5)
    args = parser.parse_args()

    result = evaluate_ab_test(
        control_n=args.control_n,
        control_conv=args.control_conv,
        variant_n=args.variant_n,
        variant_conv=args.variant_conv,
        days_elapsed=args.days_elapsed,
        planned_days=args.planned_days,
        expected_split=args.expected_split,
    )
    print(json.dumps(result, indent=2))
    return 0 if result["verdict"] != "srm_invalid" else 2


if __name__ == "__main__":
    sys.exit(main())
