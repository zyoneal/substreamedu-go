package repository

import (
	"context"
	"encoding/json"
	"os"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
)

const worksheet = `{"comprehension_questions":[{"question":"Who?","correct_index":0},{"question":"Where?","correct_index":1}],"grammar_focus":[{"exercise_answer":""},{"exercise_gap_fill":"I ___","exercise_answer":"have"}]}`

func TestTeacherQuestionResults(t *testing.T) {
	var plan lessonGradingPayload
	require.NoError(t, json.Unmarshal([]byte(worksheet), &plan))
	results := plan.questions()
	require.Len(t, results, 3)
	plan.count(results, map[string]int{"0": 0}, map[string]string{"1": " HAVE "})
	plan.count(results, map[string]int{"0": 1, "1": 1}, nil)
	require.Equal(t, "Who?", results[0].Prompt)
	require.Equal(t, "I ___", results[2].Prompt)
	for i, answered := range []int{2, 1, 1} {
		require.Equal(t, answered, results[i].Answered)
		require.Equal(t, 1, results[i].Correct)
	}
}

// Run only against a disposable database with the lesson and group migrations.
func TestTeacherReusePostgres(t *testing.T) {
	dsn := os.Getenv("TEACHER_TEST_DATABASE")
	if dsn == "" {
		t.Skip("disposable database required")
	}
	ctx := context.Background()
	db, err := pgxpool.New(ctx, dsn)
	require.NoError(t, err)
	defer db.Close()
	lessons := NewLessonRepository(db)
	assignments := NewAssignmentRepository(db)
	teacher, student := uuid.New(), uuid.New()
	owner := teacher.String()
	var req dto.SaveLessonRequest
	req.Title = "Test"
	require.NoError(t, json.Unmarshal([]byte(worksheet), &req.Content))
	first, err := lessons.CreateLesson(ctx, &owner, req)
	require.NoError(t, err)
	first, err = lessons.UpdateLesson(ctx, first.ID, owner, req)
	require.NoError(t, err)
	group := uuid.New()
	_, err = db.Exec(ctx, "INSERT INTO learning_groups(id,owner_id,name,invite_code) VALUES($1,$2,'Class',$3)", group, teacher, group.String()[:8])
	require.NoError(t, err)
	_, err = db.Exec(ctx, "INSERT INTO group_members(group_id,user_id,role) VALUES($1,$2,'teacher'),($1,$3,'student')", group, teacher, student)
	require.NoError(t, err)
	task, err := assignments.CreateAssignment(ctx, group, teacher, uuid.MustParse(first.ID), "", "", nil)
	require.NoError(t, err)
	_, err = assignments.OpenAssignment(ctx, task.ID, uuid.New())
	require.Error(t, err)
	groups := NewGroupRepository(db)
	require.ErrorIs(t, assignments.DeleteAssignment(ctx, group, task.ID, student), ErrGroupForbidden)
	require.ErrorIs(t, groups.DeleteGroup(ctx, group, student), ErrGroupForbidden)
	opened, err := assignments.OpenAssignment(ctx, task.ID, student)
	require.NoError(t, err)
	require.Equal(t, "opened", opened.Status)
	require.ErrorIs(t, assignments.DeleteAssignment(ctx, group, task.ID, teacher), ErrAttemptsExist)
	require.ErrorIs(t, groups.DeleteGroup(ctx, group, teacher), ErrAttemptsExist)
	_, err = assignments.ReviewSubmission(ctx, task.ID, teacher, student)
	require.ErrorIs(t, err, ErrAssignmentNotFound)
	require.ErrorIs(t, assignments.SaveFeedback(ctx, task.ID, teacher, student, "early"), ErrAssignmentNotFound)
	firstResult, err := assignments.SubmitAssignment(ctx, task.ID, student, map[string]int{"0": 0}, map[string]string{"1": "wrong"})
	require.NoError(t, err)
	_, err = assignments.SubmitAssignment(ctx, task.ID, student, map[string]int{"0": 1}, nil)
	require.ErrorIs(t, err, ErrAlreadySubmitted)
	saved, err := assignments.OpenAssignment(ctx, task.ID, student)
	require.NoError(t, err)
	require.Equal(t, "completed", saved.Status)
	require.Equal(t, firstResult.Score, saved.Score)
	require.True(t, firstResult.CompletedAt.Equal(*saved.CompletedAt))
	require.Equal(t, map[string]int{"0": 0}, saved.Answers.Comprehension)
	require.Equal(t, "wrong", saved.Answers.Grammar["1"])
	require.Equal(t, task.LessonID, saved.LessonID)
	require.Equal(t, "Class", saved.GroupName)
	other := uuid.New()
	_, err = db.Exec(ctx, "INSERT INTO group_members(group_id,user_id,role) VALUES($1,$2,'student')", group, other)
	require.NoError(t, err)
	for _, outsider := range []uuid.UUID{student, other, uuid.New()} {
		_, err = assignments.ReviewSubmission(ctx, task.ID, outsider, student)
		require.ErrorIs(t, err, ErrAssignmentNotFound)
		require.ErrorIs(t, assignments.SaveFeedback(ctx, task.ID, outsider, student, "bad"), ErrAssignmentNotFound)
	}
	for _, msg := range []string{"Try again", "Повтори время", "", "Good work"} {
		require.NoError(t, assignments.SaveFeedback(ctx, task.ID, teacher, student, msg))
		review, err := assignments.ReviewSubmission(ctx, task.ID, teacher, student)
		require.NoError(t, err)
		saved.Feedback = msg
		require.Equal(t, saved, review)
		personal, err := assignments.OpenAssignment(ctx, task.ID, student)
		require.NoError(t, err)
		require.Equal(t, saved, personal)
	}
	require.ErrorIs(t, assignments.DeleteAssignment(ctx, group, task.ID, teacher), ErrAttemptsExist)
	require.ErrorIs(t, groups.DeleteGroup(ctx, group, teacher), ErrAttemptsExist)
	after, err := assignments.ReviewSubmission(ctx, task.ID, teacher, student)
	require.NoError(t, err)
	require.Equal(t, saved, after)
	results := make(chan error, 2)
	for i := 0; i < 2; i++ {
		go func(choice int) {
			_, err := assignments.SubmitAssignment(ctx, task.ID, other, map[string]int{"0": choice}, nil)
			results <- err
		}(i + 1)
	}
	e1, e2 := <-results, <-results
	if e1 == nil {
		e1, e2 = e2, e1
	}
	require.ErrorIs(t, e1, ErrAlreadySubmitted)
	require.NoError(t, e2)
	second, err := assignments.OpenAssignment(ctx, task.ID, other)
	require.NoError(t, err)
	require.NotEqual(t, saved.Answers.Comprehension, second.Answers.Comprehension)
	req.Content.ComprehensionQuestions[0].CorrectIndex = 1
	next, err := lessons.UpdateLesson(ctx, first.ID, owner, req)
	require.NoError(t, err)
	require.NotEqual(t, first.ID, next.ID)
	require.NotEqual(t, first.ShareToken, next.ShareToken)
	require.Error(t, lessons.DeleteByID(ctx, first.ID, owner))
	old, err := lessons.GetByShareToken(ctx, first.ShareToken)
	require.NoError(t, err)
	require.Equal(t, 0, old.Content.ComprehensionQuestions[0].CorrectIndex)
	list, err := lessons.GetByUserID(ctx, owner)
	require.NoError(t, err)
	require.Len(t, list, 2)
	require.True(t, list[1].Assigned)
	teacherView, err := assignments.ListGroupAssignments(ctx, group, teacher)
	require.NoError(t, err)
	require.Len(t, teacherView[0].Attempts, 2)
	for _, a := range teacherView[0].Attempts {
		if a.UserID == student {
			require.Equal(t, 1, *a.Score)
		}
	}
	require.Equal(t, 1, teacherView[0].QuestionResults[0].Correct)
	studentView, err := assignments.ListGroupAssignments(ctx, group, student)
	require.NoError(t, err)
	require.Empty(t, studentView[0].QuestionResults)
	require.Empty(t, second.Feedback)
	_, err = db.Exec(ctx, "DELETE FROM group_members WHERE group_id=$1 AND user_id=$2", group, student)
	require.NoError(t, err)
	_, err = assignments.ReviewSubmission(ctx, task.ID, teacher, student)
	require.ErrorIs(t, err, ErrAssignmentNotFound)
	require.ErrorIs(t, assignments.SaveFeedback(ctx, task.ID, teacher, student, "late"), ErrAssignmentNotFound)
}

