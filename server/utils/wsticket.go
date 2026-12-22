package utils

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"sync"
	"time"
)

const (
	WSTicketTTL  = 30 * time.Second
	maxWSTickets = 10000 // hard cap so the map can't grow without bound
)

var ErrTooManyTickets = errors.New("too many outstanding websocket tickets")

type ticketEntry struct {
	userID  int
	expires time.Time
}

var wsTickets = struct {
	mu sync.Mutex
	m  map[string]ticketEntry
}{m: make(map[string]ticketEntry)}

// IssueWSTicket returns a random one-time ticket that proves "this is userID" for the next 30 seconds.
func IssueWSTicket(userID int) (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	ticket := hex.EncodeToString(b)
	now := time.Now()

	wsTickets.mu.Lock()
	defer wsTickets.mu.Unlock()

	// Tickets live for seconds, so sweeping on every issue keeps the map tiny.
	for k, e := range wsTickets.m {
		if now.After(e.expires) {
			delete(wsTickets.m, k)
		}
	}
	if len(wsTickets.m) >= maxWSTickets {
		return "", ErrTooManyTickets
	}
	wsTickets.m[ticket] = ticketEntry{userID: userID, expires: now.Add(WSTicketTTL)}
	return ticket, nil
}

// RedeemWSTicket consumes a ticket. It works once: the ticket is deleted even if it has expired.
func RedeemWSTicket(ticket string) (int, bool) {
	wsTickets.mu.Lock()
	defer wsTickets.mu.Unlock()

	e, ok := wsTickets.m[ticket]
	if !ok {
		return 0, false
	}
	delete(wsTickets.m, ticket)
	if time.Now().After(e.expires) {
		return 0, false
	}
	return e.userID, true
}
