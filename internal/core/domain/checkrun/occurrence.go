package checkrun

import (
	"crypto/sha256"
	"encoding/hex"
)

// OccurrenceRunID derives the read model UUID from the ledger occurrence key.
// Keep the derivation stable for results that have already been recorded.
func OccurrenceRunID(occurrenceKey string) string {
	digest := occurrenceKey
	if len(digest) != sha256.Size*2 {
		sum := sha256.Sum256([]byte(occurrenceKey))
		digest = hex.EncodeToString(sum[:])
	}
	return digest[0:8] + "-" + digest[8:12] + "-" + digest[12:16] + "-" + digest[16:20] + "-" + digest[20:32]
}
