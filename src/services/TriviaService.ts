import axios, { AxiosInstance } from 'axios';
import QuestionModel from '../database/models/Question';
import CategoryModel from '../database/models/Category';
import QuizSessionModel from '../database/models/QuizSession';
import { DailyChallengeCache, dailyChallengeCache } from './DailyChallengeCache';
import {
  OpenTDBResponse,
  OpenTDBQuestion,
  OpenTDBCategory,
  OpenTDBCategoryCount,
  OpenTDBSessionToken,
  QuestionFilter,
  Question,
  Category as CategoryType,
  DailyChallenge,
  TriviaServiceOptions,
  CacheEntry,
  QuizErrorCodes,
} from '../types/quiz';

export class TriviaService {
  private apiClient: AxiosInstance;
  private sessionToken: string | null = null;
  private cache: Map<string, CacheEntry<any>> = new Map();
  private lastAPICall: number = 0;
  private options: Required<TriviaServiceOptions>;

  constructor(options: TriviaServiceOptions = {}) {
    this.options = {
      baseUrl: options.baseUrl || 'https://opentdb.com',
      rateLimitDelay: options.rateLimitDelay || 5000, // 5 seconds as per OpenTDB requirements
      cacheEnabled: options.cacheEnabled !== false,
      cacheTTL: options.cacheTTL || 3600000, // 1 hour default
      retryAttempts: options.retryAttempts || 3,
      retryDelay: options.retryDelay || 1000,
      disableSessionToken: options.disableSessionToken || false,
    };

    this.apiClient = axios.create({
      baseURL: this.options.baseUrl,
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Initialize session token only if not disabled
    if (!this.options.disableSessionToken) {
      // Fire and forget - don't block constructor
      this.initializeSessionToken().catch(error => {
        console.warn('Failed to initialize session token in constructor:', error);
      });
    }
  }

  // Private helper methods
  private async waitForRateLimit(): Promise<void> {
    const now = Date.now();
    const timeSinceLastCall = now - this.lastAPICall;

    if (timeSinceLastCall < this.options.rateLimitDelay) {
      const waitTime = this.options.rateLimitDelay - timeSinceLastCall;
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    this.lastAPICall = Date.now();
  }

  private async makeAPICall<T>(endpoint: string, params: any = {}): Promise<T> {
    await this.waitForRateLimit();

    try {
      const response = await this.apiClient.get(endpoint, { params });
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(`OpenTDB API Error: ${error.response?.status} - ${error.response?.data || error.message}`);
      }
      throw error;
    }
  }

  private getCacheKey<T>(prefix: string, params: any = {}): string {
    return `${prefix}:${JSON.stringify(params)}`;
  }

  private getFromCache<T>(key: string): T | null {
    if (!this.options.cacheEnabled) return null;

    const entry = this.cache.get(key);
    if (!entry) return null;

    if (Date.now() > entry.expiresAt.getTime()) {
      this.cache.delete(key);
      return null;
    }

    return entry.data;
  }

  private setCache<T>(key: string, data: T): void {
    if (!this.options.cacheEnabled) return;

    const entry: CacheEntry<T> = {
      data,
      expiresAt: new Date(Date.now() + this.options.cacheTTL),
      createdAt: new Date(),
    };

    this.cache.set(key, entry);
  }

  private transformOpenTDBQuestion(opentdbQuestion: OpenTDBQuestion): Omit<Question, 'id' | 'allAnswers'> {
    return {
      category: opentdbQuestion.category,
      categoryId: this.getCategoryIdFromName(opentdbQuestion.category),
      type: opentdbQuestion.type,
      difficulty: opentdbQuestion.difficulty,
      question: this.decodeHTML(opentdbQuestion.question),
      correctAnswer: this.decodeHTML(opentdbQuestion.correct_answer),
      incorrectAnswers: opentdbQuestion.incorrect_answers.map(answer => this.decodeHTML(answer)),
      source: 'opentdb',
    };
  }

  private getCategoryIdFromName(categoryName: string): number {
    // Map common category names to IDs
    const categoryMap: { [key: string]: number } = {
      'General Knowledge': 9,
      'Entertainment: Books': 10,
      'Entertainment: Film': 11,
      'Entertainment: Music': 12,
      'Entertainment: Musicals & Theatres': 13,
      'Entertainment: Television': 14,
      'Entertainment: Video Games': 15,
      'Entertainment: Board Games': 16,
      'Science & Nature': 17,
      'Science: Computers': 18,
      'Science: Mathematics': 19,
      'Mythology': 20,
      'Sports': 21,
      'Geography': 22,
      'History': 23,
      'Politics': 24,
      'Art': 25,
      'Celebrities': 26,
      'Animals': 27,
      'Vehicles': 28,
      'Entertainment: Comics': 29,
      'Science: Gadgets': 30,
      'Entertainment: Japanese Anime & Manga': 31,
      'Entertainment: Cartoon & Animations': 32,
    };

    return categoryMap[categoryName] || 0; // 0 is "Any Category"
  }

  private decodeHTML(text: string): string {
    return text
      .replace(/&quot;/g, '"')
      .replace(/&#039;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&eacute;/g, 'é')
      .replace(/&egrave;/g, 'è')
      .replace(/&ecirc;/g, 'ê')
      .replace(/&uuml;/g, 'ü')
      .replace(/&ouml;/g, 'ö')
      .replace(/&auml;/g, 'ä')
      .replace(/&ntilde;/g, 'ñ')
      .replace(/&uuml;/g, 'ü');
  }

  // Public API methods

  /**
   * Initialize session token to prevent duplicate questions
   */
  private async initializeSessionToken(): Promise<void> {
    try {
      // Check if apiClient is available (might not be in test environment)
      if (!this.apiClient || !this.apiClient.get) {
        console.warn('API client not available for session token initialization');
        return;
      }

      const cacheKey = this.getCacheKey('session_token');
      let token = this.getFromCache<string>(cacheKey);

      if (!token) {
        const response = await this.makeAPICall<OpenTDBSessionToken>('/api_token.php?command=request');

        if (response.response_code !== 0) {
          console.warn('Failed to get session token:', response.response_message);
          return;
        }

        token = response.token;
        this.setCache(cacheKey, token);
      }

      this.sessionToken = token;
    } catch (error) {
      console.warn('Failed to initialize session token:', error);
    }
  }

  /**
   * Reset session token when all questions are exhausted
   */
  private async resetSessionToken(): Promise<void> {
    if (!this.sessionToken) return;

    try {
      await this.makeAPICall(`/api_token.php?command=reset&token=${this.sessionToken}`);
      this.cache.delete(this.getCacheKey('session_token'));
      await this.initializeSessionToken();
    } catch (error) {
      console.warn('Failed to reset session token:', error);
    }
  }

  /**
   * Fetch trivia questions from OpenTDB API
   */
  async fetchQuestions(filters: QuestionFilter = {}): Promise<Question[]> {
    const {
      amount = 10,
      category,
      difficulty,
      type,
    } = filters;

    const cacheKey = this.getCacheKey('questions', filters);
    const cached = this.getFromCache<Question[]>(cacheKey);
    if (cached) return cached;

    try {
      const params = new URLSearchParams({
        amount: amount.toString(),
      });

      if (category && category !== 0) params.append('category', category.toString());
      if (difficulty) params.append('difficulty', difficulty);
      if (type) params.append('type', type);
      if (this.sessionToken) params.append('token', this.sessionToken);

      const endpoint = `/api.php?${params.toString()}`;
      const response = await this.makeAPICall<OpenTDBResponse>(endpoint);

      // Handle response codes
      switch (response.response_code) {
        case 0: // Success
          break;
        case 1: // No Results
          throw new Error(QuizErrorCodes.OPENTDB_NO_RESULTS);
        case 2: // Invalid Parameter
          throw new Error(QuizErrorCodes.OPENTDB_INVALID_PARAMETER);
        case 3: // Token Not Found
          console.warn('Session token not found, requesting new one...');
          this.sessionToken = null;
          await this.initializeSessionToken();
          return this.fetchQuestions(filters); // Retry with new token
        case 4: // Token Empty
          console.warn('Session token empty, resetting...');
          await this.resetSessionToken();
          return this.fetchQuestions(filters); // Retry with reset token
        default:
          throw new Error(QuizErrorCodes.OPENTDB_API_ERROR);
      }

      const questions: Question[] = response.results.map((opentdbQuestion, index) => {
        const transformed = this.transformOpenTDBQuestion(opentdbQuestion);

        // Create or update question in database
        return {
          ...transformed,
          id: `temp_${Date.now()}_${index}`, // Temporary ID for API response
          allAnswers: transformed.type === 'multiple'
            ? [...transformed.incorrectAnswers, transformed.correctAnswer].sort(() => Math.random() - 0.5)
            : ['True', 'False'],
        };
      });

      this.setCache(cacheKey, questions);
      return questions;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      const validErrorCodes = Object.values(QuizErrorCodes);
      if (error instanceof Error && validErrorCodes.includes(errorMessage as any)) {
        throw error;
      }
      throw new Error(`${QuizErrorCodes.OPENTDB_API_ERROR}: ${errorMessage}`);
    }
  }

  /**
   * Get available categories from OpenTDB
   */
  async getCategories(): Promise<CategoryType[]> {
    const cacheKey = this.getCacheKey('categories');
    const cached = this.getFromCache<CategoryType[]>(cacheKey);
    if (cached) return cached;

    try {
      const response = await this.makeAPICall<{ trivia_categories: OpenTDBCategory[] }>('/api_category.php');

      const categories: CategoryType[] = response.trivia_categories.map(category => ({
        id: category.id,
        name: category.name,
        description: '',
        questionCount: 0,
        isActive: true,
      }));

      this.setCache(cacheKey, categories);

      // Update categories in database
      await this.syncCategoriesToDatabase(categories);

      return categories;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new Error(`Failed to fetch categories: ${errorMessage}`);
    }
  }

  /**
   * Get question count for a specific category
   */
  async getCategoryQuestionCount(categoryId: number): Promise<{
    total: number;
    easy: number;
    medium: number;
    hard: number;
  }> {
    const cacheKey = this.getCacheKey('category_count', { categoryId });
    const cached = this.getFromCache<any>(cacheKey);
    if (cached) return cached;

    try {
      const response = await this.makeAPICall<{ category_question_count: OpenTDBCategoryCount }>(
        `/api_count.php?category=${categoryId}`
      );

      const counts = response.category_question_count.category_question_count;
      const result = {
        total: parseInt(counts.total_question_count),
        easy: parseInt(counts.easy_question_count),
        medium: parseInt(counts.medium_question_count),
        hard: parseInt(counts.hard_question_count),
      };

      this.setCache(cacheKey, result);
      return result;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new Error(`Failed to get category question count: ${errorMessage}`);
    }
  }

  /**
   * Get daily challenge questions with enhanced caching
   */
  async getDailyChallenge(timezone: string = 'UTC', date?: Date): Promise<DailyChallenge> {
    const targetDate = date || new Date();

    try {
      // First try to get from dedicated daily challenge cache
      const cached = dailyChallengeCache.get(targetDate, timezone);
      if (cached) {
        console.log(`[TriviaService] Daily challenge cache hit for ${timezone} on ${targetDate.toDateString()}`);
        return cached;
      }

      console.log(`[TriviaService] Daily challenge cache miss for ${timezone} on ${targetDate.toDateString()}`);

      // Fetch fresh daily challenge
      const dailyChallenge = await this.fetchDailyChallengeFromAPI(timezone, targetDate);

      // Cache the result with 24-hour TTL
      const cacheSuccess = dailyChallengeCache.set(dailyChallenge, targetDate, timezone);
      if (!cacheSuccess) {
        console.warn(`[TriviaService] Failed to cache daily challenge for ${timezone}`);
      }

      return dailyChallenge;

    } catch (error) {
      console.error(`[TriviaService] Error getting daily challenge for ${timezone}:`, error);

      // Fallback mechanism: try to get from cache without timezone restriction
      if (timezone !== 'UTC') {
        console.log(`[TriviaService] Attempting fallback to UTC cache for ${timezone}`);
        const fallbackCached = dailyChallengeCache.get(targetDate, 'UTC');
        if (fallbackCached) {
          console.log(`[TriviaService] Fallback successful: using UTC cache for ${timezone}`);
          return fallbackCached;
        }
      }

      // If all else fails, throw the original error
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new Error(`Failed to get daily challenge: ${errorMessage}`);
    }
  }

  /**
   * Fetch daily challenge from API (internal method)
   */
  private async fetchDailyChallengeFromAPI(timezone: string, date: Date): Promise<DailyChallenge> {
    try {
      // Fetch 10 medium difficulty questions from random categories
      const questions = await this.fetchQuestions({
        amount: 10,
        difficulty: 'medium',
      });

      // Create unique ID for the daily challenge
      const dateString = date.toISOString().split('T')[0];
      const id = `daily_${timezone}_${dateString}`;

      const dailyChallenge: DailyChallenge = {
        id,
        title: 'Daily Challenge',
        category: 'Mixed Categories',
        categoryId: 0,
        difficulty: 'medium',
        questionCount: questions.length,
        timeLimit: 300, // 5 minutes
        expiresAt: new Date(date.getTime() + 24 * 60 * 60 * 1000), // 24 hours from creation
        isActive: true,
        questions // Include the questions in the response for completeness
      };

      return dailyChallenge;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new Error(`Failed to fetch daily challenge from API: ${errorMessage}`);
    }
  }

  /**
   * Get daily challenge cache statistics
   */
  getDailyChallengeCacheStats() {
    return dailyChallengeCache.getStats();
  }

  /**
   * Get daily challenge cache performance metrics
   */
  getDailyChallengeCacheMetrics() {
    return dailyChallengeCache.getPerformanceMetrics();
  }

  /**
   * Clear daily challenge cache (admin function)
   */
  clearDailyChallengeCache(): void {
    dailyChallengeCache.clear();
  }

  /**
   * Validate and store questions in database
   */
  async validateAndStoreQuestions(questions: Omit<Question, 'id' | 'allAnswers'>[]): Promise<Question[]> {
    const storedQuestions: Question[] = [];

    for (const questionData of questions) {
      try {
        // Check if question already exists
        const existing = await QuestionModel.findOne({
          question: questionData.question,
          correctAnswer: questionData.correctAnswer,
        });

        if (!existing) {
          const newQuestion = new QuestionModel(questionData);
          await newQuestion.save();

          storedQuestions.push({
            ...newQuestion.toObject(),
            id: (newQuestion._id as any).toString(),
            allAnswers: (newQuestion as any).getAllAnswers(),
          });
        } else {
          storedQuestions.push({
            ...existing.toObject(),
            id: (existing._id as any).toString(),
            allAnswers: (existing as any).getAllAnswers(),
          });
        }
      } catch (error) {
        console.error('Failed to store question:', error);
      }
    }

    return storedQuestions;
  }

  /**
   * Sync categories to database
   */
  private async syncCategoriesToDatabase(categories: CategoryType[]): Promise<void> {
    for (const categoryData of categories) {
      try {
        await CategoryModel.findOneAndUpdate(
          { id: categoryData.id },
          categoryData,
          { upsert: true, new: true }
        );
      } catch (error) {
        console.error(`Failed to sync category ${categoryData.id}:`, error);
      }
    }
  }

  /**
   * Get questions from database with fallback to API
   */
  async getQuestions(filters: QuestionFilter = {}): Promise<Question[]> {
    try {
      // First try to get from database
      const dbQuestions = await QuestionModel.aggregate([
        { $match: { isActive: true } },
        { $sample: { size: filters.amount || 10 } }
      ]);

      if (dbQuestions.length >= (filters.amount || 10)) {
        return dbQuestions.map((q: any) => ({
          ...q,
          id: q._id.toString(),
          allAnswers: q.type === 'multiple'
            ? [...q.incorrectAnswers, q.correctAnswer].sort(() => Math.random() - 0.5)
            : ['True', 'False'],
        }));
      }

      // If not enough questions in database, fetch from API
      const apiQuestions = await this.fetchQuestions(filters);

      // Store new questions in database
      const storedQuestions = await this.validateAndStoreQuestions(
        apiQuestions.map(({ id, allAnswers, ...rest }) => rest)
      );

      return storedQuestions;

    } catch (error) {
      // If database fails, try API directly
      console.warn('Database query failed, falling back to API:', error);
      return this.fetchQuestions(filters);
    }
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { size: number; keys: string[] } {
    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys()),
    };
  }
}

// Export singleton instance
export const triviaService = new TriviaService({
  disableSessionToken: process.env.NODE_ENV === 'test'
});

export default TriviaService;