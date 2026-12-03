export const USER_ROLES = [
  'customer',
  'courier',
  'restaurant',
  'staff',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export interface User {
  readonly id: string;
  email: string;
  passwordHash: string;
  roles: UserRole[];
  refreshTokenHash: string | null;
  restaurantId?: number;
}
