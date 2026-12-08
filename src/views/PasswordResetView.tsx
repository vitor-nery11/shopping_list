import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { AuthResult } from '../hooks/useAuth';

interface PasswordResetViewProps {
  mode: 'request' | 'reset';
  isSupabaseConfigured: boolean;
  canResetWithSession: boolean;
  hasValidLocalResetToken: (token: string) => boolean;
  onRequestReset: (email: string) => Promise<AuthResult>;
  onUpdatePassword: (newPassword: string, localToken?: string) => Promise<AuthResult>;
  onCancelRecovery?: () => void;
}

export function PasswordResetView({
  mode,
  isSupabaseConfigured,
  canResetWithSession,
  hasValidLocalResetToken,
  onRequestReset,
  onUpdatePassword,
  onCancelRecovery,
}: PasswordResetViewProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const localToken = searchParams.get('token') || '';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [localResetPath, setLocalResetPath] = useState<string | null>(null);
  const [resetDone, setResetDone] = useState(false);

  const isRequestMode = mode === 'request';
  const canProceedReset = isSupabaseConfigured
    ? canResetWithSession
    : hasValidLocalResetToken(localToken);

  const handleRequestSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);
    setLocalResetPath(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) return;

    setSubmitting(true);
    try {
      const result = await onRequestReset(trimmedEmail);
      if (result.error) {
        setErrorMessage(result.error);
      } else {
        setInfoMessage(
          'Se existir uma conta com este e-mail, enviamos um link para redefinir sua senha. Verifique sua caixa de entrada e o spam.'
        );
        if (result.localResetPath) {
          setLocalResetPath(result.localResetPath);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    if (password.length < 6) {
      setErrorMessage('A senha precisa ter pelo menos 6 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('As senhas não coincidem. Verifique e tente novamente.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await onUpdatePassword(password, localToken);
      if (result.error) {
        setErrorMessage(result.error);
      } else {
        setPassword('');
        setConfirmPassword('');
        setResetDone(true);
        setInfoMessage('Senha atualizada com sucesso!');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (isRequestMode) {
    return (
      <section className="auth-page">
        <div className="auth-card">
          <header className="auth-page-header">
            <span className="home-eyebrow">Recuperação de acesso</span>
            <h1>Esqueci minha senha</h1>
            <p className="home-subtitle">
              Informe o e-mail da sua conta para receber um link de redefinição.
            </p>
          </header>

          <form className="auth-page-form" onSubmit={handleRequestSubmit}>
            <div className="auth-field">
              <label htmlFor="reset-email">E-mail</label>
              <input
                id="reset-email"
                type="email"
                required
                placeholder="voce@exemplo.com"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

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

            {localResetPath && (
              <div className="auth-reset-local">
                <span>Modo local (sem envio de e-mail):</span>
                <button
                  type="button"
                  className="btn line"
                  onClick={() => navigate(localResetPath)}
                >
                  Definir nova senha agora
                </button>
              </div>
            )}

            <button type="submit" className="btn auth-submit" disabled={submitting}>
              {submitting ? 'Enviando…' : 'Enviar link de recuperação'}
            </button>
          </form>

          <footer className="auth-page-footer">
            <Link to="/login" className="auth-link">
              ← Voltar para o login
            </Link>
          </footer>
        </div>
      </section>
    );
  }

  return (
    <section className="auth-page">
      <div className="auth-card">
        <header className="auth-page-header">
          <span className="home-eyebrow">Nova senha</span>
          <h1>Redefinir senha</h1>
          <p className="home-subtitle">
            Escolha uma nova senha para voltar a acessar suas listas.
          </p>
        </header>

        {resetDone ? (
          <div className="auth-page-form">
            <div className="msg" role="status">
              {infoMessage}
            </div>
            <button
              type="button"
              className="btn auth-submit"
              onClick={() =>
                navigate(isSupabaseConfigured ? '/' : '/login', { replace: true })
              }
            >
              {isSupabaseConfigured ? 'Ir para minhas listas' : 'Voltar para o login'}
            </button>
          </div>
        ) : !canProceedReset ? (
          <div className="auth-page-form">
            <div className="msg auth-feedback-err" role="alert">
              Link de recuperação inválido ou expirado. Solicite um novo link para
              redefinir sua senha.
            </div>
            <button
              type="button"
              className="btn auth-submit"
              onClick={() => navigate('/esqueci-senha', { replace: true })}
            >
              Solicitar novo link
            </button>
          </div>
        ) : (
          <form className="auth-page-form" onSubmit={handleResetSubmit}>
            <div className="auth-field">
              <label htmlFor="new-password">Nova senha</label>
              <input
                id="new-password"
                type="password"
                required
                minLength={6}
                placeholder="Mínimo de 6 caracteres"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <div className="auth-field">
              <label htmlFor="confirm-new-password">Confirmar nova senha</label>
              <input
                id="confirm-new-password"
                type="password"
                required
                minLength={6}
                placeholder="Digite a nova senha novamente"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            {errorMessage && (
              <div className="msg auth-feedback-err" role="alert">
                {errorMessage}
              </div>
            )}

            <button type="submit" className="btn auth-submit" disabled={submitting}>
              {submitting ? 'Salvando…' : 'Salvar nova senha'}
            </button>
          </form>
        )}

        <footer className="auth-page-footer">
          <Link
            to="/login"
            className="auth-link"
            onClick={() => {
              onCancelRecovery?.();
            }}
          >
            ← Voltar para o login
          </Link>
        </footer>
      </div>
    </section>
  );
}
