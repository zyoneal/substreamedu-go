package router

import (
	"net/http"
	"time"

	"github.com/gin-contrib/requestid"
	"github.com/gin-gonic/gin"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/client"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/handler"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/middleware"
	ginprometheus "github.com/zsais/go-gin-prometheus"
	"go.uber.org/zap"
)

// Setup registers the middleware and routes of the dictionary service on r.
func Setup(r *gin.Engine, contextPath string, dh *handler.DictionaryHandler, gh *handler.GroupHandler, ah *handler.AdminHandler, hh *handler.HealthHandler, logger *zap.Logger, jwtSecret string, internalServiceKey string, rateLimiter *middleware.RateLimiter, guestQuota gin.HandlerFunc, idempotencyStore ...middleware.IdempotencyStore) {

	// A collection may have a slash in its name ("AC/DC"): %2F must not split the path.
	r.UseRawPath = true

	const voiceRoute = "/practice/voice-evaluate"
	jsonOnly := middleware.ValidateContentType()
	voiceLimit := middleware.MaxBodySize(client.MaxAudioBytes + 64*1024)
	r.Use(func(c *gin.Context) {
		if c.Request.Method == "POST" && c.FullPath() == contextPath+"/dictionary"+voiceRoute {
			voiceLimit(c)
			return
		}
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 1<<20)
		jsonOnly(c)
	})
	r.Use(requestid.New())
	r.Use(middleware.Tracing("dictionary-service"))
	r.Use(middleware.Logging(logger))
	r.Use(gin.Recovery())

	var idempStore middleware.IdempotencyStore
	if len(idempotencyStore) > 0 && idempotencyStore[0] != nil {
		idempStore = idempotencyStore[0]
	}

	p := ginprometheus.NewPrometheus("gin")
	p.MetricsPath = contextPath + "/actuator/prometheus"
	p.Use(r)

	root := r.Group(contextPath)
	{
		root.Use(middleware.RateLimit(rateLimiter))
		root.Use(middleware.OptionalAuthMiddleware(jwtSecret, internalServiceKey))

		aiRate := middleware.NewRateLimiter(20, time.Minute)
		aiLimit := middleware.CallerRateLimit(aiRate)
		// Reading needs many short lookups, so translation has a wider budget.
		translationLimit := middleware.CallerRateLimit(middleware.NewRateLimiter(60, time.Minute))
		root.POST("/subtitles/generate-text", aiLimit, guestQuota, dh.GenerateTextByLevel)

		api := root.Group("/dictionary")
		{

			api.POST("/translation/prod", translationLimit, guestQuota, dh.GetTranslationProd)

			api.GET("/resources", dh.GetAllGroups)
			api.GET("/resources/items", dh.GetAllLexemes)
			api.GET("/resources/items/light", dh.GetAllLexemesLight)
			api.GET("/resources/items/encounters", dh.Encounters)
			api.GET("/resources/:name/items", dh.GetByResource)
			api.GET("/categories", dh.GetVocabularyCategories)
			api.GET("/categories/:category/items", dh.GetLexemesByCategory)
			api.GET("/export/csv", dh.ExportCsv)
			api.GET("/export/anki", dh.ExportAnki)
			api.GET("/resources/:name/export/csv", dh.ExportResourceCsv)
			api.GET("/resources/:name/export/anki", dh.ExportResourceAnki)

			api.GET("/srs/today", dh.GetDailyCards)
			api.GET("/srs/stats", dh.GetDictionaryStats)

			api.GET("/random", dh.GetRandomWord)
			api.GET("/streak", dh.GetStreak)
			api.POST("/generate-text", aiLimit, guestQuota, dh.GenerateTextByLevel)
			api.POST("/generate-cohesive", aiLimit, guestQuota, dh.GenerateCohesiveText)
			api.POST("/generate-questions", aiLimit, guestQuota, dh.GenerateQuestions)
			api.POST("/session-summary", aiLimit, guestQuota, dh.GenerateSessionSummary)
			api.POST("/practice/generate-exercises", aiLimit, guestQuota, dh.GeneratePracticeExercises)
			api.POST("/practice/evaluate-sentence", aiLimit, guestQuota, dh.EvaluateSentence)
			api.POST("/grammar/analyze", aiLimit, guestQuota, dh.AnalyzeGrammar)

			// Teacher Lesson Builder routes
			api.POST("/lessons/generate", aiLimit, guestQuota, dh.GenerateLessonPlan)
			api.POST("/lessons/questions", aiLimit, guestQuota, dh.LessonQuestion)
			// Publishing verifies every question with AI.
			api.POST("/lessons", aiLimit, guestQuota, dh.SaveLessonPlan)
			api.GET("/lessons/share/:shareToken", dh.GetSharedLessonPlan)

			// Mutations require strict JWT authentication & idempotency deduplication
			mutations := api.Group("")
			mutations.Use(middleware.AuthMiddleware(jwtSecret, internalServiceKey))
			if idempStore != nil {
				mutations.Use(middleware.IdempotencyMiddleware(idempStore, logger))
			}
			{
				voiceRate := middleware.NewRateLimiter(10, time.Minute)
				mutations.POST(voiceRoute, middleware.UserRateLimit(voiceRate), dh.VoiceEvaluateSentence)
				mutations.POST("/translated", dh.AddWord)
				mutations.POST("/import", dh.ImportWords)
				mutations.PATCH("/items/:id", dh.UpdateWord)
				mutations.POST("/categorize", aiLimit, dh.CategorizeWordsBatch)
				mutations.DELETE("/resources/:name/items/:id", dh.DeleteWord)
				mutations.DELETE("/resources/:name", dh.DeleteResource)
				mutations.POST("/srs/today/refresh", dh.RefreshSRS)
				mutations.POST("/item/:id/review2", dh.ReviewCard)
				mutations.POST("/item/:id/review-sync", dh.SyncReview)
				mutations.GET("/item/:id/review-sync/:reviewId", dh.ReviewRepeat)
				mutations.GET("/lessons/my", dh.GetMyLessons)
				mutations.PATCH("/lessons/:id", aiLimit, dh.UpdateLessonPlan)
				mutations.DELETE("/lessons/:id", dh.DeleteLessonPlan)

				if gh != nil {
					joinLimiter := middleware.NewRateLimiter(10, time.Minute)
					groups := mutations.Group("/groups")
					{
						groups.GET("", gh.ListGroups)
						groups.POST("", gh.CreateGroup)
						groups.POST("/join", middleware.RateLimit(joinLimiter), gh.JoinGroup)
						groups.GET("/:groupId", gh.GetGroupDetail)
						groups.PATCH("/:groupId", gh.UpdateGroupSettings)
						groups.DELETE("/:groupId", gh.DeleteGroup)
						groups.POST("/:groupId/regenerate-code", gh.RegenerateInviteCode)
						groups.DELETE("/:groupId/members/:memberId", gh.RemoveMember)
						groups.POST("/:groupId/leave", gh.LeaveGroup)
						groups.POST("/:groupId/lessons", gh.AssignLesson)
						groups.DELETE("/:groupId/lessons/:lessonId", gh.UnassignLesson)
						groups.GET("/:groupId/assignments", gh.ListGroupAssignments)
						groups.POST("/:groupId/assignments", gh.CreateAssignment)
						groups.DELETE("/:groupId/assignments/:assignmentId", gh.DeleteAssignment)
						groups.GET("/:groupId/word-sets", gh.ListGroupWordSets)
						groups.POST("/:groupId/word-sets", gh.CreateWordSet)
						groups.POST("/:groupId/word-sets/words", gh.AddWordToGroup)
						groups.DELETE("/:groupId/word-sets/:wordSetId", gh.DeleteWordSet)
						groups.GET("/:groupId/board", gh.GetGroupBoard)
						groups.PUT("/:groupId/board", gh.SaveGroupBoard)
					}
					mutations.GET("/me/assignments", gh.ListMyAssignments)
					// Personal submissions must always be scoped to a verified user token.
					homework := api.Group("/assignments/:assignmentId", middleware.AuthMiddleware(jwtSecret, ""))
					homework.POST("/open", gh.OpenAssignment)
					homework.GET("/reviews/:studentId", gh.SubmissionReview)
					homework.PUT("/reviews/:studentId", gh.SubmissionReview)
					if idempStore != nil {
						homework.Use(middleware.IdempotencyMiddleware(idempStore, logger))
					}
					homework.POST("/submit", gh.SubmitAssignment)
					mutations.POST("/word-sets/:wordSetId/adopt", gh.AdoptWordSet)
				}
			}

			admin := api.Group("/admin")

			admin.Use(middleware.AuthMiddleware(jwtSecret, internalServiceKey))
			admin.Use(middleware.AdminMiddleware())
			{
				admin.GET("/users/top-words", ah.GetTopUsers)
				admin.GET("/users/:userId/overview", ah.GetUserOverview)
				admin.POST("/users/:userId/reset-srs", ah.ResetSRSProgress)
				admin.POST("/reset-srs-global", ah.ResetSRSProgressGlobal)
			}
		}

		actuator := root.Group("/actuator")
		{
			actuator.Match([]string{"GET", "HEAD"}, "/health", hh.Readiness)
			actuator.Match([]string{"GET", "HEAD"}, "/health/liveness", hh.Liveness)
			actuator.Match([]string{"GET", "HEAD"}, "/health/readiness", hh.Readiness)
			actuator.GET("/info", hh.Info)
		}
	}
}
