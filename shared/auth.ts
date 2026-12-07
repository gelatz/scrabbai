export interface LoginRequest {
  username: string;
  password: string;
  rememberMe: boolean;
}

export interface AuthUser {
  uid: number;
  firstName: string;
  middleName: string;
  lastName: string;
  username: string;
  role: string;
}

export interface AuthResponse {
  code?: 'INVALID_INPUT' | 'INVALID_CREDENTIALS' | 'UNAUTHORIZED' | 'USERNAME_TAKEN' | 'RATE_LIMITED' | 'SERVER_ERROR' | 'FORBIDDEN';
  message: string;
  user?: AuthUser;
}
