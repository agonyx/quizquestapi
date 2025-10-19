import DatabaseConnection from './connection';
import User, { IUser } from './models/User';

export class DatabaseService {
  private static instance: DatabaseService;
  private connection: DatabaseConnection;

  private constructor() {
    this.connection = DatabaseConnection.getInstance();
  }

  public static getInstance(): DatabaseService {
    if (!DatabaseService.instance) {
      DatabaseService.instance = new DatabaseService();
    }
    return DatabaseService.instance;
  }

  public async connect(): Promise<void> {
    await this.connection.connect();
  }

  public async disconnect(): Promise<void> {
    await this.connection.disconnect();
  }

  public async healthCheck(): Promise<boolean> {
    return this.connection.healthCheck();
  }

  public isConnected(): boolean {
    return this.connection.getConnectionStatus();
  }

  // Model access
  public get User() {
    return User;
  }

  // Convenience methods for common operations
  public async createOrUpdateUser(deviceId: string): Promise<IUser> {
    try {
      let user = await (User as any).findByDeviceId(deviceId);

      if (!user) {
        user = new User({ deviceId });
        await user.save();
      }

      return user;
    } catch (error) {
      throw new Error(`Failed to create or update user: ${error}`);
    }
  }

  public async getUserByDeviceId(deviceId: string): Promise<IUser | null> {
    try {
      return await (User as any).findByDeviceId(deviceId);
    } catch (error) {
      throw new Error(`Failed to get user: ${error}`);
    }
  }

  public async getLeaderboard(limit: number = 10): Promise<IUser[]> {
    try {
      return await (User as any).getTopUsers(limit);
    } catch (error) {
      throw new Error(`Failed to get leaderboard: ${error}`);
    }
  }

  public async getStreakLeaders(minStreak: number = 1): Promise<IUser[]> {
    try {
      return await (User as any).getUsersByStreak(minStreak);
    } catch (error) {
      throw new Error(`Failed to get streak leaders: ${error}`);
    }
  }

  public async addUserPoints(deviceId: string, points: number): Promise<IUser> {
    try {
      const user = await this.createOrUpdateUser(deviceId);
      return await user.incrementPoints(points);
    } catch (error) {
      throw new Error(`Failed to add points: ${error}`);
    }
  }

  public async completeDailyChallenge(deviceId: string): Promise<IUser> {
    try {
      const user = await this.createOrUpdateUser(deviceId);
      return await user.updateDailyStreak();
    } catch (error) {
      throw new Error(`Failed to complete daily challenge: ${error}`);
    }
  }

  public async toggleAdsRemoval(deviceId: string): Promise<IUser> {
    try {
      const user = await this.createOrUpdateUser(deviceId);
      return await user.toggleAds();
    } catch (error) {
      throw new Error(`Failed to toggle ads removal: ${error}`);
    }
  }

  // Database statistics
  public async getDatabaseStats(): Promise<{
    totalUsers: number;
    totalPoints: number;
    averageStreak: number;
    usersWithAdsRemoved: number;
  }> {
    try {
      const stats = await User.aggregate([
        {
          $group: {
            _id: null,
            totalUsers: { $sum: 1 },
            totalPoints: { $sum: '$points' },
            averageStreak: { $avg: '$dailyStreak' },
            usersWithAdsRemoved: {
              $sum: { $cond: ['$adsRemoved', 1, 0] }
            }
          }
        }
      ]);

      return stats[0] || {
        totalUsers: 0,
        totalPoints: 0,
        averageStreak: 0,
        usersWithAdsRemoved: 0
      };
    } catch (error) {
      throw new Error(`Failed to get database stats: ${error}`);
    }
  }
}

// Export singleton instance
export const database = DatabaseService.getInstance();

// Export types
export { User };
export type { IUser } from './models/User';