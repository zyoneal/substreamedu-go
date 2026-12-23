package service

import (
	"archive/zip"
	"bytes"
	"context"
	"io"
	"testing"

	"github.com/substreamedu/substreamedu-dictionary-service/internal/model"
)

func TestReviewedDictionaryItemAndAnkiNote(t *testing.T) {
	svc := &VocabularyService{}
	word := model.Dictionary{Word: "test phrase", Translation: "meaning", Note: "QA <example>", Status: "learning", TotalReviews: 1}
	if svc.mapModelToDto(&word).TotalReviews != 1 {
		t.Fatal("review count lost")
	}
	data, err := svc.generateAnkiPackage(context.Background(), []model.Dictionary{word}, "QA")
	if err != nil {
		t.Fatal(err)
	}
	archive, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		t.Fatal(err)
	}
	file, err := archive.Open("collection.anki2")
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	db, err := io.ReadAll(file)
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Count(db, []byte("QA &lt;example&gt;")) != 2 {
		t.Fatal("expected escaped notes in both directions")
	}
}

func TestSubtitleSurfaceFormPrompt(t *testing.T) {
	for _, word := range []string{"loved", "dragon’s"} {
		_, prompt := (&AIService{}).createTranslationPromptWithOptions(word, "English", "Ukrainian", "sample context", "", false, true)
		for _, rule := range []string{"EXACT FORM REQUIREMENT", "gender", "possessives", "sample context"} {
			if !bytes.Contains([]byte(prompt), []byte(rule)) {
				t.Errorf("%s missing %s", word, rule)
			}
		}
	}
}
