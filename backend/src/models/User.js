const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    nombre: { type: String, required: true, trim: true, maxlength: 60 },
    apellido: { type: String, default: '', trim: true, maxlength: 60 },
    edad: { type: Number, default: null, min: 13, max: 120 },
    bio: { type: String, default: '', trim: true, maxlength: 240 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    fotoPerfil: { type: String, default: '' },
    amigos: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    solicitudesPendientes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

module.exports = mongoose.model('User', userSchema);
