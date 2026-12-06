import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { AuthenticatedUser } from '../../auth/auth.types';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { UserRole } from '../../users/user.types';

interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

interface AuthenticatedSocket {
  data: {
    user?: AuthenticatedUser;
  };
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles?.length) {
      return true;
    }

    let user: AuthenticatedUser | undefined;

    if (context.getType() === 'ws') {
      const client = context.switchToWs().getClient<AuthenticatedSocket>();
      user = client.data?.user;
    } else {
      const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
      user = request.user;
    }

    const hasRequiredRole = requiredRoles.some((role) =>
      user?.roles.includes(role),
    );

    if (!hasRequiredRole) {
      throw new ForbiddenException('Insufficient role');
    }

    return true;
  }
}
  