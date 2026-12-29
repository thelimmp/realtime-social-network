import React, { useState } from 'react';
import * as api from '../services/api';

export default function AuthView({ storageMode, demoAccounts, onAuth }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ nombre: '', apellido: '', email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.login({ email: form.email, password: form.password })
          : await api.register(form);
      onAuth(res.token, res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = (email) => {
    setMode('login');
    setForm({ nombre: '', apellido: '', email, password: 'Demo123!' });
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="brand center-brand">
          <div className="brand-logo">PN</div>
          <div>
            <h1>PulseNet</h1>
            <p className="muted">Red social en tiempo real · JWT + Socket.IO + MongoDB</p>
          </div>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
            onClick={() => { setMode('login'); setError(''); }}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            className={`tab-btn ${mode === 'register' ? 'active' : ''}`}
            onClick={() => { setMode('register'); setError(''); }}
          >
            Crear cuenta
          </button>
        </div>

        {error && <div className="alert error">{error}</div>}

        <form onSubmit={submit} className="stack-form">
          {mode === 'register' && (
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
          )}

          <label>
            Correo electrónico
            <input
              type="email"
              required
              placeholder="tu@correo.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </label>

          <label>
            Contraseña
            <div className="password-field">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                placeholder="Mínimo 6 caracteres"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
              >
                {showPassword ? 'Ocultar' : 'Ver'}
              </button>
            </div>
          </label>

          <button type="submit" className="btn-primary full" disabled={loading}>
            {loading ? 'Procesando...' : mode === 'login' ? 'Entrar' : 'Registrarme'}
          </button>
        </form>

        {demoAccounts && (
          <div className="demo-box">
            <span className="demo-title">
              Cuentas demo ({storageMode === 'mongo' ? 'MongoDB Docker' : 'modo memoria'}):
            </span>
            <div className="demo-actions">
              <button type="button" className="btn-ghost btn-sm" onClick={() => quickLogin('andersson@demo.com')}>
                Andersson
              </button>
              <button type="button" className="btn-ghost btn-sm" onClick={() => quickLogin('sofia@demo.com')}>
                Sofia
              </button>
            </div>
            <small className="muted">Clave para ambas: <code>Demo123!</code></small>
          </div>
        )}
      </div>
    </div>
  );
}
