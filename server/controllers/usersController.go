package controllers

import (
	"crypto/subtle"
	"database/sql"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/Inengs/realtime-task-app/models"
	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
	"github.com/lib/pq"
	"golang.org/x/crypto/bcrypt"
)

var profileValidator = validator.New()

func GetMe(c *gin.Context) {
	db := c.MustGet("db").(*sql.DB)

	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Not authenticated"})
		return
	}
	uid, ok := userID.(int)
	if !ok {
		slog.Error("Invalid user_id in context", "endpoint", "GET /users/me")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error"})
		return
	}

	var user struct {
		ID          int       `json:"id"`
		Username    string    `json:"username"`
		Email       string    `json:"email"`
		Verified    bool      `json:"verified"`
		AvatarURL   string    `json:"avatar_url"`
		CreatedAt   time.Time `json:"created_at"`
		Preferences struct {
			WeekStart string `json:"week_start"`
		} `json:"preferences"`
	}

	err := db.QueryRow(`
		SELECT u.id, u.username, u.email, COALESCE(u.verified, FALSE),
		       COALESCE(u.avatar_url, ''), COALESCE(u.created_at, NOW()),
		       COALESCE(s.week_start, 'monday')
		FROM users u
		LEFT JOIN user_settings s ON s.user_id = u.id
		WHERE u.id = $1
	`, uid).Scan(
		&user.ID, &user.Username, &user.Email, &user.Verified,
		&user.AvatarURL, &user.CreatedAt, &user.Preferences.WeekStart,
	)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "User not found"})
		return
	}
	if err != nil {
		slog.Error("Current user lookup failed", "user_id", uid, "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "User info retrieved",
		"user":    user,
	})
}

