package middleware

import (
	"net/http"

	"github.com/Inengs/realtime-task-app/utils"
	"github.com/gin-gonic/gin"
)

// WSTicketAuth authenticates a WebSocket handshake with the one-time ticket from POST /ws/ticket.
// Browsers can't set an Authorization header on a WebSocket, so the ticket travels in the query string.
// It is single-use and short-lived, so it is useless once it has appeared in a log.
func WSTicketAuth() gin.HandlerFunc {
	return func(c *gin.Context) {
		userID, ok := utils.RedeemWSTicket(c.Query("ticket"))
		if !ok {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Invalid or expired ticket"})
			return
		}
		c.Set("user_id", userID)
		c.Next()
	}
}
