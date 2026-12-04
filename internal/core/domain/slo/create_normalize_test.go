package slo

import (
	"math"
	"strings"
	"testing"
	"time"

	"orbitjob/internal/domain/validation"
)

func TestNormalizeCreateStoredPrecision(t *testing.T) {
	for _, tc := range []struct {
		name               string
		target, fast, slow float64
		invalidField       string
	}{
		{"four-place target and two-place rates", 0.9999, 14.41, 1.15, ""},
		{"storage and API boundaries", 0.0001, 9999.99, 0.10, ""},
		{"target rounds up to one", 0.99999, 0, 0, "target"},
		{"thresholds collapse at storage precision", 0.99, 2.002, 2.001, "alert_fast_burn_rate"},
		{"slow rate loses precision", 0.99, 3, 2.001, "alert_slow_burn_rate"},
		{"fast rate overflows", 0.99, 10000, 2, "alert_fast_burn_rate"},
		{"slow rate overflows", 0.99, 9999.99, 10000, "alert_slow_burn_rate"},
		{"slow rate below minimum", 0.99, 2, 0.09, "alert_slow_burn_rate"},
		{"nonfinite rate", 0.99, 14.4, math.NaN(), "alert_slow_burn_rate"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			spec, err := NormalizeCreate(CreateInput{Name: "availability", SLIID: 1, WindowDuration: time.Hour,
				Target: tc.target, AlertFastBurnRate: tc.fast, AlertSlowBurnRate: tc.slow})
			if tc.invalidField == "" {
				if err != nil || spec.Target != tc.target || spec.AlertFastBurnRate != tc.fast || spec.AlertSlowBurnRate != tc.slow {
					t.Fatalf("stored values changed: spec=%+v err=%v", spec, err)
				}
				return
			}
			var fieldErr *validation.Error
			if !validation.As(err, &fieldErr) || fieldErr.Field != tc.invalidField {
				t.Fatalf("error=%v; want validation for %s", err, tc.invalidField)
			}
		})
	}
}

func TestNormalizeCreate_Valid(t *testing.T) {
	spec, err := NormalizeCreate(CreateInput{
		Name:           "api-uptime-slo",
		SLIID:          1,
		Target:         0.999,
		WindowType:     WindowTypeRolling,
		WindowDuration: 30 * 24 * time.Hour,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if spec.Name != "api-uptime-slo" {
		t.Errorf("name = %q, want %q", spec.Name, "api-uptime-slo")
	}
	if spec.SLIID != 1 {
		t.Errorf("sli_id = %d, want %d", spec.SLIID, 1)
	}
	if spec.Target != 0.999 {
		t.Errorf("target = %f, want %f", spec.Target, 0.999)
	}
	if spec.WindowType != WindowTypeRolling {
		t.Errorf("window_type = %q, want %q", spec.WindowType, WindowTypeRolling)
	}
	if spec.WindowDuration != 30*24*time.Hour {
		t.Errorf("window_duration = %v, want %v", spec.WindowDuration, 30*24*time.Hour)
	}
}

func TestNormalizeCreate_MissingName(t *testing.T) {
	_, err := NormalizeCreate(CreateInput{
		Name:           "   ",
		SLIID:          1,
		Target:         0.999,
		WindowType:     WindowTypeRolling,
		WindowDuration: 30 * 24 * time.Hour,
	})
	if err == nil {
		t.Fatal("expected error for missing name")
	}
	if !validation.Is(err) {
		t.Fatalf("expected validation error, got %T", err)
	}
	var vErr *validation.Error
	if !validation.As(err, &vErr) {
		t.Fatal("expected error to unwrap as validation.Error")
	}
	if vErr.Field != "name" {
		t.Errorf("field = %q, want %q", vErr.Field, "name")
	}
}

func TestNormalizeCreate_InvalidSLIID(t *testing.T) {
	_, err := NormalizeCreate(CreateInput{
		Name:           "test",
		SLIID:          0,
		Target:         0.999,
		WindowType:     WindowTypeRolling,
		WindowDuration: 30 * 24 * time.Hour,
	})
	if err == nil {
		t.Fatal("expected error for invalid sli_id")
	}
	if !validation.Is(err) {
		t.Fatalf("expected validation error, got %T", err)
	}
	var vErr *validation.Error
	if !validation.As(err, &vErr) {
		t.Fatal("expected error to unwrap as validation.Error")
	}
	if vErr.Field != "sli_id" {
		t.Errorf("field = %q, want %q", vErr.Field, "sli_id")
	}
}

func TestNormalizeCreate_TargetOutOfRange(t *testing.T) {
	tests := []struct {
		name   string
		target float64
	}{
		{"zero", 0},
		{"too_small", 0.00001},
		{"above_one", 1.0001},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := NormalizeCreate(CreateInput{
				Name:           "test",
				SLIID:          1,
				Target:         tt.target,
				WindowType:     WindowTypeRolling,
				WindowDuration: 30 * 24 * time.Hour,
			})
			if err == nil {
				t.Fatal("expected error for target out of range")
			}
			if !validation.Is(err) {
				t.Fatalf("expected validation error, got %T", err)
			}
			var vErr *validation.Error
			if !validation.As(err, &vErr) {
				t.Fatal("expected error to unwrap as validation.Error")
			}
			if vErr.Field != "target" {
				t.Errorf("field = %q, want %q", vErr.Field, "target")
			}
		})
	}
}

