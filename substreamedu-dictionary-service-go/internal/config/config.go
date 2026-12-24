package config

import (
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"
)

type JWTConfig struct {
	SecretKey string
}

type Config struct {
	Server             ServerConfig
	Database           DatabaseConfig
	JWT                JWTConfig
	Kafka              KafkaConfig
	Redis              RedisConfig
	DeepSeek           DeepSeekConfig
	Groq               GroqConfig
	Gemini             GeminiConfig
	NounProject        NounProjectConfig
	Pixabay            PixabayConfig
	IAMServiceURL      string
	InternalServiceKey string
	OTLPEndpoint       string
	EnforceUsageLimits bool
	GuestAIDailyLimit  int64
}

type NounProjectConfig struct {
	APIKey    string
	APISecret string
}

type PixabayConfig struct {
	APIKey string
}

type GeminiConfig struct {
	APIKey string
}

type ServerConfig struct {
	Port        string
	ContextPath string
}

type DatabaseConfig struct {
	Host     string
	Port     string
	User     string
	Password string
	Database string
}

func (c DatabaseConfig) DSN() string {
	sslmode := getEnv("POSTGRES_SSLMODE", "disable")

	return fmt.Sprintf("postgres://%s:%s@%s:%s/%s?sslmode=%s",
		c.User, c.Password, c.Host, c.Port, c.Database, sslmode)
}

type KafkaConfig struct {
	BootstrapServers string
	GroupID          string
	ReviewTopic      string
}

type RedisConfig struct {
	Addr     string
	Password string
	DB       int
}

type DeepSeekConfig struct {
	APIKey string
}

type GroqConfig struct {
	APIKey string
}

func Load() *Config {
	redisHost := getEnv("REDIS_HOST", "redis")
	redisPort := getEnv("REDIS_PORT", "6379")
	redisAddr := redisHost + ":" + redisPort

	return &Config{
		Server: ServerConfig{
			Port:        getEnv("SERVER_PORT", "3003"),
			ContextPath: "/dictionary-service",
		},
		JWT: JWTConfig{
			SecretKey: getEnv("SECRET_KEY", ""),
		},
		Database: DatabaseConfig{
			Host:     getEnv("POSTGRES_HOST", "localhost"),
			Port:     getEnv("POSTGRES_PORT", "5432"),
			User:     getEnv("POSTGRES_USER_APP", getEnv("POSTGRES_USER", "substream_app")),
			Password: getEnv("POSTGRES_PASSWORD_APP", getEnv("POSTGRES_PASSWORD", "substream_pass")),
			Database: getEnv("POSTGRES_DB_DICTIONARY", "substreamedu_dictionary"),
		},
		Kafka: KafkaConfig{
			BootstrapServers: getEnv("SPRING_KAFKA_BOOTSTRAP_SERVERS", "localhost:9094"),
			GroupID:          getEnv("KAFKA_GROUP_ID", "dictionary-group"),
			ReviewTopic:      getEnv("KAFKA_REVIEW_TOPIC", "word-reviewed-events"),
		},
		Redis: RedisConfig{
			Addr:     redisAddr,
			Password: getEnv("REDIS_PASSWORD", ""),
			DB:       0,
		},
		DeepSeek: DeepSeekConfig{
			APIKey: getEnv("DEEPSEEK_API_KEY", ""),
		},
		Groq: GroqConfig{
			APIKey: getEnv("GROQ_API_KEY", ""),
		},
		Gemini: GeminiConfig{
			APIKey: getEnv("GEMINI_API_KEY", ""),
		},
		NounProject: NounProjectConfig{
			APIKey:    getEnv("NOUN_PROJECT_API_KEY", ""),
			APISecret: getEnv("NOUN_PROJECT_API_SECRET", ""),
		},
		Pixabay: PixabayConfig{
			APIKey: getEnv("PIXABAY_API_KEY", ""),
		},
		IAMServiceURL:      getEnv("IAM_SERVICE_URL", "http://iam-service:3002"),
		InternalServiceKey: getEnv("INTERNAL_SERVICE_KEY", ""),
		OTLPEndpoint:       getEnv("OTLP_ENDPOINT", "jaeger:4317"),
		EnforceUsageLimits: getEnvBool("ENFORCE_USAGE_LIMITS", false),
		GuestAIDailyLimit:  getEnvInt("GUEST_AI_DAILY_LIMIT", 200),
	}
}

func getEnvBool(key string, defaultValue bool) bool {
	val := strings.TrimSpace(strings.ToLower(os.Getenv(key)))
	switch val {
	case "true", "1", "yes":
		return true
	case "false", "0", "no":
		return false
	default:
		return defaultValue
	}
}

func getEnvInt(key string, defaultValue int64) int64 {
	if value, err := strconv.ParseInt(strings.TrimSpace(os.Getenv(key)), 10, 64); err == nil {
		return value
	}
	return defaultValue
}

// Validate rejects secrets that would let anyone sign a token or call the
// service as an internal caller.
func (c *Config) Validate() error {
	if len(c.JWT.SecretKey) < 32 {
		return errors.New("SECRET_KEY must be at least 32 characters")
	}
	if len(c.InternalServiceKey) < 32 {
		return errors.New("INTERNAL_SERVICE_KEY must be at least 32 characters")
	}
	return nil
}

func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}
