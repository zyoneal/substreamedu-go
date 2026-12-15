export interface UserDto {
  id: string;
  email: string;
  displayName?: string;
  avatarUrl?: string;
  telegramToken: string;
  isPremium?: boolean;
  translationCount?: number;
  savedWordsCount?: number;
}