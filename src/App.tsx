import { startTransition, useEffect, useState } from 'react';
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { AuthBar } from './components/AuthBar';
import { StepsIndicator } from './components/StepsIndicator';
import { useAuth } from './hooks/useAuth';
import { useShoppingLists } from './hooks/useShoppingLists';
import {
  clearDraftSession,
  loadDraftSession,
  saveDraftSession,
} from './services/storage';
import type {
  DraftItem,
  ShoppingItem,
  ShoppingList,
  UserProfile,
  ViewName,
} from './types/shopping';
import { AuthView } from './views/AuthView';
import { HomeView } from './views/HomeView';
import { InviteView } from './views/InviteView';
import { ListDetailView } from './views/ListDetailView';
import { ListsView } from './views/ListsView';
import { PasswordResetView } from './views/PasswordResetView';
import { ReviewView } from './views/ReviewView';
import { UploadView } from './views/UploadView';

const PENDING_INVITE_KEY = 'lista-compras-pending-invite';

function getPendingInviteToken(): string | null {
  try {
    return sessionStorage.getItem(PENDING_INVITE_KEY)?.trim() || null;
  } catch {
    return null;
  }
}

function setPendingInviteToken(token: string | null): void {
  try {
    if (token) {
      sessionStorage.setItem(PENDING_INVITE_KEY, token.trim());
    } else {
      sessionStorage.removeItem(PENDING_INVITE_KEY);
    }
  } catch {
    // Ignora falhas de sessionStorage
  }
}

function pathnameToView(pathname: string): ViewName {
  if (
    pathname === '/login' ||
    pathname === '/cadastro' ||
    pathname === '/esqueci-senha' ||
    pathname === '/redefinir-senha'
  ) {
    return 'auth';
  }
  if (pathname.startsWith('/convite/')) return 'invite';
  if (pathname === '/enviar') return 'upload';
  if (pathname === '/revisar') return 'review';
  if (pathname === '/listas') return 'listas';
  if (pathname.startsWith('/listas/')) return 'list';
  return 'home';
}

function UnauthenticatedInviteRedirect({
  onCaptureToken,
}: {
  onCaptureToken: (token: string) => void;
}) {
  const { token = '' } = useParams<{ token: string }>();

  useEffect(() => {
    if (token.trim()) {
      onCaptureToken(token.trim());
    }
  }, [token, onCaptureToken]);

  return <Navigate to="/login" replace />;
}

interface ListDetailRouteProps {
  lists: ShoppingList[];
  currentUser: UserProfile;
  isOnline: boolean;
  loading: boolean;
  onBackLists: () => void;
  onGoUpload: () => void;
  onAddItem: (listId: string, name: string) => ShoppingItem | null;
  onToggleItem: (listId: string, itemId: string) => void;
  onUpdateItem: (listId: string, itemId: string, patch: Partial<ShoppingItem>) => void;
  onDeleteItem: (listId: string, itemId: string) => void;
  onUncheckAll: (listId: string) => void;
  onRemoveMember: (listId: string, memberUserId: string) => Promise<void>;
  onLeaveList: (listId: string) => Promise<void>;
  onEnsureSynced: () => Promise<boolean>;
}

function ListDetailRoute({
  lists,
  currentUser,
  isOnline,
  loading,
  onBackLists,
  onGoUpload,
  onAddItem,
  onToggleItem,
  onUpdateItem,
  onDeleteItem,
  onUncheckAll,
  onRemoveMember,
  onLeaveList,
  onEnsureSynced,
}: ListDetailRouteProps) {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const focusQuickAdd = Boolean(
    (location.state as { focusQuickAdd?: boolean } | null)?.focusQuickAdd
  );

  const activeList = lists.find((list) => list.id === id) ?? null;

  if (!activeList) {
    if (loading) {
      return (
        <section className="page-section" aria-busy="true" aria-label="Carregando lista">
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-card" />
          <div className="skeleton skeleton-row" />
          <div className="skeleton skeleton-row" />
        </section>
      );
    }

    return (
      <section className="page-section">
        <button className="btn ghost back" type="button" onClick={onBackLists}>
          ← Minhas listas
        </button>
        <div className="empty-card">
          <b>Lista não encontrada</b>
          <span>Ela pode ter sido apagada ou pertence a outra conta.</span>
          <button className="btn" type="button" onClick={onBackLists}>
            Ver minhas listas
          </button>
        </div>
      </section>
    );
  }

  return (
    <ListDetailView
      key={activeList.id}
      list={activeList}
      currentUser={currentUser}
      isOnline={isOnline}
      focusQuickAdd={focusQuickAdd}
      onBackLists={onBackLists}
      onGoUpload={onGoUpload}
      onAddItem={(name) => onAddItem(activeList.id, name)}
      onToggleItem={(itemId) => onToggleItem(activeList.id, itemId)}
      onUpdateItem={(itemId, patch) => onUpdateItem(activeList.id, itemId, patch)}
      onDeleteItem={(itemId) => onDeleteItem(activeList.id, itemId)}
      onUncheckAll={() => onUncheckAll(activeList.id)}
      onRemoveMember={(memberUserId) => onRemoveMember(activeList.id, memberUserId)}
      onLeaveList={() => onLeaveList(activeList.id)}
      onEnsureSynced={onEnsureSynced}
    />
  );
}

