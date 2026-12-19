// 获取 DOM 元素
const fileInput = document.getElementById('fileInput');
const urlInput = document.getElementById('urlInput');
const loadUrlBtn = document.getElementById('loadUrlBtn');
const contentDiv = document.getElementById('content');
const emptyState = document.getElementById('emptyState');
const pageHeader = document.getElementById('pageHeader');
const historyToggle = document.getElementById('historyToggle');
const historyPanel = document.getElementById('historyPanel');
const historyClose = document.getElementById('historyClose');
const historyList = document.getElementById('historyList');
const historyStatus = document.getElementById('historyStatus');
const historyResize = document.getElementById('historyResize');
const historyContextMenu = document.getElementById('historyContextMenu');
const historyRename = document.getElementById('historyRename');
const historyRenameDialog = document.getElementById('historyRenameDialog');
const historyRenameForm = document.getElementById('historyRenameForm');
const historyRenameInput = document.getElementById('historyRenameInput');
const historyRenameError = document.getElementById('historyRenameError');
const historyRenameCancel = document.getElementById('historyRenameCancel');
const historyRenameSave = document.getElementById('historyRenameSave');
let contextHistoryItem = null;
let renamingHistoryId = null;
let savingHistoryName = false;

// IndexedDB 保存文件原文与本地目录句柄，容量由浏览器管理。
const HISTORY_DB_NAME = 'universal-preview-history';
const HISTORY_DB_VERSION = 2;
const HISTORY_STORE_NAME = 'files';
const WORKSPACE_STORE_NAME = 'workspace';
const SAVED_DIRECTORY_ID = 'last-directory';
let historyDbPromise;
let activeHistoryId = null;
let activeLocalKey = null;
let isViewingHistoryRecord = false;
const cacheSection = document.getElementById('cacheSection');
const cacheSectionToggle = document.getElementById('cacheSectionToggle');
const localSection = document.getElementById('localSection');
const localSectionToggle = document.getElementById('localSectionToggle');
const localSectionActions = document.getElementById('localSectionActions');
const localOpenFolderAction = document.getElementById('localOpenFolderAction');
const localRefreshAction = document.getElementById('localRefreshAction');
const localCloseAction = document.getElementById('localCloseAction');
const localEmptyState = document.getElementById('localEmptyState');
const openLocalFolderBtn = document.getElementById('openLocalFolderBtn');
const openLocalFileBtn = document.getElementById('openLocalFileBtn');
const restoreLocalFolderBtn = document.getElementById('restoreLocalFolderBtn');
const localStatusMsg = document.getElementById('localStatusMsg');
const localTreeWrap = document.getElementById('localTreeWrap');
const localRootHeader = document.getElementById('localRootHeader');
const localTree = document.getElementById('localTree');
const localTreeEmpty = document.getElementById('localTreeEmpty');
const goHomeButton = document.getElementById('goHome');
const notePreview = document.getElementById('notePreview');
const notePreviewTitle = document.getElementById('notePreviewTitle');
const notePreviewMeta = document.getElementById('notePreviewMeta');
const notePreviewContent = document.getElementById('notePreviewContent');
const noteEdit = document.getElementById('noteEdit');
const noteEditor = document.getElementById('noteEditor');
const noteTitle = document.getElementById('noteTitle');
const noteMetaType = document.getElementById('noteMetaType');
const noteSource = document.getElementById('noteSource');
const codeEditorTextarea = document.getElementById('codeEditorTextarea');
const noteSave = document.getElementById('noteSave');
const noteClose = document.getElementById('noteClose');
const noteSaveStatus = document.getElementById('noteSaveStatus');
const IGNORED_LOCAL_DIRS = new Set(['.git', 'node_modules', '.svn', '.hg', '.idea', '.vscode', 'dist', 'build', '__pycache__']);
let localRootHandle = null;
let localSingleEntries = [];
let savedDirectoryRecord = null;
let localWorkspaceInitialized = false;
const toast = document.getElementById('toast');
const toastIcon = document.getElementById('toastIcon');
const toastMessage = document.getElementById('toastMessage');
const settingsButton = document.getElementById('settingsButton');
const settingsDialog = document.getElementById('settingsDialog');
const settingsClose = document.getElementById('settingsClose');
const renameShortcutBox = document.getElementById('renameShortcutBox');
const renameShortcutEdit = document.getElementById('renameShortcutEdit');
const renameShortcutError = document.getElementById('renameShortcutError');
let toastTimer = null;
let toastHideTimer = null;
const noteLeaveDialog = document.getElementById('noteLeaveDialog');
const noteLeaveSave = document.getElementById('noteLeaveSave');
const noteLeaveDiscard = document.getElementById('noteLeaveDiscard');
const noteLeaveCancel = document.getElementById('noteLeaveCancel');
let previewingNote = null;
let activeNote = null;
let markdownEditor;
let editorReady;
let noteSnapshot = null;
let savingNote = false;
let noteViewVersion = 0;

function ensureNoteEditor() {
    if (!editorReady) {
        editorReady = new Promise((resolve, reject) => {
            try {
                markdownEditor = new Vditor('noteSource', {
                    cdn: 'https://cdn.jsdelivr.net/npm/vditor@4.0.1',
                    mode: 'ir',
                    theme: window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'classic',
                    cache: { enable: false },
                    toolbar: [],
                    toolbarConfig: { hide: true },
                    minHeight: 500,
                    placeholder: '开始记录，支持 Markdown…',
                    input: updateNoteStatus,
                    after: () => {
                        const input = noteSource.querySelector('.vditor-ir [contenteditable="true"]');
                        input.setAttribute('aria-label', 'Markdown 笔记内容');
                        input.setAttribute('role', 'textbox');
                        input.setAttribute('aria-multiline', 'true');
                        resolve();
                    }
                });
            } catch (error) {
                reject(error);
            }
        }).catch((error) => {
            editorReady = null;
            throw error;
        });
    }
    return editorReady;
}

function isEditingCodeFile() {
    return Boolean(activeNote && activeNote.kind === 'local-file' && !activeNote.isMarkdown);
}

function getCurrentEditorSource() {
    if (isEditingCodeFile()) return codeEditorTextarea.value;
    return markdownEditor ? markdownEditor.getValue() : '';
}

function hasUnsavedNote() {
    return Boolean(activeNote && noteSnapshot && (
        noteTitle.value !== noteSnapshot.title || getCurrentEditorSource() !== noteSnapshot.source
    ));
}

function showToast(message, options = {}) {
    const { type = 'success', duration = 2200 } = typeof options === 'number'
        ? { duration: options }
        : options;
    clearTimeout(toastTimer);
    clearTimeout(toastHideTimer);
    toast.classList.toggle('toast-info', type === 'info');
    toastIcon.textContent = type === 'info' ? '!' : '✓';
    toastMessage.textContent = message;
    toast.hidden = false;
    toast.classList.remove('show');
    // 强制重排以确保连续触发时过渡动画正常生效。
    void toast.offsetWidth;
    toast.classList.add('show');
    toastTimer = setTimeout(() => {
        toast.classList.remove('show');
        toastHideTimer = setTimeout(() => {
            toast.hidden = true;
        }, 200);
    }, duration);
}

function updateNoteStatus() {
    if (!activeNote || !noteSnapshot || savingNote) return;
    noteSaveStatus.textContent = hasUnsavedNote() ? '未保存' : (activeNote.updatedAt ? '编辑中' : '草稿');
}

function resizeCodeEditor() {
    if (codeEditorTextarea.hidden) return;
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    codeEditorTextarea.style.height = 'auto';
    codeEditorTextarea.style.height = `${Math.max(codeEditorTextarea.scrollHeight + 2, 0)}px`;
    window.scrollTo(scrollX, scrollY);
}

function closeNoteEditor() {
    noteViewVersion++;
    activeNote = null;
    noteSnapshot = null;
    noteTitle.readOnly = false;
    noteMetaType.textContent = 'Markdown';
    noteSource.hidden = false;
    codeEditorTextarea.hidden = true;
    codeEditorTextarea.disabled = false;
    codeEditorTextarea.value = '';
    codeEditorTextarea.style.height = '';
    noteClose.hidden = true;
    noteEditor.hidden = true;
}

function closeNotePreview() {
    previewingNote = null;
    notePreview.hidden = true;
    notePreviewTitle.textContent = '';
    notePreviewMeta.hidden = true;
    notePreviewMeta.textContent = '';
    notePreviewContent.replaceChildren();
}

function showHome() {
    closeNoteEditor();
    closeNotePreview();
    isViewingHistoryRecord = false;
    setActiveHistoryId(null);
    setActiveLocalKey(null);
    contentDiv.replaceChildren();
    contentDiv.classList.remove('show', 'code-mode');
    pageHeader.hidden = false;
    emptyState.hidden = false;
    resetScrollPosition();
}

function resetScrollPosition() {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    noteSource?.querySelectorAll('.vditor-ir, .vditor-reset').forEach((element) => {
        element.scrollTop = 0;
        element.scrollLeft = 0;
    });
}

