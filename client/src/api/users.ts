import api from "../axios/api";
import type {
  ChangePasswordInput,
  UpdatePreferencesInput,
  UpdateProfileInput,
  UserResponse,
} from "../types/user";

export async function getMe(): Promise<UserResponse> {
  const { data } = await api.get<UserResponse>("/users/me");
  return data;
}

export async function updateProfile(input: UpdateProfileInput): Promise<UserResponse> {
  const { data } = await api.patch<UserResponse>("/users/me", input);
  return data;
}

export async function changePassword(input: ChangePasswordInput): Promise<{ message: string }> {
  const { data } = await api.patch<{ message: string }>("/users/me/password", input);
  return data;
}

export async function updatePreferences(input: UpdatePreferencesInput): Promise<UserResponse> {
  const { data } = await api.patch<UserResponse>("/users/me/preferences", input);
  return data;
}

export async function resendVerification(): Promise<{ message: string }> {
  const { data } = await api.post<{ message: string }>("/users/me/resend-verification");
  return data;
}
