package bot

import (
	"context"
	"errors"
	tg "github.com/go-telegram-bot-api/telegram-bot-api/v5"
	"github.com/google/uuid"
	"github.com/substreamedu/substreamedu-notification-service/internal/client"
	"github.com/substreamedu/substreamedu-notification-service/internal/dto"
	"github.com/substreamedu/substreamedu-notification-service/internal/repository"
	"go.uber.org/zap"
	"strings"
	"testing"
	"time"
)

func TestSchedule(t *testing.T) {
	for _, c := range []struct{ at, zone, now, want string }{
		{"09:15", "Europe/Kyiv", "2026-03-28T08:00:00Z", "2026-03-29T06:15:00Z"},
		{"02:30", "America/New_York", "2026-03-08T05:00:00Z", "2026-03-08T07:00:00Z"},
		{"01:30", "America/New_York", "2026-11-01T05:30:00Z", "2026-11-02T06:30:00Z"},
		{"00:01", "Asia/Kathmandu", "2026-01-01T16:00:00Z", "2026-01-01T18:16:00Z"},
	} {
		now, _ := time.Parse(time.RFC3339, c.now)
		s, err := parseSchedule(c.at + " " + c.zone + " cards")
		if err != nil {
			t.Fatal(err)
		}
		if got := nextDaily(now, s).UTC().Format(time.RFC3339); got != c.want {
			t.Errorf("%s %s want %s", c.zone, got, c.want)
		}
	}
	for _, bad := range []string{"24:00 UTC", "08:15 Local", "09:90 Europe/Kyiv", "10:00 Not/Here", "10:00 UTC test", "9:00 UTC", "10:00 UTC all more"} {
		if _, err := parseSchedule(bad); err == nil {
			t.Error(bad)
		}
	}
}

type fakeReminder struct {
	repository.ReminderStore
	rem      repository.Reminder
	tasks    []client.Homework
	cards    []dto.DictionaryItemResponse
	messages []tg.MessageConfig
	fail     bool
}

func (f *fakeReminder) Preference(_ context.Context, chat int64, user uuid.UUID) (*repository.Reminder, error) {
	r := f.rem
	if r.At.IsZero() || r.Chat != chat || r.User != user {
		return nil, nil
	}
	return &r, nil
}
func (f *fakeReminder) SetReminder(_ context.Context, r repository.Reminder, old string) (bool, error) {
	if old != "" && old != f.rem.Schedule.Token {
		return false, nil
	}
	f.rem = r
	return true, nil
}
func (f *fakeReminder) CardsInZone(context.Context, uuid.UUID, string) ([]dto.DictionaryItemResponse, error) {
	if f.fail {
		return nil, errors.New("offline")
	}
	return f.cards, nil
}
func (f *fakeReminder) PendingHomework(context.Context, uuid.UUID) ([]client.Homework, error) {
	return f.tasks, nil
}
func (f *fakeReminder) job() *reminderJob {
	return &reminderJob{source: f, store: f, log: zap.NewNop(), send: func(c tg.Chattable) (tg.Message, error) {
		f.messages = append(f.messages, c.(tg.MessageConfig))
		return tg.Message{}, nil
	}}
}
func TestReminderFlow(t *testing.T) {
	ctx := context.Background()
	due := time.Date(2026, 12, 3, 15, 0, 0, 0, time.UTC)
	f := &fakeReminder{cards: []dto.DictionaryItemResponse{{ID: 1, ResourceName: "My book"}}, tasks: []client.Homework{{ID: "task", Title: "Past tense", Group: "Group", Due: &due, ShareToken: "token"}}}
	j := f.job()
	user := uuid.New()
	j.configure(ctx, 42, user, "18:00 Asia/Kathmandu")
	first := f.rem
	j.dispatch(ctx, first, first.At)
	j.dispatch(ctx, first, first.At)
	if len(f.messages) != 2 {
		t.Fatal("duplicate", len(f.messages))
	}
	msg := f.messages[1]
	for _, word := range []string{"My book", "Past tense", "20:45"} {
		if !strings.Contains(msg.Text, word) {
			t.Error(msg.Text)
		}
	}
	buttons := msg.ReplyMarkup.(tg.InlineKeyboardMarkup).InlineKeyboard
	open, later := *buttons[0][0].CallbackData, *buttons[0][1].CallbackData
	j.action(ctx, 42, user, open)
	links := f.messages[2].ReplyMarkup.(tg.InlineKeyboardMarkup).InlineKeyboard
	if len(links) != 2 || !strings.Contains(*links[1][0].URL, "/lesson/token?assignmentId=task") {
		t.Fatal(links)
	}
	f.cards = []dto.DictionaryItemResponse{{ID: 2}}
	f.tasks = []client.Homework{{ID: "other"}}
	j.action(ctx, 42, user, open)
	if !strings.Contains(f.messages[3].Text, "Nothing") {
		t.Fatal("stale reminder")
	}
	j.action(ctx, 42, user, later)
	if !f.rem.Schedule.Snoozed || time.Until(f.rem.At) < 59*time.Minute {
		t.Fatal("not snoozed")
	}
	token := f.rem.Schedule.Token
	j.action(ctx, 42, user, later)
	if f.rem.Schedule.Token != token {
		t.Fatal("repeated callback")
	}
	n := len(f.messages)
	j.dispatch(ctx, f.rem, f.rem.At)
	if len(f.messages) != n || f.rem.Schedule.Snoozed {
		t.Fatal("sent unrelated work")
	}
	before := f.rem
	j.configure(ctx, 42, user, "off")
	j.dispatch(ctx, before, before.At)
	if !f.rem.At.IsZero() || len(f.messages) != n+1 {
		t.Fatal("delivery after opt-out")
	}
}

func TestReminderEmptyAndUnavailable(t *testing.T) {
	ctx := context.Background()
	f := &fakeReminder{}
	j := f.job()
	j.configure(ctx, 42, uuid.New(), "18:30 UTC cards")
	j.dispatch(ctx, f.rem, f.rem.At)
	if len(f.messages) != 1 {
		t.Fatal("empty digest")
	}
	f.fail = true
	j.dispatch(ctx, f.rem, f.rem.At)
	if len(f.messages) != 1 {
		t.Fatal("announced completion on error")
	}
}

func TestRapidOptOutKeepsTelegramOrder(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	f := &fakeReminder{}
	b := TelegramBot{reminders: f.job()}
	b.userStates.Store(int64(42), Authenticated(uuid.New()))
	updates := make(chan tg.Update, 2)
	for _, args := range []string{"09:00 UTC", "off"} {
		updates <- tg.Update{Message: &tg.Message{Chat: &tg.Chat{ID: 42, Type: "private"}, From: &tg.User{ID: 42},
			Text: "/reminders " + args, Entities: []tg.MessageEntity{{Type: "bot_command", Length: 10}}}}
	}
	close(updates)
	b.processUpdates(ctx, updates)
	if len(f.messages) != 2 || !f.rem.At.IsZero() || f.messages[1].Text != "Reminders are off." {
		t.Fatal(f.messages)
	}
}
