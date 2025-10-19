import mongoose, { Document, Schema } from 'mongoose';

export interface IUser extends Document {
  deviceId: string;
  points: number;
  dailyStreak: number;
  lastDailyCompleted: Date | null;
  adsRemoved: boolean;
  createdAt: Date;
  updatedAt: Date;

  // Methods
  incrementPoints(amount: number): Promise<IUser>;
  resetDailyStreak(): Promise<IUser>;
  updateDailyStreak(): Promise<IUser>;
  toggleAds(): Promise<IUser>;

  // Virtuals
  streakStatus: string;
}

interface IUserMethods {
  incrementPoints(amount: number): Promise<IUser>;
  resetDailyStreak(): Promise<IUser>;
  updateDailyStreak(): Promise<IUser>;
  toggleAds(): Promise<IUser>;
}

interface IUserStatics {
  findByDeviceId(deviceId: string): Promise<IUser | null>;
  getTopUsers(limit?: number): Promise<IUser[]>;
  getUsersByStreak(minStreak?: number): Promise<IUser[]>;
}

const UserSchema = new Schema<IUser>({
  deviceId: {
    type: String,
    required: [true, 'Device ID is required'],
    unique: true,
    trim: true,
    minlength: [1, 'Device ID cannot be empty'],
    maxlength: [255, 'Device ID cannot exceed 255 characters']
  },
  points: {
    type: Number,
    default: 0,
    min: [0, 'Points cannot be negative'],
    validate: {
      validator: Number.isInteger,
      message: 'Points must be an integer'
    }
  },
  dailyStreak: {
    type: Number,
    default: 0,
    min: [0, 'Daily streak cannot be negative'],
    validate: {
      validator: Number.isInteger,
      message: 'Daily streak must be an integer'
    }
  },
  lastDailyCompleted: {
    type: Date,
    default: null,
    validate: {
      validator: function(value: Date | null) {
        return value === null || value instanceof Date;
      },
      message: 'Last daily completed must be a valid date or null'
    }
  },
  adsRemoved: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true,
  collection: 'users'
});

// Index for performance
UserSchema.index({ points: -1 });
UserSchema.index({ dailyStreak: -1 });


// Pre-save middleware
UserSchema.pre('save', function(next) {
  if (this.isModified('deviceId')) {
    this.deviceId = this.deviceId.trim();
  }
  next();
});

// Add methods to the User schema
UserSchema.methods.incrementPoints = async function(amount: number): Promise<IUser> {
  if (amount <= 0) {
    throw new Error('Points to increment must be positive');
  }
  this.points += amount;
  return this.save();
};

UserSchema.methods.resetDailyStreak = async function(): Promise<IUser> {
  this.dailyStreak = 0;
  this.lastDailyCompleted = null;
  return this.save();
};

UserSchema.methods.updateDailyStreak = async function(): Promise<IUser> {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (this.lastDailyCompleted) {
    const lastCompleted = new Date(
      this.lastDailyCompleted.getFullYear(),
      this.lastDailyCompleted.getMonth(),
      this.lastDailyCompleted.getDate()
    );

    const oneDayInMs = 24 * 60 * 60 * 1000;
    const timeDiff = today.getTime() - lastCompleted.getTime();

    if (timeDiff === oneDayInMs) {
      // Consecutive day
      this.dailyStreak += 1;
    } else if (timeDiff > oneDayInMs) {
      // Streak broken, start fresh
      this.dailyStreak = 1;
    }
    // If timeDiff < oneDayInMs, it's the same day, don't update
  } else {
    // First daily completion
    this.dailyStreak = 1;
  }

  this.lastDailyCompleted = now;
  return this.save();
};

UserSchema.methods.toggleAds = async function(): Promise<IUser> {
  this.adsRemoved = !this.adsRemoved;
  return this.save();
};

// Add static methods to the User schema
UserSchema.statics.findByDeviceId = async function(deviceId: string): Promise<IUser | null> {
  return this.findOne({ deviceId: deviceId.trim() });
};

UserSchema.statics.getTopUsers = async function(limit: number = 10): Promise<IUser[]> {
  return this.find({}).sort({ points: -1 }).limit(limit);
};

UserSchema.statics.getUsersByStreak = async function(minStreak: number = 1): Promise<IUser[]> {
  return this.find({ dailyStreak: { $gte: minStreak } }).sort({ dailyStreak: -1 });
};

// Virtual for streak status
UserSchema.virtual('streakStatus').get(function() {
  if (!this.lastDailyCompleted) return 'none';

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const lastCompleted = new Date(
    this.lastDailyCompleted.getFullYear(),
    this.lastDailyCompleted.getMonth(),
    this.lastDailyCompleted.getDate()
  );

  const oneDayInMs = 24 * 60 * 60 * 1000;
  const timeDiff = today.getTime() - lastCompleted.getTime();

  if (timeDiff === 0) return 'completed';
  if (timeDiff === oneDayInMs) return 'available';
  if (timeDiff > oneDayInMs) return 'expired';
  return 'pending';
});

// Create the User model
const User = mongoose.model<IUser>('User', UserSchema) as any;

export { User };
export default User;