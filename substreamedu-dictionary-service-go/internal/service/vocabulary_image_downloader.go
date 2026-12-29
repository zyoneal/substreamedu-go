package service

import (
	"context"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"
	"go.uber.org/zap"
)

// IsSafePublicImageURL validates that the given URL uses http/https, does not point to
// localhost, internal Docker services, private IP ranges (RFC 1918), link-local, loopback, or cloud metadata.
func IsSafePublicImageURL(rawURL string) bool {
	parsed, err := url.Parse(rawURL)
	if err != nil {
		return false
	}
	if parsed.Scheme != "http" && parsed.Scheme != "https" {
		return false
	}
	hostname := strings.ToLower(parsed.Hostname())
	if hostname == "" || hostname == "localhost" {
		return false
	}

	// Block known container / infrastructure hostnames
	internalHosts := map[string]bool{
		"localhost":            true,
		"iam-service":          true,
		"dictionary-service":   true,
		"media-service":        true,
		"notification-service": true,
		"gateway":              true,
		"caddy":                true,
		"postgres":             true,
		"redis":                true,
		"kafka":                true,
		"jaeger":               true,
		"prometheus":           true,
		"grafana":              true,
		"host.docker.internal": true,
	}
	if internalHosts[hostname] {
		return false
	}

	// Direct IP parse or DNS lookup
	if ip := net.ParseIP(hostname); ip != nil {
		if ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsUnspecified() {
			return false
		}
		return true
	}

	ips, err := net.LookupIP(hostname)
	if err != nil || len(ips) == 0 {
		return false
	}
	for _, ip := range ips {
		if ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsUnspecified() {
			return false
		}
	}
	return true
}

func (s *VocabularyService) downloadAndStoreImageAsync(cardID int64, productionCardID int64, remoteURL string) {
	if remoteURL == "" || !IsSafePublicImageURL(remoteURL) {
		s.logger.Warn("Refusing image download: URL is empty or failed SSRF safety check", zap.String("url", remoteURL))
		return
	}

	go func() {
		select {
		case s.imageDownloadSem <- struct{}{}:
			defer func() { <-s.imageDownloadSem }()
		case <-time.After(5 * time.Second):
			s.logger.Warn("Image download worker pool full, skipping async image download", zap.Int64("cardID", cardID))
			return
		}

		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()

		s.logger.Info("Starting background image download", zap.Int64("cardID", cardID), zap.String("url", remoteURL))

		mediaDir := os.Getenv("SHARED_MEDIA_DIR")
		if mediaDir == "" {
			mediaDir = "/var/www/shared_media"
		}

		targetDir := filepath.Join(mediaDir, "images", "words")
		if err := os.MkdirAll(targetDir, 0755); err != nil {
			s.logger.Error("Failed to create shared media directory", zap.Error(err), zap.String("dir", targetDir))
			return
		}

		ext := ".png"
		if strings.Contains(strings.ToLower(remoteURL), ".jpg") || strings.Contains(strings.ToLower(remoteURL), ".jpeg") {
			ext = ".jpg"
		} else if strings.Contains(strings.ToLower(remoteURL), ".webp") {
			ext = ".webp"
		}

		req, err := http.NewRequestWithContext(ctx, "GET", remoteURL, nil)
		if err != nil {
			s.logger.Error("Failed to create download request", zap.Error(err))
			return
		}

		safeTransport := &http.Transport{
			DialContext: func(dialCtx context.Context, network, addr string) (net.Conn, error) {
				host, port, err := net.SplitHostPort(addr)
				if err != nil {
					return nil, err
				}
				ips, err := net.DefaultResolver.LookupIP(dialCtx, "ip", host)
				if err != nil || len(ips) == 0 {
					return nil, fmt.Errorf("failed to resolve host %s", host)
				}
				for _, ip := range ips {
					if ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsUnspecified() {
						return nil, fmt.Errorf("SSRF: connecting to private/loopback IP blocked: %s", ip.String())
					}
				}
				var dialer net.Dialer
				return dialer.DialContext(dialCtx, network, net.JoinHostPort(ips[0].String(), port))
			},
			TLSHandshakeTimeout: 10 * time.Second,
		}

		client := &http.Client{
			Timeout:   15 * time.Second,
			Transport: safeTransport,
			CheckRedirect: func(req *http.Request, via []*http.Request) error {
				if len(via) >= 3 {
					return fmt.Errorf("too many redirects")
				}
				if !IsSafePublicImageURL(req.URL.String()) {
					return fmt.Errorf("SSRF: redirect to unsafe address blocked: %s", req.URL.String())
				}
				return nil
			},
		}
		resp, err := client.Do(req)
		if err != nil {
			s.logger.Error("Failed to download image from remote URL", zap.Error(err), zap.String("url", remoteURL))
			return
		}
		defer resp.Body.Close()

		if resp.StatusCode != http.StatusOK {
			s.logger.Error("Remote server returned non-OK status during image download", zap.Int("status", resp.StatusCode), zap.String("url", remoteURL))
			return
		}

		contentType := strings.ToLower(resp.Header.Get("Content-Type"))
		if !strings.HasPrefix(contentType, "image/") {
			s.logger.Warn("Refusing to store downloaded file: non-image Content-Type", zap.String("contentType", contentType), zap.String("url", remoteURL))
			return
		}

		const maxImageDownloadBytes = 5 * 1024 * 1024 // 5MB
		limitedBody := io.LimitReader(resp.Body, maxImageDownloadBytes+1)

		// Separate paths prevent a late download from overwriting a newer file.
		dir, err := os.OpenRoot(targetDir)
		if err != nil {
			s.logger.Error("Failed to open shared media directory", zap.Error(err))
			return
		}
		defer func() {
			if err := dir.Close(); err != nil {
				s.logger.Warn("Failed to close image directory", zap.Error(err))
			}
		}()
		name := fmt.Sprintf("%d-%s%s", cardID, uuid.NewString(), ext)
		out, err := dir.OpenFile(name, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0644)
		if err != nil {
			s.logger.Error("Failed to create local image file", zap.Error(err), zap.String("name", name))
			return
		}
		remove := func() {
			if err := dir.Remove(name); err != nil {
				s.logger.Warn("Failed to remove unused picture", zap.Error(err))
			}
		}
		written, err := io.Copy(out, limitedBody)
		if closeErr := out.Close(); err == nil {
			err = closeErr
		}
		if err != nil {
			s.logger.Error("Failed to save downloaded image to local file", zap.Error(err))
			remove()
			return
		}

		if written > maxImageDownloadBytes {
			s.logger.Warn("Downloaded image exceeded 5MB size limit, deleting", zap.Int64("bytes", written))
			remove()
			return
		}

		localURL := "/videos/images/words/" + name
		stored, err := s.repo.StoreDownloadedImage(ctx, cardID, productionCardID, remoteURL, localURL)
		if err != nil {
			s.logger.Error("Failed to update downloaded picture", zap.Error(err))
		}
		if err != nil || !stored {
			remove()
			return
		}
		s.logger.Info("Successfully downloaded and cached image locally", zap.Int64("cardID", cardID), zap.String("localURL", localURL))
	}()
}
