package repository

import (
	"strings"
	"testing"
)

func TestClaimPendingOutboxQueryInvariants(t *testing.T) {
	t.Parallel()

	requiredClauses := []string{
		"FOR UPDATE SKIP LOCKED",
		"status = 'PENDING'",
		"next_retry_at <= NOW()",
		"status = 'PROCESSING'",
		"locked_until IS NOT NULL AND locked_until <= NOW()",
		"SET status = 'PROCESSING'",
		"locked_until = NOW()",
		"RETURNING",
		"o.retry_count",
		"o.next_retry_at",
		"o.locked_until",
		"o.last_error",
	}

	for _, clause := range requiredClauses {
		if !strings.Contains(claimPendingOutboxQuery, clause) {
			t.Errorf("claimPendingOutboxQuery missing required clause %q", clause)
		}
	}
}
