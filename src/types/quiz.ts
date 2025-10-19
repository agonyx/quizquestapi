// Base quiz types
export type QuestionType = 'multiple' | 'boolean';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type QuizStatus = 'created' | 'in-progress' | 'completed' | 'abandoned';
export type QuestionSource = 'opentdb' | 'custom';

// OpenTDB API Types
export interface OpenTDBQuestion {
  category: string;
  type: QuestionType;
  difficulty: Difficulty;
  question: string;
  correct_answer: string;
  incorrect_answers: string[];
}

export interface OpenTDBResponse {
  response_code: number;
  results: OpenTDBQuestion[];
}

export interface OpenTDBCategory {
  id: number;
  name: string;
}

export interface OpenTDBCategoryCount {
  category_id: number;
  category_question_count: {
    total_question_count: string;
    easy_question_count: string;
    medium_question_count: string;
    hard_question_count: string;
  };
}

export interface OpenTDBSessionToken {
  response_code: number;
  response_message: string;
  token: string;
}

// Question Types
export interface Question {
  id: string;
  category: string;
  categoryId: number;
  type: QuestionType;
  difficulty: Difficulty;
  question: string;
  correctAnswer: string;
  incorrectAnswers: string[];
  allAnswers: string[];
  source: QuestionSource;
  tags?: string[];
}

export interface QuestionFilter {
  amount?: number;
  category?: number;
  difficulty?: Difficulty;
  type?: QuestionType;
  tags?: string[];
}

// Quiz Session Types
export interface QuizAnswer {
  questionId: string;
  userAnswer: string;
  isCorrect: boolean;
  timeTaken?: number;
  answeredAt: Date;
}

export interface QuizSession {
  id: string;
  userId: string;
  title: string;
  category?: string;
  categoryId?: number;
  difficulty?: Difficulty;
  questions: Question[];
  answers: QuizAnswer[];
  score: number;
  maxScore: number;
  status: QuizStatus;
  timeLimit?: number;
  startedAt?: Date;
  completedAt?: Date;
  expiresAt?: Date;
  isDailyChallenge: boolean;
  isTimedChallenge: boolean;
  createdAt: Date;
  updatedAt: Date;
  timeRemaining?: number;
  progress?: {
    answered: number;
    total: number;
    percentage: number;
  };
}

export interface CreateQuizSessionRequest {
  title: string;
  category?: number;
  difficulty?: Difficulty;
  amount?: number;
  type?: QuestionType;
  timeLimit?: number;
  isTimedChallenge?: boolean;
}

export interface SubmitAnswerRequest {
  answer: string;
  timeTaken?: number;
}

// Category Types
export interface Category {
  id: number;
  name: string;
  description?: string;
  questionCount: number;
  isActive: boolean;
}

export interface CategoryWithDifficulty {
  id: number;
  name: string;
  description?: string;
  questionCount: number;
  difficultyCounts: {
    easy: number;
    medium: number;
    hard: number;
    total: number;
  };
}

// Daily Challenge Types
export interface DailyChallenge {
  id: string;
  title: string;
  category: string;
  categoryId: number;
  difficulty: Difficulty;
  questionCount: number;
  timeLimit: number;
  expiresAt: Date;
  isActive: boolean;
  questions?: Question[];
}

export interface DailyChallengeResult {
  userId: string;
  sessionId: string;
  score: number;
  totalQuestions: number;
  timeTaken: number;
  completedAt: Date;
  rank?: number;
}

// Leaderboard Types
export interface LeaderboardEntry {
  userId: string;
  username: string;
  displayName?: string;
  title: string;
  score: number;
  maxScore: number;
  accuracy: number;
  category?: string;
  difficulty?: Difficulty;
  completedAt: Date;
  rank?: number;
}

export interface LeaderboardOptions {
  category?: number;
  difficulty?: Difficulty;
  timeFrame?: 'daily' | 'weekly' | 'monthly' | 'all-time';
  limit?: number;
  offset?: number;
}

