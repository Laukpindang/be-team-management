import { PrismaService } from '@/prisma/prisma.service';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

@Injectable()
export class MembersService {
  constructor(private readonly prisma: PrismaService) {}

  async addMember(teamId: string, email: string) {
    const normalizedEmail = email.trim().toLowerCase();

    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      select: { id: true },
    });
    if (!team) {
      throw new NotFoundException(`Tim dengan id ${teamId} tidak ditemukan`);
    }

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, name: true, email: true },
    });
    if (!user) {
      throw new NotFoundException(
        `User dengan email ${normalizedEmail} tidak ditemukan`,
      );
    }

    const existingMember = await this.prisma.teamMember.findUnique({
      where: {
        userId_teamId: {
          userId: user.id,
          teamId,
        },
      },
      select: { id: true },
    });
    if (existingMember) {
      throw new ConflictException('User sudah menjadi anggota di tim ini.');
    }

    return this.prisma.teamMember.create({
      data: {
        teamId,
        userId: user.id,
        role: 'MEMBER',
      },
      select: {
        id: true,
        role: true,
        createdAt: true,
        user: {
          select: { id: true, name: true, email: true },
        },
      },
    });
  }

  findAll(teamId: string) {
    return this.prisma.teamMember.findMany({
      where: { teamId },
      select: {
        id: true,
        role: true,
        createdAt: true,
        user: {
          select: { email: true, name: true, id: true },
        },
      },
    });
  }

  findOne(id: string) {
    return this.prisma.teamMember.findUnique({ where: { id } });
  }

  async remove(id: string) {
    await this.prisma.teamMember.delete({ where: { id } });
  }
}
