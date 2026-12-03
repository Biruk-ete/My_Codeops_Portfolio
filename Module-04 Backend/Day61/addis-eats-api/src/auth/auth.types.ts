import { UserRole } from '../users/user.types';

export interface JwtPayload {
  sub: string;
  email: string;
  roles: UserRole[];
  type?: 'access' | 'refresh';
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  roles: UserRole[];
}
