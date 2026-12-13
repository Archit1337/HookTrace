import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    email: {
      type: String,
      required: true,
      unique: true, // creates a unique index: the database itself rejects duplicate emails
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    // select: false means queries never return the hash unless explicitly asked for.
    passwordHash: { type: String, required: true, select: false },
  },
  { timestamps: true }, // adds createdAt / updatedAt automatically
);

// Shape returned to clients: never includes passwordHash or internal fields.
userSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    createdAt: this.createdAt,
  };
};

export default mongoose.model('User', userSchema);
