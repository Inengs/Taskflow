package controllers

import (
	"bytes"
	"database/sql"
	"database/sql/driver"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"regexp"
	"testing"
	"time"

	sqlmock "github.com/DATA-DOG/go-sqlmock"
	"github.com/Inengs/realtime-task-app/middleware"
	"github.com/Inengs/realtime-task-app/utils"
	"github.com/gin-gonic/gin"
	"github.com/lib/pq"
	"golang.org/x/crypto/bcrypt"
)

func profileRouter(t *testing.T) (*sql.DB, sqlmock.Sqlmock, *gin.Engine) {
	t.Helper()
	gin.SetMode(gin.TestMode)
	db, m, e := sqlmock.New()
	if e != nil {
		t.Fatal(e)
	}
	r := gin.New()
	r.Use(func(c *gin.Context) { c.Set("db", db); c.Next() })
	r.GET("/auth/me", middleware.AuthMiddleware(), MeFunc)
	r.PATCH("/users/me", middleware.AuthMiddleware(), UpdateMyProfile)
	r.PATCH("/users/me/password", middleware.AuthMiddleware(), ChangeMyPassword)
	return db, m, r
}
func request(r *gin.Engine, method, path, body string, authenticated bool) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	q := httptest.NewRequest(method, path, bytes.NewBufferString(body))
	q.Header.Set("Content-Type", "application/json")
	if authenticated {
		token, _ := utils.GenerateAuthToken(42)
		q.Header.Set("Authorization", "Bearer "+token)
	}
	r.ServeHTTP(w, q)
	return w
}
func TestMeProfileAndUnauthorized(t *testing.T) {
	db, m, r := profileRouter(t)
	defer db.Close()
	joined := time.Date(2024, 2, 3, 4, 5, 6, 0, time.UTC)
	m.ExpectQuery(regexp.QuoteMeta("SELECT id, username, email, COALESCE(verified,FALSE), created_at FROM users WHERE id=$1")).WithArgs(42).WillReturnRows(sqlmock.NewRows([]string{"id", "username", "email", "verified", "created_at"}).AddRow(42, "ada", "ada@example.com", true, joined))
	w := request(r, "GET", "/auth/me", "", true)
	if w.Code != 200 {
		t.Fatalf("status=%d body=%s", w.Code, w.Body.String())
	}
	var data map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &data); err != nil {
		t.Fatal(err)
	}
	user := data["user"].(map[string]any)
	if user["user_id"] != float64(42) {
		t.Fatal(user)
	}
	if user["username"] != "ada" {
		t.Fatal(user)
	}
	if user["verified"] != true {
		t.Fatal(user)
	}
	if bytes.Contains(w.Body.Bytes(), []byte("password")) {
		t.Fatal(w.Body.String())
	}
	if err := m.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
	w = request(r, "GET", "/auth/me", "", false)
	if w.Code != 401 {
		t.Fatalf("status=%d", w.Code)
	}
}
func TestProfileUpdateUsername(t *testing.T) {
	db, m, r := profileRouter(t)
	defer db.Close()
	m.ExpectQuery(`UPDATE users SET username=.*RETURNING id,username,email`).WithArgs("newname", nil, nil, nil, 42).WillReturnRows(sqlmock.NewRows([]string{"id", "username", "email", "verified", "created_at"}).AddRow(42, "newname", "a@b.com", true, time.Now()))
	w := request(r, "PATCH", "/users/me", `{"username":"newname"}`, true)
	if w.Code != 200 {
		t.Fatalf("status=%d body=%s", w.Code, w.Body.String())
	}
	if err := m.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}
