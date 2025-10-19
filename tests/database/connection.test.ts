import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { DatabaseService, User, IUser } from '../../src/database';
import DatabaseConnection from '../../src/database/connection';

describe('Database Connection', () => {
  let mongoServer: MongoMemoryServer;
  let connection: DatabaseConnection;
  let databaseService: DatabaseService;

  beforeAll(async () => {
    // Start in-memory MongoDB server
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();

    // Set environment variable for test
    process.env.MONGODB_URI = mongoUri;

    connection = DatabaseConnection.getInstance();
    databaseService = DatabaseService.getInstance();
  });

  afterAll(async () => {
    // Cleanup
    if (databaseService.isConnected()) {
      await databaseService.disconnect();
    }
    await mongoServer.stop();
  });

  beforeEach(async () => {
    // Connect before each test
    await connection.connect();
  });

  afterEach(async () => {
    // Disconnect after each test
    await connection.disconnect();
  });

  describe('DatabaseConnection', () => {
    test('should connect to MongoDB successfully', async () => {
      expect(connection.getConnectionStatus()).toBe(true);
    });

    test('should disconnect from MongoDB successfully', async () => {
      await connection.disconnect();
      expect(connection.getConnectionStatus()).toBe(false);
    });

    test('should handle health check correctly', async () => {
      const isHealthy = await connection.healthCheck();
      expect(isHealthy).toBe(true);
    });

    test('should return false for health check when disconnected', async () => {
      await connection.disconnect();
      const isHealthy = await connection.healthCheck();
      expect(isHealthy).toBe(false);
    });

    test('should handle multiple connection attempts gracefully', async () => {
      // Try to connect when already connected
      await connection.connect();
      expect(connection.getConnectionStatus()).toBe(true);
    });

    test('should handle connection errors gracefully', async () => {
      // Disconnect and try to connect with invalid URI
      await connection.disconnect();
      const originalUri = process.env.MONGODB_URI;
      process.env.MONGODB_URI = 'mongodb://invalid:27017/test';

      try {
        await connection.connect();
        // Should not reach here
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeDefined();
      } finally {
        process.env.MONGODB_URI = originalUri;
      }
    });
  });

  describe('DatabaseService', () => {
    beforeEach(async () => {
      await databaseService.connect();
      // Clear all collections before each test
      await User.deleteMany({});
    });

    afterEach(async () => {
      // Clear all collections after each test (only if connected)
      if (databaseService.isConnected()) {
        await User.deleteMany({});
      }
      await databaseService.disconnect();
    });

    test('should connect and disconnect properly', async () => {
      expect(databaseService.isConnected()).toBe(true);

      await databaseService.disconnect();
      expect(databaseService.isConnected()).toBe(false);
    });

    test('should perform health check correctly', async () => {
      const isHealthy = await databaseService.healthCheck();
      expect(isHealthy).toBe(true);
    });

    test('should provide access to User model', () => {
      expect(databaseService.User).toBeDefined();
      expect(databaseService.User.modelName).toBe('User');
    });

    test('should handle database operations correctly', async () => {
      const deviceId = 'test-device-123';

      // Create user
      const user = await databaseService.createOrUpdateUser(deviceId);
      expect(user).toBeDefined();
      expect(user.deviceId).toBe(deviceId);
      expect(user.points).toBe(0);
      expect(user.dailyStreak).toBe(0);
      expect(user.adsRemoved).toBe(false);

      // Get user by device ID
      const foundUser = await databaseService.getUserByDeviceId(deviceId);
      expect(foundUser).toBeDefined();
      expect(foundUser!.deviceId).toBe(deviceId);

      // Add points
      const updatedUser = await databaseService.addUserPoints(deviceId, 100);
      expect(updatedUser.points).toBe(100);

      // Complete daily challenge
      const streakUser = await databaseService.completeDailyChallenge(deviceId);
      expect(streakUser.dailyStreak).toBe(1);
      expect(streakUser.lastDailyCompleted).toBeDefined();

      // Toggle ads
      const adsUser = await databaseService.toggleAdsRemoval(deviceId);
      expect(adsUser.adsRemoved).toBe(true);
    });

    test('should handle database statistics correctly', async () => {
      // Create some test users
      await databaseService.createOrUpdateUser('device1');
      await databaseService.createOrUpdateUser('device2');
      await databaseService.createOrUpdateUser('device3');

      // Add points to users
      await databaseService.addUserPoints('device1', 100);
      await databaseService.addUserPoints('device2', 200);
      await databaseService.addUserPoints('device3', 300);

      // Get stats
      const stats = await databaseService.getDatabaseStats();
      expect(stats.totalUsers).toBe(3);
      expect(stats.totalPoints).toBe(600);
      expect(stats.averageStreak).toBe(0);
      expect(stats.usersWithAdsRemoved).toBe(0);
    });

    test('should get leaderboard correctly', async () => {
      // Create users with different point values
      await databaseService.addUserPoints('leader1', 100);
      await databaseService.addUserPoints('leader2', 300);
      await databaseService.addUserPoints('leader3', 200);

      const leaderboard = await databaseService.getLeaderboard(3);
      expect(leaderboard).toHaveLength(3);
      expect(leaderboard[0]?.points).toBe(300);
      expect(leaderboard[1]?.points).toBe(200);
      expect(leaderboard[2]?.points).toBe(100);
    });

    test('should handle errors gracefully', async () => {
      // Try to get non-existent user
      const nonExistentUser = await databaseService.getUserByDeviceId('non-existent');
      expect(nonExistentUser).toBeNull();

      // Try to add negative points (should throw error)
      await expect(
        databaseService.addUserPoints('test-device', -10)
      ).rejects.toThrow();
    });
  });
});