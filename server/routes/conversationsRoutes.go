package routes

import (
	"github.com/Inengs/realtime-task-app/controllers"
	"github.com/Inengs/realtime-task-app/middleware"
	"github.com/gin-gonic/gin"
)

func ConversationRoutes(router *gin.Engine) {
	conversations := router.Group("/conversations", middleware.AuthMiddleware())
	{
		// Trailing slash on purpose, like /projects/: a redirect would drop the Authorization header.
		conversations.GET("/", controllers.ListConversations)
		conversations.POST("/", controllers.StartConversation)
		conversations.GET("/contacts", controllers.ListMessageContacts)
	}
}
