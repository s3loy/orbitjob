package slo

import (
	"fmt"
	"math"
	"strings"

	"orbitjob/internal/domain/validation"
)

// NormalizeCreate validates and normalizes a CreateInput into a CreateSpec.
func NormalizeCreate(in CreateInput) (CreateSpec, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return CreateSpec{}, validation.New("name", "name is required")
	}
	if len(name) > MaxNameLength {
		return CreateSpec{}, validation.New("name", fmt.Sprintf("name must be at most %d characters", MaxNameLength))
	}

	if in.SLIID <= 0 {
		return CreateSpec{}, validation.New("sli_id", "sli_id must be positive")
	}

	if math.IsNaN(in.Target) || math.IsInf(in.Target, 0) || in.Target < MinTarget || in.Target > MaxTarget {
		return CreateSpec{}, validation.New("target", fmt.Sprintf("target must be in range [%.4f, %.1f]", MinTarget, MaxTarget))
	}
	if math.Round(in.Target*10000)/10000 != in.Target {
		return CreateSpec{}, validation.New("target", "target must have at most four decimal places")
	}

	windowType := in.WindowType
	if windowType == "" {
		windowType = WindowTypeRolling
	}
	if !ValidWindowTypes[windowType] {
		return CreateSpec{}, validation.New("window_type", fmt.Sprintf("unsupported window_type: %s", windowType))
	}

	windowDuration := in.WindowDuration
	if err := ValidateWindowDuration(windowDuration); err != nil {
		return CreateSpec{}, err
	}

	fastBurn, err := normalizeBurnRate("alert_fast_burn_rate", in.AlertFastBurnRate, DefaultFastBurnRate)
	if err != nil {
		return CreateSpec{}, err
	}
	slowBurn, err := normalizeBurnRate("alert_slow_burn_rate", in.AlertSlowBurnRate, DefaultSlowBurnRate)
	if err != nil {
		return CreateSpec{}, err
	}

	if slowBurn >= fastBurn {
		return CreateSpec{}, validation.New("alert_slow_burn_rate", "slow burn rate must be less than fast burn rate")
	}

	return CreateSpec{
		Name:              name,
		Description:       in.Description,
		ResourceGroupID:   strings.TrimSpace(in.ResourceGroupID),
		SLIID:             in.SLIID,
		Target:            in.Target,
		WindowType:        windowType,
		WindowDuration:    windowDuration,
		AlertFastBurnRate: fastBurn,
		AlertSlowBurnRate: slowBurn,
	}, nil
}

func normalizeBurnRate(field string, rate, defaultRate float64) (float64, error) {
	if rate == 0 {
		return defaultRate, nil
	}
	if !(rate >= 0.1 && rate <= 9999.99) || math.Round(rate*100)/100 != rate {
		return 0, validation.New(field, "burn rate must be between 0.1 and 9999.99 with at most two decimal places")
	}
	return rate, nil
}
