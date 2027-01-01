package routes

import (
	"github.com/Inengs/realtime-task-app/controllers"
	"github.com/Inengs/realtime-task-app/middleware"
	"github.com/gin-gonic/gin"
)

func UserRoutes(router *gin.Engine) {
	users := router.Group("/users")
	{
		users.GET("/me", middleware.AuthMiddleware(), controllers.GetMe)
		users.PATCH("/me", middleware.AuthMiddleware(), controllers.UpdateMyProfile)
		users.PATCH("/me/preferences", middleware.AuthMiddleware(), controllers.UpdateMyPreferences)
		users.POST("/me/resend-verification", middleware.RateLimitMiddleware(), middleware.AuthMiddleware(), controllers.ResendMyVerificationEmail)
		users.PATCH("/me/password", middleware.RateLimitMiddleware(), middleware.AuthMiddleware(), controllers.ChangeMyPassword)
		users.GET("/", middleware.AuthMiddleware(), controllers.UserListFunc)
		users.GET("/:id", middleware.AuthMiddleware(), controllers.UserDetailsFunc)
	}
}
