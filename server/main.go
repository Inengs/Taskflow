//	@title						TaskFlow API
//	@version					1.0
//	@description				Real-time task management API. Session-cookie authenticated.
//	@host						taskflow-api.inengiyeemmanuel.site
//	@BasePath					/
//
// @ schemes        https
//
//	@securityDefinitions.apikey	SessionCookie
//	@in							cookie
//	@name						auth-session
package main

import (
	"log"
	"log/slog"
	"net/http"
	"os"

	"github.com/Inengs/realtime-task-app/config"
	"github.com/Inengs/realtime-task-app/db"
	_ "github.com/Inengs/realtime-task-app/docs"
	"github.com/Inengs/realtime-task-app/middleware"
	"github.com/Inengs/realtime-task-app/routes"
	"github.com/gin-gonic/gin"
	"github.com/gorilla/sessions"
	_ "github.com/joho/godotenv/autoload"
	_ "github.com/lib/pq"
	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"
)

func validateEnv() {
	required := []string{
		"SESSION_SECRET",
		"JWT_SECRET",
		"EMAIL_FROM",
		"EMAIL_USERNAME",
		"EMAIL_PASSWORD",
		"EMAIL_SMTP_HOST",
		"EMAIL_SMTP_PORT",
	}

	for _, key := range required {
		if os.Getenv(key) == "" {
			log.Fatalf("Required environment variable %s is missing", key)
		}
	}
}

func main() {
	validateEnv()

	// Connect to database
	database, err := config.ConnectDB()
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}
	defer database.Close()

	// Run database migrations
	if err := db.RunMigrations(database); err != nil {
		log.Fatalf("Failed to run migrations: %v", err)
	}

	// Set up Gin router
	router := gin.Default()

	// Attach database to context
	router.Use(func(c *gin.Context) {
		c.Set("db", database)
		c.Next()
	})

	router.Use(corsMiddleware())

	// Check if SESSION_SECRET IS MISSING
	if os.Getenv("SESSION_SECRET") == "" {
		log.Fatal("SESSION_SECRET is required")
	}

	// Initialize session store
	middleware.Store = sessions.NewCookieStore([]byte(os.Getenv("SESSION_SECRET")))
	if middleware.Store == nil {
		log.Fatalf("Failed to initialize session store")
	}

	var handler slog.Handler
	if os.Getenv("GIN_MODE") == "release" {
		// Production: structured JSON → Promtail → Loki → Grafana
		handler = slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
			Level: slog.LevelInfo,
		})
	} else {
		// Development: readable text output for terminal
		handler = slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{
			Level: slog.LevelDebug, // show debug logs in dev
		})
	}
	slog.SetDefault(slog.New(handler))

	// Serve Swagger docs — publicly accessible
	router.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))

	// Register routes
	routes.RegisterAuthRoutes(router)
	routes.UserRoutes(router)
	routes.TaskRoutes(router)
	routes.ProjectRoutes(router)
	routes.WsRoutes(router)
	routes.NotificationRoutes(router)
	routes.DashboardRoutes(router)
	routes.ConversationRoutes(router)

	// Set trusted proxies
	if err := router.SetTrustedProxies([]string{"127.0.0.1"}); err != nil {
		log.Fatalf("Failed to set trusted proxies: %v", err)
	}

	// Start server
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Printf("Server starting on :%s", port)
	if err := router.Run(":" + port); err != nil {
		log.Fatalf("Server failed: %v", err)
	}
}

func corsMiddleware() gin.HandlerFunc {
	allowed := os.Getenv("FRONTEND_URL")
	return func(c *gin.Context) {
		origin := c.Request.Header.Get("Origin")
		if allowed != "" && origin == allowed {
			c.Header("Access-Control-Allow-Origin", origin)
			c.Header("Access-Control-Allow-Credentials", "true")
			c.Header("Access-Control-Allow-Headers", "Content-Type, Authorization")
			c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		}
		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	}
}
