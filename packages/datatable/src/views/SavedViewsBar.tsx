import {useState} from 'react';

import {useLabels} from '../i18n';
import {SavedViewsMenu} from './SavedViewsMenu';
import type {SavedViews} from './useSavedViews';
import {useViewDialogs} from './ViewDialogs';
import type {ViewTabAction} from './ViewTabMenu';
import {ViewTabs} from './ViewTabs';

interface SavedViewsBarProps {
  /** `null` when views are off, which renders nothing. */
  readonly views: SavedViews | null;
}

/** The tab strip, the saved views menu and the close and delete confirmations, wired to the views. */
export function SavedViewsBar({views}: Readonly<SavedViewsBarProps>) {
  return views && <ViewsBar views={views} />;
}

function ViewsBar({views}: Readonly<{readonly views: SavedViews}>) {
  const labels = useLabels();
  const {record, dispatch} = views;
  const [editingId, setEditingId] = useState<string | null>(null);
  const {requestClose, requestDelete, dialogs} = useViewDialogs({
    onClose: (id) => dispatch({type: 'close', id}),
    onRename: setEditingId,
    onRemove: views.remove,
  });

  const onMenuAction = (id: string, action: ViewTabAction) => {
    const tab = record.tabs.find((open) => open.id === id);
    if (!tab) return;
    switch (action) {
      case 'duplicate':
        dispatch({type: 'duplicate', id, copyName: labels.duplicateViewName(tab.name ?? labels.untitledView)});
        return;
      case 'setDefault':
      case 'unsetDefault':
        views.setDefault(id, action === 'setDefault');
        return;
      case 'reset':
        dispatch({type: 'reset', id});
        return;
      case 'close':
        requestClose(tab);
        return;
      case 'delete':
        requestDelete(tab);
    }
  };

  return (
    <>
      <ViewTabs
        tabs={record.tabs}
        activeId={record.activeId}
        defaultId={views.views.find(({isDefault}) => isDefault)?.id ?? null}
        status={views.status}
        editingId={editingId}
        onEditingChange={setEditingId}
        onActivate={(id) => dispatch({type: 'activate', id})}
        onNew={() => dispatch({type: 'openDraft'})}
        onRename={(id, name) => dispatch({type: 'rename', id, name})}
        onRetry={views.retry}
        onMenuAction={onMenuAction}
        onMove={(id, by) => dispatch({type: 'move', id, by})}
        end={
          <SavedViewsMenu
            views={views.views}
            tabs={record.tabs}
            onActivate={(id) => dispatch({type: 'activate', id})}
            onOpen={({id, name, state}) => dispatch({type: 'open', tab: {id, name, stored: true, state}})}
          />
        }
      />
      {dialogs}
    </>
  );
}