function openNotePreview(record, { fromHistory = false } = {}) {
    try {
        const isLocal = record.kind === 'local-file';
        const isMd = !isLocal || Boolean(record.isMarkdown);
        const html = isMd ? marked.parse(record.source || '') : '';
        closeNoteEditor();
        hideEmptyState();
        pageHeader.hidden = true;
        contentDiv.classList.remove('show', 'code-mode');
        previewingNote = record;
        isViewingHistoryRecord = fromHistory;
        notePreviewTitle.textContent = isLocal
            ? (record.fileName || record.title || '未命名文件')
            : (record.editorTitle ?? record.title ?? '未命名笔记');
        if (isLocal) {
            notePreviewMeta.textContent = `本地文件 · ${record.relativePath || record.fileName}`;
            notePreviewMeta.hidden = false;
        } else {
            notePreviewMeta.textContent = '';
            notePreviewMeta.hidden = true;
        }
        if (isMd) {
            notePreviewContent.innerHTML = html;
            if (window.hljs) {
                notePreviewContent.querySelectorAll('pre code').forEach((code) => {
                    hljs.highlightElement(code);
                });
            }
            notePreview.hidden = false;
            enhanceRenderedLinks(notePreviewContent);
        } else {
            const extension = record.extension || getExtension(record.fileName || '');
            const language = FILE_LANGUAGES[extension] || '';
            const viewer = document.createElement('div');
            viewer.className = 'note-preview-code';
            const pre = document.createElement('pre');
            const code = document.createElement('code');
            if (language) code.className = `language-${language}`;
            code.textContent = formatCode(record.source || '', extension);
            pre.appendChild(code);
            viewer.appendChild(pre);
            notePreviewContent.replaceChildren(viewer);
            if (window.hljs) {
                hljs.highlightElement(code);
            }
            notePreview.hidden = false;
        }
        if (isLocal) {
            setActiveLocalKey(record.localKey);
        } else {
            setActiveHistoryId(record.id);
        }
        resetScrollPosition();
        return true;
    } catch (error) {
        showError('预览失败: ' + error.message);
        return false;
    }
}

async function openNote(record, { fromHistory = false } = {}) {
    const version = ++noteViewVersion;
    const isLocal = record.kind === 'local-file';
    const isCodeFile = isLocal && !record.isMarkdown;
    closeNotePreview();
    isViewingHistoryRecord = fromHistory;
    activeNote = null;
    noteSnapshot = null;
    hideEmptyState();
    pageHeader.hidden = true;
    contentDiv.classList.remove('show');
    noteEditor.hidden = false;
    noteTitle.readOnly = isLocal;
    const canClose = Boolean(fromHistory || record.updatedAt);
    noteClose.hidden = !canClose;
    noteClose.disabled = true;
    noteSave.disabled = true;

    if (isCodeFile) {
        const ext = record.extension || getExtension(record.fileName || '');
        noteMetaType.textContent = ext ? ext.toUpperCase() : 'TEXT';
        noteSource.hidden = true;
        codeEditorTextarea.hidden = false;
        codeEditorTextarea.disabled = false;
        activeNote = record;
        noteTitle.value = record.fileName || record.title;
        codeEditorTextarea.value = record.source || '';
        noteSnapshot = { title: noteTitle.value, source: codeEditorTextarea.value };
        setActiveLocalKey(record.localKey);
        noteSave.disabled = false;
        noteClose.disabled = false;
        updateNoteStatus();
        resizeCodeEditor();
        codeEditorTextarea.setSelectionRange(0, 0);
        codeEditorTextarea.scrollTop = 0;
        codeEditorTextarea.focus({ preventScroll: true });
        resetScrollPosition();
        return;
    }

    noteMetaType.textContent = 'Markdown';
    noteSource.hidden = false;
    codeEditorTextarea.hidden = true;
    noteSaveStatus.textContent = '正在加载编辑器…';
    resetScrollPosition();
    try {
        await ensureNoteEditor();
        if (version !== noteViewVersion) return;
        activeNote = record;
        noteTitle.value = isLocal
            ? (record.fileName || record.title)
            : (record.editorTitle ?? record.title);
        markdownEditor.setValue(record.source, true);
        // 使用编辑器规范化后的原文作比较，避免换行格式变化造成误报。
        noteSnapshot = { title: noteTitle.value, source: markdownEditor.getValue() };
        if (isLocal) {
            setActiveLocalKey(record.localKey);
        } else {
            setActiveHistoryId(record.source.trim() ? record.id : null);
        }
        noteSave.disabled = false;
        noteClose.disabled = false;
        updateNoteStatus();
        markdownEditor.focus();
        resetScrollPosition();
    } catch (error) {
        if (version === noteViewVersion) {
            isViewingHistoryRecord = false;
            noteSaveStatus.textContent = '编辑器加载失败，请刷新页面重试';
        }
    }
}

async function saveNote({ previewAfterSave = false } = {}) {
    if (!activeNote || savingNote) return false;
    const isLocal = activeNote.kind === 'local-file';
    const isCodeFile = isLocal && !activeNote.isMarkdown;
    const source = getCurrentEditorSource();

    if (isLocal) {
        savingNote = true;
        noteSave.disabled = true;
        noteClose.disabled = true;
        if (isCodeFile) codeEditorTextarea.disabled = true;
        else markdownEditor.disabled();
        noteSaveStatus.textContent = '保存中…';
        let savedRecord = null;
        try {
            const granted = await ensureHandlePermission(activeNote.fileHandle, 'readwrite');
            if (!granted) {
                noteSaveStatus.textContent = '未获得写入权限，无法保存';
                showToast('未获得写入权限，无法保存', { type: 'info' });
                return false;
            }
            const writable = await activeNote.fileHandle.createWritable();
            await writable.write(source);
            await writable.close();
            savedRecord = { ...activeNote, source, updatedAt: Date.now() };
            activeNote = savedRecord;
            noteSnapshot = { title: noteTitle.value, source };
            setActiveLocalKey(savedRecord.localKey);
            noteClose.hidden = false;
            noteSaveStatus.textContent = '编辑中';
            showToast('保存成功');
            return true;
        } catch (error) {
            noteSaveStatus.textContent = `保存失败：${error.message || '无法写入本地文件'}`;
            return false;
        } finally {
            savingNote = false;
            noteSave.disabled = false;
            noteClose.disabled = false;
            if (isCodeFile) codeEditorTextarea.disabled = false;
            else markdownEditor.enable();
            if (previewAfterSave && savedRecord && activeNote?.id === savedRecord.id) {
                openNotePreview(savedRecord, { fromHistory: true });
            }
        }
    }

    if (!source.trim()) {
        noteSaveStatus.textContent = '请输入笔记内容后保存';
        return false;
    }
    const now = new Date();
    const timestamp = [now.getMonth() + 1, now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()]
        .map((part) => String(part).padStart(2, '0')).join('');
    const title = noteTitle.value.trim() || `未命名笔记-${timestamp}`;
    const record = {
        ...activeNote,
        title,
        editorTitle: title,
        customTitle: title,
        source,
        updatedAt: Date.now()
    };
    savingNote = true;
    noteSave.disabled = true;
    noteClose.disabled = true;
    noteTitle.disabled = true;
    markdownEditor.disabled();
    noteSaveStatus.textContent = '保存中…';
    let savedRecord = null;
    try {
        await updateHistoryRecord(record.id, () => record);
        savedRecord = record;
        activeNote = record;
        noteTitle.value = title;
        noteSnapshot = { title, source };
        setActiveHistoryId(record.id);
        noteClose.hidden = false;
        noteSaveStatus.textContent = '编辑中';
        showToast('保存成功');
        if (!historyPanel.hidden) await refreshHistory();
        return true;
    } catch (error) {
        noteSaveStatus.textContent = '保存失败，请检查浏览器存储空间后重试';
        return false;
    } finally {
        savingNote = false;
        noteSave.disabled = false;
        noteClose.disabled = false;
        noteTitle.disabled = false;
        markdownEditor.enable();
        if (previewAfterSave && savedRecord && activeNote?.id === savedRecord.id) {
            openNotePreview(savedRecord, { fromHistory: true });
        }
    }
}

async function confirmLeaveNote() {
    if (savingNote || noteLeaveDialog.open) return false;
    if (!hasUnsavedNote()) return true;
    document.getElementById('noteLeaveStatus').textContent = '';
    noteLeaveDialog.returnValue = 'cancel';
    noteLeaveDialog.showModal();
    return new Promise((resolve) => {
        noteLeaveDialog.addEventListener('close', () => {
            resolve(['saved', 'discard'].includes(noteLeaveDialog.returnValue));
        }, { once: true });
    });
}

noteLeaveCancel.addEventListener('click', () => noteLeaveDialog.close('cancel'));
noteLeaveDiscard.addEventListener('click', () => noteLeaveDialog.close('discard'));
noteLeaveSave.addEventListener('click', async () => {
    noteLeaveSave.disabled = noteLeaveDiscard.disabled = noteLeaveCancel.disabled = true;
    const saved = await saveNote();
    noteLeaveSave.disabled = noteLeaveDiscard.disabled = noteLeaveCancel.disabled = false;
    if (saved) noteLeaveDialog.close('saved');
    else document.getElementById('noteLeaveStatus').textContent = noteSaveStatus.textContent;
});
noteLeaveDialog.addEventListener('cancel', (event) => {
    if (savingNote) event.preventDefault();
});

goHomeButton.addEventListener('click', async () => {
    if (savingNote) return;
    if (!await confirmLeaveNote()) return;
    showHome();
    if (window.innerWidth <= 600) setHistoryOpen(false);
});

noteEdit.addEventListener('click', async () => {
    if (!previewingNote || savingNote) return;
    const record = previewingNote;
    const fromHistory = isViewingHistoryRecord;
    await openNote(record, { fromHistory });
});

noteClose.addEventListener('click', async () => {
    if (!activeNote || savingNote) return;
    if (!await confirmLeaveNote()) return;
    const record = activeNote;
    if (record) openNotePreview(record, { fromHistory: true });
});

