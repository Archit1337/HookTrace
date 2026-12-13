import mongoose from 'mongoose';

export const FAILURE_MODES = ['none', 'always', 'first_attempt', 'random'];

/**
 * A webhook endpoint = a unique public URL (/api/webhooks/:endpointId)
 * owned by one user. Third-party services POST events to it.
 */
const endpointSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    endpointId: { type: String, required: true, unique: true }, // public id, e.g. "ep_x81k..."
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 280, default: '' },
    isActive: { type: Boolean, default: true },
    // AES-256-GCM encrypted signing secret ("iv:tag:ciphertext"). Hidden by default.
    signingSecret: { type: String, select: false, default: null },
    hasSigningSecret: { type: Boolean, default: false },
    // Controls the *simulated* processor so failures can be demonstrated on purpose.
    simulation: {
      failureMode: { type: String, enum: FAILURE_MODES, default: 'none' },
      failureRate: { type: Number, min: 0, max: 1, default: 0.3 }, // used when failureMode = random
    },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export default mongoose.model('Endpoint', endpointSchema);
