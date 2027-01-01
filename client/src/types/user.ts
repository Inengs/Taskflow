export interface CurrentUser {
  id: number;
  username: string;
  email: string;
  verified: boolean;
  avatar_url: string;
  created_at: string;
  preferences: {
    week_start: "monday" | "sunday";
  };
}

export interface UserResponse {
  message: string;
  user: CurrentUser;
}

export interface UpdateProfileInput {
  username?: string;
  avatar_url?: string;
}

export interface ChangePasswordInput {
  current_password: string;
  new_password: string;
}

export interface UpdatePreferencesInput {
  week_start: "monday" | "sunday";
}
