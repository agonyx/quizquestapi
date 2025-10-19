import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import app from '../../server';
import Question from '../../database/models/Question';
import Category from '../../database/models/Category';
import QuizSession from '../../database/models/QuizSession';
import User from '../../database/models/User';
import { triviaService } from '../../services/TriviaService';
import { Question as QuestionType, QuestionType as QType, Difficulty, QuestionSource } from '../../types/quiz';

// Mock the trivia service
jest.mock('../../services/TriviaService');
const mockedTriviaService = triviaService as jest.Mocked<typeof triviaService>;

describe('QuizController Integration Tests', () => {
  let mongoServer: MongoMemoryServer;
  let authToken: string;
  let userId: string;
  let testUser: any;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);

    // Add global mock authentication middleware
    app.use('/api/quiz', (req, res, next) => {
      (req as any).user = { id: userId, deviceId: 'test-device-123' };
      next();
    });
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    // Clear database
    await Question.deleteMany({});
    await Category.deleteMany({});
    await QuizSession.deleteMany({});
    await User.deleteMany({});

    // Create test user (using deviceId as per User model)
    testUser = new User({
      deviceId: 'test-device-123',
      points: 100,
      dailyStreak: 5,
    });
    await testUser.save();
    userId = testUser._id.toString();

    // Clear mocks
    jest.clearAllMocks();
  });

  describe('GET /api/quiz/questions', () => {
    const mockQuestions: QuestionType[] = [
      {
        id: '1',
        category: 'Science',
        categoryId: 17,
        type: 'multiple' as QType,
        difficulty: 'medium' as Difficulty,
        question: 'What is 2+2?',
        correctAnswer: '4',
        incorrectAnswers: ['3', '5', '6'],
        allAnswers: ['3', '4', '5', '6'],
        source: 'opentdb' as QuestionSource,
      },
    ];

    it('should fetch questions successfully', async () => {
      mockedTriviaService.getQuestions.mockResolvedValue(mockQuestions);

      const response = await request(app)
        .get('/api/quiz/questions')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockQuestions);
      expect(mockedTriviaService.getQuestions).toHaveBeenCalledWith({
        amount: 10,
      });
    });

    it('should apply query parameters correctly', async () => {
      mockedTriviaService.getQuestions.mockResolvedValue(mockQuestions);

      await request(app)
        .get('/api/quiz/questions?amount=5&category=18&difficulty=easy&type=boolean')
        .expect(200);

      expect(mockedTriviaService.getQuestions).toHaveBeenCalledWith({
        amount: 5,
        category: 18,
        difficulty: 'easy',
        type: 'boolean',
      });
    });

    it('should validate amount parameter', async () => {
      const response = await request(app)
        .get('/api/quiz/questions?amount=0')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('INVALID_AMOUNT');
    });

    it('should validate difficulty parameter', async () => {
      const response = await request(app)
        .get('/api/quiz/questions?difficulty=invalid')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('INVALID_DIFFICULTY');
    });

    it('should validate type parameter', async () => {
      const response = await request(app)
        .get('/api/quiz/questions?type=invalid')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('INVALID_QUESTION_TYPE');
    });

    it('should handle API errors', async () => {
      mockedTriviaService.getQuestions.mockRejectedValue(new Error('API Error'));

      const response = await request(app)
        .get('/api/quiz/questions')
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('INTERNAL_ERROR');
    });
  });

  describe('GET /api/quiz/categories', () => {
    const mockCategories = [
      {
        id: 9,
        name: 'General Knowledge',
        description: '',
        questionCount: 0,
        isActive: true,
      },
      {
        id: 18,
        name: 'Science: Computers',
        description: '',
        questionCount: 0,
        isActive: true,
      },
    ];

    it('should fetch categories successfully', async () => {
      mockedTriviaService.getCategories.mockResolvedValue(mockCategories);

      const response = await request(app)
        .get('/api/quiz/categories')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockCategories);
    });

    it('should handle category fetch errors', async () => {
      mockedTriviaService.getCategories.mockRejectedValue(new Error('Service Error'));

      const response = await request(app)
        .get('/api/quiz/categories')
        .expect(500);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/quiz/categories/:id/questions', () => {
    const mockQuestions: QuestionType[] = [
      {
        id: '1',
        category: 'Science: Computers',
        categoryId: 18,
        type: 'multiple' as QType,
        difficulty: 'medium' as Difficulty,
        question: 'Test question',
        correctAnswer: 'Test answer',
        incorrectAnswers: ['Wrong 1', 'Wrong 2'],
        allAnswers: ['Wrong 1', 'Test answer', 'Wrong 2'],
        source: 'opentdb' as QuestionSource,
      },
    ];

    beforeEach(async () => {
      // Create a test category
      const category = new Category({
        id: 18,
        name: 'Science: Computers',
        questionCount: 10,
        isActive: true,
      });
      await category.save();
    });

    it('should fetch category questions successfully', async () => {
      mockedTriviaService.getQuestions.mockResolvedValue(mockQuestions);

      const response = await request(app)
        .get('/api/quiz/categories/18/questions')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockQuestions);
      expect(mockedTriviaService.getQuestions).toHaveBeenCalledWith({
        amount: 10,
        category: 18,
      });
    });

    it('should return 404 for non-existent category', async () => {
      const response = await request(app)
        .get('/api/quiz/categories/999/questions')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('CATEGORY_NOT_FOUND');
    });

    it('should handle invalid category ID', async () => {
      const response = await request(app)
        .get('/api/quiz/categories/invalid/questions')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should return 404 when no questions found', async () => {
      mockedTriviaService.getQuestions.mockResolvedValue([]);

      const response = await request(app)
        .get('/api/quiz/categories/18/questions')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('NO_QUESTIONS_IN_CATEGORY');
    });
  });

  describe('POST /api/quiz/sessions', () => {
    const mockQuestions: QuestionType[] = [
      {
        id: '1',
        category: 'Science',
        categoryId: 17,
        type: 'multiple' as QType,
        difficulty: 'medium' as Difficulty,
        question: 'Test question',
        correctAnswer: 'Test answer',
        incorrectAnswers: ['Wrong 1', 'Wrong 2'],
        allAnswers: ['Wrong 1', 'Test answer', 'Wrong 2'],
        source: 'opentdb' as QuestionSource,
      },
    ];

    it('should create quiz session successfully', async () => {
      mockedTriviaService.getQuestions.mockResolvedValue(mockQuestions);
      mockedTriviaService.validateAndStoreQuestions.mockResolvedValue(
        mockQuestions.map(q => ({ ...q, _id: new mongoose.Types.ObjectId() }))
      );

      const sessionData = {
        title: 'Test Quiz',
        amount: 5,
        category: 18,
        difficulty: 'medium',
        type: 'multiple',
      };

      const response = await request(app)
        .post('/api/quiz/sessions')
        .send(sessionData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.title).toBe('Test Quiz');
      expect(response.body.data.userId).toBe(userId);
      expect(response.body.data.questions).toHaveLength(1);
    });

    it('should validate required title field', async () => {
      const response = await request(app)
        .post('/api/quiz/sessions')
        .send({ amount: 5 })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should handle empty title', async () => {
      const response = await request(app)
        .post('/api/quiz/sessions')
        .send({ title: '   ' })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it('should handle no questions found', async () => {
      mockedTriviaService.getQuestions.mockResolvedValue([]);

      const response = await request(app)
        .post('/api/quiz/sessions')
        .send({ title: 'Test Quiz' })
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('NO_QUESTIONS_IN_CATEGORY');
    });
  });

  describe('GET /api/quiz/sessions/:id', () => {
    let testSession: any;

    beforeEach(async () => {
      // Create a test question
      const question = new Question({
        category: 'Science',
        categoryId: 17,
        type: 'multiple',
        difficulty: 'medium',
        question: 'Test question',
        correctAnswer: 'Test answer',
        incorrectAnswers: ['Wrong 1', 'Wrong 2'],
        source: 'opentdb',
      });
      await question.save();

      // Create a test quiz session
      testSession = new QuizSession({
        userId: new mongoose.Types.ObjectId(userId),
        title: 'Test Quiz',
        questions: [question._id],
        maxScore: 1,
        status: 'created',
      });
      await testSession.save();
    });

    it('should get quiz session successfully', async () => {
      const response = await request(app)
        .get(`/api/quiz/sessions/${testSession._id}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.title).toBe('Test Quiz');
      expect(response.body.data.questions).toHaveLength(1);
      expect(response.body.data.progress).toBeDefined();
      expect(response.body.data.timeRemaining).toBeDefined();
    });

    it('should return 404 for non-existent session', async () => {
      const fakeId = new mongoose.Types.ObjectId();
      const response = await request(app)
        .get(`/api/quiz/sessions/${fakeId}`)
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('SESSION_NOT_FOUND');
    });

    it('should validate session ownership', async () => {
      // Create session for different user
      const otherUser = new mongoose.Types.ObjectId();
      const otherSession = new QuizSession({
        userId: otherUser,
        title: 'Other Quiz',
        questions: [],
        maxScore: 0,
        status: 'created',
      });
      await otherSession.save();

      const response = await request(app)
        .get(`/api/quiz/sessions/${otherSession._id}`)
        .expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('FORBIDDEN');
    });
  });

  describe('POST /api/quiz/sessions/:id/start', () => {
    let testSession: any;

    beforeEach(async () => {
      const question = new Question({
        category: 'Science',
        categoryId: 17,
        type: 'multiple',
        difficulty: 'medium',
        question: 'Test question',
        correctAnswer: 'Test answer',
        incorrectAnswers: ['Wrong 1', 'Wrong 2'],
        source: 'opentdb',
      });
      await question.save();

      testSession = new QuizSession({
        userId: new mongoose.Types.ObjectId(userId),
        title: 'Test Quiz',
        questions: [question._id],
        maxScore: 1,
        status: 'created',
      });
      await testSession.save();
    });

    it('should start quiz session successfully', async () => {
      const response = await request(app)
        .post(`/api/quiz/sessions/${testSession._id}/start`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('in-progress');
      expect(response.body.data.startedAt).toBeDefined();

      // Verify session was updated in database
      const updatedSession = await QuizSession.findById(testSession._id);
      expect(updatedSession?.status).toBe('in-progress');
    });

    it('should return 400 for already started session', async () => {
      // Start the session first
      testSession.status = 'in-progress';
      await testSession.save();

      const response = await request(app)
        .post(`/api/quiz/sessions/${testSession._id}/start`)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('SESSION_NOT_ACTIVE');
    });
  });

  describe('POST /api/quiz/sessions/:id/answer', () => {
    let testSession: any;
    let testQuestion: any;

    beforeEach(async () => {
      testQuestion = new Question({
        category: 'Science',
        categoryId: 17,
        type: 'multiple',
        difficulty: 'medium',
        question: 'What is 2+2?',
        correctAnswer: '4',
        incorrectAnswers: ['3', '5', '6'],
        source: 'opentdb',
      });
      await testQuestion.save();

      testSession = new QuizSession({
        userId: new mongoose.Types.ObjectId(userId),
        title: 'Test Quiz',
        questions: [testQuestion._id],
        maxScore: 1,
        status: 'in-progress',
        startedAt: new Date(),
        expiresAt: new Date(Date.now() + 3600000), // 1 hour from now
      });
      await testSession.save();
      await testSession.populate('questions');
    });

    it('should submit answer successfully', async () => {
      const answerData = {
        questionId: testQuestion._id.toString(),
        answer: '4',
        timeTaken: 30,
      };

      const response = await request(app)
        .post(`/api/quiz/sessions/${testSession._id}/answer`)
        .send(answerData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.isCorrect).toBe(true);
      expect(response.body.data.correctAnswer).toBe('4');
      expect(response.body.data.score).toBe(1);
      expect(response.body.data.progress).toBeDefined();
    });

    it('should handle incorrect answers', async () => {
      const answerData = {
        questionId: testQuestion._id.toString(),
        answer: '3',
        timeTaken: 15,
      };

      const response = await request(app)
        .post(`/api/quiz/sessions/${testSession._id}/answer`)
        .send(answerData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.isCorrect).toBe(false);
      expect(response.body.data.score).toBe(0);
    });

    it('should validate answer field', async () => {
      const response = await request(app)
        .post(`/api/quiz/sessions/${testSession._id}/answer`)
        .send({ questionId: testQuestion._id.toString() })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('INVALID_ANSWER');
    });

    it('should prevent duplicate answers', async () => {
      const answerData = {
        questionId: testQuestion._id.toString(),
        answer: '4',
      };

      // Submit first answer
      await request(app)
        .post(`/api/quiz/sessions/${testSession._id}/answer`)
        .send(answerData)
        .expect(200);

      // Try to submit again
      const response = await request(app)
        .post(`/api/quiz/sessions/${testSession._id}/answer`)
        .send(answerData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('QUESTION_ALREADY_ANSWERED');
    });

    it('should handle expired sessions', async () => {
      // Create expired session
      const expiredSession = new QuizSession({
        userId: new mongoose.Types.ObjectId(userId),
        title: 'Expired Quiz',
        questions: [testQuestion._id],
        maxScore: 1,
        status: 'in-progress',
        startedAt: new Date(),
        expiresAt: new Date(Date.now() - 1000), // Expired 1 second ago
      });
      await expiredSession.save();

      const answerData = {
        questionId: testQuestion._id.toString(),
        answer: '4',
      };

      const response = await request(app)
        .post(`/api/quiz/sessions/${expiredSession._id}/answer`)
        .send(answerData)
        .expect(410);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('SESSION_EXPIRED');
    });
  });

  describe('GET /api/quiz/leaderboard', () => {
    beforeEach(async () => {
      // Create some completed quiz sessions for leaderboard
      const completedSessions = [
        {
          userId: new mongoose.Types.ObjectId(),
          title: 'High Score Quiz',
          categoryId: 18,
          difficulty: 'hard',
          questions: [],
          answers: [],
          score: 9,
          maxScore: 10,
          status: 'completed',
          completedAt: new Date(),
        },
        {
          userId: new mongoose.Types.ObjectId(),
          title: 'Medium Score Quiz',
          categoryId: 18,
          difficulty: 'medium',
          questions: [],
          answers: [],
          score: 7,
          maxScore: 10,
          status: 'completed',
          completedAt: new Date(),
        },
      ];

      await QuizSession.insertMany(completedSessions);
    });

    it('should get leaderboard successfully', async () => {
      const response = await request(app)
        .get('/api/quiz/leaderboard')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(response.body.data[0].rank).toBe(1);
      expect(response.body.data[0].score).toBe(9);
      expect(response.body.data[1].rank).toBe(2);
      expect(response.body.data[1].score).toBe(7);
    });

    it('should apply category filter', async () => {
      const response = await request(app)
        .get('/api/quiz/leaderboard?category=18')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
    });

    it('should apply limit parameter', async () => {
      const response = await request(app)
        .get('/api/quiz/leaderboard?limit=1')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
    });
  });

  describe('GET /api/quiz/daily-challenge', () => {
    const mockDailyChallenge = {
      id: 'daily-challenge-test',
      title: 'Daily Challenge',
      category: 'Mixed Categories',
      categoryId: 0,
      difficulty: 'medium' as Difficulty,
      questionCount: 1,
      timeLimit: 300,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      isActive: true,
      questions: [
        {
          id: '1',
          category: 'Science',
          categoryId: 17,
          type: 'multiple' as QType,
          difficulty: 'medium' as Difficulty,
          question: 'Daily challenge question',
          correctAnswer: 'Answer',
          incorrectAnswers: ['Wrong 1', 'Wrong 2'],
          allAnswers: ['Wrong 1', 'Answer', 'Wrong 2'],
          source: 'opentdb' as QuestionSource,
        },
      ],
    };

    it('should get daily challenge successfully', async () => {
      mockedTriviaService.getDailyChallenge.mockResolvedValue(mockDailyChallenge);
      mockedTriviaService.validateAndStoreQuestions.mockResolvedValue(
        mockDailyChallenge.questions.map(q => ({ ...q, _id: new mongoose.Types.ObjectId() }))
      );

      const response = await request(app)
        .get('/api/quiz/daily-challenge')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.title).toBe('Daily Challenge');
      expect(response.body.data.isDailyChallenge).toBe(true);
      expect(response.body.data.isTimedChallenge).toBe(true);
      expect(response.body.data.questions).toHaveLength(1);
    });

    it('should return existing daily challenge if already completed', async () => {
      // Create existing daily challenge session
      const existingSession = new QuizSession({
        userId: new mongoose.Types.ObjectId(userId),
        title: 'Daily Challenge',
        isDailyChallenge: true,
        questions: [],
        maxScore: 0,
        status: 'created',
        createdAt: new Date(),
      });
      await existingSession.save();

      const response = await request(app)
        .get('/api/quiz/daily-challenge')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data._id).toBe(existingSession._id?.toString());
    });
  });

  describe('Authentication and Authorization', () => {
    it('should require authentication for session creation', async () => {
      // Remove auth middleware for this test
      app.use('/api/quiz', (req, res, next) => {
        (req as any).user = null;
        next();
      });

      const response = await request(app)
        .post('/api/quiz/sessions')
        .send({ title: 'Test Quiz' })
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('UNAUTHORIZED');
    });
  });

  describe('Error Handling', () => {
    it('should handle database errors gracefully', async () => {
      // Mock database operation to fail
      jest.spyOn(QuizSession, 'findById').mockRejectedValueOnce(new Error('Database error'));

      const fakeId = new mongoose.Types.ObjectId();
      const response = await request(app)
        .get(`/api/quiz/sessions/${fakeId}`)
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('INTERNAL_ERROR');
    });

    it('should handle invalid MongoDB ObjectId', async () => {
      const response = await request(app)
        .get('/api/quiz/sessions/invalid-id')
        .expect(500);

      expect(response.body.success).toBe(false);
    });
  });
});