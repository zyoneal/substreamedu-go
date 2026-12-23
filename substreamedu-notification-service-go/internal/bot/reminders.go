package bot

import (
	"context"
	"fmt"
	"net/url"
	"os"
	"slices"
	"strings"
	"sync"
	"time"
	_ "time/tzdata"

	tg "github.com/go-telegram-bot-api/telegram-bot-api/v5"
	"github.com/google/uuid"
	"github.com/substreamedu/substreamedu-notification-service/internal/client"
	"github.com/substreamedu/substreamedu-notification-service/internal/dto"
	"github.com/substreamedu/substreamedu-notification-service/internal/repository"
	"go.uber.org/zap"
)

type reminderSource interface {
	CardsInZone(context.Context, uuid.UUID, string) ([]dto.DictionaryItemResponse, error)
	PendingHomework(context.Context, uuid.UUID) ([]client.Homework, error)
}
type reminderJob struct {
	store  repository.ReminderStore
	source reminderSource
	send   func(tg.Chattable) (tg.Message, error)
	log    *zap.Logger
}

const help = "Choose a local time and time zone. For example:\n/reminders 18:30 Europe/Kyiv all\n\nReplace all with cards or homework to receive just one topic.\n/reminders off turns reminders off."
const unavailable = "Unable to check right now. Please try again."
const expired = "This reminder is no longer active. Use /reminders to see your settings."

func parseSchedule(input string) (repository.Schedule, error) {
	parts := strings.Fields(input)
	var s repository.Schedule
	if len(parts) == 2 {
		parts = append(parts, "all")
	}
	if len(parts) != 3 || len(parts[0]) != 5 || !slices.Contains([]string{"cards", "homework", "all"}, parts[2]) {
		return s, fmt.Errorf("invalid schedule")
	}
	if _, err := time.Parse("15:04", parts[0]); err != nil {
		return s, err
	}
	if parts[1] == "Local" || len(parts[1]) > 80 {
		return s, fmt.Errorf("invalid timezone")
	}
	if _, err := time.LoadLocation(parts[1]); err != nil {
		return s, err
	}
	s.Clock, s.Zone, s.Mode = parts[0], parts[1], parts[2]
	return s, nil
}

// Find the first occurrence on each local day. Skip a repeated hour and
// advance a missing spring time to the first valid minute after the gap.
func nextDaily(now time.Time, s repository.Schedule) time.Time {
	loc, err := time.LoadLocation(s.Zone)
	if err != nil {
		return time.Time{}
	}
	local := now.In(loc)
	target, _ := time.Parse("15:04", s.Clock)
	for offset := 0; offset < 3; offset++ {
		date := time.Date(local.Year(), local.Month(), local.Day()+offset, 12, 0, 0, 0, loc)
		for t := date.Add(-14 * time.Hour); t.Before(date.Add(14 * time.Hour)); t = t.Add(time.Minute) {
			if t.YearDay() != date.YearDay() || t.Hour()*60+t.Minute() < target.Hour()*60+target.Minute() {
				continue
			}
			if t.After(now) {
				return t
			}
			break
		}
	}
	return time.Time{}
}

func (j *reminderJob) message(chat int64, text string, rows ...[]tg.InlineKeyboardButton) {
	msg := tg.NewMessage(chat, text)
	msg.DisableWebPagePreview = true
	if len(rows) > 0 {
		msg.ReplyMarkup = tg.NewInlineKeyboardMarkup(rows...)
	}
	if _, err := j.send(msg); err != nil {
		j.log.Warn("Telegram reminder delivery failed")
	}
}

