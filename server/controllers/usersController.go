package controllers

import (
	"database/sql"
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/Inengs/realtime-task-app/models"
	"github.com/Inengs/realtime-task-app/utils"
	"github.com/gin-gonic/gin"
	"github.com/lib/pq"
	"golang.org/x/crypto/bcrypt"
)

var sendProfileVerificationEmail = utils.SendVerificationEmail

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
	uid, ok := c.Get("user_id")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Not authenticated"})
		return
	}
	var input struct {
		Username *string `json:"username"`
		Email    *string `json:"email"`
	}
	if err := c.ShouldBindJSON(&input); err != nil || (input.Username == nil && input.Email == nil) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Username or email is required"})
		return
	}
	var username, email string
	var err error
	if input.Username != nil {
		username, err = SanitizeUsername(*input.Username)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
	}
	if input.Email != nil {
		email, err = SanitizeEmail(*input.Email)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
	}
	var token string
	var expiry time.Time
	if input.Email != nil {
		var currentEmail string
		if err := db.QueryRow(`SELECT email FROM users WHERE id=$1`, uid).Scan(&currentEmail); err != nil {
			if err == sql.ErrNoRows {
				c.JSON(http.StatusNotFound, gin.H{"error": "User not found"})
				return
			}
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
			return
		}
		if email != currentEmail {
			token, err = utils.GenerateVerificationToken()
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not generate verification token"})
				return
			}
			expiry = time.Now().Add(24 * time.Hour)
		}
	}
	var user models.UserResponse
	query := `UPDATE users SET username=COALESCE($1,username), email=COALESCE($2,email), verified=CASE WHEN $2 IS NOT NULL AND email<>$2 THEN FALSE ELSE verified END, verification_token=CASE WHEN $2 IS NOT NULL AND email<>$2 THEN $3 ELSE verification_token END, verification_token_expiry=CASE WHEN $2 IS NOT NULL AND email<>$2 THEN $4 ELSE verification_token_expiry END WHERE id=$5 RETURNING id,username,email,COALESCE(verified,FALSE),created_at`
	var usernameArg, emailArg any
	if input.Username != nil {
		usernameArg = username
	}
	if input.Email != nil {
		emailArg = email
	}
	err = db.QueryRow(query, usernameArg, emailArg, nullableString(token), nullableTime(expiry), uid).Scan(&user.UserID, &user.Username, &user.Email, &user.Verified, &user.CreatedAt)
	if err != nil {
		var pqErr *pq.Error
		if errors.As(err, &pqErr) && pqErr.Code == "23505" {
			field := "Username"
			if strings.Contains(pqErr.Constraint, "email") {
				field = "Email"
			}
			c.JSON(http.StatusConflict, gin.H{"error": field + " already taken"})
			return
		}
		slog.Error("Profile update failed", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}
	if input.Email != nil && token != "" {
		if err := sendProfileVerificationEmail(user.Email, token); err != nil {
			slog.Error("Verification email failed", "user_id", user.UserID, "error", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Email updated but verification email could not be sent"})
			return
		}
	}
	c.JSON(http.StatusOK, gin.H{"message": "Profile updated", "user": user})
}
func nullableString(s string) any {
	if s == "" {
		return nil
	}
	return s
}
func nullableTime(t time.Time) any {
	if t.IsZero() {
		return nil
	}
	return t
}

func ChangeMyPassword(c *gin.Context) {
	db := c.MustGet("db").(*sql.DB)
	uid, ok := c.Get("user_id")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Not authenticated"})
		return
	}
	var input struct {
		CurrentPassword string `json:"current_password" binding:"required"`
		NewPassword     string `json:"new_password" binding:"required,min=6,max=32"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "New password must be 6 to 32 characters and current password is required"})
		return
	}
	var hash string
	if err := db.QueryRow(`SELECT password FROM users WHERE id=$1`, uid).Scan(&hash); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(input.CurrentPassword)) != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Current password is incorrect"})
		return
	}
	newHash, err := bcrypt.GenerateFromPassword([]byte(input.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not hash password"})
		return
	}
	if _, err = db.Exec(`UPDATE users SET password=$1 WHERE id=$2`, string(newHash), uid); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}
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
