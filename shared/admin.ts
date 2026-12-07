export function isAdminRole(role: string): boolean {
  return ['admin', 'administrator'].includes(role.trim().toLowerCase());
}

export interface AdminUser {
  uid: number;
  firstName: string;
  middleName: string;
  lastName: string;
  username: string;
  role: 'admin' | 'player';
  status: 'active' | 'suspended';
  registeredAt: string | null;
}

export interface UsersResponse {
  users: AdminUser[];
  totalUsers: number;
  filteredUsers: number;
  page: number;
  pageSize: number;
}

export type EditUserRequest = Pick<AdminUser, 'firstName' | 'middleName' | 'lastName' | 'username' | 'role' | 'status'>;
