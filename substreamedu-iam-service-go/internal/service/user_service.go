package service

import (
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/substreamedu/substreamedu-iam-service/internal/apperror"
	"github.com/substreamedu/substreamedu-iam-service/internal/model"
	"github.com/substreamedu/substreamedu-iam-service/internal/repository"
	"go.uber.org/zap"
)

const (
	maxDisplayNameRunes     = 80
	maxAvatarDataURLLength  = 200 * 1024
	maxAvatarHTTPSURLLength = 512
)

type UserService struct {
	repo	repository.UserRepository
	logger	*zap.Logger
}

func NewUserService(repo repository.UserRepository, logger *zap.Logger) *UserService {
	return &UserService{
		repo:	repo,
		logger:	logger,
	}
}

func (s *UserService) FindOrCreateByEmail(ctx context.Context, email string) (*model.User, error) {
	user, _, err := s.FindOrCreateByEmailWithStatus(ctx, email)
	return user, err
}

// FindOrCreateByEmailWithStatus finds an existing user by email or creates a new one, returning isNew.
func (s *UserService) FindOrCreateByEmailWithStatus(ctx context.Context, email string) (*model.User, bool, error) {
	user, err := s.repo.FindByEmail(ctx, email)
	if err != nil {
		return nil, false, fmt.Errorf("find user: %w", err)
	}

	if user != nil {
		return user, false, nil
	}

	newUser := model.NewUser(email)
	if err := s.repo.Save(ctx, newUser); err != nil {
		var pgErr *pgconn.PgError
		if (errors.As(err, &pgErr) && pgErr.Code == "23505") || strings.Contains(err.Error(), "23505") {
			s.logger.Warn("User creation race condition detected", zap.String("email", email))
			existing, findErr := s.repo.FindByEmail(ctx, email)
			return existing, false, findErr
		}
		return nil, false, fmt.Errorf("save user: %w", err)
	}

	return newUser, true, nil
}

func (s *UserService) FindOrCreateGoogleUser(ctx context.Context, email string) (*model.User, error) {
	user, _, err := s.FindOrCreateGoogleUserWithStatus(ctx, email)
	return user, err
}

// FindOrCreateGoogleUserWithStatus finds or creates a Google-authenticated user, returning isNew.
func (s *UserService) FindOrCreateGoogleUserWithStatus(ctx context.Context, email string) (*model.User, bool, error) {
	s.logger.Info("Finding or creating Google user", zap.String("email", email))

	user, err := s.repo.FindByEmail(ctx, email)
	if err != nil {
		return nil, false, fmt.Errorf("find user: %w", err)
	}

	if user != nil {
		s.logger.Debug("Google user found", zap.String("email", email))
		return user, false, nil
	}

	newUser := model.NewGoogleUser(email)
	if err := s.repo.Save(ctx, newUser); err != nil {
		var pgErr *pgconn.PgError
		if (errors.As(err, &pgErr) && pgErr.Code == "23505") || strings.Contains(err.Error(), "23505") {
			s.logger.Warn("Google user creation race condition detected", zap.String("email", email))
			existing, findErr := s.repo.FindByEmail(ctx, email)
			return existing, false, findErr
		}
		return nil, false, fmt.Errorf("save Google user: %w", err)
	}

	s.logger.Info("New Google user created", zap.String("email", email))
	return newUser, true, nil
}

func (s *UserService) UpdateTelegramToken(ctx context.Context, email, token string) error {
	user, err := s.repo.FindByEmail(ctx, email)
	if err != nil {
		return err
	}
	if user == nil {
		return nil
	}
	user.TelegramToken = &token
	return s.repo.Update(ctx, user)
}

func (s *UserService) FindByTelegramToken(ctx context.Context, token string) (*model.User, error) {
	return s.repo.FindByTelegramToken(ctx, token)
}

func (s *UserService) FindByID(ctx context.Context, id uuid.UUID) (*model.User, error) {
	return s.repo.FindByID(ctx, id)
}

// FindProfilesByIDs loads display fields for the requested users.
func (s *UserService) FindProfilesByIDs(ctx context.Context, ids []uuid.UUID) ([]model.UserProfile, error) {
	return s.repo.FindProfilesByIDs(ctx, ids)
}

func (s *UserService) FindAll(ctx context.Context, limit, offset int, query string, isPremium *bool, sortBy, sortOrder string) ([]model.User, error) {
	return s.repo.FindAll(ctx, limit, offset, query, isPremium, sortBy, sortOrder)
}

