package routes

import (
	"github.com/Inengs/realtime-task-app/controllers"
	"github.com/Inengs/realtime-task-app/middleware"
	"github.com/gin-gonic/gin"
)

func WsRoutes(router *gin.Engine) {
	ws := router.Group("/ws")
	{
		// REST: trade the Bearer token for a one-time socket ticket.
		ws.POST("/ticket", middleware.AuthMiddleware(), controllers.IssueWSTicket)

		// Sockets: authenticated by that ticket (browsers can't send an Authorization header).
		ws.GET("/notifications", middleware.WSTicketAuth(), controllers.WebSocketHandler)
		ws.GET("/tasks", middleware.WSTicketAuth(), controllers.WebSocketTaskHandler)
		ws.GET("/projects", middleware.WSTicketAuth(), controllers.WebSocketProjectHandler)
	}
}
