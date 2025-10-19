import mongoose, { Document, Schema } from 'mongoose';

export interface ICategory extends Document {
  id: number; // OpenTDB category ID
  name: string;
  description?: string;
  questionCount: number;
  isActive: boolean;
  lastSyncedAt?: Date;
  createdAt: Date;
  updatedAt: Date;

  // Instance methods
  updateQuestionCount(): Promise<void>;
  toAPIResponse(): CategoryAPIResponse;
}

export interface CategoryAPIResponse {
  id: number;
  name: string;
  description?: string;
  questionCount: number;
  isActive: boolean;
}

const CategorySchema: Schema = new Schema({
  id: {
    type: Number,
    required: true,
    unique: true,
    index: true,
  },
  name: {
    type: String,
    required: true,
    trim: true,
    index: true,
  },
  description: {
    type: String,
    trim: true,
  },
  questionCount: {
    type: Number,
    default: 0,
    min: 0,
  },
  isActive: {
    type: Boolean,
    default: true,
    index: true,
  },
  lastSyncedAt: {
    type: Date,
  },
}, {
  timestamps: true,
});

// Instance methods
CategorySchema.methods.updateQuestionCount = async function(): Promise<void> {
  const Question = mongoose.model('Question');
  const count = await Question.countDocuments({
    categoryId: this.id,
    isActive: true
  });
  this.questionCount = count;
  this.lastSyncedAt = new Date();
  return this.save();
};

CategorySchema.methods.toAPIResponse = function(): CategoryAPIResponse {
  return {
    id: this.id,
    name: this.name,
    description: this.description,
    questionCount: this.questionCount,
    isActive: this.isActive,
  };
};

// Static methods
CategorySchema.statics.syncFromOpenTDB = async function(): Promise<void> {
  try {
    // This would be called by the TriviaService when it fetches categories
    // The actual API call will be handled in TriviaService
    console.log('Categories synced from OpenTDB');
  } catch (error) {
    console.error('Failed to sync categories from OpenTDB:', error);
    throw error;
  }
};

CategorySchema.statics.getActiveCategories = function() {
  return this.find({ isActive: true }).sort({ name: 1 });
};

CategorySchema.statics.getCategoryById = function(categoryId: number) {
  return this.findOne({ id: categoryId, isActive: true });
};

CategorySchema.statics.getPopularCategories = function(limit: number = 10) {
  return this.find({ isActive: true })
    .sort({ questionCount: -1 })
    .limit(limit);
};

CategorySchema.statics.updateAllQuestionCounts = async function(): Promise<void> {
  const categories = await this.find({ isActive: true });
  const Question = mongoose.model('Question');

  for (const category of categories) {
    const count = await Question.countDocuments({
      categoryId: category.id,
      isActive: true
    });
    category.questionCount = count;
    category.lastSyncedAt = new Date();
    await category.save();
  }
};

// Pre-save middleware
CategorySchema.pre('save', function(next) {
  // Ensure name is properly capitalized
  if (this.name && typeof this.name === 'string') {
    this.name = this.name.replace(/\b\w/g, (l: string) => l.toUpperCase());
  }
  next();
});

// Pre-remove middleware to handle dependent questions
CategorySchema.pre('deleteOne', { document: true, query: false }, async function(next) {
  const Question = mongoose.model('Question');

  // Deactivate questions in this category instead of removing them
  await Question.updateMany(
    { categoryId: this.id },
    { isActive: false }
  );

  next();
});

const Category = mongoose.model<ICategory>('Category', CategorySchema);

export default Category;