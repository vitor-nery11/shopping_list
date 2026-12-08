import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { AuthResult } from '../hooks/useAuth';

interface AuthViewProps {
  mode: 'signin' | 'signup';
  pendingInviteNotice?: boolean;
  onSuccess?: () => void;
  onSignIn: (email: string, password: string) => Promise<AuthResult>;
  onSignUp: (fullName: string, email: string, password: string) => Promise<AuthResult>;
}

export function AuthView({
  mode,
  pendingInviteNotice = false,
  onSuccess,
  onSignIn,
  onSignUp,
}: AuthViewProps) {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const isSignUp = mode === 'signup';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) return;

    if (isSignUp) {
      if (!fullName.trim()) {
        setErrorMessage('Informe seu nome para criar a conta.');
        return;
      }
      if (password.length < 6) {
        setErrorMessage('A senha precisa ter pelo menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage('As senhas não coincidem. Verifique e tente novamente.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const result = isSignUp
        ? await onSignUp(fullName, trimmedEmail, password)
        : await onSignIn(trimmedEmail, password);

      if (result.error) {
        setErrorMessage(result.error);
      } else if (result.needsEmailConfirmation) {
        setInfoMessage(
          'Conta criada! Verifique seu e-mail para confirmar o cadastro e depois faça login.'
        );
        setPassword('');
        setConfirmPassword('');
        navigate('/login', { replace: true });
      } else {
        if (onSuccess) {
          onSuccess();
        } else {
          navigate('/', { replace: true });
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="auth-page">
      <div className="auth-card">
        <header className="auth-page-header">
          <span className="home-eyebrow">Lista de compras</span>
          <h1>{isSignUp ? 'Criar conta' : 'Entrar'}</h1>
          <p className="home-subtitle">
            {isSignUp
              ? 'Crie seu perfil para organizar suas listas em um ambiente só seu.'
              : 'Acesse seu ambiente pessoal de listas de compras.'}
          </p>
        </header>

        <nav className="auth-tabs" aria-label="Modo de acesso">
          <Link
            to="/login"
            className={`auth-tab ${!isSignUp ? 'active' : ''}`}
            aria-current={!isSignUp ? 'page' : undefined}
            onClick={() => {
              setErrorMessage(null);
              setInfoMessage(null);
            }}
          >
            Entrar
          </Link>
          <Link
            to="/cadastro"
            className={`auth-tab ${isSignUp ? 'active' : ''}`}
            aria-current={isSignUp ? 'page' : undefined}
            onClick={() => {
              setErrorMessage(null);
              setInfoMessage(null);
            }}
          >
            Criar conta
          </Link>
        </nav>

        {pendingInviteNotice && (
          <div className="msg" role="status">
            Entre ou crie sua conta para aceitar o convite da lista compartilhada.
          </div>
        )}

        <form className="auth-page-form" onSubmit={handleSubmit}>
          {isSignUp && (
            <div className="auth-field">
              <label htmlFor="auth-name">Nome</label>
              <input
                id="auth-name"
                type="text"
                required
                maxLength={80}
                placeholder="Como você quer ser chamado"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
          )}

          <div className="auth-field">
            <label htmlFor="auth-email">E-mail</label>
            <input
              id="auth-email"
              type="email"
              required
              placeholder="voce@exemplo.com"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="auth-field">
            <div className="auth-field-head">
              <label htmlFor="auth-password">Senha</label>
              {!isSignUp && (
                <Link
                  to="/esqueci-senha"
                  className="auth-forgot-link"
                  onClick={() => {
                    setErrorMessage(null);
                    setInfoMessage(null);
                  }}
                >
                  Esqueci minha senha
                </Link>
              )}
            </div>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              placeholder="Mínimo de 6 caracteres"
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {isSignUp && (
            <div className="auth-field">
              <label htmlFor="auth-confirm-password">Confirmar senha</label>
              <input
                id="auth-confirm-password"
                type="password"
                required
                minLength={6}
                placeholder="Digite a senha novamente"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
          )}

          {errorMessage && (
            <div className="msg auth-feedback-err" role="alert">
              {errorMessage}
            </div>
          )}

          {infoMessage && (
            <div className="msg" role="status">
              {infoMessage}
            </div>
          )}

          <button type="submit" className="btn auth-submit" disabled={submitting}>
            {submitting
              ? isSignUp
                ? 'Criando conta…'
                : 'Entrando…'
              : isSignUp
                ? 'Criar conta'
                : 'Entrar'}
          </button>
        </form>

        <footer className="auth-page-footer">
          {isSignUp ? (
            <span>
              Já tem uma conta?{' '}
              <Link
                to="/login"
                className="auth-link"
                onClick={() => setErrorMessage(null)}
              >
                Entrar
              </Link>
            </span>
          ) : (
            <span>
              Ainda não tem conta?{' '}
              <Link
                to="/cadastro"
                className="auth-link"
                onClick={() => setErrorMessage(null)}
              >
                Criar conta
              </Link>
            </span>
          )}
        </footer>
      </div>
    </section>
  );
}