func TestProfileEmailVerificationOnlyOnChange(t *testing.T) {
	original := sendProfileVerificationEmail
	defer func() { sendProfileVerificationEmail = original }()
	calls := 0
	sendProfileVerificationEmail = func(email, token string) error {
		calls++
		if email != "next@example.com" {
			t.Fatal(email)
		}
		if token == "" {
			t.Fatal("empty token")
		}
		return nil
	}
	for _, tc := range []struct {
		name, email string
		changed     bool
	}{{"same", "a@example.com", false}, {"changed", "next@example.com", true}} {
		t.Run(tc.name, func(t *testing.T) {
			db, m, r := profileRouter(t)
			defer db.Close()
			m.ExpectQuery(`SELECT email FROM users WHERE id=\$1`).WithArgs(42).WillReturnRows(sqlmock.NewRows([]string{"email"}).AddRow("a@example.com"))
			var tokenArg any
			var expiryArg any
			if tc.changed {
				tokenArg = sqlmock.AnyArg()
				expiryArg = sqlmock.AnyArg()
			}
			m.ExpectQuery(`UPDATE users SET username=.*RETURNING id,username,email`).WithArgs(nil, tc.email, tokenArg, expiryArg, 42).WillReturnRows(sqlmock.NewRows([]string{"id", "username", "email", "verified", "created_at"}).AddRow(42, "ada", tc.email, !tc.changed, time.Now()))
			before := calls
			w := request(r, "PATCH", "/users/me", `{"email":"`+tc.email+`"}`, true)
			if w.Code != 200 {
				t.Fatalf("status=%d body=%s", w.Code, w.Body.String())
			}
			if tc.changed {
				if calls != before+1 {
					t.Fatalf("calls=%d", calls)
				}
			} else {
				if calls != before {
					t.Fatalf("calls=%d", calls)
				}
			}
			if err := m.ExpectationsWereMet(); err != nil {
				t.Fatal(err)
			}
		})
	}
}
func TestPasswordChangeHashAndWrongPassword(t *testing.T) {
	db, m, r := profileRouter(t)
	defer db.Close()
	old, _ := bcrypt.GenerateFromPassword([]byte("old-pass"), bcrypt.MinCost)
	m.ExpectQuery(`SELECT password FROM users WHERE id=\$1`).WithArgs(42).WillReturnRows(sqlmock.NewRows([]string{"password"}).AddRow(string(old)))
	m.ExpectExec(`UPDATE users SET password=\$1 WHERE id=\$2`).WithArgs(sqlmock.AnyArg(), 42).WillReturnResult(sqlmock.NewResult(0, 1))
	w := request(r, "PATCH", "/users/me/password", `{"current_password":"old-pass","new_password":"new-pass"}`, true)
	if w.Code != 200 {
		t.Fatalf("status=%d body=%s", w.Code, w.Body.String())
	}
	if err := m.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
	db2, m2, r2 := profileRouter(t)
	defer db2.Close()
	m2.ExpectQuery(`SELECT password FROM users WHERE id=\$1`).WithArgs(42).WillReturnRows(sqlmock.NewRows([]string{"password"}).AddRow(string(old)))
	w = request(r2, "PATCH", "/users/me/password", `{"current_password":"wrong","new_password":"new-pass"}`, true)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d", w.Code)
	}
	if err := m2.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestProfileUpdateConflictsAndInvalidInputs(t *testing.T) {
	original := sendProfileVerificationEmail
	defer func() { sendProfileVerificationEmail = original }()
	calls := 0
	sendProfileVerificationEmail = func(string, string) error { calls++; return nil }
	cases := []struct {
		name, body, constraint string
		status                 int
		emailLookup            bool
	}{
		{"duplicate username", `{"username":"taken"}`, "users_username_key", http.StatusConflict, false},
		{"duplicate email", `{"email":"taken@example.com"}`, "users_email_key", http.StatusConflict, true},
		{"invalid username", `{"username":"x"}`, "", http.StatusBadRequest, false},
		{"invalid email", `{"email":"bad"}`, "", http.StatusBadRequest, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			db, m, r := profileRouter(t)
			defer db.Close()
			if tc.emailLookup {
				m.ExpectQuery(`SELECT email FROM users WHERE id=\$1`).WithArgs(42).WillReturnRows(sqlmock.NewRows([]string{"email"}).AddRow("old@example.com"))
			}
			if tc.constraint != "" {
				m.ExpectQuery(`UPDATE users SET username=.*RETURNING id,username,email`).WillReturnError(&pq.Error{Code: "23505", Constraint: tc.constraint})
			}
			before := calls
			w := request(r, "PATCH", "/users/me", tc.body, true)
			if w.Code != tc.status {
				t.Fatalf("status=%d body=%s", w.Code, w.Body.String())
			}
			if tc.constraint != "" && !bytes.Contains(w.Body.Bytes(), []byte("already taken")) {
				t.Fatal(w.Body.String())
			}
			if calls != before {
				t.Fatalf("email sender called after failed update: %d", calls-before)
			}
			if err := m.ExpectationsWereMet(); err != nil {
				t.Fatal(err)
			}
		})
	}
}

type bcryptArgument struct{ password string }

func (b bcryptArgument) Match(v driver.Value) bool {
	hash, ok := v.(string)
	return ok && bcrypt.CompareHashAndPassword([]byte(hash), []byte(b.password)) == nil
}

func TestPasswordUpdateValidatesAndStoresBcryptHash(t *testing.T) {
	db, m, r := profileRouter(t)
	defer db.Close()
	old, _ := bcrypt.GenerateFromPassword([]byte("old-pass"), bcrypt.MinCost)
	m.ExpectQuery(`SELECT password FROM users WHERE id=\$1`).WithArgs(42).WillReturnRows(sqlmock.NewRows([]string{"password"}).AddRow(string(old)))
	m.ExpectExec(`UPDATE users SET password=\$1 WHERE id=\$2`).WithArgs(bcryptArgument{password: "new-pass"}, 42).WillReturnResult(sqlmock.NewResult(0, 1))
	w := request(r, "PATCH", "/users/me/password", `{"current_password":"old-pass","new_password":"new-pass"}`, true)
	if w.Code != 200 {
		t.Fatalf("status=%d body=%s", w.Code, w.Body.String())
	}
	if err := m.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
	db2, m2, r2 := profileRouter(t)
	defer db2.Close()
	w = request(r2, "PATCH", "/users/me/password", `{"current_password":"old-pass","new_password":"short"}`, true)
	if w.Code != 400 {
		t.Fatalf("status=%d", w.Code)
	}
	if err := m2.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}
