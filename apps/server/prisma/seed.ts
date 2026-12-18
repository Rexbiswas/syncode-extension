import 'dotenv/config';
import argon2 from 'argon2';
import { PrismaClient, RoomRole, RoomVisibility } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run development seed script in production.');
  }

  const devPasswordHash = await argon2.hash('DevOnlyPass!2026', {
    type: argon2.argon2id,
  });

  const alice = await prisma.user.upsert({
    where: { username: 'alice_dev' },
    update: {},
    create: {
      username: 'alice_dev',
      email: 'alice.dev@example.local',
      displayName: 'Alice (Dev Seed)',
      passwordHash: devPasswordHash,
    },
  });

  const bob = await prisma.user.upsert({
    where: { username: 'bob_dev' },
    update: {},
    create: {
      username: 'bob_dev',
      email: 'bob.dev@example.local',
      displayName: 'Bob (Dev Seed)',
      passwordHash: devPasswordHash,
    },
  });

  const room = await prisma.room.upsert({
    where: { roomCode: 'SYNC-DEV1-SEED' },
    update: {},
    create: {
      roomCode: 'SYNC-DEV1-SEED',
      name: 'Syncode Dev Seed Room',
      description: 'Local development seed room for testing.',
      visibility: RoomVisibility.INVITE_ONLY,
      ownerId: alice.id,
      memberships: {
        create: [
          { userId: alice.id, role: RoomRole.OWNER },
          { userId: bob.id, role: RoomRole.EDITOR },
        ],
      },
    },
  });

  console.log(`Seeded dev users (${alice.username}, ${bob.username}) and room ${room.roomCode}.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