// Either deletion wins before the first submission, or the submitted work survives.
func TestAttemptDeleteRace(t *testing.T) {
	dsn := os.Getenv("TEACHER_TEST_DATABASE")
	if dsn == "" {
		t.Skip("disposable database required")
	}
	ctx := context.Background()
	db, err := pgxpool.New(ctx, dsn)
	require.NoError(t, err)
	defer db.Close()
	assignments, groups := NewAssignmentRepository(db), NewGroupRepository(db)
	for _, wholeGroup := range []bool{false, true} {
		teacher, student, group, lesson := uuid.New(), uuid.New(), uuid.New(), uuid.New()
		_, err = db.Exec(ctx, "INSERT INTO learning_groups(id,owner_id,name,invite_code) VALUES($1,$2,'Class',$3)", group, teacher, group.String()[:8])
		require.NoError(t, err)
		_, err = db.Exec(ctx, "INSERT INTO group_members(group_id,user_id,role) VALUES($1,$2,'student')", group, student)
		require.NoError(t, err)
		_, err = db.Exec(ctx, "INSERT INTO lessons(id,user_id,title,share_token,content) VALUES($1,$2,'Test',$3,$4)", lesson, teacher, lesson.String()[:16], worksheet)
		require.NoError(t, err)
		task, err := assignments.CreateAssignment(ctx, group, teacher, lesson, "", "", nil)
		require.NoError(t, err)
		remove := func() error {
			if wholeGroup {
				return groups.DeleteGroup(ctx, group, teacher)
			}
			return assignments.DeleteAssignment(ctx, group, task.ID, teacher)
		}
		require.NoError(t, remove())
		if wholeGroup {
			_, err = db.Exec(ctx, "INSERT INTO learning_groups(id,owner_id,name,invite_code) VALUES($1,$2,'Class',$3)", group, teacher, group.String()[:8])
			require.NoError(t, err)
			_, err = db.Exec(ctx, "INSERT INTO group_members(group_id,user_id,role) VALUES($1,$2,'student')", group, student)
			require.NoError(t, err)
		}
		task, err = assignments.CreateAssignment(ctx, group, teacher, lesson, "", "", nil)
		require.NoError(t, err)
		deleted := make(chan error, 1)
		go func() { deleted <- remove() }()
		_, submitted := assignments.SubmitAssignment(ctx, task.ID, student, map[string]int{"0": 0}, nil)
		deleteErr := <-deleted
		if submitted == nil {
			require.ErrorIs(t, deleteErr, ErrAttemptsExist)
			work, err := assignments.ReviewSubmission(ctx, task.ID, teacher, student)
			require.NoError(t, err)
			require.Equal(t, map[string]int{"0": 0}, work.Answers.Comprehension)
		} else {
			require.NoError(t, deleteErr)
			require.ErrorIs(t, submitted, ErrAssignmentNotFound)
		}
	}
}
