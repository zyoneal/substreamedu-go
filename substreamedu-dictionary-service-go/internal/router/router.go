package router

import (
	"time"

	"github.com/gin-contrib/requestid"
	"github.com/gin-gonic/gin"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/handler"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/middleware"
	ginprometheus "github.com/zsais/go-gin-prometheus"
	"go.uber.org/zap"
)

func Setup(r *gin.Engine, contextPath string, dh *handler.DictionaryHandler, gh *handler.GroupHandler, ah *handler.AdminHandler, hh *handler.HealthHandler, logger *zap.Logger, jwtSecret string, internalServiceKey string, rateLimiter *middleware.RateLimiter, idempotencyStore ...middleware.IdempotencyStore) {

	r.Use(middleware.MaxBodySize(1 << 20))
	r.Use(middleware.ValidateContentType())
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

		root.POST("/subtitles/generate-text", dh.GenerateTextByLevel)

		api := root.Group("/dictionary")
		{

			api.POST("/translation/prod", dh.GetTranslationProd)

			api.GET("/resources", dh.GetAllGroups)
			api.GET("/resources/items", dh.GetAllLexemes)
			api.GET("/resources/items/light", dh.GetAllLexemesLight)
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
			api.POST("/generate-text", dh.GenerateTextByLevel)
			api.POST("/generate-cohesive", dh.GenerateCohesiveText)
			api.POST("/generate-questions", dh.GenerateQuestions)
			api.POST("/session-summary", dh.GenerateSessionSummary)
			api.POST("/practice/generate-exercises", dh.GeneratePracticeExercises)
			api.POST("/practice/evaluate-sentence", dh.EvaluateSentence)
			api.POST("/practice/voice-evaluate", dh.VoiceEvaluateSentence)
			api.POST("/grammar/analyze", dh.AnalyzeGrammar)

			// Teacher Lesson Builder routes
			api.POST("/lessons/generate", dh.GenerateLessonPlan)
			api.POST("/lessons", dh.SaveLessonPlan)
			api.GET("/lessons/share/:shareToken", dh.GetSharedLessonPlan)

			// Mutations require strict JWT authentication & idempotency deduplication
			mutations := api.Group("")
			mutations.Use(middleware.AuthMiddleware(jwtSecret, internalServiceKey))
			if idempStore != nil {
				mutations.Use(middleware.IdempotencyMiddleware(idempStore, logger))
			}
			{
				mutations.POST("/translated", dh.AddWord)
				mutations.POST("/import", dh.ImportWords)
				mutations.PATCH("/items/:id", dh.UpdateWord)
				mutations.POST("/categorize", dh.CategorizeWordsBatch)
				mutations.DELETE("/resources/:name/items/:id", dh.DeleteWord)
				mutations.DELETE("/resources/:name", dh.DeleteResource)
				mutations.POST("/srs/today/refresh", dh.RefreshSRS)
				mutations.POST("/item/:id/review2", dh.ReviewCard)
				mutations.POST("/item/:id/review-sync", dh.SyncReview)
				mutations.GET("/item/:id/review-sync/:reviewId", dh.ReviewRepeat)
				mutations.GET("/lessons/my", dh.GetMyLessons)
				mutations.PATCH("/lessons/:id", dh.UpdateLessonPlan)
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
					mutations.POST("/assignments/:assignmentId/open", gh.OpenAssignment)
					mutations.POST("/assignments/:assignmentId/submit", gh.SubmitAssignment)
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
