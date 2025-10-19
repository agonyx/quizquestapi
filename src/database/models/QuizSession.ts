import mongoose, { Document, Schema } from 'mongoose';

export interface IQuizAnswer {
  questionId: string;
  userAnswer: string;
  isCorrect: boolean;
  timeTaken?: number; // Time taken in seconds
  answeredAt: Date;
}

export interface IQuizSession extends Document {
  userId: mongoose.Types.ObjectId;
  title: string;
  category?: string;
  categoryId?: number;
  difficulty?: 'easy' | 'medium' | 'hard';
  questions: mongoose.Types.ObjectId[];
  answers: IQuizAnswer[];
  score: number;
  maxScore: number;
  status: 'created' | 'in-progress' | 'completed' | 'abandoned';
  timeLimit?: number; // Time limit in seconds
  startedAt?: Date;
  completedAt?: Date;
  expiresAt?: Date;
  isDailyChallenge: boolean;
  isTimedChallenge: boolean;
  timezoneKey?: string; // For timezone-specific daily challenges
  createdAt: Date;
  updatedAt: Date;

  // Instance methods
  startSession(): void;
  submitAnswer(questionId: string, userAnswer: string, timeTaken?: number): boolean;
  calculateScore(): number;
  completeSession(): void;
  abandonSession(): void;
  isExpired(): boolean;
  getTimeRemaining(): number;
  getProgress(): {
    answered: number;
    total: number;
    percentage: number;
  };
}

const QuizAnswerSchema: Schema = new Schema({
  questionId: {
    type: Schema.Types.ObjectId,
    ref: 'Question',
    required: true,
  },
  userAnswer: {
    type: String,
    required: true,
    trim: true,
  },
  isCorrect: {
    type: Boolean,
    required: true,
  },
  timeTaken: {
    type: Number, // in seconds
    min: 0,
  },
  answeredAt: {
    type: Date,
    default: Date.now,
  },
});

const QuizSessionSchema: Schema = new Schema({
  userId: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
  },
  category: {
    type: String,
    trim: true,
  },
  categoryId: {
    type: Number,
  },
  difficulty: {
    type: String,
    enum: ['easy', 'medium', 'hard'],
  },
  questions: [{
    type: Schema.Types.ObjectId,
    ref: 'Question',
    required: true,
  }],
  answers: [QuizAnswerSchema],
  score: {
    type: Number,
    default: 0,
    min: 0,
  },
  maxScore: {
    type: Number,
    required: true,
    min: 1,
  },
  status: {
    type: String,
    enum: ['created', 'in-progress', 'completed', 'abandoned'],
    default: 'created',
    index: true,
  },
  timeLimit: {
    type: Number, // in seconds
    min: 30, // minimum 30 seconds
  },
  startedAt: {
    type: Date,
  },
  completedAt: {
    type: Date,
  },
  expiresAt: {
    type: Date,
    default: () => new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours from creation
  },
  isDailyChallenge: {
    type: Boolean,
    default: false,
    index: true,
  },
  isTimedChallenge: {
    type: Boolean,
    default: false,
  },
  timezoneKey: {
    type: String,
    trim: true,
    index: true,
  },
}, {
  timestamps: true,
});

// Compound indexes
QuizSessionSchema.index({ userId: 1, status: 1 });
QuizSessionSchema.index({ userId: 1, isDailyChallenge: 1, createdAt: -1 });
QuizSessionSchema.index({ status: 1, expiresAt: 1 });
QuizSessionSchema.index({ categoryId: 1, difficulty: 1 });

// Instance methods
QuizSessionSchema.methods.startSession = function(): void {
  this.status = 'in-progress';
  this.startedAt = new Date();

  // Set expiration for timed challenges
  if (this.timeLimit && this.isTimedChallenge) {
    this.expiresAt = new Date(Date.now() + this.timeLimit * 1000);
  }

  this.save();
};

