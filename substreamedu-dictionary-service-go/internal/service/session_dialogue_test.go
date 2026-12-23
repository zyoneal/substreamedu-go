package service

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/require"
	"github.com/substreamedu/substreamedu-dictionary-service/internal/dto"
	"go.uber.org/zap"
)

func TestSessionDialogue(t *testing.T) {
	var req dto.EvaluateSentenceRequest
	require.NoError(t, json.Unmarshal([]byte(`{"words":[{"word":"give up","context":"We had tried everything."}],"sentence":"We didn't give up.","learningLanguage":"en","fluentLanguage":"uk","practiceStep":"dialogue","partnerLine":"What happened next?"}`), &req))
	prompts := make(chan string, 3)
	reply := make(chan string, 3)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var data dto.DeepSeekRequest
		if json.NewDecoder(r.Body).Decode(&data) != nil || len(data.Messages) != 2 {
			w.WriteHeader(400)
			return
		}
		prompts <- data.Messages[1].Content
		json.NewEncoder(w).Encode(dto.DeepSeekResponse{Choices: []dto.DeepSeekChoice{{Message: dto.DeepSeekMessage{Content: <-reply}}}})
	}))
	defer server.Close()
	svc := NewAIService("test-key", "", "", nil, zap.NewNop())
	svc.deepseekURL = server.URL
	reply <- `{"status":"natural","is_correct":true,"word_checks":[{"word":"give up","used":true,"accurate":true}],"feedback":"Влучно.","partner_reply":"How did you keep going?"}`
	result, err := svc.EvaluateSentence(context.Background(), req)
	require.NoError(t, err)
	raw, _ := json.Marshal(result)
	require.Contains(t, string(raw), "How did you keep going?")
	prompt := <-prompts
	for _, text := range []string{"What happened next?", "We had tried everything.", "partner_reply", "Ukrainian"} {
		require.Contains(t, prompt, text)
	}
	for _, incomplete := range []string{
		`{"status":"natural","is_correct":true,"feedback":"OK","word_checks":[{"word":"give up","used":true,"accurate":true}]}`,
		`{"status":"natural","is_correct":true,"feedback":"OK","partner_reply":"Great!"}`,
		`{"status":"natural","is_correct":true,"feedback":"OK","partner_reply":"Great!","word_checks":[{"word":"give up"}]}`,
		`{"status":"natural","is_correct":true,"feedback":"OK","partner_reply":"Great!","word_checks":[{"word":"other","used":true,"accurate":true}]}`,
	} {
		reply <- incomplete
		_, err = svc.EvaluateSentence(context.Background(), req)
		require.Error(t, err, incomplete)
		<-prompts
	}
	require.NoError(t, json.Unmarshal([]byte(`{"practiceStep":"independent","partnerLine":""}`), &req))
	reply <- `{"status":"minor_issues","is_correct":false,"word_checks":[{"word":"give up","used":true,"accurate":true}],"feedback":"Перевірте час.","improved_version":"We never gave up."}`
	result, err = svc.EvaluateSentence(context.Background(), req)
	require.NoError(t, err)
	require.False(t, result.IsCorrect)
	require.NotContains(t, <-prompts, "partner_reply")
	_, err = NewAIService("", "", "", nil, zap.NewNop()).EvaluateSentence(context.Background(), req)
	require.Error(t, err)
}