document.getElementById('newNote').addEventListener('click', async () => {
    if (activeNote && !hasUnsavedNote() && !markdownEditor.getValue().trim()) {
        if (window.innerWidth <= 600) setHistoryOpen(false);
        markdownEditor.focus();
        return;
    }
    if (!await confirmLeaveNote()) return;
    const now = Date.now();
    await openNote({
        id: `note:${now}:${Math.random().toString(36).slice(2)}`,
        kind: 'note', title: '', source: '',
        fileName: '笔记.md', mimeType: 'text/markdown', createdAt: now, readAt: now
    });
    if (window.innerWidth <= 600) setHistoryOpen(false);
});
noteTitle.addEventListener('input', updateNoteStatus);
noteSource.addEventListener('input', updateNoteStatus);
codeEditorTextarea.addEventListener('input', () => {
    resizeCodeEditor();
    updateNoteStatus();
});
codeEditorTextarea.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    event.preventDefault();
    const start = codeEditorTextarea.selectionStart;
    const end = codeEditorTextarea.selectionEnd;
    codeEditorTextarea.setRangeText('    ', start, end, 'end');
    resizeCodeEditor();
    updateNoteStatus();
});
window.addEventListener('resize', () => {
    if (isEditingCodeFile()) resizeCodeEditor();
});
noteSave.addEventListener('click', () => void saveNote({ previewAfterSave: true }));
document.addEventListener('keydown', (event) => {
    if (activeNote && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (!noteLeaveDialog.open) void saveNote({ previewAfterSave: true });
    }
});
window.addEventListener('beforeunload', (event) => {
    if (!hasUnsavedNote()) return;
    event.preventDefault();
    event.returnValue = '';
});

