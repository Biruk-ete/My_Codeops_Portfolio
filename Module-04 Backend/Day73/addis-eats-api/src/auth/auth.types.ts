
import { UserRole } from '../users/user.types';

export interface JwtPayload {
  sub: string;
  email: string;
  roles: UserRole[];
  restaurantId?: number;
  type?: 'access' | 'refresh';
  jti?: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  roles: UserRole[];
  restaurantId?: number;
}
