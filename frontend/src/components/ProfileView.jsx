import React, { useState } from 'react';
import * as api from '../services/api';

export default function ProfileView({ user, onUpdated, showToast }) {
  const [form, setForm] = useState({
    nombre: user.nombre || '',
    apellido: user.apellido || '',
    edad: user.edad ?? '',
    bio: user.bio || '',
    fotoPerfil: user.fotoPerfil || '',
  });
  const [saving, setSaving] = useState(false);

  const onAvatar = async (e) => {
    try {
      const url = await api.fileToDataUrl(e.target.files?.[0], 1);
      setForm((prev) => ({ ...prev, fotoPerfil: url }));
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateProfile(form);
      onUpdated(updated);
      showToast('Perfil actualizado');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="profile-wrap">
      <form className="card stack-form" onSubmit={submit}>
        <h2>Mi perfil</h2>
        <div className="profile-avatar-row">
          {form.fotoPerfil ? (
            <img className="avatar lg" src={form.fotoPerfil} alt={form.nombre} />
          ) : (
            <div className="avatar lg fallback">{(form.nombre || 'U').slice(0, 1).toUpperCase()}</div>
          )}
          <div className="row-actions">
            <label className="btn-ghost btn-sm file-btn">
              Cambiar foto (máx 1 MB)
              <input type="file" accept="image/*" hidden onChange={onAvatar} />
            </label>
            {form.fotoPerfil && (
              <button
                type="button"
                className="btn-danger btn-sm"
                onClick={() => setForm({ ...form, fotoPerfil: '' })}
              >
                Quitar
              </button>
            )}
          </div>
        </div>

        <div className="two-col">
          <label>
            Nombre
            <input
              type="text"
              required
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
            />
          </label>
          <label>
            Apellido
            <input
              type="text"
              value={form.apellido}
              onChange={(e) => setForm({ ...form, apellido: e.target.value })}
            />
          </label>
        </div>

        <label>
          Edad
          <input
            type="number"
            min={13}
            max={120}
            value={form.edad}
            onChange={(e) => setForm({ ...form, edad: e.target.value })}
          />
        </label>

        <label>
          Biografía
          <textarea
            rows={3}
            maxLength={240}
            placeholder="Cuéntanos sobre ti..."
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
          />
        </label>

        <div className="modal-actions">
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Guardando...' : 'Guardar perfil'}
          </button>
        </div>
      </form>
    </div>
  );
}
