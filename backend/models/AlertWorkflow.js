const mongoose = require('mongoose');
const { Schema } = mongoose;
const actor = { type: Schema.Types.ObjectId, ref: 'User' };
const workflow = new Schema({
  factoryId: { type: Schema.Types.ObjectId, ref: 'Factory', required: true },
  analysisId: { type: Schema.Types.ObjectId, ref: 'AIAnalysis', required: true },
  status: { type: String, enum: ['Open', 'Acknowledged', 'Resolved'], default: 'Open' },
  acknowledgedBy: actor,
  acknowledgedAt: Date,
  resolvedBy: actor,
  resolvedAt: Date,
  notes: [{ text: { type: String, maxlength: 1500 }, by: actor, name: String, at: Date }],
  events: [{ action: String, by: actor, at: Date, requestId: String }]
}, { timestamps: true });

workflow.index({ factoryId: 1, analysisId: 1 }, { unique: true });
module.exports = mongoose.model('AlertWorkflow', workflow);
