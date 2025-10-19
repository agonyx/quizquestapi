import { Request, Response } from 'express';
import { User } from '../database/models/User';
import QuizSession from '../database/models/QuizSession';
import { QuizAPIResponse, QuizStatistics, CategoryStatistics } from '../types/quiz';

/**
 * Validate device ID format
 */
function isValidDeviceId(deviceId: string): boolean {
  return typeof deviceId === 'string' && deviceId.trim().length > 0 && deviceId.length <= 255;
}

/**
 * Extract device ID from request (middleware or headers)
 */
function extractDeviceId(req: Request): string | null {
  // First try to get from middleware
  if (req.user?.deviceId) {
    return req.user.deviceId;
  }

  // Fallback to manual extraction (for backward compatibility)
  const deviceId =
    req.headers['x-device-id'] as string ||
    req.headers['device-id'] as string ||
    req.query.deviceId as string ||
    req.body.deviceId ||
    null;

  return deviceId && isValidDeviceId(deviceId.trim()) ? deviceId.trim() : null;
}

export class UserController {
  /**
   * GET /api/user/profile
   * Get user profile by device ID
   */
  async getUserProfile(req: Request, res: Response): Promise<void> {
    try {
      // User should already be created by middleware, but let's handle edge cases
      let user;

      if (req.user?.id) {
        // User found by middleware
        user = await User.findById(req.user.id);
      } else {
        // Fallback: try to find by device ID
        const deviceId = extractDeviceId(req);
        if (!deviceId) {
          res.status(400).json({
            success: false,
            error: {
              code: 'DEVICE_ID_REQUIRED',
              message: 'Device ID is required. Provide it in x-device-id header, deviceId query parameter, or request body.'
            }
          } as QuizAPIResponse);
          return;
        }

        user = await User.findByDeviceId(deviceId);
        if (!user) {
          user = new User({ deviceId });
          await user.save();
        }
      }

      const userStats = await this.calculateUserStatistics(user._id.toString());

      res.status(200).json({
        success: true,
        data: {
          deviceId: user.deviceId,
          points: user.points,
          dailyStreak: user.dailyStreak,
          lastDailyCompleted: user.lastDailyCompleted,
          adsRemoved: user.adsRemoved,
          createdAt: user.createdAt,
          streakStatus: user.streakStatus,
          statistics: userStats
        }
      } as QuizAPIResponse);

    } catch (error) {
      console.error('Error in getUserProfile:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: error instanceof Error ? error.message : 'Internal server error'
        }
      } as QuizAPIResponse);
    }
  }

  /**
   * GET /api/user/stats
   * Get detailed user statistics
   */
  async getUserStatistics(req: Request, res: Response): Promise<void> {
    try {
      const deviceId = extractDeviceId(req);

      if (!deviceId) {
        res.status(400).json({
          success: false,
          error: {
            code: 'DEVICE_ID_REQUIRED',
            message: 'Device ID is required'
          }
        } as QuizAPIResponse);
        return;
      }

      const user = await User.findByDeviceId(deviceId);
      if (!user) {
        res.status(404).json({
          success: false,
          error: {
            code: 'USER_NOT_FOUND',
            message: 'User not found for the provided device ID'
          }
        } as QuizAPIResponse);
        return;
      }

      const statistics = await this.calculateUserStatistics(user._id.toString());

      res.status(200).json({
        success: true,
        data: statistics
      } as QuizAPIResponse);

    } catch (error) {
      console.error('Error in getUserStatistics:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: error instanceof Error ? error.message : 'Internal server error'
        }
      } as QuizAPIResponse);
    }
  }

  /**
   * POST /api/user/stats
   * Update user statistics after completing a quiz
   */
  async updateUserStatistics(req: Request, res: Response): Promise<void> {
    try {
      const deviceId = extractDeviceId(req);

      if (!deviceId) {
        res.status(400).json({
          success: false,
          error: {
            code: 'DEVICE_ID_REQUIRED',
            message: 'Device ID is required'
          }
        } as QuizAPIResponse);
        return;
      }

      const { sessionId, pointsEarned, isDailyChallenge } = req.body;

      // Validate required fields
      if (!sessionId) {
        res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Session ID is required'
          }
        } as QuizAPIResponse);
        return;
      }

      const user = await User.findByDeviceId(deviceId);
      if (!user) {
        res.status(404).json({
          success: false,
          error: {
            code: 'USER_NOT_FOUND',
            message: 'User not found for the provided device ID'
          }
        } as QuizAPIResponse);
        return;
      }

      // Verify the quiz session belongs to this user
      const quizSession = await QuizSession.findOne({
        _id: sessionId,
        userId: user._id.toString()
      });

      if (!quizSession) {
        res.status(404).json({
          success: false,
          error: {
            code: 'SESSION_NOT_FOUND',
            message: 'Quiz session not found or does not belong to this user'
          }
        } as QuizAPIResponse);
        return;
      }

      // Update user points
      if (pointsEarned && pointsEarned > 0) {
        await user.incrementPoints(pointsEarned);
      }

      // Update daily streak if this was a daily challenge
      if (isDailyChallenge && quizSession.status === 'completed') {
        await user.updateDailyStreak();
      }

      // Return updated user statistics
      const updatedStats = await this.calculateUserStatistics(user._id.toString());

      res.status(200).json({
        success: true,
        data: {
          points: user.points,
          dailyStreak: user.dailyStreak,
          lastDailyCompleted: user.lastDailyCompleted,
          streakStatus: user.streakStatus,
          statistics: updatedStats
        }
      } as QuizAPIResponse);

    } catch (error) {
      console.error('Error in updateUserStatistics:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: error instanceof Error ? error.message : 'Internal server error'
        }
      } as QuizAPIResponse);
    }
  }

  /**
   * Calculate comprehensive user statistics
   */
  private async calculateUserStatistics(userId: string): Promise<QuizStatistics> {
    try {
      const sessions = await QuizSession.find({ userId });

      const totalQuizzes = sessions.length;
      const completedQuizzes = sessions.filter(session => session.status === 'completed').length;
      const totalQuestions = sessions.reduce((sum, session) => sum + session.questions.length, 0);
      const totalCorrectAnswers = sessions.reduce((sum, session) =>
        sum + session.answers.filter(answer => answer.isCorrect).length, 0
      );

      // Calculate scores
      const scores = sessions
        .filter(session => session.status === 'completed')
        .map(session => (session.score / session.maxScore) * 100);

      const averageScore = scores.length > 0
        ? scores.reduce((sum, score) => sum + score, 0) / scores.length
        : 0;

      const bestScore = scores.length > 0 ? Math.max(...scores) : 0;

      // Calculate average time per question (in seconds)
      const totalTime = sessions.reduce((sum, session) =>
        sum + session.answers.reduce((sessionSum, answer) => sessionSum + (answer.timeTaken || 0), 0), 0
      );
      const averageTimePerQuestion = totalQuestions > 0 ? totalTime / totalQuestions : 0;

      // Find favorite category (most played)
      const categoryCounts: { [key: string]: number } = {};
      sessions.forEach(session => {
        if (session.category) {
          categoryCounts[session.category] = (categoryCounts[session.category] || 0) + 1;
        }
      });

      const favoriteCategoryName = Object.keys(categoryCounts).reduce((a, b) =>
        (categoryCounts[a] || 0) > (categoryCounts[b] || 0) ? a : b, ''
      );

      // For now, return a simple favorite category object
      // In a real implementation, you'd fetch this from the Category model
      const favoriteCategory = {
        id: 0,
        name: favoriteCategoryName || 'General',
        questionCount: 0,
        isActive: true
      };

      // Calculate improvement streak (consecutive improved scores)
      const completedSessions = sessions
        .filter(session => session.status === 'completed')
        .sort((a, b) => (a.completedAt?.getTime() || 0) - (b.completedAt?.getTime() || 0));

      let improvementStreak = 0;
      let lastScore = 0;

      for (const session of completedSessions) {
        const currentScore = (session.score / session.maxScore) * 100;
        if (currentScore > lastScore) {
          improvementStreak++;
        } else {
          break;
        }
        lastScore = currentScore;
      }

      return {
        totalQuizzes,
        completedQuizzes,
        averageScore: Math.round(averageScore * 100) / 100,
        bestScore: Math.round(bestScore * 100) / 100,
        totalQuestions,
        correctAnswers: totalCorrectAnswers,
        averageTimePerQuestion: Math.round(averageTimePerQuestion * 100) / 100,
        favoriteCategory,
        improvementStreak
      };

    } catch (error) {
      console.error('Error calculating user statistics:', error);
      // Return default statistics on error
      return {
        totalQuizzes: 0,
        completedQuizzes: 0,
        averageScore: 0,
        bestScore: 0,
        totalQuestions: 0,
        correctAnswers: 0,
        averageTimePerQuestion: 0,
        favoriteCategory: {
          id: 0,
          name: 'General',
          questionCount: 0,
          isActive: true
        },
        improvementStreak: 0
      };
    }
  }

  /**
   * GET /api/user/leaderboard
   * Get user's position on global leaderboards
   */
  async getUserLeaderboardPosition(req: Request, res: Response): Promise<void> {
    try {
      const deviceId = extractDeviceId(req);

      if (!deviceId) {
        res.status(400).json({
          success: false,
          error: {
            code: 'DEVICE_ID_REQUIRED',
            message: 'Device ID is required'
          }
        } as QuizAPIResponse);
        return;
      }

      const user = await User.findByDeviceId(deviceId);
      if (!user) {
        res.status(404).json({
          success: false,
          error: {
            code: 'USER_NOT_FOUND',
            message: 'User not found for the provided device ID'
          }
        } as QuizAPIResponse);
        return;
      }

      // Get top users to determine position
      const topUsers = await User.getTopUsers(100);
      const userPosition = topUsers.findIndex((u: any) => u._id.toString() === user._id.toString()) + 1;

      const topByStreak = await User.getUsersByStreak(1);
      const streakPosition = topByStreak.findIndex((u: any) => u._id.toString() === user._id.toString()) + 1;

      res.status(200).json({
        success: true,
        data: {
          points: user.points,
          dailyStreak: user.dailyStreak,
          leaderboards: {
            pointsRank: userPosition > 0 ? userPosition : null,
            streakRank: streakPosition > 0 ? streakPosition : null,
            totalUsers: await User.countDocuments()
          }
        }
      } as QuizAPIResponse);

    } catch (error) {
      console.error('Error in getUserLeaderboardPosition:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: error instanceof Error ? error.message : 'Internal server error'
        }
      } as QuizAPIResponse);
    }
  }
}