// Package jobschedule parses ScheduledJob calendars for execution and review.
package jobschedule

import (
	"fmt"
	"strings"
	"time"
	_ "time/tzdata"

	"github.com/robfig/cron/v3"
)

func Parse(expression string) (cron.Schedule, error) {
	if (strings.HasPrefix(expression, "CRON_TZ=") || strings.HasPrefix(expression, "TZ=")) &&
		!strings.Contains(expression, " ") {
		return nil, fmt.Errorf("a schedule with a time zone requires a cron expression")
	}
	return cron.ParseStandard(expression)
}

type SchedulePreview struct {
	TimeZone     string      `json:"time_zone"`
	CalculatedAt time.Time   `json:"calculated_at"`
	Upcoming     []time.Time `json:"upcoming"`
}

// PreviewDetails pairs the future calendar occurrences with the input clock.
func PreviewDetails(expression string, after time.Time) *SchedulePreview {
	if expression == "" {
		return nil
	}
	after = after.UTC()
	zone, upcoming := Preview(expression, after)
	if len(upcoming) == 0 {
		return nil
	}
	return &SchedulePreview{TimeZone: zone, CalculatedAt: after, Upcoming: upcoming}
}

// Preview calculates upcoming calendar occurrences from the UTC clock used by
// the scheduler. Duration descriptors have no fixed calendar to preview.
func Preview(expression string, after time.Time) (string, []time.Time) {
	parsed, err := Parse(expression)
	if err != nil {
		return "", nil
	}
	calendar, ok := parsed.(*cron.SpecSchedule)
	if !ok {
		return "", nil
	}
	zone := "UTC"
	if calendar.Location != time.Local {
		zone = calendar.Location.String()
	}
	after = after.UTC()
	var upcoming []time.Time
	for range 3 {
		after = calendar.Next(after)
		if after.IsZero() {
			break
		}
		upcoming = append(upcoming, after.UTC())
	}
	return zone, upcoming
}
