const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
  {
    roomType: { type: String, enum: ['general', 'private'], required: true },
    roomKey: { type: String, required: true, index: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    texto: { type: String, default: '', trim: true, maxlength: 1000 },
    imagen: { type: String, default: '' },
    editado: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

module.exports = mongoose.model('Message', messageSchema);
