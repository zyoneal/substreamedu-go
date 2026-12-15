package handler

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/substreamedu/substreamedu-iam-service/internal/apperror"
	"github.com/substreamedu/substreamedu-iam-service/internal/dto"
	"github.com/substreamedu/substreamedu-iam-service/internal/model"
	"github.com/substreamedu/substreamedu-iam-service/internal/service"
	"go.uber.org/zap"
)

type UserHandler struct {
	userService	*service.UserService
	logger		*zap.Logger
}

func NewUserHandler(userService *service.UserService, logger *zap.Logger) *UserHandler {
	return &UserHandler{
		userService:	userService,
		logger:		logger,
	}
}

func (h *UserHandler) GetUserDetails(c *gin.Context) {
	userIDStr := c.Param("userId")

	h.logger.Info("Fetching user details",
		zap.String("userId", userIDStr),
	)

	if userIDStr == "undefined" || userIDStr == "null" || userIDStr == "" {
		c.JSON(http.StatusBadRequest, dto.Error[any]("Invalid user ID"))
		return
	}

	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.Error[any]("Invalid user ID format"))
		return
	}

	authUserIDVal, exists := c.Get("userID")
	authRoleVal, _ := c.Get("userRole")
	if exists {
		var authUserID uuid.UUID
		switch v := authUserIDVal.(type) {
		case uuid.UUID:
			authUserID = v
		case string:
			authUserID, _ = uuid.Parse(v)
		}
		role, _ := authRoleVal.(string)
		if authUserID != userID && role != model.RoleAdmin {
			c.JSON(http.StatusForbidden, dto.Error[any]("Forbidden: Access denied"))
			return
		}
	}

	user, err := h.userService.FindByID(c.Request.Context(), userID)
	if err != nil {
		respondError(c, err)
		return
	}

	if user == nil {
		respondError(c, apperror.NotFound("User not found"))
		return
	}

	userDTO := toUserDTO(user)

	respondSuccess(c, userDTO)
}

// UpdateProfile applies display changes for the signed-in user.
func (h *UserHandler) UpdateProfile(c *gin.Context) {
	authUserIDVal, exists := c.Get("userID")
	if !exists {
		respondError(c, apperror.Unauthorized("User not authenticated"))
		return
	}

	var authUserID uuid.UUID
	var err error
	switch v := authUserIDVal.(type) {
	case uuid.UUID:
		authUserID = v
	case string:
		authUserID, err = uuid.Parse(v)
	default:
		err = apperror.Unauthorized("Invalid user identity")
	}
	if err != nil || authUserID == uuid.Nil {
		respondError(c, apperror.Unauthorized("Invalid user identity"))
		return
	}

	var req dto.UpdateProfileRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, apperror.BadRequest("Invalid request payload"))
		return
	}

	user, err := h.userService.UpdateProfile(c.Request.Context(), authUserID, req.DisplayName, req.AvatarURL)
	if err != nil {
		respondError(c, err)
		return
	}

	h.logger.Info("User profile updated",
		zap.String("userId", authUserID.String()),
	)

	respondSuccess(c, toUserDTO(user))
}

// GetUsersProfiles returns profile summaries for an internal batch request.
func (h *UserHandler) GetUsersProfiles(c *gin.Context) {
	var req dto.BatchProfilesRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, apperror.BadRequest("Invalid request payload"))
		return
	}
	if len(req.UserIDs) > 100 {
		respondError(c, apperror.BadRequest("At most 100 user IDs may be requested at once"))
		return
	}

	ids := make([]uuid.UUID, 0, len(req.UserIDs))
	seen := make(map[uuid.UUID]struct{}, len(req.UserIDs))
	for _, raw := range req.UserIDs {
		uid, err := uuid.Parse(raw)
		if err != nil {
			continue
		}
		if _, dup := seen[uid]; dup {
			continue
		}
		seen[uid] = struct{}{}
		ids = append(ids, uid)
	}

	profiles, err := h.userService.FindProfilesByIDs(c.Request.Context(), ids)
	if err != nil {
		respondError(c, err)
		return
	}

	result := make([]dto.UserProfileDTO, 0, len(profiles))
	for _, p := range profiles {
		result = append(result, dto.UserProfileDTO{
			UserID:      p.UserID,
			DisplayName: p.DisplayName,
			AvatarURL:   p.AvatarURL,
		})
	}
	respondSuccess(c, result)
}

func toUserDTO(user *model.User) dto.UserDTO {
	return dto.UserDTO{
		ID:			user.ID,
		Email:			user.Email,
		DisplayName:		user.DisplayName,
		AvatarURL:		user.AvatarURL,
		TelegramToken:		user.TelegramToken,
		IsPremium:		user.IsPremium,
		TranslationCount:	user.TranslationCount,
		SavedWordsCount:	user.SavedWordsCount,
	}
}