func UpdateMyProfile(c *gin.Context) {
	db := c.MustGet("db").(*sql.DB)
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Not authenticated"})
		return
	}
	uid, ok := userID.(int)
	if !ok {
		slog.Error("Invalid user_id in context", "endpoint", "PATCH /users/me")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error"})
		return
	}

	var input struct {
		Username  *string `json:"username"`
		AvatarURL *string `json:"avatar_url"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		if errors.Is(err, io.EOF) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Nothing to update"})
			return
		}
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}
	if input.Username == nil && input.AvatarURL == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Nothing to update"})
		return
	}

	var username *string
	if input.Username != nil {
		sanitized, err := SanitizeUsername(*input.Username)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		if err := profileValidator.Var(sanitized, "required,min=3,max=20"); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Username must be 3 to 20 characters"})
			return
		}
		username = &sanitized
	}

	var avatarURL *string
	if input.AvatarURL != nil {
		value := strings.TrimSpace(*input.AvatarURL)
		if utf8.RuneCountInString(value) > 500 || profileValidator.Var(value, "max=500") != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Avatar URL must be 500 characters or fewer"})
			return
		}
		if value != "" {
			parsedURL, err := url.Parse(value)
			if err != nil || !parsedURL.IsAbs() || parsedURL.Host == "" || parsedURL.Hostname() == "" ||
				(!strings.EqualFold(parsedURL.Scheme, "http") && !strings.EqualFold(parsedURL.Scheme, "https")) {
				c.JSON(http.StatusBadRequest, gin.H{"error": "Avatar URL must be an absolute HTTP or HTTPS URL"})
				return
			}
		}
		avatarURL = &value
	}

	tx, err := db.Begin()
	if err != nil {
		slog.Error("Profile update transaction failed", "user_id", uid, "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}
	defer tx.Rollback()

	var currentUsername, currentAvatarURL string
	if err := tx.QueryRow(`SELECT username, COALESCE(avatar_url, '') FROM users WHERE id = $1 FOR UPDATE`, uid).Scan(&currentUsername, &currentAvatarURL); err != nil {
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "User not found"})
			return
		}
		slog.Error("Current profile lookup failed", "user_id", uid, "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}

	var usernameArg, avatarURLArg any
	if username != nil && *username != currentUsername {
		usernameArg = *username
	}
	if avatarURL != nil && *avatarURL != currentAvatarURL {
		avatarURLArg = *avatarURL
	}
	if usernameArg == nil && avatarURLArg == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Nothing to update"})
		return
	}

	var user struct {
		ID          int       `json:"id"`
		Username    string    `json:"username"`
		Email       string    `json:"email"`
		Verified    bool      `json:"verified"`
		AvatarURL   string    `json:"avatar_url"`
		CreatedAt   time.Time `json:"created_at"`
		Preferences struct {
			WeekStart string `json:"week_start"`
		} `json:"preferences"`
	}

	err = tx.QueryRow(`
		UPDATE users
		SET username = COALESCE($1, username), avatar_url = COALESCE($2, avatar_url)
		WHERE id = $3
		RETURNING id, username, email, COALESCE(verified, FALSE),
		          COALESCE(avatar_url, ''), COALESCE(created_at, NOW())
	`, usernameArg, avatarURLArg, uid).Scan(
		&user.ID, &user.Username, &user.Email, &user.Verified,
		&user.AvatarURL, &user.CreatedAt,
	)
	if err != nil {
		var pqErr *pq.Error
		if errors.As(err, &pqErr) && pqErr.Code == "23505" {
			c.JSON(http.StatusConflict, gin.H{"error": "Username is already taken"})
			return
		}
		slog.Error("Profile update failed", "user_id", uid, "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}

	err = tx.QueryRow(`SELECT week_start FROM user_settings WHERE user_id = $1`, uid).Scan(&user.Preferences.WeekStart)
	if err == sql.ErrNoRows {
		user.Preferences.WeekStart = "monday"
	} else if err != nil {
		slog.Error("User preferences lookup failed", "user_id", uid, "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}

	if err := tx.Commit(); err != nil {
		slog.Error("Profile update commit failed", "user_id", uid, "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Profile updated", "user": user})
}

func UpdateMyPreferences(c *gin.Context) {
	db := c.MustGet("db").(*sql.DB)
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Not authenticated"})
		return
	}
	uid, ok := userID.(int)
	if !ok {
		slog.Error("Invalid user_id in context", "endpoint", "PATCH /users/me/preferences")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error"})
		return
	}

	var input struct {
		WeekStart string `json:"week_start"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		if errors.Is(err, io.EOF) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "week_start is required"})
			return
		}
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}
	if input.WeekStart != "monday" && input.WeekStart != "sunday" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "week_start must be monday or sunday"})
		return
	}

	if _, err := db.Exec(`
		INSERT INTO user_settings (user_id, week_start)
		VALUES ($1, $2)
		ON CONFLICT (user_id) DO UPDATE SET week_start = EXCLUDED.week_start
	`, uid, input.WeekStart); err != nil {
		slog.Error("User preferences update failed", "user_id", uid, "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}

	var user struct {
		ID          int       `json:"id"`
		Username    string    `json:"username"`
		Email       string    `json:"email"`
		Verified    bool      `json:"verified"`
		AvatarURL   string    `json:"avatar_url"`
		CreatedAt   time.Time `json:"created_at"`
		Preferences struct {
			WeekStart string `json:"week_start"`
		} `json:"preferences"`
	}
	err := db.QueryRow(`
		SELECT u.id, u.username, u.email, COALESCE(u.verified, FALSE),
		       COALESCE(u.avatar_url, ''), COALESCE(u.created_at, NOW()),
		       COALESCE(s.week_start, 'monday')
		FROM users u
		LEFT JOIN user_settings s ON s.user_id = u.id
		WHERE u.id = $1
	`, uid).Scan(
		&user.ID, &user.Username, &user.Email, &user.Verified,
		&user.AvatarURL, &user.CreatedAt, &user.Preferences.WeekStart,
	)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "User not found"})
		return
	}
	if err != nil {
		slog.Error("Updated user preferences lookup failed", "user_id", uid, "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Preferences updated", "user": user})
}

