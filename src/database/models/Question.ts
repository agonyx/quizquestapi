import mongoose, { Document, Schema } from 'mongoose';

export interface IQuestion extends Document {
  category: string;
  categoryId: number;
  type: 'multiple' | 'boolean';
  difficulty: 'easy' | 'medium' | 'hard';
  question: string;
  correctAnswer: string;
  incorrectAnswers: string[];
  source: 'opentdb' | 'custom';
  tags?: string[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const QuestionSchema: Schema = new Schema({
  category: {
    type: String,
    required: true,
    trim: true,
    index: true,
  },
  categoryId: {
    type: Number,
    required: true,
    index: true,
  },
  type: {
    type: String,
    required: true,
    enum: ['multiple', 'boolean'],
  },
  difficulty: {
    type: String,
    required: true,
    enum: ['easy', 'medium', 'hard'],
    index: true,
  },
  question: {
    type: String,
    required: true,
    trim: true,
  },
  correctAnswer: {
    type: String,
    required: true,
    trim: true,
  },
  incorrectAnswers: [{
    type: String,
    trim: true,
  }],
  source: {
    type: String,
    required: true,
    enum: ['opentdb', 'custom'],
    default: 'opentdb',
  },
  tags: [{
    type: String,
    trim: true,
  }],
  isActive: {
    type: Boolean,
    default: true,
    index: true,
  },
}, {
  timestamps: true,
});

// Compound indexes for efficient querying
QuestionSchema.index({ categoryId: 1, difficulty: 1, isActive: 1 });
QuestionSchema.index({ type: 1, difficulty: 1, isActive: 1 });
QuestionSchema.index({ source: 1, isActive: 1 });

// Static methods
QuestionSchema.statics.findByCategory = function(categoryId: number, limit: number = 10) {
  return this.find({ categoryId, isActive: true })
    .limit(limit)
    .sort({ createdAt: -1 });
};

QuestionSchema.statics.findByDifficulty = function(difficulty: string, limit: number = 10) {
  return this.find({ difficulty, isActive: true })
    .limit(limit)
    .sort({ createdAt: -1 });
};

QuestionSchema.statics.findRandomQuestions = function(options: {
  amount?: number;
  category?: number;
  difficulty?: string;
  type?: string;
} = {}) {
  const {
    amount = 10,
    category,
    difficulty,
    type,
  } = options;

  const query: any = { isActive: true };

  if (category) query.categoryId = category;
  if (difficulty) query.difficulty = difficulty;
  if (type) query.type = type;

  return this.aggregate([
    { $match: query },
    { $sample: { size: amount } },
  ]);
};

// Instance methods
QuestionSchema.methods.getAllAnswers = function() {
  const answers = [...this.incorrectAnswers, this.correctAnswer];
  return answers.sort(() => Math.random() - 0.5); // Shuffle answers
};

QuestionSchema.methods.validateAnswer = function(userAnswer: string): boolean {
  return this.correctAnswer.toLowerCase().trim() === userAnswer.toLowerCase().trim();
};

QuestionSchema.methods.toAPIResponse = function() {
  return {
    id: this._id,
    category: this.category,
    categoryId: this.categoryId,
    type: this.type,
    difficulty: this.difficulty,
    question: this.question,
    correctAnswer: this.correctAnswer,
    incorrectAnswers: this.incorrectAnswers,
    allAnswers: this.type === 'multiple' ? this.getAllAnswers() : ['True', 'False'],
    source: this.source,
    tags: this.tags,
  };
};

const Question = mongoose.model<IQuestion>('Question', QuestionSchema);

export default Question;