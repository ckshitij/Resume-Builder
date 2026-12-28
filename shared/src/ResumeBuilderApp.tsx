import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AIConnectionStore, ImportedProfile } from './ai/types';
import { type AIConnection, recipient } from './ai/providers';
import { AIConnect } from './components/AIConnect';
import { FreeSignIn } from './components/FreeSignIn';
import { FreeAIStatus } from './components/FreeAIStatus';
import { AIUnlock } from './components/AIUnlock';
import { AssistantPanel } from './components/AssistantPanel';
import { ATSPanel } from './components/ATSPanel';
import { CustomizationPanel } from './components/CustomizationPanel';
import { Header } from './components/Header';
import { IconFolder, IconImport, IconLayers, IconPalette, IconShield, IconSparkles } from './components/Icons';
import { LinkedInGuide } from './components/LinkedInGuide';
import { ImportPanel } from './components/ImportPanel';
import { QuickStart } from './components/QuickStart';
import { PreviewPanel } from './components/PreviewPanel';
import { SectionEditor } from './components/SectionEditor';
import { SectionManager } from './components/SectionManager';
import { SavedResumesPanel } from './components/SavedResumesPanel';
import { SidebarTabs } from './components/Sidebar';
import { Toast } from './components/Toast';
import { useAIConnection } from './hooks/useAIConnection';
import { useFileDrop } from './hooks/useFileDrop';
import { useMediaQuery } from './hooks/useMediaQuery';
import { useProfileImport } from './hooks/useProfileImport';
import { type PreviousResume, useResumeEditor, type SaveEvent } from './hooks/useResumeEditor';
import type { JobPageReader } from './job/jobPage';
import type { ResumeRepository } from './storage/repository';
import type { Resume, ResumeData } from './types/resume';
import { atsScore, runATSChecks } from './utils/ats';
import { buildResumePrintHtml } from './utils/exportPrintHtml';
import { profileToResume } from './utils/importProfile';
import './App.css';
import './theme.css';

const QUICK_START_HIDDEN = 'quick-start-hidden';
const FREE_AI_HIDDEN = 'free-ai-start-hidden';

type SidebarTab = 'sections' | 'design' | 'ai' | 'import' | 'ats' | 'saved';
type MobileView = 'edit' | 'preview';

/** Where the layout becomes one column. Matches extension.css and App.css. */
const NARROW_EXTENSION = '(max-width: 999px)';
const NARROW_WEB = '(max-width: 1100px)';

const UNDO_MS = 12_000;

/** Shows LinkedIn next to the app, so the user can log in and save their profile. */
export interface LinkedInWindow {
  show: () => Promise<void>;
  close: () => Promise<void>;
}

