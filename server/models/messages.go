package models

import "time"

// MessagePreview is the last message shown in the conversation list.
type MessagePreview struct {
	ID        int       `json:"id"`
	Body      string    `json:"body"` // truncated by the query
	SenderID  int       `json:"sender_id"`
	CreatedAt time.Time `json:"created_at"`
}

// ConversationItem is one row of the conversation list, from the caller's point of view.
type ConversationItem struct {
	ID          int            `json:"id"`
	Other       TaskUserBrief  `json:"other"` // the person on the other side
	LastMessage MessagePreview `json:"last_message"`
	UnreadCount int            `json:"unread_count"`
}

// StartConversationInput is the body for POST /conversations.
type StartConversationInput struct {
	UserID int `json:"user_id"`
}