import axios from 'axios';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import Question from '../../database/models/Question';
import Category from '../../database/models/Category';
import QuizSession from '../../database/models/QuizSession';
import { TriviaService } from '../../services/TriviaService';
import { dailyChallengeCache } from '../../services/DailyChallengeCache';
import {
  OpenTDBQuestion,
  OpenTDBResponse,
  OpenTDBCategory,
  QuestionFilter,
  QuizErrorCodes,
} from '../../types/quiz';

// Mock axios to avoid actual API calls
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

// Mock DailyChallengeCache
jest.mock('../../services/DailyChallengeCache', () => ({
  DailyChallengeCache: jest.fn(),
  dailyChallengeCache: {
    get: jest.fn(),
    set: jest.fn(),
    has: jest.fn(),
    delete: jest.fn(),
    clear: jest.fn(),
    getStats: jest.fn(),
    getLogs: jest.fn(),
    getPerformanceMetrics: jest.fn(),
    forceCleanup: jest.fn(),
  }
}));

// Create a complete mock for axios.create
const createMockAxios = () => {
  const mockAPIClient = {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
  };

  mockedAxios.create = jest.fn().mockReturnValue(mockAPIClient);

  return mockAPIClient;
};

describe('TriviaService', () => {
  let triviaService: TriviaService;
  let mongoServer: MongoMemoryServer;
  let mockAPIClient: any;
  let mockDailyChallengeCache: jest.Mocked<typeof dailyChallengeCache>;

  beforeAll(async () => {
    // Start in-memory MongoDB server
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);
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

    // Clear all mocks first
    jest.clearAllMocks();

    // Create fresh mock for each test
    mockAPIClient = createMockAxios();

    // Set up mockDailyChallengeCache to reference the mocked singleton
    mockDailyChallengeCache = dailyChallengeCache as jest.Mocked<typeof dailyChallengeCache>;

    // Create new TriviaService instance with mocked options
    triviaService = new TriviaService({
      baseUrl: 'http://mock-api.com',
      rateLimitDelay: 0, // No delay for tests
      cacheEnabled: true,
      cacheTTL: 1000,
      retryAttempts: 2,
      retryDelay: 100,
      disableSessionToken: true, // Disable session token for tests
    });
  });

  describe('fetchQuestions', () => {
    const mockOpenTDBQuestion: OpenTDBQuestion = {
      category: 'Science: Computers',
      type: 'multiple',
      difficulty: 'medium',
      question: 'What does HTTP stand for?',
      correct_answer: 'HyperText Transfer Protocol',
      incorrect_answers: [
        'High Transfer Text Protocol',
        'HyperText Transmission Protocol',
        'High Transmission Text Protocol'
      ],
    };

    const mockOpenTDBResponse: OpenTDBResponse = {
      response_code: 0,
      results: [mockOpenTDBQuestion],
    };

    it('should fetch questions successfully', async () => {
      mockAPIClient.get.mockResolvedValueOnce({ data: mockOpenTDBResponse });

      const questions = await triviaService.fetchQuestions({ amount: 1 });

      expect(questions).toHaveLength(1);
      expect(questions[0]).toMatchObject({
        category: 'Science: Computers',
        type: 'multiple',
        difficulty: 'medium',
        question: 'What does HTTP stand for?',
        correctAnswer: 'HyperText Transfer Protocol',
        source: 'opentdb',
      });
      expect(questions[0]?.allAnswers).toHaveLength(4);
      expect(questions[0]?.allAnswers).toContain('HyperText Transfer Protocol');
    });

    it('should handle API error responses correctly', async () => {
      const errorResponse = {
        response_code: 1,
        results: [],
      };

      mockAPIClient.get.mockResolvedValueOnce({ data: errorResponse });

      await expect(triviaService.fetchQuestions({ amount: 1 }))
        .rejects.toThrow(QuizErrorCodes.OPENTDB_NO_RESULTS);
    });

    it('should handle session token reset', async () => {
      // Create a service with session token enabled for this test
      const serviceWithToken = new TriviaService({
        baseUrl: 'http://mock-api.com',
        rateLimitDelay: 0,
        cacheEnabled: false, // Disable cache for this test
        disableSessionToken: false, // Enable session token
      });

      // Mock axios for this service
      mockedAxios.create = jest.fn().mockReturnValue(mockAPIClient);

      // First call fails with token empty
      mockAPIClient.get.mockResolvedValueOnce({
        data: { response_code: 4, results: [] }
      });

      // Second call succeeds after token reset
      mockAPIClient.get.mockResolvedValueOnce({ data: mockOpenTDBResponse });

      const questions = await serviceWithToken.fetchQuestions({ amount: 1 });

      expect(questions).toHaveLength(1);
      expect(mockAPIClient.get).toHaveBeenCalledTimes(2);
    });

    it('should apply filters correctly', async () => {
      mockAPIClient.get.mockResolvedValueOnce({ data: mockOpenTDBResponse });

      await triviaService.fetchQuestions({
        amount: 5,
        category: 18,
        difficulty: 'easy',
        type: 'boolean',
      });

      const calledUrl = mockAPIClient.get.mock.calls[0][0];
      expect(calledUrl).toContain('amount=5');
      expect(calledUrl).toContain('category=18');
      expect(calledUrl).toContain('difficulty=easy');
      expect(calledUrl).toContain('type=boolean');
    });

    it('should handle HTML decoding correctly', async () => {
      const htmlQuestion: OpenTDBQuestion = {
        category: 'Entertainment: Film',
        type: 'multiple',
        difficulty: 'easy',
        question: 'In &quot;The Matrix&quot;, what color pill does Neo take?',
        correct_answer: 'Red',
        incorrect_answers: ['Blue', 'Green', 'Yellow'],
      };

      mockAPIClient.get.mockResolvedValueOnce({
        data: { response_code: 0, results: [htmlQuestion] }
      });

      const questions = await triviaService.fetchQuestions({ amount: 1 });

      expect(questions[0]?.question).toBe('In "The Matrix", what color pill does Neo take?');
      expect(questions[0]?.correctAnswer).toBe('Red');
    });

    it('should use caching for repeated requests', async () => {
      mockAPIClient.get.mockResolvedValueOnce({ data: mockOpenTDBResponse });

      const filters = { amount: 1, category: 18 };

      // First call
      const questions1 = await triviaService.fetchQuestions(filters);
      // Second call should use cache
      const questions2 = await triviaService.fetchQuestions(filters);

      expect(questions1).toEqual(questions2);
      expect(mockAPIClient.get).toHaveBeenCalledTimes(1); // Only called once due to cache
    });

    it('should respect rate limiting', async () => {
      const slowTriviaService = new TriviaService({
        rateLimitDelay: 100, // 100ms delay
      });

      mockAPIClient.get.mockResolvedValue({ data: mockOpenTDBResponse });

      const startTime = Date.now();
      await slowTriviaService.fetchQuestions({ amount: 1 });
      await slowTriviaService.fetchQuestions({ amount: 1 });
      const endTime = Date.now();

      // Should take at least 100ms due to rate limiting
      expect(endTime - startTime).toBeGreaterThanOrEqual(100);
    });
  });

  describe('getCategories', () => {
    const mockCategoriesResponse = {
      trivia_categories: [
        { id: 9, name: 'General Knowledge' },
        { id: 10, name: 'Entertainment: Books' },
        { id: 18, name: 'Science: Computers' },
      ],
    };

    it('should fetch categories successfully', async () => {
      mockAPIClient.get.mockResolvedValueOnce({ data: mockCategoriesResponse });

      const categories = await triviaService.getCategories();

      expect(categories).toHaveLength(3);
      expect(categories[0]).toMatchObject({
        id: 9,
        name: 'General Knowledge',
        questionCount: 0,
        isActive: true,
      });
    });

    it('should sync categories to database', async () => {
      mockAPIClient.get.mockResolvedValueOnce({ data: mockCategoriesResponse });

      await triviaService.getCategories();

      const dbCategories = await Category.find({});
      expect(dbCategories).toHaveLength(3);
      expect(dbCategories[0]?.id).toBe(9);
      expect(dbCategories[0]?.name).toBe('General Knowledge');
    });

    it('should use caching for categories', async () => {
      mockAPIClient.get.mockResolvedValueOnce({ data: mockCategoriesResponse });

      const categories1 = await triviaService.getCategories();
      const categories2 = await triviaService.getCategories();

      expect(categories1).toEqual(categories2);
      expect(mockAPIClient.get).toHaveBeenCalledTimes(1);
    });
  });

  describe('getCategoryQuestionCount', () => {
    const mockCountResponse = {
      category_question_count: {
        category_id: 18,
        category_question_count: {
          total_question_count: '100',
          easy_question_count: '20',
          medium_question_count: '50',
          hard_question_count: '30',
        },
      },
    };

    it('should fetch category question count', async () => {
      mockAPIClient.get.mockResolvedValueOnce({ data: mockCountResponse });

      const counts = await triviaService.getCategoryQuestionCount(18);

      expect(counts).toEqual({
        total: 100,
        easy: 20,
        medium: 50,
        hard: 30,
      });
    });

    it('should parse string numbers correctly', async () => {
      mockAPIClient.get.mockResolvedValueOnce({ data: mockCountResponse });

      const counts = await triviaService.getCategoryQuestionCount(18);

      expect(typeof counts.total).toBe('number');
      expect(typeof counts.easy).toBe('number');
      expect(typeof counts.medium).toBe('number');
      expect(typeof counts.hard).toBe('number');
    });
  });

  describe('getDailyChallenge', () => {
    const mockOpenTDBResponse: OpenTDBResponse = {
      response_code: 0,
      results: [
        {
          category: 'Science: Computers',
          type: 'multiple',
          difficulty: 'medium',
          question: 'Test question 1',
          correct_answer: 'Answer 1',
          incorrect_answers: ['Wrong 1', 'Wrong 2', 'Wrong 3'],
        },
        {
          category: 'General Knowledge',
          type: 'boolean',
          difficulty: 'medium',
          question: 'Test question 2',
          correct_answer: 'True',
          incorrect_answers: ['False'],
        },
      ],
    };

    it('should get daily challenge with medium difficulty', async () => {
      // Mock cache miss
      mockDailyChallengeCache.get.mockReturnValueOnce(null);
      mockDailyChallengeCache.set.mockReturnValue(true);
      mockAPIClient.get.mockResolvedValueOnce({ data: mockOpenTDBResponse });

      const challenge = await triviaService.getDailyChallenge();

      expect(challenge.questions).toHaveLength(2);
      expect(challenge.difficulty).toBe('medium');
      expect(challenge.timeLimit).toBe(300); // 5 minutes
      expect(challenge.category).toBe('Mixed Categories'); // Mixed categories
    });

    it('should cache daily challenge based on date', async () => {
      // Mock cache miss on first call, hit on second call
      mockDailyChallengeCache.get.mockReturnValue(null); // Cache miss
      mockDailyChallengeCache.set.mockReturnValue(true);
      mockAPIClient.get.mockResolvedValueOnce({ data: mockOpenTDBResponse });

      const challenge1 = await triviaService.getDailyChallenge();

      // Verify the first call made the expected API calls and cache operations
      expect(mockDailyChallengeCache.get).toHaveBeenCalledTimes(1);
      expect(mockDailyChallengeCache.set).toHaveBeenCalledTimes(1);
      expect(mockAPIClient.get).toHaveBeenCalledTimes(1);

      // Reset mocks for second call
      mockDailyChallengeCache.get.mockClear();
      mockDailyChallengeCache.set.mockClear();
      mockAPIClient.get.mockClear();

      // Mock cache hit on second call
      mockDailyChallengeCache.get.mockReturnValue(challenge1);

      const challenge2 = await triviaService.getDailyChallenge();

      expect(challenge1).toEqual(challenge2);
      expect(mockDailyChallengeCache.get).toHaveBeenCalledTimes(1);
      expect(mockDailyChallengeCache.set).not.toHaveBeenCalled();
      expect(mockAPIClient.get).not.toHaveBeenCalled();
    });
  });

  describe('validateAndStoreQuestions', () => {
    it('should store new questions in database', async () => {
      const questionData = {
        category: 'Science: Computers',
        categoryId: 18,
        type: 'multiple' as const,
        difficulty: 'medium' as const,
        question: 'Test question',
        correctAnswer: 'Correct answer',
        incorrectAnswers: ['Wrong 1', 'Wrong 2'],
        source: 'opentdb' as const,
      };

      const storedQuestions = await triviaService.validateAndStoreQuestions([questionData]);

      expect(storedQuestions).toHaveLength(1);
      expect(storedQuestions[0]?.question).toBe('Test question');

      const dbQuestion = await Question.findOne({});
      expect(dbQuestion).toBeTruthy();
      expect(dbQuestion!.question).toBe('Test question');
    });

    it('should not duplicate existing questions', async () => {
      const questionData = {
        category: 'Science: Computers',
        categoryId: 18,
        type: 'multiple' as const,
        difficulty: 'medium' as const,
        question: 'Test question',
        correctAnswer: 'Correct answer',
        incorrectAnswers: ['Wrong 1', 'Wrong 2'],
        source: 'opentdb' as const,
      };

      // Store first time
      const stored1 = await triviaService.validateAndStoreQuestions([questionData]);
      // Store second time
      const stored2 = await triviaService.validateAndStoreQuestions([questionData]);

      expect(stored1[0]?.id).toBe(stored2[0]?.id);

      const dbQuestions = await Question.find({});
      expect(dbQuestions).toHaveLength(1); // Only one question in database
    });
  });

  describe('getQuestions (with database fallback)', () => {
    const mockOpenTDBResponse: OpenTDBResponse = {
      response_code: 0,
      results: [
        {
          category: 'Science: Computers',
          type: 'multiple',
          difficulty: 'medium',
          question: 'Test question',
          correct_answer: 'Correct answer',
          incorrect_answers: ['Wrong 1', 'Wrong 2', 'Wrong 3'],
        },
      ],
    };

    it('should get questions from database when available', async () => {
      // Create a question in database
      const question = new Question({
        category: 'Science: Computers',
        categoryId: 18,
        type: 'multiple',
        difficulty: 'medium',
        question: 'Database question',
        correctAnswer: 'Correct answer',
        incorrectAnswers: ['Wrong 1', 'Wrong 2'],
        source: 'opentdb',
      });
      await question.save();

      const questions = await triviaService.getQuestions({ amount: 1, category: 18 });

      expect(questions).toHaveLength(1);
      expect(questions[0]?.question).toBe('Database question');
      expect(mockAPIClient.get).not.toHaveBeenCalled(); // Should not call API
    });

    it('should fallback to API when database has insufficient questions', async () => {
      mockAPIClient.get.mockResolvedValueOnce({ data: mockOpenTDBResponse });

      const questions = await triviaService.getQuestions({ amount: 5 });

      expect(questions).toHaveLength(1); // Only 1 returned from API
      expect(mockAPIClient.get).toHaveBeenCalled();
    });

    it('should handle database errors gracefully', async () => {
      mockAPIClient.get.mockResolvedValueOnce({ data: mockOpenTDBResponse });

      // Mock database query to fail
      jest.spyOn(Question, 'aggregate').mockRejectedValueOnce(new Error('DB Error'));

      const questions = await triviaService.getQuestions({ amount: 1 });

      expect(questions).toHaveLength(1);
      expect(mockAPIClient.get).toHaveBeenCalled(); // Should fallback to API
    });
  });

  describe('cache management', () => {
    it('should clear cache', async () => {
      // Add something to cache
      mockAPIClient.get.mockResolvedValueOnce({
        data: {
          trivia_categories: [
            { id: 9, name: 'General Knowledge' }
          ]
        }
      });
      await triviaService.getCategories();

      expect(triviaService.getCacheStats().size).toBeGreaterThan(0);

      triviaService.clearCache();
      expect(triviaService.getCacheStats().size).toBe(0);
    });

    it('should respect cache TTL', async () => {
      const shortTTLService = new TriviaService({
        cacheTTL: 50, // 50ms TTL
        disableSessionToken: true,
      });

      // Mock axios for this service
      mockedAxios.create = jest.fn().mockReturnValue(mockAPIClient);

      mockAPIClient.get.mockResolvedValue({
        data: {
          trivia_categories: [
            { id: 9, name: 'General Knowledge' }
          ]
        }
      });

      await shortTTLService.getCategories();
      expect(mockAPIClient.get).toHaveBeenCalledTimes(1);

      // Wait for cache to expire
      await new Promise(resolve => setTimeout(resolve, 100));

      await shortTTLService.getCategories();
      expect(mockAPIClient.get).toHaveBeenCalledTimes(2); // Called again due to expired cache
    });

    it('should provide cache statistics', async () => {
      mockAPIClient.get.mockResolvedValueOnce({
        data: {
          trivia_categories: [
            { id: 9, name: 'General Knowledge' }
          ]
        }
      });
      await triviaService.getCategories();

      const stats = triviaService.getCacheStats();
      expect(stats.size).toBeGreaterThan(0);
      expect(stats.keys).toContain('categories:{}');
    });
  });

  describe('error handling', () => {
    it('should handle network errors', async () => {
      mockAPIClient.get.mockRejectedValueOnce(new Error('Network error'));

      await expect(triviaService.fetchQuestions({ amount: 1 }))
        .rejects.toThrow('OPENTDB_API_ERROR: Network error');
    });

    it('should handle malformed API responses', async () => {
      mockAPIClient.get.mockResolvedValueOnce({ data: 'invalid response' });

      await expect(triviaService.fetchQuestions({ amount: 1 }))
        .rejects.toThrow('OPENTDB_API_ERROR');
    });

    it('should handle timeout errors', async () => {
      mockAPIClient.get.mockRejectedValueOnce(new Error('timeout'));

      await expect(triviaService.fetchQuestions({ amount: 1 }))
        .rejects.toThrow('OPENTDB_API_ERROR: timeout');
    });
  });
});