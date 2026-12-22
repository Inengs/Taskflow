package controllers

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/Inengs/realtime-task-app/utils"
	"github.com/gin-gonic/gin"
)

// IssueWSTicket handles POST /ws/ticket. The caller is authenticated by the normal Bearer token.
func IssueWSTicket(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}
	uid, ok := userID.(int)
	if !ok {
		slog.Error("user_id in context is not an int", "endpoint", "POST /ws/ticket")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error"})
		return
	}

	ticket, err := utils.IssueWSTicket(uid)
	if errors.Is(err, utils.ErrTooManyTickets) {
		c.JSON(http.StatusTooManyRequests, gin.H{"error": "Too many connection attempts, try again shortly"})
		return
	}
	if err != nil {
		slog.Error("Failed to issue websocket ticket", "user_id", uid, "error", err.Error())
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to issue ticket"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message":    "Ticket issued",
		"ticket":     ticket,
		"expires_in": int(utils.WSTicketTTL.Seconds()),
	})
}
