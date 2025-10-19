import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { User, IUser } from '../../src/database';

describe('User Model', () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    // Clear all users before each test
    await User.deleteMany({});
  });

  describe('User Creation', () => {
    test('should create a user with default values', async () => {
      const userData = {
        deviceId: 'test-device-123'
      };

      const user = new User(userData);
      const savedUser = await user.save();

      expect(savedUser.deviceId).toBe('test-device-123');
      expect(savedUser.points).toBe(0);
      expect(savedUser.dailyStreak).toBe(0);
      expect(savedUser.lastDailyCompleted).toBeNull();
      expect(savedUser.adsRemoved).toBe(false);
      expect(savedUser.createdAt).toBeDefined();
      expect(savedUser.updatedAt).toBeDefined();
    });

    test('should create a user with custom values', async () => {
      const userData = {
        deviceId: 'test-device-456',
        points: 100,
        dailyStreak: 5,
        lastDailyCompleted: new Date(),
        adsRemoved: true
      };

      const user = new User(userData);
      const savedUser = await user.save();

      expect(savedUser.deviceId).toBe('test-device-456');
      expect(savedUser.points).toBe(100);
      expect(savedUser.dailyStreak).toBe(5);
      expect(savedUser.lastDailyCompleted).toBeDefined();
      expect(savedUser.adsRemoved).toBe(true);
    });

    test('should enforce unique deviceId constraint', async () => {
      const userData = {
        deviceId: 'unique-device-123'
      };

      const user1 = new User(userData);
      await user1.save();

      const user2 = new User(userData);
      await expect(user2.save()).rejects.toThrow(/duplicate key/);
    });

    test('should trim deviceId before saving', async () => {
      const userData = {
        deviceId: '  test-device-with-spaces  '
      };

      const user = new User(userData);
      const savedUser = await user.save();

      expect(savedUser.deviceId).toBe('test-device-with-spaces');
    });

    test('should validate required fields', async () => {
      const user = new User({});
      await expect(user.save()).rejects.toThrow(/Device ID is required/);
    });

    test('should validate deviceId length', async () => {
      // Test empty deviceId (should trigger required validator)
      const user1 = new User({ deviceId: '' });
      await expect(user1.save()).rejects.toThrow(/Device ID is required/);

      // Test too long deviceId
      const longDeviceId = 'a'.repeat(256);
      const user2 = new User({ deviceId: longDeviceId });
      await expect(user2.save()).rejects.toThrow(/Device ID cannot exceed 255 characters/);
    });

    test('should validate points constraints', async () => {
      // Test negative points
      const user1 = new User({ deviceId: 'test-1', points: -10 });
      await expect(user1.save()).rejects.toThrow(/Points cannot be negative/);

      // Test non-integer points
      const user2 = new User({ deviceId: 'test-2', points: 10.5 });
      await expect(user2.save()).rejects.toThrow(/Points must be an integer/);
    });

    test('should validate dailyStreak constraints', async () => {
      // Test negative daily streak
      const user1 = new User({ deviceId: 'test-1', dailyStreak: -5 });
      await expect(user1.save()).rejects.toThrow(/Daily streak cannot be negative/);

      // Test non-integer daily streak
      const user2 = new User({ deviceId: 'test-2', dailyStreak: 2.5 });
      await expect(user2.save()).rejects.toThrow(/Daily streak must be an integer/);
    });
  });

  describe('User Methods', () => {
    let user: IUser;

    beforeEach(async () => {
      user = new User({ deviceId: 'test-user-methods' });
      await user.save();
    });

    test('incrementPoints should add points correctly', async () => {
      const initialPoints = user.points;
      const pointsToAdd = 50;

      await user.incrementPoints(pointsToAdd);
      expect(user.points).toBe(initialPoints + pointsToAdd);
    });

    test('incrementPoints should reject negative amounts', async () => {
      await expect(user.incrementPoints(-10)).rejects.toThrow(/Points to increment must be positive/);
      await expect(user.incrementPoints(0)).rejects.toThrow(/Points to increment must be positive/);
    });

    test('resetDailyStreak should reset streak and lastDailyCompleted', async () => {
      // Set some initial values
      user.dailyStreak = 5;
      user.lastDailyCompleted = new Date();
      await user.save();

      await user.resetDailyStreak();
      expect(user.dailyStreak).toBe(0);
      expect(user.lastDailyCompleted).toBeNull();
    });

    test('updateDailyStreak should work for first completion', async () => {
      await user.updateDailyStreak();
      expect(user.dailyStreak).toBe(1);
      expect(user.lastDailyCompleted).toBeDefined();
    });

    test('updateDailyStreak should work for consecutive days', async () => {
      // Complete yesterday
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      user.lastDailyCompleted = yesterday;
      user.dailyStreak = 3;
      await user.save();

      await user.updateDailyStreak();
      expect(user.dailyStreak).toBe(4);
      expect(user.lastDailyCompleted).toBeDefined();
    });

    test('updateDailyStreak should reset streak for missed days', async () => {
      // Complete 2 days ago
      const twoDaysAgo = new Date();
      twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
      user.lastDailyCompleted = twoDaysAgo;
      user.dailyStreak = 5;
      await user.save();

      await user.updateDailyStreak();
      expect(user.dailyStreak).toBe(1); // Should reset to 1
    });

    test('updateDailyStreak should not update on same day', async () => {
      const today = new Date();
      user.lastDailyCompleted = today;
      user.dailyStreak = 2;
      await user.save();

      await user.updateDailyStreak();
      expect(user.dailyStreak).toBe(2); // Should remain unchanged
    });

    test('toggleAds should toggle adsRemoved status', async () => {
      expect(user.adsRemoved).toBe(false);

      await user.toggleAds();
      expect(user.adsRemoved).toBe(true);

      await user.toggleAds();
      expect(user.adsRemoved).toBe(false);
    });
  });

  describe('User Static Methods', () => {
    beforeEach(async () => {
      // Create test users
      await User.create([
        { deviceId: 'user1', points: 100 },
        { deviceId: 'user2', points: 300 },
        { deviceId: 'user3', points: 200 }
      ]);
    });

    test('findByDeviceId should find user by deviceId', async () => {
      const user = await (User as any).findByDeviceId('user1');
      expect(user).toBeDefined();
      expect(user!.deviceId).toBe('user1');
    });

    test('findByDeviceId should return null for non-existent user', async () => {
      const user = await (User as any).findByDeviceId('non-existent');
      expect(user).toBeNull();
    });

    test('getTopUsers should return users sorted by points', async () => {
      const topUsers = await (User as any).getTopUsers(2);
      expect(topUsers).toHaveLength(2);
      expect(topUsers[0].points).toBe(300);
      expect(topUsers[1].points).toBe(200);
    });

    test('getUsersByStreak should return users with minimum streak', async () => {
      // Create users with streaks
      await User.create([
        { deviceId: 'streak1', dailyStreak: 3 },
        { deviceId: 'streak2', dailyStreak: 1 },
        { deviceId: 'streak3', dailyStreak: 5 }
      ]);

      const streakUsers = await (User as any).getUsersByStreak(2);
      expect(streakUsers.length).toBe(2);
      expect(streakUsers[0].dailyStreak).toBe(5);
      expect(streakUsers[1].dailyStreak).toBe(3);
    });
  });

  describe('Virtual Fields', () => {
    let user: IUser;

    beforeEach(async () => {
      user = new User({ deviceId: 'test-virtuals' });
      await user.save();
    });

    test('streakStatus should return "none" for new user', async () => {
      expect(user.streakStatus).toBe('none');
    });

    test('streakStatus should return "completed" for today', async () => {
      user.lastDailyCompleted = new Date();
      await user.save();

      expect(user.streakStatus).toBe('completed');
    });

    test('streakStatus should return "available" for yesterday', async () => {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      user.lastDailyCompleted = yesterday;
      await user.save();

      expect(user.streakStatus).toBe('available');
    });

    test('streakStatus should return "expired" for older dates', async () => {
      const twoDaysAgo = new Date();
      twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
      user.lastDailyCompleted = twoDaysAgo;
      await user.save();

      expect(user.streakStatus).toBe('expired');
    });
  });

  describe('Queries and Indexes', () => {
    beforeEach(async () => {
      // Create users with various properties for testing queries
      await User.create([
        { deviceId: 'indexed1', points: 500, dailyStreak: 10 },
        { deviceId: 'indexed2', points: 300, dailyStreak: 5 },
        { deviceId: 'indexed3', points: 700, dailyStreak: 15 }
      ]);
    });

    test('should efficiently query by deviceId', async () => {
      const start = Date.now();
      const user = await User.findOne({ deviceId: 'indexed1' });
      const duration = Date.now() - start;

      expect(user).toBeDefined();
      expect(user!.deviceId).toBe('indexed1');
      // Query should be fast (index working)
      expect(duration).toBeLessThan(100);
    });

    test('should efficiently sort by points', async () => {
      const start = Date.now();
      const users = await User.find({}).sort({ points: -1 }).limit(3);
      const duration = Date.now() - start;

      expect(users).toHaveLength(3);
      expect(users[0]?.points).toBe(700);
      expect(users[1]?.points).toBe(500);
      expect(users[2]?.points).toBe(300);
      // Query should be fast (index working)
      expect(duration).toBeLessThan(100);
    });
  });
});