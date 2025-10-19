import { Request, Response } from 'express';
import Question from '../database/models/Question';
import QuizSession from '../database/models/QuizSession';
import Category from '../database/models/Category';
import { triviaService } from '../services/TriviaService';
import {
  CreateQuizSessionRequest,
  SubmitAnswerRequest,
  QuizAPIResponse,
  QuestionsResponse,
  QuizSessionResponse,
  CategoriesResponse,
  LeaderboardResponse,
  DailyChallengeResponse,
  QuizErrorCodes,
  QuestionFilter,
  LeaderboardOptions,
} from '../types/quiz';

/**
 * Validate timezone string (basic validation)
 */
function isValidTimezone(timezone: string): boolean {
  try {
    // Try to create a Date with the timezone
    Intl.DateTimeFormat(undefined, { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export class QuizController {
  /**
   * GET /api/quiz/questions
   * Fetch trivia questions with optional filters
   */
  async getQuestions(req: Request, res: Response): Promise<void> {
    try {
      const filters: QuestionFilter = {};

      // Only include defined properties
      if (req.query.amount !== undefined) {
        filters.amount = parseInt(req.query.amount as string);

        // Validate amount if provided
        if (isNaN(filters.amount) || filters.amount < 1 || filters.amount > 50) {
          res.status(400).json({
            success: false,
            error: {
              code: QuizErrorCodes.INVALID_AMOUNT,
              message: 'Amount must be a positive integer between 1 and 50',
            },
          } as QuestionsResponse);
          return;
        }
      }
      if (req.query.category) {
        filters.category = parseInt(req.query.category as string);
      }
      if (req.query.difficulty) {
        filters.difficulty = req.query.difficulty as any;
      }
      if (req.query.type) {
        filters.type = req.query.type as any;
      }

      // Set default amount if not provided
      if (filters.amount === undefined) {
        filters.amount = 10;
      }

      // Validate difficulty
      if (filters.difficulty && !['easy', 'medium', 'hard'].includes(filters.difficulty)) {
        res.status(400).json({
          success: false,
          error: {
            code: QuizErrorCodes.INVALID_DIFFICULTY,
            message: 'Difficulty must be easy, medium, or hard',
          },
        } as QuestionsResponse);
        return;
      }

      // Validate type
      if (filters.type && !['multiple', 'boolean'].includes(filters.type)) {
        res.status(400).json({
          success: false,
          error: {
            code: QuizErrorCodes.INVALID_QUESTION_TYPE,
            message: 'Type must be multiple or boolean',
          },
        } as QuestionsResponse);
        return;
      }

      const questions = await triviaService.getQuestions(filters);

      res.json({
        success: true,
        data: questions,
      } as QuestionsResponse);

    } catch (error) {
      console.error('Error fetching questions:', error);

      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      const statusCode = errorMessage === QuizErrorCodes.OPENTDB_RATE_LIMIT ? 429 : 500;
      const errorCode = Object.values(QuizErrorCodes).includes(errorMessage as any)
        ? errorMessage
        : QuizErrorCodes.INTERNAL_ERROR;

      res.status(statusCode).json({
        success: false,
        error: {
          code: errorCode,
          message: errorMessage || 'Failed to fetch questions',
        },
      } as QuestionsResponse);
    }
  }

  /**
   * GET /api/quiz/categories
   * Get available trivia categories
   */
  async getCategories(req: Request, res: Response): Promise<void> {
    try {
      const categories = await triviaService.getCategories();

      res.json({
        success: true,
        data: categories,
      } as CategoriesResponse);

    } catch (error) {
      console.error('Error fetching categories:', error);

      res.status(500).json({
        success: false,
        error: {
          code: QuizErrorCodes.INTERNAL_ERROR,
          message: 'Failed to fetch categories',
        },
      } as CategoriesResponse);
    }
  }

  /**
   * GET /api/quiz/categories/:id/questions
   * Get questions for a specific category
   */
  async getCategoryQuestions(req: Request, res: Response): Promise<void> {
    try {
      const categoryId = parseInt(req.params.id as string);

      if (isNaN(categoryId)) {
        res.status(400).json({
          success: false,
          error: {
            code: QuizErrorCodes.VALIDATION_ERROR,
            message: 'Invalid category ID',
          },
        } as QuestionsResponse);
        return;
      }

      // Check if category exists
      const category = await Category.findOne({ id: categoryId, isActive: true });
      if (!category) {
        res.status(404).json({
          success: false,
          error: {
            code: QuizErrorCodes.CATEGORY_NOT_FOUND,
            message: 'Category not found',
          },
        } as QuestionsResponse);
        return;
      }

      const filters: QuestionFilter = {
        amount: parseInt(req.query.amount as string) || 10,
        category: categoryId,
        difficulty: req.query.difficulty as any,
        type: req.query.type as any,
      };

      const questions = await triviaService.getQuestions(filters);

      if (questions.length === 0) {
        res.status(404).json({
          success: false,
          error: {
            code: QuizErrorCodes.NO_QUESTIONS_IN_CATEGORY,
            message: 'No questions found in this category',
          },
        } as QuestionsResponse);
        return;
      }

      res.json({
        success: true,
        data: questions,
      } as QuestionsResponse);

    } catch (error) {
      console.error('Error fetching category questions:', error);

      res.status(500).json({
        success: false,
        error: {
          code: QuizErrorCodes.INTERNAL_ERROR,
          message: 'Failed to fetch category questions',
        },
      } as QuestionsResponse);
    }
  }

  /**
   * GET /api/quiz/daily-challenge
   * Get daily challenge questions with timezone support
   */
  async getDailyChallenge(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.id; // Assuming auth middleware adds user to request
      const timezone = req.query.timezone as string || 'UTC';
      const date = req.query.date ? new Date(req.query.date as string) : new Date();

      // Validate timezone (basic validation)
      if (!isValidTimezone(timezone)) {
        res.status(400).json({
          success: false,
          error: {
            code: QuizErrorCodes.VALIDATION_ERROR,
            message: 'Invalid timezone format',
          },
        } as DailyChallengeResponse);
        return;
      }

      // Get daily challenge with timezone support
      const dailyChallenge = await triviaService.getDailyChallenge(timezone, date);

      // Check if user already completed today's challenge for this timezone
      if (userId) {
        const todayKey = `${timezone}:${date.toISOString().split('T')[0]}`;
        const existingSession = await QuizSession.findOne({
          userId,
          isDailyChallenge: true,
          timezoneKey: todayKey
        }).populate('questions');

        if (existingSession) {
          res.json({
            success: true,
            data: {
              ...existingSession.toObject(),
              userId: existingSession.userId.toString(),
              questions: existingSession.questions.map((q: any) => q.toAPIResponse()),
              timezone,
              date: date.toISOString().split('T')[0],
            },
          } as unknown as QuizSessionResponse);
          return;
        }
      }

      // Create new daily challenge session
      const questions = await triviaService.validateAndStoreQuestions(
        dailyChallenge.questions?.map(({ id, allAnswers, ...rest }: any) => rest) || []
      );

      const sessionData = {
        userId,
        title: 'Daily Challenge',
        categoryId: dailyChallenge.categoryId,
        difficulty: dailyChallenge.difficulty,
        questions: questions.map(q => q.id),
        maxScore: questions.length,
        timeLimit: dailyChallenge.timeLimit,
        isDailyChallenge: true,
        isTimedChallenge: true,
        timezoneKey: `${timezone}:${date.toISOString().split('T')[0]}`, // Store timezone-specific key
        expiresAt: dailyChallenge.expiresAt,
      };

      const session = new QuizSession(sessionData);
      await session.save();

      await session.populate('questions');

      res.json({
        success: true,
        data: {
          ...session.toObject(),
          userId: session.userId.toString(),
          questions: session.questions.map((q: any) => q.toAPIResponse()),
          timezone,
          date: date.toISOString().split('T')[0],
        },
      } as unknown as QuizSessionResponse);

    } catch (error) {
      console.error('Error getting daily challenge:', error);

      res.status(500).json({
        success: false,
        error: {
          code: QuizErrorCodes.INTERNAL_ERROR,
          message: 'Failed to get daily challenge',
        },
      } as DailyChallengeResponse);
    }
  }

  /**
   * GET /api/quiz/daily-challenge/stats
   * Get daily challenge cache statistics (admin endpoint)
   */
  async getDailyChallengeStats(req: Request, res: Response): Promise<void> {
    try {
      const stats = triviaService.getDailyChallengeCacheStats();
      const metrics = triviaService.getDailyChallengeCacheMetrics();

      res.json({
        success: true,
        data: {
          stats,
          metrics,
        },
      });

    } catch (error) {
      console.error('Error getting daily challenge stats:', error);

      res.status(500).json({
        success: false,
        error: {
          code: QuizErrorCodes.INTERNAL_ERROR,
          message: 'Failed to get daily challenge statistics',
        },
      });
    }
  }

  /**
   * DELETE /api/quiz/daily-challenge/cache
   * Clear daily challenge cache (admin endpoint)
   */
  async clearDailyChallengeCache(req: Request, res: Response): Promise<void> {
    try {
      triviaService.clearDailyChallengeCache();

      res.json({
        success: true,
        data: {
          message: 'Daily challenge cache cleared successfully',
        },
      });

    } catch (error) {
      console.error('Error clearing daily challenge cache:', error);

      res.status(500).json({
        success: false,
        error: {
          code: QuizErrorCodes.INTERNAL_ERROR,
          message: 'Failed to clear daily challenge cache',
        },
      });
    }
  }

  /**
   * POST /api/quiz/sessions
   * Create a new quiz session
   */
  async createQuizSession(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.id;
      if (!userId) {
        res.status(401).json({
          success: false,
          error: {
            code: QuizErrorCodes.UNAUTHORIZED,
            message: 'User authentication required',
          },
        } as QuizSessionResponse);
        return;
      }

      const requestData: CreateQuizSessionRequest = req.body;

      // Validate request data
      if (!requestData.title || requestData.title.trim().length === 0) {
        res.status(400).json({
          success: false,
          error: {
            code: QuizErrorCodes.VALIDATION_ERROR,
            message: 'Title is required',
          },
        } as QuizSessionResponse);
        return;
      }

      // Fetch questions
      const filters: QuestionFilter = {};
      if (requestData.amount) filters.amount = requestData.amount;
      if (requestData.category) filters.category = requestData.category;
      if (requestData.difficulty) filters.difficulty = requestData.difficulty;
      if (requestData.type) filters.type = requestData.type;

      const questions = await triviaService.getQuestions(filters);
      if (questions.length === 0) {
        res.status(404).json({
          success: false,
          error: {
            code: QuizErrorCodes.NO_QUESTIONS_IN_CATEGORY,
            message: 'No questions found matching the criteria',
          },
        } as QuizSessionResponse);
        return;
      }

      // Store questions in database if not already stored
      const storedQuestions = await triviaService.validateAndStoreQuestions(
        questions.map(({ id, allAnswers, ...rest }) => rest)
      );

      // Create session
      const sessionData = {
        userId,
        title: requestData.title.trim(),
        categoryId: requestData.category,
        difficulty: requestData.difficulty,
        questions: storedQuestions.map(q => q.id),
        maxScore: storedQuestions.length,
        timeLimit: requestData.timeLimit,
        isTimedChallenge: requestData.isTimedChallenge || false,
      };

      const session = new QuizSession(sessionData);
      await session.save();

      await session.populate('questions');

      res.status(201).json({
        success: true,
        data: {
          ...session.toObject(),
          userId: session.userId.toString(),
          questions: session.questions.map((q: any) => q.toAPIResponse()),
        },
      } as unknown as QuizSessionResponse);

    } catch (error) {
      console.error('Error creating quiz session:', error);

      res.status(500).json({
        success: false,
        error: {
          code: QuizErrorCodes.INTERNAL_ERROR,
          message: 'Failed to create quiz session',
        },
      } as QuizSessionResponse);
    }
  }

  /**
   * GET /api/quiz/sessions/:id
   * Get quiz session details
   */
  async getQuizSession(req: Request, res: Response): Promise<void> {
    try {
      const sessionId = req.params.id;
      const userId = (req as any).user?.id;

      const session = await QuizSession.findById(sessionId).populate('questions');

      if (!session) {
        res.status(404).json({
          success: false,
          error: {
            code: QuizErrorCodes.SESSION_NOT_FOUND,
            message: 'Quiz session not found',
          },
        } as QuizSessionResponse);
        return;
      }

      // Check if user owns the session
      if (session.userId.toString() !== userId) {
        res.status(403).json({
          success: false,
          error: {
            code: QuizErrorCodes.FORBIDDEN,
            message: 'Access denied to this quiz session',
          },
        } as QuizSessionResponse);
        return;
      }

      const sessionData = {
        ...session.toObject(),
        userId: session.userId.toString(),
        questions: session.questions.map((q: any) => q.toAPIResponse()),
        timeRemaining: session.getTimeRemaining(),
        progress: session.getProgress(),
      };

      res.json({
        success: true,
        data: sessionData,
      } as unknown as QuizSessionResponse);

    } catch (error) {
      console.error('Error getting quiz session:', error);

      res.status(500).json({
        success: false,
        error: {
          code: QuizErrorCodes.INTERNAL_ERROR,
          message: 'Failed to get quiz session',
        },
      } as QuizSessionResponse);
    }
  }

  /**
   * POST /api/quiz/sessions/:id/start
   * Start a quiz session
   */
  async startQuizSession(req: Request, res: Response): Promise<void> {
    try {
      const sessionId = req.params.id;
      const userId = (req as any).user?.id;

      const session = await QuizSession.findById(sessionId);

      if (!session) {
        res.status(404).json({
          success: false,
          error: {
            code: QuizErrorCodes.SESSION_NOT_FOUND,
            message: 'Quiz session not found',
          },
        } as QuizSessionResponse);
        return;
      }

      if (session.userId.toString() !== userId) {
        res.status(403).json({
          success: false,
          error: {
            code: QuizErrorCodes.FORBIDDEN,
            message: 'Access denied to this quiz session',
          },
        } as QuizSessionResponse);
        return;
      }

      if (session.status !== 'created') {
        res.status(400).json({
          success: false,
          error: {
            code: QuizErrorCodes.SESSION_NOT_ACTIVE,
            message: 'Quiz session cannot be started',
          },
        } as QuizSessionResponse);
        return;
      }

      session.startSession();
      await session.save();

      res.json({
        success: true,
        data: {
          ...session.toObject(),
          userId: session.userId.toString(),
        },
      } as unknown as QuizSessionResponse);

    } catch (error) {
      console.error('Error starting quiz session:', error);

      res.status(500).json({
        success: false,
        error: {
          code: QuizErrorCodes.INTERNAL_ERROR,
          message: 'Failed to start quiz session',
        },
      } as QuizSessionResponse);
    }
  }

  /**
   * POST /api/quiz/sessions/:id/answer
   * Submit an answer for a quiz question
   */
  async submitAnswer(req: Request, res: Response): Promise<void> {
    try {
      const sessionId = req.params.id;
      const userId = (req as any).user?.id;
      const requestData: SubmitAnswerRequest = req.body;

      if (!requestData.answer || requestData.answer.trim().length === 0) {
        res.status(400).json({
          success: false,
          error: {
            code: QuizErrorCodes.INVALID_ANSWER,
            message: 'Answer is required',
          },
        } as QuizSessionResponse);
        return;
      }

      const session = await QuizSession.findById(sessionId).populate('questions');

      if (!session) {
        res.status(404).json({
          success: false,
          error: {
            code: QuizErrorCodes.SESSION_NOT_FOUND,
            message: 'Quiz session not found',
          },
        } as QuizSessionResponse);
        return;
      }

      if (session.userId.toString() !== userId) {
        res.status(403).json({
          success: false,
          error: {
            code: QuizErrorCodes.FORBIDDEN,
            message: 'Access denied to this quiz session',
          },
        } as QuizSessionResponse);
        return;
      }

      if (session.isExpired()) {
        res.status(410).json({
          success: false,
          error: {
            code: QuizErrorCodes.SESSION_EXPIRED,
            message: 'Quiz session has expired',
          },
        } as QuizSessionResponse);
        return;
      }

      // Find the question being answered
      const questionId = req.body.questionId;
      if (!questionId) {
        res.status(400).json({
          success: false,
          error: {
            code: QuizErrorCodes.QUESTION_NOT_FOUND,
            message: 'Question ID is required',
          },
        } as QuizSessionResponse);
        return;
      }

      const question = session.questions.find(q => (q as any)._id.toString() === questionId);
      if (!question) {
        res.status(404).json({
          success: false,
          error: {
            code: QuizErrorCodes.QUESTION_NOT_FOUND,
            message: 'Question not found in this quiz session',
          },
        } as QuizSessionResponse);
        return;
      }

      try {
        // Submit the answer
        const isCorrect = session.submitAnswer(
          questionId,
          requestData.answer.trim(),
          requestData.timeTaken
        );

        res.json({
          success: true,
          data: {
            isCorrect,
            correctAnswer: (question as any).correctAnswer,
            score: session.score,
            progress: session.getProgress(),
            timeRemaining: session.getTimeRemaining(),
            completed: session.status === 'completed',
          },
        } as QuizAPIResponse);

      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        const errorCode = errorMessage === 'Question already answered'
          ? QuizErrorCodes.QUESTION_ALREADY_ANSWERED
          : QuizErrorCodes.VALIDATION_ERROR;

        res.status(400).json({
          success: false,
          error: {
            code: errorCode,
            message: errorMessage,
          },
        } as QuizSessionResponse);
      }

    } catch (error) {
      console.error('Error submitting answer:', error);

      res.status(500).json({
        success: false,
        error: {
          code: QuizErrorCodes.INTERNAL_ERROR,
          message: 'Failed to submit answer',
        },
      } as QuizSessionResponse);
    }
  }

  /**
   * POST /api/quiz/sessions/:id/complete
   * Complete a quiz session
   */
  async completeQuizSession(req: Request, res: Response): Promise<void> {
    try {
      const sessionId = req.params.id;
      const userId = (req as any).user?.id;

      const session = await QuizSession.findById(sessionId).populate('questions');

      if (!session) {
        res.status(404).json({
          success: false,
          error: {
            code: QuizErrorCodes.SESSION_NOT_FOUND,
            message: 'Quiz session not found',
          },
        } as QuizSessionResponse);
        return;
      }

      if (session.userId.toString() !== userId) {
        res.status(403).json({
          success: false,
          error: {
            code: QuizErrorCodes.FORBIDDEN,
            message: 'Access denied to this quiz session',
          },
        } as QuizSessionResponse);
        return;
      }

      if (session.status === 'completed') {
        res.status(400).json({
          success: false,
          error: {
            code: QuizErrorCodes.SESSION_ALREADY_COMPLETED,
            message: 'Quiz session is already completed',
          },
        } as QuizSessionResponse);
        return;
      }

      session.completeSession();
      await session.save();

      res.json({
        success: true,
        data: {
          ...session.toObject(),
          userId: session.userId.toString(),
          questions: session.questions.map((q: any) => q.toAPIResponse()),
        },
      } as unknown as QuizSessionResponse);

    } catch (error) {
      console.error('Error completing quiz session:', error);

      res.status(500).json({
        success: false,
        error: {
          code: QuizErrorCodes.INTERNAL_ERROR,
          message: 'Failed to complete quiz session',
        },
      } as QuizSessionResponse);
    }
  }

  /**
   * GET /api/quiz/sessions
   * Get user's quiz sessions
   */
  async getUserQuizSessions(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.id;
      const status = req.query.status as string;
      const limit = parseInt(req.query.limit as string) || 10;
      const page = parseInt(req.query.page as string) || 1;

      let query: any = { userId };
      if (status) {
        query.status = status;
      }

      const sessions = await QuizSession.find(query)
        .sort({ createdAt: -1 })
        .limit(limit)
        .skip((page - 1) * limit)
        .populate('questions');

      const total = await QuizSession.countDocuments(query);

      res.json({
        success: true,
        data: sessions.map(session => ({
          ...session.toObject(),
          userId: session.userId.toString(),
          questions: session.questions.map((q: any) => q.toAPIResponse()),
          timeRemaining: session.getTimeRemaining(),
          progress: session.getProgress(),
        })),
        meta: {
          total,
          page,
          limit,
          hasMore: total > page * limit,
        },
      } as QuizAPIResponse);

    } catch (error) {
      console.error('Error getting user quiz sessions:', error);

      res.status(500).json({
        success: false,
        error: {
          code: QuizErrorCodes.INTERNAL_ERROR,
          message: 'Failed to get user quiz sessions',
        },
      } as QuizSessionResponse);
    }
  }

  /**
   * GET /api/quiz/leaderboard
   * Get quiz leaderboard
   */
  async getLeaderboard(req: Request, res: Response): Promise<void> {
    try {
      const options: LeaderboardOptions = {};
      if (req.query.category) {
        options.category = parseInt(req.query.category as string);
      }
      if (req.query.difficulty) {
        options.difficulty = req.query.difficulty as any;
      }
      if (req.query.timeFrame) {
        options.timeFrame = req.query.timeFrame as any;
      }
      options.limit = parseInt(req.query.limit as string) || 10;
      options.offset = parseInt(req.query.offset as string) || 0;

      const leaderboard = await QuizSession.aggregate([
        { $match: { status: 'completed' } },
        {
          $addFields: {
            accuracy: { $divide: ['$score', '$maxScore'] },
          },
        },
        { $sort: { accuracy: -1, completedAt: -1 } },
        { $limit: options.limit || 10 },
        {
          $lookup: {
            from: 'users',
            localField: 'userId',
            foreignField: '_id',
            as: 'user',
          },
        },
        { $unwind: '$user' },
        {
          $project: {
            title: 1,
            score: 1,
            maxScore: 1,
            accuracy: 1,
            category: 1,
            difficulty: 1,
            completedAt: 1,
            'user.username': 1,
            'user.displayName': 1,
          },
        },
      ]);

      res.json({
        success: true,
        data: leaderboard.map((entry: any, index: number) => ({
          userId: entry.user._id.toString(),
          username: entry.user.username,
          displayName: entry.user.displayName,
          title: entry.title,
          score: entry.score,
          maxScore: entry.maxScore,
          accuracy: entry.accuracy,
          category: entry.category,
          difficulty: entry.difficulty,
          completedAt: entry.completedAt,
          rank: index + 1,
        })),
      } as LeaderboardResponse);

    } catch (error) {
      console.error('Error getting leaderboard:', error);

      res.status(500).json({
        success: false,
        error: {
          code: QuizErrorCodes.INTERNAL_ERROR,
          message: 'Failed to get leaderboard',
        },
      } as LeaderboardResponse);
    }
  }

  /**
   * GET /api/quiz/daily
   * Get a daily 10-question challenge (simplified version)
   */
  async getDailyQuestions(req: Request, res: Response): Promise<void> {
    try {
      const timezone = req.query.timezone as string || 'UTC';
      const date = req.query.date ? new Date(req.query.date as string) : new Date();

      // Validate timezone (basic validation)
      if (!isValidTimezone(timezone)) {
        res.status(400).json({
          success: false,
          error: {
            code: QuizErrorCodes.VALIDATION_ERROR,
            message: 'Invalid timezone format',
          },
        } as QuestionsResponse);
        return;
      }

      // Get daily challenge with timezone support
      const dailyChallenge = await triviaService.getDailyChallenge(timezone, date);

      // Return just the questions for the daily challenge
      const questions = dailyChallenge.questions || [];

      res.json({
        success: true,
        data: questions,
        meta: {
          timezone,
          date: date.toISOString().split('T')[0],
          title: dailyChallenge.title,
          category: dailyChallenge.category,
          categoryId: dailyChallenge.categoryId,
          difficulty: dailyChallenge.difficulty,
          questionCount: questions.length,
          timeLimit: dailyChallenge.timeLimit
        }
      } as QuestionsResponse);

    } catch (error) {
      console.error('Error getting daily questions:', error);

      res.status(500).json({
        success: false,
        error: {
          code: QuizErrorCodes.INTERNAL_ERROR,
          message: 'Failed to get daily questions',
        },
      } as QuestionsResponse);
    }
  }
}

export default QuizController;