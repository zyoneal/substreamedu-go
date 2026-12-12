export interface UserDto {
  id: string;
  email: string;
  telegramToken: string;
  isPremium?: boolean;
  translationCount?: number;
  savedWordsCount?: number;
}