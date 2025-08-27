const mongoose = require('mongoose');

const FileSchema = new mongoose.Schema({
  path: String,
  size: Number,
  ext: String,
  aiScore: { type: Number, default: null },
  plagiarismScore: { type: Number, default: null },
  qualityScore: { type: Number, default: null }
}, { _id: false });

const RawResponsesSchema = new mongoose.Schema({
  aiService: mongoose.Schema.Types.Mixed,
  plagiarismService: mongoose.Schema.Types.Mixed,
  qualityService: mongoose.Schema.Types.Mixed
}, { _id: false });

const AnalysisSchema = new mongoose.Schema({
  repoUrl: { type: String, required: true },
  owner: String,
  repo: String,
  analyzedAt: { type: Date, default: Date.now },
  files: [FileSchema],
  summary: {
    aiScore: Number, 
    plagiarismScore: Number, 
    maintainabilityScore: Number 
  },
  raw: RawResponsesSchema
});

module.exports = mongoose.model('Analysis', AnalysisSchema);