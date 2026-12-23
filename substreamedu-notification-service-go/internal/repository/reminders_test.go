package repository

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/substreamedu/substreamedu-notification-service/internal/model"
)

func TestReminderPostgres(t *testing.T) {
	dsn := os.Getenv("REMINDER_TEST_DATABASE")
	if dsn == "" {
		t.Skip("requires disposable notification database")
	}
	ctx := context.Background()
	db, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	r := NewTelegramUserRepository(db)
	user := model.TelegramUser{ChatID: 12345, UserID: uuid.New(), IsActive: true}
	save := func() {
		if err := r.Save(ctx, &user); err != nil {
			t.Fatal(err)
		}
	}
	due := func(n int) []Reminder {
		rows, err := r.DueReminders(ctx)
		if err != nil || len(rows) != n {
			t.Fatalf("due: %v %v", rows, err)
		}
		return rows
	}
	save()
	due(0)
	rem := Reminder{Chat: user.ChatID, User: user.UserID, At: time.Now().Add(-time.Minute), Schedule: Schedule{Clock: "09:00", Zone: "UTC", Mode: "all", Token: "before"}}
	set := func(expected string, want bool) {
		t.Helper()
		ok, err := r.SetReminder(ctx, rem, expected)
		if err != nil || ok != want {
			t.Fatalf("update %q: %v %v", expected, ok, err)
		}
	}
	set("", true)
	save()
	rem = due(1)[0]
	if rem.Schedule.Token != "before" {
		t.Fatal("lost settings")
	}
	rem.Schedule.Token = "after"
	rem.Schedule.Cards = []int64{4, 7}
	set("before", true)
	set("before", false)
	stored, err := NewTelegramUserRepository(db).Preference(ctx, user.ChatID, user.UserID)
	if err != nil || stored == nil || len(stored.Schedule.Cards) != 2 {
		t.Fatal(stored, err)
	}
	prev := rem.At
	rem.At = time.Time{}
	set("after", true)
	due(0)
	rem.At = prev
	set("", true)
	user.UserID = uuid.New()
	save()
	due(0)
	set("", false)
	rem.User = user.UserID
	set("", true)
	if err := r.Deactivate(ctx, user.ChatID); err != nil {
		t.Fatal(err)
	}
	due(0)
	set("", false)
}