function openHistoryDb() {
    if (!historyDbPromise) {
        historyDbPromise = new Promise((resolve, reject) => {
            const request = indexedDB.open(HISTORY_DB_NAME, HISTORY_DB_VERSION);
            request.onupgradeneeded = () => {
                const db = request.result;
                if (!db.objectStoreNames.contains(HISTORY_STORE_NAME)) {
                    db.createObjectStore(HISTORY_STORE_NAME, { keyPath: 'id' });
                }
                if (!db.objectStoreNames.contains(WORKSPACE_STORE_NAME)) {
                    db.createObjectStore(WORKSPACE_STORE_NAME, { keyPath: 'id' });
                }
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }
    return historyDbPromise;
}

async function getWorkspaceRecord(id) {
    const db = await openHistoryDb();
    return new Promise((resolve, reject) => {
        const request = db.transaction(WORKSPACE_STORE_NAME, 'readonly')
            .objectStore(WORKSPACE_STORE_NAME).get(id);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function putWorkspaceRecord(record) {
    const db = await openHistoryDb();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(WORKSPACE_STORE_NAME, 'readwrite');
        transaction.objectStore(WORKSPACE_STORE_NAME).put(record);
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });
}

async function deleteWorkspaceRecord(id) {
    const db = await openHistoryDb();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(WORKSPACE_STORE_NAME, 'readwrite');
        transaction.objectStore(WORKSPACE_STORE_NAME).delete(id);
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });
}

async function getHistoryRecord(id) {
    const db = await openHistoryDb();
    return new Promise((resolve, reject) => {
        const request = db.transaction(HISTORY_STORE_NAME, 'readonly')
            .objectStore(HISTORY_STORE_NAME).get(id);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function getHistoryRecords() {
    const db = await openHistoryDb();
    return new Promise((resolve, reject) => {
        const request = db.transaction(HISTORY_STORE_NAME, 'readonly')
            .objectStore(HISTORY_STORE_NAME).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// 在同一事务中读取并更新，避免重新打开文件时覆盖刚保存的自定义名称。
async function updateHistoryRecord(id, update) {
    const db = await openHistoryDb();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(HISTORY_STORE_NAME, 'readwrite');
        const store = transaction.objectStore(HISTORY_STORE_NAME);
        const request = store.get(id);
        request.onsuccess = () => {
            try {
                store.put(update(request.result));
            } catch (error) {
                transaction.abort();
                reject(error);
            }
        };
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });
}

async function deleteHistoryRecord(id) {
    const db = await openHistoryDb();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(HISTORY_STORE_NAME, 'readwrite');
        transaction.objectStore(HISTORY_STORE_NAME).delete(id);
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });
}

function setActiveHistoryId(id) {
    activeHistoryId = id;
    if (id !== null) setActiveLocalKey(null);
    historyList.querySelectorAll('.history-entry').forEach((item) => {
        const active = item.dataset.id === id;
        item.classList.toggle('active', active);
        const button = item.querySelector('.history-item');
        if (active) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
    });
}

function setActiveLocalKey(key) {
    activeLocalKey = key;
    if (key !== null) {
        activeHistoryId = null;
        historyList.querySelectorAll('.history-entry').forEach((item) => {
            item.classList.remove('active');
            item.querySelector('.history-item')?.removeAttribute('aria-current');
        });
    }
    localTree.querySelectorAll('.local-tree-node[data-key]').forEach((node) => {
        const active = node.dataset.key === key;
        node.classList.toggle('active', active);
        if (active) node.setAttribute('aria-current', 'true');
        else node.removeAttribute('aria-current');
    });
}

function setSectionExpanded(section, toggleBtn, expanded) {
    section.classList.toggle('collapsed', !expanded);
    toggleBtn.setAttribute('aria-expanded', String(expanded));
}

cacheSectionToggle.addEventListener('click', () => {
    setSectionExpanded(cacheSection, cacheSectionToggle, cacheSection.classList.contains('collapsed'));
});
localSectionToggle.addEventListener('click', () => {
    setSectionExpanded(localSection, localSectionToggle, localSection.classList.contains('collapsed'));
});

function showLocalStatus(message = '') {
    localStatusMsg.textContent = message;
    localStatusMsg.hidden = !message;
}

async function ensureHandlePermission(handle, mode = 'read') {
    if (!handle) return false;
    try {
        if (typeof handle.queryPermission === 'function') {
            if (await handle.queryPermission({ mode }) === 'granted') return true;
        } else {
            return true;
        }
        if (typeof handle.requestPermission === 'function') {
            return (await handle.requestPermission({ mode })) === 'granted';
        }
        return true;
    } catch (error) {
        return false;
    }
}

async function readDirectoryChildren(dirHandle, parentPath = '') {
    const dirs = [];
    const files = [];
    for await (const [name, handle] of dirHandle.entries()) {
        const relativePath = parentPath ? `${parentPath}/${name}` : name;
        if (handle.kind === 'directory') {
            if (IGNORED_LOCAL_DIRS.has(name) || name.startsWith('.')) continue;
            dirs.push({ kind: 'directory', name, relativePath, handle });
        } else if (handle.kind === 'file' && isSupportedFile(name)) {
            files.push({ kind: 'file', name, relativePath, key: relativePath, handle });
        }
    }
    const compareName = (a, b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true, sensitivity: 'base' });
    dirs.sort(compareName);
    files.sort(compareName);
    return [...dirs, ...files];
}

function createTreeIcon(kind) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.7');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('local-tree-icon');
    svg.innerHTML = kind === 'directory'
        ? '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>'
        : '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline>';
    return svg;
}

function renderLocalTreeEntries(entries, ul, depth = 0) {
    const fragment = document.createDocumentFragment();
    for (const entry of entries) {
        const li = document.createElement('li');
        li.setAttribute('role', 'treeitem');

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'local-tree-node';
        btn.style.setProperty('--depth', String(depth));
        btn.title = entry.relativePath || entry.name;

        const chevron = document.createElement('span');
        chevron.className = 'local-tree-chevron';
        chevron.setAttribute('aria-hidden', 'true');

        const icon = createTreeIcon(entry.kind);
        const label = document.createElement('span');
        label.className = 'local-tree-name';
        label.textContent = entry.name;

        btn.append(chevron, icon, label);
        li.appendChild(btn);

        if (entry.kind === 'directory') {
            chevron.textContent = '▸';
            li.setAttribute('aria-expanded', 'false');
            const childrenUl = document.createElement('ul');
            childrenUl.className = 'local-tree-children';
            childrenUl.setAttribute('role', 'group');
            childrenUl.hidden = true;
            li.appendChild(childrenUl);

            let loaded = false;
            btn.addEventListener('click', async () => {
                const expanding = childrenUl.hidden;
                if (expanding && !loaded) {
                    try {
                        const children = await readDirectoryChildren(entry.handle, entry.relativePath);
                        if (children.length) {
                            renderLocalTreeEntries(children, childrenUl, depth + 1);
                        } else {
                            const emptyLi = document.createElement('li');
                            emptyLi.className = 'history-status';
                            emptyLi.style.padding = `4px 8px 4px ${24 + (depth + 1) * 14}px`;
                            emptyLi.style.fontSize = '0.78rem';
                            emptyLi.textContent = '（空文件夹）';
                            childrenUl.appendChild(emptyLi);
                        }
                        loaded = true;
                    } catch (error) {
                        showToast('无法读取子目录', { type: 'info' });
                        return;
                    }
                }
                childrenUl.hidden = !expanding;
                chevron.textContent = expanding ? '▾' : '▸';
                li.setAttribute('aria-expanded', String(expanding));
            });
        } else {
            btn.dataset.key = entry.key;
            if (activeLocalKey === entry.key) {
                btn.classList.add('active');
                btn.setAttribute('aria-current', 'true');
            }
            btn.addEventListener('click', () => void openLocalWorkspaceFile(entry));
        }

        fragment.appendChild(li);
    }
    ul.replaceChildren(fragment);
}

function updateLocalEmptyUi() {
    const hasFolder = Boolean(localRootHandle);
    const hasSingle = localSingleEntries.length > 0;
    const hasWorkspace = hasFolder || hasSingle;
    localEmptyState.hidden = hasWorkspace;
    localTreeWrap.hidden = !hasWorkspace;
    localSectionActions.hidden = !hasWorkspace;
    localRefreshAction.hidden = !hasFolder;
    if (savedDirectoryRecord && !hasWorkspace) {
        restoreLocalFolderBtn.textContent = `恢复上次：${savedDirectoryRecord.name}`;
        restoreLocalFolderBtn.title = savedDirectoryRecord.name;
        restoreLocalFolderBtn.hidden = false;
    } else {
        restoreLocalFolderBtn.hidden = true;
    }
}

async function loadLocalDirectory(dirHandle, { persist = true } = {}) {
    localRootHandle = dirHandle;
    localSingleEntries = [];
    if (persist) {
        savedDirectoryRecord = { id: SAVED_DIRECTORY_ID, name: dirHandle.name, handle: dirHandle };
        try {
            await putWorkspaceRecord(savedDirectoryRecord);
        } catch (error) {
            // 某些环境可能不支持存储目录句柄，仍可正常使用当前目录。
        }
    }
    showLocalStatus('');
    updateLocalEmptyUi();
    localRootHeader.textContent = dirHandle.name;
    localRootHeader.title = dirHandle.name;
    localRootHeader.hidden = false;
    const entries = await readDirectoryChildren(dirHandle);
    localTree.replaceChildren();
    if (entries.length) {
        localTreeEmpty.hidden = true;
        renderLocalTreeEntries(entries, localTree, 0);
    } else {
        localTreeEmpty.hidden = false;
    }
}

function renderSingleLocalEntries() {
    localRootHeader.hidden = true;
    localTreeEmpty.hidden = true;
    updateLocalEmptyUi();
    renderLocalTreeEntries(localSingleEntries, localTree, 0);
}

async function openLocalWorkspaceFile(entry) {
    if (savingNote) return;
    if (previewingNote?.kind === 'local-file' && previewingNote.localKey === entry.key) {
        if (window.innerWidth <= 600) setHistoryOpen(false);
        return;
    }
    if (!await confirmLeaveNote()) return;
    try {
        const granted = await ensureHandlePermission(entry.handle, 'read');
        if (!granted) {
            showToast('未获得文件读取权限', { type: 'info' });
            return;
        }
        const file = await entry.handle.getFile();
        const source = await file.text();
        const extension = getExtension(entry.name);
        const record = {
            id: `local:${entry.key}`,
            localKey: entry.key,
            kind: 'local-file',
            title: entry.name,
            fileName: entry.name,
            relativePath: entry.relativePath || entry.name,
            extension,
            isMarkdown: MARKDOWN_EXTENSIONS.has(extension),
            source,
            fileHandle: entry.handle,
            updatedAt: file.lastModified || Date.now()
        };
        if (openNotePreview(record, { fromHistory: true }) && window.innerWidth <= 600) {
            setHistoryOpen(false);
        }
    } catch (error) {
        showToast(`无法打开文件：${error.message || '读取失败'}`, { type: 'info' });
    }
}

async function pickLocalFolder() {
    if (typeof window.showDirectoryPicker !== 'function') {
        showLocalStatus('当前浏览器不支持打开本地文件夹，请使用桌面端 Chrome 或 Edge，并通过 http://localhost 或 HTTPS 访问。');
        return;
    }
    try {
        const dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
        await loadLocalDirectory(dirHandle);
        setSectionExpanded(localSection, localSectionToggle, true);
    } catch (error) {
        if (error?.name !== 'AbortError') {
            showLocalStatus(`无法打开文件夹：${error.message || '请重试'}`);
        }
    }
}

async function pickLocalFiles() {
    if (typeof window.showOpenFilePicker !== 'function') {
        showLocalStatus('当前浏览器不支持直接编辑本地文件，请使用桌面端 Chrome 或 Edge，并通过 http://localhost 或 HTTPS 访问。');
        return;
    }
    try {
        const handles = await window.showOpenFilePicker({
            multiple: true,
            types: [{
                description: 'Markdown / 代码 / 纯文本文件',
                accept: {
                    'text/markdown': ['.md', '.markdown'],
                    'text/plain': ['.txt', '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.py', '.java', '.json', '.html', '.htm', '.xml', '.css', '.scss', '.less', '.yaml', '.yml', '.sh', '.ps1', '.sql', '.c', '.h', '.cpp', '.hpp', '.cs', '.go', '.rs', '.php', '.rb', '.swift', '.kt']
                }
            }]
        });
        if (!handles.length) return;
        localRootHandle = null;
        let firstEntry = null;
        for (const handle of handles) {
            const key = `single:${handle.name}`;
            let entry = localSingleEntries.find((item) => item.key === key);
            if (!entry) {
                entry = { kind: 'file', name: handle.name, relativePath: handle.name, key, handle };
                localSingleEntries.push(entry);
            } else {
                entry.handle = handle;
            }
            if (!firstEntry) firstEntry = entry;
        }
        showLocalStatus('');
        setSectionExpanded(localSection, localSectionToggle, true);
        renderSingleLocalEntries();
        if (firstEntry) await openLocalWorkspaceFile(firstEntry);
    } catch (error) {
        if (error?.name !== 'AbortError') {
            showLocalStatus(`无法打开文件：${error.message || '请重试'}`);
        }
    }
}

async function initLocalWorkspaceState() {
    if (localWorkspaceInitialized) return;
    localWorkspaceInitialized = true;
    const supported = typeof window.showDirectoryPicker === 'function' || typeof window.showOpenFilePicker === 'function';
    if (!supported) {
        showLocalStatus('当前环境不支持直接读写本地文件夹，请使用桌面端 Chrome / Edge 通过 http://localhost 或 HTTPS 访问。');
        return;
    }
    try {
        const record = await getWorkspaceRecord(SAVED_DIRECTORY_ID);
        if (record && record.handle) {
            savedDirectoryRecord = record;
            let granted = false;
            if (typeof record.handle.queryPermission === 'function') {
                granted = (await record.handle.queryPermission({ mode: 'readwrite' })) === 'granted'
                    || (await record.handle.queryPermission({ mode: 'read' })) === 'granted';
            }
            if (granted) {
                await loadLocalDirectory(record.handle, { persist: false });
            } else {
                updateLocalEmptyUi();
            }
        }
    } catch (error) {
        // 忽略无效的旧目录句柄。
    }
}

openLocalFolderBtn.addEventListener('click', () => void pickLocalFolder());
localOpenFolderAction.addEventListener('click', () => void pickLocalFolder());
openLocalFileBtn.addEventListener('click', () => void pickLocalFiles());
restoreLocalFolderBtn.addEventListener('click', async () => {
    if (!savedDirectoryRecord?.handle) return;
    const granted = await ensureHandlePermission(savedDirectoryRecord.handle, 'readwrite')
        || await ensureHandlePermission(savedDirectoryRecord.handle, 'read');
    if (!granted) {
        showLocalStatus('未获得文件夹访问权限，请重新点击恢复或重新选择文件夹。');
        return;
    }
    try {
        await loadLocalDirectory(savedDirectoryRecord.handle, { persist: false });
    } catch (error) {
        showLocalStatus('上次目录可能已移动或删除，请重新选择文件夹。');
        savedDirectoryRecord = null;
        try { await deleteWorkspaceRecord(SAVED_DIRECTORY_ID); } catch (e) {}
        updateLocalEmptyUi();
    }
});
localRefreshAction.addEventListener('click', async () => {
    if (!localRootHandle) return;
    try {
        await loadLocalDirectory(localRootHandle, { persist: false });
        showToast('目录已刷新', { type: 'info', duration: 1500 });
    } catch (error) {
        showToast('刷新目录失败', { type: 'info' });
    }
});
localCloseAction.addEventListener('click', async () => {
    if (savingNote) return;
    const viewingLocal = activeNote?.kind === 'local-file' || previewingNote?.kind === 'local-file';
    if (viewingLocal && !await confirmLeaveNote()) return;
    localRootHandle = null;
    localSingleEntries = [];
    savedDirectoryRecord = null;
    try { await deleteWorkspaceRecord(SAVED_DIRECTORY_ID); } catch (error) {}
    localTree.replaceChildren();
    localRootHeader.hidden = true;
    localTreeEmpty.hidden = true;
    showLocalStatus('');
    setActiveLocalKey(null);
    updateLocalEmptyUi();
    if (viewingLocal) showHome();
});

async function refreshHistory() {
    closeHistoryContextMenu();
    historyStatus.hidden = false;
    historyStatus.textContent = '正在读取历史记录...';
    try {
        const records = await getHistoryRecords();
        // 阅读历史按首次记录时间固定排序，重新打开只更新阅读时间，不改变位置。
        records.sort((a, b) =>
            (b.createdAt ?? b.readAt ?? 0) - (a.createdAt ?? a.readAt ?? 0)
            || String(a.id).localeCompare(String(b.id)));
        const items = document.createDocumentFragment();
        for (const record of records) {
            const item = document.createElement('li');
            item.className = 'history-entry';
            item.dataset.id = record.id;
            if (record.id === activeHistoryId) item.classList.add('active');

            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'history-item';
            button.title = record.title;
            button.setAttribute('aria-label', `打开 ${record.title}`);
            button.setAttribute('aria-haspopup', 'menu');
            button.setAttribute('aria-controls', 'historyContextMenu');
            if (record.id === activeHistoryId) button.setAttribute('aria-current', 'true');

            const title = document.createElement('span');
            title.className = 'history-title';
            title.textContent = record.title;

            const removeButton = document.createElement('button');
            removeButton.type = 'button';
            removeButton.className = 'history-delete';
            removeButton.textContent = '×';
            removeButton.title = '删除记录';
            removeButton.setAttribute('aria-label', `删除 ${record.title} 的历史记录`);

            const time = document.createElement('time');
            time.className = 'history-time';
            const modifiedAt = new Date(record.updatedAt ?? record.createdAt ?? record.readAt);
            if (Number.isFinite(modifiedAt.getTime())) {
                time.dateTime = modifiedAt.toISOString();
                time.textContent = `修改日期：${modifiedAt.toLocaleString('zh-CN', { hour12: false })}`;
            } else {
                time.textContent = '修改日期未知';
            }

            button.append(title, time);
            item.append(button, removeButton);
            items.appendChild(item);
        }
        historyList.replaceChildren(items);
        historyStatus.hidden = records.length > 0;
        if (!records.length) historyStatus.textContent = '暂无阅读记录';
    } catch (error) {
        historyStatus.textContent = '无法读取历史记录，请检查浏览器存储设置';
    }
}

async function saveRead(record) {
    try {
        const now = Date.now();
        await updateHistoryRecord(record.id, (previous) => {
            const createdAt = previous?.createdAt ?? previous?.readAt ?? record.createdAt ?? now;
            const contentChanged = Boolean(previous && previous.source !== record.source);
            const updatedAt = contentChanged
                ? now
                : (previous?.updatedAt ?? record.updatedAt ?? createdAt);
            return {
                ...record,
                title: previous?.customTitle ?? record.title,
                customTitle: previous?.customTitle ?? record.customTitle,
                createdAt,
                updatedAt,
                readAt: now
            };
        });
        if (!historyPanel.hidden) await refreshHistory();
    } catch (error) {
        historyStatus.hidden = false;
        historyStatus.textContent = '无法缓存文件，请检查浏览器可用存储空间';
    }
}

function setHistoryOpen(open) {
    if (!open) closeHistoryContextMenu();
    historyPanel.hidden = !open;
    historyToggle.setAttribute('aria-expanded', String(open));
    if (open) {
        void refreshHistory();
        void initLocalWorkspaceState();
    }
}

historyToggle.addEventListener('click', () => setHistoryOpen(historyPanel.hidden));
historyClose.addEventListener('click', () => {
    setHistoryOpen(false);
    historyToggle.focus();
});
historyList.addEventListener('click', async (event) => {
    const item = event.target.closest('.history-entry');
    if (!item) return;
    const deleting = Boolean(event.target.closest('.history-delete'));
    try {
        if (savingNote) return;
        if (deleting) {
            await deleteHistoryRecord(item.dataset.id);
            if (activeNote?.id === item.dataset.id || previewingNote?.id === item.dataset.id) {
                showHome();
            } else if (activeHistoryId === item.dataset.id) {
                isViewingHistoryRecord = false;
                setActiveHistoryId(null);
            }
            await refreshHistory();
            return;
        }
        if (previewingNote?.id === item.dataset.id) {
            if (window.innerWidth <= 600) setHistoryOpen(false);
            return;
        }
        if (!await confirmLeaveNote()) return;
        const record = await getHistoryRecord(item.dataset.id);
        if (!record) {
            await refreshHistory();
            return;
        }
        if (record.kind === 'note') {
            if (openNotePreview(record, { fromHistory: true }) && window.innerWidth <= 600) {
                setHistoryOpen(false);
            }
        } else if (renderFile(record.source, record.fileName, record.mimeType)) {
            isViewingHistoryRecord = true;
            setActiveHistoryId(record.id);
            await saveRead(record);
        }
    } catch (error) {
        historyStatus.hidden = false;
        historyStatus.textContent = deleting ? '无法删除这条历史记录' : '无法打开这条历史记录';
    }
});

function focusHistoryItem(id) {
    const item = Array.from(historyList.children).find((entry) => entry.dataset.id === id);
    (item?.querySelector('.history-item') || historyToggle).focus();
}

function closeHistoryContextMenu(restoreFocus = false) {
    const item = contextHistoryItem;
    historyContextMenu.hidden = true;
    item?.classList.remove('context-selected');
    item?.querySelector('.history-item').removeAttribute('aria-expanded');
    contextHistoryItem = null;
    if (restoreFocus && item?.isConnected) item.querySelector('.history-item').focus();
}

function openHistoryContextMenu(item, x, y) {
    closeHistoryContextMenu();
    contextHistoryItem = item;
    item.classList.add('context-selected');
    item.querySelector('.history-item').setAttribute('aria-expanded', 'true');
    historyContextMenu.hidden = false;
    const bounds = historyContextMenu.getBoundingClientRect();
    historyContextMenu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - bounds.width - 8))}px`;
    historyContextMenu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - bounds.height - 8))}px`;
    historyRename.focus();
}

