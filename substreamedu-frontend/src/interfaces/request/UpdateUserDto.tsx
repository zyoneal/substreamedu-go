export interface UpdateUserDto {
	email: string;
	firstName: string;
	lastName: string;
}

export interface UpdateProfileDto {
	displayName?: string;
	avatarUrl?: string;
}