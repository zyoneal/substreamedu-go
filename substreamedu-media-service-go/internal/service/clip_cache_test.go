package service

import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

func TestPruneClips(t *testing.T) {
	dir, now := t.TempDir(), time.Now()
	add := func(name string, age time.Duration) {
		path := filepath.Join(dir, name)
		assert.NoError(t, os.WriteFile(path, make([]byte, 100), 0o600))
		assert.NoError(t, os.Chtimes(path, now.Add(-age), now.Add(-age)))
	}
	add("aaaaaaaaaaa_0.0_10.0.mp4", 25*time.Hour)
	add("bbbbbbbbbbb_0.0_10.0.f137.mp4.part", 25*time.Hour)
	add("ccccccccccc_0.0_10.0.mp4", 3*time.Hour)
	add("ddddddddddd_0.0_10.0.mp4", 2*time.Hour)
	add("eeeeeeeeeee_0.0_10.0.mp4", time.Second)
	add("unrelated.mp4", 48*time.Hour)

	assert.NoError(t, pruneClips(dir, now, 200))

	entries, err := os.ReadDir(dir)
	assert.NoError(t, err)
	names := make([]string, 0, len(entries))
	for _, e := range entries {
		names = append(names, e.Name())
	}
	assert.Equal(t, []string{"ddddddddddd_0.0_10.0.mp4", "eeeeeeeeeee_0.0_10.0.mp4", "unrelated.mp4"}, names)
}