interface ToastState {
  message: string;
  type: 'error' | 'success';
  undo?: PreviousResume;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export interface ResumeBuilderAppProps {
  repository: ResumeRepository;
  tagline?: string;
  showDocxExport?: boolean;
  exportPDF?: (data: ResumeData, html: string, filename: string) => Promise<void>;
  exportDOCX?: (data: ResumeData, filename: string) => Promise<void>;
  exportPdfSuccessMessage?: string;
  exportDocxSuccessMessage?: string;
  /** Enables the AI and Import tabs, using the service the user connects and stores here. */
  aiStore?: AIConnectionStore;
  /** Opens the sign-in for the free AI. Needs aiStore. */
  freeSignIn?: () => Promise<AIConnection>;
  /** Lets the user start from a job link. Needs aiStore. */
  readJobPage?: JobPageReader;
  /** Needs aiStore. Without it, LinkedIn opens in a normal tab. */
  linkedInWindow?: LinkedInWindow;
  /** Extension: full-tab layout with visible resume name */
  variant?: 'web' | 'extension';
}

export default function ResumeBuilderApp({
  repository,
  tagline = 'ATS-ready · Live preview',
  showDocxExport = true,
  exportPDF,
  exportDOCX,
  exportPdfSuccessMessage = 'PDF downloaded successfully',
  exportDocxSuccessMessage = 'DOCX downloaded successfully',
  aiStore,
  freeSignIn,
  readJobPage,
  linkedInWindow,
  variant = 'web',
}: ResumeBuilderAppProps) {
  const [toast, setToast] = useState<ToastState | null>(null);

  const handleSaved = useCallback((event: SaveEvent) => {
    setToast((current) => (event.auto && current?.undo ? current : {
      message: event.auto
        ? `"${event.title}" auto-saved`
        : `"${event.title}" saved successfully`,
      type: 'success',
    }));
  }, []);

  const editor = useResumeEditor({ repository, onSaved: handleSaved });
  const ai = useAIConnection(aiStore);
  const profileImport = useProfileImport(ai.connection);
  /** Shows the connect screen while the free AI stays on. */
  const [addingKey, setAddingKey] = useState(false);
  const [answers, setAnswers] = useState(0);
  /** The documentKey of the last imported resume, to suggest what to do with it next. */
  const [importedKey, setImportedKey] = useState<number | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string>('sec-personal');
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('sections');
  const [mobileView, setMobileView] = useState<MobileView>('edit');
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [exporting, setExporting] = useState<string | null>(null);
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [jobDescription, setJobDescription] = useState('');
  /** Counts jobs opened from the start card, so each one begins a new conversation. */
  const [jobKey, setJobKey] = useState(0);
  const [quickStart, setQuickStart] = useState(() => localStorage.getItem(QUICK_START_HIDDEN) === null);

  const [freeAIStart, setFreeAIStart] = useState(() => localStorage.getItem(FREE_AI_HIDDEN) === null);

  const atsChecks = useMemo(() => runATSChecks(editor.data), [editor.data]);
  const score = atsScore(atsChecks);

  const refreshResumes = useCallback(() => {
    repository.list().then(setResumes).catch(() => setResumes([]));
  }, [repository]);

  useEffect(() => {
    refreshResumes();
  }, [editor.saved, editor.resumeId, refreshResumes]);

  const handleDeletedResume = useCallback((id: string) => {
    setResumes((prev) => prev.filter((r) => r.id !== id));
    if (editor.resumeId === id) {
      editor.newResume();
      setActiveSectionId('sec-personal');
    }
    setToast({ message: 'Resume deleted', type: 'success' });
  }, [editor]);

  const closeGuide = useCallback(() => {
    setGuideOpen(false);
    void linkedInWindow?.close();
  }, [linkedInWindow]);

  const handleImport = async (profile: ImportedProfile) => {
    const name = profile.personalInfo.fullName;
    const imported = await editor.openAsNew(
      name ? `${name} (imported)` : 'Imported resume',
      profileToResume(profile, editor.data.customization),
    );
    if (!imported) {
      setToast({ message: 'Your current resume could not be saved, so nothing was imported.', type: 'error' });
      return;
    }
    closeGuide();
    setImportedKey(imported.openedKey);
    setActiveSectionId('sec-personal');
    setSidebarTab('sections');
    setToast({
      message: `Resume created: ${count(profile.experience.length, 'role', 'roles')}, ${count(profile.education.length, 'education entry', 'education entries')}, ${count(profile.skills.length, 'skill', 'skills')}`,
      type: 'success',
      undo: imported,
    });
  };

  // Waits for a running save, so the open resume is never saved twice or lost.
  useEffect(() => {
    if (!profileImport.profile || editor.saving) return;
    profileImport.clearProfile();
    void handleImport(profileImport.profile);
  });

  const importFiles = (files: File[]) => {
    // The Import tab shows any problem with the file.
    setSidebarTab('import');
    profileImport.readFiles(files);
  };

  const dropping = useFileDrop(Boolean(aiStore), importFiles);

  const showLinkedIn = () => {
    if (!linkedInWindow) {
      window.open('https://www.linkedin.com/in/me/', '_blank', 'noopener,noreferrer');
      return;
    }
    linkedInWindow.show().catch(() => setToast({ message: 'The LinkedIn window could not be opened.', type: 'error' }));
  };

  const continueWithLinkedIn = () => {
    setGuideOpen(true);
    showLinkedIn();
  };

  const undoImport = async (previous: PreviousResume) => {
    setToast(null);
    try {
      await editor.undoOpen(previous);
    } catch {
      setToast({ message: 'The imported resume could not be deleted. You can delete it in the Saved tab.', type: 'error' });
    }
    refreshResumes();
  };

  const handleCreateTailored = async (title: string, data: ResumeData) => {
    const created = await editor.openAsNew(title, data);
    if (created) setToast({ message: `Created "${title}"`, type: 'success' });
    return created !== null;
  };

  const handleJob = (text: string) => {
    setJobDescription(text);
    setJobKey((key) => key + 1);
    setSidebarTab('ai');
  };

  const hideQuickStart = () => {
    localStorage.setItem(QUICK_START_HIDDEN, '1');
    setQuickStart(false);
  };

  const hideFreeAIStart = () => {
    localStorage.setItem(FREE_AI_HIDDEN, '1');
    setFreeAIStart(false);
  };

  const connectFromStart = async (connection: AIConnection) => {
    await ai.connect(connection, null);
    setToast({ message: 'Free AI is on. Open a section and click Improve with AI.', type: 'success' });
  };

  const main = useRef<HTMLElement>(null);
  const narrow = useMediaQuery(variant === 'extension' ? NARROW_EXTENSION : NARROW_WEB);

  // Each section and tab starts at its top.
  useEffect(() => {
    main.current?.scrollTo({ top: 0 });
  }, [activeSectionId, sidebarTab]);

  const selectSection = (id: string) => {
    setActiveSectionId(id);
    // In a narrow window the editor is below the list, out of sight.
    if (narrow) requestAnimationFrame(() => main.current?.scrollIntoView({ block: 'start' }));
  };

  const handleExport = async (format: 'pdf' | 'docx') => {
    setExporting(format);
    try {
      const name = editor.data.personalInfo.fullName || editor.title || 'resume';
      if (format === 'pdf') {
        if (!exportPDF) throw new Error('PDF export is not configured');
        const html = buildResumePrintHtml(editor.data);
        await exportPDF(editor.data, html, name);
      } else {
        if (!exportDOCX) throw new Error('DOCX export is not available');
        await exportDOCX(editor.data, name);
      }
      setToast({
        message: format === 'pdf' ? exportPdfSuccessMessage : exportDocxSuccessMessage,
        type: 'success',
      });
    } catch (e) {
      setToast({ message: e instanceof Error ? e.message : 'Export failed', type: 'error' });
    } finally {
      setExporting(null);
    }
  };

  const dismissToast = useCallback(() => setToast(null), []);

  /** The start cards show only where the app opens, so they never push a section being edited down. */
  const starting = sidebarTab === 'sections' && activeSectionId === 'sec-personal';

  const justImported = importedKey === editor.documentKey;
  const withoutDescription = editor.data.experience.filter((e) => !e.description.trim()).length;
  const experienceSection = editor.data.sections.find((s) => s.type === 'experience');

  const startCards = starting && (
    <div className="start-cards">
      {aiStore && justImported && (
        <section className="ai-block free-ai free-ai-start" aria-label="Improve your import">
          <div className="suggest-head">
            <h3>Your profile is in. Now improve it with AI</h3>
            <button type="button" className="btn-text" onClick={() => setImportedKey(null)}>Not now</button>
          </div>
          <p className="panel-hint">
            {withoutDescription > 0
              ? `${count(withoutDescription, 'role has', 'roles have')} no description. Add rough notes there and AI turns them into bullet points.`
              : 'Improve everything at once, build it for a job, or open a section and click Improve with AI.'}
          </p>
          <div className="import-next">
            <button type="button" className="btn btn-accent" onClick={() => setSidebarTab('ai')}>Improve my whole resume</button>
            {withoutDescription > 0 && experienceSection && (
              <button type="button" className="btn btn-secondary" onClick={() => selectSection(experienceSection.id)}>Fill in my roles</button>
            )}
          </div>
        </section>
      )}
      {freeSignIn && freeAIStart && ai.ready && !ai.connection && !ai.locked && (
        <section className="ai-block free-ai free-ai-start" aria-label="Free AI">
          <div className="suggest-head">
            <h3>Write your resume with free AI</h3>
            <button type="button" className="btn-text" onClick={hideFreeAIStart}>Not now</button>
          </div>
          <p className="panel-hint">Turn your rough notes into polished text, get suggestions in each section, and build a version for any job.</p>
          <FreeSignIn onSignIn={freeSignIn} onConnect={connectFromStart} />
        </section>
      )}
      {aiStore && readJobPage && quickStart && !justImported && (
        <QuickStart
          readJobPage={readJobPage}
          onJob={handleJob}
          onContinueWithLinkedIn={continueWithLinkedIn}
          onDismiss={hideQuickStart}
        />
      )}
    </div>
  );

  const sidebarTabs = [
    { id: 'sections', label: 'Sections', icon: <IconLayers /> },
    { id: 'design', label: 'Design', icon: <IconPalette /> },
    ...(aiStore ? [
      { id: 'ai', label: 'AI', icon: <IconSparkles /> },
      { id: 'import', label: 'Import', icon: <IconImport /> },
    ] : []),
    { id: 'ats', label: 'ATS', icon: <IconShield /> },
    { id: 'saved', label: 'Saved', icon: <IconFolder /> },
  ];

  return (
    <div className={`app ${variant === 'extension' ? 'app-extension' : ''}`}>
      <Header
        title={editor.title}
        onTitleChange={editor.setTitle}
        saved={editor.saved}
        saving={editor.saving}
        onNew={editor.newResume}
        onSave={() => editor.save(false)}
        onExportPDF={() => handleExport('pdf')}
        onExportDOCX={showDocxExport && exportDOCX ? () => handleExport('docx') : undefined}
        exporting={exporting}
        tagline={tagline}
        showTitleLabel={variant === 'extension'}
      />

      {editor.error && <div className="error-banner">{editor.error}</div>}

      <div className="mobile-tabs">
        <button type="button" className={mobileView === 'edit' ? 'active' : ''} onClick={() => setMobileView('edit')}>Edit</button>
        <button type="button" className={mobileView === 'preview' ? 'active' : ''} onClick={() => setMobileView('preview')}>Preview</button>
      </div>

      <div className={`workspace ${previewExpanded ? 'preview-expanded' : 'preview-collapsed'}`}>
        {narrow && mobileView === 'edit' && startCards}
        <aside className={`sidebar-left ${mobileView === 'edit' ? '' : 'mobile-hidden'}`}>
          <SidebarTabs activeTab={sidebarTab} onTabChange={(id) => setSidebarTab(id as SidebarTab)} tabs={sidebarTabs} />

          <div className="sidebar-content">
            {sidebarTab === 'sections' && (
              <SectionManager
                sections={editor.data.sections}
                availableToAdd={editor.availableToAdd}
                onAdd={editor.addSection}
                onRemove={editor.removeSection}
                onReorder={editor.reorderSection}
                onMoveSection={editor.moveSection}
                onUpdate={editor.updateSection}
                activeSectionId={activeSectionId}
                onSelect={selectSection}
              />
            )}
            {sidebarTab === 'design' && (
              <CustomizationPanel
                customization={editor.data.customization}
                onChange={(patch) => editor.setData((prev) => ({
                  ...prev,
                  customization: { ...prev.customization, ...patch },
                }))}
              />
            )}
            {sidebarTab === 'ai' && ai.connection && (
              <div className="ai-block">
                <h3>How it works</h3>
                <ol className="ai-gaps">
                  <li>Open or import your resume.</li>
                  <li>Ask for improvements, or add a job link or description.</li>
                  <li>Review the draft and save it as a new resume.</li>
                  <li>Ask for changes, or tell it what's missing.</li>
                </ol>
                {ai.connection.provider === 'free' ? (
                  <FreeAIStatus
                    connection={ai.connection}
                    refreshKey={answers}
                    onUseOwnKey={() => setAddingKey(true)}
                    onSignOut={() => { setAddingKey(false); void ai.disconnect(); }}
                  />
                ) : (
                  <>
                    <p className="panel-hint">Connected to {recipient(ai.connection)}, using {ai.connection.model}.</p>
                    <button type="button" className="btn-text" onClick={() => void ai.disconnect()}>Disconnect and remove key</button>
                  </>
                )}
              </div>
            )}
            {aiStore && (
              // Kept mounted so pasted text survives a tab switch.
              <div hidden={sidebarTab !== 'import'}>
                <ImportPanel
                  source={profileImport}
                  connection={ai.connection}
                  onFiles={importFiles}
                  onContinueWithLinkedIn={continueWithLinkedIn}
                  showStatus={!guideOpen}
                />
              </div>
            )}
            {sidebarTab === 'ats' && <ATSPanel checks={atsChecks} />}
            {sidebarTab === 'saved' && (
              <SavedResumesPanel
                resumes={resumes}
                activeResumeId={editor.resumeId}
                repository={repository}
                title={editor.title}
                onTitleChange={editor.setTitle}
                onLoad={(r) => { editor.loadResume(r); setActiveSectionId('sec-personal'); }}
                onDeleted={handleDeletedResume}
                onError={(msg) => setToast({ message: msg, type: 'error' })}
              />
            )}
          </div>

          {sidebarTab !== 'ats' && (
            <div className="sidebar-ats-mini" onClick={() => setSidebarTab('ats')} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSidebarTab('ats')}>
              <IconShield />
              <span>ATS Score</span>
              <strong className={score >= 80 ? 'good' : score >= 50 ? 'warn' : 'bad'}>{score}%</strong>
            </div>
          )}
        </aside>

        <main ref={main} className={`editor-main ${mobileView === 'edit' ? '' : 'mobile-hidden'}`}>
          {!narrow && startCards}
          {sidebarTab !== 'ai' && (
            <SectionEditor
              // Suggestions for one resume must never be applied to another.
              key={editor.documentKey}
              data={editor.data}
              activeSectionId={activeSectionId}
              onChange={editor.setData}
              ai={aiStore && {
                connection: ai.connection,
                jobDescription,
                onConnect: () => setSidebarTab('ai'),
                onAnswer: () => setAnswers((n) => n + 1),
              }}
            />
          )}
          {aiStore && (
            // Kept mounted so the conversation survives a tab switch.
            <div hidden={sidebarTab !== 'ai'}>
              {jobDescription && !ai.connection && (
                <p className="assistant-notice" role="status">
                  Your job description is ready. {ai.locked ? 'Unlock your key' : 'Turn on the AI'} to create the resume.
                </p>
              )}
              {addingKey && ai.connection && (
                <>
                  <button type="button" className="btn btn-secondary btn-sm back-to-free" onClick={() => setAddingKey(false)}>Back to free AI</button>
                  <AIConnect ownKeyFirst onConnect={async (...args) => { await ai.connect(...args); setAddingKey(false); }} />
                </>
              )}
              {ai.connection ? (
                // Hidden, not removed, so the conversation is still there after going back.
                <div hidden={addingKey}>
                <AssistantPanel
                  key={`${ai.connection.provider}-${jobKey}`}
                  onAnswer={() => setAnswers((n) => n + 1)}
                  jobDescription={jobDescription}
                  onJobDescriptionChange={setJobDescription}
                  readJobPage={readJobPage}
                  connection={ai.connection}
                  data={editor.data}
                  documentKey={editor.documentKey}
                  busy={editor.saving}
                  onOpenImport={() => setSidebarTab('import')}
                  onUpdate={editor.setData}
                  onCreate={handleCreateTailored}
                />
                </div>
              ) : ai.locked ? (
                <AIUnlock onUnlock={ai.unlock} onForget={ai.disconnect} />
              ) : (
                <AIConnect onConnect={ai.connect} onFreeSignIn={freeSignIn} />
              )}
            </div>
          )}
        </main>

        <div className={`preview-pane-wrapper ${mobileView === 'preview' ? 'mobile-preview-active' : ''}`}>
          <PreviewPanel
            data={editor.data}
            expanded={previewExpanded}
            onToggleExpand={() => setPreviewExpanded((v) => !v)}
          />
        </div>
      </div>

      {guideOpen && (
        <LinkedInGuide
          source={profileImport}
          connection={ai.connection}
          onFiles={importFiles}
          onShowLinkedIn={showLinkedIn}
          onClose={closeGuide}
        />
      )}
      {dropping && <div className="file-drop"><span>Drop to create your resume</span></div>}

      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={dismissToast}
          duration={toast.undo ? UNDO_MS : undefined}
          // Gone once the new resume is edited, so undo can never discard someone's changes.
          action={toast.undo && toast.undo.opened === editor.data
            ? { label: 'Undo', disabled: editor.saving, onClick: () => void undoImport(toast.undo!) }
            : undefined}
        />
      )}
    </div>
  );
}
