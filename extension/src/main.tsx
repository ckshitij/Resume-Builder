import { createRoot } from 'react-dom/client';
import ResumeBuilderApp from '@shared/ResumeBuilderApp';
import '@shared/App.css';
import './extension.css';
import { readJobPage } from './jobPage';
import { aiConnectionStore } from './storage/aiConnectionStore';
import { exportPdfViaPrint, indexedDbRepository } from './storage/indexedDbRepository';

createRoot(document.getElementById('root')!).render(
  <ResumeBuilderApp
    variant="extension"
    repository={indexedDbRepository}
    tagline="Saved locally · No account required"
    aiStore={aiConnectionStore}
    readJobPage={readJobPage}
    showDocxExport={false}
    exportPDF={exportPdfViaPrint}
    exportPdfSuccessMessage="Print dialog opened — choose Save as PDF"
  />,
);