historyList.addEventListener('contextmenu', (event) => {
    const item = event.target.closest('.history-entry');
    if (!item) return;
    event.preventDefault();
    openHistoryContextMenu(item, event.clientX, event.clientY);
});

historyList.addEventListener('keydown', (event) => {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
    const item = event.target.closest('.history-entry');
    if (!item) return;
    event.preventDefault();
    const bounds = item.getBoundingClientRect();
    openHistoryContextMenu(item, bounds.left + 12, bounds.bottom);
});

historyRename.addEventListener('click', () => {
    if (!contextHistoryItem) return;
    renamingHistoryId = contextHistoryItem.dataset.id;
    historyRenameInput.value = contextHistoryItem.querySelector('.history-title').textContent;
    closeHistoryContextMenu();
    historyRenameError.hidden = true;
    historyRenameInput.removeAttribute('aria-invalid');
    historyRenameDialog.showModal();
    historyRenameInput.focus();
    historyRenameInput.select();
});

document.addEventListener('pointerdown', (event) => {
    if (!historyContextMenu.contains(event.target)) closeHistoryContextMenu();
});
document.addEventListener('keydown', (event) => {
    if (historyContextMenu.hidden) return;
    if (event.key === 'Escape' || event.key === 'Tab') {
        event.preventDefault();
        closeHistoryContextMenu(true);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        historyRename.focus();
    }
});
document.addEventListener('scroll', () => closeHistoryContextMenu(), true);
window.addEventListener('resize', () => closeHistoryContextMenu());
window.addEventListener('blur', () => closeHistoryContextMenu());

historyRenameCancel.addEventListener('click', () => historyRenameDialog.close());
historyRenameDialog.addEventListener('cancel', (event) => {
    if (savingHistoryName) event.preventDefault();
});
historyRenameDialog.addEventListener('close', () => {
    focusHistoryItem(renamingHistoryId);
    renamingHistoryId = null;
});
historyRenameInput.addEventListener('input', () => {
    historyRenameError.hidden = true;
    historyRenameInput.removeAttribute('aria-invalid');
});
async function renameHistoryRecord(id, title) {
    const now = Date.now();
    await updateHistoryRecord(id, (record) => {
        if (!record) throw new Error('这条历史记录已不存在，请取消后重新打开阅读历史');
        const renamed = { ...record, title, customTitle: title, updatedAt: now };
        if (record.kind === 'note') renamed.editorTitle = title;
        return renamed;
    });
    if (activeNote?.id === id) {
        activeNote = { ...activeNote, title, customTitle: title, editorTitle: title, updatedAt: now };
        noteTitle.value = title;
        noteSnapshot.title = title;
        updateNoteStatus();
    }
    if (previewingNote?.id === id) {
        previewingNote = { ...previewingNote, title, customTitle: title, editorTitle: title, updatedAt: now };
        notePreviewTitle.textContent = title;
    }
    if (!historyPanel.hidden) await refreshHistory();
}

historyRenameForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (savingHistoryName || !renamingHistoryId) return;
    const title = historyRenameInput.value.trim();
    if (!title) {
        historyRenameError.textContent = '请输入记录名称，不能只包含空格';
        historyRenameError.hidden = false;
        historyRenameInput.setAttribute('aria-invalid', 'true');
        historyRenameInput.focus();
        return;
    }
    savingHistoryName = true;
    historyRenameInput.disabled = true;
    historyRenameCancel.disabled = true;
    historyRenameSave.disabled = true;
    historyRenameSave.textContent = '保存中…';
    try {
        await renameHistoryRecord(renamingHistoryId, title);
        historyRenameDialog.close();
    } catch (error) {
        historyRenameError.textContent = `重命名失败：${error.message || '请检查浏览器存储设置后重试'}`;
        historyRenameError.hidden = false;
    } finally {
        savingHistoryName = false;
        historyRenameInput.disabled = false;
        historyRenameCancel.disabled = false;
        historyRenameSave.disabled = false;
        historyRenameSave.textContent = '保存';
    }
});

// 设置弹窗与自定义快捷键（支持选中文本直接重命名当前文件）。
const SHORTCUTS_STORAGE_KEY = 'universal-preview-shortcuts';
const DEFAULT_SHORTCUTS = {
    renameSelection: { ctrl: false, alt: true, shift: false, code: 'KeyN', key: 'N' }
};
const SHORTCUT_PUNCTUATION = {
    Minus: '-',
    Equal: '=',
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Slash: '/',
    Backquote: '`'
};
const MODIFIER_KEYS = new Set(['Control', 'Alt', 'Shift', 'Meta', 'OS']);

function isValidShortcut(value) {
    return Boolean(
        value
        && typeof value === 'object'
        && (value.ctrl || value.alt)
        && typeof value.key === 'string'
        && value.key.trim()
    );
}

function loadShortcuts() {
    try {
        const raw = localStorage.getItem(SHORTCUTS_STORAGE_KEY);
        if (!raw) return { renameSelection: { ...DEFAULT_SHORTCUTS.renameSelection } };
        const parsed = JSON.parse(raw);
        if (parsed && Object.hasOwn(parsed, 'renameSelection')) {
            if (parsed.renameSelection === null) return { renameSelection: null };
            if (isValidShortcut(parsed.renameSelection)) {
                return {
                    renameSelection: {
                        ctrl: Boolean(parsed.renameSelection.ctrl),
                        alt: Boolean(parsed.renameSelection.alt),
                        shift: Boolean(parsed.renameSelection.shift),
                        code: typeof parsed.renameSelection.code === 'string' ? parsed.renameSelection.code : '',
                        key: parsed.renameSelection.key
                    }
                };
            }
        }
    } catch (error) {
        // 隐私模式或数据损坏时回退至默认快捷键。
    }
    return { renameSelection: { ...DEFAULT_SHORTCUTS.renameSelection } };
}

