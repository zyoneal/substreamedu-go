package service

import (
	"errors"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"time"
)

const (
	clipMaxAge        = 24 * time.Hour
	clipCacheMaxBytes = 1 << 30
	// Files this fresh may still be written by a parallel extraction.
	clipInUseAge = 2 * time.Minute
)

// clipFileRegex matches finished clips and yt-dlp leftovers, so pruning stays
// safe when the cache falls back to the shared temp directory.
var clipFileRegex = regexp.MustCompile(`^[a-zA-Z0-9_-]{11}_[0-9]+\.[0-9]_[0-9]+\.[0-9]\.`)

// isFreshClip reports whether path holds a usable clip that has not expired.
func isFreshClip(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.Size() > 1024 && time.Since(info.ModTime()) < clipMaxAge
}

// pruneClips deletes expired clips, then the oldest ones until the cache fits maxBytes.
func pruneClips(dir string, now time.Time, maxBytes int64) error {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return err
	}
	var kept []os.FileInfo
	var total int64
	var errs []error
	remove := func(name string) {
		if err := os.Remove(filepath.Join(dir, name)); err != nil && !os.IsNotExist(err) {
			errs = append(errs, err)
		}
	}
	for _, entry := range entries {
		if !clipFileRegex.MatchString(entry.Name()) {
			continue
		}
		info, err := entry.Info()
		if err != nil || !info.Mode().IsRegular() {
			continue
		}
		if now.Sub(info.ModTime()) > clipMaxAge {
			remove(info.Name())
			continue
		}
		total += info.Size()
		kept = append(kept, info)
	}
	sort.Slice(kept, func(i, j int) bool { return kept[i].ModTime().Before(kept[j].ModTime()) })
	for _, info := range kept {
		if total <= maxBytes || now.Sub(info.ModTime()) < clipInUseAge {
			break
		}
		remove(info.Name())
		total -= info.Size()
	}
	return errors.Join(errs...)
}
