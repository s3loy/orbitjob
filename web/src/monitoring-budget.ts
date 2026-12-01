// The evaluator uses one stored cap for clipped burn and for failures with zero allowance.
export const burnRateReportingLimit = 999_999;

export function burnRateLabel(value: number) {
  return value === burnRateReportingLimit ? 'At reporting limit' : `${value}×`;
}
const evaluationReasons = new Map([
  ['no_samples', 'There were no eligible observations in this window.'],
  ['source_inactive', 'The monitoring source was inactive when this budget was evaluated.'],
  [
    'missing_timing',
    'The monitoring source did not provide the timing evidence required for this indicator.',
  ],
  ['stale', 'The latest observation was too old for this evaluation.'],
  ['dependency_unavailable', 'A dependency required for this evaluation was unavailable.'],
]);

export function budgetReasonLabel(reason?: string) {
  return reason ? evaluationReasons.get(reason) : undefined;
}