func TestNormalizeCreate_TargetBoundary(t *testing.T) {
	// Exactly MinTarget should work (inclusive lower bound)
	_, err := NormalizeCreate(CreateInput{
		Name:           "test",
		SLIID:          1,
		Target:         MinTarget,
		WindowType:     WindowTypeRolling,
		WindowDuration: 30 * 24 * time.Hour,
	})
	if err != nil {
		t.Fatalf("unexpected error for target at min: %v", err)
	}

	// MinTarget + epsilon should work
	_, err = NormalizeCreate(CreateInput{
		Name:           "test",
		SLIID:          1,
		Target:         MinTarget + 0.0001,
		WindowType:     WindowTypeRolling,
		WindowDuration: 30 * 24 * time.Hour,
	})
	if err != nil {
		t.Fatalf("unexpected error for target just above min: %v", err)
	}

	// Exactly MaxTarget should work
	_, err = NormalizeCreate(CreateInput{
		Name:           "test",
		SLIID:          1,
		Target:         MaxTarget,
		WindowType:     WindowTypeRolling,
		WindowDuration: 30 * 24 * time.Hour,
	})
	if err != nil {
		t.Fatalf("unexpected error for target at max: %v", err)
	}
}

func TestNormalizeCreate_InvalidWindowType(t *testing.T) {
	_, err := NormalizeCreate(CreateInput{
		Name:           "test",
		SLIID:          1,
		Target:         0.999,
		WindowType:     "invalid",
		WindowDuration: 30 * 24 * time.Hour,
	})
	if err == nil {
		t.Fatal("expected error for invalid window_type")
	}
	if !validation.Is(err) {
		t.Fatalf("expected validation error, got %T", err)
	}
	var vErr *validation.Error
	if !validation.As(err, &vErr) {
		t.Fatal("expected error to unwrap as validation.Error")
	}
	if vErr.Field != "window_type" {
		t.Errorf("field = %q, want %q", vErr.Field, "window_type")
	}
}

func TestNormalizeCreate_NegativeWindowDuration(t *testing.T) {
	_, err := NormalizeCreate(CreateInput{
		Name:           "test",
		SLIID:          1,
		Target:         0.999,
		WindowType:     WindowTypeRolling,
		WindowDuration: -1 * time.Hour,
	})
	if err == nil {
		t.Fatal("expected error for negative window_duration")
	}
	if !validation.Is(err) {
		t.Fatalf("expected validation error, got %T", err)
	}
	var vErr *validation.Error
	if !validation.As(err, &vErr) {
		t.Fatal("expected error to unwrap as validation.Error")
	}
	if vErr.Field != "window_duration" {
		t.Errorf("field = %q, want %q", vErr.Field, "window_duration")
	}
}

func TestNormalizeCreate_ZeroWindowDuration(t *testing.T) {
	_, err := NormalizeCreate(CreateInput{
		Name:           "test",
		SLIID:          1,
		Target:         0.999,
		WindowType:     WindowTypeRolling,
		WindowDuration: 0,
	})
	if err == nil {
		t.Fatal("expected error for zero window_duration")
	}
	if !validation.Is(err) {
		t.Fatalf("expected validation error, got %T", err)
	}
}