function saveShortcuts() {
    try {
        localStorage.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify(shortcuts));
    } catch (error) {
        // 无法持久化时仍保留当前会话内的修改。
    }
}

function formatShortcut(shortcut) {
    if (!shortcut) return '未设置';
    return [
        shortcut.ctrl ? 'Ctrl' : '',
        shortcut.alt ? 'Alt' : '',
        shortcut.shift ? 'Shift' : '',
        shortcut.key
    ].filter(Boolean).join(' + ');
}

function extractShortcutKey(event) {
    if (MODIFIER_KEYS.has(event.key)) return null;
    if (event.key === 'Process' && !event.code) return null;
    const code = event.code || '';
    if (/^Key[A-Z]$/.test(code)) return { code, key: code.slice(3) };
    if (/^Digit[0-9]$/.test(code)) return { code, key: code.slice(5) };
    if (/^F([1-9]|1[0-2])$/.test(code)) return { code, key: code };
    if (code === 'Space' || event.key === ' ') return { code: 'Space', key: 'Space' };
    if (Object.hasOwn(SHORTCUT_PUNCTUATION, code)) {
        return { code, key: SHORTCUT_PUNCTUATION[code] };
    }
    if (!event.key || MODIFIER_KEYS.has(event.key)) return null;
    const key = event.key.length === 1 ? event.key.toUpperCase() : event.key;
    return { code, key };
}

function matchesShortcut(event, shortcut) {
    if (!shortcut || event.metaKey) return false;
    if (event.ctrlKey !== Boolean(shortcut.ctrl)) return false;
    if (event.altKey !== Boolean(shortcut.alt)) return false;
    if (event.shiftKey !== Boolean(shortcut.shift)) return false;
    if (shortcut.code && event.code) {
        return event.code === shortcut.code;
    }
    return Boolean(event.key) && event.key.toUpperCase() === shortcut.key.toUpperCase();
}

function getSelectedRenameText() {
    let text = window.getSelection()?.toString() || '';
    if (!text) {
        const active = document.activeElement;
        if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
            const start = active.selectionStart;
            const end = active.selectionEnd;
            if (typeof start === 'number' && typeof end === 'number' && start !== end) {
                text = active.value.slice(start, end);
            }
        }
    }
    return text.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

const shortcuts = loadShortcuts();
let recordingShortcut = false;

function renderShortcutBox() {
    const label = formatShortcut(shortcuts.renameSelection);
    renameShortcutBox.textContent = label;
    renameShortcutBox.classList.toggle('empty', !shortcuts.renameSelection);
    renameShortcutBox.classList.remove('recording', 'invalid');
    renameShortcutError.hidden = true;
    renameShortcutError.textContent = '';
}

function startShortcutRecording() {
    recordingShortcut = true;
    renameShortcutBox.textContent = '请输入快捷键…';
    renameShortcutBox.classList.remove('empty', 'invalid');
    renameShortcutBox.classList.add('recording');
    renameShortcutError.hidden = true;
    renameShortcutError.textContent = '';
    renameShortcutBox.focus();
}

function stopShortcutRecording() {
    recordingShortcut = false;
    renderShortcutBox();
}

renderShortcutBox();

settingsButton.addEventListener('click', () => {
    closeHistoryContextMenu();
    renderShortcutBox();
    settingsDialog.showModal();
});
settingsClose.addEventListener('click', () => settingsDialog.close());
settingsDialog.addEventListener('cancel', (event) => {
    if (recordingShortcut) {
        event.preventDefault();
        stopShortcutRecording();
    }
});
settingsDialog.addEventListener('close', () => {
    stopShortcutRecording();
    settingsButton.focus();
});
settingsDialog.addEventListener('click', (event) => {
    if (event.target === settingsDialog) settingsDialog.close();
});

renameShortcutEdit.addEventListener('pointerdown', (event) => {
    // 阻止点击编辑按钮时先触发输入框失焦取消录制。
    event.preventDefault();
});
renameShortcutEdit.addEventListener('click', () => startShortcutRecording());
renameShortcutBox.addEventListener('click', () => startShortcutRecording());
renameShortcutBox.addEventListener('blur', () => {
    if (recordingShortcut) stopShortcutRecording();
});
renameShortcutBox.addEventListener('keydown', (event) => {
    if (!recordingShortcut) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            startShortcutRecording();
        }
        return;
    }
    event.preventDefault();
    event.stopPropagation();

    if (event.key === 'Escape' && !event.ctrlKey && !event.altKey) {
        stopShortcutRecording();
        return;
    }
    if ((event.key === 'Backspace' || event.key === 'Delete')
        && !event.ctrlKey && !event.altKey && !event.shiftKey) {
        shortcuts.renameSelection = null;
        saveShortcuts();
        stopShortcutRecording();
        showToast('已清除快捷键', { type: 'info' });
        return;
    }
    if (MODIFIER_KEYS.has(event.key) || (event.key === 'Process' && !event.code)) {
        return;
    }
    if (!event.ctrlKey && !event.altKey) {
        renameShortcutBox.classList.add('invalid');
        renameShortcutError.textContent = '必须以 Ctrl 键或 Alt 键开头';
        renameShortcutError.hidden = false;
        return;
    }
    const extracted = extractShortcutKey(event);
    if (!extracted) return;
    shortcuts.renameSelection = {
        ctrl: event.ctrlKey,
        alt: event.altKey,
        shift: event.shiftKey,
        code: extracted.code,
        key: extracted.key
    };
    saveShortcuts();
    stopShortcutRecording();
    showToast('快捷键已更新');
});

document.addEventListener('keydown', async (event) => {
    if (recordingShortcut || settingsDialog.open || historyRenameDialog.open || noteLeaveDialog.open) return;
    if (savingHistoryName || savingNote) return;
    if (!matchesShortcut(event, shortcuts.renameSelection)) return;
    event.preventDefault();
    if (!activeHistoryId) {
        showToast('当前没有可重命名的文件', { type: 'info' });
        return;
    }
    const title = getSelectedRenameText();
    if (!title) {
        showToast('请先选中要设为文件名的文字', { type: 'info' });
        return;
    }
    savingHistoryName = true;
    try {
        await renameHistoryRecord(activeHistoryId, title);
        const shortTitle = title.length > 24 ? `${title.slice(0, 24)}…` : title;
        showToast(`已重命名为「${shortTitle}」`);
    } catch (error) {
        showToast('重命名失败，请重试', { type: 'info' });
    } finally {
        savingHistoryName = false;
    }
});

const HISTORY_WIDTH_KEY = 'universal-preview-history-width';
const HISTORY_MIN_WIDTH = 160;
const HISTORY_MAX_WIDTH = 560;

function clampHistoryWidth(width) {
    const toolbarWidth = window.innerWidth <= 600 ? 48 : 56;
    const workspaceWidth = window.innerWidth <= 600 ? 0 : 180;
    const maxWidth = Math.max(HISTORY_MIN_WIDTH, Math.min(HISTORY_MAX_WIDTH,
        window.innerWidth - toolbarWidth - workspaceWidth));
    historyResize.setAttribute('aria-valuemax', String(maxWidth));
    return Math.max(HISTORY_MIN_WIDTH, Math.min(maxWidth, width));
}

function setHistoryWidth(width) {
    const nextWidth = clampHistoryWidth(width);
    historyPanel.style.setProperty('--history-panel-width', `${nextWidth}px`);
    historyResize.setAttribute('aria-valuenow', String(nextWidth));
    return nextWidth;
}

try {
    const savedWidth = Number(localStorage.getItem(HISTORY_WIDTH_KEY));
    if (savedWidth > 0) setHistoryWidth(savedWidth);
} catch (error) {
    // 隐私模式可能禁止 localStorage；仍可在本次页面内调整宽度。
}

let historyResizeStart = null;
historyResize.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    historyResizeStart = { x: event.clientX, width: historyPanel.getBoundingClientRect().width };
    historyResize.setPointerCapture(event.pointerId);
    document.body.classList.add('resizing-history');
});
historyResize.addEventListener('pointermove', (event) => {
    if (!historyResizeStart) return;
    setHistoryWidth(historyResizeStart.width + event.clientX - historyResizeStart.x);
});
function finishHistoryResize() {
    if (!historyResizeStart) return;
    historyResizeStart = null;
    document.body.classList.remove('resizing-history');
    try {
        localStorage.setItem(HISTORY_WIDTH_KEY, historyPanel.getBoundingClientRect().width);
    } catch (error) {
        // 宽度偏好无法持久化时，本次页面的调整仍然有效。
    }
}
historyResize.addEventListener('pointerup', finishHistoryResize);
historyResize.addEventListener('pointercancel', finishHistoryResize);
historyResize.addEventListener('lostpointercapture', finishHistoryResize);
historyResize.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const change = event.key === 'ArrowRight' ? 16 : -16;
    setHistoryWidth(historyPanel.getBoundingClientRect().width + change);
    try {
        localStorage.setItem(HISTORY_WIDTH_KEY, historyPanel.getBoundingClientRect().width);
    } catch (error) {
        // 同上：不影响当前页面调整。
    }
});

function hideEmptyState() {
    if (emptyState) {
        emptyState.hidden = true;
    }
}

