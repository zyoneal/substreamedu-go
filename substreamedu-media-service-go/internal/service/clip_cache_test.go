package service

import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"go.uber.org/zap"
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

func TestPruneClipsRemovesExpiredUnderTheSizeLimit(t *testing.T) {
	dir, now := t.TempDir(), time.Now()
	path := filepath.Join(dir, "aaaaaaaaaaa_0.0_10.0.mp4")
	assert.NoError(t, os.WriteFile(path, []byte("clip"), 0o600))
	assert.NoError(t, os.Chtimes(path, now.Add(-25*time.Hour), now.Add(-25*time.Hour)))

	assert.NoError(t, pruneClips(dir, now, clipCacheMaxBytes))
	assert.NoFileExists(t, path)
}

func TestPruneClipsKeepsFilesInUseOverTheSizeLimit(t *testing.T) {
	dir, now := t.TempDir(), time.Now()
	path := filepath.Join(dir, "aaaaaaaaaaa_0.0_10.0.mp4")
	assert.NoError(t, os.WriteFile(path, []byte("clip"), 0o600))
	assert.NoError(t, os.Chtimes(path, now.Add(-time.Minute), now.Add(-time.Minute)))

	assert.NoError(t, pruneClips(dir, now, 0))
	assert.FileExists(t, path)
}

func TestIsFreshClip(t *testing.T) {
	path := filepath.Join(t.TempDir(), "clip.mp4")
	assert.False(t, isFreshClip(path), "missing")
	for _, tc := range []struct {
		name string
		size int
		age  time.Duration
		want bool
	}{
		{"recent", 2048, time.Hour, true},
		{"expired", 2048, 25 * time.Hour, false},
		{"truncated", 10, time.Hour, false},
	} {
		assert.NoError(t, os.WriteFile(path, make([]byte, tc.size), 0o600))
		at := time.Now().Add(-tc.age)
		assert.NoError(t, os.Chtimes(path, at, at))
		assert.Equal(t, tc.want, isFreshClip(path), tc.name)
	}
}

func TestGetClipNeverReturnsAnExpiredFile(t *testing.T) {
	const freshClip = `head -c 2048 /dev/zero > "$out"`
	for _, tc := range []struct {
		name, script string
		wantErr      bool
	}{
		{"extraction replaces the expired clip", freshClip, false},
		{"failed extraction leaves an expired file", freshClip + `; touch -t 202001010000 "$out"; exit 1`, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			tmp, bin := t.TempDir(), t.TempDir()
			t.Setenv("TMPDIR", tmp)
			t.Setenv("PATH", bin+string(os.PathListSeparator)+os.Getenv("PATH"))
			script := "#!/bin/sh\nwhile [ \"$1\" != -o ]; do shift; done\nout=$2\n" + tc.script + "\n"
			assert.NoError(t, os.WriteFile(filepath.Join(bin, "yt-dlp"), []byte(script), 0o700))

			cached := filepath.Join(tmp, "substream_clips", "dQw4w9WgXcQ_0.0_10.0.mp4")
			assert.NoError(t, os.MkdirAll(filepath.Dir(cached), 0o700))
			assert.NoError(t, os.WriteFile(cached, make([]byte, 4096), 0o600))
			old := time.Now().Add(-25 * time.Hour)
			assert.NoError(t, os.Chtimes(cached, old, old))

			path, err := NewYouTubeService(nil, zap.NewNop()).GetClip(t.Context(), "dQw4w9WgXcQ", 0, 10)
			if tc.wantErr {
				assert.Error(t, err)
				return
			}
			assert.NoError(t, err)
			info, err := os.Stat(path)
			assert.NoError(t, err)
			assert.EqualValues(t, 2048, info.Size(), "the expired 4096-byte clip must not be served")
		})
	}
}
