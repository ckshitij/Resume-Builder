import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AIConnectionStore, ImportedProfile } from './ai/types';
import { recipient } from './ai/providers';
import { AIConnect } from './components/AIConnect';
import { AIUnlock } from './components/AIUnlock';
import { AssistantPanel } from './components/AssistantPanel';
import { ATSPanel } from './components/ATSPanel';
import { CustomizationPanel } from './components/CustomizationPanel';
import { Header } from './components/Header';
import { IconFolder, IconImport, IconLayers, IconPalette, IconShield, IconSparkles } from './components/Icons';
import { ImportPanel } from './components/ImportPanel';
import { QuickStart } from './components/QuickStart';
import { PreviewPanel } from './components/PreviewPanel';
import { SectionEditor } from './components/SectionEditor';
import { SectionManager } from './components/SectionManager';
import { SavedResumesPanel } from './components/SavedResumesPanel';
import { SidebarTabs } from './components/Sidebar';
import { Toast } from './components/Toast';
import { useAIConnection } from './hooks/useAIConnection';
import { useResumeEditor, type SaveEvent } from './hooks/useResumeEditor';
import type { JobPageReader } from './job/jobPage';
import type { ResumeRepository } from './storage/repository';
import type { Resume, ResumeData } from './types/resume';
import { atsScore, runATSChecks } from './utils/ats';
import { buildResumePrintHtml } from './utils/exportPrintHtml';
import { profileToResume } from './utils/importProfile';
import './App.css';
import './theme.css';

const QUICK_START_HIDDEN = 'quick-start-hidden';

type SidebarTab = 'sections' | 'design' | 'ai' | 'import' | 'ats' | 'saved';
type MobileView = 'edit' | 'preview';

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
  /** Lets the user start from a job link. Needs aiStore. */
  readJobPage?: JobPageReader;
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
  readJobPage,
  variant = 'web',
}: ResumeBuilderAppProps) {
  const [toast, setToast] = useState<{ message: string; type: 'error' | 'success' } | null>(null);

  const handleSaved = useCallback((event: SaveEvent) => {
    setToast({
      message: event.auto
        ? `"${event.title}" auto-saved`
        : `"${event.title}" saved successfully`,
      type: 'success',
    });
  }, []);

  const editor = useResumeEditor({ repository, onSaved: handleSaved });
  const ai = useAIConnection(aiStore);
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

  const handleImport = async (profile: ImportedProfile) => {
    const name = profile.personalInfo.fullName;
    const imported = await editor.openAsNew(
      name ? `${name} (imported)` : 'Imported resume',
      profileToResume(profile, editor.data.customization),
    );
    if (imported) {
      setActiveSectionId('sec-personal');
      setToast({ message: 'Resume created from your profile', type: 'success' });
    }
    return imported;
  };

  const handleCreateTailored = async (title: string, data: ResumeData) => {
    const created = await editor.openAsNew(title, data);
    if (created) setToast({ message: `Created "${title}"`, type: 'success' });
    return created;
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
                onSelect={setActiveSectionId}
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
                  <li>Add a job link or description.</li>
                  <li>Review the draft and save it as a new resume.</li>
                  <li>Ask for changes, or tell it what's missing.</li>
                </ol>
                <p className="panel-hint">Connected to {recipient(ai.connection)}, using {ai.connection.model}.</p>
                <button type="button" className="btn-text" onClick={() => void ai.disconnect()}>Disconnect and remove key</button>
              </div>
            )}
            {aiStore && (
              // Kept mounted so a running import survives a tab switch.
              <div hidden={sidebarTab !== 'import'}>
                <ImportPanel
                  connection={ai.connection}
                  busy={editor.saving}
                  onImport={handleImport}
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

        <main className={`editor-main ${mobileView === 'edit' ? '' : 'mobile-hidden'}`}>
          {aiStore && readJobPage && quickStart && sidebarTab === 'sections' && (
            <QuickStart
              readJobPage={readJobPage}
              onJob={handleJob}
              onOpenImport={() => setSidebarTab('import')}
              onDismiss={hideQuickStart}
            />
          )}
          {sidebarTab !== 'ai' && (
            <SectionEditor
              data={editor.data}
              activeSectionId={activeSectionId}
              onChange={editor.setData}
            />
          )}
          {aiStore && (
            // Kept mounted so the conversation survives a tab switch.
            <div hidden={sidebarTab !== 'ai'}>
              {jobDescription && !ai.connection && (
                <p className="assistant-notice" role="status">
                  Your job description is ready. {ai.locked ? 'Unlock your key' : 'Connect an AI service'} to create the resume.
                </p>
              )}
              {ai.connection ? (
                <AssistantPanel
                  key={jobKey}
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
              ) : ai.locked ? (
                <AIUnlock onUnlock={ai.unlock} onForget={ai.disconnect} />
              ) : (
                <AIConnect onConnect={ai.connect} />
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

      {toast && <Toast message={toast.message} type={toast.type} onClose={dismissToast} />}
    </div>
  );
}