func ChangeMyPassword(c *gin.Context) {
	db := c.MustGet("db").(*sql.DB)
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Not authenticated"})
		return
	}
	uid, ok := userID.(int)
	if !ok {
		slog.Error("Invalid user_id in context", "endpoint", "PATCH /users/me/password")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error"})
		return
	}

	var input struct {
		CurrentPassword string `json:"current_password" binding:"required"`
		NewPassword     string `json:"new_password" binding:"required"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Current password and new password are required"})
		return
	}

	currentPassword := SanitizeInput(input.CurrentPassword)
	newPassword := SanitizeInput(input.NewPassword)
	if len(newPassword) > 72 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "New password must not exceed 72 bytes"})
		return
	}
	if len(newPassword) < minPasswordLength || len(newPassword) > maxPasswordLength {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Password length must be between 6 and 32 characters"})
		return
	}

	var hash string
	if err := db.QueryRow(`SELECT password FROM users WHERE id = $1`, uid).Scan(&hash); err != nil {
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "User not found"})
			return
		}
		slog.Error("Password lookup failed", "user_id", uid, "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(currentPassword)) != nil {
		c.JSON(http.StatusForbidden, gin.H{"error": "Current password is incorrect"})
		return
	}
	if subtle.ConstantTimeCompare([]byte(currentPassword), []byte(newPassword)) == 1 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "New password must be different from the current password"})
		return
	}

	newHash, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcrypt.DefaultCost)
	if err != nil {
		slog.Error("Password hash generation failed", "user_id", uid, "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not hash password"})
		return
	}
	if _, err = db.Exec(`UPDATE users SET password = $1 WHERE id = $2`, string(newHash), uid); err != nil {
		slog.Error("Password update failed", "user_id", uid, "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}

	// TODO(sessions): other devices stay logged in (stateless JWT, accepted for v1).
	// TODO(notifications): email the user that their password changed.
	c.JSON(http.StatusOK, gin.H{"message": "Password updated"})
}

// UserListFunc lists all users
//
//	@Summary	List users
//	@Tags		users
//	@Produce	json
//	@Security	SessionCookie
//	@Success	200	{object}	map[string]any	"message + users array"
//	@Failure	401	{object}	map[string]any
//	@Router		/users [get]

// userListFunc handles GET /users to return a list of all users
func UserListFunc(c *gin.Context) {
	// Get database connection from context
	db := c.MustGet("db").(*sql.DB)

	// Query all users from the database
	rows, err := db.Query(`SELECT id, username, email FROM users`)
	if err != nil {
		// Return 500 for database errors
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}
	defer rows.Close()

	// Collect users into a slice
	var users []models.UserResponse
	for rows.Next() {
		var user models.UserResponse
		if err := rows.Scan(&user.UserID, &user.Username, &user.Email); err != nil {
			// Return 500 if scanning fails
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}
		users = append(users, user)
	}

	// Check for errors during iteration
	if err := rows.Err(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}

	// SUCCESS RESPONSE
	// Return 200 with list of users
	c.JSON(http.StatusOK, gin.H{"message": "Users retrieved successfully", "users": users})
}

// UserDetailsFunc fetches one user by ID
//
//	@Summary	User details
//	@Tags		users
//	@Produce	json
//	@Security	SessionCookie
//	@Param		id	path		int	true	"User ID"
//	@Success	200	{object}	map[string]any
//	@Failure	404	{object}	map[string]any
//	@Router		/users/{id} [get]

// userDetailsFunc handles GET /users/:id to return details of a specific user
func UserDetailsFunc(c *gin.Context) {
	// Get database connection from context
	db := c.MustGet("db").(*sql.DB)

	// Get user ID from URL parameter
	idStr := c.Param("id")
	userID, err := strconv.Atoi(idStr)
	if err != nil {
		// Return 400 if ID is not a valid integer
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid user ID"})
		return
	}

	// Query user details by ID
	var user models.UserResponse
	query := `SELECT id, username, email FROM users WHERE id=$1`
	err = db.QueryRow(query, userID).Scan(&user.UserID, &user.Username, &user.Email)
	if err == sql.ErrNoRows {
		// Return 404 if user not found
		c.JSON(http.StatusNotFound, gin.H{"error": "User not found"})
		return
	}
	if err != nil {
		// Return 500 for database errors
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}

	// SUCCESS RESPONSE
	// Return 200 with user details
	c.JSON(http.StatusOK, gin.H{"message": "User details retrieved", "user": user})
}
