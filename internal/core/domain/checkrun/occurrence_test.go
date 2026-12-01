package checkrun

import "testing"

func TestOccurrenceRunID(t *testing.T) {
	for _, tc := range []struct {
		name, key, want string
	}{
		{"digest", "5b1cf2c4a0d9e8f7a6b5c4d3e2f10a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f", "5b1cf2c4-a0d9-e8f7-a6b5-c4d3e2f10a9b"},
		{"legacy short key", "short", "f9b0078b-5df5-96d2-ea19-010c001bbd00"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := OccurrenceRunID(tc.key); got != tc.want {
				t.Fatalf("OccurrenceRunID(%q) = %q, want %q", tc.key, got, tc.want)
			}
		})
	}
}
