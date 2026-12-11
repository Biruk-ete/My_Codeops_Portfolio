import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { jest } from '@jest/globals';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  const createContext = (roles?: string[]) =>
    ({
      getType: jest.fn().mockReturnValue('http'),
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({
          user: roles ? { roles } : undefined,
        }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    reflector = {
      getAllAndOverride: jest.fn(),
    } as unknown as Reflector;

    guard = new RolesGuard(reflector);
  });

  it('should allow a user with the required role', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['staff']);

    expect(guard.canActivate(createContext(['staff']))).toBe(true);
  });

  it('should throw ForbiddenException for a user without the required role', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['staff']);

    expect(() => guard.canActivate(createContext(['customer']))).toThrow(
      ForbiddenException,
    );
  });

  it('should allow a user with any one of the required roles', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue(['courier', 'staff']);

    expect(guard.canActivate(createContext(['courier']))).toBe(true);
  });

  it('should allow access when no roles are required', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);

    expect(guard.canActivate(createContext())).toBe(true);
  });
});
