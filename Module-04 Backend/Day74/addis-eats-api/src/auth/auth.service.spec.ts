import { jest } from '@jest/globals';
import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import type { UserRepository } from '../users/user.repository';
import type { User } from '../users/user.types';

import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let userRepository: jest.Mocked<UserRepository>;

  const user: User = {
    id: 'user-123',
    email: 'customer@example.com',
    passwordHash: 'hashed-password',
    roles: ['customer'],
    refreshTokenHash: 'hashed-refresh-token',
  };

  beforeEach(() => {
    userRepository = {
      findById: jest.fn<UserRepository['findById']>(),
      findByEmail: jest.fn<UserRepository['findByEmail']>(),
      create: jest.fn<UserRepository['create']>(),
      update: jest.fn<UserRepository['update']>(),
    };

    const jwtService = {} as JwtService;
    const configService = {} as ConfigService;

    service = new AuthService(jwtService, configService, userRepository);
  });

  describe('logout', () => {
    it('should clear the stored refresh token hash', () => {
      userRepository.findById.mockReturnValue(user);

      const result = service.logout('user-123');

      expect(user.refreshTokenHash).toBeNull();
      expect(userRepository.update).toHaveBeenCalledWith(user);
      expect(result).toEqual({
        message: 'Logged out successfully',
      });
    });

    it('should reject logout when the user does not exist', () => {
      userRepository.findById.mockReturnValue(undefined);

      expect(() => service.logout('unknown-user')).toThrow(
        UnauthorizedException,
      );

      expect(userRepository.update).not.toHaveBeenCalled();
    });
  });
});