QuizSessionSchema.methods.submitAnswer = function(
  questionId: string,
  userAnswer: string,
  timeTaken?: number
): boolean {
  // Check if question exists in session
  const questionIndex = this.questions.findIndex((q: mongoose.Types.ObjectId) => q.toString() === questionId);
  if (questionIndex === -1) {
    throw new Error('Question not found in this quiz session');
  }

  // Check if already answered
  const existingAnswer = this.answers.find((a: IQuizAnswer) => a.questionId.toString() === questionId);
  if (existingAnswer) {
    throw new Error('Question already answered');
  }

  // Check if session is still valid
  if (this.status !== 'in-progress' || this.isExpired()) {
    throw new Error('Quiz session is not active or has expired');
  }

  // Add the answer
  const answer: IQuizAnswer = {
    questionId,
    userAnswer: userAnswer.trim(),
    isCorrect: false, // Will be determined by Question model
    answeredAt: new Date(),
    ...(timeTaken !== undefined && { timeTaken }),
  };

  this.answers.push(answer);

  // Update score if answer is correct (will be calculated after validation)
  this.calculateScore();

  // Check if all questions are answered
  if (this.answers.length === this.questions.length) {
    this.completeSession();
  }

  this.save();
  return answer.isCorrect;
};

QuizSessionSchema.methods.calculateScore = function(): number {
  this.score = this.answers.filter((answer: IQuizAnswer) => answer.isCorrect).length;
  return this.score;
};

QuizSessionSchema.methods.completeSession = function(): void {
  this.status = 'completed';
  this.completedAt = new Date();
  this.calculateScore();
  this.save();
};

QuizSessionSchema.methods.abandonSession = function(): void {
  this.status = 'abandoned';
  this.save();
};

QuizSessionSchema.methods.isExpired = function(): boolean {
  return this.expiresAt ? new Date() > this.expiresAt : false;
};

QuizSessionSchema.methods.getTimeRemaining = function(): number {
  if (!this.expiresAt || this.status !== 'in-progress') {
    return 0;
  }

  const now = new Date();
  const remaining = this.expiresAt.getTime() - now.getTime();
  return Math.max(0, Math.floor(remaining / 1000)); // Return seconds
};

QuizSessionSchema.methods.getProgress = function() {
  const answered = this.answers.length;
  const total = this.questions.length;
  const percentage = total > 0 ? Math.round((answered / total) * 100) : 0;

  return {
    answered,
    total,
    percentage,
  };
};

// Static methods
QuizSessionSchema.statics.findActiveSessions = function(userId: string) {
  return this.find({
    userId,
    status: { $in: ['created', 'in-progress'] },
    expiresAt: { $gt: new Date() },
  }).populate('questions');
};

QuizSessionSchema.statics.findCompletedSessions = function(userId: string, limit: number = 10) {
  return this.find({
    userId,
    status: 'completed',
  })
    .sort({ completedAt: -1 })
    .limit(limit)
    .populate('questions');
};

QuizSessionSchema.statics.findDailyChallenge = function(userId: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  return this.findOne({
    userId,
    isDailyChallenge: true,
    createdAt: { $gte: today, $lt: tomorrow },
  }).populate('questions');
};

QuizSessionSchema.statics.getLeaderboard = function(categoryId?: number, limit: number = 10) {
  const matchQuery: any = { status: 'completed' };
  if (categoryId) matchQuery.categoryId = categoryId;

  return this.aggregate([
    { $match: matchQuery },
    {
      $addFields: {
        accuracy: { $divide: ['$score', '$maxScore'] },
      },
    },
    { $sort: { accuracy: -1, completedAt: -1 } },
    { $limit: limit },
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
};

// Pre-save middleware to handle expiration
QuizSessionSchema.pre('save', function(next) {
  const currentTime = new Date();
  const isExpired = this.expiresAt ? currentTime > this.expiresAt : false;

  if (isExpired && this.status !== 'completed' && this.status !== 'abandoned') {
    this.status = 'abandoned';
  }
  next();
});

const QuizSession = mongoose.model<IQuizSession>('QuizSession', QuizSessionSchema);

export default QuizSession;