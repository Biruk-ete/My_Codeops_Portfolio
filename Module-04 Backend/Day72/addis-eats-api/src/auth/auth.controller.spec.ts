import { Test, TestingModule } from '@nestjs/testing';
import { jest } from '@jest/globals';

import type { AuthenticatedUser } from './auth.types';
import type { AuthController as AuthControllerType } from './auth.controller';
import { AuthService } from './auth.service';

jest.unstable_mockModule('@nestjs/throttler', () => ({
  Throttle: () => () => undefined,
}));

let AuthControllerClass: typeof AuthControllerType;
let controller: AuthControllerType;

const mockAuthService = {
  register: jest.fn(),
  login: jest.fn(),
  refresh: jest.fn(),
  logout: jest.fn(),
};

describe('AuthController', () => {
  let module: TestingModule;

  beforeAll(async () => {
    const controllerModule = await import('./auth.controller.js');
    AuthControllerClass = controllerModule.AuthController;
  });

  beforeEach(async () => {
    jest.clearAllMocks();

    module = await Test.createTestingModule({
      controllers: [AuthControllerClass],
      providers: [
        {
          provide: AuthService,
          useValue: mockAuthService,
        },
      ],
    }).compile();

    controller = module.get(AuthControllerClass);
  });

  afterEach(async () => {
    await module?.close();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('logout', () => {
    it('should pass the authenticated user ID to the auth service', () => {
      const user: AuthenticatedUser = {
        id: 'customer-user-1',
        email: 'customer@example.com',
        roles: ['customer'],
      };

      const response = {
        message: 'Logged out successfully',
      };

      mockAuthService.logout.mockReturnValue(response);

      const result = controller.logout({ user } as never);

      expect(mockAuthService.logout).toHaveBeenCalledWith(user.id);
      expect(result).toEqual(response);
    });
  });
});
