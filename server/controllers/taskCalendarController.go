package controllers

import (
	"database/sql"
	"log/slog"
	"net/http"
	"time"

	"github.com/Inengs/realtime-task-app/models"
	"github.com/gin-gonic/gin"
)

const (
	maxCalendarTasks    = 500
	maxCalendarSpanDays = 62 // a 6-week month grid is 42 days; this leaves room without allowing "everything"
)

// ListCalendarTasks handles GET /tasks/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD (both inclusive).
// Tasks assigned to the caller, in projects they still belong to, due inside the range.
// Completed tasks are included so the calendar shows what got done.
func ListCalendarTasks(c *gin.Context) {
	db := c.MustGet("db").(*sql.DB)

	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}
	uid, ok := userID.(int)
	if !ok {
		slog.Error("user_id in context is not an int", "endpoint", "GET /tasks/calendar")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error"})
		return
	}

	// time.Parse returns UTC. Due dates are saved as noon UTC, so UTC day boundaries are right.
	from, err := time.Parse("2006-01-02", c.Query("from"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "from must be a date like 2026-12-01"})
		return
	}
	to, err := time.Parse("2006-01-02", c.Query("to"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "to must be a date like 2026-12-31"})
		return
	}
	if to.Before(from) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "to must not be before from"})
		return
	}
	if to.Sub(from) > maxCalendarSpanDays*24*time.Hour {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Date range is too large"})
		return
	}
	endExclusive := to.AddDate(0, 0, 1) // include the whole last day

	// Joining project_members keeps this correct even if an assignment outlived a membership.
	// Fetch one extra row to detect truncation.
	rows, err := db.Query(`
		SELECT t.id, t.project_id, p.name, t.title, t.status, t.priority, t.due_date
		FROM task_assignees ta
		JOIN tasks t ON t.id = ta.task_id
		JOIN projects p ON p.id = t.project_id
		JOIN project_members pm ON pm.project_id = t.project_id AND pm.user_id = $1
		WHERE ta.user_id = $1
		  AND t.due_date >= $2 AND t.due_date < $3
		ORDER BY t.due_date ASC,
		         CASE t.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
		         t.id
		LIMIT $4`, uid, from, endExclusive, maxCalendarTasks+1)
	if err != nil {
		slog.Error("Failed to list calendar tasks", "user_id", uid, "error", err.Error())
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch tasks"})
		return
	}
	defer rows.Close()

	tasks := []models.CalendarTask{} // [] not null when empty
	for rows.Next() {
		var t models.CalendarTask
		if err := rows.Scan(&t.ID, &t.ProjectID, &t.ProjectName, &t.Title,
			&t.Status, &t.Priority, &t.DueDate); err != nil {
			slog.Error("Failed to scan calendar task", "user_id", uid, "error", err.Error())
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch tasks"})
			return
		}
		tasks = append(tasks, t)
	}
	if err := rows.Err(); err != nil {
		slog.Error("Error iterating calendar tasks", "user_id", uid, "error", err.Error())
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch tasks"})
		return
	}

	truncated := len(tasks) > maxCalendarTasks
	if truncated {
		tasks = tasks[:maxCalendarTasks]
	}

	c.JSON(http.StatusOK, gin.H{"message": "Tasks fetched", "tasks": tasks, "truncated": truncated})
}
