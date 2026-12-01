package execution

import "regexp"

var diagnosticCredentials = []*regexp.Regexp{
	regexp.MustCompile(`otj_[A-Za-z0-9_-]+`),
	regexp.MustCompile(`(?i)(?:postgres(?:ql)?|https?)://[^\s/@"]+:[^\s/@"]+@`),
	regexp.MustCompile(`(?i)bearer[ \t]+[A-Za-z0-9._~+/=-]+`),
}

// RedactDiagnostic removes credentials from platform-generated messages.
func RedactDiagnostic(text string) string {
	for _, pattern := range diagnosticCredentials {
		text = pattern.ReplaceAllString(text, "[REDACTED]")
	}
	return text
}