func TestNormalizeCreate_SlowBurnGreaterThanFastBurn(t *testing.T) {
	_, err := NormalizeCreate(CreateInput{
		Name:              "test",
		SLIID:             1,
		Target:            0.999,
		WindowType:        WindowTypeRolling,
		WindowDuration:    30 * 24 * time.Hour,
		AlertFastBurnRate: 5.0,
		AlertSlowBurnRate: 10.0,
	})
	if err == nil {
		t.Fatal("expected error when slow_burn >= fast_burn")
	}
	if !validation.Is(err) {
		t.Fatalf("expected validation error, got %T", err)
	}
	var vErr *validation.Error
	if !validation.As(err, &vErr) {
		t.Fatal("expected error to unwrap as validation.Error")
	}
	if vErr.Field != "alert_slow_burn_rate" {
		t.Errorf("field = %q, want %q", vErr.Field, "alert_slow_burn_rate")
	}
}

func TestNormalizeCreate_SlowBurnEqualToFastBurn(t *testing.T) {
	_, err := NormalizeCreate(CreateInput{
		Name:              "test",
		SLIID:             1,
		Target:            0.999,
		WindowType:        WindowTypeRolling,
		WindowDuration:    30 * 24 * time.Hour,
		AlertFastBurnRate: 5.0,
		AlertSlowBurnRate: 5.0,
	})
	if err == nil {
		t.Fatal("expected error when slow_burn == fast_burn")
	}
	if !validation.Is(err) {
		t.Fatalf("expected validation error, got %T", err)
	}
}

func TestNormalizeCreate_DefaultBurnRates(t *testing.T) {
	spec, err := NormalizeCreate(CreateInput{
		Name:           "test",
		SLIID:          1,
		Target:         0.999,
		WindowType:     WindowTypeRolling,
		WindowDuration: 30 * 24 * time.Hour,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if spec.AlertFastBurnRate != DefaultFastBurnRate {
		t.Errorf("default fast_burn = %f, want %f", spec.AlertFastBurnRate, DefaultFastBurnRate)
	}
	if spec.AlertSlowBurnRate != DefaultSlowBurnRate {
		t.Errorf("default slow_burn = %f, want %f", spec.AlertSlowBurnRate, DefaultSlowBurnRate)
	}
}

func TestNormalizeCreate_CustomBurnRates(t *testing.T) {
	spec, err := NormalizeCreate(CreateInput{
		Name:              "test",
		SLIID:             1,
		Target:            0.999,
		WindowType:        WindowTypeRolling,
		WindowDuration:    30 * 24 * time.Hour,
		AlertFastBurnRate: 20.0,
		AlertSlowBurnRate: 3.0,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if spec.AlertFastBurnRate != 20.0 {
		t.Errorf("fast_burn = %f, want %f", spec.AlertFastBurnRate, 20.0)
	}
	if spec.AlertSlowBurnRate != 3.0 {
		t.Errorf("slow_burn = %f, want %f", spec.AlertSlowBurnRate, 3.0)
	}
}

func TestNormalizeCreate_DefaultWindowType(t *testing.T) {
	spec, err := NormalizeCreate(CreateInput{
		Name:           "test",
		SLIID:          1,
		Target:         0.999,
		WindowDuration: 30 * 24 * time.Hour,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if spec.WindowType != WindowTypeRolling {
		t.Errorf("default window_type = %q, want %q", spec.WindowType, WindowTypeRolling)
	}
}

func TestNormalizeCreate_NameTooLong(t *testing.T) {
	_, err := NormalizeCreate(CreateInput{
		Name:           strings.Repeat("a", MaxNameLength+1),
		SLIID:          1,
		Target:         0.999,
		WindowType:     WindowTypeRolling,
		WindowDuration: 30 * 24 * time.Hour,
	})
	if err == nil {
		t.Fatal("expected error for name too long")
	}
	if !validation.Is(err) {
		t.Fatalf("expected validation error, got %T", err)
	}
	var vErr *validation.Error
	if !validation.As(err, &vErr) {
		t.Fatal("expected error to unwrap as validation.Error")
	}
	if vErr.Field != "name" {
		t.Errorf("field = %q, want %q", vErr.Field, "name")
	}
}

func TestNormalizeCreate_NegativeSLIID(t *testing.T) {
	_, err := NormalizeCreate(CreateInput{
		Name:           "test",
		SLIID:          -1,
		Target:         0.999,
		WindowType:     WindowTypeRolling,
		WindowDuration: 30 * 24 * time.Hour,
	})
	if err == nil {
		t.Fatal("expected error for negative sli_id")
	}
	if !validation.Is(err) {
		t.Fatalf("expected validation error, got %T", err)
	}
	var vErr *validation.Error
	if !validation.As(err, &vErr) {
		t.Fatal("expected error to unwrap as validation.Error")
	}
	if vErr.Field != "sli_id" {
		t.Errorf("field = %q, want %q", vErr.Field, "sli_id")
	}
}