// API Response Types
export interface QuizAPIResponse<T = any> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  meta?: {
    total?: number;
    page?: number;
    limit?: number;
    hasMore?: boolean;
  };
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

// Specific API Response Types
export interface QuestionsResponse extends QuizAPIResponse {
  data?: Question[];
}

export interface QuizSessionResponse extends QuizAPIResponse {
  data?: QuizSession;
}

export interface CategoriesResponse extends QuizAPIResponse {
  data?: Category[];
}

export interface LeaderboardResponse extends QuizAPIResponse {
  data?: LeaderboardEntry[];
}

export interface DailyChallengeResponse extends QuizAPIResponse {
  data?: DailyChallenge;
}

// Error Types
export interface QuizError {
  code: string;
  message: string;
  statusCode?: number;
  details?: any;
}

export const QuizErrorCodes = {
  // Session errors
  SESSION_NOT_FOUND: 'SESSION_NOT_FOUND',
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  SESSION_ALREADY_COMPLETED: 'SESSION_ALREADY_COMPLETED',
  SESSION_NOT_ACTIVE: 'SESSION_NOT_ACTIVE',

  // Question errors
  QUESTION_NOT_FOUND: 'QUESTION_NOT_FOUND',
  QUESTION_ALREADY_ANSWERED: 'QUESTION_ALREADY_ANSWERED',
  INVALID_ANSWER: 'INVALID_ANSWER',

  // Category errors
  CATEGORY_NOT_FOUND: 'CATEGORY_NOT_FOUND',
  NO_QUESTIONS_IN_CATEGORY: 'NO_QUESTIONS_IN_CATEGORY',

  // External API errors
  OPENTDB_API_ERROR: 'OPENTDB_API_ERROR',
  OPENTDB_RATE_LIMIT: 'OPENTDB_RATE_LIMIT',
  OPENTDB_NO_RESULTS: 'OPENTDB_NO_RESULTS',
  OPENTDB_INVALID_PARAMETER: 'OPENTDB_INVALID_PARAMETER',
  OPENTDB_TOKEN_NOT_FOUND: 'OPENTDB_TOKEN_NOT_FOUND',
  OPENTDB_TOKEN_EMPTY: 'OPENTDB_TOKEN_EMPTY',

  // Validation errors
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  INVALID_DIFFICULTY: 'INVALID_DIFFICULTY',
  INVALID_QUESTION_TYPE: 'INVALID_QUESTION_TYPE',
  INVALID_AMOUNT: 'INVALID_AMOUNT',

  // General errors
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
} as const;

// Utility Types
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

export type RequiredFields<T, K extends keyof T> = T & Required<Pick<T, K>>;

export type OptionalFields<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

// Service Types
export interface TriviaServiceOptions {
  baseUrl?: string;
  rateLimitDelay?: number;
  cacheEnabled?: boolean;
  cacheTTL?: number;
  retryAttempts?: number;
  retryDelay?: number;
  disableSessionToken?: boolean;
}

export interface CacheEntry<T> {
  data: T;
  expiresAt: Date;
  createdAt: Date;
}

// Statistics Types
export interface QuizStatistics {
  totalQuizzes: number;
  completedQuizzes: number;
  averageScore: number;
  bestScore: number;
  totalQuestions: number;
  correctAnswers: number;
  averageTimePerQuestion: number;
  favoriteCategory: Category;
  improvementStreak: number;
}

export interface CategoryStatistics {
  categoryId: number;
  categoryName: string;
  totalQuestions: number;
  correctAnswers: number;
  averageScore: number;
  bestScore: number;
  quizzesPlayed: number;
  averageTime: number;
}

// WebSocket Types (for real-time quiz features)
export interface QuizEvent {
  type: 'session_started' | 'answer_submitted' | 'session_completed' | 'leaderboard_updated';
  sessionId: string;
  userId: string;
  data?: any;
  timestamp: Date;
}

export interface RealtimeQuizState {
  sessionId: string;
  currentQuestion?: number;
  timeRemaining?: number;
  participants: string[];
  isLive: boolean;
}