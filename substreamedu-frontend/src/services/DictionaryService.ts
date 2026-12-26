import { baseURL, urls } from "../constants/urls";
import { axiosService } from './AxiosService';

export interface PracticeExercise {
  id: string;
  type: 'gap_fill' | 'paraphrase';
  target_word: string;
  prompt: string;
  sentence_before?: string;
  sentence_after?: string;
  hint?: string;
  options?: string[];
  accepted_answers: string[];
  explanation?: string;
}

export interface EvaluateSentenceTargetWord {
  word: string;
  meaning?: string;
  context?: string;
}

export interface EvaluateSentenceWordCheck {
  word: string;
  used: boolean;
  accurate: boolean;
  note?: string;
}

export interface EvaluateSentenceResult {
  partner_reply?: string;
  is_correct: boolean;
  status: 'native' | 'natural' | 'minor_issues' | 'incorrect';
  feedback: string;
  improved_version?: string;
  missing_words?: string[];
  word_checks?: EvaluateSentenceWordCheck[];
}

export interface VoiceEvaluateResult extends EvaluateSentenceResult {
  transcript: string;
}

export type SRSItemKind = 'all' | 'words' | 'phrases';

export interface SRSSessionFilters {
  resource?: string;
  category?: string;
  kind?: SRSItemKind;
}

export interface AnalyzeGrammarRequest {
  sentence: string;
  extendedContext?: string;
  ruleHint?: string;
  learningLanguage?: string;
  fluentLanguage?: string;
}

export interface AnalyzeGrammarResponse {
  ruleName: string;
  structureTag: string;
  cefrLevel: string;
  formula: string;
  explanation: string;
  nativeExplanation?: string;
  highlightedSegment: string;
  exercise: PracticeExercise;
}

/** A saved word or phrase and its meaning. */
export interface RecallPhrase { readonly word: string; readonly answer: string }

export interface Encounter {
  source: string;
  createdAt: string;
  translation: string;
  context: string;
}