func (j *reminderJob) configure(ctx context.Context, chat int64, user uuid.UUID, input string) {
	rem := repository.Reminder{Chat: chat, User: user}
	if input == "" {
		current, err := j.store.Preference(ctx, chat, user)
		if err != nil {
			j.message(chat, unavailable)
			return
		}
		status := "Reminders are off."
		if current != nil {
			s := current.Schedule
			loc, err := time.LoadLocation(s.Zone)
			if err != nil {
				j.message(chat, unavailable)
				return
			}
			status = fmt.Sprintf("Daily · %s · %s · %s\nNext check · %s", s.Mode, s.Clock, s.Zone, current.At.In(loc).Format("02 Jan 15:04"))
		}
		j.message(chat, status+"\n\n"+help)
		return
	}
	reply := "Reminders are off."
	if input != "off" {
		s, err := parseSchedule(input)
		if err != nil {
			j.message(chat, help)
			return
		}
		s.Token = uuid.NewString()
		rem.Schedule = s
		rem.At = nextDaily(time.Now(), s)
		if rem.At.IsZero() {
			j.message(chat, unavailable)
			return
		}
		reply = fmt.Sprintf("Daily · %s · %s · %s\nNext check · %s. No message if nothing is pending.\n/reminders off", s.Mode, s.Clock, s.Zone, rem.At.Format("02 Jan 15:04"))
	}
	if ok, err := j.store.SetReminder(ctx, rem, ""); err != nil || !ok {
		j.message(chat, unavailable)
		return
	}
	j.message(chat, reply)
}

type work struct {
	cards  []int64
	source string
	task   *client.Homework
}

func (w work) empty() bool { return len(w.cards) == 0 && w.task == nil }

func (j *reminderJob) pending(ctx context.Context, r repository.Reminder, originalOnly bool) (work, error) {
	s := r.Schedule
	var w work
	if s.Mode != "homework" && (!originalOnly || len(s.Cards) > 0) {
		cards, err := j.source.CardsInZone(ctx, r.User, s.Zone)
		if err != nil {
			return w, err
		}
		for _, c := range cards {
			if originalOnly && !slices.Contains(s.Cards, c.ID) {
				continue
			}
			w.cards = append(w.cards, c.ID)
			if w.source == "" {
				w.source = c.ResourceName
			}
		}
	}
	if s.Mode != "cards" && (!originalOnly || s.Assignment != "") {
		items, err := j.source.PendingHomework(ctx, r.User)
		if err != nil {
			return w, err
		}
		for i := range items {
			task := &items[i]
			if originalOnly && task.ID != s.Assignment {
				continue
			}
			if w.task == nil || nearer(task.Due, w.task.Due, time.Now()) {
				w.task = task
			}
		}
	}
	return w, nil
}

// Prefer the next deadline, then the most recent overdue assignment.
func nearer(a, b *time.Time, now time.Time) bool {
	if a == nil {
		return false
	}
	if b == nil {
		return true
	}
	if a.Before(now) {
		return b.Before(now) && a.After(*b)
	}
	return b.Before(now) || a.Before(*b)
}

func label(value string) string {
	text := []rune(strings.Join(strings.Fields(value), " "))
	if len(text) > 90 {
		return string(text[:89]) + "…"
	}
	return string(text)
}

func (j *reminderJob) show(r repository.Reminder, w work, links bool) {
	if w.empty() {
		j.message(r.Chat, "Nothing from this reminder is pending now.")
		return
	}
	loc, err := time.LoadLocation(r.Schedule.Zone)
	if err != nil {
		return
	}
	lines := []string{"Study plan · " + time.Now().In(loc).Format("15:04 MST")}
	var rows [][]tg.InlineKeyboardButton
	web := strings.TrimRight(os.Getenv("WEB_APP_URL"), "/")
	if web == "" {
		web = "https://substreamedu.com"
	}
	if len(w.cards) > 0 {
		line := fmt.Sprintf("Cards to practise · %d", len(w.cards))
		if w.source != "" {
			line += "\nFrom · " + label(w.source)
		}
		lines = append(lines, line)
		if links {
			rows = append(rows, tg.NewInlineKeyboardRow(tg.NewInlineKeyboardButtonURL("Review cards", web+"/learning")))
		}
	}
	if task := w.task; task != nil {
		line := "Homework · " + label(task.Group) + "\n" + label(task.Title)
		if task.Due != nil {
			line += "\nDue · " + task.Due.In(loc).Format("02 Jan 15:04 MST")
		}
		lines = append(lines, line)
		if links {
			rows = append(rows, tg.NewInlineKeyboardRow(tg.NewInlineKeyboardButtonURL("Open homework", web+"/lesson/"+url.PathEscape(task.ShareToken)+"?assignmentId="+url.QueryEscape(task.ID))))
		}
	}
	if !links {
		button := func(title, action string) tg.InlineKeyboardButton {
			return tg.NewInlineKeyboardButtonData(title, "rem:"+action+":"+r.Schedule.Token)
		}
		rows = append(rows, tg.NewInlineKeyboardRow(button("Check & open", "open"), button("In 1 hour", "later")), tg.NewInlineKeyboardRow(button("Turn off reminders", "off")))
	}
	j.message(r.Chat, strings.Join(lines, "\n\n"), rows...)
}