// 支持的文本文件扩展名及 highlight.js 语言名称。
// 空字符串表示纯文本，不进行语法高亮。
const FILE_LANGUAGES = {
    md: 'markdown', markdown: 'markdown', txt: '',
    js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript',
    ts: 'typescript', tsx: 'typescript',
    py: 'python', pyw: 'python', java: 'java',
    json: 'json', jsonc: 'json',
    html: 'xml', htm: 'xml', xml: 'xml', vue: 'xml', svelte: 'xml',
    css: 'css', scss: 'scss', less: 'less',
    yaml: 'yaml', yml: 'yaml',
    sh: 'bash', bash: 'bash', ps1: 'powershell',
    sql: 'sql', c: 'c', h: 'c', cpp: 'cpp', hpp: 'cpp',
    cs: 'csharp', go: 'go', rs: 'rust', php: 'php', rb: 'ruby',
    swift: 'swift', kt: 'kotlin', kts: 'kotlin'
};

const MARKDOWN_EXTENSIONS = new Set(['md', 'markdown']);

function getExtension(fileNameOrUrl) {
    const cleanName = fileNameOrUrl.split(/[?#]/, 1)[0];
    const fileName = cleanName.substring(cleanName.lastIndexOf('/') + 1);
    const dotIndex = fileName.lastIndexOf('.');
    return dotIndex > -1 ? fileName.substring(dotIndex + 1).toLowerCase() : '';
}

function getDisplayName(fileNameOrUrl) {
    const cleanName = fileNameOrUrl.split(/[?#]/, 1)[0];
    const fileName = cleanName.substring(cleanName.lastIndexOf('/') + 1);
    try {
        return decodeURIComponent(fileName) || '未命名文件';
    } catch (error) {
        return fileName || '未命名文件';
    }
}

function isSupportedFile(fileName, mimeType = '') {
    const extension = getExtension(fileName);
    return Object.hasOwn(FILE_LANGUAGES, extension) || mimeType.startsWith('text/');
}

// 初始化 marked 配置
marked.setOptions({
    gfm: true,              // 启用 GitHub Flavored Markdown
    breaks: true,           // 允许换行符转换为 <br>
    headerIds: true,        // 为标题添加 id
    mangle: false,          // 不转义内联 HTML
    sanitize: false,        // 不进行 HTML 净化（依赖 DOMPurify 或信任输入）
    smartLists: true,       // 使用更智能的列表行为
    smartypants: true,      // 使用智能标点
    xhtml: false            // 不强制 XHTML 合规
});

const IMAGE_URL_EXT_RE = /\.(png|jpe?g|gif|webp|svg|bmp|ico|avif|jfif|tiff?)$/i;

function isImageUrl(href) {
    const trimmed = (href || '').trim();
    if (!trimmed || trimmed.startsWith('#')) return false;
    if (/^data:image\//i.test(trimmed)) return true;
    try {
        const url = new URL(trimmed, window.location.href);
        if (!['http:', 'https:', 'blob:', 'file:'].includes(url.protocol)) return false;
        return IMAGE_URL_EXT_RE.test(url.pathname);
    } catch (error) {
        return false;
    }
}

function getContentInnerWidth(container) {
    if (!container) return 800;
    const style = window.getComputedStyle(container);
    const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    const width = container.clientWidth - padX;
    return width > 0 ? width : (container.parentElement?.clientWidth || 800);
}

function createImageLinkWidget(anchor, container) {
    const href = anchor.getAttribute('href') || '';
    const widget = document.createElement('span');
    widget.className = 'image-link-widget mode-image';

    const stage = document.createElement('span');
    stage.className = 'image-link-stage';

    const img = document.createElement('img');
    img.src = href;
    img.alt = anchor.textContent.trim() || '图片预览';
    img.loading = 'lazy';

    const controls = document.createElement('span');
    controls.className = 'image-link-controls';

    const widthSelect = document.createElement('select');
    widthSelect.className = 'image-width-select';
    widthSelect.setAttribute('aria-label', '图片宽度百分比');
    for (let pct = 10; pct <= 100; pct += 10) {
        const option = document.createElement('option');
        option.value = String(pct);
        option.textContent = `${pct}%`;
        widthSelect.appendChild(option);
    }
    widthSelect.value = '50';

    const divider = document.createElement('span');
    divider.className = 'image-controls-divider';
    divider.setAttribute('aria-hidden', 'true');

    const toLinkBtn = document.createElement('button');
    toLinkBtn.className = 'image-to-link-btn';
    toLinkBtn.type = 'button';
    toLinkBtn.title = '切换为文字链接';
    toLinkBtn.setAttribute('aria-label', '切换为文字链接');
    toLinkBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>';

    controls.append(widthSelect, divider, toLinkBtn);
    stage.append(img, controls);

    const textWrap = document.createElement('span');
    textWrap.className = 'image-link-text-wrap';

    const toImageBtn = document.createElement('button');
    toImageBtn.className = 'link-to-image-btn';
    toImageBtn.type = 'button';
    toImageBtn.title = '预览图片';
    toImageBtn.setAttribute('aria-label', '预览图片');
    toImageBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>';

    anchor.replaceWith(widget);
    textWrap.append(anchor, toImageBtn);
    widget.append(stage, textWrap);

    let customPercent = null;
    let loadFailed = false;

    function applySize() {
        if (customPercent !== null) {
            stage.style.width = `${customPercent}%`;
            widthSelect.value = String(customPercent);
            return;
        }
        if (img.naturalWidth > 0) {
            const contentWidth = getContentInnerWidth(container);
            if (img.naturalWidth < contentWidth * 0.5) {
                stage.style.width = `${img.naturalWidth}px`;
                const snapped = Math.max(10, Math.min(100, Math.round((img.naturalWidth / contentWidth) * 10) * 10));
                widthSelect.value = String(snapped);
            } else {
                stage.style.width = '50%';
                widthSelect.value = '50';
            }
        }
    }

    widthSelect.addEventListener('change', () => {
        const pct = Number(widthSelect.value);
        if (Number.isFinite(pct) && pct >= 10 && pct <= 100) {
            customPercent = pct;
            stage.style.width = `${pct}%`;
        }
    });

    img.addEventListener('load', () => {
        loadFailed = false;
        toImageBtn.title = '预览图片';
        toImageBtn.setAttribute('aria-label', '预览图片');
        applySize();
    });
    img.addEventListener('error', () => {
        loadFailed = true;
        widget.classList.remove('mode-image');
        widget.classList.add('mode-link');
        toImageBtn.title = '图片加载失败，点击重试预览';
        toImageBtn.setAttribute('aria-label', '图片加载失败，点击重试预览');
    });

    if (img.complete && img.naturalWidth > 0) {
        applySize();
    }

    toLinkBtn.addEventListener('click', () => {
        widget.classList.remove('mode-image');
        widget.classList.add('mode-link');
    });
    toImageBtn.addEventListener('click', () => {
        widget.classList.remove('mode-link');
        widget.classList.add('mode-image');
        toImageBtn.title = '预览图片';
        toImageBtn.setAttribute('aria-label', '预览图片');
        if (loadFailed) {
            loadFailed = false;
            img.src = href;
        } else if (customPercent !== null) {
            stage.style.width = `${customPercent}%`;
            widthSelect.value = String(customPercent);
        } else if (img.complete && img.naturalWidth > 0) {
            applySize();
        }
    });

    return widget;
}

function enhanceRenderedLinks(container) {
    if (!container) return;
    Array.from(container.querySelectorAll('a[href]')).forEach((anchor) => {
        if (anchor.closest('.image-link-widget') || anchor.querySelector('img')) return;
        const href = (anchor.getAttribute('href') || '').trim();
        if (!href || href.startsWith('#') || /^(mailto|javascript):/i.test(href)) return;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        if (isImageUrl(href)) {
            createImageLinkWidget(anchor, container);
        }
    });
}

/**
 * 渲染 Markdown 内容到页面
 * @param {string} markdown - Markdown 文本内容
 */
function renderMarkdown(markdown) {
    try {
        isViewingHistoryRecord = false;
        setActiveLocalKey(null);
        closeNoteEditor();
        closeNotePreview();
        hideEmptyState();
        contentDiv.classList.remove('code-mode');

        // 使用 marked.parse 将 Markdown 转换为 HTML
        const html = marked.parse(markdown);
        pageHeader.hidden = true;
        contentDiv.innerHTML = html;
        contentDiv.classList.add('show');
        enhanceRenderedLinks(contentDiv);

        // Markdown 内的围栏代码块也使用相同的语法高亮。
        if (window.hljs) {
            contentDiv.querySelectorAll('pre code').forEach((code) => {
                hljs.highlightElement(code);
            });
        }
        resetScrollPosition();
        return true;
    } catch (error) {
        showError('Markdown 解析失败: ' + error.message);
        return false;
    }
}

/**
 * 在不破坏代码语义的前提下整理显示内容。
 * JSON 会按两个空格缩进；其他代码只统一换行，保留原始缩进。
 */
function formatCode(source, extension) {
    const normalized = source.replace(/\r\n?/g, '\n');

    if (extension === 'json') {
        try {
            return JSON.stringify(JSON.parse(normalized), null, 2);
        } catch (error) {
            // 无效 JSON 仍按原文显示，避免用户无法阅读文件。
        }
    }

    return normalized;
}

/**
 * 以代码模式展示文件，使用 textContent 保留缩进并避免把代码当成 HTML。
 */
function renderCode(source, fileName, extension) {
    isViewingHistoryRecord = false;
    setActiveLocalKey(null);
    closeNoteEditor();
    closeNotePreview();
    hideEmptyState();
    pageHeader.hidden = true;

    const language = FILE_LANGUAGES[extension] || '';
    const viewer = document.createElement('section');
    viewer.className = 'code-viewer';

    const header = document.createElement('div');
    header.className = 'code-viewer-header';

    const name = document.createElement('span');
    name.className = 'code-file-name';
    name.textContent = fileName;

    const type = document.createElement('span');
    type.className = 'code-language';
    type.textContent = extension ? extension.toUpperCase() : 'TEXT';

    const pre = document.createElement('pre');
    const code = document.createElement('code');
    if (language) code.className = `language-${language}`;
    code.textContent = formatCode(source, extension);

    header.append(name, type);
    pre.appendChild(code);
    viewer.append(header, pre);
    contentDiv.replaceChildren(viewer);
    contentDiv.classList.add('show', 'code-mode');

    if (window.hljs) {
        hljs.highlightElement(code);
    }
    resetScrollPosition();
    return true;
}

function renderFile(source, fileName, mimeType = '') {
    const extension = getExtension(fileName);
    contentDiv.classList.remove('code-mode');

    if (MARKDOWN_EXTENSIONS.has(extension) || (!extension && mimeType.includes('markdown'))) {
        return renderMarkdown(source);
    } else {
        return renderCode(source, getDisplayName(fileName), extension);
    }
}

/**
 * 显示错误信息
 * @param {string} message - 错误信息
 */
function showError(message) {
    isViewingHistoryRecord = false;
    setActiveLocalKey(null);
    closeNoteEditor();
    closeNotePreview();
    hideEmptyState();
    pageHeader.hidden = false;
    setActiveHistoryId(null);

    const error = document.createElement('div');
    error.className = 'error-message';
    error.textContent = message;
    contentDiv.replaceChildren(error);
    contentDiv.classList.remove('code-mode');
    contentDiv.classList.add('show');
    resetScrollPosition();
}

/**
 * 显示加载状态
 */
function showLoading() {
    isViewingHistoryRecord = false;
    setActiveLocalKey(null);
    closeNoteEditor();
    closeNotePreview();
    hideEmptyState();
    setActiveHistoryId(null);

    contentDiv.innerHTML = '<div class="loading">正在加载...</div>';
    contentDiv.classList.remove('code-mode');
    contentDiv.classList.add('show');
    resetScrollPosition();
}

/**
 * 处理文件上传
 * @param {Event} event - 文件选择事件
 */
async function handleFileUpload(event) {
    const file = event.target.files[0];

    if (!file) {
        return;
    }
    if (!await confirmLeaveNote()) return;

    if (!isSupportedFile(file.name, file.type)) {
        showError('暂不支持该文件格式，请选择 Markdown、代码或纯文本文件');
        return;
    }

    showLoading();

    // 使用 FileReader 读取文件内容
    const reader = new FileReader();

    reader.onload = function(e) {
        openLocalFile(file, e.target.result);
    };

    reader.onerror = function() {
        showError('文件读取失败，请重试');
    };

    reader.readAsText(file);
}

async function openLocalFile(file, source) {
    if (!await confirmLeaveNote()) return;
    const id = `file:${file.name}:${file.size}:${file.lastModified}`;
    if (!renderFile(source, file.name, file.type)) return;
    setActiveHistoryId(id);
    void saveRead({
        id,
        title: file.name,
        fileName: file.name,
        mimeType: file.type,
        source
    });
}

/**
 * 从 URL 加载 Markdown 文件
 * @param {string} url - 文件的 URL
 */
async function loadFromUrl(url) {
    if (!await confirmLeaveNote()) return;
    if (!url.trim()) {
        showError('请输入有效的 URL');
        return;
    }

    // 简单的 URL 验证
    let finalUrl = url.trim();
    if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) {
        finalUrl = 'https://' + finalUrl;
    }

    showLoading();

    try {
        const response = await fetch(finalUrl, {
            method: 'GET',
            headers: {
                'Accept': 'text/plain, text/markdown, */*'
            }
        });

        if (!response.ok) {
            throw new Error(`HTTP 错误: ${response.status} ${response.statusText}`);
        }

        const content = await response.text();
        const contentType = response.headers.get('content-type') || '';
        if (!await confirmLeaveNote()) return;
        if (!renderFile(content, finalUrl, contentType)) return;
        const id = `url:${finalUrl}`;
        setActiveHistoryId(id);
        void saveRead({
            id,
            title: getDisplayName(finalUrl),
            fileName: finalUrl,
            mimeType: contentType,
            source: content
        });

        // 清空 URL 输入框
        if (urlInput) {
            urlInput.value = '';
        }
    } catch (error) {
        if (error.name === 'TypeError' && error.message.includes('Failed to fetch')) {
            showError('无法获取文件。可能是 URL 无效、文件不存在、目标服务器禁止跨域访问 (CORS)，或网络连接异常。');
        } else {
            showError('加载失败: ' + error.message);
        }
    }
}

/**
 * 处理 URL 加载按钮点击
 */
function handleUrlLoad() {
    if (!urlInput) return;

    const url = urlInput.value;
    loadFromUrl(url);
}

// 事件监听器
if (fileInput) {
    fileInput.addEventListener('change', handleFileUpload);
}

if (loadUrlBtn) {
    loadUrlBtn.addEventListener('click', handleUrlLoad);
}

// URL 输入框回车键支持
if (urlInput) {
    urlInput.addEventListener('keypress', function(event) {
        if (event.key === 'Enter') {
            handleUrlLoad();
        }
    });
}

// 拖拽上传支持 - 整个页面都可以拖拽
let dragCounter = 0;
let dragOverlay = null;

// 创建拖拽提示层
function createDragOverlay() {
    if (dragOverlay) return dragOverlay;
    
    dragOverlay = document.createElement('div');
    dragOverlay.id = 'drag-overlay';
    dragOverlay.innerHTML = `
        <div class="drag-overlay-content">
            <svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
                <line x1="12" y1="18" x2="12" y2="12"></line>
                <line x1="9" y1="15" x2="15" y2="15"></line>
            </svg>
            <h2>释放以打开文件</h2>
            <p>支持 Markdown、代码和纯文本格式</p>
        </div>
    `;
    document.body.appendChild(dragOverlay);
    return dragOverlay;
}

// 阻止默认行为
function preventDefault(event) {
    event.preventDefault();
    event.stopPropagation();
}

// 仅在拖入的是文件时显示提示；拖动网页文字或链接不触发。
function isFileDrag(event) {
    return Array.from(event.dataTransfer?.types || []).includes('Files');
}

// 处理文件
async function handleDropFile(file) {
    if (!await confirmLeaveNote()) return;
    if (!isSupportedFile(file.name, file.type)) {
        showError('暂不支持该文件格式，请选择 Markdown、代码或纯文本文件');
        return;
    }
    
    showLoading();
    
    const reader = new FileReader();
    reader.onload = function(e) {
        openLocalFile(file, e.target.result);
    };
    reader.onerror = function() {
        showError('文件读取失败，请重试');
    };
    reader.readAsText(file);
}

// 全局拖拽事件 - 整个页面
document.addEventListener('dragenter', function(event) {
    if (!isFileDrag(event)) return;

    preventDefault(event);
    dragCounter++;
    if (dragCounter === 1) {
        createDragOverlay().classList.add('show');
    }
});

document.addEventListener('dragover', function(event) {
    if (!isFileDrag(event)) return;

    preventDefault(event);
    event.dataTransfer.dropEffect = 'copy';
});

document.addEventListener('dragleave', function(event) {
    if (!isFileDrag(event)) return;

    preventDefault(event);
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0) {
        const overlay = document.getElementById('drag-overlay');
        if (overlay) overlay.classList.remove('show');
    }
});

document.addEventListener('drop', function(event) {
    if (!isFileDrag(event)) return;

    preventDefault(event);
    dragCounter = 0;
    const overlay = document.getElementById('drag-overlay');
    if (overlay) overlay.classList.remove('show');
    
    const files = event.dataTransfer.files;
    if (files.length > 0) {
        handleDropFile(files[0]);
    }
});

// 粘贴支持
document.addEventListener('paste', function(event) {
    // 在重命名输入框等可编辑区域中保留正常的粘贴行为。
    const target = event.target instanceof Element ? event.target : event.target?.parentElement;
    if (target?.closest('input, textarea, [contenteditable]:not([contenteditable="false"])')) return;
    // 打开已有历史缓存记录阅读时，禁止页面级粘贴（含文件与文本）覆盖当前内容。
    if (isViewingHistoryRecord) {
        event.preventDefault();
        return;
    }
    const clipboardData = event.clipboardData;
    if (!clipboardData) return;

    // 从资源管理器复制文件后粘贴时，优先按本地文件处理。
    const pastedFile = clipboardData.files[0]
        || Array.from(clipboardData.items)
            .find((item) => item.kind === 'file')
            ?.getAsFile();

    if (pastedFile) {
        event.preventDefault();
        handleDropFile(pastedFile);
        return;
    }

    // 保留直接粘贴 Markdown/纯文本内容的能力。
    for (const item of clipboardData.items) {
        if (item.kind === 'string'
            && (item.type === 'text/plain' || item.type === 'text/markdown')) {
            item.getAsString(async function(text) {
                if (text) {
                    if (isViewingHistoryRecord) return;
                    if (!await confirmLeaveNote()) return;
                    if (isViewingHistoryRecord) return;
                    if (!renderMarkdown(text)) return;
                    const title = `粘贴内容 ${new Date().toLocaleString('zh-CN')}`;
                    const id = `paste:${Date.now()}:${Math.random()}`;
                    setActiveHistoryId(id);
                    void saveRead({
                        id,
                        title,
                        fileName: '粘贴内容.md',
                        mimeType: 'text/markdown',
                        source: text
                    });
                }
            });
            event.preventDefault();
            break;
        }
    }
});

console.log('Markdown 与代码阅读器已加载 - 支持全局拖拽');
