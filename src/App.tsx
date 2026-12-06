import { useEffect, useState } from 'react';
import { AuthBar } from './components/AuthBar';
import { StepsIndicator } from './components/StepsIndicator';
import { useAuth } from './hooks/useAuth';
import { useShoppingLists } from './hooks/useShoppingLists';
import type { DraftItem, ViewName } from './types/shopping';
import { HomeView } from './views/HomeView';
import { ListDetailView } from './views/ListDetailView';
import { ListsView } from './views/ListsView';
import { ReviewView } from './views/ReviewView';
import { UploadView } from './views/UploadView';

export function App() {
  const {
    user,
    loading: authLoading,
    isSupabaseConfigured,
    signIn,
    signUp,
    signOut,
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
    migrateLocalToCloud,
    createEmptyList,
    createListsFromDraft,
    renameList,
    deleteList,
    addItemToList,
    updateItem,
    toggleItemChecked,
    deleteItem,
    uncheckAllItems,
  } = useShoppingLists(user?.id ?? null);

  const [view, setView] = useState<ViewName>('home');
  const [activeListId, setActiveListId] = useState<string | null>(null);
  const [focusQuickAdd, setFocusQuickAdd] = useState(false);
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [draftSource, setDraftSource] = useState('');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  const activeList = lists.find((list) => list.id === activeListId) ?? null;

  // Se o usuário sair ou trocar de conta enquanto vê uma lista que não existe mais, volta para listas
  useEffect(() => {
    if (view === 'list' && !activeList && !syncLoading) {
      setView('listas');
    }
  }, [view, activeList, syncLoading]);

  const handleOpenList = (listId: string, focusAdd = false) => {
    setActiveListId(listId);
    setFocusQuickAdd(focusAdd);
    setView('list');
  };

  const handleCreateEmptyList = (name: string) => {
    const created = createEmptyList(name);
    handleOpenList(created.id, true);
  };

  const handleExtracted = (items: DraftItem[], sourceName: string) => {
    setDraftItems(items);
    setDraftSource(sourceName);
    setView('review');
  };

  const handleConfirmDraft = () => {
    const createdLists = createListsFromDraft(draftItems, draftSource);
    if (createdLists.length === 1) {
      handleOpenList(createdLists[0].id, false);
    } else if (createdLists.length > 1) {
      setView('listas');
    }
  };

  return (
    <main>
      <AuthBar
        user={user}
        authLoading={authLoading}
        isSupabaseConfigured={isSupabaseConfigured}
        isOnline={isOnline}
        syncLoading={syncLoading}
        isSyncing={isSyncing}
        pendingSyncCount={pendingSyncCount}
        syncError={syncError}
        localPendingCount={localPendingCount}
        onSignIn={signIn}
        onSignUp={signUp}
        onSignOut={signOut}
        onMigrateLocal={migrateLocalToCloud}
        onRetrySync={reloadFromCloud}
      />

      <StepsIndicator currentView={view} />

      {view === 'home' && <HomeView lists={lists} onNavigate={setView} />}

      {view === 'listas' && (
        <ListsView
          lists={lists}
          onBackHome={() => setView('home')}
          onOpenList={(id) => handleOpenList(id, false)}
          onCreateList={handleCreateEmptyList}
          onRenameList={renameList}
          onDeleteList={deleteList}
        />
      )}

      {view === 'upload' && (
        <UploadView
          onBackHome={() => setView('home')}
          onExtracted={handleExtracted}
        />
      )}

      {view === 'review' && (
        <ReviewView
          draftItems={draftItems}
          sourceName={draftSource}
          onChangeDraft={setDraftItems}
          onBackUpload={() => setView('upload')}
          onConfirm={handleConfirmDraft}
        />
      )}

      {view === 'list' && activeList && (
        <ListDetailView
          list={activeList}
          focusQuickAdd={focusQuickAdd}
          onBackLists={() => setView('listas')}
          onGoUpload={() => setView('upload')}
          onAddItem={(name) => addItemToList(activeList.id, name)}
          onToggleItem={(itemId) => toggleItemChecked(activeList.id, itemId)}
          onUpdateItem={(itemId, patch) => updateItem(activeList.id, itemId, patch)}
          onDeleteItem={(itemId) => deleteItem(activeList.id, itemId)}
          onUncheckAll={() => uncheckAllItems(activeList.id)}
        />
      )}
    </main>
  );
}

export default App;
