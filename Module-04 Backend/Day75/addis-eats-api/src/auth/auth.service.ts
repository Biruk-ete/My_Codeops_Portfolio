import {
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { randomUUID } from 'node:crypto';

import { USER_REPOSITORY } from '../users/user.repository';
import type { UserRepository } from '../users/user.repository';
import { User } from '../users/user.types';

import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { JwtPayload } from './auth.types';

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @Inject(USER_REPOSITORY)
    private readonly userRepository: UserRepository,
  ) {}

  async register(dto: RegisterDto) {
    const existingUser = this.userRepository.findByEmail(
      dto.email.toLowerCase(),
    );

    if (existingUser) {
      throw new ConflictException('Email is already registered');
    }

    const user: User = {
      id: randomUUID(),
      email: dto.email.toLowerCase(),
      passwordHash: await argon2.hash(dto.password, {
        type: argon2.argon2id,
      }),
      roles: ['customer'],
      refreshTokenHash: null,
    };

    this.userRepository.create(user);

    return {
      id: user.id,
      email: user.email,
      roles: user.roles,
    };
  }

  async login(dto: LoginDto) {
    const user = this.userRepository.findByEmail(dto.email.toLowerCase());

    if (!user || !(await argon2.verify(user.passwordHash, dto.password))) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.issueTokens(user);
  }

  async refresh(refreshToken: string) {
    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(
        refreshToken,
        {
          secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
          algorithms: ['HS256'],
          issuer: 'addis-eats',
        },
      );

      if (payload.type !== 'refresh') {
        throw new UnauthorizedException('Invalid refresh token');
      }

      const user = this.userRepository.findById(payload.sub);

      if (
        !user?.refreshTokenHash ||
        !(await argon2.verify(user.refreshTokenHash, refreshToken))
      ) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      return this.issueTokens(user);
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  logout(userId: string) {
    const user = this.userRepository.findById(userId);

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    user.refreshTokenHash = null;
    this.userRepository.update(user);

    return { message: 'Logged out successfully' };
  }

  private async issueTokens(user: User) {
    const accessPayload: JwtPayload = {
      sub: user.id,
      email: user.email,
      roles: user.roles,
      restaurantId: user.restaurantId,
      type: 'access',
    };

    const refreshPayload: JwtPayload = {
      sub: user.id,
      email: user.email,
      roles: user.roles,
      restaurantId: user.restaurantId,
      type: 'refresh',
      jti: randomUUID(),
    };

    const accessToken = await this.jwtService.signAsync(accessPayload, {
      secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      expiresIn: '15m',
      algorithm: 'HS256',
      issuer: 'addis-eats',
    });

    const refreshToken = await this.jwtService.signAsync(refreshPayload, {
      secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      expiresIn: '7d',
      algorithm: 'HS256',
      issuer: 'addis-eats',
    });

    user.refreshTokenHash = await argon2.hash(refreshToken, {
      type: argon2.argon2id,
    });

    this.userRepository.update(user);

    return { accessToken, refreshToken };
  }
}