func (j *reminderJob) action(ctx context.Context, chat int64, user uuid.UUID, data string) {
	parts := strings.Split(data, ":")
	if len(parts) != 3 {
		return
	}
	rem, err := j.store.Preference(ctx, chat, user)
	if err != nil {
		j.message(chat, unavailable)
		return
	}
	if rem == nil || rem.Schedule.Token != parts[2] {
		j.message(chat, expired)
		return
	}
	reply := "Reminders are off."
	switch parts[1] {
	case "open":
		w, err := j.pending(ctx, *rem, true)
		if err != nil {
			j.message(chat, unavailable)
			return
		}
		current, err := j.store.Preference(ctx, chat, user)
		if err != nil {
			j.message(chat, unavailable)
			return
		}
		if current != nil && current.Schedule.Token == parts[2] {
			j.show(*rem, w, true)
		}
		return
	case "off":
		rem.At = time.Time{}
	case "later":
		loc, err := time.LoadLocation(rem.Schedule.Zone)
		if err != nil {
			j.message(chat, unavailable)
			return
		}
		rem.At = time.Now().Add(time.Hour)
		rem.Schedule.Token = uuid.NewString()
		rem.Schedule.Snoozed = true
		reply = "I’ll check again at " + rem.At.In(loc).Format("02 Jan 15:04 MST") + ".\n/reminders off"
	default:
		return
	}
	ok, err := j.store.SetReminder(ctx, *rem, parts[2])
	if err != nil {
		j.message(chat, unavailable)
		return
	}
	if !ok {
		reply = expired
	}
	j.message(chat, reply)
}

func (j *reminderJob) dispatch(ctx context.Context, r repository.Reminder, now time.Time) {
	old := r.Schedule.Token
	var w work
	if now.Sub(r.At) < time.Hour {
		var err error
		fetch, cancel := context.WithTimeout(ctx, 10*time.Second)
		w, err = j.pending(fetch, r, r.Schedule.Snoozed)
		cancel()
		if err != nil {
			j.log.Warn("Reminder source unavailable")
			if r.Schedule.Retries < 3 {
				r.At = now.Add(5 * time.Minute)
				r.Schedule.Retries++
				r.Schedule.Token = uuid.NewString()
				if _, err := j.store.SetReminder(ctx, r, old); err != nil {
					j.log.Warn("Cannot schedule reminder retry")
				}
				return
			}
			w = work{}
		}
	}
	r.At = nextDaily(now, r.Schedule)
	if r.At.IsZero() {
		return
	}
	r.Schedule.Token = uuid.NewString()
	r.Schedule.Snoozed = false
	r.Schedule.Retries = 0
	r.Schedule.Cards = w.cards
	r.Schedule.Assignment = ""
	if w.task != nil {
		r.Schedule.Assignment = w.task.ID
	}
	ok, err := j.store.SetReminder(ctx, r, old)
	if err != nil {
		j.log.Warn("Reminder scheduling failed")
		return
	}
	if ok && !w.empty() {
		j.show(r, w, false)
	}
}

func (j *reminderJob) run(ctx context.Context) {
	tick := time.NewTicker(30 * time.Second)
	defer tick.Stop()
	for ctx.Err() == nil {
		batch, err := j.store.DueReminders(ctx)
		if err != nil {
			j.log.Warn("Cannot load reminder queue")
		}
		var workers sync.WaitGroup
		for i := 0; i < min(3, len(batch)); i++ {
			workers.Go(func() {
				for k := i; k < len(batch) && ctx.Err() == nil; k += 3 {
					j.dispatch(ctx, batch[k], time.Now())
				}
			})
		}
		workers.Wait()
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
		}
	}
}