export function App() {
  const navigate = useNavigate();
  const location = useLocation();

  const {
    user,
    loading: authLoading,
    isSupabaseConfigured,
    passwordRecoveryMode,
    signIn,
    signUp,
    signOut,
    requestPasswordReset,
    updatePassword,
    clearPasswordRecovery,
    hasValidLocalResetToken,
  } = useAuth();

  const {
    lists,
    loading: syncLoading,
    isOnline,
    isSyncing,
    pendingSyncCount,
    syncError,
    localPendingCount,
    reloadFromCloud,
    syncPendingQueue,
    migrateLocalToCloud,
    createEmptyList,
    createListsFromDraft,
    renameList,
    deleteList,
    removeMemberFromList,
    addItemToList,
    updateItem,
    toggleItemChecked,
    deleteItem,
    uncheckAllItems,
  } = useShoppingLists(user, isSupabaseConfigured);

  const [draftSession, setDraftSession] = useState(() => loadDraftSession());
  const [pendingInvite, setPendingInvite] = useState<string | null>(() =>
    getPendingInviteToken()
  );
  const currentView = pathnameToView(location.pathname);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    saveDraftSession(draftSession);
  }, [draftSession]);

  const handleCaptureInviteToken = (token: string) => {
    setPendingInviteToken(token);
    setPendingInvite(token);
  };

  const handleAuthSuccess = () => {
    const token = pendingInvite || getPendingInviteToken();
    if (token) {
      navigate(`/convite/${token}`, { replace: true });
    } else {
      navigate('/', { replace: true });
    }
  };

  const handleSignOut = async () => {
    clearDraftSession();
    setDraftSession({ items: [], sourceName: '' });
    await signOut();
    navigate('/login', { replace: true });
  };

  const handleInviteAccepted = async (listId: string) => {
    setPendingInviteToken(null);
    setPendingInvite(null);
    await reloadFromCloud();
    navigate(`/listas/${listId}`, { replace: true });
  };

  const handleLeaveSharedList = async (listId: string) => {
    if (!user) return;
    await removeMemberFromList(listId, user.id);
    navigate('/listas', { replace: true });
  };

  const handleNavigateView = (view: ViewName) => {
    switch (view) {
      case 'home':
        navigate('/');
        break;
      case 'listas':
        navigate('/listas');
        break;
      case 'upload':
        navigate('/enviar');
        break;
      case 'review':
        navigate('/revisar');
        break;
      default:
        navigate('/');
    }
  };

  const handleOpenList = (listId: string, focusQuickAdd = false) => {
    navigate(`/listas/${listId}`, { state: { focusQuickAdd } });
  };

  const handleCreateEmptyList = (name: string) => {
    const created = createEmptyList(name);
    handleOpenList(created.id, true);
  };

  const handleExtracted = (items: DraftItem[], sourceName: string) => {
    setDraftSession({ items, sourceName });
    navigate('/revisar');
  };

  const handleConfirmDraft = () => {
    const createdLists = createListsFromDraft(
      draftSession.items,
      draftSession.sourceName
    );
    if (createdLists.length === 0) return;

    clearDraftSession();
    startTransition(() => {
      setDraftSession({ items: [], sourceName: '' });
      if (createdLists.length === 1) {
        navigate(`/listas/${createdLists[0].id}`, { replace: true });
      } else {
        navigate('/listas', { replace: true });
      }
    });
  };

  const handleBackFromReview = () => {
    clearDraftSession();
    startTransition(() => {
      setDraftSession({ items: [], sourceName: '' });
      navigate('/enviar');
    });
  };

  if (authLoading) {
    return (
      <main>
        <section className="auth-page" aria-busy="true" aria-label="Verificando sessão">
          <div className="auth-card">
            <div className="skeleton skeleton-title" />
            <div className="skeleton skeleton-row" />
            <div className="skeleton skeleton-row" />
          </div>
        </section>
      </main>
    );
  }

  if (passwordRecoveryMode || (user && location.pathname === '/redefinir-senha')) {
    return (
      <main>
        <PasswordResetView
          mode="reset"
          isSupabaseConfigured={isSupabaseConfigured}
          canResetWithSession={Boolean(user)}
          hasValidLocalResetToken={hasValidLocalResetToken}
          onRequestReset={requestPasswordReset}
          onUpdatePassword={updatePassword}
          onCancelRecovery={clearPasswordRecovery}
        />
      </main>
    );
  }

  if (!user) {
    return (
      <main>
        <Routes>
          <Route
            path="/login"
            element={
              <AuthView
                mode="signin"
                pendingInviteNotice={Boolean(pendingInvite)}
                onSuccess={handleAuthSuccess}
                onSignIn={signIn}
                onSignUp={signUp}
              />
            }
          />
          <Route
            path="/cadastro"
            element={
              <AuthView
                mode="signup"
                pendingInviteNotice={Boolean(pendingInvite)}
                onSuccess={handleAuthSuccess}
                onSignIn={signIn}
                onSignUp={signUp}
              />
            }
          />
          <Route
            path="/esqueci-senha"
            element={
              <PasswordResetView
                mode="request"
                isSupabaseConfigured={isSupabaseConfigured}
                canResetWithSession={false}
                hasValidLocalResetToken={hasValidLocalResetToken}
                onRequestReset={requestPasswordReset}
                onUpdatePassword={updatePassword}
              />
            }
          />
          <Route
            path="/redefinir-senha"
            element={
              <PasswordResetView
                mode="reset"
                isSupabaseConfigured={isSupabaseConfigured}
                canResetWithSession={false}
                hasValidLocalResetToken={hasValidLocalResetToken}
                onRequestReset={requestPasswordReset}
                onUpdatePassword={updatePassword}
              />
            }
          />
          <Route
            path="/convite/:token"
            element={
              <UnauthenticatedInviteRedirect onCaptureToken={handleCaptureInviteToken} />
            }
          />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </main>
    );
  }

  const showAuthBar = currentView === 'home' || currentView === 'listas';

  return (
    <main>
      {showAuthBar && (
        <AuthBar
          user={user}
          isSupabaseConfigured={isSupabaseConfigured}
          isOnline={isOnline}
          syncLoading={syncLoading}
          isSyncing={isSyncing}
          pendingSyncCount={pendingSyncCount}
          syncError={syncError}
          localPendingCount={localPendingCount}
          onSignOut={handleSignOut}
          onMigrateLocal={migrateLocalToCloud}
          onRetrySync={reloadFromCloud}
        />
      )}

      <StepsIndicator currentView={currentView} />

      <Routes>
        <Route
          path="/"
          element={
            <HomeView
              lists={lists}
              userName={user.fullName}
              onNavigate={handleNavigateView}
            />
          }
        />
        <Route
          path="/listas"
          element={
            <ListsView
              lists={lists}
              currentUserId={user.id}
              loading={syncLoading}
              onBackHome={() => navigate('/')}
              onGoUpload={() => navigate('/enviar')}
              onOpenList={(id) => handleOpenList(id, false)}
              onCreateList={handleCreateEmptyList}
              onRenameList={renameList}
              onDeleteList={deleteList}
              onLeaveList={handleLeaveSharedList}
            />
          }
        />
        <Route
          path="/listas/:id"
          element={
            <ListDetailRoute
              lists={lists}
              currentUser={user}
              isOnline={isOnline}
              loading={syncLoading}
              onBackLists={() => navigate('/listas')}
              onGoUpload={() => navigate('/enviar')}
              onAddItem={addItemToList}
              onToggleItem={toggleItemChecked}
              onUpdateItem={updateItem}
              onDeleteItem={deleteItem}
              onUncheckAll={uncheckAllItems}
              onRemoveMember={removeMemberFromList}
              onLeaveList={handleLeaveSharedList}
              onEnsureSynced={syncPendingQueue}
            />
          }
        />
        <Route
          path="/convite/:token"
          element={
            <InviteView
              currentUser={user}
              onAccepted={handleInviteAccepted}
              onGoLists={() => {
                setPendingInviteToken(null);
                setPendingInvite(null);
                navigate('/listas', { replace: true });
              }}
            />
          }
        />
        <Route
          path="/enviar"
          element={
            <UploadView onBackHome={() => navigate('/')} onExtracted={handleExtracted} />
          }
        />
        <Route
          path="/revisar"
          element={
            draftSession.items.length > 0 ? (
              <ReviewView
                draftItems={draftSession.items}
                sourceName={draftSession.sourceName}
                onChangeDraft={(items) => setDraftSession((prev) => ({ ...prev, items }))}
                onBackUpload={handleBackFromReview}
                onConfirm={handleConfirmDraft}
              />
            ) : (
              <Navigate to="/enviar" replace />
            )
          }
        />
        <Route
          path="/login"
          element={
            <Navigate to={pendingInvite ? `/convite/${pendingInvite}` : '/'} replace />
          }
        />
        <Route
          path="/cadastro"
          element={
            <Navigate to={pendingInvite ? `/convite/${pendingInvite}` : '/'} replace />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </main>
  );
}

export default App;
