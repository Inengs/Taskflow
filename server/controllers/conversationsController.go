package controllers

import (
	"database/sql"
	"log/slog"
	"net/http"
	"strings"

	"github.com/Inengs/realtime-task-app/models"
	"github.com/gin-gonic/gin"
)

const (
	maxConversations = 100
	maxContacts      = 50
)

// messageUserID reads the caller's id from the context, or writes the error response itself.
func messageUserID(c *gin.Context, endpoint string) (int, bool) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return 0, false
	}
	uid, ok := userID.(int)
	if !ok {
		slog.Error("user_id in context is not an int", "endpoint", endpoint)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error"})
		return 0, false
	}
	return uid, true
}

// sharesProject reports whether two users are members of at least one common project.
// This is the rule for who may message whom.
func sharesProject(db *sql.DB, a, b int) (bool, error) {
	var ok bool
	err := db.QueryRow(`
		SELECT EXISTS (
			SELECT 1
			FROM project_members x
			JOIN project_members y ON y.project_id = x.project_id
			WHERE x.user_id = $1 AND y.user_id = $2
		)`, a, b).Scan(&ok)
	return ok, err
}

// ListConversations handles GET /conversations/.
// The caller's conversations that have at least one message, newest activity first.
func ListConversations(c *gin.Context) {
	db := c.MustGet("db").(*sql.DB)
	uid, ok := messageUserID(c, "GET /conversations")
	if !ok {
		return
	}

	// The lateral join fetches each conversation's last message; being an inner join, it also
	// hides conversations that were opened but never used.
	// Unread = messages from the other person above my read pointer.
	rows, err := db.Query(`
		SELECT c.id, u.id, u.username, COALESCE(u.avatar_url, ''),
		       lm.id, LEFT(lm.body, 140), lm.sender_id, lm.created_at,
		       (SELECT COUNT(*)
		        FROM messages m
		        WHERE m.conversation_id = c.id
		          AND m.sender_id <> $1::int
		          AND m.id > CASE WHEN c.user_low_id = $1::int
		                          THEN c.low_last_read_id ELSE c.high_last_read_id END)
		FROM conversations c
		JOIN users u ON u.id = CASE WHEN c.user_low_id = $1::int
		                            THEN c.user_high_id ELSE c.user_low_id END
		JOIN LATERAL (
			SELECT id, body, sender_id, created_at
			FROM messages
			WHERE conversation_id = c.id
			ORDER BY id DESC
			LIMIT 1
		) lm ON TRUE
		WHERE c.user_low_id = $1::int OR c.user_high_id = $1::int
		ORDER BY lm.created_at DESC, lm.id DESC
		LIMIT $2`, uid, maxConversations)
	if err != nil {
		slog.Error("Failed to list conversations", "user_id", uid, "error", err.Error())
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch conversations"})
		return
	}
	defer rows.Close()

	conversations := []models.ConversationItem{} // [] not null when empty
	for rows.Next() {
		var item models.ConversationItem
		if err := rows.Scan(&item.ID,
			&item.Other.ID, &item.Other.Username, &item.Other.AvatarURL,
			&item.LastMessage.ID, &item.LastMessage.Body, &item.LastMessage.SenderID, &item.LastMessage.CreatedAt,
			&item.UnreadCount); err != nil {
			slog.Error("Failed to scan conversation", "user_id", uid, "error", err.Error())
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch conversations"})
			return
		}
		conversations = append(conversations, item)
	}
	if err := rows.Err(); err != nil {
		slog.Error("Error iterating conversations", "user_id", uid, "error", err.Error())
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch conversations"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Conversations fetched", "conversations": conversations})
}

// StartConversation handles POST /conversations/. It opens the chat with someone, or returns the
// existing one. You can only start a chat with a person you share a project with.
func StartConversation(c *gin.Context) {
	db := c.MustGet("db").(*sql.DB)
	uid, ok := messageUserID(c, "POST /conversations")
	if !ok {
		return
	}

	var input models.StartConversationInput
	if err := c.ShouldBindJSON(&input); err != nil || input.UserID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "user_id is required"})
		return
	}
	if input.UserID == uid {
		c.JSON(http.StatusBadRequest, gin.H{"error": "You can't message yourself"})
		return
	}

	shares, err := sharesProject(db, uid, input.UserID)
	if err != nil {
		slog.Error("Failed to check shared projects", "user_id", uid, "error", err.Error())
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to start conversation"})
		return
	}
	if !shares { // same answer as "doesn't exist": don't reveal who is on the platform
		c.JSON(http.StatusNotFound, gin.H{"error": "User not found"})
		return
	}

	// The pair is stored lower id first, so each pair has exactly one conversation.
	low, high := uid, input.UserID
	if low > high {
		low, high = high, low
	}

	// The no-op DO UPDATE makes RETURNING work for an existing row too, in one safe statement.
	var conversationID int
	err = db.QueryRow(`
		INSERT INTO conversations (user_low_id, user_high_id)
		VALUES ($1, $2)
		ON CONFLICT (user_low_id, user_high_id)
		DO UPDATE SET user_low_id = EXCLUDED.user_low_id
		RETURNING id`, low, high).Scan(&conversationID)
	if err != nil {
		slog.Error("Failed to open conversation", "user_id", uid, "other_id", input.UserID, "error", err.Error())
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to start conversation"})
		return
	}

	var other models.TaskUserBrief
	if err := db.QueryRow(`
		SELECT id, username, COALESCE(avatar_url, '') FROM users WHERE id = $1`, input.UserID,
	).Scan(&other.ID, &other.Username, &other.AvatarURL); err != nil {
		slog.Error("Failed to load conversation partner", "other_id", input.UserID, "error", err.Error())
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to start conversation"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message":      "Conversation ready",
		"conversation": gin.H{"id": conversationID, "other": other},
	})
}

// ListMessageContacts handles GET /conversations/contacts?q=. It lists the people the caller may
// message: everyone who shares a project with them, optionally filtered by username prefix.
func ListMessageContacts(c *gin.Context) {
	db := c.MustGet("db").(*sql.DB)
	uid, ok := messageUserID(c, "GET /conversations/contacts")
	if !ok {
		return
	}

	// Escape LIKE wildcards so a "%" typed in the search box matches a literal "%".
	q := strings.TrimSpace(c.Query("q"))
	q = strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(q)

	rows, err := db.Query(`
		SELECT DISTINCT u.id, u.username, COALESCE(u.avatar_url, '')
		FROM project_members me
		JOIN project_members other ON other.project_id = me.project_id AND other.user_id <> me.user_id
		JOIN users u ON u.id = other.user_id
		WHERE me.user_id = $1
		  AND ($2::text = '' OR u.username ILIKE $2::text || '%')
		ORDER BY u.username
		LIMIT $3`, uid, q, maxContacts)
	if err != nil {
		slog.Error("Failed to list message contacts", "user_id", uid, "error", err.Error())
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch contacts"})
		return
	}
	defer rows.Close()

	contacts := []models.TaskUserBrief{} // [] not null when empty
	for rows.Next() {
		var u models.TaskUserBrief
		if err := rows.Scan(&u.ID, &u.Username, &u.AvatarURL); err != nil {
			slog.Error("Failed to scan contact", "user_id", uid, "error", err.Error())
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch contacts"})
			return
		}
		contacts = append(contacts, u)
	}
	if err := rows.Err(); err != nil {
		slog.Error("Error iterating contacts", "user_id", uid, "error", err.Error())
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch contacts"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Contacts fetched", "contacts": contacts})
}