func (s *UserService) CountAll(ctx context.Context, query string, isPremium *bool) (int64, error) {
	return s.repo.CountAll(ctx, query, isPremium)
}

func (s *UserService) Update(ctx context.Context, user *model.User) error {
	return s.repo.Update(ctx, user)
}

func (s *UserService) IncrementUsage(ctx context.Context, id uuid.UUID, usageType string, delta int) (*model.User, error) {
	return s.repo.IncrementUsage(ctx, id, usageType, delta)
}

func (s *UserService) DecrementUsage(ctx context.Context, id uuid.UUID, usageType string, delta int) (*model.User, error) {
	return s.repo.DecrementUsage(ctx, id, usageType, delta)
}

// UpdateProfile validates and saves the supplied display fields.
func (s *UserService) UpdateProfile(ctx context.Context, id uuid.UUID, displayName *string, avatarURL *string) (*model.User, error) {
	if displayName == nil && avatarURL == nil {
		return nil, apperror.BadRequest("At least one profile field must be provided")
	}

	var (
		normalizedName *string
		updateName     bool
		normalizedAv   *string
		updateAv       bool
	)

	if displayName != nil {
		updateName = true
		val, err := validateDisplayName(*displayName)
		if err != nil {
			return nil, err
		}
		normalizedName = val
	}

	if avatarURL != nil {
		updateAv = true
		val, err := validateAvatarURL(*avatarURL)
		if err != nil {
			return nil, err
		}
		normalizedAv = val
	}

	user, err := s.repo.UpdateProfile(ctx, id, normalizedName, updateName, normalizedAv, updateAv)
	if err != nil {
		return nil, err
	}
	if user == nil {
		return nil, apperror.NotFound("User not found")
	}
	return user, nil
}

func validateDisplayName(raw string) (*string, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return nil, nil
	}
	if utf8.RuneCountInString(trimmed) > maxDisplayNameRunes {
		return nil, apperror.BadRequest(fmt.Sprintf("Display name must be at most %d characters", maxDisplayNameRunes))
	}
	for _, r := range trimmed {
		if unicode.IsControl(r) {
			return nil, apperror.BadRequest("Display name contains invalid characters")
		}
	}
	return &trimmed, nil
}

func validateAvatarURL(raw string) (*string, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return nil, nil
	}

	if strings.HasPrefix(trimmed, "data:") {
		if len(trimmed) > maxAvatarDataURLLength {
			return nil, apperror.BadRequest("Avatar image is too large (max 200 KB)")
		}
		allowedPrefixes := map[string]string{
			"data:image/png;base64,":  "image/png",
			"data:image/jpeg;base64,": "image/jpeg",
			"data:image/webp;base64,": "image/webp",
		}
		var expectedMIME, encoded string
		for prefix, mime := range allowedPrefixes {
			if strings.HasPrefix(trimmed, prefix) {
				expectedMIME = mime
				encoded = strings.TrimPrefix(trimmed, prefix)
				break
			}
		}
		if expectedMIME == "" || encoded == "" {
			return nil, apperror.BadRequest("Avatar must be a PNG, JPEG, or WebP image")
		}
		decoded, err := base64.StdEncoding.DecodeString(encoded)
		if err != nil || len(decoded) == 0 {
			return nil, apperror.BadRequest("Invalid avatar image encoding")
		}
		detected := http.DetectContentType(decoded)
		if detected != expectedMIME {
			return nil, apperror.BadRequest("Avatar image content does not match declared image type")
		}
		return &trimmed, nil
	}

	if strings.HasPrefix(trimmed, "https://") {
		if len(trimmed) > maxAvatarHTTPSURLLength {
			return nil, apperror.BadRequest("Avatar URL is too long")
		}
		for _, r := range trimmed {
			if unicode.IsControl(r) || unicode.IsSpace(r) {
				return nil, apperror.BadRequest("Avatar URL contains invalid characters")
			}
		}
		parsed, err := url.ParseRequestURI(trimmed)
		if err != nil || parsed.Scheme != "https" || parsed.Host == "" {
			return nil, apperror.BadRequest("Invalid avatar URL")
		}
		return &trimmed, nil
	}

	return nil, apperror.BadRequest("Avatar must be a PNG, JPEG, or WebP image or an HTTPS URL")
}
