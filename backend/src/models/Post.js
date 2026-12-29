const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema(
  {
    usuario: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    texto: { type: String, required: true, trim: true, maxlength: 400 },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

const postSchema = new mongoose.Schema(
  {
    contenido: { type: String, required: true, trim: true, maxlength: 1000 },
    imagen: { type: String, default: '' },
    usuario: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    comments: [commentSchema],
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

module.exports = mongoose.model('Post', postSchema);