const DictionaryService = {
  async fetchEncounters(term: string): Promise<Encounter[]> {
    const response = await axiosService.get<Encounter[]>(`${baseURL}${urls.dictionaryResources}/items/encounters`, {
      params: { term },
    });
    return response.data;
  },


  async fetchDictionaryResources(): Promise<any[]> {
    const response = await axiosService.get(`${baseURL}${urls.dictionaryResources}`);
    return Array.isArray(response.data) ? response.data : [];
  },

  async fetchDictionaryCategories(): Promise<{ categoryName: string; numberOfWords: number }[]> {
    const response = await axiosService.get(`${baseURL}${urls.dictionaryCategories}`);
    return Array.isArray(response.data) ? response.data : [];
  },

  async fetchDictionaryItemsByCategory(
    category: string,
    cursor: number = 0,
    limit: number = 50
  ): Promise<{ items: any[]; hasMore: boolean }> {
    const params = new URLSearchParams();
    if (cursor > 0) params.append('cursor', cursor.toString());
    if (limit !== 50) params.append('limit', limit.toString());

    const url = `${baseURL}${urls.dictionaryCategories}/${encodeURIComponent(category)}/items${params.toString() ? '?' + params.toString() : ''}`;
    const response = await axiosService.get(url);
    const rawItems = response.data?.items || response.data?.data?.items || [];
    const items = (Array.isArray(rawItems) ? rawItems : []).map((item: any) => ({
      ...item,
      highlightedText: item.highlightedText || item.word || 'Untitled Word',
      translatedText: item.translatedText || item.translation || null,
      resourceName: item.resourceName || item.source || 'vault',
    }));
    return {
      items,
      hasMore: response.data?.hasMore || response.data?.data?.hasMore || false,
    };
  },

  async categorizeUserVocabulary(limit: number = 100): Promise<{
    processed: number;
    remaining: number;
    total: number;
    categorized: number;
    isComplete: boolean;
  }> {
    const response = await axiosService.post(`${baseURL}${urls.categorizeDictionary}`, { limit });
    return response.data;
  },

  async fetchDictionaryItemsByResourceName(name: string): Promise<any[]> {
    try {
      const response = await axiosService.get(`${baseURL}${urls.dictionaryResources}/${encodeURIComponent(name)}/items`);
      
      if (response.data && Array.isArray(response.data.items)) {
        return response.data.items;
      }
      return Array.isArray(response.data) ? response.data : [];
    } catch (error) {
      console.error("Error fetching dictionary items by resource name:", error);
      return [];
    }
  },

    async fetchDictionaryItemsPaginated(
    name: string,
    cursor: number = 0,
    limit: number = 50
  ): Promise<{ items: any[]; nextCursor: number | null; hasMore: boolean; totalCount: number }> {
    try {
      const params = new URLSearchParams();
      if (cursor > 0) params.append('cursor', cursor.toString());
      if (limit !== 50) params.append('limit', limit.toString());

      const url = `${baseURL}${urls.dictionaryResources}/${encodeURIComponent(name)}/items${params.toString() ? '?' + params.toString() : ''}`;
      const response = await axiosService.get(url);
      return {
        items: response.data?.items || [],
        nextCursor: response.data?.nextCursor || null,
        hasMore: response.data?.hasMore || false,
        totalCount: response.data?.totalCount || 0,
      };
    } catch (error) {
      console.error("Error fetching paginated dictionary items:", error);
      throw new Error("Failed to load dictionary items.");
    }
  },

  async fetchDictionaryItemsByUser(): Promise<any[]> {
    try {
      let allItems: any[] = [];
      let cursor = 0;
      let hasMore = true;

      while (hasMore) {
        const response = await axiosService.get(`${baseURL}${urls.dictionaryResources}/items?limit=10000${cursor ? `&cursor=${cursor}` : ''}`);
        const data = response.data;
        
        if (data && data.items) {
          allItems = allItems.concat(data.items);
          hasMore = data.hasMore;
          cursor = data.nextCursor;
        } else if (Array.isArray(data)) {
          allItems = allItems.concat(data);
          hasMore = false;
        } else {
          hasMore = false;
        }
      }

      return Array.isArray(allItems) ? allItems : [];
    } catch (error) {
      console.error("Error fetching dictionary items by user:", error);
      return [];
    }
  },

    async fetchDictionaryItemsLight(): Promise<{
      id: number; highlightedText: string; translatedText: string; definition: string;
      cardType?: number; status?: string; repetitionLevel?: number;
    }[]> {
    try {
      let allItems: any[] = [];
      let cursor = 0;
      let hasMore = true;

      while (hasMore) {
        const response = await axiosService.get(`${baseURL}${urls.dictionaryResources}/items/light?limit=10000${cursor ? `&cursor=${cursor}` : ''}`);
        const data = response.data;
        
        if (data && data.items) {
          allItems = allItems.concat(data.items);
          hasMore = data.hasMore;
          cursor = data.nextCursor;
        } else if (Array.isArray(data)) {
          allItems = allItems.concat(data);
          hasMore = false;
        } else {
          hasMore = false;
        }
      }

      return allItems;
    } catch (error) {
      console.error("Error fetching lightweight dictionary items:", error);
      throw new Error("Failed to load dictionary items.");
    }
  },

  async deleteDictionaryResource(groupName: string) {
    await axiosService.delete(`${baseURL}${urls.dictionaryResources}/${encodeURIComponent(groupName)}`);
  },

  async deleteDictionaryItem(resourceName: string, itemId: number) {
    await axiosService.delete(`${baseURL}${urls.dictionary}/resources/${encodeURIComponent(resourceName)}/items/${itemId}`);
  },

  async updateDictionaryItem(
    itemId: number,
    payload: { translatedText?: string; definition?: string; context?: string; note?: string }
  ): Promise<any> {
    const response = await axiosService.patch(`${baseURL}${urls.dictionary}/items/${itemId}`, payload);
    return response.data;
  },

  async importDictionaryWords(
    resourceName: string,
    items: Array<{ word: string; translation?: string; definition?: string; context?: string; note?: string }>
  ): Promise<{ importedCount: number; skippedCount: number }> {
    const response = await axiosService.post(`${baseURL}${urls.dictionary}/import`, {
      resourceName,
      items,
    });
    const payload = response.data?.data ?? response.data;
    return {
      importedCount: payload?.importedCount ?? 0,
      skippedCount: payload?.skippedCount ?? 0,
    };
  },

  async exportDictionaryByResourceAsAnki(resourceName: string): Promise<Blob> {
    try {
      const response = await axiosService.get(
        `${baseURL}${urls.dictionaryResources}/${encodeURIComponent(resourceName)}/export/anki`,
        {
          responseType: "blob",
          timeout: 120000,
        }
      );
      if (response && response.data) {
        return response.data;
      } else {
        throw new Error("Failed to fetch the Anki file. Response is empty.");
      }
    } catch (error) {
      throw new Error(`Failed to export dictionary as Anki: ${error}`);
    }
  },

  async exportDictionaryByResourceAsCSV(resourceName: string): Promise<Blob> {
    try {
      const response = await axiosService.get(
        `${baseURL}${urls.dictionaryResources}/${encodeURIComponent(resourceName)}/export/csv`,
        {
          responseType: "blob",
        }
      );
      if (response && response.data) {
        return response.data;
      } else {
        throw new Error("Failed to fetch the CSV file. Response is empty.");
      }
    } catch (error) {
      throw new Error(`Failed to export dictionary as CSV: ${error}`);
    }
  },

  async exportAllDictionaryAsAnki(): Promise<Blob> {
    try {
      const response = await axiosService.get(
        `${baseURL}${urls.dictionary}/export/anki`,
        {
          responseType: "blob",
          timeout: 120000,
        }
      );
      if (response && response.data) {
        return response.data;
      } else {
        throw new Error("Failed to fetch the Anki file. Response is empty.");
      }
    } catch (error) {
      throw new Error(`Failed to export dictionary as Anki: ${error}`);
    }
  },

  async exportAllDictionaryAsCSV(): Promise<Blob> {
    try {
      const response = await axiosService.get(
        `${baseURL}${urls.dictionary}/export/csv`,
        {
          responseType: "blob",
        }
      );
      if (response && response.data) {
        return response.data;
      } else {
        throw new Error("Failed to fetch the CSV file. Response is empty.");
      }
    } catch (error) {
      throw new Error(`Failed to export dictionary as CSV: ${error}`);
    }
  },

  async fetchSRSToday(filters?: SRSSessionFilters): Promise<{ cards: any[]; totalDictionarySize: number }> {
    try {
      const params: Record<string, string> = {};
      if (filters?.resource && filters.resource.trim()) {
        params.resource = filters.resource.trim();
      }
      if (filters?.category && filters.category.trim()) {
        params.category = filters.category.trim();
      }
      if (filters?.kind && filters.kind !== 'all') {
        params.kind = filters.kind;
      }
      const hasParams = Object.keys(params).length > 0;
      const response = hasParams
        ? await axiosService.get(`/api/dictionary/srs/today`, { params })
        : await axiosService.get(`/api/dictionary/srs/today`);
      return response.data;
    } catch (error) {
      console.error("Error fetching review words:", error);
      throw new Error("Failed to load review words");
    }
  },

  async reviewCard(id: number, grade: 'hard' | 'normal' | 'easy', reviewDuration?: number): Promise<any> {
    try {
      const response = await axiosService.post(`/api/dictionary/item/${id}/review`, {
        grade,
        reviewDuration
      });
      return response.data;
    } catch (error) {
      console.error("Error reviewing card:", error);
      throw new Error("Failed to review card");
    }
  },

  async reviewCard2Button(
    id: number, rating: 'forgot' | 'remember', responseTimeMs: number,
    operation: { reviewId: string; expectedReviews: number }
  ): Promise<{ repeatInSession: boolean }> {
    const { data } = await axiosService.post(`/api/dictionary/item/${id}/review-sync`, {
      ...operation, rating, responseTimeMs
    }, { timeout: 10000 });
    if (data?.reviewId !== operation.reviewId || data.totalReviews !== operation.expectedReviews + 1 ||
        typeof data.repeatInSession !== 'boolean') {
      throw new Error('Unconfirmed review');
    }
    return { repeatInSession: data.repeatInSession };
  },

  async fetchReviewRepeat(id: number, reviewId: string, expectedReviews: number) {
    const { status, data } = await axiosService.get(`/api/dictionary/item/${id}/review-sync/${reviewId}`, { timeout: 10000 });
    if (status === 204) return null;
    if (data?.id !== id || data.totalReviews !== expectedReviews + 1) throw new Error('Invalid repeat');
    return data;
  },

  async refreshSRSSession(): Promise<void> {
    try {
      await axiosService.post(`/api/dictionary/srs/today/refresh`, {}, {
        headers: { 'Content-Type': 'application/json' }
      });
    } catch (error) {
      console.error("Error refreshing SRS session:", error);
      throw new Error("Failed to refresh study session");
    }
  },

  async generateCohesiveText(items: { word: string; meaning: string; context?: string }[], language: string, mixedMode?: boolean, baseText?: string): Promise<string> {
    try {
      const response = await axiosService.post(`/api/dictionary/generate-cohesive`, {
        items,
        language,
        mixedMode,
        baseText
      });
      return response.data;
    } catch (error) {
      console.error("Error generating cohesive text:", error);
      throw new Error("Failed to generate cohesive text");
    }
  },

  async generateQuestions(items: { word: string; meaning: string; context?: string }[], language: string): Promise<string> {
    try {
      const response = await axiosService.post(`/api/dictionary/generate-questions`, {
        items,
        language
      });
      return response.data;
    } catch (error) {
      console.error("Error generating questions:", error);
      throw new Error("Failed to generate questions");
    }
  },

  async generateSessionSummary(items: { word: string; meaning: string; context?: string }[], learningLanguage: string, fluentLanguage: string): Promise<{
    originalStory: string;
    fluentStory: string;
    questions: string[];
  }> {
    try {
      const response = await axiosService.post(`/api/dictionary/session-summary`, {
        items,
        learningLanguage,
        fluentLanguage
      }, {
        timeout: 90000
      });
      return response.data?.data || response.data;
    } catch (error) {
      console.error("Error generating session summary:", error);
      throw new Error("Failed to generate session summary");
    }
  },

  async generatePracticeExercises(
    items: { word: string; meaning: string; context?: string }[],
    learningLanguage: string,
    fluentLanguage: string,
    exerciseTypes?: string[]
  ): Promise<{ exercises: PracticeExercise[] }> {
    try {
      const response = await axiosService.post(`/api/dictionary/practice/generate-exercises`, {
        items,
        learningLanguage,
        fluentLanguage,
        exerciseTypes
      }, {
        timeout: 20000
      });
      return response.data?.data || response.data || { exercises: [] };
    } catch (error) {
      console.error("Error generating practice exercises:", error);
      throw new Error("Failed to generate practice exercises");
    }
  },

  async evaluateSentence(
    word: string,
    meaning: string,
    sentence: string,
    learningLanguage: string,
    fluentLanguage?: string
  ): Promise<EvaluateSentenceResult> {
    try {
      const response = await axiosService.post(`/api/dictionary/practice/evaluate-sentence`, {
        word,
        meaning,
        sentence,
        learningLanguage,
        fluentLanguage
      }, {
        timeout: 20000
      });
      return response.data?.data || response.data;
    } catch (error) {
      console.error("Error evaluating sentence:", error);
      throw new Error("Failed to evaluate sentence");
    }
  },

  async evaluateSentencePair(
    words: EvaluateSentenceTargetWord[],
    sentence: string,
    learningLanguage: string,
    fluentLanguage?: string,
    exercise?: { practiceStep: 'dialogue'; partnerLine: string } | { practiceStep: 'independent' }
  ): Promise<EvaluateSentenceResult> {
    try {
      const response = await axiosService.post(`/api/dictionary/practice/evaluate-sentence`, {
        words,
        sentence,
        learningLanguage,
        fluentLanguage,
        ...exercise
      }, {
        timeout: 20000
      });
      return response.data?.data || response.data;
    } catch (error) {
      console.error("Error evaluating sentence pair:", error);
      throw new Error("Failed to evaluate sentence");
    }
  },

  async evaluateVoiceSentence(
    audio: Blob,
    words: EvaluateSentenceTargetWord[],
    learningLanguage: string,
    fluentLanguage?: string
  ): Promise<VoiceEvaluateResult> {
    try {
      const formData = new FormData();
      const ext = audio.type.includes('ogg') ? 'ogg' : audio.type.includes('mp4') ? 'm4a' : 'webm';
      formData.append('audio', audio, `voice-recall.${ext}`);
      formData.append('words', JSON.stringify(words));
      formData.append('learningLanguage', learningLanguage || 'en');
      if (fluentLanguage) {
        formData.append('fluentLanguage', fluentLanguage);
      }

      const response = await axiosService.post(`/api/dictionary/practice/voice-evaluate`, formData, {
        timeout: 20000,
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return response.data?.data || response.data;
    } catch (error) {
      console.error("Error evaluating voice sentence:", error);
      const { response, code } = error as { response?: { status: number; data?: { message?: string } }; code?: string };
      const status = response?.status;
      const detail = response?.data?.message;
      if (status === 504 && (detail === 'Voice transcription timed out.' || detail === 'Voice evaluation timed out.')) {
        throw new Error(detail);
      }
      const reasons: Record<number, string> = {
        400: 'Could not read the audio or detect speech. Record a clear sentence and try again.',
        401: 'Sign in again to use Voice Recall.',
        403: 'Voice Recall is unavailable for this account. Check your usage limit.',
        413: 'Recording is too long or too large. Try a shorter sentence.',
        429: 'Too many requests. Wait a moment and try again.',
        500: 'Sentence evaluation failed. Try again later.',
        502: 'Speech transcription failed. Try recording again.',
        503: 'Speech recognition is unavailable. Contact the administrator.',
        504: 'Voice processing timed out. Try a shorter recording.',
      };
      throw new Error(status ? reasons[status] || `Voice request failed (HTTP ${status}).`
        : code === 'ECONNABORTED' ? 'Voice request timed out.' : 'Could not reach Voice Recall. Check your connection.');
    }
  },

  /** Load one warm-up page at a time, including when filtering leaves it empty. */
  async fetchRecallPhrases(cursor = 0): Promise<{ phrases: RecallPhrase[]; nextCursor: number | null }> {
    const url = `${baseURL}${urls.dictionaryResources}/items/light?limit=24`;
    const { data } = await axiosService.get(cursor ? `${url}&cursor=${cursor}` : url);
    const items = data?.items;
    if (items !== null && !Array.isArray(items)) throw new Error('Invalid recall sample');
    const nextCursor = data.hasMore ? data.nextCursor : null;
    if (data.hasMore && (!Number.isSafeInteger(nextCursor) || nextCursor <= cursor)) {
      throw new Error('Invalid recall cursor');
    }
    const phrases = (items ?? []).flatMap((item: { highlightedText?: string; translatedText?: string; definition?: string }) => {
      const word = item?.highlightedText?.trim();
      const answer = item?.translatedText?.trim() || item?.definition?.trim();
      return word && answer && word !== answer ? [{ word, answer }] : [];
    });
    return { phrases, nextCursor };
  },

  async fetchDashboardStats(): Promise<{
    totalWords: number;
    newWords: number;
    learningWords: number;
    dueToday: number;
    sessionCards?: number;
    sessionDueCards?: number;
    sessionNewCards?: number;
    sessionNewWords?: number;
    streakDays: number;
    reviewedToday?: boolean;
    weekDays?: boolean[];
    upcomingDue?: number[];
  }> {
    const response = await axiosService.get(`${baseURL}api/dictionary/srs/stats`);
    const raw = response.data?.data || response.data || {};
    if (!Number.isFinite(raw.totalWords) || raw.totalWords < 0) throw new Error('Invalid dashboard stats');
    const dueToday = raw.dueToday ?? 0;
    const sessionDueCards = raw.sessionDueCards ?? Math.min(dueToday, 50);
    const sessionNewCards = raw.sessionNewCards ?? Math.max(0, 50 - sessionDueCards);
    const sessionCards = raw.sessionCards ?? (sessionDueCards + sessionNewCards);
    const sessionNewWords = raw.sessionNewWords ?? Math.ceil(sessionNewCards / 2);

    return {
      totalWords: raw.totalWords ?? 0,
      newWords: raw.newWords ?? 0,
      learningWords: raw.learningWords ?? 0,
      dueToday: dueToday,
      sessionCards: sessionCards,
      sessionDueCards: sessionDueCards,
      sessionNewCards: sessionNewCards,
      sessionNewWords: sessionNewWords,
      streakDays: raw.streakDays ?? 0,
      reviewedToday: raw.reviewedToday ?? false,
      upcomingDue: Array.isArray(raw.upcomingDue) ? raw.upcomingDue : undefined,
      weekDays: Array.isArray(raw.weekDays) ? raw.weekDays : undefined,
    };
  },

  async analyzeGrammar(req: AnalyzeGrammarRequest): Promise<AnalyzeGrammarResponse | null> {
    try {
      const response = await axiosService.post(`${baseURL}api/dictionary/grammar/analyze`, req);
      return response.data?.data || response.data || null;
    } catch (error) {
      console.error("Error analyzing grammar:", error);
      return null;
    }
  }

};

export { DictionaryService };