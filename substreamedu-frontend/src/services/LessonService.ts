import { baseURL, urls } from "../constants/urls";
import { axiosService } from "./AxiosService";

export type LessonSourceType = "transcript_quote" | "teaching_example";

export interface LessonCueRef {
  cue_index: number;
  start_sec: number;
  end_sec: number;
  quote: string;
}

export interface LessonDraftStatus {
  is_partial: boolean;
  incomplete_sections?: string[];
  suggested_action?: string;
  grounded_quote_count: number;
  dropped_unverified?: number;
  provider_used?: string;
}

export interface LessonVocabularyItem {
  word: string;
  definition: string;
  context: string;
  timestamp_sec: number;
  cefr: string;
  source_type?: LessonSourceType;
  cue_ref?: LessonCueRef;
}

export interface LessonQuestion {
  question: string;
  type: "multiple-choice" | "true-false";
  options: string[];
  correct_index: number;
  explanation: string;
  source_type?: LessonSourceType;
  cue_ref?: LessonCueRef;
}

export interface LessonGrammarPoint {
  pattern: string;
  rule: string;
  example_from_video: string;
  exercise_gap_fill: string;
  exercise_answer: string;
  source_type?: LessonSourceType;
  cue_ref?: LessonCueRef;
}

export interface LessonPlan {
  title: string;
  level: string;
  estimated_time_min: number;
  summary: string;
  vocabulary: LessonVocabularyItem[];
  comprehension_questions: LessonQuestion[];
  grammar_focus: LessonGrammarPoint[];
  speaking_prompts: string[];
  homework_idea: string;
  draft_status?: LessonDraftStatus;
}

export interface GenerateLessonRequest {
  title: string;
  language: string;
  target_level: string;
  media_source?: string;
  youtube_id?: string;
  subtitles?: Array<{ start: number; end: number; text: string }>;
  transcript?: string;
  custom_focus?: string;
}

export interface SaveLessonRequest {
  review_source?: GenerateLessonRequest["subtitles"];
  title: string;
  target_level: string;
  media_source: string;
  youtube_id: string;
  content: LessonPlan;
}

export interface LessonResponse {
  assigned?: boolean;
  id: string;
  user_id?: string;
  share_token: string;
  title: string;
  target_level: string;
  media_source: string;
  youtube_id: string;
  content: LessonPlan;
  created_at: string;
  updated_at: string;
}

const FILE_EXT_REGEX = /\.(srt|vtt|mp4|mkv|avi|mov|wmv|flv|webm|sub|ass)$/i;
const RELEASE_TAG_REGEX = /\b(1080p|720p|2160p|480p|4k|bluray|brrip|webrip|web-dl|hdrip|dvdrip|x264|x265|h264|h265|hevc|aac|ac3|dts|proper|repack|yify|yts|rarbg)\b.*$/i;

export function sanitizeLessonTitle(rawTitle?: string | null): string {
  const trimmed = (rawTitle || "").trim();
  if (!trimmed) {
    return "Video English Lesson";
  }
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("blob:") ||
    lower.startsWith("http://") ||
    lower.startsWith("https://") ||
    lower.startsWith("data:")
  ) {
    return "Video English Lesson";
  }
  const cleaned = trimmed
    .replace(FILE_EXT_REGEX, "")
    .replace(/[._-]+/g, " ")
    .replace(RELEASE_TAG_REGEX, "")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned.length >= 2 ? cleaned : "Video English Lesson";
}

export function sampleSubtitlesForLesson(
  subtitles: Array<{ start: number; end: number; text: string }> | undefined | null,
  maxCues: number = 100
): Array<{ start: number; end: number; text: string }> {
  if (!Array.isArray(subtitles) || subtitles.length === 0 || maxCues <= 0) {
    return [];
  }
  const substantive = subtitles.filter(
    (c) => typeof c.text === "string" && c.text.trim().length >= 10
  );
  const pool = substantive.length > 0 ? substantive : subtitles;
  if (pool.length <= maxCues) {
    return pool;
  }
  const sampled: Array<{ start: number; end: number; text: string }> = [];
  const step = (pool.length - 1) / (maxCues - 1);
  let lastIdx = -1;
  for (let i = 0; i < maxCues; i++) {
    const idx = Math.min(pool.length - 1, Math.round(i * step));
    if (idx !== lastIdx) {
      sampled.push(pool[idx]);
      lastIdx = idx;
    }
  }
  return sampled;
}

export interface QuestionTask extends Pick<LessonQuestion, "question" | "options" | "correct_index"> {
  action: "review" | "replace";
  subtitles: NonNullable<GenerateLessonRequest["subtitles"]>;
  level: string;
  focus?: string;
  exclude?: string[];
}

export interface QuestionResult {
  status: "verified" | "mismatch" | "ambiguous" | "unsupported";
  evidence?: LessonCueRef;
  replacement?: LessonQuestion;
}

export const LessonService = {
  async questionTask(task: QuestionTask): Promise<QuestionResult> {
    const { data } = await axiosService.post(`${baseURL}${urls.dictionary}/lessons/questions`, task);
    const result = data?.data ?? data;
    if (!["verified", "mismatch", "ambiguous", "unsupported"].includes(result?.status)) {
      throw new Error("Invalid question result");
    }
    return result;
  },

  async generateLesson(req: GenerateLessonRequest, signal?: AbortSignal): Promise<LessonPlan> {
    const response = await axiosService.post(
      `${baseURL}${urls.dictionary}/lessons/generate`,
      req, { signal }
    );
    const result = response.data?.data || response.data;
    if (result && (result.title || result.vocabulary || result.summary)) {
      return result;
    }
    throw new Error(response.data?.message || "Failed to generate lesson plan");
  },

  async saveLesson(req: SaveLessonRequest): Promise<LessonResponse> {
    const response = await axiosService.post(
      `${baseURL}${urls.dictionary}/lessons`,
      req
    );
    const result = response.data?.data || response.data;
    if (result && result.share_token) {
      return result;
    }
    throw new Error(response.data?.message || "Failed to save lesson");
  },

  async getSharedLesson(shareToken: string): Promise<LessonResponse> {
    const response = await axiosService.get(
      `${baseURL}${urls.dictionary}/lessons/share/${encodeURIComponent(shareToken)}`
    );
    const result = response.data?.data || response.data;
    if (result && (result.content || result.title)) {
      return result;
    }
    throw new Error(response.data?.message || "Failed to retrieve shared lesson");
  },

  async getMyLessons(): Promise<LessonResponse[]> {
    const response = await axiosService.get(`${baseURL}${urls.dictionary}/lessons/my`);
    const lessons = response.data?.data ?? response.data;
    return Array.isArray(lessons) ? lessons : [];
  },

  async deleteLesson(id: string): Promise<void> {
    const response = await axiosService.delete(
      `${baseURL}${urls.dictionary}/lessons/${encodeURIComponent(id)}`
    );
    if (response.data && response.data.status === "error") {
      throw new Error(response.data.message || "Failed to delete lesson");
    }
  },

  async updateLesson(id: string, req: SaveLessonRequest): Promise<LessonResponse> {
    const response = await axiosService.patch(
      `${baseURL}${urls.dictionary}/lessons/${encodeURIComponent(id)}`,
      req
    );
    const result = response.data?.data || response.data;
    if (result && result.id) {
      return result;
    }
    throw new Error(response.data?.message || "Failed to update lesson");
  },
};
